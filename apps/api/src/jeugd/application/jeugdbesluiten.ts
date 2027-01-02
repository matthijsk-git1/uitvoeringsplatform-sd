import type { NietBehandelen } from '../../afwijzen/domain/aanvulling.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { metTweedePoging } from '../../personen/application/koppel-op-bsn.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { formatteerLang, type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type AanvullingInJeugdbesluit, aanvullingOmTeTonen } from '../domain/aanvulvraag.js';
import { houdtHetBesluitTegen } from '../domain/andere-ouder.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import type { Bevoegdheid, Gezagsuitkomst } from '../domain/bevoegdheid.js';
import type { RedenGezag } from '../domain/gezagsdragers.js';
import { afwijkingVan } from '../domain/verwijzing.js';
import { LEGE_VERWIJZINGSTOETS, toetsHoudtTegen } from '../domain/verwijzingstoets.js';
import {
  type Bekendmakingskanaal,
  type Besluitinhoud,
  isIngesteld,
  kanaalVoor,
  maakBekend,
  type NaVerwijzing,
  type RedenNietVaststellen,
  redenNietVaststellen,
  redenNietVaststellenNaVerwijzing,
  stelBesluitOp,
  toetsTerugstuurreden,
  type VasteTekst,
} from '../domain/besluit.js';
import { opBeslisdatum } from '../domain/toewijzen.js';
import { woonplaatsHoudtTegen } from '../domain/woonplaats.js';
import type { Beslissing } from './beslissing.js';
import { JEUGDBESLUIT, leesBesluit, redenNietMeerTeWijzigen, vasteTekstVan } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet } from './eigen-aanvraag.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import { isVanEenOuder } from './jeugdwerkopslag.js';
import type {
  Beoordelingsrij,
  Besluitconcept,
  JeugdaanvraagMetToewijzing,
  Jeugdwerkopslag,
  Jeugdwerktransacties,
} from './jeugdwerkopslag.js';
import type { GezagsdragersVragen } from './gezagsdragers-vragen.js';
import { redenTegenGezag } from './gezagsdragers-vragen.js';
import { type JeugdzaakVoorDeConsulent, zaakdeelVan } from './jeugdzaken-behandelen.js';
import {
  standNaVerwijzing,
  verwijzingBij,
  type VerwijzingTerVaststelling,
  verwijzingTerVaststelling,
} from './na-verwijzing.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { gesteldeVragen, omTeTonen, type ReactieverzoekInBesluit } from './reactievragen.js';
import type { Toewijzingsberichten } from './toewijzingsberichten.js';

// R-043 Vaststellen, door de jeugdbesluitvormer (docs/context/jeugd/regels.md). Stemde de ouder in met berichten via het portaal, dan
// is dat ook bekendmaken; anders, en als het kind twaalf is, verstuurt de consulent het besluit daarna per post (`besluit-per-post.ts`). Hij werkt op rol en doel, zonder
// toewijzing, en ziet alleen wat nu ter vaststelling is aangeboden. Elke weigering op een nummer is "bestaat niet", met
// één auditregel (V-J21).
// Bij het vaststellen vraagt het systeem opnieuw wie het gezag heeft (R-039), buiten een transactie en pas als al het andere
// klopt. Daarna in één transactie, onder de lock: nog een keer alles toetsen, het besluit, het bericht voor de aanvrager,
// de vaststelling van het gezag en één auditregel, en de toewijzing voor de aanbieder met haar eigen auditregel (R-044).

const DOEL: Doel = 'jeugdbesluit nemen';
const ROL = 'jeugdbesluitvormer';
const VASTSTELLEN = 'vaststellen en bekendmaken';
const VASTSTELLEN_VOOR_POST = 'vaststellen';
const TERUGSTUREN = 'terugsturen';

/** Een regel in de lijst: vaste velden, zonder inhoud en zonder naam van het kind. */
export interface JeugdbesluitInDeLijst {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly voorziening: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
}

export const JEUGDBESLUIT_IN_DE_LIJST_VELDEN = [
  'id',
  'zaaknummer',
  'voorziening',
  'datumVanOntvangst',
  'beslissing',
] as const satisfies readonly (keyof JeugdbesluitInDeLijst)[];

/** Wat de jeugdbesluitvormer ziet: het concept, de beoordeling en wat er over het gezag is vastgelegd. Geen documenten. */
export interface JeugdbesluitTerVaststelling extends JeugdbesluitInDeLijst {
  readonly versie: number;
  /** De versie van de beoordeling die bij het aanbieden hoort; vaststellen kan alleen met wat de besluitvormer zag. */
  readonly beoordelingsversie: number;
  /** Zonder het telefoonnummer van de ouder: dat heeft hij niet nodig. */
  readonly concept: Omit<Besluitinhoud, 'aanbieder' | 'telefoonOuder' | 'gezagsdrager'> & {
    /** Alleen bij een toekenning niet null. */
    readonly aanbieder: string | null;
  };
  /** Wat de consulent aan de ouder vroeg, en wat die zei (R-094). */
  readonly reactieverzoeken: readonly ReactieverzoekInBesluit[];
  /** De laatste vraag om aanvulling met wat er binnenkwam (R-094), of null. */
  readonly aanvulling: AanvullingInJeugdbesluit | null;
  readonly vast: VasteTekst;
  readonly beoordeling: Beoordeling;
  readonly kind: Pick<JeugdzaakVoorDeConsulent['kind'], 'naam' | 'leeftijd'>;
  readonly aanvrager: JeugdzaakVoorDeConsulent['aanvrager'];
  readonly gezag: JeugdzaakVoorDeConsulent['gezag'];
  readonly andereOuder: JeugdzaakVoorDeConsulent['andereOuder'];
  readonly woonplaats: JeugdzaakVoorDeConsulent['woonplaats'];
  /** Alleen na een verwijzing (R-114). */
  readonly verwijzing: VerwijzingTerVaststelling | null;
  /** Hoe het besluit de ouder bereikt; per post maakt vaststellen het nog niet bekend. */
  readonly kanaal: Bekendmakingskanaal;
  /**
   * Waarom vaststellen nu niet kan, of null. Het gezag van dit moment staat er niet in: dat vraagt het systeem pas bij het
   * vaststellen.
   */
  readonly houdtTegen: RedenNietVaststellen | null;
}

export const JEUGDBESLUIT_TER_VASTSTELLING_VELDEN = [
  ...JEUGDBESLUIT_IN_DE_LIJST_VELDEN,
  'versie',
  'beoordelingsversie',
  'concept',
  'reactieverzoeken',
  'aanvulling',
  'vast',
  'beoordeling',
  'kind',
  'aanvrager',
  'gezag',
  'andereOuder',
  'woonplaats',
  'verwijzing',
  'kanaal',
  'houdtTegen',
] as const satisfies readonly (keyof JeugdbesluitTerVaststelling)[];

export interface JeugdbesluitVastgesteld {
  readonly id: string;
  /** De dag van vaststellen in Nederlandse tijd. */
  readonly dagtekening: string;
  /** De laatste dag waarop bezwaar kan; null als het besluit nog per post moet worden verstuurd. */
  readonly bezwaarTot: string | null;
}

interface Aangeboden {
  readonly aanvraag: JeugdaanvraagMetToewijzing;
  readonly concept: Besluitconcept;
  readonly beoordeling: Beoordelingsrij;
  readonly voorbereiders: readonly string[];
  /** De aanbieder met het product waarmee is aangeboden; null van vóór migratie 0118. */
  readonly aanbod: Aanbod | null;
  readonly nietBehandelen: NietBehandelen | null;
}

/** De aanvraag als ze nu ter vaststelling ligt, of waarom niet. */
async function aangeboden(
  opslag: Jeugdwerkopslag,
  besluitvormer: Jeugdmedewerker,
  id: string,
  vandaag: Kalenderdatum,
): Promise<Aangeboden | { readonly weigering: Error }> {
  const aanvraag = heeftDoel(besluitvormer, ROL, DOEL) ? await opslag.aanvraag(id) : undefined;
  if (aanvraag === undefined) return { weigering: new JeugdaanvraagNietGevonden() };
  const besluit = await leesBesluit(opslag, aanvraag, vandaag);
  const { stukken, stand, beoordeling, inrichtingVeranderd, aanbodVeranderd, productBeeindigd } = besluit;
  // Wat nooit is aangeboden, bestaat voor hem niet; wat intussen weer bij de consulent ligt, is veranderd.
  if (stukken.aanbiedingen.length === 0) return { weigering: new JeugdaanvraagNietGevonden() };
  const vast = redenNietMeerTeWijzigen(stand);
  if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
  if (stand === 'teruggestuurd') return { weigering: new JeugdstandPastNiet(stand) };
  if (stand !== 'wacht op vaststellen' || stukken.laatste === undefined || beoordeling === undefined) {
    if (besluit.nietBehandelenVoorbij) return { weigering: new JeugdstandPastNiet('niet behandelen kan niet meer') };
    if (besluit.aanvullingOntvangen) return { weigering: new JeugdstandPastNiet('aanvulling ontvangen') };
    if (productBeeindigd) return { weigering: new JeugdstandPastNiet('product beëindigd') };
    if (aanbodVeranderd) return { weigering: new JeugdstandPastNiet('aanbod veranderd') };
    return { weigering: new JeugdstandPastNiet(inrichtingVeranderd ? 'inrichting veranderd' : 'concept veranderd') };
  }
  return {
    aanvraag,
    concept: stukken.laatste,
    beoordeling,
    voorbereiders: stukken.voorbereiders,
    aanbod: stukken.aanbiedingen.at(-1)?.aanbod ?? null,
    nietBehandelen: besluit.nietBehandelen,
  };
}

/** Een besluit om niet te behandelen kan maar tot vier weken na de laatste dag om aan te vullen (R-094): dan telt die dag, als ze eerder is. */
function uiterlijk(beslissing: Beslissing, nietBehandelen: NietBehandelen | null): Beslissing {
  if (nietBehandelen === null) return beslissing;
  const { einddatum } = beslissing;
  const { bekendTotEnMet } = nietBehandelen;
  if (einddatum !== null && einddatum <= bekendTotEnMet) return beslissing;
  return {
    einddatum: bekendTotEnMet,
    uitleg:
      `De gemeente kan tot en met ${formatteerLang(bekendTotEnMet)} besluiten om de aanvraag niet te behandelen: vier weken na de laatste dag ` +
      'om aan te vullen (Awb, art. 4:5 lid 4).',
    staatStil: false,
  };
}

/** De versies die de besluitvormer zag. */
type GezieneVersies = Pick<JeugdbesluitTerVaststelling, 'versie' | 'beoordelingsversie'>;

/** Zoals `aangeboden`, en precies zoals de besluitvormer het las. */
async function aangebodenEnGezien(
  opslag: Jeugdwerkopslag,
  besluitvormer: Jeugdmedewerker,
  id: string,
  gezien: GezieneVersies,
  vandaag: Kalenderdatum,
): Promise<Aangeboden | { readonly weigering: Error }> {
  const ligt = await aangeboden(opslag, besluitvormer, id, vandaag);
  if ('weigering' in ligt) return ligt;
  if (ligt.concept.versie !== gezien.versie) return { weigering: new JeugdstandPastNiet('concept veranderd') };
  // De beoordeling kan veranderen en opnieuw worden aangeboden bij hetzelfde concept.
  if (ligt.beoordeling.versie !== gezien.beoordelingsversie) {
    return { weigering: new JeugdstandPastNiet('beoordeling veranderd') };
  }
  return ligt;
}

/** Wat de bron op dit moment zegt: over de ouder die aanvroeg, of na een verwijzing over wie het gezag heeft. Null: nog niet gevraagd. */
type Gezagsoordeel =
  | { readonly bevoegdheid: Pick<Bevoegdheid<Gezagsuitkomst>, 'uitkomst' | 'andereOuderNodig'> }
  | { readonly gezag: RedenGezag | null };

const eigenZaak = (besluitvormer: Jeugdmedewerker, { voorbereiders }: Aangeboden) =>
  voorbereiders.includes(besluitvormer.id);

/** Wat het vaststellen na een verwijzing tegenhoudt (R-114). */
async function redenTegenNaVerwijzing(
  opslag: Jeugdwerkopslag,
  besluitvormer: Jeugdmedewerker,
  ligt: Aangeboden,
  gezag: RedenGezag | null,
): Promise<RedenNietVaststellen | null> {
  const { id } = ligt.aanvraag;
  return redenNietVaststellenNaVerwijzing({
    eigenZaak: eigenZaak(besluitvormer, ligt),
    ondertekend: isIngesteld(await opslag.ondertekening()),
    toets: toetsHoudtTegen((await opslag.laatsteVerwijzingstoets(id))?.toets ?? LEGE_VERWIJZINGSTOETS),
    woonplaats: woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(id))?.uitkomst, ligt.concept.inhoud),
    gezag,
  });
}

/** Wat het vaststellen tegenhoudt. Een blokkade gaat voor wat de bron zei, ook als ze er net bij kwam (V-J6). */
async function redenTegen(
  opslag: Jeugdwerkopslag,
  besluitvormer: Jeugdmedewerker,
  ligt: Aangeboden,
  oordeel: Gezagsoordeel,
): Promise<RedenNietVaststellen | null> {
  const { aanvraag, concept } = ligt;
  if ('gezag' in oordeel) return redenTegenNaVerwijzing(opslag, besluitvormer, ligt, oordeel.gezag);
  if (!isVanEenOuder(aanvraag)) throw new Error('Een zaak na een verwijzing heeft geen aanvrager om te toetsen');
  const { bevoegdheid } = oordeel;
  const blokkade = await opslag.laatsteBlokkade({ ouder: aanvraag.aanvrager, jeugdige: aanvraag.jeugdige });
  // Bij een afwijzing (R-093) en bij niet behandelen (R-094) komt er geen hulp waar de andere ouder bezwaar tegen kan hebben.
  const andereOuderNodig = concept.inhoud.uitkomst === 'toekenning' && bevoegdheid.andereOuderNodig;
  const uitkomsten = [...(await opslag.uitkomstenAndereOuder(aanvraag.id))].sort((a, b) => a.nummer - b.nummer);
  return redenNietVaststellen({
    eigenZaak: eigenZaak(besluitvormer, ligt),
    ondertekend: isIngesteld(await opslag.ondertekening()),
    bevoegdheid: blokkade?.blokkade ? 'niet bevoegd' : bevoegdheid.uitkomst,
    andereOuder: houdtHetBesluitTegen(andereOuderNodig, uitkomsten.at(-1)?.uitkomst),
    woonplaats: woonplaatsHoudtTegen((await opslag.laatsteWoonplaats(aanvraag.id))?.uitkomst, concept.inhoud),
  });
}

export class Jeugdbesluiten {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Na een verwijzing (R-114): wie het gezag heeft. */
    private readonly gezag: Pick<GezagsdragersVragen, 'vraag'>,
    private readonly berichten: Pick<Toewijzingsberichten, 'wijsToe'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
    /** Welke versie van het programma draait; komt bij het besluit te staan (AUD-073). */
    private readonly programmaversie: string,
  ) {}

  /** Wat nu op vaststellen wacht, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async lijst(besluitvormer: Jeugdmedewerker): Promise<JeugdbesluitInDeLijst[]> {
    if (!heeftDoel(besluitvormer, ROL, DOEL)) throw new GeenJeugdrol();
    return this.transacties.binnen(besluitvormer.gemeente, async (opslag) => {
      const regels: JeugdbesluitInDeLijst[] = [];
      for (const aanvraag of await opslag.aanvragenMetAanbieding()) {
        const { stand, stukken, nietBehandelen } = await leesBesluit(opslag, aanvraag, this.#vandaag());
        if (stand !== 'wacht op vaststellen') continue;
        const zaak = await zaakdeelVan(opslag, aanvraag, this.#vandaag());
        const { id, zaaknummer, voorziening, datumVanOntvangst } = zaak;
        const isNietBehandelen = stukken.laatste?.inhoud.uitkomst === 'niet behandelen';
        const beslissing = isNietBehandelen ? uiterlijk(zaak.beslissing, nietBehandelen) : zaak.beslissing;
        regels.push({ id, zaaknummer, voorziening, datumVanOntvangst, beslissing });
      }
      regels.sort(opBeslisdatum);
      for (const { id } of regels) await opslag.schrijfAudit(this.#regel(besluitvormer, 'raadplegen', id));
      return regels;
    });
  }

  async inzien(besluitvormer: Jeugdmedewerker, id: string): Promise<JeugdbesluitTerVaststelling> {
    const gevonden = await this.transacties.binnen(besluitvormer.gemeente, async (opslag) => {
      const ligt = await aangeboden(opslag, besluitvormer, id, this.#vandaag());
      const handeling = 'weigering' in ligt ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(this.#regel(besluitvormer, handeling, id));
      if ('weigering' in ligt) return ligt;
      const { aanvraag, concept, beoordeling } = ligt;
      // Zonder het telefoonnummer van de ouder: dat is alleen voor het bericht aan de aanbieder.
      const { uitkomst, afwijzing, motivering, ingangsdatum, einddatum, omvang, redenNietViaBerichtenverkeer } =
        concept.inhoud;
      const zaak = await zaakdeelVan(opslag, aanvraag, this.#vandaag());
      const kanaal = kanaalVoor({ instemming: zaak.instemmingPortaal, leeftijd: zaak.kind.leeftijd });
      // De leeftijd doet hier niet meer ter zake: wat buiten deze ronde valt, kan niet worden aangeboden.
      const verwezen = await standNaVerwijzing(opslag, aanvraag, null);
      return {
        id,
        zaaknummer: aanvraag.zaaknummer,
        voorziening: zaak.voorziening,
        datumVanOntvangst: zaak.datumVanOntvangst,
        beslissing: zaak.beslissing,
        versie: concept.versie,
        beoordelingsversie: beoordeling.versie,
        concept: {
          uitkomst,
          afwijzing,
          aanbieder: await naamVanAanbieder(opslag, ligt),
          motivering,
          ingangsdatum,
          einddatum,
          omvang,
          redenNietViaBerichtenverkeer,
        },
        reactieverzoeken: omTeTonen(await gesteldeVragen(opslag, id), this.#vandaag()),
        aanvulling: aanvullingOmTeTonen(aanvraag.aanvulling, this.#vandaag()),
        vast: await vasteTekstVan(opslag, besluitvormer.gemeente, concept.inhoud, aanvraag.weg),
        beoordeling: beoordeling.beoordeling,
        kind: { naam: zaak.kind.naam, leeftijd: zaak.kind.leeftijd },
        aanvrager: zaak.aanvrager,
        gezag: zaak.gezag,
        andereOuder: zaak.andereOuder,
        woonplaats: zaak.woonplaats,
        verwijzing: verwezen && verwijzingTerVaststelling(verwezen, concept.inhoud, ligt.aanbod),
        kanaal,
        houdtTegen: await redenTegen(
          opslag,
          besluitvormer,
          ligt,
          verwezen === null
            ? { bevoegdheid: { uitkomst: 'bevoegd', andereOuderNodig: zaak.andereOuder.nodig } }
            : { gezag: verwezen.gezagHoudtTegen },
        ),
      };
    });
    if ('weigering' in gevonden) {
      // Openen zegt alleen of het er ligt; bij het vaststellen telt wat er intussen veranderde.
      throw new JeugdaanvraagNietGevonden();
    }
    return gevonden;
  }

  async stelVast(besluitvormer: Jeugdmedewerker, id: string, gezien: GezieneVersies): Promise<JeugdbesluitVastgesteld> {
    const { gemeente } = besluitvormer;
    const tijdstip = this.nu();
    const regel = (handeling: string) => this.#regel(besluitvormer, handeling, id);

    const dagtekening = dagInNederland(tijdstip);
    const ligtKlaar = (opslag: Jeugdwerkopslag) => aangebodenEnGezien(opslag, besluitvormer, id, gezien, dagtekening);
    const geweigerd = async (opslag: Jeugdwerkopslag, weigering: Error) => {
      await opslag.schrijfAudit(regel(`${VASTSTELLEN} geweigerd`));
      return { weigering };
    };

    // Eerst zonder de bron: wat al niet kan, vraagt geen gezag op.
    const vooraf = await this.transacties.binnen(gemeente, async (opslag) => {
      const ligt = await ligtKlaar(opslag);
      if ('weigering' in ligt) return geweigerd(opslag, ligt.weigering);
      const { aanvraag } = ligt;
      const reden = await redenTegen(
        opslag,
        besluitvormer,
        ligt,
        isVanEenOuder(aanvraag) ? { bevoegdheid: { uitkomst: 'bevoegd', andereOuderNodig: false } } : { gezag: null },
      );
      return reden === null ? { aanvraag } : geweigerd(opslag, new JeugdinvoerGeweigerd(reden));
    });
    if ('weigering' in vooraf) throw vooraf.weigering;
    const oordeelNu = await this.#vraagGezag(gemeente, vooraf.aanvraag, tijdstip);

    const stelVast = () =>
      this.transacties.binnen(gemeente, async (opslag) => {
        await opslag.vergrendelAanvraag(id);
        const ligt = await ligtKlaar(opslag);
        if ('weigering' in ligt) return geweigerd(opslag, ligt.weigering);
        const { aanvraag, concept, aanbod } = ligt;
        const reden = await redenTegen(opslag, besluitvormer, ligt, await oordeelNu(opslag));
        if (reden !== null) return geweigerd(opslag, new JeugdinvoerGeweigerd(reden));

        const zaak = await zaakdeelVan(opslag, aanvraag, dagtekening);
        const vastgesteld = stelBesluitOp(
          await vasteTekstVan(opslag, gemeente, concept.inhoud, aanvraag.weg),
          {
            datumVanOntvangst: aanvraag.datumVanOntvangst,
            voorziening: zaak.voorziening,
            kind: zaak.kind.naam,
            aanbieder: await naamVanAanbieder(opslag, ligt),
            artikelVerordening: await opslag.artikelVerordening(),
            naVerwijzing: isVanEenOuder(aanvraag) ? null : await naVerwijzing(opslag, ligt),
          },
          concept.inhoud,
          dagtekening,
          ligt.nietBehandelen,
        );
        if (vastgesteld === undefined) throw new Error('Een aangeboden besluit is niet volledig');
        const nieuw = {
          aanvraag: id,
          concept: concept.versie,
          actor: besluitvormer.id,
          programmaversie: this.programmaversie,
          rol: ROL,
        } as const;
        // B-007 art. 2:8: via het portaal alleen met instemming, en alleen als de ouder het daar kan openen. Per post maakt pas de
        // verzending het besluit bekend.
        // Na een verwijzing is er geen aanvrager, en gaat er aan elke ouder met gezag een brief (R-114).
        const perPost = kanaalVoor({ instemming: zaak.instemmingPortaal, leeftijd: zaak.kind.leeftijd }) === 'post';
        if (!isVanEenOuder(aanvraag) || perPost) {
          await opslag.voegBesluitToe({ ...nieuw, besluit: vastgesteld, kanaal: 'post', bekendgemaaktOp: null });
          await opslag.schrijfAudit(regel(VASTSTELLEN_VOOR_POST));
          return { klaar: { id, dagtekening, bezwaarTot: null } };
        }
        const besluit = maakBekend(vastgesteld, dagtekening);
        await opslag.voegBesluitToe({ ...nieuw, besluit, kanaal: 'portaal', bekendgemaaktOp: tijdstip });
        // B-007 art. 3:41: aan de aanvrager. [Q] De andere ouder met gezag: daarvoor een taak (R-040).
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          persoon: aanvraag.aanvrager,
          soort: 'besluit',
          inhoud: besluit,
          toegankelijkOp: tijdstip,
        });
        await opslag.schrijfAudit(regel(VASTSTELLEN));
        // Een afwijzing (R-093) en niet behandelen (R-094) hebben geen aanbieder.
        if (concept.inhoud.uitkomst === 'toekenning') {
          await this.berichten.wijsToe(opslag, gemeente, aanvraag, concept.inhoud, aanbod, tijdstip);
        }
        return { klaar: { id, dagtekening, bezwaarTot: besluit.bezwaarTot } };
      });
    const uitkomst = await metAuditBijBezet(
      () => metTweedePoging(stelVast),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${VASTSTELLEN} bezet`)),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.klaar;
  }

  /** Vraagt de bron nu, buiten een transactie. Wat daaruit komt, legt het antwoord vast en oordeelt onder de lock, met de blokkades van dat moment. */
  async #vraagGezag(
    gemeente: GemeenteId,
    aanvraag: JeugdaanvraagMetToewijzing,
    tijdstip: string,
  ): Promise<(opslag: Jeugdwerkopslag) => Promise<Gezagsoordeel>> {
    const { id, jeugdige } = aanvraag;
    if (!isVanEenOuder(aanvraag)) {
      const gevraagd = await this.gezag.vraag(gemeente, aanvraag, 'vaststellen', tijdstip);
      return async (opslag) => ({
        gezag: await redenTegenGezag(opslag, await gevraagd.legVast(opslag), jeugdige),
      });
    }
    const aanvrager = await this.toets.vanDeAanvrager(gemeente, id, 'vaststellen', tijdstip);
    if (aanvrager === undefined) throw new Error('Een aangeboden aanvraag jeugdhulp is verdwenen');
    return async (opslag) => {
      await opslag.vergrendelBlokkade({ ouder: aanvraag.aanvrager, jeugdige });
      await aanvrager.legVast(opslag);
      return { bevoegdheid: aanvrager.bevoegdheid };
    };
  }

  /**
   * Terug naar de consulent, met waarom (AUD-066). De beslistermijn loopt door. Het gezag doet er hier niet toe: er gaat niets naar de
   * ouder. Wie zelf voorbereidde, stuurt ook niet terug (R-043, zoals de toets bij de Wmo).
   */
  async stuurTerug(
    besluitvormer: Jeugdmedewerker,
    id: string,
    gezien: GezieneVersies,
    invoer: string,
  ): Promise<{ readonly id: string }> {
    const { gemeente } = besluitvormer;
    const regel = (handeling: string) => this.#regel(besluitvormer, handeling, id);
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag) => {
          const geweigerd = async (weigering: Error) => {
            await opslag.schrijfAudit(regel(`${TERUGSTUREN} geweigerd`));
            return { weigering };
          };
          await opslag.vergrendelAanvraag(id);
          const ligt = await aangebodenEnGezien(opslag, besluitvormer, id, gezien, this.#vandaag());
          if ('weigering' in ligt) return geweigerd(ligt.weigering);
          if (ligt.voorbereiders.includes(besluitvormer.id)) return geweigerd(new JeugdinvoerGeweigerd('eigen zaak'));
          const toets = toetsTerugstuurreden(invoer);
          if (!toets.geldig) return geweigerd(new JeugdinvoerGeweigerd(toets.fout));
          await opslag.voegTerugsturingToe({
            aanvraag: id,
            concept: ligt.concept.versie,
            beoordeling: ligt.beoordeling.versie,
            reden: toets.reden,
            tijdstip: this.nu(),
            actor: besluitvormer.id,
          });
          await opslag.schrijfAudit(regel(TERUGSTUREN));
          return { klaar: { id } };
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${TERUGSTUREN} bezet`)),
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.klaar;
  }

  #regel(besluitvormer: Jeugdmedewerker, handeling: string, id: string) {
    return auditregelVanMedewerker(besluitvormer, handeling, id, DOEL, JEUGDBESLUIT);
  }

  #vandaag(): Kalenderdatum {
    return kalenderdatum(dagInNederland(this.nu()));
  }
}

/** Wat het besluit over de verwijzing zegt, en over het verschil met wat er is gevraagd (R-114). */
async function naVerwijzing(opslag: Jeugdwerkopslag, { aanvraag, concept, aanbod }: Aangeboden): Promise<NaVerwijzing> {
  const verwijzing = await verwijzingBij(opslag, aanvraag.id);
  return { verwijzer: verwijzing.verwijzer.type, afwijking: afwijkingVan(verwijzing, concept.inhoud, aanbod) };
}

/** Alleen een toekenning heeft een aanbieder. */
async function naamVanAanbieder(opslag: Jeugdwerkopslag, { aanvraag, concept }: Aangeboden): Promise<string | null> {
  if (concept.inhoud.uitkomst !== 'toekenning') return null;
  const aanbieders = await opslag.aanbiedersVoor(aanvraag.voorziening);
  const naam = aanbieders.find((a) => a.id === concept.inhoud.aanbieder)?.naam;
  if (naam === undefined) throw new Error('Het aangeboden besluit noemt een aanbieder zonder product');
  return naam;
}
