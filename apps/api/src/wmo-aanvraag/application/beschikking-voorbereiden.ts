import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Voorziening } from '../domain/aanvraag.js';
import {
  type Conceptinvoer,
  ontbrekendeDelen,
  type Stand,
  type Toetsinstelling,
  toetsConceptinvoer,
  type VasteBlokken,
  zagLaatsteVerslag,
  zelfdeInhoud,
  ZONDER_VERSLAG,
} from '../domain/conceptbeschikking.js';
import type { BerichtInOverzicht, Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import {
  type AanvraagInBeschikking,
  aanvraagInBeschikking,
  BeschikkingGeweigerd,
  blokkenVoor,
  type ConceptInBeschikking,
  conceptInBeschikking,
  type Dossier,
  type GezieneVersies,
  inhoudVan,
  leesDossier,
  StandVeranderd,
} from './dossier.js';

// R-028 Besluit voorbereiden (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 7; ADR-0037).
// De consulent aan wie de melding is toegewezen, met het doel `besluit voorbereiden`; alleen als er een aanvraag is.
// Opslaan mag onvolledig en voegt een versie toe; aanbieden kan alleen als elk verplicht deel er is, en gaat over de
// versie die de consulent zag, op de laatst verstrekte versie van het verslag. Beide schrijven `beschikking
// voorbereiden` (ADR-0037 kent geen eigen handeling voor aanbieden), een weigering `beschikking voorbereiden
// geweigerd`, een bezette melding `... bezet` (ADR-0033).
// Het object in de audit is de beschikking, met het ID van de aanvraag (ADR-0037, aanvulling 2026-12-10); zonder
// aanvraag of zonder toegang de melding. Eerst de lock op de melding, dan toetsen, dan schrijven.

const DOEL: Doel = 'besluit voorbereiden';
const HANDELING = 'beschikking voorbereiden';

/** De beschikking zoals de consulent haar voorbereidt. Zonder aanvraag alleen de lijst met voorzieningen (R-025). */
export type BeschikkingVoorDeConsulent =
  | { readonly aanvraag: null; readonly voorzieningen: readonly Voorziening[] }
  | {
      readonly aanvraag: AanvraagInBeschikking;
      readonly toets: Toetsinstelling;
      /** Null zolang er geen concept is opgeslagen. */
      readonly stand: Stand | null;
      readonly vast: VasteBlokken;
      readonly concept: ConceptInBeschikking | null;
      /** De reden van de laatste toets, als die terugstuurde (R-029, GC-148). */
      readonly teruggestuurd: { readonly reden: string; readonly op: string } | null;
      /** Na het bekendmaken: de toewijzing voor de aanbieder en hoe haar berichten ervoor staan (R-031, R-032). */
      readonly toewijzing: ToewijzingInBeschikking | null;
    };

/**
 * De toewijzing zoals de consulent haar bij de zaak ziet (stap C6): het nummer, de naam van de aanbieder (een
 * organisatie), en per bericht de aanleiding, wanneer het is gemaakt en de afgeleide stand. Geen XML, geen
 * berichtidentificatie en niets van de cliënt.
 */
export interface ToewijzingInBeschikking {
  readonly toewijzingsnummer: number;
  readonly aanbieder: string;
  /** Niet null: de toewijzing gaat niet via het berichtenverkeer (OP003); er zijn dan geen berichten. */
  readonly redenNietViaBerichtenverkeer: string | null;
  readonly berichten: readonly BerichtInOverzicht[];
}

/** Vaste velden, ook genest; een test bewaakt dat er niets bij komt (zoals ADR-0024 P6). */
export const BESCHIKKING_CONSULENT_VELDEN = {
  beschikking: ['aanvraag', 'toets', 'stand', 'vast', 'concept', 'teruggestuurd', 'toewijzing'],
  toewijzing: ['toewijzingsnummer', 'aanbieder', 'redenNietViaBerichtenverkeer', 'berichten'],
  bericht: ['aanleiding', 'gemaaktOp', 'stand', 'retourcodes'],
  aanvraag: ['id', 'melding', 'aanvraagdatum', 'weg', 'voorziening', 'beslistermijn'],
  concept: [
    'versie',
    'motivering',
    'ingangsdatum',
    'einddatum',
    'omvang',
    'redenNietViaBerichtenverkeer',
    'opgeslagenOp',
    'ontbreekt',
  ],
  teruggestuurd: ['reden', 'op'],
} as const;

type Uitkomst =
  | { readonly gelukt: BeschikkingVoorDeConsulent }
  | { readonly weigering: Error; readonly aanvraag?: string | undefined };

export interface Besluitmoment {
  readonly dag: Kalenderdatum;
  readonly soort: 'aangeboden' | 'goedgekeurd' | 'teruggestuurd' | 'bekendgemaakt';
}

export class BeschikkingVoorbereiden {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Afzonderlijke raadpleging op verzoek, met dezelfde lock, toewijzing en doelbinding als de beschikking. */
  async momenten(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = dagInNederland(this.nu()),
  ): Promise<Besluitmoment[]> {
    const regel = this.#regel(medewerker);
    const antwoord = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Besluitmoment[] | null> => {
          const gegevens = await opslag.vergrendelMelding(melding);
          if (gegevens === undefined || !magBehandelen(medewerker, gegevens, DOEL)) {
            await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
            return null;
          }
          const verloop = await opslag.besluitverloop(melding);
          if (!verloop || verloop.aanvraagdatum > peildatum) {
            await opslag.schrijfAudit(regel('raadplegen', 'melding', melding));
            return [];
          }
          const momenten: Besluitmoment[] = [];
          for (const aanbieding of verloop.aanbiedingen) {
            momenten.push({ dag: dagInNederland(aanbieding.op), soort: 'aangeboden' });
            if (aanbieding.toets)
              momenten.push({ dag: dagInNederland(aanbieding.toets.op), soort: aanbieding.toets.uitkomst });
          }
          if (verloop.bekendgemaaktOp)
            momenten.push({ dag: dagInNederland(verloop.bekendgemaaktOp), soort: 'bekendgemaakt' });
          await opslag.schrijfAudit(regel('raadplegen', 'beschikking', verloop.aanvraag));
          return momenten.filter((m) => m.dag <= peildatum);
        }),
      auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel('raadplegen bezet', 'melding', melding)),
    );
    // Pas na het vastleggen van de weigering de transactie verlaten met een fout.
    if (antwoord === null) throw new MeldingNietGevonden();
    return antwoord;
  }

  /** De aanvraag, de vaste blokken en het concept; elke raadpleging in de audit. */
  async inzien(medewerker: Medewerker, melding: string): Promise<BeschikkingVoorDeConsulent> {
    const regel = this.#regel(medewerker);
    // De poort leest de melding met de lock (ADR-0033); houdt een ander haar vast, dan 503 met een auditregel.
    return this.#uit(
      await metAuditBijBezet(
        () => this.#lees(medewerker, melding),
        auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel('raadplegen bezet', 'melding', melding)),
      ),
    );
  }

  #lees(medewerker: Medewerker, melding: string): Promise<Uitkomst> {
    const regel = this.#regel(medewerker);
    return this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
      const gegevens = await opslag.vergrendelMelding(melding);
      if (gegevens === undefined || !magBehandelen(medewerker, gegevens, DOEL)) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
        return { weigering: new MeldingNietGevonden() };
      }
      const aanvraag = await opslag.aanvraagBij(melding);
      if (aanvraag === undefined) {
        await opslag.schrijfAudit(regel('raadplegen', 'melding', melding));
        return { gelukt: { aanvraag: null, voorzieningen: await opslag.voorzieningen() } };
      }
      const dossier = await leesDossier(opslag, aanvraag);
      if (dossier === undefined) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'beschikking', aanvraag.id));
        return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
      }
      await opslag.schrijfAudit(regel('raadplegen', 'beschikking', aanvraag.id));
      return { gelukt: await this.#beeld(medewerker, opslag, dossier) };
    });
  }

  /** Slaat een versie van het concept op; onvolledig mag (GC-146). Dezelfde inhoud nog eens voegt geen versie toe. */
  async opslaan(
    medewerker: Medewerker,
    melding: string,
    invoer: Conceptinvoer,
    gezien: number | null,
  ): Promise<BeschikkingVoorDeConsulent> {
    const tijdstip = this.nu();
    return this.#schrijvend(medewerker, melding, async (opslag, dossier) => {
      if ((dossier.laatste?.volgnummer ?? null) !== gezien)
        return { weigering: new StandVeranderd('concept veranderd') };
      const toets = toetsConceptinvoer(invoer);
      if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
      if (dossier.laatste === undefined || !zelfdeInhoud(inhoudVan(dossier.laatste), toets.inhoud)) {
        await opslag.voegConceptversieToe(melding, dossier.aanvraag.id, {
          ...toets.inhoud,
          volgnummer: (dossier.laatste?.volgnummer ?? 0) + 1,
          opgeslagenDoor: medewerker.id,
          opgeslagenOp: tijdstip,
        });
        // R-031 (B-002 OP003; GC-160): "niet via het berichtenverkeer" zetten is een eigen handeling in de audit. De
        // reden zelf staat niet in de auditregel.
        const reden = toets.inhoud.redenNietViaBerichtenverkeer;
        if (reden !== null && reden !== (dossier.laatste?.redenNietViaBerichtenverkeer ?? null)) {
          await opslag.schrijfAudit(
            this.#regel(medewerker)('niet via het berichtenverkeer', 'beschikking', dossier.aanvraag.id),
          );
        }
      }
      return undefined;
    });
  }

  /**
   * Biedt de versie aan die de consulent zag: aan de toets, of zonder toets aan de besluitvormer (R-029). 422 met wat
   * ontbreekt als een verplicht deel leeg is; 409 als het concept of het verslag intussen is veranderd, of als het al
   * is aangeboden. Is een eerdere aanbieding vervallen door een nieuwe versie van het verslag, dan wordt dezelfde
   * inhoud als nieuwe versie van het concept aangeboden: een versie wordt hoogstens één keer aangeboden (ADR-0037,
   * aanvulling 2026-12-23).
   */
  async aanbieden(
    medewerker: Medewerker,
    melding: string,
    invoer: GezieneVersies,
  ): Promise<BeschikkingVoorDeConsulent> {
    const tijdstip = this.nu();
    return this.#schrijvend(medewerker, melding, async (opslag, dossier) => {
      if (dossier.laatste === undefined) return { weigering: new BeschikkingGeweigerd('geen concept') };
      if (invoer.versie !== dossier.laatste.volgnummer) return { weigering: new StandVeranderd('concept veranderd') };
      const vervallen = dossier.stand === 'aanbieding vervallen';
      if (dossier.aanbieding !== undefined && !vervallen) return { weigering: new StandVeranderd('al aangeboden') };
      if (!zagLaatsteVerslag(invoer.verslagversie, dossier.verslag?.versie)) {
        return { weigering: new StandVeranderd('verslag veranderd') };
      }
      const ontbreekt = ontbrekendeDelen(inhoudVan(dossier.laatste));
      if (ontbreekt.length > 0) return { weigering: new BeschikkingGeweigerd('onvolledig', ontbreekt) };
      let { volgnummer } = dossier.laatste;
      if (vervallen) {
        volgnummer += 1;
        await opslag.voegConceptversieToe(melding, dossier.aanvraag.id, {
          ...inhoudVan(dossier.laatste),
          volgnummer,
          opgeslagenDoor: medewerker.id,
          opgeslagenOp: tijdstip,
        });
      }
      await opslag.voegAanbiedingToe(melding, dossier.aanvraag.id, {
        volgnummer,
        verslagversie: dossier.verslag?.versie ?? ZONDER_VERSLAG,
        door: medewerker.id,
        op: tijdstip,
      });
      return undefined;
    });
  }

  /** De gedeelde stappen van opslaan en aanbieden: lock, toegang, aanvraag, niet bekendgemaakt, dan `werk`. */
  async #schrijvend(
    medewerker: Medewerker,
    melding: string,
    werk: (opslag: Beschikkingopslag, dossier: Dossier) => Promise<{ readonly weigering: Error } | undefined>,
  ): Promise<BeschikkingVoorDeConsulent> {
    const regel = this.#regel(medewerker);
    return this.#uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
            const gegevens = await opslag.vergrendelMelding(melding);
            const uitkomst = await (async (): Promise<Uitkomst> => {
              // Eerst de toegang (ADR-0020): rol, doel en toewijzing; anders 404.
              if (gegevens === undefined || !magBehandelen(medewerker, gegevens, DOEL)) {
                return { weigering: new MeldingNietGevonden() };
              }
              const aanvraag = await opslag.aanvraagBij(melding);
              if (aanvraag === undefined) return { weigering: new BeschikkingGeweigerd('geen aanvraag') };
              const dossier = await leesDossier(opslag, aanvraag);
              if (dossier === undefined) {
                return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld'), aanvraag: aanvraag.id };
              }
              if (dossier.stand === 'bekendgemaakt') {
                return { weigering: new StandVeranderd('al bekendgemaakt'), aanvraag: aanvraag.id };
              }
              const geweigerd = await werk(opslag, dossier);
              if (geweigerd !== undefined) return { ...geweigerd, aanvraag: aanvraag.id };
              await opslag.schrijfAudit(regel(HANDELING, 'beschikking', aanvraag.id));
              const opnieuw = await leesDossier(opslag, aanvraag);
              if (opnieuw === undefined) throw new Error('De instelling van de gemeente verdween in de transactie');
              return { gelukt: await this.#beeld(medewerker, opslag, opnieuw) };
            })();
            if ('weigering' in uitkomst) {
              await opslag.schrijfAudit(
                uitkomst.aanvraag === undefined
                  ? regel(`${HANDELING} geweigerd`, 'melding', melding)
                  : regel(`${HANDELING} geweigerd`, 'beschikking', uitkomst.aanvraag),
              );
            }
            return uitkomst;
          }),
        auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel(`${HANDELING} bezet`, 'melding', melding)),
      ),
    );
  }

  async #beeld(
    medewerker: Medewerker,
    opslag: Beschikkingopslag,
    dossier: Dossier,
  ): Promise<BeschikkingVoorDeConsulent> {
    return {
      aanvraag: aanvraagInBeschikking(dossier.aanvraag),
      toets: dossier.instelling.toets,
      stand: dossier.stand,
      vast: blokkenVoor(medewerker.gemeente, dossier),
      concept: dossier.laatste === undefined ? null : conceptInBeschikking(dossier.laatste),
      teruggestuurd:
        dossier.teruggestuurd === undefined
          ? null
          : { reden: dossier.teruggestuurd.reden ?? '', op: dossier.teruggestuurd.op },
      toewijzing: dossier.stand === 'bekendgemaakt' ? await this.#toewijzing(opslag, dossier) : null,
    };
  }

  /** Veld voor veld (ADR-0024, aanvulling 2026-12-03); null als er (nog) geen toewijzing is. */
  async #toewijzing(opslag: Beschikkingopslag, dossier: Dossier): Promise<ToewijzingInBeschikking | null> {
    const toewijzing = await opslag.toewijzingBij(dossier.aanvraag.melding);
    if (toewijzing === undefined) return null;
    const berichten = await opslag.berichtstandenVan(toewijzing.id);
    return {
      toewijzingsnummer: toewijzing.toewijzingsnummer,
      aanbieder: (await opslag.naamVanAanbieder(toewijzing.aanbieder)) ?? '',
      redenNietViaBerichtenverkeer: toewijzing.redenNietViaBerichtenverkeer,
      berichten: berichten.map(({ aanleiding, gemaaktOp, stand, retourcodes }) => ({
        aanleiding,
        gemaaktOp,
        stand,
        retourcodes: [...retourcodes],
      })),
    };
  }

  #regel(medewerker: Medewerker) {
    return (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
  }

  #uit(uitkomst: Uitkomst): BeschikkingVoorDeConsulent {
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
