import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { type Aanbod, periodenUit, type Productrij, voorHulpOp } from '../../berichtenverkeer/domain/aanbod.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { vandaagInNederland } from '../../klok.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type {
  NieuwBerichtVanDeAanvraag,
  Sluithandeling,
  VastgelegdeDoorsturing,
  VerstrektVerslag,
} from '../../wmo-melding/application/meldingpoort.js';
import type { EindeZonderBesluit, MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import type { AanleidingRetourtaak } from '../../wmo-melding/domain/taak.js';
import type { Voorziening } from '../domain/aanvraag.js';
import { type Toetsinstelling } from '../domain/conceptbeschikking.js';
import type { Toewijzing } from '../domain/toewijzing.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type {
  Aanbieding,
  Beschikkingopslag,
  Beschikkingtransacties,
  Conceptversie,
  IngesteldProduct,
  Instelling,
  NieuwUitgaandBericht,
  Toets,
  VastgelegdeIntrekking,
  VastgelegdReactieverzoek,
  VastgelegdUitstel,
  VastgelegdeAanvulling,
  VastgesteldeBeschikking,
  Vaststelling,
  Verzending,
} from './beschikkingopslag.js';

/** Zoals migratie 0032 voor Vlietdorp. */
const VANAF_HET_BEGIN = {
  volgnummer: 1,
  aanbieder: 'aanbieder-vlietdorp',
  geldtVan: null,
  laatsteDag: null,
  ingetrokken: false,
};

/**
 * De aanvraag in het geheugen, met alles-of-niets per transactie. Voor de unittests; de echte transactie, de unieke
 * sleutel en de rechten zitten in de integratietest.
 *
 * De lock op de melding (ADR-0033): `vergrendelMelding` wacht tot geen andere transactie de melding vasthoudt, en
 * houdt hem dan vast tot het einde van de eigen transactie. Wie schrijft zonder die lock, krijgt een fout. Zo valt
 * een vergeten lock op in een unittest (LES-0015).
 */
export class GeheugenAanvraagopslag implements Beschikkingtransacties {
  meldingen: (MeldingGegevens & { readonly eersteVerstrekking: string | null })[] = [];
  /** Melding naar persoon met de rol cliënt. */
  cliënten = new Map<string, string>();
  instemmingen = new Set<string>();
  /** Wat er na het aanvragen bij kwam, zoals in de tabel. */
  latereInstemmingen: { persoon: string; tijdstip: string; herkomst: string }[] = [];
  signaalgrenzen: Signaalgrensrij[] = [];
  voorzieningen: Voorziening[] = [
    { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    { id: 'begeleiding', naam: 'begeleiding' },
  ];
  aanvragen: OpgeslagenAanvraag[] = [];
  /** De instelling van de gemeente; undefined als ze niet is ingesteld. Standaard zoals Vlietdorp. */
  instelling: Instelling | undefined = {
    toets: 'altijd' satisfies Toetsinstelling,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    gemeentecode: '0518',
    voorbereiderMagVaststellen: false,
  };
  /** De beheerder wijzigt de instelling van de gemeente. */
  stelIn(anders: Partial<Instelling>): void {
    if (this.instelling === undefined) throw new Error('De geheugenopslag heeft geen instelling');
    this.instelling = { ...this.instelling, ...anders };
  }
  /** Per voorziening het product en de aanbieder (K8); synthetisch, zoals migratie 0032 voor Vlietdorp. */
  producten = new Map<string, Productrij[]>([
    ['hulp-bij-het-huishouden', [{ ...VANAF_HET_BEGIN, categorie: '01', code: 'VH01' }]],
    ['begeleiding', [{ ...VANAF_HET_BEGIN, categorie: '02', code: 'VB01' }]],
  ]);
  /** Een vastlegging erbij; de laatste telt (R-075 van wmo-melding). Zonder `geldtVan` geldt ze vanaf het begin. */
  #legVast(voorziening: string, anders: Partial<Productrij>): void {
    const rijen = this.producten.get(voorziening) ?? [];
    const vorige = rijen.at(-1);
    if (vorige === undefined) throw new Error(`Geen product bij ${voorziening}`);
    const rij = { ...vorige, geldtVan: null, ingetrokken: false, ...anders, volgnummer: rijen.length + 1 };
    if (!this.agbCodes.has(rij.aanbieder)) {
      throw new Error('Een product van een onbekende aanbieder (foreign key in de database)');
    }
    this.producten.set(voorziening, [...rijen, rij]);
  }
  /** De gemeente kiest een andere aanbieder of een ander product voor deze voorziening, zo nodig pas vanaf een dag. */
  wijzigProduct(voorziening: string, anders: Partial<Aanbod>, geldtVan: Kalenderdatum | null = null): void {
    this.#legVast(voorziening, { ...anders, geldtVan });
  }
  /** Wat op deze dag zou ingaan, gaat niet door. */
  trekProductIn(voorziening: string, geldtVan: Kalenderdatum): void {
    this.#legVast(voorziening, { geldtVan, ingetrokken: true });
  }
  /** De gemeente legt vast tot en met welke dag hulp met dit product nog kan ingaan. */
  stopProduct(voorziening: string, laatsteDag: Kalenderdatum | null): void {
    this.#legVast(voorziening, { laatsteDag });
  }
  /** Het product voor hulp die op deze dag ingaat. */
  productOp(voorziening: string, ingangsdatum: Kalenderdatum | null): IngesteldProduct | undefined {
    const gevonden = voorHulpOp(
      periodenUit(this.producten.get(voorziening) ?? []),
      ingangsdatum ?? vandaagInNederland(),
    );
    if (gevonden === undefined) return undefined;
    const { aanbieder, categorie, code, laatsteDag } = gevonden.product;
    const agbCode = this.agbCodes.get(aanbieder) ?? '';
    return { aanbieder, agbCode, categorie, code, laatsteDag, eersteDag: gevonden.eersteDag };
  }
  /** Persoon naar BSN; wie er niet in staat, heeft geen BSN. */
  bsns = new Map<string, string>();
  toewijzingen: Toewijzing[] = [];
  uitgaand: NieuwUitgaandBericht[] = [];
  /** Bericht-ID naar de uitkomst van het retourbericht; de verzender schrijft ze, hier zet een test ze. */
  retouren = new Map<string, 'goedgekeurd' | 'afgekeurd'>();
  /** Berichten die de keten aannam (de verzender schrijft de poging; hier zet een test ze). */
  aangenomen = new Set<string>();
  /** Per bericht: wanneer de laatste poging begon waarvan de uitkomst niet vaststaat (AUD-044). */
  uitkomstOnbekend = new Map<string, string>();
  /** De taken `retourbericht` (de verzender maakt ze, hier zet een test ze) en hun afhandeling. */
  retourtaken: {
    readonly id: string;
    readonly melding: string;
    readonly uitgaandBericht: string;
    /** Standaard `afgekeurd`. */
    readonly aanleiding?: AanleidingRetourtaak;
  }[] = [];
  taakafhandelingen: {
    readonly taak: string;
    readonly door: string;
    readonly tijdstip: string;
    readonly reden?: string;
  }[] = [];
  /** Aanbieder naar AGB-code (synthetisch). */
  agbCodes = new Map<string, string>([
    ['aanbieder-vlietdorp', '00000001'],
    ['aanbieder-noord', '00000002'],
  ]);
  /** Aanbieder naar naam (synthetisch). */
  aanbiedernamen = new Map<string, string>([
    ['aanbieder-vlietdorp', 'Aanbieder Vlietdorp (synthetisch)'],
    ['aanbieder-noord', 'Aanbieder Noord (synthetisch)'],
  ]);
  /** De reeksen: zoals in de database loopt een nummer niet terug als de transactie mislukt. */
  laatsteToewijzingsnummer = 0;
  laatsteBerichtidentificatie = 0;
  /** Per aanvraag: de versies van het concept, de aanbiedingen en de toetsen. Alleen toevoegen. */
  versies: (Conceptversie & { readonly aanvraag: string })[] = [];
  aanbiedingen: (Aanbieding & { readonly aanvraag: string })[] = [];
  toetsen: (Toets & { readonly aanvraag: string })[] = [];
  beschikkingen: (VastgesteldeBeschikking & { readonly aanvraag: string })[] = [];
  verzendingen: (Verzending & { readonly aanvraag: string })[] = [];
  intrekkingen: (VastgelegdeIntrekking & { readonly aanvraag: string })[] = [];
  reactieverzoeken: (Omit<VastgelegdReactieverzoek, 'reactie'> & { readonly aanvraag: string })[] = [];
  reacties: (NonNullable<VastgelegdReactieverzoek['reactie']> & {
    readonly aanvraag: string;
    readonly volgnummer: number;
  })[] = [];
  uitstel: (VastgelegdUitstel & { readonly aanvraag: string })[] = [];
  aanvulverzoeken: (VastgelegdeAanvulling['verzoek'] & { readonly aanvraag: string })[] = [];
  ontvangsten: (VastgelegdeAanvulling['ontvangen'][number] & { readonly aanvraag: string })[] = [];
  /** Persoon naar naam en geboortedatum. */
  personen = new Map<string, PersoonInHetKort>();
  /** Melding naar de laatst verstrekte versie van het verslag. */
  verslagen = new Map<string, VerstrektVerslag>();
  /** Melding naar het aantal open correctieverzoeken; wie er niet in staat, heeft er geen. */
  openCorrectieverzoeken = new Map<string, number>();
  /** Melding naar wie aan het verslag schreef. */
  verslagauteurs = new Map<string, readonly string[]>();
  doorsturingen: (VastgelegdeDoorsturing & { readonly melding: string })[] = [];
  sluithandelingen: (Sluithandeling & { readonly melding: string })[] = [];
  /** Medewerker naar weergavenaam. */
  medewerkers = new Map<string, string>();
  berichten: NieuwBerichtVanDeAanvraag[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  readonly #locks = new Map<string, Promise<void>>();

  #vaststelling(aanvraag: string): Vaststelling | undefined {
    const b = this.beschikkingen.find((x) => x.aanvraag === aanvraag);
    if (b === undefined) return undefined;
    const { dagtekening, kanaal } = b;
    const verzonden = this.verzendingen.find((v) => v.aanvraag === aanvraag)?.verzondenOp ?? null;
    return { dagtekening, kanaal, bekendgemaaktOp: kanaal === 'post' ? verzonden : dagtekening };
  }

  eindeVan(melding: string): EindeZonderBesluit | null {
    const doorsturing = this.doorsturingen.find((d) => d.melding === melding);
    if (doorsturing !== undefined) return { soort: 'doorgestuurd', op: doorsturing.doorgestuurdOp };
    const laatste = this.sluithandelingen.filter((h) => h.melding === melding).at(-1);
    return laatste?.handeling === 'gesloten' ? { soort: 'gesloten', op: dagInNederland(laatste.op) } : null;
  }

  aanvullingBij(aanvraag: string): VastgelegdeAanvulling | undefined {
    const verzoek = this.aanvulverzoeken.find((v) => v.aanvraag === aanvraag);
    if (verzoek === undefined) return undefined;
    const ontvangen = this.ontvangsten.filter((o) => o.aanvraag === aanvraag).sort((a, b) => a.stuk - b.stuk);
    const { stukken, gevraagdOp, uiterlijk, kanaal, door, op } = verzoek;
    return { verzoek: { stukken, gevraagdOp, uiterlijk, kanaal, door, op }, ontvangen };
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T> {
    const momentopname = () => ({
      aanvragen: [...this.aanvragen],
      versies: [...this.versies],
      aanbiedingen: [...this.aanbiedingen],
      toetsen: [...this.toetsen],
      beschikkingen: [...this.beschikkingen],
      verzendingen: [...this.verzendingen],
      intrekkingen: [...this.intrekkingen],
      reactieverzoeken: [...this.reactieverzoeken],
      reacties: [...this.reacties],
      uitstel: [...this.uitstel],
      aanvulverzoeken: [...this.aanvulverzoeken],
      ontvangsten: [...this.ontvangsten],
      doorsturingen: [...this.doorsturingen],
      sluithandelingen: [...this.sluithandelingen],
      meldingen: [...this.meldingen],
      berichten: [...this.berichten],
      toewijzingen: [...this.toewijzingen],
      uitgaand: [...this.uitgaand],
      taakafhandelingen: [...this.taakafhandelingen],
      audit: [...this.audit],
    });
    let kopie = momentopname();
    const vast = new Set<string>();
    let geefVrij = (): void => undefined;
    const klaar = new Promise<void>((los) => {
      geefVrij = los;
    });
    const eisLock = (melding: string): void => {
      if (!vast.has(melding)) throw new Error(`schrijven zonder lock op de melding (ADR-0033): ${melding}`);
    };

    const opslag: Beschikkingopslag = {
      vergrendelMelding: async (id) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!vast.has(id)) {
          for (let ander = this.#locks.get(id); ander !== undefined; ander = this.#locks.get(id)) await ander;
          this.#locks.set(id, klaar);
          // De lock is de eerste stap: wat hierna terug moet, begint nu.
          if (vast.size === 0) kopie = momentopname();
          vast.add(id);
        }
        const gevonden = this.meldingen.find((m) => m.id === id);
        return gevonden && { ...gevonden, gesloten: this.eindeVan(id)?.soort === 'gesloten' };
      },
      zaaknummers: async (meldingen) =>
        new Map(this.meldingen.filter((m) => meldingen.includes(m.id)).map((m) => [m.id, m.zaaknummer])),
      cliëntVan: async (melding) => this.cliënten.get(melding),
      heeftInstemming: async (persoon) => this.instemmingen.has(persoon),
      voegInstemmingBijAanvragenToe: async (persoon) => void this.instemmingen.add(persoon),
      voegLatereInstemmingToe: async (persoon, tijdstip) => {
        this.instemmingen.add(persoon);
        this.latereInstemmingen.push({ persoon, tijdstip, herkomst: 'later in het portaal' });
      },
      voorziening: async (id) => this.voorzieningen.find((v) => v.id === id),
      aanvraagBij: async (melding) => this.aanvragen.find((a) => a.melding === melding),
      voegAanvraagToe: async (aanvraag) => {
        eisLock(aanvraag.melding);
        // Zoals de unieke sleutel in de database: één aanvraag per melding (PL2).
        if (this.aanvragen.some((a) => a.melding === aanvraag.melding)) {
          throw new Error('al een aanvraag bij deze melding (unique in de database)');
        }
        this.aanvragen.push(aanvraag);
      },
      voegAanvraagberichtToe: async (bericht) => {
        eisLock(bericht.melding);
        this.berichten.push(bericht);
      },
      heeftIntrekkingsbericht: async (melding) =>
        this.berichten.some((b) => b.melding === melding && b.soort === 'aanvraag ingetrokken'),
      eindeVan: async (melding) => this.eindeVan(melding),
      doorsturing: async (melding) => {
        const gevonden = this.doorsturingen.find((d) => d.melding === melding);
        if (gevonden === undefined) return undefined;
        const { soort, naar, doorgestuurdOp, reden, door, op } = gevonden;
        return { soort, naar, doorgestuurdOp, reden, door, op };
      },
      voegDoorsturingToe: async (melding, doorsturing) => {
        eisLock(melding);
        if (this.doorsturingen.some((d) => d.melding === melding)) {
          throw new Error('deze melding is al doorgestuurd (primaire sleutel in de database)');
        }
        this.doorsturingen.push({ ...doorsturing, melding });
      },
      sluithandelingen: async (melding) => this.sluithandelingen.filter((h) => h.melding === melding),
      voegSluithandelingToe: async (melding, handeling) => {
        eisLock(melding);
        const eerder = this.sluithandelingen.filter((h) => h.melding === melding);
        // Zoals de sleutel en de controle in de database: sluiten en heropenen wisselen elkaar af.
        if (
          handeling.volgnummer !== eerder.length + 1 ||
          handeling.handeling === (eerder.at(-1)?.handeling ?? 'heropend')
        ) {
          throw new Error('sluiten en heropenen wisselen elkaar af (controle in de database)');
        }
        this.sluithandelingen.push({ ...handeling, melding });
      },
      zaakLooptDoor: async (zaaknummer, cliënt, nietDeze) => {
        const zaak = this.meldingen.find(
          (m) => m.zaaknummer === zaaknummer && m.id !== nietDeze && this.cliënten.get(m.id) === cliënt,
        );
        if (zaak === undefined) return false;
        // Zoals `nowait` in de echte opslag.
        if (this.bezet.has(zaak.id) || this.#locks.has(zaak.id)) throw new MeldingBezet();
        return zaak.status !== 'afgerond' && this.eindeVan(zaak.id) === null;
      },
      heeftEindebericht: async (melding, soort, op) =>
        this.berichten.some((b) => b.melding === melding && b.soort === soort && b.toegankelijkOp === op),
      naamVanMedewerker: async (medewerker) => this.medewerkers.get(medewerker) ?? null,
      laatsteVerstrekteVersie: async (melding) => this.verslagen.get(melding),
      laatsteVerslagversies: async (meldingen) =>
        new Map(
          meldingen.flatMap((m) => {
            const verslag = this.verslagen.get(m);
            return verslag === undefined ? [] : [[m, verslag.versie] as const];
          }),
        ),
      aantalOpenCorrectieverzoeken: async (melding) => this.openCorrectieverzoeken.get(melding) ?? 0,
      verslagauteurs: async (melding) => this.verslagauteurs.get(melding) ?? [],
      aanvraag: async (id) => this.aanvragen.find((a) => a.id === id),
      signaalgrenzen: async () => this.signaalgrenzen,
      voorzieningen: async () => [...this.voorzieningen].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
      instelling: async () => this.instelling,
      conceptversies: async (aanvraag) =>
        this.versies.filter((v) => v.aanvraag === aanvraag).sort((a, b) => a.volgnummer - b.volgnummer),
      besluitverloop: async (melding) => {
        const a = this.aanvragen.find((x) => x.melding === melding);
        if (!a) return undefined;
        return {
          aanvraag: a.id,
          aanvraagdatum: a.aanvraagdatum,
          aanbiedingen: this.aanbiedingen
            .filter((x) => x.aanvraag === a.id)
            .map((x) => {
              const toets = this.toetsen.find((t) => t.aanvraag === a.id && t.volgnummer === x.volgnummer);
              return { op: x.op, toets: toets ? { op: toets.op, uitkomst: toets.uitkomst } : null };
            }),
          vaststelling: this.#vaststelling(a.id) ?? null,
          intrekking: this.intrekkingen.find((i) => i.aanvraag === a.id) ?? null,
        };
      },
      aanbiedingen: async (aanvraag) => this.aanbiedingen.filter((a) => a.aanvraag === aanvraag),
      toetsen: async (aanvraag) => this.toetsen.filter((t) => t.aanvraag === aanvraag),
      vaststelling: async (aanvraag) => this.#vaststelling(aanvraag),
      intrekking: async (aanvraag) => {
        const gevonden = this.intrekkingen.find((i) => i.aanvraag === aanvraag);
        if (gevonden === undefined) return undefined;
        const { ingetrokkenOp, weg, door, op } = gevonden;
        return { ingetrokkenOp, weg, door, op };
      },
      reactieverzoeken: async (aanvraag) =>
        this.reactieverzoeken
          .filter((v) => v.aanvraag === aanvraag)
          .map(({ volgnummer, afwijking, gevraagdOp, uiterlijk, kanaal, door: gevraagdDoor, op: gevraagdTijd }) => {
            const verzoek = {
              volgnummer,
              afwijking,
              gevraagdOp,
              uiterlijk,
              kanaal,
              door: gevraagdDoor,
              op: gevraagdTijd,
            };
            const gevonden = this.reacties.find((r) => r.aanvraag === aanvraag && r.volgnummer === verzoek.volgnummer);
            if (gevonden === undefined) return { ...verzoek, reactie: null };
            const { gereageerdOp, weg, inhoud, door, op } = gevonden;
            return { ...verzoek, reactie: { gereageerdOp, weg, inhoud, door, op } };
          }),
      uitstel: async (aanvraag) =>
        this.uitstel
          .filter((u) => u.aanvraag === aanvraag)
          .map(({ volgnummer, ingestemdOp, weg, eersteDag, laatsteDag, door, op }) => ({
            volgnummer,
            ingestemdOp,
            weg,
            eersteDag,
            laatsteDag,
            door,
            op,
          })),
      vastgesteldeTekst: async (aanvraag) => this.beschikkingen.find((b) => b.aanvraag === aanvraag)?.inhoud,
      wieIs: async (persoon) => this.personen.get(persoon) ?? null,
      aangebodenAanvragen: async () =>
        this.aanvragen.flatMap((a) => {
          const laatste = this.versies
            .filter((v) => v.aanvraag === a.id)
            .sort((x, y) => x.volgnummer - y.volgnummer)
            .at(-1);
          const aanbieding =
            laatste && this.aanbiedingen.find((b) => b.aanvraag === a.id && b.volgnummer === laatste.volgnummer);
          if (
            laatste === undefined ||
            aanbieding === undefined ||
            this.beschikkingen.some((b) => b.aanvraag === a.id) ||
            this.intrekkingen.some((i) => i.aanvraag === a.id) ||
            this.eindeVan(a.melding) !== null
          ) {
            return [];
          }
          const toets = this.toetsen.find((t) => t.aanvraag === a.id && t.volgnummer === laatste.volgnummer);
          // Aan een afwijzing (R-088) of niet behandelen (R-090) verandert een ander product niets, zoals in de echte opslag.
          const product =
            laatste.uitkomst === 'toekenning' ? this.productOp(a.voorziening.id, laatste.ingangsdatum) : undefined;
          return [
            {
              aanvraag: a.id,
              melding: a.melding,
              voorziening: a.voorziening.naam,
              aanvraagdatum: a.aanvraagdatum,
              uitkomst: toets?.uitkomst ?? null,
              verslagversie: aanbieding.verslagversie,
              inrichting: aanbieding.inrichting,
              aanbod: aanbieding.aanbod,
              huidigAanbod: product === undefined || product.eersteDag !== null ? null : product,
              ingangsdatum: laatste.ingangsdatum,
              laatsteDag: product?.laatsteDag ?? null,
              uitstel: this.uitstel.filter((u) => u.aanvraag === a.id),
              aanvulling: this.aanvullingBij(a.id),
              besluit: laatste.uitkomst,
              aangebodenOp: aanbieding.op,
            },
          ];
        }),
      voegConceptversieToe: async (melding, aanvraag, versie) => {
        eisLock(melding);
        // Zoals de primaire sleutel in de database.
        if (this.versies.some((v) => v.aanvraag === aanvraag && v.volgnummer === versie.volgnummer)) {
          throw new Error('deze versie bestaat al (primaire sleutel in de database)');
        }
        this.versies.push({ ...versie, aanvraag });
      },
      voegAanbiedingToe: async (melding, aanvraag, aanbieding) => {
        eisLock(melding);
        if (this.aanbiedingen.some((a) => a.aanvraag === aanvraag && a.volgnummer === aanbieding.volgnummer)) {
          throw new Error('deze versie is al aangeboden (primaire sleutel in de database)');
        }
        this.aanbiedingen.push({ ...aanbieding, aanvraag });
      },
      voegToetsToe: async (melding, aanvraag, toets) => {
        eisLock(melding);
        if (this.toetsen.some((t) => t.aanvraag === aanvraag && t.volgnummer === toets.volgnummer)) {
          throw new Error('deze aanbieding is al getoetst (primaire sleutel in de database)');
        }
        this.toetsen.push({ ...toets, aanvraag });
      },
      voegBeschikkingToe: async (melding, aanvraag, beschikking) => {
        eisLock(melding);
        if (this.beschikkingen.some((b) => b.aanvraag === aanvraag)) {
          throw new Error('deze aanvraag heeft al een beschikking (primaire sleutel in de database)');
        }
        this.beschikkingen.push({ ...beschikking, aanvraag });
      },
      voegVerzendingToe: async (melding, aanvraag, verzending) => {
        eisLock(melding);
        if (!this.beschikkingen.some((b) => b.aanvraag === aanvraag)) {
          throw new Error('een verzending zonder beschikking (foreign key in de database)');
        }
        if (this.verzendingen.some((v) => v.aanvraag === aanvraag)) {
          throw new Error('deze beschikking is al verstuurd (primaire sleutel in de database)');
        }
        this.verzendingen.push({ ...verzending, aanvraag });
      },
      voegIntrekkingToe: async (melding, aanvraag, intrekking) => {
        eisLock(melding);
        if (this.intrekkingen.some((i) => i.aanvraag === aanvraag)) {
          throw new Error('deze aanvraag is al ingetrokken (primaire sleutel in de database)');
        }
        this.intrekkingen.push({ aanvraag, ...intrekking });
      },
      voegReactieverzoekToe: async (melding, aanvraag, verzoek) => {
        eisLock(melding);
        if (this.reactieverzoeken.some((v) => v.aanvraag === aanvraag && v.volgnummer === verzoek.volgnummer)) {
          throw new Error('deze vraag bestaat al (primaire sleutel in de database)');
        }
        this.reactieverzoeken.push({ ...verzoek, aanvraag });
      },
      voegReactieToe: async (melding, aanvraag, volgnummer, reactie) => {
        eisLock(melding);
        if (!this.reactieverzoeken.some((v) => v.aanvraag === aanvraag && v.volgnummer === volgnummer)) {
          throw new Error('een reactie zonder vraag (foreign key in de database)');
        }
        if (this.reacties.some((r) => r.aanvraag === aanvraag && r.volgnummer === volgnummer)) {
          throw new Error('deze vraag heeft al een reactie (primaire sleutel in de database)');
        }
        this.reacties.push({ ...reactie, aanvraag, volgnummer });
      },
      voegUitstelToe: async (melding, aanvraag, uitstel) => {
        eisLock(melding);
        if (this.uitstel.some((u) => u.aanvraag === aanvraag && u.volgnummer === uitstel.volgnummer)) {
          throw new Error('dit uitstel bestaat al (primaire sleutel in de database)');
        }
        this.uitstel.push({ ...uitstel, aanvraag });
      },
      aanvulling: async (aanvraag) => this.aanvullingBij(aanvraag),
      voegAanvulverzoekToe: async (melding, aanvraag, verzoek) => {
        eisLock(melding);
        if (this.aanvulverzoeken.some((v) => v.aanvraag === aanvraag)) {
          throw new Error('er is al om een aanvulling gevraagd (primaire sleutel in de database)');
        }
        this.aanvulverzoeken.push({ ...verzoek, aanvraag });
      },
      voegOntvangstToe: async (melding, aanvraag, ontvangst) => {
        eisLock(melding);
        if (!this.aanvulverzoeken.some((v) => v.aanvraag === aanvraag)) {
          throw new Error('een ontvangst zonder vraag (foreign key in de database)');
        }
        if (this.ontvangsten.some((o) => o.aanvraag === aanvraag && o.stuk === ontvangst.stuk)) {
          throw new Error('dit stuk is er al (primaire sleutel in de database)');
        }
        this.ontvangsten.push({ ...ontvangst, aanvraag });
      },
      productBij: async (voorziening, ingangsdatum) => this.productOp(voorziening, ingangsdatum),
      bsnVan: async (persoon) => this.bsns.get(persoon),
      volgendToewijzingsnummer: async () => {
        this.laatsteToewijzingsnummer += 1;
        return this.laatsteToewijzingsnummer;
      },
      volgendeBerichtidentificatie: async () => {
        this.laatsteBerichtidentificatie += 1;
        return String(this.laatsteBerichtidentificatie);
      },
      voegToewijzingToe: async (toewijzing) => {
        eisLock(toewijzing.melding);
        if (!this.beschikkingen.some((b) => b.aanvraag === toewijzing.aanvraag)) {
          throw new Error('een toewijzing zonder beschikking (foreign key in de database)');
        }
        if (this.toewijzingen.some((t) => t.aanvraag === toewijzing.aanvraag)) {
          throw new Error('deze beschikking heeft al een toewijzing (unique in de database)');
        }
        this.toewijzingen.push(toewijzing);
      },
      voegUitgaandBerichtToe: async (melding, bericht) => {
        eisLock(melding);
        if (
          bericht.aanleiding === 'bekendmaking' &&
          this.uitgaand.some((u) => u.toewijzing === bericht.toewijzing && u.aanleiding === 'bekendmaking')
        ) {
          throw new Error('al een bericht bij de bekendmaking van deze toewijzing (unique in de database)');
        }
        // Zoals de unieke sleutel op (soort, identificatie) in de database (TR056).
        if (this.uitgaand.some((u) => u.identificatie === bericht.identificatie)) {
          throw new Error('deze identificatie bestaat al (unique in de database)');
        }
        this.uitgaand.push(bericht);
      },
      toewijzingBij: async (melding) => this.toewijzingen.find((t) => t.melding === melding),
      agbCodeVan: async (aanbieder) => this.agbCodes.get(aanbieder),
      berichtenVan: async (toewijzing) =>
        this.uitgaand
          .filter((u) => u.toewijzing === toewijzing)
          .map((u) => ({ id: u.id, retour: this.retouren.get(u.id) ?? null })),
      naamVanAanbieder: async (aanbieder) => this.aanbiedernamen.get(aanbieder),
      berichtstandenVan: async (toewijzing) =>
        this.uitgaand
          .filter((u) => u.toewijzing === toewijzing)
          .map((u) => ({
            aanleiding: u.aanleiding,
            gemaaktOp: u.gemaaktOp,
            stand: this.retouren.get(u.id) ?? (this.aangenomen.has(u.id) ? 'wacht op retour' : 'te versturen'),
            retourcodes: this.retouren.get(u.id) === 'afgekeurd' ? ['0001'] : [],
            uitkomstOnbekendOp: this.uitkomstOnbekend.get(u.id) ?? null,
          })),
      retourtaak: async (melding, taak) => {
        const gevonden = this.retourtaken.find((t) => t.id === taak && t.melding === melding);
        return (
          gevonden && {
            id: gevonden.id,
            uitgaandBericht: gevonden.uitgaandBericht,
            aanleiding: gevonden.aanleiding ?? 'afgekeurd',
            afgehandeld: this.taakafhandelingen.some((a) => a.taak === taak),
          }
        );
      },
      handelTaakAf: async (melding, taak, door, tijdstip, reden) => {
        eisLock(melding);
        if (this.taakafhandelingen.some((a) => a.taak === taak)) {
          throw new Error('deze taak is al afgehandeld (primaire sleutel in de database)');
        }
        this.taakafhandelingen.push(reden === undefined ? { taak, door, tijdstip } : { taak, door, tijdstip, reden });
      },
      rondAf: async (melding) => {
        eisLock(melding);
        this.meldingen = this.meldingen.map((m) => (m.id === melding ? { ...m, status: 'afgerond' } : m));
      },
      // Een auditregel van een weigering of van `... bezet` neemt geen lock.
      schrijfAudit: async (regel) => {
        this.audit.push({ gemeente, regel });
      },
    };

    try {
      return await werk(opslag);
    } catch (fout) {
      this.aanvragen = kopie.aanvragen;
      this.versies = kopie.versies;
      this.aanbiedingen = kopie.aanbiedingen;
      this.toetsen = kopie.toetsen;
      this.beschikkingen = kopie.beschikkingen;
      this.verzendingen = kopie.verzendingen;
      this.intrekkingen = kopie.intrekkingen;
      this.reactieverzoeken = kopie.reactieverzoeken;
      this.reacties = kopie.reacties;
      this.uitstel = kopie.uitstel;
      this.aanvulverzoeken = kopie.aanvulverzoeken;
      this.ontvangsten = kopie.ontvangsten;
      this.doorsturingen = kopie.doorsturingen;
      this.sluithandelingen = kopie.sluithandelingen;
      this.meldingen = kopie.meldingen;
      this.berichten = kopie.berichten;
      this.toewijzingen = kopie.toewijzingen;
      this.uitgaand = kopie.uitgaand;
      this.taakafhandelingen = kopie.taakafhandelingen;
      this.audit = kopie.audit;
      throw fout;
    } finally {
      for (const melding of vast) this.#locks.delete(melding);
      geefVrij();
    }
  }
}
