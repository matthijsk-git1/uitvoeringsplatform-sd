import type { AuditRegel } from '../../audit/audittrail.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../wmo-melding/application/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { magBehandelen, type Medewerker } from '../../wmo-melding/application/poorten.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsRegistratie } from '../domain/aanvraag.js';
import { aanvraagdatumUit } from '../domain/aanvraagdatum.js';
import {
  type Aangevraagd,
  AanvraagGeweigerd,
  alAangevraagd,
  legAanvraagVast,
  type Uitkomst,
} from './aanvraag-vastleggen.js';
import type { Aanvraagtransacties } from './aanvraagopslag.js';

// R-025 Een aanvraag registreren in de werkplek (docs/context/wmo-aanvraag/regels.md; besluit 1; ADR-0037). De
// consulent aan wie de melding is toegewezen legt een aanvraag vast die per post, per e-mail of aan de balie
// binnenkwam, met het doel `besluit voorbereiden`. De aanvraagdatum is de dag van ontvangst, niet de dag van
// registreren, en nooit een dag in de toekomst; R-016 wordt getoetst op de dag van ontvangst [A].
// De ontvangstbevestiging ontstaat alleen als bericht als de cliënt al instemde met het portaal; registreren vraagt
// er niet om (zoals het contactmoment dat een melding wordt, R-021).
// Weigeren, elk met de auditregel `aanvraag registreren geweigerd`: geen toegang of een onbekende melding `404` (ook
// zonder de rol consulent, ADR-0020); al een aanvraag `409`; een invoerfout of R-016 zegt nee `422`. Even bezet:
// `aanvraag registreren bezet` en 503 (ADR-0033).

const DOEL: Doel = 'besluit voorbereiden';
const HANDELING = 'aanvraag registreren';

export interface Registratieinvoer {
  readonly voorziening?: string | undefined;
  readonly weg?: string | undefined;
  readonly dagVanOntvangst?: string | undefined;
}

export class AanvraagRegistreren {
  constructor(
    private readonly transacties: Aanvraagtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async registreer(medewerker: Medewerker, melding: string, invoer: Registratieinvoer): Promise<Aangevraagd> {
    const { gemeente } = medewerker;
    const tijdstip = this.nu();
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });

    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Uitkomst> => {
          const vergrendeld = await opslag.vergrendelMelding(melding);
          const gevonden = await (async (): Promise<Uitkomst> => {
            // Eerst de toegang (ADR-0020): rol, doel en toewijzing; anders 404, zonder te zeggen of de melding bestaat.
            if (vergrendeld === undefined || !magBehandelen(medewerker, vergrendeld, DOEL)) {
              return { weigering: new MeldingNietGevonden() };
            }
            const al = await alAangevraagd(opslag, melding);
            if (al !== undefined) return al;
            // De dag van registreren, in Nederlandse tijd, is de grens voor de dag van ontvangst (GC-134).
            const toets = toetsRegistratie(invoer, aanvraagdatumUit(tijdstip));
            if (!toets.geldig) return { weigering: new AanvraagGeweigerd(toets.fout) };
            const cliënt = await opslag.cliëntVan(melding);
            if (cliënt === undefined) return { weigering: new AanvraagGeweigerd('geen cliënt bij de melding') };
            return legAanvraagVast(opslag, vergrendeld, {
              id: `A-${this.nieuwId()}`,
              voorziening: toets.registratie.voorziening,
              aanvraagdatum: toets.registratie.dagVanOntvangst,
              weg: toets.registratie.weg,
              ontvangenOp: null,
              geregistreerdOp: tijdstip,
              geregistreerdDoor: medewerker.id,
              cliënt,
              bericht: { id: `B-${this.nieuwId()}`, toegankelijkOp: tijdstip },
              audit: (objecttype, objectId) => regel(HANDELING, objecttype, objectId),
            });
          })();
          if ('weigering' in gevonden) {
            await opslag.schrijfAudit(
              gevonden.aanvraag === undefined
                ? regel(`${HANDELING} geweigerd`, 'melding', melding)
                : regel(`${HANDELING} geweigerd`, 'aanvraag', gevonden.aanvraag),
            );
          }
          return gevonden;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`, 'melding', melding)),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    throw uitkomst.weigering;
  }
}
