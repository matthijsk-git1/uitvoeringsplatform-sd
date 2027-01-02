import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { JeugdstandPastNiet } from './eigen-aanvraag.js';
import type { Jeugdtransacties } from './jeugdopslag.js';
import { auditregelVanOuder, eisOuder, type KinderenToetsen, NietBeschikbaar } from './kinderen-toetsen.js';

// R-037 Later alsnog instemmen met berichten via het portaal (docs/context/jeugd/regels.md; ADR-0031, aanvulling "later alsnog
// instemmen"; B-007 art. 2:8). [P] De ouder die aanvroeg, na dezelfde toets als bij elke handeling (R-039), voor deze ene aanvraag en
// tot het besluit is vastgesteld. Vanaf twaalf jaar kan het niet: de ouder zou het besluit in het portaal niet kunnen openen.
// Berichten van daarvoor komen niet alsnog in het portaal. Eerst de lock op de aanvraag, die het vaststellen ook neemt. Daarna die op de
// ouder en het kind: een blokkade die er kwam terwijl de bron nadacht, gaat voor wat de bron zei (V-J6).

const DOEL: Doel = 'jeugdhulp aanvragen';
const HANDELING = 'instemmen met het portaal';

export class JeugdInstemmen {
  constructor(
    private readonly toets: KinderenToetsen,
    private readonly transacties: Jeugdtransacties,
    private readonly nu: () => string,
  ) {}

  async stemIn(ouder: Inwoner, id: string): Promise<void> {
    eisOuder(ouder, DOEL);
    const { gemeente } = ouder;
    const tijdstip = this.nu();
    const toegang = await this.toets.voorAanvraag(ouder, id, tijdstip, 'instemmen');
    const regel = (handeling: string) =>
      auditregelVanOuder(ouder, toegang.persoon, {
        handeling,
        object: { objecttype: 'jeugdaanvraag', objectId: id },
        doel: DOEL,
        namens: toegang.jeugdige,
      });

    const weigering = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag): Promise<Error | undefined> => {
          const reden = await redenTegen();
          await opslag.schrijfAudit(regel(reden === undefined ? HANDELING : `${HANDELING} geweigerd`));
          return reden;

          async function redenTegen(): Promise<Error | undefined> {
            if (toegang.aanvraag === undefined) {
              await toegang.legVast(opslag);
              return new NietBeschikbaar();
            }
            const paar = { ouder: toegang.aanvraag.aanvrager, jeugdige: toegang.aanvraag.jeugdige };
            await opslag.vergrendelAanvraag(id);
            await opslag.vergrendelBlokkade(paar);
            const geblokkeerd = await opslag.isGeblokkeerd(paar.ouder, paar.jeugdige);
            await toegang.legVast(opslag, geblokkeerd ? 'niet bevoegd' : undefined);
            if (geblokkeerd) return new NietBeschikbaar();
            // Onder de lock opnieuw lezen: een ander venster kan net hebben ingestemd.
            const aanvraag = await opslag.aanvraag(id);
            if (aanvraag === undefined) return new NietBeschikbaar();
            if ((await opslag.intrekking(id)) !== undefined) return new JeugdstandPastNiet('ingetrokken');
            const einde = await opslag.einde(id);
            if (einde !== undefined) {
              return new JeugdstandPastNiet(einde.soort === 'gesloten' ? 'zaak gesloten' : 'doorgestuurd');
            }
            if (aanvraag.instemmingPortaalOp !== null) return new JeugdstandPastNiet('al ingestemd');
            if (await opslag.isVastgesteld(id)) return new JeugdstandPastNiet('al vastgesteld');
            await opslag.voegInstemmingToe({ aanvraag: id, ouder: aanvraag.aanvrager, tijdstip });
            return undefined;
          }
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(`${HANDELING} bezet`)),
    );
    if (weigering !== undefined) throw weigering;
  }
}
