import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import { type Aanvulling, type Beslissing, beslissingOver } from '../domain/aanvulling.js';
import { betaalstandVan, rekeningVervolg } from '../domain/betaling.js';
import type { Besluitstand } from '../domain/inkomensbesluit.js';
import { feitenVoorDeBeoordeling, type Inkomensfeit } from '../domain/inkomensfeit.js';
import { buitenDeRouteNu, type RedenBuitenDeRoute } from '../domain/route.js';
import { type LopendeTermijn, termijnNu } from '../domain/termijnstatus.js';
import { type Inkomensstand, standVan } from '../domain/toewijzen.js';
import { wachtOp, type WachtOp } from '../domain/wacht-op.js';
import { leesDossierstand } from './dossierstand.js';
import { EERSTE_BESLUIT, leesBesluit } from './inkomensbesluitstukken.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag } from './inkomenswerkopslag.js';
import { partnerstand } from './partner.js';
import { leesVervolg } from './vervolg-lezen.js';
import { leesVervolgbesluit } from './vervolgbesluitstukken.js';

// R-061 en R-072 Hoe het met een aanvraag staat (docs/context/inkomen/regels.md): de termijn, het besluit, de betaling, en wie nu aan zet is. Voor de
// werkvoorraad, het team en de kop van de zaak dezelfde functies.

export interface BijstandswerkRegel {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
  /** Hoe dringend het besluit is (R-061); null als er nu geen termijn loopt. */
  readonly termijn: LopendeTermijn | null;
  readonly stand: Inkomensstand;
  /** Waarom de consulent deze aanvraag buiten het systeem behandelt (R-062); leeg als ze in de route past. */
  readonly buitenDeRoute: readonly RedenBuitenDeRoute[];
  /** Hoe het met het besluit staat (R-068), zoals teruggestuurd of nog te versturen. */
  readonly besluit: Besluitstand;
  /** De betaling kwam terug, of het financiële systeem weigerde het rekeningnummer: de inwoner moet een ander doorgeven (R-069). */
  readonly rekeningnummerNodig: boolean;
  /** Na de toekenning veranderde de eigen bijdrage of de toevoeging, en de consulent moet er nog iets mee, of een later besluit moet nog op de post (R-070). */
  readonly vervolgNodig: boolean;
  /** Er staat al een maand niets meer open: de consulent kan het dossier sluiten (R-071). */
  readonly sluitenNodig: boolean;
  readonly wachtOp: WachtOp;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. Nooit een BSN of een rekeningnummer. */
export const BIJSTANDSWERK_VELDEN = [
  'id',
  'zaaknummer',
  'datumVanOntvangst',
  'beslissing',
  'termijn',
  'stand',
  'buitenDeRoute',
  'besluit',
  'rekeningnummerNodig',
  'vervolgNodig',
  'wachtOp',
  'sluitenNodig',
] as const satisfies readonly (keyof BijstandswerkRegel)[];

export type Voortgang = Pick<
  BijstandswerkRegel,
  'besluit' | 'rekeningnummerNodig' | 'vervolgNodig' | 'sluitenNodig' | 'wachtOp'
>;

export function regelVan(
  aanvraag: AanvraagMetToewijzing,
  feiten: readonly Inkomensfeit[],
  aanvulling: Aanvulling | undefined,
  voortgang: Voortgang,
  vandaag: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): BijstandswerkRegel {
  const tellend = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  const beslissing = beslissingOver(aanvraag.datumVanOntvangst, aanvulling, vandaag);
  const loopt = voortgang.besluit !== 'bekendgemaakt' && aanvraag.geslotenOp === null;
  return {
    id: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    ...termijnNu(beslissing, loopt, vandaag, grenzen),
    stand: standVan(aanvraag.toewijzing),
    buitenDeRoute: buitenDeRouteNu(
      aanvraag.buitenDeRoute,
      tellend.leefvorm?.leefvorm ?? null,
      partnerstand(aanvraag, tellend),
    ),
    ...voortgang,
  };
}

/** Waar de voortgang uit volgt. Wie nog niets oppakte, bereidde ook niets voor; en pas na de bekendmaking is er een betaling. */
export async function leesVoortgang(
  opslag: Inkomenswerkopslag,
  aanvraag: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
) {
  const stand = standVan(aanvraag.toewijzing);
  const besluit = stand === 'in behandeling' ? (await leesBesluit(opslag, aanvraag, vandaag)).stand : 'geen concept';
  const opdracht = besluit === 'bekendgemaakt' ? await opslag.laatsteBetaalopdracht(aanvraag.id) : undefined;
  const { taken, stukken, reeks } = await leesVervolg(opslag, aanvraag.id, vandaag);
  const nogTeVersturen = reeks.some((b) => b.volgnummer > EERSTE_BESLUIT && b.bekendmaking === undefined);
  const rekeningnummerNodig = rekeningVervolg(opdracht) === 'vervangen';
  const terugvorderen = taken.some((t) => t.soort === 'terugvordering beoordelen');
  const laterBesluit = terugvorderen ? (await leesVervolgbesluit(opslag, aanvraag, gemeente, vandaag)).stand : null;
  const betaling = opdracht === undefined ? null : betaalstandVan(opdracht);
  const voortgang = {
    besluit,
    rekeningnummerNodig,
    vervolgNodig: taken.length > 0 || nogTeVersturen,
    wachtOp: wachtOp({
      stand,
      wachtOpStukken: beslissingOver(aanvraag.datumVanOntvangst, aanvulling, vandaag).staatStil,
      besluit,
      taakOpen: rekeningnummerNodig || nogTeVersturen || taken.some((t) => t.soort !== 'terugvordering beoordelen'),
      laterBesluit,
      betaling,
    }),
  };
  return { voortgang, taken, stukken, reeks, laterBesluit, betaling };
}

/** Hoe het met het besluit en de betaling staat. */
export async function voortgangVan(
  opslag: Inkomenswerkopslag,
  aanvraag: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
): Promise<Voortgang> {
  const { voortgang } = await leesVoortgang(opslag, aanvraag, aanvulling, gemeente, vandaag);
  if (aanvraag.geslotenOp !== null || !isKlaar(voortgang)) return { ...voortgang, sluitenNodig: false };
  const { sluitenVanaf } = await leesDossierstand(opslag, aanvraag.id, vandaag);
  return { ...voortgang, sluitenNodig: sluitenVanaf !== null && sluitenVanaf <= vandaag };
}

/** Een bekendgemaakt besluit heeft geen beslistermijn meer: dat staat onderaan, tenzij de inwoner het geld niet kreeg of er na het besluit iets veranderde. */
export const isKlaar = ({
  besluit,
  rekeningnummerNodig,
  vervolgNodig,
}: Pick<BijstandswerkRegel, 'besluit' | 'rekeningnummerNodig' | 'vervolgNodig'>): boolean =>
  besluit === 'bekendgemaakt' && !rekeningnummerNodig && !vervolgNodig;

export interface InwonerBijDeAanvraag {
  readonly naam: string;
  /** Op de dag van aanvraag, want die dag telt (R-062); null als de geboortedatum er niet is. */
  readonly leeftijd: number | null;
}

/** De inwoner met de leeftijd op de dag van aanvraag, want die dag telt (R-062). */
export async function inwonerVan(
  opslag: Pick<Inkomenswerkopslag, 'wieIs'>,
  aanvraag: Pick<AanvraagMetToewijzing, 'persoon' | 'datumVanOntvangst'>,
): Promise<InwonerBijDeAanvraag> {
  const inwoner = await opslag.wieIs(aanvraag.persoon);
  const geboren = inwoner?.geboortedatum;
  return {
    naam: naamVan(inwoner),
    leeftijd: geboren ? leeftijdOp(kalenderdatum(geboren), aanvraag.datumVanOntvangst) : null,
  };
}
