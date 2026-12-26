import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { toetsVerzenddag } from '../../kalender/domain/verzenddag.js';
import { maakBekend } from '../domain/bekendmaking.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING, zetBetalingKlaar } from './bijstand-betalen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { type BesluitVoorDeConsulent, toonBesluit } from './bijstandsbesluit-voorbereiden.js';
import { BEOORDELEN, eigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { BESLUIT, EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-068 Een besluit per post, voor de inwoner die niet instemde met berichten via het portaal (docs/context/inkomen/regels.md; B-007 art. 2:8). De
// consulent van de aanvraag drukt de vastgestelde brief af en legt vast op welke dag ze is verstuurd. Pas die dag maakt het besluit bekend (art. 3:41
// lid 1): dan begint de termijn voor bezwaar. Het systeem verstuurt zelf niets, en in de brief staat geen adres [P].

const VERZENDEN = 'verzending vastleggen';

export class BijstandsbesluitVersturen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurige UUID, voor het kenmerk van de betaling. */
    private readonly nieuwId: () => string,
  ) {}

  /** Eén keer; `dag` is de dag waarop de brief op de post ging. */
  legVerzendingVast(consulent: Inkomensmedewerker, id: string, dag: string): Promise<BesluitVoorDeConsulent> {
    const regel = (handeling: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, handeling, object, BEOORDELEN, BESLUIT);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      VERZENDEN,
      async (opslag) => {
        await opslag.vergrendelAanvraag(id);
        const aanvraag = await eigenAanvraag(opslag, consulent, id);
        return aanvraag === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: aanvraag };
      },
      async (opslag, aanvraag) => {
        const { besluit, bekendmaking } = await opslag.besluitstukken(id, EERSTE_BESLUIT);
        if (besluit === undefined) return { weigering: new InkomensstandPastNiet('nog niet vastgesteld') };
        if (bekendmaking !== undefined) return { weigering: new InkomensstandPastNiet('al bekendgemaakt') };
        const tijdstip = this.nu();
        const vandaag = dagInNederland(tijdstip);
        const toets = toetsVerzenddag(dag, { dagtekening: besluit.dagtekening, vandaag });
        if (!toets.geldig) return { weigering: new InkomensinvoerGeweigerd(toets.fout) };
        const vastgelegd = { aanvraag: id, volgnummer: EERSTE_BESLUIT, actor: consulent.id, tijdstip };
        await opslag.voegBekendmakingToe({ ...vastgelegd, ...maakBekend('post', toets.dag) });
        await opslag.schrijfAudit(regel(VERZENDEN, `${id}/${EERSTE_BESLUIT}`));
        const betaling = await zetBetalingKlaar(opslag, aanvraag, besluit, { ...vastgelegd, uuid: this.nieuwId() });
        if (betaling !== null) {
          await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'klaarzetten', betaling, BEOORDELEN, BETALING));
        }
        return { klaar: await toonBesluit(opslag, consulent.gemeente, aanvraag, vandaag) };
      },
    );
  }
}
