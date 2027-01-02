import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type AndereOuderUitkomst, toetsAndereOuder } from '../domain/andere-ouder.js';
import { type Blokkadereden, toetsBlokkade } from '../domain/blokkade.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanAanvraagVanOuder } from './eigen-aanvraag.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-039 en R-040 Wat de jeugdconsulent over het gezag vastlegt (docs/context/jeugd/regels.md; ADR-0043): de uitkomst over de
// andere ouder, en een blokkade voor de aanvrager. Alles is toevoegen; de laatste rij telt. De ouder krijgt van geen van beide
// iets te zien (JG-I3).

export class GezagBehandelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Mag ook als de bron nu één ouder met gezag noemt: dat kan tot het vaststellen veranderen (R-040). */
  legAndereOuderVast(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly uitkomst: string; readonly dag: string; readonly manier: string },
  ): Promise<{ readonly id: string; readonly uitkomst: AndereOuderUitkomst }> {
    const tijdstip = this.nu();
    return werkAanAanvraagVanOuder(
      this.transacties,
      consulent,
      id,
      'andere ouder vastleggen',
      async (opslag, aanvraag) => {
        const vandaag = kalenderdatum(dagInNederland(tijdstip));
        const toets = toetsAndereOuder(invoer, aanvraag.datumVanOntvangst, vandaag);
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        const nummer = (await opslag.uitkomstenAndereOuder(id)).length + 1;
        await opslag.voegUitkomstAndereOuderToe({
          aanvraag: id,
          nummer,
          ...toets.uitkomst,
          actor: consulent.id,
          tijdstip,
        });
        return { klaar: { id, uitkomst: toets.uitkomst.uitkomst } };
      },
    );
  }

  /** De aanvrager mag vanaf het volgende verzoek niets meer voor dit kind, wat de bron ook zegt (V-J6). */
  blokkeer(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly reden: string },
  ): Promise<{ readonly id: string; readonly geblokkeerd: true }> {
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, 'blokkeren', async (opslag, aanvraag) => {
      const toets = toetsBlokkade(invoer.reden);
      if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      if ((await this.#wissel(opslag, consulent, aanvraag, toets.reden)) === 'al zo') {
        return { weigering: new JeugdstandPastNiet('al geblokkeerd') };
      }
      return { klaar: { id, geblokkeerd: true } };
    });
  }

  /** Daarna beslist de bron weer. */
  hefBlokkadeOp(consulent: Jeugdmedewerker, id: string): Promise<{ readonly id: string; readonly geblokkeerd: false }> {
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, 'blokkade opheffen', async (opslag, aanvraag) =>
      (await this.#wissel(opslag, consulent, aanvraag, null)) === 'al zo'
        ? { weigering: new JeugdstandPastNiet('geen blokkade') }
        : { klaar: { id, geblokkeerd: false } },
    );
  }

  /** Een nieuwe rij, tenzij het al zo is. Een ouder kan twee aanvragen hebben: daarom ook een lock op het paar. */
  async #wissel(
    opslag: Parameters<Parameters<Jeugdwerktransacties['binnen']>[1]>[0],
    consulent: Jeugdmedewerker,
    aanvraag: { readonly id: string; readonly aanvrager: string; readonly jeugdige: string },
    /** Null heft op. */
    reden: Blokkadereden | null,
  ): Promise<'gewisseld' | 'al zo'> {
    const wie = { ouder: aanvraag.aanvrager, jeugdige: aanvraag.jeugdige };
    await opslag.vergrendelBlokkade(wie);
    const laatste = await opslag.laatsteBlokkade(wie);
    if ((laatste?.blokkade ?? null) === null ? reden === null : reden !== null) return 'al zo';
    await opslag.voegBlokkadeToe({
      ...wie,
      nummer: (laatste?.nummer ?? 0) + 1,
      reden,
      aanvraag: aanvraag.id,
      actor: consulent.id,
      tijdstip: this.nu(),
    });
    return 'gewisseld';
  }
}
