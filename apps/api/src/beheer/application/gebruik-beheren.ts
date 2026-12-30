import type { Doel } from '../../autorisatie/domain/doel.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import { MINSTENS_MEDEWERKERS, SCHERMEN } from '../../gebruik/domain/gebruik.js';
import {
  type Formuliergebruik,
  type Maandgebruik,
  perMaand,
  type Schermgebruik,
} from '../../gebruik/domain/maandoverzicht.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties } from './poorten.js';

// R-087 De beheerder zet het tellen van schermgebruik aan of uit, en ziet de aantallen per maand (ADR-0054). Alleen de rol `beheerder` met het doel
// `inrichting beheren`; zonder die rol 403 zonder auditregel. De trigger van de inrichting legt vast wie het aan- of uitzette. Uitzetten gooit de tellers
// weg: ze hebben dan geen doel meer, en er is niets dat ze later nog opruimt.

const DOEL: Doel = 'inrichting beheren';

export interface Telgroep {
  readonly rol: RolInTeam;
  /** Of er genoeg medewerkers met deze rol zijn. Niet hoeveel het er zijn. */
  readonly genoeg: boolean;
}

export interface Gebruiksoverzicht {
  /** Of de gemeente nu telt. */
  readonly tellen: boolean;
  /** Vanaf hoeveel medewerkers met een rol er geteld wordt. */
  readonly minstens: number;
  readonly groepen: readonly Telgroep[];
  /** De laatste maand eerst. */
  readonly maanden: readonly Maandgebruik[];
}

/** Vaste velden van het antwoord (BE-I1, I15): nergens een medewerker, een team, een zaak of een tijdstip. */
export const GEBRUIK_VELDEN = {
  overzicht: ['tellen', 'minstens', 'groepen', 'maanden'],
  groep: ['rol', 'genoeg'],
  maand: ['maand', 'schermen', 'formulieren'],
  scherm: ['rol', 'scherm', 'geopend'],
  formulier: ['rol', 'formulier', 'begonnen', 'opgeslagen', 'nietOpgeslagen', 'stoptBij', 'tegengehoudenDoor'],
} as const satisfies {
  readonly overzicht: readonly (keyof Gebruiksoverzicht)[];
  readonly groep: readonly (keyof Telgroep)[];
  readonly maand: readonly (keyof Maandgebruik)[];
  readonly scherm: readonly (keyof Schermgebruik)[];
  readonly formulier: readonly (keyof Formuliergebruik)[];
};

const voorwerp = ({ gemeente }: Beheerder): Voorwerp => ({ objecttype: 'gebruik', objectId: gemeente, doel: DOEL });

async function overzicht(opslag: Beheeropslag): Promise<Gebruiksoverzicht> {
  const leden = (await opslag.leden((await opslag.teams()).map((t) => t.id))).filter((l) => l.ingelogd);
  const aantal = (rol: RolInTeam) => new Set(leden.filter((l) => l.rol === rol).map((l) => l.medewerker)).size;
  return {
    tellen: await opslag.teltGebruik(),
    minstens: MINSTENS_MEDEWERKERS,
    groepen: (Object.keys(SCHERMEN) as RolInTeam[]).map((rol) => ({
      rol,
      genoeg: aantal(rol) >= MINSTENS_MEDEWERKERS,
    })),
    maanden: perMaand(await opslag.gebruikstellers()),
  };
}

export class GebruikBeheren {
  constructor(private readonly transacties: Beheertransacties) {}

  async bekijken(beheerder: Beheerder): Promise<Gebruiksoverzicht> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', voorwerp(beheerder)));
      return overzicht(opslag);
    });
  }

  /** Aan of uit, meteen. Uit: ook de tellers weg, met een eigen auditregel. */
  zet(beheerder: Beheerder, tellen: boolean): Promise<Gebruiksoverzicht> {
    const handeling = tellen ? 'gebruik tellen aanzetten' : 'gebruik tellen uitzetten';
    return wijzigAlsBeheerder(this.transacties, beheerder, handeling, voorwerp(beheerder), async (opslag) => {
      // De knop staat er alleen voor het andere: een collega was eerder.
      if (!(await opslag.zetGebruikTellen(tellen))) return { weigering: 'intussen gewijzigd' };
      if (!tellen) {
        await opslag.wisGebruikstellers();
        await opslag.schrijfAudit(auditregel(beheerder, 'gebruikstellers weggooien', voorwerp(beheerder)));
      }
      return { klaar: await overzicht(opslag) };
    });
  }
}
