import { type Aanvulling, stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { bepaalBeslistermijn } from '../../wmo-aanvraag/domain/beslistermijn.js';
import {
  bepaalTermijnstatusBeslistermijn,
  type TermijnstatusBeslistermijn,
} from '../../wmo-aanvraag/domain/termijnstatus-beslistermijn.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { grensOp, type Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import { bepaalOnderzoekstermijn } from './onderzoekstermijn.js';
import { bepaalTermijnstatus, type Termijnstatus } from './termijnstatus.js';

// R-027 De beslistermijn in werkvoorraad en teamwerkvoorraad (docs/context/wmo-aanvraag/regels.md).
// Eigen productregel [P] (besluit 8) op twee wettelijke termijnen met elk een eigen begin: B-001 art. 2.3.2 lid 1
// (R-001) en art. 2.3.5 lid 2 (R-026) [F]. De lijsten tonen per melding één uiterste datum: die van de termijn die
// nu loopt, met haar naam. Zonder aanvraag loopt de onderzoekstermijn (R-002, ook `onderzoek uitgevoerd`); zodra er
// een aanvraag is, loopt alleen de beslistermijn. De regel staat bij de melding, omdat de werkvoorraad van de melding
// is (ADR-0037, optie 1A). Uitstel waarmee de cliënt instemde, telt vanaf de dag van instemmen (R-089 van wmo-aanvraag; ADR-0015).
// Wacht de gemeente op een aanvulling (R-090 van wmo-aanvraag), dan staat de beslistermijn stil en is er geen uiterste datum.

export type NaamLopendeTermijn = 'onderzoekstermijn' | 'beslistermijn';

export interface LopendeTermijn {
  readonly regel: 'R-027';
  readonly termijn: NaamLopendeTermijn;
  /** Het einde van de lopende termijn; de sortering van R-003 gebruikt deze datum. Null als de beslistermijn stilstaat. */
  readonly einddatum: Kalenderdatum | null;
  readonly status: Termijnstatus | TermijnstatusBeslistermijn;
  /** Null bij `onderzoek uitgevoerd`: dan loopt er geen termijn. Ook null als de beslistermijn stilstaat. */
  readonly resterendeDagen: number | null;
  readonly uitleg: string;
}

export interface TermijnenVanMelding {
  readonly meldingsdatum: Kalenderdatum;
  /** De dag van de eerste verstrekking van het verslag (R-013), of null. */
  readonly onderzoekUitgevoerdOp: Kalenderdatum | null;
  /** De aanvraagdatum (R-025), of null als er geen aanvraag is. */
  readonly aanvraagdatum: Kalenderdatum | null;
  /** Uitstel van de beslistermijn; weggelaten: geen. */
  readonly uitstel?: readonly Uitstelperiode[] | undefined;
  /** De vraag om aanvulling; weggelaten: geen. */
  readonly aanvulling?: Aanvulling | undefined;
}

/**
 * Een aanvraag telt vanaf de aanvraagdatum: op een peildatum daarvóór loopt nog de onderzoekstermijn, zodat een
 * opvraging met een eerdere peildatum (ADR-0015) klopt met wat toen gold.
 */
export function looptBeslistermijn(
  melding: TermijnenVanMelding,
  peildatum: Kalenderdatum,
): melding is TermijnenVanMelding & { readonly aanvraagdatum: Kalenderdatum } {
  return melding.aanvraagdatum !== null && melding.aanvraagdatum <= peildatum;
}

/** Met de signaalgrenzen van de gemeente zoals die op de peildatum gelden (R-077). */
export function bepaalLopendeTermijn(
  melding: TermijnenVanMelding,
  peildatum: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): LopendeTermijn {
  if (looptBeslistermijn(melding, peildatum)) {
    const uitstel = (melding.uitstel ?? []).filter((u) => u.ingestemdOp <= peildatum);
    const stilstand = melding.aanvulling === undefined ? null : stilstandVan(melding.aanvulling, peildatum);
    const termijn = bepaalBeslistermijn(melding.aanvraagdatum, uitstel, stilstand);
    if (termijn.einddatum === null) {
      const { uitleg } = termijn;
      return {
        regel: 'R-027',
        termijn: 'beslistermijn',
        einddatum: null,
        status: 'staat stil',
        resterendeDagen: null,
        uitleg,
      };
    }
    const { status, resterendeDagen } = bepaalTermijnstatusBeslistermijn(
      termijn.einddatum,
      peildatum,
      grensOp(grenzen, 'wmo-beslissen', peildatum),
    );
    return {
      regel: 'R-027',
      termijn: 'beslistermijn',
      einddatum: termijn.einddatum,
      status,
      resterendeDagen,
      uitleg: termijn.uitleg,
    };
  }
  const termijn = bepaalOnderzoekstermijn(melding.meldingsdatum);
  const { status, resterendeDagen } = bepaalTermijnstatus(
    termijn.einddatum,
    peildatum,
    grensOp(grenzen, 'wmo-onderzoek', peildatum),
    melding.onderzoekUitgevoerdOp,
  );
  return {
    regel: 'R-027',
    termijn: 'onderzoekstermijn',
    einddatum: termijn.einddatum,
    status,
    resterendeDagen,
    uitleg: termijn.uitleg,
  };
}
