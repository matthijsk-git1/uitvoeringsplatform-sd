import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Beslissing, beslissingOver } from '../domain/aanvulling.js';
import { type Bekendmakingskanaal, kanaalBij, maakBekend } from '../domain/bekendmaking.js';
import type { Beoordeling } from '../domain/beoordeling.js';
import { type Bijstandsberekening, nieuweVaststelling, verbruikBij } from '../domain/bijstandsberekening.js';
import { besluitkenmerk, type Besluittekst, redenNietBesluiten, terugstuurfout } from '../domain/inkomensbesluit.js';
import type { Vervolg } from '../domain/vervolg.js';
import { opBeslisdatum } from '../domain/toewijzen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  type BijstandszaakVoorDeConsulent,
  type DocumentBijDeAanvraag,
  haalInhoud,
  toonDocument,
} from './bijstand-behandelen.js';
import { inwonerVan } from './voortgang.js';
import { DraagkrachtVeranderd, InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { type Vervolgfeit, vervolgfeiten } from './vervolg-lezen.js';
import { DRAAGKRACHT } from './bijstand-berekenen.js';
import { BETALING, zetBetalingKlaar } from './bijstand-betalen.js';
import { type Werkuitkomst, werkOnderLock } from './eigen-aanvraag.js';
import { BESLUIT, type Besluitoverzicht, EERSTE_BESLUIT, eerstLatenReageren } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type {
  AanvraagMetToewijzing,
  Besluitconcept,
  Besluitversie,
  Inkomenswerkopslag,
  Inkomenswerktransacties,
} from './inkomenswerkopslag.js';
import { leesOpenBesluit, type OpenBesluit } from './vervolgbesluitstukken.js';
import { personenBij } from './partner.js';

// R-068 Vaststellen of terugsturen, door de inkomensbesluitvormer (docs/context/inkomen/regels.md; ADR-0047). Hij werkt op rol en doel, zonder toewijzing, en
// ziet alleen wat nu ter vaststelling is aangeboden. Elke weigering op een nummer is "bestaat niet", met één auditregel (V-I14).
// Onder de lock leest het systeem alles opnieuw: is er na het aanbieden iets veranderd, dan is er geen besluit. Wie voorbereidde, stelt nooit vast en stuurt
// ook niet terug; de database weigert het ook (IN-E1).
// Een later besluit, over terugvorderen, gaat dezelfde weg (R-070): hij noemt steeds welk besluit in de reeks hij zag.
// Bekendmaken is een aparte stap (R-068; plan, 6d): tot dan heeft het besluit nog geen gevolg voor de inwoner (B-007 art. 3:40).

const DOEL: Doel = 'inkomensbesluit nemen';
const ROL = 'inkomensbesluitvormer';

/** Een regel in de lijst: zonder inwoner en zonder bedrag. */
export interface BijstandsbesluitInDeLijst {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** Welk besluit in de reeks bij de aanvraag (ADR-0047); vanaf 2 gaat het over terugvorderen. */
  readonly volgnummer: number;
  readonly datumVanOntvangst: Kalenderdatum;
  /** Null bij een later besluit: daar vroeg niemand om, dus er loopt geen beslistermijn. */
  readonly beslissing: Beslissing | null;
  /** Bij niet behandelen: de laatste dag om het besluit bekend te maken (B-007 art. 4:5 lid 4). Anders null. */
  readonly bekendTotEnMet: Kalenderdatum | null;
}

export const BIJSTANDSBESLUIT_IN_DE_LIJST_VELDEN = [
  'id',
  'zaaknummer',
  'volgnummer',
  'datumVanOntvangst',
  'beslissing',
  'bekendTotEnMet',
] as const satisfies readonly (keyof BijstandsbesluitInDeLijst)[];

/** Wat de besluitvormer nodig heeft om het besluit te beoordelen. Nooit een BSN of een rekeningnummer. */
export interface BijstandsbesluitTerVaststelling extends BijstandsbesluitInDeLijst {
  /** De aangeboden versie; vaststellen kan alleen met wat de besluitvormer zag. */
  readonly versie: number;
  readonly inwoner: BijstandszaakVoorDeConsulent['inwoner'];
  /** De brief zoals ze wordt, nog zonder kenmerk en dagtekening. */
  readonly tekst: Besluittekst;
  /** Null bij een later besluit: dat rust op de feiten van na de toekenning. */
  readonly beoordeling: Beoordeling | null;
  /** Met de gebruikte bedragen en hun bron; null als er niets te rekenen was, en bij een later besluit. */
  readonly berekening: Bijstandsberekening | null;
  /** Alleen bij een later besluit: het verschil, en de feiten van na de toekenning (R-070). */
  readonly vervolg: (Vervolg & { readonly feiten: readonly Vervolgfeit[] }) | null;
  readonly documenten: readonly DocumentBijDeAanvraag[];
  /** De inwoner krijgt misschien eerst gelegenheid te reageren (R-063); de besluitvormer beoordeelt dat ook. */
  readonly eerstLatenReageren: boolean;
  /** Hoe het besluit de inwoner bereikt; per post maakt vaststellen het nog niet bekend. */
  readonly kanaal: Bekendmakingskanaal;
  /** Waarom deze medewerker dit besluit niet vaststelt of terugstuurt, of null. */
  readonly houdtTegen: 'eigen zaak' | null;
}

export const BIJSTANDSBESLUIT_TER_VASTSTELLING_VELDEN = [
  ...BIJSTANDSBESLUIT_IN_DE_LIJST_VELDEN,
  'versie',
  'inwoner',
  'tekst',
  'beoordeling',
  'berekening',
  'vervolg',
  'documenten',
  'eerstLatenReageren',
  'kanaal',
  'houdtTegen',
] as const satisfies readonly (keyof BijstandsbesluitTerVaststelling)[];

export interface BijstandsbesluitVastgesteld {
  readonly id: string;
  readonly kenmerk: string;
  readonly dagtekening: Kalenderdatum;
  /** De laatste dag waarop bezwaar kan; null als het besluit nog per post moet worden verstuurd. */
  readonly bezwaarTot: Kalenderdatum | null;
}

/** Wat het eerst besloten moet zijn bovenaan. [P] Een later besluit heeft geen termijn, en staat daarna. */
function opTermijn(a: BijstandsbesluitInDeLijst, b: BijstandsbesluitInDeLijst): number {
  const [x, y] = [a.beslissing, b.beslissing];
  if (x !== null && y !== null) return opBeslisdatum({ ...a, beslissing: x }, { ...b, beslissing: y });
  return x === y ? (a.id < b.id ? -1 : 1) : x === null ? 1 : -1;
}

interface Aangeboden {
  readonly aanvraag: AanvraagMetToewijzing;
  readonly open: OpenBesluit;
  readonly concept: Besluitconcept;
  readonly tekst: Besluittekst;
}

export class Bijstandsbesluiten {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Welke versie van het programma draait; komt bij het besluit te staan (AUD-073). */
    private readonly programmaversie: string,
    /** Een willekeurige UUID: het ID van het bericht staat in de link van de mail, en het kenmerk van een betaling is niet te raden. */
    private readonly nieuwId: () => string,
  ) {}

  /** Wat nu op vaststellen wacht, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async lijst(besluitvormer: Inkomensmedewerker): Promise<BijstandsbesluitInDeLijst[]> {
    if (!heeftDoel(besluitvormer, ROL, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(besluitvormer.gemeente, async (opslag) => {
      const regels: BijstandsbesluitInDeLijst[] = [];
      for (const aanvraag of await opslag.aanvragenMetAanbieding()) {
        const open = await leesOpenBesluit(opslag, aanvraag, besluitvormer.gemeente, this.#vandaag());
        if (open.stand === 'wacht op vaststellen') regels.push(await this.#regelVan(opslag, aanvraag, open));
      }
      regels.sort(opTermijn);
      for (const { id } of regels) await opslag.schrijfAudit(this.#regel(besluitvormer, 'raadplegen', id));
      return regels;
    });
  }

  inzien(besluitvormer: Inkomensmedewerker, id: string): Promise<BijstandsbesluitTerVaststelling> {
    return this.#lees(besluitvormer, id, async (opslag, { aanvraag, open, concept, tekst }) => {
      const { eerste, later } = open;
      const gelezen: BijstandsbesluitTerVaststelling = {
        ...(await this.#regelVan(opslag, aanvraag, open)),
        versie: concept.versie,
        inwoner: await inwonerVan(opslag, aanvraag),
        tekst,
        beoordeling: eerste?.beoordeling ?? null,
        berekening: eerste?.berekening ?? null,
        vervolg: later?.vervolg
          ? { ...later.vervolg, feiten: await vervolgfeiten(opslag, id, later.bijBesluit) }
          : null,
        documenten: (await opslag.documenten(id)).map(toonDocument),
        eerstLatenReageren: eerste !== null && (await eerstLatenReageren(opslag, aanvraag, eerste, this.#vandaag())),
        kanaal: kanaalBij(aanvraag),
        houdtTegen: redenNietBesluiten(besluitvormer.id, open.voorbereiders),
      };
      await opslag.schrijfAudit(this.#regel(besluitvormer, 'raadplegen', id));
      return gelezen;
    });
  }

  /** De inhoud van een stuk bij een aangeboden besluit (R-072). Eerst de inhoud, dan de auditregel. */
  haalDocument(besluitvormer: Inkomensmedewerker, id: string, document: string): Promise<Documentinhoud> {
    return this.#lees(besluitvormer, id, async (opslag) => {
      const inhoud = await haalInhoud(opslag, this.inhoudsopslag, besluitvormer.gemeente, id, document);
      if (inhoud === undefined) return undefined;
      await opslag.schrijfAudit(
        auditregelVanMedewerker(besluitvormer, 'raadplegen', document, DOEL, 'inkomensdocument'),
      );
      return inhoud;
    });
  }

  /** `gezien` is het besluit en de versie die de besluitvormer zag. */
  stelVast(besluitvormer: Inkomensmedewerker, id: string, gezien: Besluitversie): Promise<BijstandsbesluitVastgesteld> {
    return this.#beslis<BijstandsbesluitVastgesteld>(
      besluitvormer,
      id,
      gezien,
      'vaststellen',
      async (opslag, { aanvraag, open, tekst }) => {
        const { volgnummer } = open;
        const tijdstip = this.nu();
        const dagtekening = dagInNederland(tijdstip);
        const kenmerk = besluitkenmerk(dagtekening, await opslag.volgendKenmerknummer());
        const besluit = { ...tekst, kenmerk, dagtekening };
        const vastgelegd = {
          aanvraag: id,
          volgnummer,
          actor: besluitvormer.id,
          tijdstip,
        };
        await opslag.voegInkomensbesluitToe({
          ...vastgelegd,
          versie: gezien.versie,
          besluit,
          programmaversie: this.programmaversie,
          rol: ROL,
        });
        // Een later besluit verandert het verbruik niet (R-070, J15).
        if (open.eerste !== null) await this.#verbruikDraagkracht(opslag, besluitvormer, aanvraag, open.eerste);
        // Zonder instemming maakt pas de verzending per post het besluit bekend (`bijstandsbesluit-versturen.ts`).
        if (kanaalBij(aanvraag) === 'post') return { klaar: { id, kenmerk, dagtekening, bezwaarTot: null } };
        const bekendmaking = maakBekend('portaal', dagtekening);
        const { bezwaarTot } = bekendmaking;
        await opslag.voegBekendmakingToe({ ...vastgelegd, ...bekendmaking });
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          soort: 'besluit',
          inhoud: { ...besluit, volgnummer, bezwaarTot },
          toegankelijkOp: tijdstip,
        });
        await opslag.schrijfAudit(this.#regel(besluitvormer, 'bekendmaken', `${id}/${volgnummer}`));
        const betaling = await zetBetalingKlaar(opslag, aanvraag, besluit, { ...vastgelegd, uuid: this.nieuwId() });
        if (betaling !== null) {
          await opslag.schrijfAudit(auditregelVanMedewerker(besluitvormer, 'klaarzetten', betaling, DOEL, BETALING));
        }
        return { klaar: { id, kenmerk, dagtekening, bezwaarTot } };
      },
    );
  }

  /** In dezelfde transactie als het besluit: de periode als die er nog niet is, en wat dit besluit ervan verbruikt (R-065). Een concept verbruikt niets. */
  async #verbruikDraagkracht(
    opslag: Inkomenswerkopslag,
    besluitvormer: Inkomensmedewerker,
    aanvraag: AanvraagMetToewijzing,
    { berekening, rustOp, concept }: Besluitoverzicht,
  ): Promise<void> {
    if (berekening === null || rustOp.berekening === null || concept === undefined) return;
    const { kern } = concept;
    const { id } = aanvraag;
    await opslag.voegDraagkrachtverbruikToe({
      aanvraag: id,
      personen: personenBij(aanvraag),
      periode: berekening.periode,
      besluit: EERSTE_BESLUIT,
      berekening: rustOp.berekening,
      vaststelling: nieuweVaststelling(berekening),
      eigenKosten: verbruikBij(berekening, kern.soort === 'toekenning' ? kern.bedrag : null),
      andereKosten: berekening.invoer.andereKosten,
      actor: besluitvormer.id,
      tijdstip: this.nu(),
    });
    const object = `${id}/${EERSTE_BESLUIT}`;
    await opslag.schrijfAudit(auditregelVanMedewerker(besluitvormer, 'verbruiken', object, DOEL, DRAAGKRACHT));
  }

  /** Terug naar de consulent, met waarom. De beslistermijn loopt door. */
  stuurTerug(
    besluitvormer: Inkomensmedewerker,
    id: string,
    gezien: Besluitversie,
    reden: string,
  ): Promise<{ readonly id: string }> {
    return this.#beslis(besluitvormer, id, gezien, 'terugsturen', async (opslag) => {
      const fout = terugstuurfout(reden);
      if (fout !== null) return { weigering: new InkomensinvoerGeweigerd(fout) };
      await opslag.voegInkomensterugsturingToe({
        aanvraag: id,
        ...gezien,
        reden: reden.trim(),
        actor: besluitvormer.id,
        tijdstip: this.nu(),
      });
      return { klaar: { id } };
    });
  }

  /** De aanvraag als ze nu ter vaststelling ligt, of waarom niet. */
  async #aangeboden(
    opslag: Inkomenswerkopslag,
    besluitvormer: Inkomensmedewerker,
    id: string,
    /** Welk besluit hij zag; leeg bij het openen. */
    volgnummer?: number,
  ): Promise<Werkuitkomst<Aangeboden>> {
    const aanvraag = heeftDoel(besluitvormer, ROL, DOEL) ? await opslag.aanvraag(id) : undefined;
    if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
    const open = await leesOpenBesluit(opslag, aanvraag, besluitvormer.gemeente, this.#vandaag());
    const { stand, concept, tekst } = open;
    if (volgnummer !== undefined && volgnummer < open.volgnummer) {
      return { weigering: new InkomensstandPastNiet('besluit vastgesteld') };
    }
    // Wat nooit is aangeboden, bestaat voor hem niet; wat intussen weer bij de consulent ligt, is veranderd.
    if (!open.ooitAangeboden || (volgnummer ?? open.volgnummer) !== open.volgnummer)
      return { weigering: new InkomensaanvraagNietGevonden() };
    if (open.besluit !== undefined) return { weigering: new InkomensstandPastNiet('besluit vastgesteld') };
    if (stand === 'teruggestuurd') return { weigering: new InkomensstandPastNiet('teruggestuurd') };
    if (stand !== 'wacht op vaststellen' || concept === undefined || tekst === null) {
      const draagkrachtNu = open.eerste?.draagkrachtNu ?? null;
      if (draagkrachtNu !== null) return { weigering: new DraagkrachtVeranderd(draagkrachtNu) };
      if (open.veranderd) return { weigering: new InkomensstandPastNiet('onderbouwing veranderd') };
      const reden = open.inrichtingVeranderd ? 'inrichting veranderd' : 'besluit veranderd';
      return { weigering: new InkomensstandPastNiet(reden) };
    }
    return { klaar: { aanvraag, open, concept, tekst } };
  }

  /** Openen zegt alleen of het er ligt; waarom niet, hoort hij pas bij het vaststellen. */
  async #lees<T>(
    besluitvormer: Inkomensmedewerker,
    id: string,
    werk: (opslag: Inkomenswerkopslag, ligt: Aangeboden) => Promise<T | undefined>,
  ): Promise<T> {
    const gevonden = await this.transacties.binnen(besluitvormer.gemeente, async (opslag) => {
      const ligt = await this.#aangeboden(opslag, besluitvormer, id);
      const uitkomst = 'klaar' in ligt ? await werk(opslag, ligt.klaar) : undefined;
      if (uitkomst === undefined) {
        await opslag.schrijfAudit(this.#regel(besluitvormer, 'raadplegen geweigerd', id));
      }
      return uitkomst;
    });
    if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
    return gevonden;
  }

  /** Vaststellen en terugsturen: onder de lock, precies zoals hij het las, en nooit in een eigen zaak. */
  #beslis<T>(
    besluitvormer: Inkomensmedewerker,
    id: string,
    { volgnummer, versie }: Besluitversie,
    handeling: 'vaststellen' | 'terugsturen',
    werk: (opslag: Inkomenswerkopslag, ligt: Aangeboden) => Promise<Werkuitkomst<T>>,
  ): Promise<T> {
    const regel = (wat: string, object = id) => this.#regel(besluitvormer, wat, object);
    return werkOnderLock(
      this.transacties,
      besluitvormer,
      regel,
      handeling,
      async (opslag) => {
        // De inwoner en de partner van een aanvraag veranderen nooit. Eerst hun locks, altijd in dezelfde volgorde, dan die op de aanvraag: twee besluiten over
        // dezelfde inwoner wachten op elkaar, ook als de een nu de aanvrager is en straks de partner (R-099).
        const aanvraag = heeftDoel(besluitvormer, ROL, DOEL) ? await opslag.aanvraag(id) : undefined;
        if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
        for (const persoon of [...personenBij(aanvraag)].sort()) await opslag.vergrendelInwoner(persoon);
        await opslag.vergrendelAanvraag(id);
        return this.#aangeboden(opslag, besluitvormer, id, volgnummer);
      },
      async (opslag, ligt) => {
        if (ligt.concept.versie !== versie) return { weigering: new InkomensstandPastNiet('besluit veranderd') };
        const reden = redenNietBesluiten(besluitvormer.id, ligt.open.voorbereiders);
        if (reden !== null) return { weigering: new InkomensinvoerGeweigerd(reden) };
        const uitkomst = await werk(opslag, ligt);
        if ('klaar' in uitkomst) await opslag.schrijfAudit(regel(handeling, `${id}/${volgnummer}`));
        return uitkomst;
      },
    );
  }

  async #regelVan(
    opslag: Inkomenswerkopslag,
    aanvraag: AanvraagMetToewijzing,
    { volgnummer, eerste }: OpenBesluit,
  ): Promise<BijstandsbesluitInDeLijst> {
    const later = volgnummer > EERSTE_BESLUIT;
    const { id, zaaknummer, datumVanOntvangst } = aanvraag;
    const aanvulling = (await opslag.aanvullingen([id])).get(id);
    const beslissing = beslissingOver(datumVanOntvangst, aanvulling, this.#vandaag());
    const bekendTotEnMet = eerste?.concept?.keuzes.nietBehandelen
      ? (eerste.kanNietBehandelen?.bekendTotEnMet ?? null)
      : null;
    return { id, zaaknummer, volgnummer, datumVanOntvangst, beslissing: later ? null : beslissing, bekendTotEnMet };
  }

  #regel(besluitvormer: Inkomensmedewerker, handeling: string, id: string) {
    return auditregelVanMedewerker(besluitvormer, handeling, id, DOEL, BESLUIT);
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}
