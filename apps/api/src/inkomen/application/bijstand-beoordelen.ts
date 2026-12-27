import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Verzenddagfout } from '../../kalender/domain/verzenddag.js';
import {
  type Beoordeling,
  beoordelingsfout,
  type Beoordelingsfout,
  type Beoordelingsuitkomst,
  LEGE_BEOORDELING,
  uitkomstVan,
} from '../domain/beoordeling.js';
import type { Aanvulfout } from '../domain/aanvulling.js';
import type { Berekeningsfout } from '../domain/bijstandsberekening.js';
import type { Besluitfout, Voorstelreden } from '../domain/inkomensbesluit.js';
import { type Centen, centen } from '../domain/centen.js';
import {
  type Feitfout,
  feitfout,
  feitenVoorDeBeoordeling,
  type Feitwaarde,
  type Inkomensfeit,
  type VastgelegdFeit,
} from '../domain/inkomensfeit.js';
import { isOpTijd, type OpTijd } from '../domain/op-tijd.js';
import { parameterVoor } from '../domain/parameters.js';
import {
  kostenOntstaanOp,
  nieuwBesluitTotEnMet,
  type Raadsbesluit,
  raadsbesluitfout,
  type Raadsbesluitfout,
  type Raadsbesluitsignaal,
  signalenBij,
} from '../domain/raadsbesluit.js';
import { buitenDeRouteNu, type RedenBuitenDeRoute } from '../domain/route.js';
import type { Vervolgbelet, Vervolgbesluitfout } from '../domain/vervolgbesluit.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  eigenAanvraag,
  leesBijEigenAanvraag,
  type Werkuitkomst,
  werkOnderLock,
} from './eigen-aanvraag.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { NietTeBerekenen } from './rekeninvoer.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { EerdereMelding, Inkomenswerkopslag, Inkomenswerktransacties, Vastgelegd } from './inkomenswerkopslag.js';

// R-060, R-063 en R-064 Beoordelen (docs/context/inkomen/regels.md): de consulent van de aanvraag beantwoordt de vragen in hun volgorde, neemt over wat in
// het besluit van de Raad staat, en legt feiten vast met de dag waarop ze gelden en de dag waarop de gemeente ze hoorde (ADR-0047). Alles komt erbij:
// een eerdere versie of een eerder feit blijft staan. Bedragen, het kenmerk en de toelichting staan nooit in de audit (R-072).

export const FEIT = 'inkomensfeit';
const MELDING = 'inkomensmelding';
export const BEOORDELING = 'inkomensbeoordeling';

/** [P] Een grens tegen misbruik. */
const MAX_REDEN = 500;

export type Invoerreden =
  | Feitfout
  | Raadsbesluitfout
  | Beoordelingsfout
  | Berekeningsfout
  | 'grens gewijzigd'
  | 'geen vermogensgrens bekend'
  | 'vermogen niet boven de grens'
  | 'melding niet vóór de aanvraag'
  | 'feit hoort bij het besluit'
  | 'geen toelichting'
  | 'geen reden'
  | 'reden te lang'
  | Aanvulfout
  | Besluitfout
  | Vervolgbesluitfout
  | Verzenddagfout
  | 'onvolledig'
  | 'gemeente niet ingesteld'
  | 'eigen zaak'
  | 'stuk niet gevraagd'
  | 'stuk is er al'
  | 'ontvangen vóór de vraag'
  | 'betaald vóór het besluit'
  | 'rekeningnummer klopt niet'
  | 'rekeningnummer niet veranderd'
  | 'rekeningnummer al geweigerd';

/** Een invoerfout van de consulent; er is niets opgeslagen. */
export class InkomensinvoerGeweigerd extends Error {
  constructor(readonly reden: Invoerreden) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'InkomensinvoerGeweigerd';
  }
}

export type Standreden =
  | 'nog niet opgepakt'
  | 'buiten de route'
  | 'beoordeling veranderd'
  | 'feiten veranderd'
  | 'beoordeling niet klaar'
  | 'berekening veranderd'
  | 'uitkomst veranderd'
  | 'aanvulling al gevraagd'
  | 'besluit veranderd'
  | 'onderbouwing veranderd'
  | Voorstelreden
  | 'inrichting veranderd'
  | 'draagkracht veranderd'
  | 'teruggestuurd'
  | 'besluit vastgesteld'
  | 'nog niet vastgesteld'
  | 'al bekendgemaakt'
  | 'besluit ontbreekt'
  | 'niets af te handelen'
  | 'eerst een besluit'
  | Vervolgbelet
  | 'rekeningnummer veranderd'
  | 'al vrijgegeven'
  | 'betaling loopt al'
  | 'niets te vervangen'
  | 'niet opnieuw aan te bieden'
  | 'nog te vroeg om opnieuw aan te bieden'
  | 'betaling niet af te handelen'
  | 'betalen staat niet stil'
  | 'betalingen niet bekend'
  | 'betalingen nog koppelen'
  | 'nog niet vergeleken'
  | 'betalingen nog nagaan'
  | 'niets na te gaan'
  | 'zaaknummer onbekend'
  | 'andere inwoner'
  | 'eerst de oudere betaling'
  | 'heeft al een betaling'
  | 'er staat nog iets open'
  | 'dossier al gesloten'
  | NietTeBerekenen['soort'];

/** De aanvraag is niet, of niet meer, zoals het verzoek aanneemt; er is niets opgeslagen. */
export class InkomensstandPastNiet extends Error {
  constructor(readonly reden: Standreden) {
    super(`Past niet bij de stand van de aanvraag: ${reden}`);
    this.name = 'InkomensstandPastNiet';
  }
}

/** Een ander besluit verbruikte intussen draagkracht van deze inwoner. Alleen hoeveel er over is, nooit door welke aanvraag (R-072, V-I22). */
export class DraagkrachtVeranderd extends InkomensstandPastNiet {
  constructor(readonly draagkrachtNogOver: Centen) {
    super('draagkracht veranderd');
    this.name = 'DraagkrachtVeranderd';
  }
}

export interface OvergenomenRaadsbesluit extends Raadsbesluit {
  /** Het volgnummer van het feit met de eigen bijdrage. */
  readonly volgnummer: number;
  readonly eigenBijdrage: Centen;
  readonly signalen: readonly Raadsbesluitsignaal[];
  /** Daalde het inkomen of vermogen sterk, dan kan de inwoner tot en met deze dag de Raad om een nieuw besluit vragen (R-064). */
  readonly nieuwBesluitTotEnMet: Kalenderdatum | null;
}

export interface BeoordelingVoorDeConsulent {
  readonly aanvraag: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  /** 0 als er nog niets is opgeslagen. */
  readonly versie: number;
  /** ISO-tijdstip, of null. */
  readonly opgeslagenOp: string | null;
  readonly antwoorden: Beoordeling;
  /** Wat er uit de antwoorden volgt; null buiten de route, want daar beoordeelt het systeem niets. */
  readonly uitkomst: Beoordelingsuitkomst | null;
  readonly buitenDeRoute: readonly RedenBuitenDeRoute[];
  /** Alle feiten op volgorde van vastleggen; `telt` als de beoordeling erop rust. */
  readonly feiten: readonly (VastgelegdFeit & { readonly telt: boolean })[];
  /** Null zolang de eigen bijdrage niet uit een besluit van de Raad is overgenomen. */
  readonly raadsbesluit: OvergenomenRaadsbesluit | null;
  /** Null zolang niet bekend is wanneer de kosten ontstonden. */
  readonly opTijd: OpTijd | null;
  readonly melding: EerdereMelding | null;
  /** De grens die geldt voor deze aanvraag, voor een nieuw feit over het vermogen; null als ze er niet is. */
  readonly vermogensgrens: Centen | null;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const BEOORDELING_VELDEN = [
  'aanvraag',
  'zaaknummer',
  'versie',
  'opgeslagenOp',
  'antwoorden',
  'uitkomst',
  'buitenDeRoute',
  'feiten',
  'raadsbesluit',
  'opTijd',
  'melding',
  'vermogensgrens',
] as const satisfies readonly (keyof BeoordelingVoorDeConsulent)[];

export interface Vastlegverzoek {
  /** Het hoogste volgnummer dat het scherm toonde: staat er intussen meer, dan is er niets opgeslagen. */
  readonly gezien: number;
  /** De dag waarop de gemeente het hoorde; het scherm stelt vandaag voor (ADR-0047). */
  readonly bekendOp: Kalenderdatum;
  /** Bij een correctie het volgnummer van het feit dat niet klopte. */
  readonly vervangt: number | null;
}

export interface NieuwFeit extends Vastlegverzoek {
  /** De eigen bijdrage loopt via `legRaadsbesluitVast`: die komt altijd uit een besluit. */
  readonly waarde: Extract<Feitwaarde, { readonly soort: 'inkomen' | 'vermogen' | 'leefvorm' }>;
  readonly geldtVanaf: Kalenderdatum;
}

export interface NieuwRaadsbesluit extends Vastlegverzoek {
  readonly besluit: Raadsbesluit;
  readonly eigenBijdrage: Centen;
}

export const hoogste = (feiten: readonly Inkomensfeit[]): number => Math.max(0, ...feiten.map((f) => f.volgnummer));

/** Neemt de lock, en geeft de aanvraag als ze van deze consulent is en hij haar oppakte. */
export async function vergrendelOpgepakte(
  opslag: Inkomenswerkopslag,
  consulent: Inkomensmedewerker,
  id: string,
): Promise<Werkuitkomst<EigenAanvraag>> {
  await opslag.vergrendelAanvraag(id);
  const aanvraag = await eigenAanvraag(opslag, consulent, id);
  if (aanvraag === undefined) return { weigering: new InkomensaanvraagNietGevonden() };
  if (!aanvraag.toewijzing.opgepakt) return { weigering: new InkomensstandPastNiet('nog niet opgepakt') };
  // Wat er na een toekenning nog bij kan: `bijstand-vervolgen.ts` (R-070).
  if ((await opslag.feitBijBesluit(id)) !== undefined)
    return { weigering: new InkomensstandPastNiet('besluit vastgesteld') };
  return { klaar: aanvraag };
}

/** Legt een feit vast onder de lock van de aanvraag. Geeft het object voor de auditregel, of waarom het niet kan. */
export async function voegFeitToe(
  opslag: Inkomenswerkopslag,
  { aanvraag, actor, tijdstip }: Vastgelegd,
  { gezien, bekendOp, vervangt }: Vastlegverzoek,
  waarde: Feitwaarde & { readonly geldtVanaf: Kalenderdatum },
): Promise<string | InkomensinvoerGeweigerd | InkomensstandPastNiet> {
  const feiten = await opslag.feiten(aanvraag);
  if (hoogste(feiten) !== gezien) return new InkomensstandPastNiet('feiten veranderd');
  const feit = { ...waarde, volgnummer: gezien + 1, bekendOp, vervangt };
  const fout = feitfout(feiten, feit, dagInNederland(tijdstip));
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  await opslag.voegFeitToe({ aanvraag, herkomst: 'medewerker', door: actor, op: tijdstip }, feit);
  return `${aanvraag}/${feit.volgnummer}`;
}

/** De eigen bijdrage met wat er verder in het besluit van de Raad staat. */
export async function voegRaadsbesluitToe(
  opslag: Inkomenswerkopslag,
  vastgelegd: Vastgelegd,
  nieuw: NieuwRaadsbesluit,
  geldtVanaf: Kalenderdatum,
): Promise<string | InkomensinvoerGeweigerd | InkomensstandPastNiet> {
  const fout = raadsbesluitfout(nieuw.besluit, dagInNederland(vastgelegd.tijdstip));
  if (fout !== null) return new InkomensinvoerGeweigerd(fout);
  const waarde = { soort: 'eigen bijdrage', bedrag: nieuw.eigenBijdrage, geldtVanaf } as const;
  const gedaan = await voegFeitToe(opslag, vastgelegd, nieuw, waarde);
  if (gedaan instanceof Error) return gedaan;
  await opslag.voegRaadsbesluitToe(vastgelegd.aanvraag, nieuw.gezien + 1, nieuw.besluit);
  return gedaan;
}

export class BijstandBeoordelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  inzien(consulent: Inkomensmedewerker, id: string): Promise<BeoordelingVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const gelezen = await leesBeoordeling(opslag, aanvraag, this.#vandaag());
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN, BEOORDELING));
      return gelezen;
    });
  }

  /** Een nieuwe versie; onvolledig mag. `gezien` is de versie die de consulent zag, 0 als er nog geen was. */
  slaOp(
    consulent: Inkomensmedewerker,
    id: string,
    gezien: number,
    antwoorden: Beoordeling,
  ): Promise<BeoordelingVoorDeConsulent> {
    return this.#werk(consulent, id, 'opslaan', BEOORDELING, async (opslag, aanvraag) => {
      const nu = await leesBeoordeling(opslag, aanvraag, this.#vandaag());
      if (nu.buitenDeRoute.length > 0) return new InkomensstandPastNiet('buiten de route');
      const fout = beoordelingsfout(antwoorden);
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      if (nu.versie !== gezien) return new InkomensstandPastNiet('beoordeling veranderd');
      await opslag.voegBeoordelingToe(this.#vastgelegd(consulent, id), nu.versie + 1, antwoorden);
      return id;
    });
  }

  legFeitVast(consulent: Inkomensmedewerker, id: string, feit: NieuwFeit): Promise<BeoordelingVoorDeConsulent> {
    return this.#werk(consulent, id, 'vastleggen', FEIT, async (opslag, aanvraag) => {
      if (feit.waarde.soort === 'vermogen') {
        const fout = vermogensfout(feit.waarde, await vermogensgrens(opslag, aanvraag));
        if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      }
      return voegFeitToe(opslag, this.#vastgelegd(consulent, id), feit, {
        ...feit.waarde,
        geldtVanaf: feit.geldtVanaf,
      });
    });
  }

  /** De eigen bijdrage met wat er verder in het besluit van de Raad staat (R-060). Ze geldt vanaf de dag waarop de kosten ontstonden. */
  legRaadsbesluitVast(
    consulent: Inkomensmedewerker,
    id: string,
    nieuw: NieuwRaadsbesluit,
  ): Promise<BeoordelingVoorDeConsulent> {
    return this.#werk(consulent, id, 'vastleggen', FEIT, async (opslag) => {
      const vanaf = kostenOntstaanOp(nieuw.besluit);
      return voegRaadsbesluitToe(opslag, this.#vastgelegd(consulent, id), nieuw, vanaf);
    });
  }

  /** De inwoner meldde zich al vóór de aanvraag (R-060, V-I24). Een andere dag of reden is een nieuwe rij; dezelfde verandert niets. */
  legMeldingVast(
    consulent: Inkomensmedewerker,
    id: string,
    melding: EerdereMelding,
  ): Promise<BeoordelingVoorDeConsulent> {
    return this.#werk(consulent, id, 'vastleggen', MELDING, async (opslag, aanvraag) => {
      if (melding.gemeldOp >= aanvraag.datumVanOntvangst) {
        return new InkomensinvoerGeweigerd('melding niet vóór de aanvraag');
      }
      const reden = melding.reden.trim();
      if (reden === '') return new InkomensinvoerGeweigerd('geen reden');
      if (reden.length > MAX_REDEN) return new InkomensinvoerGeweigerd('reden te lang');
      const nu = await opslag.melding(id);
      if (nu?.gemeldOp === melding.gemeldOp && nu.reden === reden) return null;
      await opslag.voegMeldingToe(this.#vastgelegd(consulent, id), (nu?.volgnummer ?? 0) + 1, { ...melding, reden });
      return id;
    });
  }

  /**
   * Onder de lock, bij een aanvraag die van deze consulent is en die hij oppakte. Het werk geeft het object voor de auditregel, null als er niets
   * veranderde, of waarom het niet mag. Het antwoord is de beoordeling zoals ze daarna is.
   */
  #werk(
    consulent: Inkomensmedewerker,
    id: string,
    handeling: string,
    objecttype: `inkomen${string}`,
    werk: (opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag) => Promise<string | null | Error>,
  ): Promise<BeoordelingVoorDeConsulent> {
    const regel = (wat: string, object = id): AuditRegel =>
      auditregelVanMedewerker(consulent, wat, object, BEOORDELEN, objecttype);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelOpgepakte(opslag, consulent, id),
      async (opslag, aanvraag) => {
        const object = await werk(opslag, aanvraag);
        if (object instanceof Error) return { weigering: object };
        if (object !== null) await opslag.schrijfAudit(regel(handeling, object));
        return { klaar: await leesBeoordeling(opslag, aanvraag, this.#vandaag()) };
      },
    );
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }

  #vastgelegd(consulent: Inkomensmedewerker, aanvraag: string) {
    return { aanvraag, actor: consulent.id, tijdstip: this.nu() };
  }
}

function grensUit(
  parameters: Awaited<ReturnType<Inkomenswerkopslag['parameters']>>,
  aanvraag: Pick<EigenAanvraag, 'datumVanOntvangst'>,
): Centen | null {
  const rij = parameterVoor(parameters, 'vermogensgrens alleenstaande', aanvraag.datumVanOntvangst);
  return rij && centen(rij.waarde);
}

const vermogensgrens = async (opslag: Inkomenswerkopslag, aanvraag: EigenAanvraag): Promise<Centen | null> =>
  grensUit(await opslag.parameters(), aanvraag);

/** Zoals in het portaal: alleen een bedrag boven de grens, en de grens is die van nu (R-060; B-020 art. 5 lid 1 onder c). */
function vermogensfout(
  vermogen: Extract<Feitwaarde, { readonly soort: 'vermogen' }>,
  grens: Centen | null,
): Invoerreden | null {
  if (grens === null) return 'geen vermogensgrens bekend';
  if (vermogen.getoondeGrens !== grens) return 'grens gewijzigd';
  return vermogen.bedrag !== null && vermogen.bedrag <= grens ? 'vermogen niet boven de grens' : null;
}

/** De beoordeling zoals ze nu is; ook de berekening rust hierop (R-067). */
export async function leesBeoordeling(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  vandaag: Kalenderdatum,
): Promise<BeoordelingVoorDeConsulent> {
  const { id, datumVanOntvangst } = aanvraag;
  // Wat de gemeente na het besluit hoorde, verandert de beoordeling niet meer waar het op rust (R-070).
  const totEnMet = (await opslag.feitBijBesluit(id)) ?? Infinity;
  const feiten = (await opslag.feiten(id)).filter((f) => f.volgnummer <= totEnMet);
  const besluiten = await opslag.raadsbesluiten(id);
  const melding = await opslag.melding(id);
  const versie = await opslag.laatsteBeoordeling(id);
  const parameters = await opslag.parameters();

  const tellend = feitenVoorDeBeoordeling(feiten, datumVanOntvangst, vandaag);
  const nummers = new Set(Object.values(tellend).map((f) => f?.volgnummer));
  const bijdrage = tellend['eigen bijdrage'];
  const besluit = bijdrage && besluiten.get(bijdrage.volgnummer);
  const opTijd = besluit
    ? isOpTijd({
        kostenOntstaanOp: kostenOntstaanOp(besluit),
        aangevraagdOp: datumVanOntvangst,
        gemeldOp: melding?.gemeldOp ?? null,
        termijnInMaanden: parameterVoor(parameters, 'aanvraagtermijn', datumVanOntvangst)?.waarde ?? null,
      })
    : null;
  const buitenDeRoute = buitenDeRouteNu(aanvraag.buitenDeRoute, tellend.leefvorm?.leefvorm ?? null);
  const antwoorden = versie?.beoordeling ?? LEGE_BEOORDELING;
  return {
    aanvraag: id,
    zaaknummer: aanvraag.zaaknummer,
    versie: versie?.versie ?? 0,
    opgeslagenOp: versie?.tijdstip ?? null,
    antwoorden,
    uitkomst:
      buitenDeRoute.length > 0
        ? null
        : uitkomstVan(antwoorden, {
            eigenBijdrageBekend: bijdrage !== null,
            teLaat: opTijd?.uitkomst === 'te laat',
          }),
    buitenDeRoute,
    feiten: feiten.map((f) => ({ ...f, telt: nummers.has(f.volgnummer) })),
    raadsbesluit: besluit
      ? {
          ...besluit,
          volgnummer: bijdrage.volgnummer,
          eigenBijdrage: bijdrage.bedrag,
          signalen: signalenBij(besluit, bijdrage.bedrag),
          nieuwBesluitTotEnMet: nieuwBesluitTotEnMet(besluit),
        }
      : null,
    opTijd,
    melding: melding ? { gemeldOp: melding.gemeldOp, reden: melding.reden } : null,
    vermogensgrens: grensUit(parameters, aanvraag),
  };
}
