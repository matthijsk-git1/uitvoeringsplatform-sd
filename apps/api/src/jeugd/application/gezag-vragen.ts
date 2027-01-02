import type { Gezagsuitkomst } from '../domain/bevoegdheid.js';
import type { GetoetsteGemeentehandeling } from '../domain/taken.js';
import {
  alleenVanEenOuder,
  BEOORDELEN,
  type EigenAanvraagVanOuder,
  teBehandelen,
  type Werkuitkomst,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, JEUGDAANVRAAG, type Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';
import type { GetoetsteAanvrager, KinderenToetsen } from './kinderen-toetsen.js';

// R-039 Het gezag van de aanvrager bij een handeling van de consulent (docs/context/jeugd/regels.md): eerst alles toetsen wat zonder de bron kan, dan
// de bron vragen buiten een transactie, en daarna onder de lock nog een keer alles.

/** Wat er zonder het gezag al over te zeggen is: eerst zonder de bron, en onder de lock nog een keer. */
export type Toets<T> = (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraagVanOuder) => Promise<Werkuitkomst<T>>;

/** Eerst zonder de bron: wat al niet kan, vraagt geen gezag op. Dat is dan een weigering met een auditregel. */
export async function vraagGezag(
  transacties: Jeugdwerktransacties,
  bron: Pick<KinderenToetsen, 'vanDeAanvrager'>,
  consulent: Jeugdmedewerker,
  id: string,
  wat: {
    readonly handeling: GetoetsteGemeentehandeling;
    /** Hoe de handeling in de audit heet, als dat anders is. */
    readonly inDeAudit?: string;
    readonly objecttype?: string;
    readonly tijdstip: string;
  },
  kan: Toets<unknown>,
): Promise<GetoetsteAanvrager> {
  const { gemeente } = consulent;
  const { handeling, inDeAudit = handeling, objecttype = JEUGDAANVRAAG, tijdstip } = wat;
  const weigering = await transacties.binnen(gemeente, async (opslag) => {
    const mag = await teBehandelen(opslag, consulent, id, inDeAudit);
    const uitkomst = 'weigering' in mag ? mag : await alleenVanEenOuder(kan)(opslag, mag.aanvraag);
    if ('klaar' in uitkomst) return undefined;
    const regel = auditregelVanMedewerker(consulent, `${inDeAudit} geweigerd`, id, BEOORDELEN, objecttype);
    await opslag.schrijfAudit(regel);
    return uitkomst.weigering;
  });
  if (weigering !== undefined) throw weigering;
  const aanvrager = await bron.vanDeAanvrager(gemeente, id, handeling, tijdstip);
  if (aanvrager === undefined) throw new Error('Een toegewezen aanvraag jeugdhulp is verdwenen');
  return aanvrager;
}

/** Legt de toets vast. Een blokkade die er net bij kwam, gaat voor wat de bron zei (V-J6). */
export async function gezagOnderSlot(
  opslag: Jeugdwerkopslag,
  { aanvrager: ouder, jeugdige }: EigenAanvraagVanOuder,
  getoetst: GetoetsteAanvrager,
): Promise<Gezagsuitkomst> {
  await opslag.vergrendelBlokkade({ ouder, jeugdige });
  const geblokkeerd = (await opslag.laatsteBlokkade({ ouder, jeugdige }))?.blokkade;
  const uitkomst = geblokkeerd ? 'niet bevoegd' : getoetst.bevoegdheid.uitkomst;
  await getoetst.legVast(opslag, uitkomst);
  return uitkomst;
}
