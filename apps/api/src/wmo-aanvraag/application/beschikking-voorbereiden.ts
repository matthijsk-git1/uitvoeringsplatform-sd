import { type Aanbod, isGestopt, isNogNietIngegaan, isZelfdeAanbod } from '../../berichtenverkeer/domain/aanbod.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import {
  CLIËNT_VELDEN,
  type CliëntVanDeZaak,
  cliëntOmTeTonen,
} from '../../wmo-melding/application/client-van-de-zaak.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker, type MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import { type MetZaakkop, zaakkopVan } from '../../wmo-melding/application/zaakkop.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Voorziening } from '../domain/aanvraag.js';
import { redenEerstReageren } from '../../afwijzen/domain/reactieverzoek.js';
import type { Uitstel } from '../../afwijzen/domain/uitstel.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import {
  type Conceptinvoer,
  ontbrekendeDelen,
  type Stand,
  type Toetsinstelling,
  toetsConceptinvoer,
  type VasteBlokken,
  type Vervalreden,
  zagLaatsteVerslag,
  zelfdeInhoud,
  ZONDER_VERSLAG,
} from '../domain/conceptbeschikking.js';
import type { Intrekking } from '../../intrekking/domain/intrekking.js';
import type { BerichtInOverzicht, Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import {
  type AanvraagInBeschikking,
  aanvraagInBeschikking,
  AANBOD_VELDEN,
  AANVULLING_VELDEN,
  type AanvullingInBeschikking,
  aanvullingOmTeTonen,
  type AanbodInBeschikking,
  aanbodOmTeTonen,
  BeschikkingGeweigerd,
  besluitinrichtingVan,
  blokkenOmTeTonen,
  type ConceptInBeschikking,
  conceptInBeschikking,
  type Dossier,
  type GezieneVersies,
  inhoudVan,
  kanaalVan,
  leesDossier,
  nietMeerTeWijzigen,
  REACTIEVERZOEK_VELDEN,
  type ReactieverzoekInBeschikking,
  reactieverzoekenOmTeTonen,
  StandVeranderd,
  teKiezenGronden,
  type TeKiezenGrond,
  vastgesteldOmTeTonen,
  type VastgesteldInBeschikking,
} from './dossier.js';
import type { ToewijzingBijBekendmaken } from './toewijzing-bij-bekendmaken.js';
import { regelVanConsulent, VOORBEREIDEN, werkAanBeschikking } from './werk-aan-beschikking.js';

// R-028 Besluit voorbereiden (docs/context/wmo-aanvraag/regels.md; besluiten-briefing-e.md punt 7; ADR-0037).
// De consulent aan wie de melding is toegewezen, met het doel `besluit voorbereiden`; alleen als er een aanvraag is.
// Opslaan mag onvolledig en voegt een versie toe; aanbieden kan alleen als elk verplicht deel er is, en gaat over de
// versie die de consulent zag, op de laatst verstrekte versie van het verslag. Beide schrijven `beschikking
// voorbereiden` (ADR-0037 kent geen eigen handeling voor aanbieden), een weigering `beschikking voorbereiden
// geweigerd`, een bezette melding `... bezet` (ADR-0033). De gedeelde stappen staan in `werk-aan-beschikking.ts`.

const HANDELING = 'beschikking voorbereiden';

/** De beschikking zoals de consulent haar voorbereidt. Zonder aanvraag alleen de lijst met voorzieningen (R-025). */
export type BeschikkingVoorDeConsulent =
  | {
      readonly zaaknummer: string;
      readonly cliënt: CliëntVanDeZaak;
      readonly aanvraag: null;
      readonly voorzieningen: readonly Voorziening[];
    }
  | {
      /** Het nummer waaronder de zaak bekend is (R-051). */
      readonly zaaknummer: string;
      /** Van wie de zaak is (R-052 van wmo-melding). De toetser en de besluitvormer krijgen dit niet. */
      readonly cliënt: CliëntVanDeZaak;
      readonly aanvraag: AanvraagInBeschikking;
      readonly toets: Toetsinstelling;
      /** Null zolang er geen concept is opgeslagen en de aanvraag niet is ingetrokken. */
      readonly stand: Stand | null;
      /** In de stand `aanbieding vervallen`: waarom, en anders null. */
      readonly vervallenDoor: Vervalreden | null;
      /** De laatste dag waarop de voorziening nog kan ingaan, omdat het product of de aanbieder stopt; null zonder einde. */
      readonly laatsteDag: Kalenderdatum | null;
      /** De eerste dag waarop de voorziening kan ingaan, als de hulp eerder ingaat dan het product; anders null. */
      readonly eersteDag: Kalenderdatum | null;
      /** Wie de hulp levert, met welk product; na het vaststellen zoals het toen was. Null als de gemeente er geen heeft ingesteld. */
      readonly aanbod: AanbodInBeschikking | null;
      readonly vast: VasteBlokken;
      readonly concept: ConceptInBeschikking | null;
      /** Waarop de consulent kan afwijzen (R-088). Het systeem stelt zelf nooit een afwijzing voor. */
      readonly afwijzingsgronden: readonly TeKiezenGrond[];
      /** De vragen om een reactie, de oudste eerst (R-089). */
      readonly reactieverzoeken: readonly ReactieverzoekInBeschikking[];
      /** Waarom de afwijzing uit het concept nog niet kan worden aangeboden, of null (R-089). */
      readonly eerstReageren: 'reactie nog niet gevraagd' | 'reactie afwachten' | null;
      /** Uitstel waarmee de cliënt instemde (R-089); de beslistermijn telt het al mee. */
      readonly uitstel: readonly Uitstel[];
      /** De vraag om aanvulling met wat er binnenkwam (R-090); null als die er niet is. */
      readonly aanvulling: AanvullingInBeschikking | null;
      /**
       * Hoe het besluit de cliënt bereikt (R-030): na het vaststellen zoals het vastligt, daarvoor volgens de instemming
       * van nu. Na een intrekking: hoe de bevestiging hem bereikt.
       */
      readonly kanaal: Bekendmakingskanaal;
      /** Null zolang er niet is vastgesteld. */
      readonly vastgesteld: VastgesteldInBeschikking | null;
      /** Null zolang de cliënt de aanvraag niet introk (R-048). */
      readonly intrekking: Intrekking | null;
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
  beschikking: [
    'zaaknummer',
    'cliënt',
    'aanvraag',
    'toets',
    'stand',
    'vervallenDoor',
    'laatsteDag',
    'eersteDag',
    'aanbod',
    'vast',
    'concept',
    'afwijzingsgronden',
    'reactieverzoeken',
    'eerstReageren',
    'uitstel',
    'aanvulling',
    'kanaal',
    'vastgesteld',
    'intrekking',
    'teruggestuurd',
    'toewijzing',
  ],
  cliënt: CLIËNT_VELDEN,
  aanbod: AANBOD_VELDEN,
  grond: ['grond', 'artikel', 'kan'],
  reactieverzoek: REACTIEVERZOEK_VELDEN.verzoek,
  reactie: REACTIEVERZOEK_VELDEN.reactie,
  uitstel: ['ingestemdOp', 'weg', 'eersteDag', 'laatsteDag'],
  aanvulling: AANVULLING_VELDEN.aanvulling,
  stuk: AANVULLING_VELDEN.stuk,
  vastgesteld: ['dagtekening', 'bekendgemaaktOp', 'bezwaarTot'],
  intrekking: ['ingetrokkenOp', 'weg'],
  toewijzing: ['toewijzingsnummer', 'aanbieder', 'redenNietViaBerichtenverkeer', 'berichten'],
  bericht: ['aanleiding', 'gemaaktOp', 'stand', 'retourcodes'],
  aanvraag: ['id', 'melding', 'aanvraagdatum', 'weg', 'voorziening', 'beslistermijn'],
  concept: [
    'versie',
    'uitkomst',
    'afwijzing',
    'motivering',
    'ingangsdatum',
    'einddatum',
    'omvang',
    'redenNietViaBerichtenverkeer',
    'opgeslagenOp',
    'ontbreekt',
  ],
  afwijzing: ['gronden', 'gevraagd', 'gevraagdOp', 'steuntOpAfwijkendeGegevens', 'opvang'],
  teruggestuurd: ['reden', 'op'],
} as const;

async function cliëntVanDeZaak(opslag: Beschikkingopslag, melding: string): Promise<CliëntVanDeZaak> {
  const persoon = await opslag.cliëntVan(melding);
  return cliëntOmTeTonen(persoon === undefined ? null : await opslag.wieIs(persoon));
}

/** Zonder de AGB-code: die hoort bij de aanbieder en ligt niet vast bij de aanbieding. */
function aanbodVan({ aanbod }: Dossier): Aanbod | undefined {
  if (aanbod === undefined) return undefined;
  const { aanbieder, categorie, code } = aanbod;
  return { aanbieder, categorie, code };
}

type Uitkomst = { readonly gelukt: BeschikkingVoorDeConsulent & MetZaakkop } | { readonly weigering: Error };

export interface Besluitmoment {
  readonly dag: Kalenderdatum;
  /** `vastgesteld` alleen per post: via het portaal valt het samen met `bekendgemaakt` (R-030). */
  readonly soort: 'aangeboden' | 'goedgekeurd' | 'teruggestuurd' | 'vastgesteld' | 'bekendgemaakt' | 'ingetrokken';
}

export class BeschikkingVoorbereiden {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly toewijzing: Pick<ToewijzingBijBekendmaken, 'toets'>,
  ) {}

  /** Afzonderlijke raadpleging op verzoek, met dezelfde lock, toewijzing en doelbinding als de beschikking. */
  async momenten(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = dagInNederland(this.nu()),
  ): Promise<Besluitmoment[]> {
    const regel = regelVanConsulent(medewerker);
    const antwoord = await metAuditBijBezet(
      () =>
        this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Besluitmoment[] | null> => {
          const gegevens = await opslag.vergrendelMelding(melding);
          if (gegevens === undefined || !magBehandelen(medewerker, gegevens, VOORBEREIDEN)) {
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
          const { vaststelling } = verloop;
          if (vaststelling?.kanaal === 'post') momenten.push({ dag: vaststelling.dagtekening, soort: 'vastgesteld' });
          if (vaststelling?.bekendgemaaktOp != null) {
            momenten.push({ dag: vaststelling.bekendgemaaktOp, soort: 'bekendgemaakt' });
          }
          if (verloop.intrekking !== null)
            momenten.push({ dag: verloop.intrekking.ingetrokkenOp, soort: 'ingetrokken' });
          await opslag.schrijfAudit(regel('raadplegen', 'beschikking', verloop.aanvraag));
          return momenten.filter((m) => m.dag <= peildatum);
        }),
      auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel('raadplegen bezet', 'melding', melding)),
    );
    // Pas na het vastleggen van de weigering de transactie verlaten met een fout.
    if (antwoord === null) throw new MeldingNietGevonden();
    return antwoord;
  }

  /** De aanvraag, de vaste blokken en het concept, met de kop van de zaak op de peildatum; elke raadpleging in de audit. */
  async inzien(
    medewerker: Medewerker,
    melding: string,
    peildatum: Kalenderdatum = dagInNederland(this.nu()),
  ): Promise<BeschikkingVoorDeConsulent & MetZaakkop> {
    const regel = regelVanConsulent(medewerker);
    // De poort leest de melding met de lock (ADR-0033); houdt een ander haar vast, dan 503 met een auditregel.
    return this.#uit(
      await metAuditBijBezet(
        () => this.#lees(medewerker, melding, peildatum),
        auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel('raadplegen bezet', 'melding', melding)),
      ),
    );
  }

  #lees(medewerker: Medewerker, melding: string, peildatum: Kalenderdatum): Promise<Uitkomst> {
    const regel = regelVanConsulent(medewerker);
    return this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst> => {
      const gegevens = await opslag.vergrendelMelding(melding);
      if (gegevens === undefined || !magBehandelen(medewerker, gegevens, VOORBEREIDEN)) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
        return { weigering: new MeldingNietGevonden() };
      }
      const aanvraag = await opslag.aanvraagBij(melding);
      const zaakkop = zaakkopVan(
        gegevens,
        {
          eersteVerstrekking: gegevens.eersteVerstrekking ?? null,
          aanvraagdatum: aanvraag?.aanvraagdatum ?? null,
          uitstel: aanvraag === undefined ? [] : await opslag.uitstel(aanvraag.id),
          aanvulling: aanvraag && (await opslag.aanvulling(aanvraag.id)),
          signaalgrenzen: await opslag.signaalgrenzen(),
        },
        peildatum,
      );
      if (aanvraag === undefined) {
        await opslag.schrijfAudit(regel('raadplegen', 'melding', melding));
        return {
          gelukt: {
            zaaknummer: gegevens.zaaknummer,
            cliënt: await cliëntVanDeZaak(opslag, melding),
            zaakkop,
            aanvraag: null,
            voorzieningen: await opslag.voorzieningen(),
          },
        };
      }
      const dossier = await leesDossier(opslag, aanvraag, dagInNederland(this.nu()));
      if (dossier === undefined) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'beschikking', aanvraag.id));
        return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
      }
      await opslag.schrijfAudit(regel('raadplegen', 'beschikking', aanvraag.id));
      return { gelukt: { ...(await this.#beeld(medewerker, opslag, dossier)), zaakkop } };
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
    return this.#schrijvend(medewerker, melding, async (opslag, dossier, gegevens) => {
      if ((dossier.laatste?.volgnummer ?? null) !== gezien)
        return { weigering: new StandVeranderd('concept veranderd') };
      const toets = toetsConceptinvoer(invoer, {
        meldingsdatum: kalenderdatum(gegevens.meldingsdatum),
        vandaag: dagInNederland(tijdstip),
        opvang: dossier.opvang,
      });
      if (!toets.geldig) return { weigering: new BeschikkingGeweigerd(toets.fout) };
      if (toets.inhoud.uitkomst === 'niet behandelen' && dossier.nietBehandelen === null) {
        return { weigering: new BeschikkingGeweigerd('niet behandelen past niet') };
      }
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
            regelVanConsulent(medewerker)('niet via het berichtenverkeer', 'beschikking', dossier.aanvraag.id),
          );
        }
      }
      return undefined;
    });
  }

  /**
   * Biedt de versie aan die de consulent zag: aan de toets, of zonder toets aan de besluitvormer (R-029). 422 met wat
   * ontbreekt als een verplicht deel leeg is, of met de reden als het product op de ingangsdatum is gestopt (AUD-071) of nog niet is ingegaan (R-075 van wmo-melding), of er geen geldig bericht naar de aanbieder kan (AUD-024); 409 als het concept of het verslag intussen is veranderd, of als het al
   * is aangeboden. Is een eerdere aanbieding vervallen door een nieuwe versie van het verslag, een andere aanbieder of een
   * andere inrichting, dan wordt dezelfde
   * inhoud als nieuwe versie van het concept aangeboden: een versie wordt hoogstens één keer aangeboden (ADR-0037,
   * aanvulling 2026-12-23). Bij een afwijzing (R-088) tellen het product, de aanbieder en het bericht aan de aanbieder niet, en kan het pas
   * als de cliënt kon reageren op gegevens die afwijken (R-089). Niet behandelen kan alleen zolang R-090 het toelaat.
   */
  async aanbieden(
    medewerker: Medewerker,
    melding: string,
    /** `aanbod` is wie de hulp levert zoals het op het scherm stond, null als er niets stond; zonder wordt het niet vergeleken. */
    invoer: GezieneVersies & { readonly aanbod?: Aanbod | null | undefined },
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
      const { afwijzing, uitkomst } = dossier.laatste;
      const isToekenning = uitkomst === 'toekenning';
      if (uitkomst === 'niet behandelen' && dossier.nietBehandelen === null) {
        return { weigering: new BeschikkingGeweigerd('niet behandelen past niet') };
      }
      if (isToekenning && invoer.aanbod !== undefined && !isZelfdeAanbod(invoer.aanbod, dossier.aanbod ?? null)) {
        return { weigering: new StandVeranderd('aanbod veranderd') };
      }
      // Werd de voorziening opvang, of juist niet meer, dan klopt het artikel niet meer; opnieuw opslaan zet het goed.
      if (afwijzing !== null && afwijzing.opvang !== dossier.opvang) {
        return { weigering: new StandVeranderd('aanbod veranderd') };
      }
      const ontbreekt = ontbrekendeDelen(inhoudVan(dossier.laatste));
      if (ontbreekt.length > 0) return { weigering: new BeschikkingGeweigerd('onvolledig', ontbreekt) };
      const eerst = redenEerstReageren(afwijzing, dossier.reactieverzoeken.at(-1), dagInNederland(tijdstip));
      if (eerst !== null) return { weigering: new BeschikkingGeweigerd(eerst) };
      // R-028: na de laatste dag van het product gaat er geen nieuwe hulp meer in; een andere ingangsdatum kan de consulent zelf kiezen.
      if (isGestopt(dossier.laatsteDag, dossier.laatste.ingangsdatum)) {
        return { weigering: new BeschikkingGeweigerd('product beëindigd') };
      }
      if (isToekenning && isNogNietIngegaan(dossier.eersteDag, dossier.laatste.ingangsdatum)) {
        return { weigering: new BeschikkingGeweigerd('product nog niet ingegaan') };
      }
      const cliënt = await opslag.cliëntVan(melding);
      if (cliënt === undefined) return { weigering: new BeschikkingGeweigerd('geen cliënt bij de melding') };
      const toewijzing = await this.toewijzing.toets(opslag, medewerker.gemeente, dossier, cliënt, tijdstip);
      if ('weigering' in toewijzing) return toewijzing;
      const aanbod = isToekenning ? aanbodVan(dossier) : null;
      if (aanbod === undefined) return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld') };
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
        inrichting: besluitinrichtingVan(dossier.instelling),
        aanbod,
        door: medewerker.id,
        op: tijdstip,
      });
      return undefined;
    });
  }

  /** Wat opslaan en aanbieden delen: wat vaststaat, verandert niet meer; daarna het nieuwe beeld. */
  #schrijvend(
    medewerker: Medewerker,
    melding: string,
    werk: (
      opslag: Beschikkingopslag,
      dossier: Dossier,
      gegevens: MeldingGegevens,
    ) => Promise<{ readonly weigering: Error } | undefined>,
  ): Promise<BeschikkingVoorDeConsulent> {
    return werkAanBeschikking(
      this.transacties,
      medewerker,
      melding,
      HANDELING,
      dagInNederland(this.nu()),
      async (opslag, dossier, gegevens) => {
        const weigering = nietMeerTeWijzigen(dossier);
        if (weigering !== undefined) return { weigering };
        const geweigerd = await werk(opslag, dossier, gegevens);
        if (geweigerd !== undefined) return geweigerd;
        const opnieuw = await leesDossier(opslag, dossier.aanvraag, dossier.vandaag);
        if (opnieuw === undefined) throw new Error('De instelling van de gemeente verdween in de transactie');
        return { klaar: await this.#beeld(medewerker, opslag, opnieuw) };
      },
    );
  }

  async #beeld(
    medewerker: Medewerker,
    opslag: Beschikkingopslag,
    dossier: Dossier,
  ): Promise<BeschikkingVoorDeConsulent> {
    const { vandaag } = dossier;
    return {
      zaaknummer: dossier.zaaknummer,
      cliënt: await cliëntVanDeZaak(opslag, dossier.aanvraag.melding),
      aanvraag: aanvraagInBeschikking(dossier),
      toets: dossier.instelling.toets,
      stand: dossier.stand,
      vervallenDoor: dossier.vervallenDoor,
      laatsteDag: dossier.laatsteDag,
      eersteDag: dossier.eersteDag,
      aanbod: await aanbodOmTeTonen(opslag, dossier),
      vast: await blokkenOmTeTonen(opslag, medewerker.gemeente, dossier),
      concept: dossier.laatste === undefined ? null : conceptInBeschikking(dossier.laatste),
      afwijzingsgronden: teKiezenGronden(dossier),
      reactieverzoeken: reactieverzoekenOmTeTonen(dossier, vandaag),
      eerstReageren: redenEerstReageren(dossier.laatste?.afwijzing ?? null, dossier.reactieverzoeken.at(-1), vandaag),
      uitstel: dossier.uitstel.map(({ ingestemdOp, weg, eersteDag, laatsteDag }) => ({
        ingestemdOp,
        weg,
        eersteDag,
        laatsteDag,
      })),
      aanvulling: aanvullingOmTeTonen(dossier),
      kanaal: await kanaalVan(opslag, dossier),
      vastgesteld: dossier.vaststelling === undefined ? null : vastgesteldOmTeTonen(dossier.vaststelling),
      intrekking:
        dossier.intrekking === undefined
          ? null
          : { ingetrokkenOp: dossier.intrekking.ingetrokkenOp, weg: dossier.intrekking.weg },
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
      berichten: berichten.map(({ aanleiding, gemaaktOp, stand, retourcodes, uitkomstOnbekendOp }) => ({
        aanleiding,
        gemaaktOp,
        stand,
        retourcodes: [...retourcodes],
        uitkomstOnbekendOp,
      })),
    };
  }

  #uit(uitkomst: Uitkomst): BeschikkingVoorDeConsulent & MetZaakkop {
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
