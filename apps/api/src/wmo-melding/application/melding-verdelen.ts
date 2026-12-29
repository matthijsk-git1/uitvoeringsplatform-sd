import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { kiesConsulent, type Verdeelbeslissing } from '../domain/verdelen.js';
import type { Verdeeltransacties } from './verdeelopslag.js';

// R-009 Verdelen (docs/context/wmo-melding/regels.md; ADR-0027). De systeemactor voert de
// verdeelregel van het team uit, zonder gebruikerstoken (besluiten-briefing-c.md punt 11). In één
// transactie, met een lock op het team: de toewijzing of geen, de geschiedenis met regel en versie,
// bij geen consulent een signaal voor de teamleiders, en één auditregel. Het signaal krijgt geen eigen
// auditregel; het hoort bij dezelfde handeling (punt 11).

/** De vaste systeemactor voor verdelen (ADR-0027). */
export const VERDEELACTOR = { id: 'verdelen', rollen: ['systeem'] } as const;

const DOEL: Doel = 'werk verdelen';

export type Verdeeld =
  | { readonly melding: string; readonly uitkomst: 'verdeeld'; readonly beslissing: Verdeelbeslissing }
  /** Het team heeft op deze dag geen verdeelregel (R-076): er gebeurt niets, ook geen auditregel (ADR-0027). */
  | { readonly melding: string; readonly uitkomst: 'geen verdeelregel' }
  /** Al toegewezen, bijvoorbeeld door een gelijktijdige verdeling: niets veranderd. */
  | { readonly melding: string; readonly uitkomst: 'al toegewezen' }
  /** De regel besloot al eerder dat er niemand is (geen tweede signaal, GC-041), of de melding is niet meer nieuw, zoals na intrekken. */
  | { readonly melding: string; readonly uitkomst: 'al verdeeld' };

export class MeldingOnbekend extends Error {
  constructor() {
    super('Melding niet gevonden');
    this.name = 'MeldingOnbekend';
  }
}

export class MeldingVerdelen {
  constructor(
    private readonly transacties: Verdeeltransacties,
    /** Het tijdstip van nu, ISO met tijdzone; de peildatum volgt eruit in Nederlandse tijd. */
    private readonly nu: () => string,
    /** De eis van R-005; alleen een test geeft een andere mee, om te zien dat hij bij het opstarten loopt. */
    eis: typeof eisDoel = eisDoel,
  ) {
    eis(VERDEELACTOR, DOEL);
  }

  async verdeel(gemeente: GemeenteId, id: string): Promise<Verdeeld> {
    const tijdstip = this.nu();
    const peildatum = meldingsdatumUit(tijdstip);

    return this.transacties.binnen(gemeente, async (opslag) => {
      const eerst = await opslag.haalMelding(id);
      if (eerst === undefined) throw new MeldingOnbekend();
      await opslag.vergrendelTeam(eerst.team);
      // Na de lock opnieuw lezen: een gelijktijdige verdeling kan hem net hebben toegewezen.
      const melding = (await opslag.haalMelding(id)) ?? eerst;
      if (melding.toegewezenAan !== null) return { melding: id, uitkomst: 'al toegewezen' };

      if (melding.status !== 'nieuw' || (await opslag.isVerdeeld(id))) return { melding: id, uitkomst: 'al verdeeld' };

      const regel = await opslag.verdeelregelVan(melding.team, peildatum);
      if (regel === undefined) return { melding: id, uitkomst: 'geen verdeelregel' };

      const consulenten = await opslag.consulentenIn(melding.team);
      const beslissing = kiesConsulent({
        peildatum,
        regel,
        wijkcode: melding.wijkcode,
        consulenten,
        afwezigheden: await opslag.afwezighedenVan(consulenten),
        nooitIngelogd: await opslag.nooitIngelogdVan(consulenten),
        meldingenInTeam: await opslag.andereMeldingenIn(melding.team, id),
        laatsteToewijzing: await opslag.laatsteToewijzingen(consulenten),
      });
      const { uitkomst } = beslissing;

      if (uitkomst.soort === 'consulent') await opslag.wijsToe(id, uitkomst.consulent);
      await opslag.voegToewijzingToe({
        melding: id,
        soort: 'verdeelregel',
        consulent: uitkomst.soort === 'consulent' ? uitkomst.consulent : null,
        geenConsulentReden: uitkomst.soort === 'consulent' ? null : uitkomst.reden,
        verdeelregel: beslissing.verdeelregel,
        tijdstip,
        actor: VERDEELACTOR.id,
      });
      if (uitkomst.soort === 'geen consulent') {
        await opslag.voegSignaalToe({ melding: id, team: melding.team, reden: uitkomst.reden, tijdstip });
      }
      await opslag.schrijfAudit({
        actor: VERDEELACTOR.id,
        actortype: 'systeem',
        handeling: uitkomst.soort === 'consulent' ? 'toewijzen' : 'toewijzen zonder consulent',
        objecttype: 'melding',
        objectId: id,
        doel: DOEL,
      });
      return { melding: id, uitkomst: 'verdeeld', beslissing };
    });
  }
}
