import type { Doel } from '../../autorisatie/domain/doel.js';
import { leidt } from '../../autorisatie/domain/teamrollen.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { opNaamDanId } from '../../volgorde.js';
import { soortOp, type Verdeelsoort } from '../../wmo-melding/domain/verdeelregel.js';
import { isVerouderd } from '../../wijk/domain/wijktabel.js';
import { geplandeWijkteams, laatsteWijknummer, teamOp, type Wijkteamrij } from '../../wmo-melding/domain/wijkteam.js';
import { type Beheerfout, LAATSTE_WIJZIGINGEN } from '../domain/beheer.js';
import { magWijkIntrekken, magWijkKoppelen, type Wijkstand, type Wijkwens } from '../domain/wijkteam-wijzigen.js';
import { auditregel, eisBeheerder, type Voorwerp, wijzigAlsBeheerder } from './beheerhandeling.js';
import type { Beheerder, Beheeropslag, Beheertransacties, Wijkrij, Wijkteamwijziging } from './poorten.js';

// R-082 De beheerder koppelt een wijk aan een team, met een ingangsdag (ADR-0027, aanvulling 2026-12-29). Alleen de rol `beheerder` met het doel
// `inrichting beheren`; zonder die rol 403 zonder auditregel. Een wijziging is een nieuwe rij: de trigger schrijft de geschiedenis en de auditregel, met de
// beheerder als actor. Alleen nieuwe meldingen gaan naar het andere team; wat er al ligt, blijft liggen.

const DOEL: Doel = 'inrichting beheren';

/** Een team bij zijn ID en naam. */
export interface Teamnaam {
  readonly id: string;
  readonly naam: string;
}

/** Een team waar een wijk bij kan horen, met hoe het vandaag verdeelt: zonder verdeelregel wijst de teamleider elke melding toe (R-009). */
export interface Kiesbaarteam extends Teamnaam {
  readonly verdeling: Verdeelsoort;
}

export interface Wijkkoppeling {
  readonly wijkcode: string;
  readonly naam: string;
  /** Staat niet meer in de laatst ingelezen tabel. Alleen te zien zolang er nog een team bij hoort of iets gepland staat. */
  readonly vervallen: boolean;
  /** Het team van vandaag; null als de wijk er geen heeft. */
  readonly team: Teamnaam | null;
  /** Wat er nog ingaat, de vroegste eerst. */
  readonly gepland: readonly { readonly ingangsdag: Kalenderdatum; readonly team: Teamnaam | null }[];
  /** Het nummer van de laatste vastlegging; een wijziging stuurt het mee, zodat niemand ongemerkt de keuze van een ander overschrijft. */
  readonly versie: number;
}

export interface Wijkoverzicht {
  /** De peildatum van de tabel met wijken en adressen (R-081); null als de leverancier haar nog niet inlas. */
  readonly peildatum: Kalenderdatum | null;
  /** De tabel is zo oud dat er een nieuwere is; nooit als er geen tabel is. */
  readonly verouderd: boolean;
  /** Het team dat een melding krijgt waarvan de wijk onbekend is of geen team heeft (R-023); null als de Wmo uit staat. */
  readonly zonderWijk: Teamnaam | null;
  readonly wijken: readonly Wijkkoppeling[];
  /** De teams waar een wijk bij kan horen: van de Wmo, met een teamleider. */
  readonly teams: readonly Kiesbaarteam[];
  /** De laatste eerst. */
  readonly wijzigingen: readonly Wijkteamwijziging[];
  /** Of er oudere wijzigingen zijn dan deze. */
  readonly meer: boolean;
}

/** Vaste velden van het antwoord (BE-I1): geen meldingen, aantallen of adressen. */
export const WIJKEN_VELDEN = {
  overzicht: ['peildatum', 'verouderd', 'zonderWijk', 'wijken', 'teams', 'wijzigingen', 'meer'],
  team: ['id', 'naam', 'verdeling'],
  wijk: ['wijkcode', 'naam', 'vervallen', 'team', 'gepland', 'versie'],
  wijziging: ['tijdstip', 'door', 'soort', 'wijkcode', 'team', 'ingangsdag'],
} as const satisfies {
  readonly overzicht: readonly (keyof Wijkoverzicht)[];
  readonly team: readonly (keyof Kiesbaarteam)[];
  readonly wijk: readonly (keyof Wijkkoppeling)[];
  readonly wijziging: readonly (keyof Wijkteamwijziging)[];
};

const voorwerp = (wijkcode: string): Voorwerp => ({ objecttype: 'wijkteam', objectId: wijkcode, doel: DOEL });

function koppelingUit(
  { code, naam, vervallen }: Wijkrij,
  rijen: readonly Wijkteamrij[],
  teams: ReadonlyMap<string, Teamnaam>,
  vandaag: Kalenderdatum,
): Wijkkoppeling {
  const metNaam = (id: string | null) => (id === null ? null : (teams.get(id) ?? { id, naam: id }));
  return {
    wijkcode: code,
    naam,
    vervallen,
    team: metNaam(teamOp(rijen, code, vandaag)),
    gepland: geplandeWijkteams(rijen, code, vandaag).map(({ geldtVan, team }) => ({
      ingangsdag: geldtVan,
      team: metNaam(team),
    })),
    versie: laatsteWijknummer(rijen, code),
  };
}

export class WijkenBeheren {
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Alle wijken op één scherm. De geschiedenis zegt wat een collega deed; daarom een eigen auditregel naast `raadplegen`. */
  async bekijken(beheerder: Beheerder): Promise<Wijkoverzicht> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const vandaag = this.vandaag();
      const rijen = await opslag.wijkteams();
      const teams = (await opslag.teams()).filter((t) => t.domein === 'wmo').map(({ id, naam }) => ({ id, naam }));
      const opId = new Map(teams.map((t) => [t.id, t]));
      const geleid = new Set((await opslag.leden([...opId.keys()])).filter((l) => leidt(l.rol)).map((l) => l.team));
      const ontvangend = await opslag.ontvangendTeam('wmo');
      const wijzigingen = await opslag.wijkteamwijzigingen(LAATSTE_WIJZIGINGEN + 1);
      const { peildatum, wijken } = await opslag.wijken();
      const kiesbaar: Kiesbaarteam[] = [];
      for (const team of teams.filter((t) => geleid.has(t.id)))
        kiesbaar.push({ ...team, verdeling: soortOp(await opslag.verdeelregelversies(team.id), vandaag) });
      const alle = voorwerp(beheerder.gemeente);
      await opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', alle));
      await opslag.schrijfAudit(auditregel(beheerder, 'geschiedenis raadplegen', alle));
      return {
        peildatum,
        verouderd: peildatum !== null && isVerouderd(peildatum, vandaag),
        zonderWijk: ontvangend === null ? null : (opId.get(ontvangend) ?? null),
        wijken: wijken
          .map((w) => koppelingUit(w, rijen, opId, vandaag))
          .filter((w) => !w.vervallen || w.team !== null || w.gepland.length > 0)
          .sort((a, b) => opNaamDanId({ id: a.wijkcode, naam: a.naam }, { id: b.wijkcode, naam: b.naam })),
        teams: kiesbaar.sort(opNaamDanId),
        wijzigingen: wijzigingen.slice(0, LAATSTE_WIJZIGINGEN),
        meer: wijzigingen.length > LAATSTE_WIJZIGINGEN,
      };
    });
  }

  /** `versie` is de laatste die de beheerder op het scherm zag. Een team dat er niet is of van een ander domein is: 404. */
  koppel(
    beheerder: Beheerder,
    wijkcode: string,
    { versie, team, ingangsdag }: Wijkwens & { readonly versie: number },
  ): Promise<Wijkkoppeling> {
    return this.schrijf(beheerder, 'wijk aan team koppelen', wijkcode, async (opslag, stand, vandaag) => {
      if (team !== null && (await opslag.team(team))?.domein !== 'wmo') return 'niet gevonden';
      const geleid = team !== null && (await opslag.leden([team])).some((l) => leidt(l.rol));
      const fout = magWijkKoppelen(stand, versie, { team, ingangsdag }, vandaag, geleid);
      if (fout === null) await opslag.voegWijkteamToe({ wijkcode, team, geldtVan: ingangsdag, ingetrokken: false });
      return fout;
    });
  }

  /** Haalt weg wat er op deze dag zou ingaan; wat daarvoor gold, blijft gelden. */
  trekIn(
    beheerder: Beheerder,
    wijkcode: string,
    { ingangsdag, versie }: { readonly ingangsdag: Kalenderdatum; readonly versie: number },
  ): Promise<Wijkkoppeling> {
    return this.schrijf(beheerder, 'geplande wijkkoppeling intrekken', wijkcode, async (opslag, stand, vandaag) => {
      const fout = magWijkIntrekken(stand, versie, ingangsdag, vandaag);
      if (fout === null)
        await opslag.voegWijkteamToe({ wijkcode, team: null, geldtVan: ingangsdag, ingetrokken: true });
      return fout;
    });
  }

  private vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  /** Eerst de lock op deze wijk, dan lezen en toetsen (LES-0015). Een wijk die nooit in de tabel stond: 404. */
  private schrijf(
    beheerder: Beheerder,
    handeling: string,
    wijkcode: string,
    werk: (
      opslag: Beheeropslag,
      stand: Wijkstand,
      vandaag: Kalenderdatum,
    ) => Promise<Beheerfout | 'niet gevonden' | null>,
  ): Promise<Wijkkoppeling> {
    return wijzigAlsBeheerder(this.transacties, beheerder, handeling, voorwerp(wijkcode), async (opslag) => {
      await opslag.vergrendelWijk(wijkcode);
      const wijk = (await opslag.wijken()).wijken.find((w) => w.code === wijkcode);
      if (wijk === undefined) return { weigering: 'niet gevonden' };
      const vandaag = this.vandaag();
      const stand = { wijkcode, vervallen: wijk.vervallen, rijen: await opslag.wijkteams() };
      const fout = await werk(opslag, stand, vandaag);
      if (fout !== null) return { weigering: fout };
      const teams = new Map((await opslag.teams()).map(({ id, naam }) => [id, { id, naam }]));
      return { klaar: koppelingUit(wijk, await opslag.wijkteams(), teams, vandaag) };
    });
  }
}
