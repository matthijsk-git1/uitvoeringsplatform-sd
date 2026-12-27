import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsVerzenddag } from '../../kalender/domain/verzenddag.js';
import { maakBekend } from '../domain/bekendmaking.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING, zetBetalingKlaar } from './bijstand-betalen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './bijstand-beoordelen.js';
import { type BesluitVoorDeConsulent, toonBesluit } from './bijstandsbesluit-voorbereiden.js';
import { BEOORDELEN, type EigenAanvraag, eigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { BESLUIT, EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import { toonVervolgbesluit, type VervolgbesluitVoorDeConsulent } from './vervolgbesluit-voorbereiden.js';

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

  /** Het eerste besluit, één keer; `dag` is de dag waarop de brief op de post ging. */
  legVerzendingVast(consulent: Inkomensmedewerker, id: string, dag: string): Promise<BesluitVoorDeConsulent> {
    return this.#verstuur(consulent, id, EERSTE_BESLUIT, dag, toonBesluit);
  }

  /** Een later besluit (R-070): `volgnummer` is het besluit dat de consulent op het scherm had. */
  legVervolgverzendingVast(
    consulent: Inkomensmedewerker,
    id: string,
    volgnummer: number,
    dag: string,
  ): Promise<VervolgbesluitVoorDeConsulent> {
    return this.#verstuur(consulent, id, volgnummer, dag, toonVervolgbesluit);
  }

  #verstuur<T>(
    consulent: Inkomensmedewerker,
    id: string,
    volgnummer: number,
    dag: string,
    toon: (opslag: Inkomenswerkopslag, gemeente: GemeenteId, aanvraag: EigenAanvraag, op: Kalenderdatum) => Promise<T>,
  ): Promise<T> {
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
        const { besluit, bekendmaking } = await opslag.besluitstukken(id, volgnummer);
        if (besluit === undefined) return { weigering: new InkomensstandPastNiet('nog niet vastgesteld') };
        if (bekendmaking !== undefined) return { weigering: new InkomensstandPastNiet('al bekendgemaakt') };
        const tijdstip = this.nu();
        const vandaag = dagInNederland(tijdstip);
        const toets = toetsVerzenddag(dag, { dagtekening: besluit.dagtekening, vandaag });
        if (!toets.geldig) return { weigering: new InkomensinvoerGeweigerd(toets.fout) };
        const vastgelegd = { aanvraag: id, volgnummer, actor: consulent.id, tijdstip };
        await opslag.voegBekendmakingToe({ ...vastgelegd, ...maakBekend('post', toets.dag) });
        await opslag.schrijfAudit(regel(VERZENDEN, `${id}/${volgnummer}`));
        const betaling = await zetBetalingKlaar(opslag, aanvraag, besluit, { ...vastgelegd, uuid: this.nieuwId() });
        if (betaling !== null) {
          await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'klaarzetten', betaling, BEOORDELEN, BETALING));
        }
        return { klaar: await toon(opslag, consulent.gemeente, aanvraag, vandaag) };
      },
    );
  }
}
