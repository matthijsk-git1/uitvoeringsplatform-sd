import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { type Rol, toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { type Beheerfout, toetsNaam } from '../domain/beheer.js';
import type { Beheerder, Beheeropslag, Beheertransacties } from './poorten.js';

// Wat elke handeling van de beheerder en de goedkeurder gemeen heeft (R-023, R-074 en R-079; ADR-0035): de rol en het doel, de auditregels, en hoe een weigering
// naar buiten komt.

/** Zonder de rol die bij de handeling hoort, of het doel: 403, zonder auditregel (T6). */
export class GeenBeheerder extends Error {
  constructor() {
    super('Geen beheerder');
    this.name = 'GeenBeheerder';
  }
}

/** Een onbekend team of een onbekende medewerker: 404, met een auditregel. */
export class NietGevonden extends Error {
  constructor() {
    super('Niet gevonden');
    this.name = 'NietGevonden';
  }
}

/** Een fout in de inhoud: 422 met de reden als vaste waarde, met een auditregel (ADR-0028, aanvulling 2026-12-04). */
export class BeheerGeweigerd extends Error {
  constructor(readonly reden: Beheerfout) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'BeheerGeweigerd';
  }
}

export type Uitkomst<T> = { readonly klaar: T } | { readonly weigering: 'niet gevonden' | Beheerfout };

/** Eén doel is van de goedkeurder (R-079), de rest van de beheerder. Ook de beheerrol heeft het doel van de beheerder; die komt hier nooit. */
const rolBij = (doel: Doel): Rol => (doel === 'inrichting goedkeuren' ? 'goedkeurder' : 'beheerder');

export function eisBeheerder(beheerder: Beheerder, doel: Doel): void {
  if (!beheerder.rollen.includes(rolBij(doel)) || !toetsDoel(beheerder.rollen, doel).toegestaan) {
    throw new GeenBeheerder();
  }
}

/** Waar een handeling over gaat, met het doel (R-005). */
export interface Voorwerp {
  readonly objecttype: string;
  readonly objectId: string;
  readonly doel: Doel;
}

export const auditregel = (beheerder: Beheerder, handeling: string, voorwerp: Voorwerp): AuditRegel => ({
  actor: beheerder.id,
  actortype: 'medewerker',
  handeling,
  ...voorwerp,
});

/**
 * De naam uit de inlog, zodat bij de laatste wijzigingen een naam staat en geen ID (R-023; ADR-0034, aanvulling 2026-12-29). Alleen als hij nieuw of anders
 * is. Geeft de inlogdienst geen bruikbare naam, dan gaat de wijziging gewoon door. De naam zelf komt niet in de audit (BE-I2).
 */
async function legNaamVast(opslag: Beheeropslag, beheerder: Beheerder, doel: Doel): Promise<void> {
  const toets = toetsNaam(beheerder.naam ?? '');
  if (!toets.geldig || (await opslag.beheerdernaam(beheerder.id)) === toets.naam) return;
  await opslag.bewaarBeheerdernaam(beheerder.id, toets.naam);
  const voorwerp: Voorwerp = { objecttype: 'beheerdernaam', objectId: beheerder.id, doel };
  await opslag.schrijfAudit(auditregel(beheerder, 'naam uit de inlog vastleggen', voorwerp));
}

/**
 * Eén wijziging: de rol toetsen, dan in één transactie het werk. Een weigering schrijft `<handeling> geweigerd` in
 * dezelfde transactie; een lock die te lang wacht `<handeling> bezet` in een nieuwe (ADR-0033).
 */
export async function wijzigAlsBeheerder<T>(
  transacties: Beheertransacties,
  beheerder: Beheerder,
  handeling: string,
  voorwerp: Voorwerp,
  werk: (opslag: Beheeropslag) => Promise<Uitkomst<T>>,
): Promise<T> {
  eisBeheerder(beheerder, voorwerp.doel);
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
        await legNaamVast(opslag, beheerder, voorwerp.doel);
        const u = await werk(opslag);
        if ('weigering' in u) await opslag.schrijfAudit(auditregel(beheerder, `${handeling} geweigerd`, voorwerp));
        return u;
      }),
    () =>
      transacties.binnen(beheerder.gemeente, beheerder.id, (opslag) =>
        opslag.schrijfAudit(auditregel(beheerder, `${handeling} bezet`, voorwerp)),
      ),
  );
  if ('klaar' in uitkomst) return uitkomst.klaar;
  if (uitkomst.weigering === 'niet gevonden') throw new NietGevonden();
  throw new BeheerGeweigerd(uitkomst.weigering);
}
