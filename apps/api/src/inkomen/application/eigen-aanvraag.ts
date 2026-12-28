import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { HuidigeToewijzing } from '../domain/toewijzen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { auditregelVanMedewerker, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-072 Wat een inkomensconsulent met een aanvraag mag doen (docs/context/inkomen/regels.md): alleen als ze nu aan hem is toegewezen. Schrijven
// toetst dat onder de lock, in dezelfde transactie als het werk (LES-0015): is de aanvraag intussen herverdeeld, dan is er niets opgeslagen.

export const BEOORDELEN: Doel = 'bijstand beoordelen';
export const CONSULENT = 'inkomensconsulent';

export type EigenAanvraag = AanvraagMetToewijzing & { readonly toewijzing: HuidigeToewijzing };

/** De aanvraag als deze medewerker haar nu mag behandelen: rol, doel én toewijzing. */
export async function eigenAanvraag(
  opslag: Pick<Inkomenswerkopslag, 'aanvraag'>,
  consulent: Inkomensmedewerker,
  id: string,
): Promise<EigenAanvraag | undefined> {
  if (!heeftDoel(consulent, CONSULENT, BEOORDELEN)) return undefined;
  const aanvraag = await opslag.aanvraag(id);
  if (!aanvraag?.toewijzing || aanvraag.toewijzing.consulent !== consulent.id) return undefined;
  return { ...aanvraag, toewijzing: aanvraag.toewijzing };
}

/** Wat het werk opleverde, of waarom het niet mag. Een weigering slaat niets op behalve haar auditregel. */
export type Werkuitkomst<T> = { readonly klaar: T } | { readonly weigering: Error };

/**
 * Lezen bij een aanvraag die van deze consulent is. Geeft het werk niets, dan bestaat het gevraagde niet bij deze aanvraag. Elke weigering krijgt één
 * auditregel; de regels van het lezen zelf schrijft het werk.
 */
export async function leesBijEigenAanvraag<T>(
  transacties: Inkomenswerktransacties,
  consulent: Inkomensmedewerker,
  id: string,
  werk: (opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag) => Promise<T | undefined>,
): Promise<T> {
  const gevonden = await transacties.binnen(consulent.gemeente, async (opslag) => {
    const eigen = await eigenAanvraag(opslag, consulent, id);
    const uitkomst = eigen && (await werk(opslag, eigen));
    if (uitkomst === undefined) {
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen geweigerd', id, BEOORDELEN));
    }
    return uitkomst;
  });
  if (gevonden === undefined) throw new InkomensaanvraagNietGevonden();
  return gevonden;
}

/**
 * Schrijven op een aanvraag, onder de lock. Het werk schrijft zelf de auditregel van wat er veranderde; deze functie die van een weigering of een
 * bezette aanvraag. `mag` leest de aanvraag onder de lock, of zegt waarom het niet mag.
 */
export async function werkOnderLock<T, A>(
  transacties: Inkomenswerktransacties,
  medewerker: Inkomensmedewerker,
  regel: (handeling: string) => AuditRegel,
  handeling: string,
  mag: (opslag: Inkomenswerkopslag) => Promise<Werkuitkomst<A>>,
  werk: (opslag: Inkomenswerkopslag, onderwerp: A) => Promise<Werkuitkomst<T>>,
): Promise<T> {
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(medewerker.gemeente, async (opslag): Promise<Werkuitkomst<T>> => {
        const onderwerp = await mag(opslag);
        const gedaan = 'weigering' in onderwerp ? onderwerp : await werk(opslag, onderwerp.klaar);
        if ('weigering' in gedaan) await opslag.schrijfAudit(regel(`${handeling} geweigerd`));
        return gedaan;
      }),
    auditInNieuweTransactie(transacties, medewerker.gemeente, regel(`${handeling} bezet`)),
  );
  if ('weigering' in uitkomst) throw uitkomst.weigering;
  return uitkomst.klaar;
}
