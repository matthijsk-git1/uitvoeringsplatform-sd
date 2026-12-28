import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Aanbod } from '../../berichtenverkeer/domain/aanbod.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type {
  NieuwAanvraagbericht,
  NieuwBeschikkingbericht,
  NieuwIntrekkingsbericht,
  VerstrektVerslag,
} from '../../wmo-melding/application/meldingpoort.js';
import type { MeldingGegevens } from '../../wmo-melding/application/poorten.js';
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
  VastgesteldeBeschikking,
  Vaststelling,
  Verzending,
} from './beschikkingopslag.js';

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
  producten = new Map<string, IngesteldProduct>([
    [
      'hulp-bij-het-huishouden',
      { aanbieder: 'aanbieder-vlietdorp', agbCode: '00000001', categorie: '01', code: 'VH01', laatsteDag: null },
    ],
    [
      'begeleiding',
      { aanbieder: 'aanbieder-vlietdorp', agbCode: '00000001', categorie: '02', code: 'VB01', laatsteDag: null },
    ],
  ]);
  /** De gemeente kiest een andere aanbieder of een ander product voor deze voorziening. */
  wijzigProduct(voorziening: string, anders: Partial<Aanbod>): void {
    const product = this.producten.get(voorziening);
    if (product === undefined) throw new Error(`Geen product bij ${voorziening}`);
    const { aanbieder, categorie, code } = { ...product, ...anders };
    const agbCode = this.agbCodes.get(aanbieder);
    if (agbCode === undefined) throw new Error('Een product van een onbekende aanbieder (foreign key in de database)');
    this.producten.set(voorziening, { ...product, aanbieder, agbCode, categorie, code });
  }
  /** De gemeente legt vast tot en met welke dag hulp met dit product nog kan ingaan. */
  stopProduct(voorziening: string, laatsteDag: Kalenderdatum | null): void {
    const product = this.producten.get(voorziening);
    if (product === undefined) throw new Error(`Geen product bij ${voorziening}`);
    this.producten.set(voorziening, { ...product, laatsteDag });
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
  /** Persoon naar naam en geboortedatum. */
  personen = new Map<string, PersoonInHetKort>();
  /** Melding naar de laatst verstrekte versie van het verslag. */
  verslagen = new Map<string, VerstrektVerslag>();
  /** Melding naar het aantal open correctieverzoeken; wie er niet in staat, heeft er geen. */
  openCorrectieverzoeken = new Map<string, number>();
  /** Melding naar wie aan het verslag schreef. */
  verslagauteurs = new Map<string, readonly string[]>();
  berichten: (NieuwAanvraagbericht | NieuwBeschikkingbericht | NieuwIntrekkingsbericht)[] = [];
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

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T> {
    const momentopname = () => ({
      aanvragen: [...this.aanvragen],
      versies: [...this.versies],
      aanbiedingen: [...this.aanbiedingen],
      toetsen: [...this.toetsen],
      beschikkingen: [...this.beschikkingen],
      verzendingen: [...this.verzendingen],
      intrekkingen: [...this.intrekkingen],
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
        return this.meldingen.find((m) => m.id === id);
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
            this.intrekkingen.some((i) => i.aanvraag === a.id)
          ) {
            return [];
          }
          const toets = this.toetsen.find((t) => t.aanvraag === a.id && t.volgnummer === laatste.volgnummer);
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
              huidigAanbod: this.producten.get(a.voorziening.id) ?? null,
              ingangsdatum: laatste.ingangsdatum,
              laatsteDag: this.producten.get(a.voorziening.id)?.laatsteDag ?? null,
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
      productBij: async (voorziening) => this.producten.get(voorziening),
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
