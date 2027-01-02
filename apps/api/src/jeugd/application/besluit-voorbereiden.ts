import {
  AFWIJZINGSGRONDEN,
  type Afwijzingsgrond,
  type Afwijzingskeuze,
  type Uitkomst,
} from '../../afwijzen/domain/gronden.js';
import type { Uitstel } from '../../afwijzen/domain/uitstel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { isGestopt, isNogNietIngegaan, isTeKiezen } from '../../berichtenverkeer/domain/aanbod.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  artikelBij,
  type Jeugdafwijzingsfout,
  mogelijkeGronden,
  steuntOpDeVerordening,
  type Verordeningsartikel,
} from '../domain/afwijzing.js';
import { type AanvullingInJeugdbesluit, aanvullingOmTeTonen } from '../domain/aanvulvraag.js';
import { LEGE_BEOORDELING, type NaamVanDeel } from '../domain/beoordeling.js';
import {
  type Besluitdeel,
  type Besluitinhoud,
  type Besluitinvoer,
  type Besluitstand,
  isIngesteld,
  type Jeugdbesluit,
  LEGE_BESLUITINHOUD,
  ontbreektInBesluit,
  toetsBesluitinvoer,
  type VasteTekst,
} from '../domain/besluit.js';
import { openToewijzingstaak } from '../domain/aanbiedertoewijzing.js';
import { type Afrondingsinvoer, GEEN_AFRONDING, toetsAfronding } from '../domain/afronding.js';
import { afTeSluiten, gaatVanzelfDicht, type Jeugdtaak } from '../domain/taken.js';
import { redenEerstLatenReageren, type RedenEerstReageren } from '../domain/reactievraag.js';
import { conceptUitVerzoek } from '../domain/verwijzing.js';
import { type RedenWoonplaats, woonplaatsHoudtTegen } from '../domain/woonplaats.js';
import {
  JEUGDBESLUIT,
  JeugdbesluitOnvolledig,
  leesBesluit,
  redenNietMeerTeWijzigen,
  vasteTekstVan,
} from './besluitstukken.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import {
  BEOORDELEN,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type {
  Aanbieding,
  AanbiederMetProduct,
  Jeugdwerkopslag,
  Jeugdwerktransacties,
  Jeugdzaak,
  Terugsturing,
} from './jeugdwerkopslag.js';
import { aantalRetouren } from './jeugddossier.js';
import { gesteldeVragen, omTeTonen, type ReactieverzoekInBesluit, uitstelOmTeTonen } from './reactievragen.js';
import { takenVan } from './jeugdzaken-behandelen.js';
import {
  type StandNaVerwijzing,
  standNaVerwijzing,
  type VerwijzingBijHetBesluit,
  verwijzingBijHetBesluit,
} from './na-verwijzing.js';
import type { Toewijzingsberichten } from './toewijzingsberichten.js';
import { jeugdzaakkopVan, type MetJeugdzaakkop } from './zaakkop.js';

// R-043 Het besluit voorbereiden en aanbieden, door de jeugdconsulent met de zaak (docs/context/jeugd/regels.md). Elke keer
// opslaan is een nieuwe versie. Aanbieden geldt voor precies die versie en voor de beoordeling van dat moment: verandert een
// van beide, of wie er namens de gemeente ondertekent, dan staat het concept weer bij de consulent. De inhoud staat nooit in de audit.
// Dat geldt ook als de gemeente het product wijzigt, of als de aanbieder of het product stopt vóór de ingangsdatum (AUD-071).
// Aanbieden kan pas als er ook een geldig bericht voor de aanbieder te maken is (R-044): na het besluit is het te laat om te
// merken dat er iets mist.

/** Het besluit zoals de consulent het voorbereidt; versie 0 en lege delen als er nog niets is. */
export interface BesluitVoorDeConsulent extends Omit<Besluitinhoud, 'uitkomst'> {
  /** Null zolang er niets is opgeslagen: het systeem stelt geen uitkomst voor (R-093). */
  readonly uitkomst: Uitkomst | null;
  /** Waarop de consulent kan afwijzen (R-093). */
  readonly afwijzingsgronden: readonly TeKiezenGrond[];
  /** De vragen om een reactie, de oudste eerst (R-094). */
  readonly reactieverzoeken: readonly ReactieverzoekInBesluit[];
  /** Waarom de afwijzing uit het concept nog niet kan worden aangeboden, of null (R-094). */
  readonly eerstReageren: RedenEerstReageren;
  /** De laatste vraag om aanvulling met wat er binnenkwam (R-094); null als die er niet is. */
  readonly aanvulling: AanvullingInJeugdbesluit | null;
  /** Uitstel waarmee de ouder instemde (R-094); de beslistermijn telt het al mee. */
  readonly uitstel: readonly Uitstel[];
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Zo ziet de consulent of de ingangsdatum daarbij past. */
  readonly datumVanOntvangst: Kalenderdatum;
  /** De uiterste beslisdatum, met het uitstel erbij (R-038, R-094). */
  readonly beslissing: Beslissing;
  readonly stand: Besluitstand;
  /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: bied het opnieuw aan. */
  readonly inrichtingVeranderd: boolean;
  /** Het concept was aangeboden, maar daarna wijzigde de gemeente het product van de aanbieder: bied het opnieuw aan. */
  readonly aanbodVeranderd: boolean;
  /** Het concept was aangeboden, maar de aanbieder of het product is op de ingangsdatum gestopt: pas het aan en bied het opnieuw aan. */
  readonly productBeeindigd: boolean;
  /** Het concept was aangeboden, maar daarna kwam er nog een gevraagd stuk binnen: bekijk het en bied het opnieuw aan (R-094). */
  readonly aanvullingOntvangen: boolean;
  /** Aangeboden was om de aanvraag niet te behandelen, maar dat kan niet meer: kies een andere uitkomst (R-094). */
  readonly nietBehandelenVoorbij: boolean;
  /** De reden waarom de jeugdbesluitvormer het terugstuurde, tot er opnieuw is aangeboden; anders null. */
  readonly teruggestuurd: Terugsturing | null;
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  /** Waaruit de consulent kiest: wie nog niet is gestopt, en de aanbieder die al in het concept staat. */
  readonly aanbieders: readonly AanbiederMetProduct[];
  readonly vast: VasteTekst;
  /** Wat er nog moet voordat aanbieden kan. */
  readonly ontbreekt: readonly Besluitdeel[];
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
  /** Wat er over de woonplaats van het kind nog in de weg staat (R-047), of null. */
  readonly woonplaatsHoudtTegen: RedenWoonplaats | null;
  /** Alleen na een verwijzing (R-113, R-114). */
  readonly verwijzing: VerwijzingBijHetBesluit | null;
  /** Zoals het is bekendgemaakt, of null. */
  readonly besluit: Jeugdbesluit | null;
  /** De dag waarop het op de post ging, of null. */
  readonly verzondenOp: string | null;
}

export const BESLUIT_VOORBEREIDEN_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'datumVanOntvangst',
  'beslissing',
  'stand',
  'inrichtingVeranderd',
  'aanbodVeranderd',
  'productBeeindigd',
  'aanvullingOntvangen',
  'nietBehandelenVoorbij',
  'teruggestuurd',
  'versie',
  'opgeslagenOp',
  'aanbieders',
  'uitkomst',
  'afwijzing',
  'afwijzingsgronden',
  'reactieverzoeken',
  'eerstReageren',
  'aanvulling',
  'uitstel',
  'aanbieder',
  'motivering',
  'ingangsdatum',
  'einddatum',
  'omvang',
  'redenNietViaBerichtenverkeer',
  'telefoonOuder',
  'gezagsdrager',
  'vast',
  'ontbreekt',
  'beoordelingOntbreekt',
  'woonplaatsHoudtTegen',
  'verwijzing',
  'besluit',
  'verzondenOp',
] as const satisfies readonly (keyof BesluitVoorDeConsulent)[];

/** Een grond om uit te kiezen, met het artikel. */
export interface TeKiezenGrond {
  readonly grond: Afwijzingsgrond;
  readonly artikel: string;
  /** Onwaar bij `eigen mogelijkheden` als de gemeente het artikel uit haar verordening niet invulde. */
  readonly kan: boolean;
}

export const GROND_VELDEN = ['grond', 'artikel', 'kan'] as const satisfies readonly (keyof TeKiezenGrond)[];

const teKiezenGronden = (artikel: Verordeningsartikel): TeKiezenGrond[] =>
  AFWIJZINGSGRONDEN.map((grond) => ({
    grond,
    artikel: artikelBij(grond),
    kan: mogelijkeGronden(artikel).includes(grond),
  }));

/** Na zijn laatste dag kiest niemand een aanbieder meer. Wie al in het concept staat, blijft staan: de ingangsdatum kan ervoor liggen. */
async function teKiezenAanbieders(
  opslag: Jeugdwerkopslag,
  voorziening: string,
  gekozen: string | null,
  vandaag: Kalenderdatum,
  /** Na een verwijzing alleen de aanbieder die het verzoek deed (R-114). */
  verzoeker: string | undefined,
): Promise<readonly AanbiederMetProduct[]> {
  const aanbieders = (await opslag.aanbiedersVoor(voorziening)).filter((a) => (verzoeker ?? a.id) === a.id);
  return aanbieders.filter((a) => a.id === gekozen || isTeKiezen(a.laatsteDag, vandaag));
}

async function voorDeConsulent(
  opslag: Jeugdwerkopslag,
  gemeente: GemeenteId,
  aanvraag: Pick<
    Jeugdzaak,
    'id' | 'weg' | 'jeugdige' | 'zaaknummer' | 'voorziening' | 'datumVanOntvangst' | 'aanvulling'
  >,
  vandaag: Kalenderdatum,
): Promise<BesluitVoorDeConsulent> {
  const overzicht = await leesBesluit(opslag, aanvraag, vandaag);
  const { stukken, stand, beoordelingOntbreekt, teruggestuurd } = overzicht;
  const verwezen = await verwezenZaak(opslag, aanvraag);
  const inhoud = stukken.laatste?.inhoud ?? beginInhoud(verwezen);
  const vragen = await gesteldeVragen(opslag, aanvraag.id);
  const uitstel = await opslag.uitstel(aanvraag.id);
  return {
    aanvraag: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    beslissing: beslissingVoor({ ...aanvraag, uitstel }, vandaag),
    stand,
    inrichtingVeranderd: overzicht.inrichtingVeranderd,
    aanbodVeranderd: overzicht.aanbodVeranderd,
    productBeeindigd: overzicht.productBeeindigd,
    aanvullingOntvangen: overzicht.aanvullingOntvangen,
    nietBehandelenVoorbij: overzicht.nietBehandelenVoorbij,
    teruggestuurd,
    versie: stukken.laatste?.versie ?? 0,
    opgeslagenOp: stukken.laatste?.tijdstip ?? null,
    ...inhoud,
    uitkomst: stukken.laatste?.inhoud.uitkomst ?? null,
    // Afwijzen na een verwijzing volgt met R-115.
    afwijzingsgronden: verwezen === null ? teKiezenGronden(await opslag.artikelVerordening()) : [],
    reactieverzoeken: omTeTonen(vragen, vandaag),
    eerstReageren: redenEerstLatenReageren(inhoud.afwijzing, vragen.at(-1), vandaag),
    aanvulling: aanvullingOmTeTonen(aanvraag.aanvulling, vandaag),
    uitstel: uitstelOmTeTonen(uitstel),
    aanbieders: await teKiezenAanbieders(
      opslag,
      aanvraag.voorziening,
      inhoud.aanbieder,
      vandaag,
      verwezen?.verwijzing.aanbieder,
    ),
    vast: await vasteTekstVan(opslag, gemeente, inhoud, aanvraag.weg),
    ontbreekt: ontbreektInBesluit(inhoud),
    beoordelingOntbreekt,
    woonplaatsHoudtTegen: woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(aanvraag.id))?.uitkomst, inhoud),
    verwijzing: verwezen && verwijzingBijHetBesluit(verwezen),
    besluit: stukken.bekendmaking ?? null,
    verzondenOp: stukken.verzondenOp ?? null,
  };
}

const verwezenZaak = async (
  opslag: Jeugdwerkopslag,
  aanvraag: Pick<Jeugdzaak, 'id' | 'weg' | 'jeugdige' | 'datumVanOntvangst'>,
): Promise<StandNaVerwijzing | null> => {
  const geboren = (await opslag.wieIs(aanvraag.jeugdige))?.geboortedatum;
  return standNaVerwijzing(opslag, aanvraag, geboren ? kalenderdatum(geboren) : null);
};

/** Zolang er niets is opgeslagen: na een verwijzing wat de aanbieder vroeg (R-114), anders leeg. */
const beginInhoud = (verwezen: StandNaVerwijzing | null): Besluitinhoud =>
  verwezen === null ? LEGE_BESLUITINHOUD : conceptUitVerzoek(verwezen.verwijzing);

/** Wat er na een verwijzing nog in de weg staat om toe te kennen, of undefined (R-111, R-113, R-114). */
function redenNietAanTeBieden(verwezen: StandNaVerwijzing): Error | undefined {
  if (verwezen.buitenDezeRonde !== null) return new JeugdstandPastNiet(BUITEN_HET_PLATFORM);
  const reden = verwezen.toetsHoudtTegen ?? verwezen.gezagHoudtTegen;
  return reden === null ? undefined : new JeugdinvoerGeweigerd(reden);
}

/** Het ID van de open taak over de toewijzing: precies die gaat dicht, ook als er tegelijk een nieuwe bij komt. */
async function openTaakBij(opslag: Jeugdwerkopslag, aanvraag: string): Promise<string | null> {
  const vastgelegd = await opslag.aanbiedertoewijzing(aanvraag);
  const afgesloten = (await opslag.taakafsluitingen(aanvraag)).flatMap((a) => a.toewijzingstaak ?? []);
  return (vastgelegd && openToewijzingstaak(vastgelegd, afgesloten)?.id) ?? null;
}

/** Een andere taak heeft geen uitkomst. Kwam er toch een mee, dan zou die ongemerkt verdwijnen; dat zegt het systeem. */
const zonderAfronding = (invoer: Afrondingsinvoer): { readonly afronding: null } | { readonly fout: string } =>
  Object.values(invoer).some((waarde) => waarde.trim() !== '')
    ? { fout: 'uitkomst past niet bij deze taak' }
    : { afronding: null };

type WaaropAangeboden = Pick<Aanbieding, 'aanbod' | 'artikelVerordening'>;

/** Het product van de aanbieder uit een toekenning, zoals het nu is. Is er geen, dan is `aanbod` null. */
async function productBij(
  opslag: Jeugdwerkopslag,
  voorziening: string,
  { aanbieder, ingangsdatum }: Besluitinhoud,
): Promise<WaaropAangeboden | { readonly weigering: Error }> {
  const product = aanbieder === null ? undefined : await opslag.jeugdproduct(voorziening, aanbieder, ingangsdatum);
  if (product === undefined) return { aanbod: null, artikelVerordening: null };
  if (isGestopt(product.laatsteDag, ingangsdatum)) return { weigering: new JeugdinvoerGeweigerd('product beëindigd') };
  if (isNogNietIngegaan(product.eersteDag, ingangsdatum)) {
    return { weigering: new JeugdinvoerGeweigerd('product nog niet ingegaan') };
  }
  const { categorie, code } = product;
  return { aanbod: { aanbieder: product.aanbieder, categorie, code }, artikelVerordening: null };
}

/** Een afwijzing: kan ze nog op deze gronden, en is de ouder niet eerst aan zet (R-093, R-094)? */
async function afwijzingAanTeBieden(
  opslag: Jeugdwerkopslag,
  aanvraag: string,
  afwijzing: Afwijzingskeuze,
  vandaag: Kalenderdatum,
): Promise<WaaropAangeboden | { readonly weigering: Error }> {
  const artikelVerordening = steuntOpDeVerordening(afwijzing) ? await opslag.artikelVerordening() : null;
  if (steuntOpDeVerordening(afwijzing) && artikelVerordening === null) {
    return { weigering: new JeugdinvoerGeweigerd(ARTIKEL_ONTBREEKT) };
  }
  const eerst = redenEerstLatenReageren(afwijzing, (await gesteldeVragen(opslag, aanvraag)).at(-1), vandaag);
  return eerst === null ? { aanbod: null, artikelVerordening } : { weigering: new JeugdinvoerGeweigerd(eerst) };
}

/** Alleen na de laatste dag om aan te vullen, terwijl er nog iets ontbreekt, en tot vier weken daarna (R-094). */
const NIET_BEHANDELEN_PAST_NIET = 'niet behandelen past niet';
/** R-111: een andere verwijzer, of een kind van twaalf of ouder. */
export const BUITEN_HET_PLATFORM = 'buiten het platform afhandelen';
const ARTIKEL_ONTBREEKT: Jeugdafwijzingsfout = 'artikel verordening ontbreekt';

export class BesluitVoorbereiden {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly berichten: Pick<Toewijzingsberichten, 'proef'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Met de kop van de zaak; opslaan en aanbieden geven die niet. */
  async inzien(consulent: Jeugdmedewerker, id: string): Promise<BesluitVoorDeConsulent & MetJeugdzaakkop> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, JEUGDBESLUIT));
      return (
        aanvraag && {
          ...(await voorDeConsulent(opslag, consulent.gemeente, aanvraag, this.#vandaag())),
          zaakkop: await jeugdzaakkopVan(opslag, aanvraag, this.#vandaag()),
        }
      );
    });
    if (gevonden === undefined) throw new JeugdaanvraagNietGevonden();
    return gevonden;
  }

  /** Een nieuwe versie; onvolledig mag. Was het concept aangeboden, dan staat het daarna weer bij de consulent. */
  slaOp(
    consulent: Jeugdmedewerker,
    id: string,
    /** De versie die de consulent zag; 0 als er nog geen was. */
    gezien: number,
    invoer: Besluitinvoer,
  ): Promise<BesluitVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'opslaan',
      async (opslag, aanvraag) => {
        const verwezen = await verwezenZaak(opslag, aanvraag);
        const { stukken, stand, nietBehandelen } = await leesBesluit(opslag, aanvraag, this.#vandaag());
        const vast = redenNietMeerTeWijzigen(stand);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        if (verwezen?.buitenDezeRonde) return { weigering: new JeugdstandPastNiet(BUITEN_HET_PLATFORM) };
        const gekozen = stukken.laatste?.inhoud.aanbieder ?? null;
        const aanbieders = await teKiezenAanbieders(
          opslag,
          aanvraag.voorziening,
          gekozen,
          this.#vandaag(),
          verwezen?.verwijzing.aanbieder,
        );
        const toets = toetsBesluitinvoer(invoer, {
          aanbieders: aanbieders.map((a) => a.id),
          aanvraagdatum: aanvraag.datumVanOntvangst,
          vandaag: this.#vandaag(),
          artikelVerordening: await opslag.artikelVerordening(),
          gezagsdragers: verwezen?.gezagsdragers.map((g) => g.id),
        });
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        if (toets.inhoud.uitkomst === 'niet behandelen' && nietBehandelen === null) {
          return { weigering: new JeugdinvoerGeweigerd(NIET_BEHANDELEN_PAST_NIET) };
        }
        const laatste = stukken.laatste?.versie ?? 0;
        if (laatste !== gezien) return { weigering: new JeugdstandPastNiet('concept veranderd') };
        await opslag.voegBesluitconceptToe({
          aanvraag: id,
          versie: laatste + 1,
          inhoud: toets.inhoud,
          tijdstip: this.nu(),
          actor: consulent.id,
        });
        // Een keuze met gevolgen voor de aanbieder: een eigen auditregel, zonder de reden (B-061 OP003).
        const reden = toets.inhoud.redenNietViaBerichtenverkeer;
        if (reden !== null && reden !== (stukken.laatste?.inhoud.redenNietViaBerichtenverkeer ?? null)) {
          await opslag.schrijfAudit(
            auditregelVanMedewerker(consulent, 'niet via het berichtenverkeer', id, BEOORDELEN, JEUGDBESLUIT),
          );
        }
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag, this.#vandaag()) };
      },
      JEUGDBESLUIT,
    );
  }

  /** Daarna ziet de jeugdbesluitvormer het, met de beoordeling zoals ze nu is. */
  biedAan(consulent: Jeugdmedewerker, id: string, gezien: number): Promise<BesluitVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'aanbieden',
      async (opslag, aanvraag) => {
        const overzicht = await leesBesluit(opslag, aanvraag, this.#vandaag());
        const { stukken, stand, beoordeling, beoordelingOntbreekt, eerderAangeboden } = overzicht;
        const vast = redenNietMeerTeWijzigen(stand);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const { laatste } = stukken;
        if ((laatste?.versie ?? 0) !== gezien) return { weigering: new JeugdstandPastNiet('concept veranderd') };
        if (stand === 'wacht op vaststellen') return { weigering: new JeugdstandPastNiet('al aangeboden') };
        const verwezen = await verwezenZaak(opslag, aanvraag);
        const ontbreekt = [
          ...beoordelingOntbreekt,
          ...(verwezen?.onbeantwoord ?? []),
          ...ontbreektInBesluit(laatste?.inhoud ?? beginInhoud(verwezen)),
        ];
        if (laatste === undefined || ontbreekt.length > 0) {
          return { weigering: new JeugdbesluitOnvolledig(ontbreekt) };
        }
        const tijdstip = this.nu();
        const { afwijzing, uitkomst } = laatste.inhoud;
        if (uitkomst === 'niet behandelen' && overzicht.nietBehandelen === null) {
          return { weigering: new JeugdinvoerGeweigerd(NIET_BEHANDELEN_PAST_NIET) };
        }
        // Bij niet behandelen is er geen aanbieder; `productBij` geeft dan niets.
        const waarop =
          afwijzing === null
            ? await productBij(opslag, aanvraag.voorziening, laatste.inhoud)
            : await afwijzingAanTeBieden(opslag, id, afwijzing, this.#vandaag());
        if ('weigering' in waarop) return waarop;
        const ondertekening = await opslag.ondertekening();
        if (!isIngesteld(ondertekening)) return { weigering: new JeugdinvoerGeweigerd('gemeente niet ingesteld') };
        const woonplaats = woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(id))?.uitkomst, laatste.inhoud);
        if (woonplaats !== null) return { weigering: new JeugdinvoerGeweigerd(woonplaats) };
        const tegen = verwezen && redenNietAanTeBieden(verwezen);
        if (tegen) return { weigering: tegen };
        if (uitkomst === 'toekenning') {
          const gebreken = await this.berichten.proef(opslag, consulent.gemeente, aanvraag, laatste.inhoud, tijdstip);
          if (gebreken.length > 0) return { weigering: new JeugdbesluitOnvolledig(gebreken) };
          if (waarop.aanbod === null) return { weigering: new JeugdbesluitOnvolledig(['gemeente niet ingesteld']) };
        }
        // Dezelfde inhoud nog eens aanbieden is een nieuwe versie: een versie wordt hoogstens één keer aangeboden, zoals bij de Wmo.
        const concept = eerderAangeboden ? laatste.versie + 1 : laatste.versie;
        if (eerderAangeboden) {
          await opslag.voegBesluitconceptToe({
            aanvraag: id,
            versie: concept,
            inhoud: laatste.inhoud,
            tijdstip,
            actor: consulent.id,
          });
        }
        // Werkt het gezin niet mee (R-093) of wordt de aanvraag niet behandeld (R-094), dan kan er nog niets zijn beoordeeld. De jeugdbesluitvormer ziet dan een lege beoordeling.
        const beoordelingsversie = beoordeling?.versie ?? 1;
        if (beoordeling === undefined) {
          await opslag.voegBeoordelingToe({
            aanvraag: id,
            versie: beoordelingsversie,
            beoordeling: LEGE_BEOORDELING,
            tijdstip,
            actor: consulent.id,
          });
        }
        await opslag.voegAanbiedingToe({
          aanvraag: id,
          concept,
          beoordeling: beoordelingsversie,
          ondertekening,
          ...waarop,
          tijdstip,
          actor: consulent.id,
        });
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag, this.#vandaag()) };
      },
      JEUGDBESLUIT,
    );
  }

  /**
   * Een taak die een oordeel vraagt, sluit de consulent zelf af (R-039, R-043). Gaat ze over de toewijzing, dan legt hij vast hoe het met de
   * hulp verder gaat (R-045, AUD-028).
   */
  sluitTaakAf(
    consulent: Jeugdmedewerker,
    id: string,
    welke: string,
    invoer: Afrondingsinvoer = GEEN_AFRONDING,
  ): Promise<{ readonly id: string; readonly taak: string }> {
    return werkAanEigenAanvraag(this.transacties, consulent, id, 'taak afhandelen', async (opslag, aanvraag) => {
      if (gaatVanzelfDicht(welke)) return { weigering: new JeugdstandPastNiet('taak verdwijnt vanzelf') };
      const taak = afTeSluiten(welke);
      if (taak === undefined) return { weigering: new JeugdinvoerGeweigerd('onbekende taak') };
      const uitkomst = taak === 'toewijzing' ? toetsAfronding(invoer) : zonderAfronding(invoer);
      if ('fout' in uitkomst) return { weigering: new JeugdinvoerGeweigerd(uitkomst.fout) };
      const tijdstip = this.nu();
      // Eerst tellen, dan toetsen, zoals bij het sluiten (R-046).
      const retourenGezien =
        taak === 'retourbericht na sluiten' ? aantalRetouren(await opslag.aanbiedertoewijzing(id)) : null;
      if (!(await takenVan(opslag, aanvraag, tijdstip)).includes(welke as Jeugdtaak)) {
        return { weigering: new JeugdstandPastNiet('taak staat niet open') };
      }
      const toewijzingstaak = taak === 'toewijzing' ? await openTaakBij(opslag, id) : null;
      await opslag.voegTaakafsluitingToe({
        aanvraag: id,
        taak,
        toewijzingstaak,
        retourenGezien,
        afronding: uitkomst.afronding,
        ingetrokkenBericht: null,
        tijdstip,
        actor: consulent.id,
      });
      return { klaar: { id, taak: welke } };
    });
  }

  #vandaag(): Kalenderdatum {
    return kalenderdatum(dagInNederland(this.nu()));
  }
}
