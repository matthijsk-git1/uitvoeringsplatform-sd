import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import { type Antwoorden, antwoordenUit } from '../domain/aanvraagformulier.js';
import { type Aanvulling, type Beslissing, beslissingOver } from '../domain/aanvulling.js';
import { betaalstandVan, rekeningVervolg } from '../domain/betaling.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import type { Besluitstand } from '../domain/inkomensbesluit.js';
import { feitenVoorDeBeoordeling, type Inkomensfeit } from '../domain/inkomensfeit.js';
import { buitenDeRouteNu, type RedenBuitenDeRoute } from '../domain/route.js';
import { type LopendeTermijn, termijnNu } from '../domain/termijnstatus.js';
import { type Inkomensstand, opBeslisdatum, standVan } from '../domain/toewijzen.js';
import { type WachtOp, wachtOp } from '../domain/wacht-op.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { type AanvullingVoorDeConsulent, leesAanvulling, toonAanvulling } from './bijstand-aanvullen.js';
import { leesVervolg } from './bijstand-vervolgen.js';
import { leesDossierstand } from './dossierstand.js';
import { BEOORDELEN, CONSULENT, eigenAanvraag, leesBijEigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { EERSTE_BESLUIT, leesBesluit } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomensdocument } from './inkomensopslag.js';
import type { AanvraagMetToewijzing, Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';
import { leesVervolgbesluit } from './vervolgbesluitstukken.js';

// R-062, R-063 en R-072 Behandelen (docs/context/inkomen/regels.md): de inkomensconsulent ziet en behandelt alleen de aanvragen die nu aan hem zijn
// toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke weigering op een nummer is "bestaat
// niet", met één auditregel: ook voor een medewerker met alleen een rol van de Wmo of Jeugd (V-I14).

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

export interface DocumentBijDeAanvraag {
  readonly id: string;
  readonly soort: Inkomensdocumentsoort;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip. */
  readonly toegevoegdOp: string;
}

export interface BijstandszaakVoorDeConsulent extends BijstandswerkRegel {
  /** ISO-tijdstip, of null zolang het dossier open is (R-071). */
  readonly geslotenOp: string | null;
  readonly inwoner: {
    readonly naam: string;
    /** Op de dag van aanvraag, want die dag telt (R-062); null als de geboortedatum er niet is. */
    readonly leeftijd: number | null;
  };
  /** Wat de inwoner zelf invulde. Het rekeningnummer staat er niet bij: dat is pas nodig bij het betalen (B-020 art. 5 lid 1 onder c). */
  readonly antwoorden: Antwoorden;
  /** Stemde de inwoner in met berichten via het portaal (B-007 art. 2:8)? */
  readonly instemmingPortaal: boolean;
  readonly documenten: readonly DocumentBijDeAanvraag[];
  /** Waar de consulent om vroeg (R-063); null als dat niet is gebeurd. */
  readonly aanvulling: AanvullingVoorDeConsulent | null;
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
export const BIJSTANDSZAAK_VELDEN = [
  ...BIJSTANDSWERK_VELDEN,
  'geslotenOp',
  'inwoner',
  'antwoorden',
  'instemmingPortaal',
  'documenten',
  'aanvulling',
] as const satisfies readonly (keyof BijstandszaakVoorDeConsulent)[];

/** Zonder wie het toevoegde en waar het staat. */
export const toonDocument = ({
  id,
  soort,
  mediatype,
  grootte,
  toegevoegdOp,
}: Inkomensdocument): DocumentBijDeAanvraag => ({
  id,
  soort,
  mediatype,
  grootte,
  toegevoegdOp,
});

/** De inhoud, of `undefined` als dit document niet bij de aanvraag hoort. */
export async function haalInhoud(
  opslag: Pick<Inkomenswerkopslag, 'documenten'>,
  inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
  gemeente: GemeenteId,
  aanvraag: string,
  document: string,
): Promise<Documentinhoud | undefined> {
  const gevonden = (await opslag.documenten(aanvraag)).find((d) => d.id === document);
  if (gevonden === undefined) return undefined;
  const inhoud = await inhoudsopslag.haal(gemeente, {
    sleutel: gevonden.objectsleutel,
    versie: gevonden.objectversie,
    sha256: gevonden.sha256,
  });
  return { id: document, mediatype: gevonden.mediatype, inhoud };
}

/** De inwoner met de leeftijd op de dag van aanvraag, want die dag telt (R-062). */
export async function inwonerVan(
  opslag: Pick<Inkomenswerkopslag, 'wieIs'>,
  aanvraag: Pick<AanvraagMetToewijzing, 'persoon' | 'datumVanOntvangst'>,
): Promise<BijstandszaakVoorDeConsulent['inwoner']> {
  const inwoner = await opslag.wieIs(aanvraag.persoon);
  const geboren = inwoner?.geboortedatum;
  return {
    naam: naamVan(inwoner),
    leeftijd: geboren ? leeftijdOp(kalenderdatum(geboren), aanvraag.datumVanOntvangst) : null,
  };
}

type Voortgang = Pick<
  BijstandswerkRegel,
  'besluit' | 'rekeningnummerNodig' | 'vervolgNodig' | 'sluitenNodig' | 'wachtOp'
>;

function regelVan(
  aanvraag: AanvraagMetToewijzing,
  feiten: readonly Inkomensfeit[],
  aanvulling: Aanvulling | undefined,
  voortgang: Voortgang,
  vandaag: Kalenderdatum,
): BijstandswerkRegel {
  const { leefvorm } = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag);
  const beslissing = beslissingOver(aanvraag.datumVanOntvangst, aanvulling, vandaag);
  const loopt = voortgang.besluit !== 'bekendgemaakt' && aanvraag.geslotenOp === null;
  return {
    id: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    ...termijnNu(beslissing, loopt, vandaag),
    stand: standVan(aanvraag.toewijzing),
    buitenDeRoute: buitenDeRouteNu(aanvraag.buitenDeRoute, leefvorm?.leefvorm ?? null),
    ...voortgang,
  };
}

/** Hoe het met het besluit en de betaling staat. Wie nog niets oppakte, bereidde ook niets voor; en pas na de bekendmaking is er een betaling. */
export async function voortgangVan(
  opslag: Inkomenswerkopslag,
  aanvraag: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
): Promise<Voortgang> {
  const stand = standVan(aanvraag.toewijzing);
  const besluit = stand === 'in behandeling' ? (await leesBesluit(opslag, aanvraag, vandaag)).stand : 'geen concept';
  const opdracht = besluit === 'bekendgemaakt' ? await opslag.laatsteBetaalopdracht(aanvraag.id) : undefined;
  const { taken, reeks } = await leesVervolg(opslag, aanvraag.id, vandaag);
  const nogTeVersturen = reeks.some((b) => b.volgnummer > EERSTE_BESLUIT && b.bekendmaking === undefined);
  const rekeningnummerNodig = rekeningVervolg(opdracht) === 'vervangen';
  const terugvorderen = taken.some((t) => t.soort === 'terugvordering beoordelen');
  const laterBesluit = terugvorderen ? (await leesVervolgbesluit(opslag, aanvraag, gemeente, vandaag)).stand : null;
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
      betaling: opdracht === undefined ? null : betaalstandVan(opdracht),
    }),
  };
  if (aanvraag.geslotenOp !== null || !isKlaar(voortgang)) return { ...voortgang, sluitenNodig: false };
  const { sluitenVanaf } = await leesDossierstand(opslag, aanvraag.id, vandaag);
  return { ...voortgang, sluitenNodig: sluitenVanaf !== null && sluitenVanaf <= vandaag };
}

/** Een bekendgemaakt besluit heeft geen beslistermijn meer: dat staat onderaan, tenzij de inwoner het geld niet kreeg of er na het besluit iets veranderde. */
const isKlaar = ({
  besluit,
  rekeningnummerNodig,
  vervolgNodig,
}: Pick<BijstandswerkRegel, 'besluit' | 'rekeningnummerNodig' | 'vervolgNodig'>): boolean =>
  besluit === 'bekendgemaakt' && !rekeningnummerNodig && !vervolgNodig;

export class BijstandBehandelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'haal'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen aanvragen zonder de gesloten dossiers, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async werkvoorraad(consulent: Inkomensmedewerker): Promise<BijstandswerkRegel[]> {
    if (!heeftDoel(consulent, CONSULENT, BEOORDELEN)) throw new GeenInkomensrol();
    return this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const vandaag = dagInNederland(this.nu());
      const aanvragen = await opslag.aanvragenBij(consulent.id);
      const aanvullingen = await opslag.aanvullingen(aanvragen.map((a) => a.id));
      const regels: BijstandswerkRegel[] = [];
      for (const aanvraag of aanvragen) {
        const aanvulling = aanvullingen.get(aanvraag.id);
        const voortgang = await voortgangVan(opslag, aanvraag, aanvulling, consulent.gemeente, vandaag);
        regels.push(regelVan(aanvraag, await opslag.feiten(aanvraag.id), aanvulling, voortgang, vandaag));
      }
      regels.sort((a, b) => Number(isKlaar(a)) - Number(isKlaar(b)) || opBeslisdatum(a, b));
      for (const { id } of regels) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      }
      return regels;
    });
  }

  /** Eén aanvraag met de inhoud. Openen is geen oppakken. */
  inzien(consulent: Inkomensmedewerker, id: string): Promise<BijstandszaakVoorDeConsulent> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag, aanvraag) => {
      const documenten = await opslag.documenten(id);
      const feiten = await opslag.feiten(id);
      const aanvulling = await leesAanvulling(opslag, id);
      const vandaag = dagInNederland(this.nu());
      const voortgang = await voortgangVan(opslag, aanvraag, aanvulling, consulent.gemeente, vandaag);
      const zaak: BijstandszaakVoorDeConsulent = {
        ...regelVan(aanvraag, feiten, aanvulling, voortgang, vandaag),
        geslotenOp: aanvraag.geslotenOp,
        inwoner: await inwonerVan(opslag, aanvraag),
        antwoorden: antwoordenUit(feiten),
        instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
        documenten: documenten.map(toonDocument),
        aanvulling: aanvulling ? toonAanvulling(aanvraag, aanvulling, vandaag) : null,
      };
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, BEOORDELEN));
      return zaak;
    });
  }

  /** De inhoud van een document. Eerst de inhoud, dan de auditregel: er staat geen raadpleging in de audit als er niets is geleverd. */
  haalDocument(consulent: Inkomensmedewerker, id: string, document: string): Promise<Documentinhoud> {
    return leesBijEigenAanvraag(this.transacties, consulent, id, async (opslag) => {
      const inhoud = await haalInhoud(opslag, this.inhoudsopslag, consulent.gemeente, id, document);
      if (inhoud === undefined) return undefined;
      await opslag.schrijfAudit(
        auditregelVanMedewerker(consulent, 'raadplegen', document, BEOORDELEN, 'inkomensdocument'),
      );
      return inhoud;
    });
  }

  /** Bewust oppakken. Nog een keer verandert niets en geeft geen auditregel, zoals bij de Wmo (R-004, S4). */
  pakOp(consulent: Inkomensmedewerker, id: string): Promise<{ readonly id: string; readonly stand: Inkomensstand }> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      'oppakken',
      async (opslag) => {
        await opslag.vergrendelAanvraag(id);
        const aanvraag = await eigenAanvraag(opslag, consulent, id);
        return aanvraag === undefined ? { weigering: new InkomensaanvraagNietGevonden() } : { klaar: aanvraag };
      },
      async (opslag, { toewijzing }) => {
        if (!toewijzing.opgepakt) {
          await opslag.voegOppakkingToe(id, toewijzing.nummer, this.nu());
          await opslag.schrijfAudit(regel('oppakken'));
        }
        return { klaar: { id, stand: 'in behandeling' as const } };
      },
    );
  }
}
