import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { Ondertekening, Ondertekeningsrij } from '../../ondertekening/domain/ondertekening.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { hoogsteVersie, type Regelversie } from '../../wmo-melding/domain/verdeelregel.js';
import type { Controlerij } from '../../controle/domain/controle.js';
import type { Signaalgrensrij, Termijn } from '../../signaalgrens/domain/signaalgrens.js';
import type { AangebodenBesluiten } from '../domain/controle-wijzigen.js';
import type { LopendeZaken } from '../domain/signaalgrens-wijzigen.js';
import type { Bezetting, Onverdeeld } from '../domain/verdeelregel-wijzigen.js';
import { type Onderwerp, onderwerpVan, type UitkomstVoorstel, type Voorstel } from '../domain/voorstel.js';
import { beleidsrijen } from '../../inkomen/domain/beleid.js';
import type { Parameterrij } from '../../inkomen/domain/parameters.js';
import type { AangebodenAantal, Aanbodstand } from '../domain/aanbod-wijzigen.js';
import type {
  Aanbodwijzigingsrij,
  Beheeropslag,
  Beheertransacties,
  Inrichtingsrijen,
  MedewerkerRij,
  Teamwijziging,
  TeamRij,
  Beleidswijziging,
  Voorstelrij,
  Wijkrij,
} from './poorten.js';
import type { Weekteller } from '../../gebruik/domain/maandoverzicht.js';
import type { Wijkteamrij } from '../../wmo-melding/domain/wijkteam.js';

/** De inrichting, waar een test iets in kan zetten. */
type Inrichtingstand = {
  -readonly [K in keyof Inrichtingsrijen]: Inrichtingsrijen[K] extends readonly (infer T)[] ? T[] : Inrichtingsrijen[K];
};

export const legeInrichting = (): Inrichtingstand => ({
  instelling: null,
  voorzieningen: [],
  producten: [],
  aanbieders: [],
  bewaartermijnen: [],
  parameters: [],
  verdeelregels: [],
  signaalgrenzen: [],
  wijzigingen: [],
});

/** Een wijziging van het aanbod waar nog niets in staat. */
export const LEGE_WIJZIGING: Aanbodwijzigingsrij = {
  tijdstip: null,
  door: null,
  soort: 'beginstand',
  onderdeel: 'product',
  voorziening: null,
  aanbieder: null,
  naam: null,
  naamOud: null,
  agbCode: null,
  categorie: null,
  code: null,
  ingangsdag: null,
  laatsteDag: null,
  laatsteDagOud: null,
};

/** De stand van één gemeente in het geheugen. Synthetisch. */
export interface Stand {
  teams: Omit<TeamRij, 'ontvangtNieuweZaken'>[];
  /** Het ontvangende team per domein; null als het domein uit staat (AUD-017). */
  ontvangend: Record<Domein, string | null>;
  leden: { team: string; medewerker: string; rol: RolInTeam }[];
  medewerkers: Pick<MedewerkerRij, 'id' | 'naam'>[];
  /** Per ID de naam uit de inlog van wie beheert of goedkeurt (migratie 0127). */
  beheerdernamen: Record<string, string>;
  /** De ID's van wie ooit inlogde (AUD-018). */
  ingelogd: string[];
  /** Per `team|medewerker` het aantal meldingen dat niet is afgerond. */
  open: Record<string, number>;
  /** Wat de trigger van migratie 0026 en 0065 over een team vastlegt, de oudste eerst; een medewerker alleen met het ID. */
  geschiedenis: Vastgelegd[];
  /** Wat er per domein over de ondertekening is vastgelegd (R-074); zonder actor stond het er al. */
  ondertekeningen: (Ondertekeningsrij & { domein: Domein; actor?: string; tijdstip?: Date })[];
  /** De aangeboden besluiten die op een antwoord wachten, per domein en ondertekening. */
  aangeboden: (Ondertekening & { domein: Domein; aantal: number })[];
  /** Wat er per team over de verdeelregel is vastgelegd (R-076); zonder actor stond het er al. */
  verdeelregels: (Regelversie & { team: string; actor?: string; tijdstip?: Date })[];
  /** Per team en dag (`team|dag`) de bezetting; zonder rij doet er niemand mee. */
  bezetting: Record<string, Bezetting>;
  /** Per team wat er nu zonder consulent ligt. */
  onverdeeld: Record<string, Onverdeeld>;
  /** Wat er over de signaalgrenzen is vastgelegd (R-077), en van hoeveel zaken een termijn loopt. */
  signaalgrenzen: (Signaalgrensrij & { actor: string | null; tijdstip: Date })[];
  lopend: Partial<Record<Termijn, LopendeZaken[]>>;
  /** De tabel van het CBS (R-081), en wat er over het team van een wijk is vastgelegd (R-082). */
  wijktabel: { peildatum: Kalenderdatum | null; wijken: Wijkrij[] };
  wijkteams: (Wijkteamrij & { actor: string | null; tijdstip: Date })[];
  /** Wat er over de controles is vastgelegd (R-078); zonder actor stond het er al. En hoeveel aangeboden besluiten er wachten. */
  controles: (Controlerij & { actor?: string; tijdstip?: Date; voorstel?: number })[];
  /** De voorstellen (R-079), het oudste eerst. */
  voorstellen: Bewaardvoorstel[];
  aangebodenPerToets: AangebodenBesluiten[];
  /** De bedragen en percentages van Inkomen (R-080), en wat er over het beleid is vastgelegd, de oudste eerst. */
  parameters: Parameterrij[];
  beleidswijzigingen: Beleidswijziging[];
  /** Het aanbod (R-075), en wat de triggers erover vastleggen, de oudste eerst. */
  aanbod: { -readonly [K in keyof Aanbodstand]: Aanbodstand[K] };
  aanbodgeschiedenis: Aanbodwijzigingsrij[];
  aangebodenProducten: AangebodenAantal[];
  /** Of de gemeente telt welke schermen gebruikt worden, en de tellers (R-087). */
  gebruik: { tellen: boolean; tellers: Weekteller[] };
  /** Hoe de gemeente is ingericht (AUD-014). */
  inrichting: Inrichtingstand;
}

interface Bewaardvoorstel {
  voorstel: Voorstel;
  tijdstip: Date;
  afgehandeld: { door: string; tijdstip: Date; reden: string | null } | null;
}

interface Vastgelegd {
  team: string;
  tijdstip: Date;
  soort: Teamwijziging['soort'];
  actor: string;
  naam?: string;
  naamOud?: string;
  medewerker?: string;
  rol?: RolInTeam;
}

export const legeStand = (): Stand => ({
  teams: [],
  ontvangend: { wmo: 'standaard', jeugd: null, inkomen: null },
  leden: [],
  medewerkers: [],
  beheerdernamen: {},
  ingelogd: [],
  open: {},
  geschiedenis: [],
  ondertekeningen: [],
  aangeboden: [],
  verdeelregels: [],
  bezetting: {},
  onverdeeld: {},
  signaalgrenzen: [],
  lopend: {},
  wijktabel: { peildatum: null, wijken: [] },
  wijkteams: [],
  gebruik: { tellen: false, tellers: [] },
  controles: [],
  voorstellen: [],
  aangebodenPerToets: [],
  parameters: [],
  beleidswijzigingen: [],
  aanbod: { aanbieders: [], voorzieningen: [], producten: [], jeugd: false },
  aanbodgeschiedenis: [],
  aangebodenProducten: [],
  inrichting: legeInrichting(),
});

/**
 * Beheertransacties in het geheugen, per gemeente. Een transactie werkt op een kopie en schrijft die pas terug als het
 * werk slaagt, zoals een echte transactie. Schrijven zonder lock op het team of de medewerker gooit een fout (zoals de
 * geheugenopslag van verdelen, LES-0015). `bezet` laat elke lock `MeldingBezet` geven.
 */
export class GeheugenBeheeropslag implements Beheertransacties {
  readonly standen = new Map<GemeenteId, Stand>();
  readonly audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  readonly actoren: string[] = [];
  bezet = false;
  /** De klok van de geschiedenis. */
  nu = () => new Date('2026-11-16T09:00:00Z');

  stand(gemeente: GemeenteId): Stand {
    let s = this.standen.get(gemeente);
    if (s === undefined) {
      s = legeStand();
      this.standen.set(gemeente, s);
    }
    return s;
  }

  async binnen<T>(gemeente: GemeenteId, actor: string, werk: (opslag: Beheeropslag) => Promise<T>): Promise<T> {
    this.actoren.push(actor);
    const s: Stand = structuredClone(this.stand(gemeente));
    const audit: AuditRegel[] = [];
    const sloten = new Set<string>();
    const eis = (slot: string) => {
      if (!sloten.has(slot)) throw new Error(`schrijven zonder lock op ${slot}`);
    };
    const vergrendel = async (slot: string) => {
      if (this.bezet) throw new MeldingBezet();
      sloten.add(slot);
    };
    const metInlog = (m: Pick<MedewerkerRij, 'id' | 'naam'>): MedewerkerRij => ({
      ...m,
      ingelogd: s.ingelogd.includes(m.id),
    });
    const alsRij = (t: Omit<TeamRij, 'ontvangtNieuweZaken'>): TeamRij => ({
      ...t,
      ontvangtNieuweZaken: s.ontvangend[t.domein] === t.id,
    });
    const legVast = (team: string, soort: Vastgelegd['soort'], rest: Partial<Vastgelegd> = {}) =>
      void s.geschiedenis.push({ team, soort, tijdstip: this.nu(), actor, ...rest });
    const medewerkernaam = (id: string) => s.medewerkers.find((m) => m.id === id)?.naam ?? null;
    /** Wie een wijziging deed: de naam uit de inlog gaat voor, zoals in `naam-bij-wijziging.ts`. */
    const wie = (id: string) => ({ id, naam: s.beheerdernamen[id] ?? medewerkernaam(id) });
    const tekenOp = (domein: Domein, rij: Omit<Ondertekeningsrij, 'volgnummer'>) => {
      eis(`ondertekening:${domein}`);
      const volgnummer = s.ondertekeningen.length + 1;
      s.ondertekeningen.push({ ...rij, domein, volgnummer, actor, tijdstip: this.nu() });
    };
    const eisOnderwerp = (onderwerp: Onderwerp) => eis(onderwerp === 'beleid' ? onderwerp : `controle:${onderwerp}`);
    const alsVoorstel = ({ tijdstip, afgehandeld, voorstel }: Bewaardvoorstel): Voorstelrij => ({
      voorstel,
      tijdstip,
      door: wie(voorstel.door),
      afgehandeld: afgehandeld && { ...afgehandeld, door: wie(afgehandeld.door) },
    });
    /** Zoals de database (migratie 0123): één keer, en nooit door wie het voorstel deed. */
    const handelAf = (nummer: number, uitkomst: UitkomstVoorstel, reden: string | null) => {
      const van = s.voorstellen.find((v) => v.voorstel.nummer === nummer);
      if (van === undefined || van.voorstel.afhandeling !== null)
        throw new Error(`voorstel ${nummer} is niet af te handelen`);
      eisOnderwerp(onderwerpVan(van.voorstel));
      if (uitkomst !== 'ingetrokken' && van.voorstel.door === actor)
        throw new Error('wie een voorstel doet, beoordeelt het niet');
      s.voorstellen = s.voorstellen.map((v) =>
        v === van
          ? {
              ...v,
              voorstel: { ...v.voorstel, afhandeling: uitkomst },
              afgehandeld: { door: actor, tijdstip: this.nu(), reden },
            }
          : v,
      );
    };
    const zetControle = (rij: Omit<Controlerij, 'volgnummer'> & { voorstel?: number }) => {
      eis(`controle:${rij.controle}`);
      s.controles.push({ ...rij, volgnummer: s.controles.length + 1, actor, tijdstip: this.nu() });
    };
    const opslag: Beheeropslag = {
      vergrendelTeam: (team) => vergrendel(`team:${team}`),
      vergrendelMedewerker: (m) => vergrendel(`medewerker:${m}`),
      teams: async () => s.teams.map(alsRij),
      team: async (id) => s.teams.filter((t) => t.id === id).map(alsRij)[0],
      ontvangendTeam: async (domein) => s.ontvangend[domein],
      kiesOntvangendTeam: async (domein, team) => {
        eis(`team:${team}`);
        const vorige = s.ontvangend[domein];
        if (vorige === team) return;
        if (vorige !== null) legVast(vorige, 'nieuwe zaken elders');
        legVast(team, 'nieuwe zaken hier');
        s.ontvangend[domein] = team;
      },
      leden: async (teams) =>
        s.leden
          .filter((l) => teams.includes(l.team))
          .map((l) => ({
            ...l,
            naam: medewerkernaam(l.medewerker),
            ingelogd: s.ingelogd.includes(l.medewerker),
          })),
      wijzigingen: async (team, hoogstens) =>
        s.geschiedenis
          .filter((g) => g.team === team)
          .reverse()
          .slice(0, hoogstens)
          .map((g) => ({
            tijdstip: g.tijdstip,
            soort: g.soort,
            door: wie(g.actor),
            naam: g.naam ?? null,
            naamOud: g.naamOud ?? null,
            lid: g.medewerker === undefined ? null : { id: g.medewerker, naam: medewerkernaam(g.medewerker) },
            rol: g.rol ?? null,
          })),
      medewerkers: async () => s.medewerkers.map(metInlog),
      medewerker: async (id) => s.medewerkers.filter((m) => m.id === id).map(metInlog)[0],
      openWerk: async (team, medewerker) => s.open[`${team}|${medewerker}`] ?? 0,
      maakTeam: async (team) => {
        eis(`team:${team.id}`);
        s.teams.push({ ...team });
        legVast(team.id, 'team aangemaakt', { naam: team.naam });
      },
      hernoemTeam: async (team) => {
        eis(`team:${team.id}`);
        const naamOud = s.teams.find((t) => t.id === team.id)?.naam;
        if (naamOud !== undefined && naamOud !== team.naam) {
          legVast(team.id, 'naam gewijzigd', { naam: team.naam, naamOud });
        }
        s.teams = s.teams.map((t) => (t.id === team.id ? { ...t, naam: team.naam } : t));
      },
      voegLidToe: async (team, medewerker, rol) => {
        eis(`team:${team}`);
        s.leden.push({ team, medewerker, rol });
        legVast(team, 'lid toegevoegd', { medewerker, rol });
      },
      beeindigLid: async (team, medewerker, rol) => {
        eis(`team:${team}`);
        s.leden = s.leden.filter((l) => !(l.team === team && l.medewerker === medewerker && l.rol === rol));
        legVast(team, 'lidmaatschap beeindigd', { medewerker, rol });
      },
      voegMedewerkerToe: async (m) => {
        eis(`medewerker:${m.id}`);
        s.medewerkers.push({ ...m });
      },
      wijzigNaam: async (m) => {
        eis(`medewerker:${m.id}`);
        s.medewerkers = s.medewerkers.map((x) => (x.id === m.id ? { ...m } : x));
      },
      beheerdernaam: async (id) => s.beheerdernamen[id] ?? null,
      bewaarBeheerdernaam: async (id, naam) => void (s.beheerdernamen[id] = naam),
      vergrendelOndertekening: (domein) => vergrendel(`ondertekening:${domein}`),
      ondertekeningen: async (domein) => s.ondertekeningen.filter((o) => o.domein === domein),
      ondertekeningswijzigingen: async (domein, hoogstens) =>
        s.ondertekeningen
          .filter((o) => o.domein === domein)
          .reverse()
          .slice(0, hoogstens)
          .map(({ actor, tijdstip, geldtVan, functie, mandaatbesluit, ingetrokken }) => ({
            tijdstip: tijdstip ?? null,
            door: actor === undefined ? null : wie(actor),
            soort: tijdstip === undefined ? 'beginstand' : ingetrokken ? 'ingetrokken' : 'vastgelegd',
            ingangsdag: geldtVan,
            functie,
            mandaatbesluit,
          })),
      aangebodenOndertekeningen: async (domein) => s.aangeboden.filter((a) => a.domein === domein),
      voegOndertekeningToe: async (domein, rij) => tekenOp(domein, { ...rij, ingetrokken: false }),
      trekOndertekeningIn: async (domein, geldtVan) =>
        tekenOp(domein, { geldtVan, functie: null, mandaatbesluit: null, ingetrokken: true }),
      verdeelregelversies: async (team) => s.verdeelregels.filter((v) => v.team === team),
      verdeelregelwijzigingen: async (team, hoogstens) =>
        s.verdeelregels
          .filter((v) => v.team === team)
          .reverse()
          .slice(0, hoogstens)
          .map(({ actor, tijdstip, geldtVan, soort, ingetrokken }) => ({
            tijdstip: tijdstip ?? null,
            door: actor === undefined ? null : wie(actor),
            soort: tijdstip === undefined ? 'beginstand' : ingetrokken ? 'ingetrokken' : 'vastgelegd',
            verdeling: soort,
            ingangsdag: geldtVan,
          })),
      verdeelbezetting: async (team, dag) =>
        s.bezetting[`${team}|${dag}`] ?? { doenMee: 0, afwezig: 0, nooitIngelogd: 0 },
      onverdeeld: async (team) => s.onverdeeld[team] ?? { teVerdelen: 0, voorTeamleider: 0 },
      voegVerdeelregelToe: async (team, versie) => {
        eis(`team:${team}`);
        const nummer = hoogsteVersie(s.verdeelregels.filter((v) => v.team === team)) + 1;
        s.verdeelregels.push({
          id: `verdeelregel-${team}`,
          team,
          versie: nummer,
          ...versie,
          actor,
          tijdstip: this.nu(),
        });
      },
      vergrendelSignaalgrens: (termijn) => vergrendel(`signaalgrens:${termijn}`),
      signaalgrenzen: async () => s.signaalgrenzen,
      signaalgrenswijzigingen: async (termijn, hoogstens) =>
        s.signaalgrenzen
          .filter((g) => g.termijn === termijn)
          .reverse()
          .slice(0, hoogstens)
          .map(({ actor, tijdstip, geldtVan, dagen }) => ({
            tijdstip,
            door: actor === null ? null : wie(actor),
            soort: dagen === null ? 'ingetrokken' : 'vastgelegd',
            dagen,
            ingangsdag: geldtVan,
          })),
      lopendeZaken: async (termijn) => s.lopend[termijn] ?? [],
      voegSignaalgrensToe: async (rij) => {
        eis(`signaalgrens:${rij.termijn}`);
        s.signaalgrenzen.push({ ...rij, volgnummer: s.signaalgrenzen.length + 1, actor, tijdstip: this.nu() });
      },
      vergrendelWijk: (wijkcode) => vergrendel(`wijkteam:${wijkcode}`),
      wijken: async () => s.wijktabel,
      wijkteams: async () => s.wijkteams,
      wijkteamwijzigingen: async (hoogstens) =>
        [...s.wijkteams]
          .reverse()
          .slice(0, hoogstens)
          .map(({ actor, tijdstip, wijkcode, geldtVan, team, ingetrokken }) => ({
            tijdstip,
            door: actor === null ? null : wie(actor),
            soort: ingetrokken ? 'ingetrokken' : 'vastgelegd',
            wijkcode,
            team: team === null ? null : { id: team, naam: s.teams.find((t) => t.id === team)?.naam ?? team },
            ingangsdag: geldtVan,
          })),
      voegWijkteamToe: async (rij) => {
        eis(`wijkteam:${rij.wijkcode}`);
        s.wijkteams.push({ ...rij, id: s.wijkteams.length + 1, actor, tijdstip: this.nu() });
      },
      teltGebruik: async () => s.gebruik.tellen,
      zetGebruikTellen: async (tellen) => {
        const anders = s.gebruik.tellen !== tellen;
        s.gebruik.tellen = tellen;
        return anders;
      },
      gebruikstellers: async () => s.gebruik.tellers,
      wisGebruikstellers: async () => {
        s.gebruik.tellers = [];
      },
      vergrendelControle: (controle) => vergrendel(`controle:${controle}`),
      controles: async () => s.controles,
      controlewijzigingen: async (controle, hoogstens) =>
        s.controles
          .filter((c) => c.controle === controle)
          .reverse()
          .slice(0, hoogstens)
          .map(({ actor, tijdstip, geldtVan, aan, voorstel }) => ({
            tijdstip: tijdstip ?? null,
            door: actor === undefined ? null : wie(actor),
            soort: tijdstip === undefined ? 'beginstand' : aan === null ? 'ingetrokken' : 'vastgelegd',
            aan,
            ingangsdag: geldtVan,
            voorstel:
              s.voorstellen
                .filter((v) => v.voorstel.nummer === voorstel)
                .map((v) => ({ door: wie(v.voorstel.door), waarom: v.voorstel.waarom }))[0] ?? null,
          })),
      aangebodenPerToets: async () => s.aangebodenPerToets,
      zetControleAan: async (controle, geldtVan) => zetControle({ controle, geldtVan, aan: true }),
      trekControleIn: async (controle, geldtVan) => zetControle({ controle, geldtVan, aan: null }),
      voorstellen: async (hoogstens) => s.voorstellen.map(alsVoorstel).reverse().slice(0, hoogstens),
      laatsteVoorstel: async (onderwerp) =>
        s.voorstellen
          .filter((v) => onderwerpVan(v.voorstel) === onderwerp)
          .map(alsVoorstel)
          .at(-1) ?? null,
      voorstel: async (nummer) => s.voorstellen.filter((v) => v.voorstel.nummer === nummer).map(alsVoorstel)[0] ?? null,
      doeVoorstel: async (nieuw) => {
        const rest = { nummer: s.voorstellen.length + 1, door: actor, afhandeling: null };
        const voorstel =
          nieuw.soort === 'beleid' ? { ...nieuw, ...rest, ingangsdag: nieuw.beleid.ingangsdag } : { ...nieuw, ...rest };
        eisOnderwerp(onderwerpVan(voorstel));
        s.voorstellen.push({ voorstel, tijdstip: this.nu(), afgehandeld: null });
      },
      trekVoorstelIn: async (nummer) => handelAf(nummer, 'ingetrokken', null),
      wijsVoorstelAf: async (nummer, reden) => handelAf(nummer, 'afgewezen', reden),
      keurVoorstelGoed: async (v) => {
        handelAf(v.nummer, 'goedgekeurd', null);
        if (v.soort !== 'beleid') {
          const aan = v.soort === 'uitzetten' ? false : null;
          zetControle({ controle: v.controle, geldtVan: v.ingangsdag, aan, voorstel: v.nummer });
          return;
        }
        for (const rij of beleidsrijen(v.beleid)) {
          s.parameters.push({ ...rij, id: String(s.parameters.length + 1), geregistreerdOp: this.nu() });
        }
        s.beleidswijzigingen.push({
          tijdstip: this.nu(),
          door: wie(actor),
          ingangsdag: v.ingangsdag,
          laatsteDag: v.beleid.laatsteDag,
          bron: v.beleid.bron,
          voorstel: { door: wie(v.door), waarom: v.waarom },
        });
      },
      vergrendelBeleid: () => vergrendel('beleid'),
      parameters: async () => s.parameters,
      beleidswijzigingen: async (hoogstens) => [...s.beleidswijzigingen].reverse().slice(0, hoogstens),
      vergrendelAanbod: () => vergrendel('aanbod'),
      aanbod: async () => s.aanbod,
      aanbodwijzigingen: async (hoogstens) => [...s.aanbodgeschiedenis].reverse().slice(0, hoogstens),
      aangebodenProducten: async () => s.aangebodenProducten,
      legAanbodVast: async (vastleggingen) => {
        eis('aanbod');
        const leg = (rij: Partial<Aanbodwijzigingsrij> & Pick<Aanbodwijzigingsrij, 'onderdeel' | 'soort'>) =>
          void s.aanbodgeschiedenis.push({ ...LEGE_WIJZIGING, tijdstip: this.nu(), door: wie(actor), ...rij });
        for (const v of vastleggingen) {
          if (v.wat === 'nieuwe aanbieder') {
            const { id, naam, agbCode } = v;
            s.aanbod.aanbieders = [...s.aanbod.aanbieders, { id, naam, agbCode, laatsteDag: null }];
            leg({ onderdeel: 'aanbieder', soort: 'toegevoegd', aanbieder: id, naam, agbCode });
          } else if (v.wat === 'aanbieder') {
            s.aanbod.aanbieders = s.aanbod.aanbieders.map((a) =>
              a.id === v.id
                ? { ...a, naam: v.naam ?? a.naam, laatsteDag: v.laatsteDag === undefined ? a.laatsteDag : v.laatsteDag }
                : a,
            );
            leg({ onderdeel: 'aanbieder', soort: 'gewijzigd', aanbieder: v.id });
          } else if (v.wat === 'nieuwe voorziening') {
            const { id, naam } = v;
            s.aanbod.voorzieningen = [...s.aanbod.voorzieningen, { id, naam, aanvragen: 0, zonderBesluit: 0 }];
            leg({ onderdeel: 'voorziening', soort: 'toegevoegd', voorziening: id, naam });
          } else if (v.wat === 'voorziening') {
            const { id, naam } = v;
            s.aanbod.voorzieningen = s.aanbod.voorzieningen.map((x) => (x.id === id ? { ...x, naam } : x));
            leg({ onderdeel: 'voorziening', soort: 'gewijzigd', voorziening: id, naam });
          } else {
            const { product } = v;
            s.aanbod.producten = [...s.aanbod.producten, { ...product, volgnummer: s.aanbod.producten.length + 1 }];
            leg({
              onderdeel: product.van.domein === 'wmo' ? 'product' : 'jeugdproduct',
              soort: product.ingetrokken ? 'ingetrokken' : 'toegevoegd',
              voorziening: product.van.domein === 'wmo' ? product.van.voorziening : 'jeugdhulp-ambulant',
              aanbieder: product.aanbieder,
              categorie: product.categorie,
              code: product.code,
              ingangsdag: product.geldtVan,
              laatsteDag: product.laatsteDag,
            });
          }
        }
      },
      inrichting: async () => s.inrichting,
      schrijfAudit: async (regel) => void audit.push(regel),
    };
    const uitkomst = await werk(opslag);
    this.standen.set(gemeente, s);
    for (const regel of audit) this.audit.push({ gemeente, regel });
    return uitkomst;
  }
}
