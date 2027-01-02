import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { schoonZaaknummer, type Sluitinvoer, toetsSluiting } from '../../zaakeinde/domain/sluiten.js';
import type { Bekendmakingskanaal } from '../domain/besluit.js';
import { bevestigJeugdsluiting, type Jeugdsluitreden, JEUGDSLUITREDENEN } from '../domain/zaakeinde.js';
import { waaromVast } from './besluitstukken.js';
import {
  type EigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  werkAanAanvraagVanOuder,
  werkAanEigenAanvraag,
  type Werkuitkomst,
} from './eigen-aanvraag.js';
import { vraagGezag } from './gezag-vragen.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import type { JeugdzaakGesloten } from './jeugdzaakeinde-opslag.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { kanaalNaToets, overDeAanvraag } from './werk-aan-zaakeinde.js';

// R-096 Een Jeugdzaak sluiten zonder besluit, en heropenen (docs/context/jeugd/regels.md; ADR-0055) [P]. Gesloten is afgeleid uit de laatste rij. Sluiten
// kan tot het besluit is vastgesteld. Bij `dubbel` hoort de ouder het, na een verse toets van het gezag; is hij niet bevoegd, dan gaat er niets uit en
// sluit de zaak toch. Bij `overleden` gaat er nooit iets uit en wordt er geen gezag gevraagd: dat is er niet meer.

const SLUITEN = 'zaak sluiten';
const HEROPENEN = 'zaak heropenen';

export interface JeugdzaakIsGesloten {
  readonly id: string;
  readonly geslotenOp: string;
  readonly reden: Jeugdsluitreden;
  /** Hoe de ouder het hoort; null als er niets uitgaat. */
  readonly kanaal: Bekendmakingskanaal | null;
}

/** Vaste velden van de antwoorden; een test bewaakt ze. */
export const JEUGDZAAK_GESLOTEN_VELDEN = [
  'id',
  'geslotenOp',
  'reden',
  'kanaal',
] as const satisfies readonly (keyof JeugdzaakIsGesloten)[];

export interface JeugdzaakHeropend {
  readonly id: string;
  readonly heropendOp: string;
}
export const JEUGDZAAK_HEROPEND_VELDEN = ['id', 'heropendOp'] as const satisfies readonly (keyof JeugdzaakHeropend)[];

/** Alleen wat een Jeugdzaak kan hebben: er is altijd een aanvraag. */
type Gekozen = Pick<JeugdzaakGesloten, 'reden' | 'andereZaak'>;

/**
 * De zaak die doorloopt: over hetzelfde kind, een andere dan deze, en zelf niet dicht. Anders undefined, zonder te zeggen waarom. Met `vergrendel`
 * kan zij niet dichtgaan zolang deze transactie loopt: anders sluiten twee zaken elkaar als dubbel.
 */
async function zaakDieDoorloopt(
  opslag: Jeugdwerkopslag,
  aanvraag: EigenAanvraag,
  zaaknummer: string,
  vergrendel: boolean,
) {
  const id = zaaknummer === '' ? undefined : await opslag.aanvraagMetZaaknummer(zaaknummer);
  if (id === undefined || id === aanvraag.id) return undefined;
  const lees = async () => {
    const andere = await opslag.aanvraag(id);
    return andere?.jeugdige === aanvraag.jeugdige && andere.geslotenOp === null ? andere : undefined;
  };
  const gevonden = await lees();
  if (gevonden === undefined || !vergrendel) return gevonden;
  await opslag.vergrendelOokAanvraag(id);
  return lees();
}

export class JeugdzaakSluiten {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  /** 409 met de reden na het vaststellen of als de zaak al eindigde; 422 op de invoer. */
  async sluit(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: Pick<Sluitinvoer, 'reden' | 'andereZaak'>,
  ): Promise<JeugdzaakIsGesloten> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);

    const kan = async (
      opslag: Jeugdwerkopslag,
      aanvraag: EigenAanvraag,
      vergrendel: boolean,
    ): Promise<Werkuitkomst<Gekozen>> => {
      const vast = await waaromVast(opslag, id);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      const zaaknummer = schoonZaaknummer(invoer);
      const andere =
        invoer.reden === 'dubbel' ? await zaakDieDoorloopt(opslag, aanvraag, zaaknummer, vergrendel) : undefined;
      const toets = toetsSluiting(invoer, {
        heeftAanvraag: true,
        ontvangenOp: aanvraag.datumVanOntvangst,
        laatsteVerslagOp: null,
        vandaag,
        andereZaakLooptDoor: andere !== undefined,
      });
      if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      const reden = JEUGDSLUITREDENEN.find((r) => r === toets.sluiting.reden);
      if (reden === undefined) throw new Error('Een reden die niet bij een aanvraag jeugdhulp hoort');
      return {
        klaar: {
          reden,
          andereZaak: andere ? { zaaknummer, zelfdeOuder: andere.aanvrager === aanvraag.aanvrager } : null,
        },
      };
    };
    const aanvrager =
      invoer.reden === 'overleden'
        ? undefined
        : await vraagGezag(
            this.transacties,
            this.toets,
            consulent,
            id,
            { handeling: SLUITEN, tijdstip },
            (opslag, aanvraag) => kan(opslag, aanvraag, false),
          );

    return werkAanAanvraagVanOuder<JeugdzaakIsGesloten>(
      this.transacties,
      consulent,
      id,
      SLUITEN,
      async (opslag, aanvraag) => {
        const mag = await kan(opslag, aanvraag, true);
        if ('weigering' in mag) return mag;
        const { reden, andereZaak } = mag.klaar;
        const over = await overDeAanvraag(opslag, aanvraag, vandaag);
        const gehoord =
          aanvrager === undefined ? { kanaal: null } : await kanaalNaToets(opslag, aanvraag, aanvrager, over.zaak);
        if ('weigering' in gehoord) return gehoord;
        const { kanaal } = gehoord;

        await opslag.voegSluithandelingToe(id, {
          volgnummer: (await opslag.sluithandelingen(id)).length + 1,
          handeling: 'gesloten',
          reden,
          andereZaak,
          kanaal,
          door: consulent.id,
          op: tijdstip,
        });
        if (kanaal === 'portaal') {
          await opslag.voegBerichtToe({
            id: this.nieuwId(),
            aanvraag: id,
            persoon: aanvraag.aanvrager,
            soort: 'zaak gesloten',
            inhoud: bevestigJeugdsluiting({ geslotenOp: vandaag, andereZaak: nummerVoorDeOuder(andereZaak) }, over),
            toegankelijkOp: tijdstip,
          });
        }
        return { klaar: { id, geslotenOp: vandaag, reden, kanaal } };
      },
    );
  }

  /** Altijd mogelijk bij een zaak die zonder besluit dicht is; anders 409. De zaak staat weer waar ze stond, en de beslistermijn is niet opgeschoven. */
  heropen(consulent: Jeugdmedewerker, id: string): Promise<JeugdzaakHeropend> {
    const tijdstip = this.nu();
    return werkAanEigenAanvraag(this.transacties, consulent, id, HEROPENEN, async (opslag, aanvraag) => {
      if (aanvraag.geslotenZonderBesluit === null) {
        return { weigering: new JeugdstandPastNiet((await waaromVast(opslag, id)) ?? 'zaak niet gesloten') };
      }
      await opslag.voegSluithandelingToe(id, {
        volgnummer: (await opslag.sluithandelingen(id)).length + 1,
        handeling: 'heropend',
        door: consulent.id,
        op: tijdstip,
      });
      return { klaar: { id, heropendOp: dagInNederland(tijdstip) } };
    });
  }
}

/** R-040: de ouder leest het nummer alleen als hij die zaak zelf aanvroeg. */
export const nummerVoorDeOuder = (andereZaak: JeugdzaakGesloten['andereZaak']): string | null =>
  andereZaak?.zelfdeOuder === true ? andereZaak.zaaknummer : null;
