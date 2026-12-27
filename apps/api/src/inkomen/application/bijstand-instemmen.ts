import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import type { Inkomensopslag, Inkomenstransacties } from './inkomensopslag.js';

// R-060 Later alsnog instemmen met berichten via het portaal (docs/context/inkomen/regels.md; B-007 art. 2:8; ADR-0031, zoals bij de Wmo en Jeugd) [P]:
// voor deze ene aanvraag, en tot het besluit is vastgesteld. Berichten van daarvoor komen niet alsnog in het portaal. Onder de lock op de aanvraag, die het
// vaststellen ook neemt.

const DOEL: Doel = 'bijstand aanvragen';
const HANDELING = 'instemmen met het portaal';

export class InstemmenPastNiet extends Error {
  constructor(readonly reden: 'al ingestemd' | 'al vastgesteld') {
    super(`Instemmen kan niet meer: ${reden}`);
    this.name = 'InstemmenPastNiet';
  }
}

export class BijstandInstemmen {
  constructor(
    private readonly transacties: Inkomenstransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async stemIn(inwoner: Inwoner, id: string): Promise<void> {
    eisAanvrager(inwoner, DOEL);
    const { gemeente } = inwoner;
    const regel = (persoon: string | undefined, handeling: string) =>
      auditregelVanAanvrager(inwoner, persoon, { handeling, doel: DOEL, aanvraag: id });
    const weigering = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag) => {
          const persoon = await persoonVan(opslag, inwoner);
          const reden = await redenTegen(opslag, persoon, id);
          if (reden === undefined) await opslag.voegInstemmingToe(id, this.nu());
          await opslag.schrijfAudit(regel(persoon, reden === undefined ? HANDELING : `${HANDELING} geweigerd`));
          return reden;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(undefined, `${HANDELING} bezet`)),
    );
    if (weigering !== undefined) throw weigering;
  }
}

async function redenTegen(opslag: Inkomensopslag, persoon: string | undefined, id: string): Promise<Error | undefined> {
  if ((await opslag.aanvraag(id))?.persoon !== persoon || persoon === undefined) {
    return new InkomensaanvraagNietGevonden();
  }
  await opslag.vergrendelAanvraag(id);
  // Onder de lock opnieuw lezen: een ander venster kan net hebben ingestemd.
  if ((await opslag.aanvraag(id))?.instemmingPortaalOp !== null) return new InstemmenPastNiet('al ingestemd');
  return (await opslag.heeftBesluit(id)) ? new InstemmenPastNiet('al vastgesteld') : undefined;
}
