import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { HuidigeToewijzing } from '../domain/toewijzen.js';
import {
  auditregelVanMedewerker,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import type { JeugdaanvraagMetToewijzing, Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-041 Wat een jeugdconsulent aan een aanvraag mag doen (docs/context/jeugd/regels.md): alleen als ze nu aan hem is toegewezen,
// getoetst onder de lock en in dezelfde transactie als het werk (LES-0015). Wordt de zaak intussen herverdeeld, dan is er niets
// opgeslagen en is ze voor hem weg (V-J11).

export const BEOORDELEN: Doel = 'jeugdhulp beoordelen';

export type EigenAanvraag = JeugdaanvraagMetToewijzing & { readonly toewijzing: HuidigeToewijzing };

/** De aanvraag als deze medewerker haar nu mag behandelen: rol, doel én toewijzing. */
export async function eigenAanvraag(
  opslag: Pick<Jeugdwerkopslag, 'aanvraag'>,
  consulent: Jeugdmedewerker,
  id: string,
): Promise<EigenAanvraag | undefined> {
  if (!heeftDoel(consulent, 'jeugdconsulent', BEOORDELEN)) return undefined;
  const aanvraag = await opslag.aanvraag(id);
  if (!aanvraag?.toewijzing || aanvraag.toewijzing.consulent !== consulent.id) return undefined;
  return { ...aanvraag, toewijzing: aanvraag.toewijzing };
}

/** De invoer klopt niet: 422 met een vaste reden, zonder gegevens van de aanvraag. */
export class JeugdinvoerGeweigerd extends Error {
  constructor(readonly reden: string) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'JeugdinvoerGeweigerd';
  }
}

/** De aanvraag is niet in de stand die deze handeling vraagt: 409 met een vaste reden; er is niets gewijzigd. */
export class JeugdstandPastNiet extends Error {
  constructor(readonly reden: string) {
    super(`Dit kan nu niet: ${reden}`);
    this.name = 'JeugdstandPastNiet';
  }
}

/** Wat het werk opleverde, of waarom het niet mag. Een weigering slaat niets op behalve haar auditregel. */
export type Werkuitkomst<T> = { readonly klaar: T } | { readonly weigering: Error };

/**
 * Eén schrijvende handeling op een aanvraag die van deze consulent is en die hij heeft opgepakt. Precies één auditregel: de
 * handeling, "<handeling> geweigerd" of "<handeling> bezet".
 */
export async function werkAanEigenAanvraag<T>(
  transacties: Jeugdwerktransacties,
  consulent: Jeugdmedewerker,
  id: string,
  handeling: string,
  werk: (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag) => Promise<Werkuitkomst<T>>,
): Promise<T> {
  const regel = (h: string): AuditRegel => auditregelVanMedewerker(consulent, h, id, BEOORDELEN);
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(consulent.gemeente, async (opslag): Promise<Werkuitkomst<T>> => {
        await opslag.vergrendelAanvraag(id);
        const aanvraag = await eigenAanvraag(opslag, consulent, id);
        let gedaan: Werkuitkomst<T>;
        if (aanvraag === undefined) gedaan = { weigering: new JeugdaanvraagNietGevonden() };
        // [P] Eerst bewust oppakken (R-041): zo staat vast wie de zaak behandelt voordat er iets wordt vastgelegd.
        else if (!aanvraag.toewijzing.opgepakt) gedaan = { weigering: new JeugdstandPastNiet('nog niet opgepakt') };
        else gedaan = await werk(opslag, aanvraag);
        await opslag.schrijfAudit(regel('klaar' in gedaan ? handeling : `${handeling} geweigerd`));
        return gedaan;
      }),
    auditInNieuweTransactie(transacties, consulent.gemeente, regel(`${handeling} bezet`)),
  );
  if ('weigering' in uitkomst) throw uitkomst.weigering;
  return uitkomst.klaar;
}
