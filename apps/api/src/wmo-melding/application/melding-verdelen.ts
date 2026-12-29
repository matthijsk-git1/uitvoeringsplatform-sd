import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { type Gevonden, zoekadres } from '../../wijk/domain/wijk.js';
import { kiesConsulent, type Verdeelbeslissing } from '../domain/verdelen.js';
import type { Verdeelopslag, Verdeeltransacties } from './verdeelopslag.js';

// R-009 Verdelen (docs/context/wmo-melding/regels.md; ADR-0027). De systeemactor voert de
// verdeelregel van het team uit, zonder gebruikerstoken (besluiten-briefing-c.md punt 11). In één
// transactie, met een lock op het team: de toewijzing of geen, de geschiedenis met regel en versie,
// bij geen consulent een signaal voor de teamleiders, en één auditregel. Het signaal krijgt geen eigen
// auditregel; het hoort bij dezelfde handeling (punt 11). Daarvoor kiest ze één keer het team: dat van de wijk waar de cliënt woont (R-081 en R-082).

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

const regelOver = (melding: string, handeling: string): AuditRegel => ({
  actor: VERDEELACTOR.id,
  actortype: 'systeem',
  handeling,
  objecttype: 'melding',
  objectId: melding,
  doel: DOEL,
});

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

  /**
   * Twee transacties na elkaar: eerst het team, dan de consulent in dat team. Elk houdt één team vast (ADR-0033). Mislukt de tweede, dan ligt de melding al
   * bij het goede team en verdeelt de volgende ronde haar daar.
   */
  async verdeel(gemeente: GemeenteId, id: string): Promise<Verdeeld> {
    const tijdstip = this.nu();
    const peildatum = meldingsdatumUit(tijdstip);
    await this.transacties.binnen(gemeente, (opslag) => this.#kiesTeam(opslag, id, peildatum));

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

  /**
   * De wijk bij het adres van de cliënt (R-081), één keer per melding, en het team dat bij die wijk hoort (R-082). Heeft de wijk geen team, of is ze niet
   * bekend, dan blijft de melding bij het team waar ze binnenkwam. Een melding die al een consulent heeft of al is verdeeld, blijft waar ze is.
   */
  async #kiesTeam(opslag: Verdeelopslag, id: string, peildatum: Kalenderdatum): Promise<void> {
    const eerst = await opslag.haalMelding(id);
    if (eerst === undefined) throw new MeldingOnbekend();
    if (eerst.wijkBepaald) return;
    await opslag.vergrendelTeam(eerst.team);
    const melding = (await opslag.haalMelding(id)) ?? eerst;
    if (melding.wijkBepaald || melding.toegewezenAan !== null || melding.status !== 'nieuw') return;
    if (await opslag.isVerdeeld(id)) return;

    const wijk = await this.#zoekWijk(opslag, id);
    const keuze = wijk.wijkcode === null ? undefined : await opslag.wijkteamOp(wijk.wijkcode, peildatum);
    // Een team zonder teamleider krijgt niets: dan ziet niemand de melding.
    const team = keuze && (await opslag.wmoTeam(keuze.team));
    const telt = team?.heeftTeamleider === true ? keuze : undefined;
    await opslag.legWijkVast(id, wijk, telt?.id ?? null);
    if (telt === undefined || telt.team === melding.team) return;
    if (!(await opslag.naarTeam(id, { team: melding.team, consulent: null }, telt.team)))
      throw new Error('De melding veranderde tijdens het kiezen van het team');
    await opslag.schrijfAudit(regelOver(id, 'team van de wijk'));
  }

  /**
   * Het adres staat al bij de persoon: er gaat geen vraag naar de BRP of naar buiten. Het gebruik ervan geeft een auditregel, ook als er geen wijk bij hoort.
   * Zonder tabel leest niemand het adres, dus dan ook geen regel.
   */
  async #zoekWijk(opslag: Verdeelopslag, melding: string): Promise<Gevonden> {
    if (!(await opslag.heeftWijktabel())) return { wijkcode: null, uitkomst: 'geen wijktabel' };
    const adres = zoekadres(await opslag.adresVanCliënt(melding));
    await opslag.schrijfAudit(regelOver(melding, 'wijk opzoeken'));
    return adres === undefined ? { wijkcode: null, uitkomst: 'geen adres' } : opslag.wijkBij(adres);
  }
}
