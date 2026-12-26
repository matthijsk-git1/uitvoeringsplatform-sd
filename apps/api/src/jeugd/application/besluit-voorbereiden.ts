import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { NaamVanDeel } from '../domain/beoordeling.js';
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
import { type RedenWoonplaats, woonplaatsHoudtTegen } from '../domain/woonplaats.js';
import {
  JEUGDBESLUIT,
  JeugdbesluitOnvolledig,
  leesBesluit,
  redenNietMeerTeWijzigen,
  vasteTekstVan,
} from './besluitstukken.js';
import {
  BEOORDELEN,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties, Terugsturing } from './jeugdwerkopslag.js';
import { aantalRetouren } from './jeugddossier.js';
import { takenVan } from './jeugdzaken-behandelen.js';
import type { Toewijzingsberichten } from './toewijzingsberichten.js';

// R-043 Het besluit voorbereiden en aanbieden, door de jeugdconsulent met de zaak (docs/context/jeugd/regels.md). Elke keer
// opslaan is een nieuwe versie. Aanbieden geldt voor precies die versie en voor de beoordeling van dat moment: verandert een
// van beide, of wie er namens de gemeente ondertekent, dan staat het concept weer bij de consulent. De inhoud staat nooit in de audit.
// Aanbieden kan pas als er ook een geldig bericht voor de aanbieder te maken is (R-044): na het besluit is het te laat om te
// merken dat er iets mist.

/** Het besluit zoals de consulent het voorbereidt; versie 0 en lege delen als er nog niets is. */
export interface BesluitVoorDeConsulent extends Besluitinhoud {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Zo ziet de consulent of de ingangsdatum daarbij past. */
  readonly datumVanOntvangst: Kalenderdatum;
  readonly stand: Besluitstand;
  /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: bied het opnieuw aan. */
  readonly inrichtingVeranderd: boolean;
  /** De reden waarom de jeugdbesluitvormer het terugstuurde, tot er opnieuw is aangeboden; anders null. */
  readonly teruggestuurd: Terugsturing | null;
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  /** Waaruit de consulent kiest. */
  readonly aanbieders: readonly { readonly id: string; readonly naam: string }[];
  readonly vast: VasteTekst;
  /** Wat er nog moet voordat aanbieden kan. */
  readonly ontbreekt: readonly Besluitdeel[];
  readonly beoordelingOntbreekt: readonly NaamVanDeel[];
  /** Wat er over de woonplaats van het kind nog in de weg staat (R-047), of null. */
  readonly woonplaatsHoudtTegen: RedenWoonplaats | null;
  /** Zoals het is bekendgemaakt, of null. */
  readonly besluit: Jeugdbesluit | null;
  /** De dag waarop het op de post ging, of null. */
  readonly verzondenOp: string | null;
}

export const BESLUIT_VOORBEREIDEN_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'datumVanOntvangst',
  'stand',
  'inrichtingVeranderd',
  'teruggestuurd',
  'versie',
  'opgeslagenOp',
  'aanbieders',
  'aanbieder',
  'motivering',
  'ingangsdatum',
  'einddatum',
  'omvang',
  'redenNietViaBerichtenverkeer',
  'telefoonOuder',
  'vast',
  'ontbreekt',
  'beoordelingOntbreekt',
  'woonplaatsHoudtTegen',
  'besluit',
  'verzondenOp',
] as const satisfies readonly (keyof BesluitVoorDeConsulent)[];

async function voorDeConsulent(
  opslag: Jeugdwerkopslag,
  gemeente: GemeenteId,
  aanvraag: Pick<Jeugdaanvraag, 'id' | 'zaaknummer' | 'voorziening' | 'datumVanOntvangst'>,
): Promise<BesluitVoorDeConsulent> {
  const { stukken, stand, beoordelingOntbreekt, inrichtingVeranderd, teruggestuurd } = await leesBesluit(
    opslag,
    aanvraag.id,
  );
  const inhoud = stukken.laatste?.inhoud ?? LEGE_BESLUITINHOUD;
  return {
    aanvraag: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    stand,
    inrichtingVeranderd,
    teruggestuurd,
    versie: stukken.laatste?.versie ?? 0,
    opgeslagenOp: stukken.laatste?.tijdstip ?? null,
    ...inhoud,
    aanbieders: await opslag.aanbiedersVoor(aanvraag.voorziening),
    vast: await vasteTekstVan(opslag, gemeente),
    ontbreekt: ontbreektInBesluit(inhoud),
    beoordelingOntbreekt,
    woonplaatsHoudtTegen: woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(aanvraag.id))?.uitkomst),
    besluit: stukken.bekendmaking ?? null,
    verzondenOp: stukken.verzondenOp ?? null,
  };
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

export class BesluitVoorbereiden {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly berichten: Pick<Toewijzingsberichten, 'proef'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inzien(consulent: Jeugdmedewerker, id: string): Promise<BesluitVoorDeConsulent> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, JEUGDBESLUIT));
      return aanvraag && voorDeConsulent(opslag, consulent.gemeente, aanvraag);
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
        const { stukken, stand } = await leesBesluit(opslag, id);
        const vast = redenNietMeerTeWijzigen(stand);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const aanbieders = await opslag.aanbiedersVoor(aanvraag.voorziening);
        const toets = toetsBesluitinvoer(
          invoer,
          aanbieders.map((a) => a.id),
        );
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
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
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag) };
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
        const { stukken, stand, beoordeling, beoordelingOntbreekt, eerderAangeboden } = await leesBesluit(opslag, id);
        const vast = redenNietMeerTeWijzigen(stand);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const { laatste } = stukken;
        if ((laatste?.versie ?? 0) !== gezien) return { weigering: new JeugdstandPastNiet('concept veranderd') };
        if (stand === 'wacht op vaststellen') return { weigering: new JeugdstandPastNiet('al aangeboden') };
        const ontbreekt = [...beoordelingOntbreekt, ...ontbreektInBesluit(laatste?.inhoud ?? LEGE_BESLUITINHOUD)];
        if (laatste === undefined || beoordeling === undefined || ontbreekt.length > 0) {
          return { weigering: new JeugdbesluitOnvolledig(ontbreekt) };
        }
        const ondertekening = await opslag.ondertekening();
        if (!isIngesteld(ondertekening)) return { weigering: new JeugdinvoerGeweigerd('gemeente niet ingesteld') };
        const woonplaats = woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(id))?.uitkomst);
        if (woonplaats !== null) return { weigering: new JeugdinvoerGeweigerd(woonplaats) };
        const tijdstip = this.nu();
        const gebreken = await this.berichten.proef(opslag, consulent.gemeente, aanvraag, laatste.inhoud, tijdstip);
        if (gebreken.length > 0) return { weigering: new JeugdbesluitOnvolledig(gebreken) };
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
        await opslag.voegAanbiedingToe({
          aanvraag: id,
          concept,
          beoordeling: beoordeling.versie,
          ondertekening,
          tijdstip,
          actor: consulent.id,
        });
        return { klaar: await voorDeConsulent(opslag, consulent.gemeente, aanvraag) };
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
}
