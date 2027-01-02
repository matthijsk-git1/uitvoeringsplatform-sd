import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { type Productstand, productstandVan } from '../domain/verwijzing.js';
import {
  leesVerwijzingstoets,
  type RedenVerwijzingstoets,
  type Toetsinvoer,
  type Toetsvraag,
  type Verwijzingstoets,
} from '../domain/verwijzingstoets.js';
import type { Woonplaats } from '../domain/woonplaats.js';
import { BEOORDELING } from './beoordelen.js';
import { waaromVast } from './besluitstukken.js';
import { BUITEN_HET_PLATFORM } from './besluit-voorbereiden.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { isVanEenOuder, type Jeugdwerkopslag, type Jeugdwerktransacties } from './jeugdwerkopslag.js';
import {
  type StandNaVerwijzing,
  standNaVerwijzing,
  type VerwijzingVoorDeConsulent,
  verwijzingVoorDeConsulent,
} from './na-verwijzing.js';
import { jeugdzaakkopVan, type MetJeugdzaakkop } from './zaakkop.js';

// R-113 De toets van een verwijzing door de jeugdconsulent (docs/context/jeugd/regels.md; ADR-0058). Ze komt in de plaats van de beoordeling van R-042: elke keer
// opslaan is een nieuwe versie daarvan, zodat een aangeboden besluit weer bij de consulent komt als een antwoord verandert. De inhoud staat nooit in de audit.

/** De toets is een versie van de beoordeling, ook in de audit. */
const OBJECTTYPE = BEOORDELING;
/** De zaak begon met een aanvraag van een ouder. */
export const GEEN_VERWIJZING = 'geen zaak na een verwijzing';

export interface VerwijzingstoetsVoorDeConsulent {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** 0 zolang er niets is opgeslagen. */
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly toets: Verwijzingstoets;
  /** Het antwoord over de woonplaats (R-047), of null. */
  readonly woonplaats: Woonplaats | null;
  readonly onbeantwoord: readonly Toetsvraag[];
  readonly houdtTegen: RedenVerwijzingstoets | null;
  readonly verwijzing: VerwijzingVoorDeConsulent;
  /** Wat het systeem zelf weet. Feiten, geen oordeel. */
  readonly bekend: {
    /** Op de dag van ontvangst. */
    readonly leeftijd: number | null;
    readonly product: Productstand;
    /** Loopt er in deze periode al een toewijzing van hetzelfde product voor dit kind? Alleen ja of nee: de andere zaak kan van een ander team zijn. */
    readonly looptAl: boolean;
  };
}

export const VERWIJZINGSTOETS_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'versie',
  'opgeslagenOp',
  'toets',
  'woonplaats',
  'onbeantwoord',
  'houdtTegen',
  'verwijzing',
  'bekend',
] as const satisfies readonly (keyof VerwijzingstoetsVoorDeConsulent)[];

async function voorDeConsulent(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
  geboren: Kalenderdatum | null,
  stand: StandNaVerwijzing,
): Promise<VerwijzingstoetsVoorDeConsulent> {
  const { id, zaaknummer, voorziening, jeugdige, datumVanOntvangst } = aanvraag;
  const { verwijzing } = stand;
  const rij = await opslag.laatsteBeoordeling(id);
  const woonplaats = await opslag.laatsteWoonplaats(id);
  const product = await opslag.jeugdproduct(voorziening, verwijzing.aanbieder, verwijzing.ingangsdatum);
  return {
    aanvraag: id,
    zaaknummer,
    versie: rij?.versie ?? 0,
    opgeslagenOp: rij?.tijdstip ?? null,
    toets: stand.toets,
    woonplaats: woonplaats ? { uitkomst: woonplaats.uitkomst, grond: woonplaats.grond } : null,
    onbeantwoord: stand.onbeantwoord,
    houdtTegen: stand.toetsHoudtTegen,
    verwijzing: verwijzingVoorDeConsulent(stand),
    bekend: {
      leeftijd: geboren && leeftijdOp(geboren, datumVanOntvangst),
      product: productstandVan(verwijzing, product),
      looptAl: await opslag.looptAl(jeugdige, id, verwijzing),
    },
  };
}

const isZelfde = (a: Woonplaats, b: Woonplaats | undefined): boolean =>
  a.uitkomst === b?.uitkomst && a.grond === b.grond;

export class VerwijzingToetsen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Met de kop van de zaak; opslaan geeft die niet. Een zaak van een ouder heeft geen toets: bestaat niet. */
  async inzien(consulent: Jeugdmedewerker, id: string): Promise<VerwijzingstoetsVoorDeConsulent & MetJeugdzaakkop> {
    const gevonden = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const gelezen = aanvraag && (await this.#lees(opslag, aanvraag));
      const handeling = gelezen ? 'raadplegen' : 'raadplegen geweigerd';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, OBJECTTYPE));
      return aanvraag && gelezen
        ? { ...gelezen, zaakkop: await jeugdzaakkopVan(opslag, aanvraag, this.#vandaag()) }
        : undefined;
    });
    if (gevonden === undefined) throw new JeugdaanvraagNietGevonden();
    return gevonden;
  }

  /** Een nieuwe versie; onvolledig mag. */
  slaOp(
    consulent: Jeugdmedewerker,
    id: string,
    /** De versie die de consulent zag; 0 als er nog geen was. */
    gezien: number,
    invoer: Toetsinvoer,
  ): Promise<VerwijzingstoetsVoorDeConsulent> {
    return werkAanEigenAanvraag(
      this.transacties,
      consulent,
      id,
      'opslaan',
      async (opslag, aanvraag) => {
        if (isVanEenOuder(aanvraag)) return { weigering: new JeugdstandPastNiet(GEEN_VERWIJZING) };
        // Wat aan het besluit ten grondslag lag, blijft zoals het was (R-043).
        const vast = await waaromVast(opslag, id);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const stand = await standNaVerwijzing(opslag, aanvraag, await this.#geboren(opslag, aanvraag));
        if (stand?.buitenDezeRonde) return { weigering: new JeugdstandPastNiet(BUITEN_HET_PLATFORM) };
        const gelezen = leesVerwijzingstoets(invoer);
        if (!gelezen.geldig) return { weigering: new JeugdinvoerGeweigerd(gelezen.fout) };
        const vorige = await opslag.laatsteWoonplaats(id);
        const { toets, woonplaats } = gelezen;
        // Wie en waarom blijft staan; leeg maken zou de eerdere vastlegging stil laten gelden.
        if (woonplaats === null && vorige !== undefined) {
          return { weigering: new JeugdinvoerGeweigerd('uitkomst ontbreekt') };
        }
        const laatste = (await opslag.laatsteBeoordeling(id))?.versie ?? 0;
        if (laatste !== gezien) return { weigering: new JeugdstandPastNiet('beoordeling veranderd') };
        const versie = laatste + 1;
        const wie = { tijdstip: this.nu(), actor: consulent.id };
        await opslag.voegBeoordelingToe({ aanvraag: id, versie, beoordeling: LEGE_BEOORDELING, ...wie });
        await opslag.voegVerwijzingstoetsToe({ aanvraag: id, versie, toets });
        if (woonplaats !== null && !isZelfde(woonplaats, vorige)) {
          await opslag.voegWoonplaatsToe({ aanvraag: id, nummer: (vorige?.nummer ?? 0) + 1, ...woonplaats, ...wie });
        }
        const klaar = await this.#lees(opslag, aanvraag);
        if (klaar === undefined) throw new Error('Een opgeslagen toets is verdwenen');
        return { klaar };
      },
      OBJECTTYPE,
    );
  }

  async #lees(opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag): Promise<VerwijzingstoetsVoorDeConsulent | undefined> {
    const geboren = await this.#geboren(opslag, aanvraag);
    const stand = await standNaVerwijzing(opslag, aanvraag, geboren);
    return stand === null ? undefined : voorDeConsulent(opslag, aanvraag, geboren, stand);
  }

  async #geboren(opslag: Jeugdwerkopslag, { jeugdige }: EigenAanvraag): Promise<Kalenderdatum | null> {
    const geboren = (await opslag.wieIs(jeugdige))?.geboortedatum;
    return geboren ? kalenderdatum(geboren) : null;
  }

  #vandaag(): Kalenderdatum {
    return kalenderdatum(dagInNederland(this.nu()));
  }
}
