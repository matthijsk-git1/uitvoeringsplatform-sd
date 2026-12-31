import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker, type MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import type { Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import { BeschikkingGeweigerd, type Dossier, leesDossier } from './dossier.js';

// Wat elke handeling van de consulent aan de beschikking van zijn eigen melding deelt (R-028, R-030; ADR-0020, ADR-0033):
// eerst de lock op de melding, dan de toegang, dan de aanvraag en haar dossier, dan het werk, en in dezelfde transactie
// precies één auditregel, ook van een weigering. Het object in de audit is de beschikking, met het ID van de aanvraag
// (ADR-0037, aanvulling 2026-12-10); zonder aanvraag of zonder toegang de melding.

export const VOORBEREIDEN: Doel = 'besluit voorbereiden';

export const regelVanConsulent =
  (medewerker: Medewerker) =>
  (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
    actor: medewerker.id,
    actortype: 'medewerker',
    handeling,
    objecttype,
    objectId,
    doel: VOORBEREIDEN,
  });

type Uitkomst<T> = { readonly klaar: T } | { readonly weigering: Error; readonly aanvraag?: string | undefined };

export async function werkAanBeschikking<T>(
  transacties: Beschikkingtransacties,
  medewerker: Medewerker,
  melding: string,
  handeling: string,
  vandaag: Kalenderdatum,
  werk: (
    opslag: Beschikkingopslag,
    dossier: Dossier,
    gegevens: MeldingGegevens,
  ) => Promise<{ readonly klaar: T } | { readonly weigering: Error }>,
): Promise<T> {
  const regel = regelVanConsulent(medewerker);
  const { gemeente } = medewerker;
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(gemeente, async (opslag): Promise<Uitkomst<T>> => {
        const gegevens = await opslag.vergrendelMelding(melding);
        const gedaan = await (async (): Promise<Uitkomst<T>> => {
          if (!magBehandelen(medewerker, gegevens, VOORBEREIDEN)) return { weigering: new MeldingNietGevonden() };
          const aanvraag = await opslag.aanvraagBij(melding);
          if (aanvraag === undefined) return { weigering: new BeschikkingGeweigerd('geen aanvraag') };
          const dossier = await leesDossier(opslag, aanvraag, vandaag);
          if (dossier === undefined) {
            return { weigering: new BeschikkingGeweigerd('gemeente niet ingesteld'), aanvraag: aanvraag.id };
          }
          const resultaat = await werk(opslag, dossier, gegevens);
          if ('weigering' in resultaat) return { ...resultaat, aanvraag: aanvraag.id };
          await opslag.schrijfAudit(regel(handeling, 'beschikking', aanvraag.id));
          return resultaat;
        })();
        if ('weigering' in gedaan) {
          await opslag.schrijfAudit(
            gedaan.aanvraag === undefined
              ? regel(`${handeling} geweigerd`, 'melding', melding)
              : regel(`${handeling} geweigerd`, 'beschikking', gedaan.aanvraag),
          );
        }
        return gedaan;
      }),
    auditInNieuweTransactie(transacties, gemeente, regel(`${handeling} bezet`, 'melding', melding)),
  );
  if ('klaar' in uitkomst) return uitkomst.klaar;
  throw uitkomst.weigering;
}
