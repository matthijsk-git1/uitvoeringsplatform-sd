import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import {
  type EindeZonderBesluit,
  magBehandelen,
  type Medewerker,
  type MeldingGegevens,
} from '../../wmo-melding/application/poorten.js';
import { eindeOnderzoekstermijn } from '../../wmo-melding/application/werkvoorraad-regel.js';
import { aanvragenMogelijkOp } from '../domain/aanvraag.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type { Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import { leesDossier, StandVeranderd } from './dossier.js';
import { ligtBijEenAnder } from './reactie-en-uitstel.js';
import { regelVanConsulent, VOORBEREIDEN } from './werk-aan-beschikking.js';

// Wat doorsturen (R-091), sluiten en heropenen (R-092) en de brief erbij delen (docs/context/wmo-aanvraag/regels.md; ADR-0055): eerst de lock op
// de melding (ADR-0033), dan de toegang van de consulent aan wie zij is toegewezen, dan de stand en het werk, en in dezelfde transactie precies één
// auditregel, ook van een weigering. Het object is altijd de melding: er hoeft geen aanvraag te zijn.

/** De zaak zoals zij er na de lock voor staat. */
export interface Zaakstand {
  readonly melding: MeldingGegevens & { readonly eersteVerstrekking: string | null };
  readonly cliënt: string;
  readonly aanvraag: OpgeslagenAanvraag | undefined;
  readonly einde: EindeZonderBesluit | null;
  /** Waarom er geen einde zonder besluit meer bij kan: de aanvraag is ingetrokken of er is een besluit vastgesteld. */
  readonly afgehandeld: 'ingetrokken' | 'al vastgesteld' | 'al bekendgemaakt' | null;
  /** Ligt er een besluit bij de toetser of de besluitvormer? */
  readonly besluitAangeboden: boolean;
  /** De dag waarop het laatste verslag is verstrekt, of null. */
  readonly laatsteVerslagOp: Kalenderdatum | null;
}

export async function leesZaakstand(
  opslag: Beschikkingopslag,
  melding: Zaakstand['melding'],
  cliënt: string,
  vandaag: Kalenderdatum,
): Promise<Zaakstand> {
  const aanvraag = await opslag.aanvraagBij(melding.id);
  // Zonder inrichting van de gemeente is er nooit een besluit aangeboden of vastgesteld.
  const dossier = aanvraag && (await leesDossier(opslag, aanvraag, vandaag));
  const ingetrokken = aanvraag !== undefined && (await opslag.intrekking(aanvraag.id)) !== undefined;
  const vaststelling = dossier?.vaststelling;
  const verslag = await opslag.laatsteVerstrekteVersie(melding.id);
  return {
    melding,
    cliënt,
    aanvraag,
    einde: await opslag.eindeVan(melding.id),
    afgehandeld: ingetrokken
      ? 'ingetrokken'
      : vaststelling === undefined
        ? null
        : vaststelling.bekendgemaaktOp === null
          ? 'al vastgesteld'
          : 'al bekendgemaakt',
    besluitAangeboden: dossier !== undefined && ligtBijEenAnder(dossier),
    laatsteVerslagOp: verslag === undefined ? null : dagInNederland(verslag.verstrektOp),
  };
}

/** Waarom doorsturen of sluiten nu niet kan, of undefined. */
export function nietMeerTeBeëindigen({ einde, afgehandeld }: Zaakstand): StandVeranderd | undefined {
  if (einde !== null) return new StandVeranderd(einde.soort === 'gesloten' ? 'zaak gesloten' : 'doorgestuurd');
  return afgehandeld === null ? undefined : new StandVeranderd(afgehandeld);
}

/** R-016: kan de cliënt op deze dag een aanvraag doen? */
export function kanAanvragenOp({ melding }: Pick<Zaakstand, 'melding'>, dag: Kalenderdatum): boolean {
  const einde = binnenDeTabel(
    () => eindeOnderzoekstermijn(kalenderdatum(melding.meldingsdatum)),
    () => null,
  );
  const onderzocht = melding.eersteVerstrekking === null ? null : dagInNederland(melding.eersteVerstrekking);
  return aanvragenMogelijkOp(dag, onderzocht, einde).mogelijk;
}

type Resultaat<T> = { readonly klaar: T } | { readonly weigering: Error };

export async function werkAanZaakeinde<T>(
  transacties: Beschikkingtransacties,
  medewerker: Medewerker,
  melding: string,
  handeling: string,
  vandaag: Kalenderdatum,
  werk: (opslag: Beschikkingopslag, stand: Zaakstand) => Promise<Resultaat<T>>,
): Promise<T> {
  const regel = regelVanConsulent(medewerker);
  const { gemeente } = medewerker;
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(gemeente, async (opslag): Promise<Resultaat<T>> => {
        const gegevens = await opslag.vergrendelMelding(melding);
        const gedaan = await (async (): Promise<Resultaat<T>> => {
          if (gegevens === undefined || !magBehandelen(medewerker, gegevens, VOORBEREIDEN)) {
            return { weigering: new MeldingNietGevonden() };
          }
          const cliënt = await opslag.cliëntVan(melding);
          if (cliënt === undefined) return { weigering: new AanvraagGeweigerd('geen cliënt bij de melding') };
          return werk(opslag, await leesZaakstand(opslag, gegevens, cliënt, vandaag));
        })();
        await opslag.schrijfAudit(regel('klaar' in gedaan ? handeling : `${handeling} geweigerd`, 'melding', melding));
        return gedaan;
      }),
    auditInNieuweTransactie(transacties, gemeente, regel(`${handeling} bezet`, 'melding', melding)),
  );
  if ('klaar' in uitkomst) return uitkomst.klaar;
  throw uitkomst.weigering;
}
