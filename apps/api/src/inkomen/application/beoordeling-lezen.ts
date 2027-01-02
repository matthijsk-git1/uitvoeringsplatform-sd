import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { inkomensmaand } from '../domain/aanvraagformulier.js';
import { type Beoordeling, type Beoordelingsuitkomst, LEGE_BEOORDELING, uitkomstVan } from '../domain/beoordeling.js';
import type { Centen } from '../domain/centen.js';
import {
  feitenVoorDeBeoordeling,
  type Feitsoort,
  type Inkomensfeit,
  type VastgelegdFeit,
} from '../domain/inkomensfeit.js';
import { isOpTijd, type OpTijd } from '../domain/op-tijd.js';
import { vermogensgrensOp } from '../domain/papieren-aanvraag.js';
import { parameterVoor } from '../domain/parameters.js';
import {
  kostenOntstaanOp,
  nieuwBesluitTotEnMet,
  type Raadsbesluit,
  type Raadsbesluitsignaal,
  signalenBij,
} from '../domain/raadsbesluit.js';
import { buitenDeRouteNu, type RedenBuitenDeRoute } from '../domain/route.js';
import type { EigenAanvraag } from './eigen-aanvraag.js';
import { huishoudenBij, partnerstand } from './partner.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { EerdereMelding, Inkomenswerkopslag } from './inkomenswerkopslag.js';

// R-063 en R-064 De beoordeling zoals ze nu is (docs/context/inkomen/regels.md). Alleen lezen: vastleggen doet `bijstand-beoordelen.ts`.

export interface OvergenomenRaadsbesluit extends Raadsbesluit {
  /** Het volgnummer van het feit met de eigen bijdrage. */
  readonly volgnummer: number;
  readonly eigenBijdrage: Centen;
  readonly signalen: readonly Raadsbesluitsignaal[];
  /** Daalde het inkomen of vermogen sterk, dan kan de inwoner tot en met deze dag de Raad om een nieuw besluit vragen (R-064). */
  readonly nieuwBesluitTotEnMet: Kalenderdatum | null;
}

/** Wat de gemeente van de inwoner zelf moet weten, en na een aanvraag op papier kan ontbreken (R-097). `geldtVanaf` is de dag waarvoor het gegeven nodig is. */
export interface NogOnbekend {
  readonly soort: Exclude<Feitsoort, 'eigen bijdrage'>;
  readonly geldtVanaf: Kalenderdatum;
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
  /** Bij een aanvraag via het portaal hoogstens de toestemming van de partner (R-098): de rest is daar ingevuld. */
  readonly nogOnbekend: readonly NogOnbekend[];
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
  'nogOnbekend',
  'raadsbesluit',
  'opTijd',
  'melding',
  'vermogensgrens',
] as const satisfies readonly (keyof BeoordelingVoorDeConsulent)[];

export const hoogste = (feiten: readonly Inkomensfeit[]): number => Math.max(0, ...feiten.map((f) => f.volgnummer));

export function grensUit(
  parameters: Awaited<ReturnType<Inkomenswerkopslag['parameters']>>,
  aanvraag: Pick<EigenAanvraag, 'datumVanOntvangst' | 'partner'>,
): Centen | null {
  return vermogensgrensOp(parameters, aanvraag.datumVanOntvangst, huishoudenBij(aanvraag));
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
  const buitenDeRoute = buitenDeRouteNu(
    aanvraag.buitenDeRoute,
    tellend.leefvorm?.leefvorm ?? null,
    partnerstand(aanvraag, tellend),
  );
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
    nogOnbekend: [
      ...(tellend.inkomen === null
        ? [{ soort: 'inkomen', geldtVanaf: inkomensmaand(datumVanOntvangst) } as const]
        : []),
      ...(tellend.vermogen === null ? [{ soort: 'vermogen', geldtVanaf: datumVanOntvangst } as const] : []),
      ...(tellend.leefvorm === null ? [{ soort: 'leefvorm', geldtVanaf: datumVanOntvangst } as const] : []),
      ...(aanvraag.partner !== null && tellend['toestemming partner'] === null
        ? [{ soort: 'toestemming partner', geldtVanaf: vandaag } as const]
        : []),
    ],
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
