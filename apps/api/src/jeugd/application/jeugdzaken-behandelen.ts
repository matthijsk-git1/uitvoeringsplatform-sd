import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { naamVan } from '../../personen/domain/naam.js';
import {
  andereOuderNodig,
  houdtHetBesluitTegen,
  type RedenAndereOuder,
  type UitkomstOverDeAndereOuder,
} from '../domain/andere-ouder.js';
import type { Besluitstand } from '../domain/besluit.js';
import type { Blokkade } from '../domain/blokkade.js';
import { LEEFTIJDSGRENS } from '../domain/bevoegdheid.js';
import { leeftijdOp, verjaardag } from '../../kalender/domain/leeftijd.js';
import { type Jeugdtaak, openTaken } from '../domain/taken.js';
import { type LopendeTermijn, lopendeTermijn } from '../domain/termijnstatus.js';
import { type Jeugdstand, opBeslisdatum, standVan } from '../domain/toewijzen.js';
import { type RedenWoonplaats, type Woonplaats, woonplaatsHoudtTegen } from '../domain/woonplaats.js';
import { JEUGDVOORZIENINGEN } from '../domain/voorziening.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import { leesBesluit } from './besluitstukken.js';
import { BEOORDELEN, eigenAanvraag, JeugdstandPastNiet } from './eigen-aanvraag.js';
import { type DossierVoorDeConsulent, dossierVan, takenVanGesloten, zonderAfgedane } from './jeugddossier.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import type {
  JeugdaanvraagMetToewijzing,
  Jeugdwerkopslag,
  Jeugdwerktransacties,
  LaatsteGezag,
  VastgelegdeIntrekking,
} from './jeugdwerkopslag.js';
import { type ToewijzingVoorDeConsulent, toewijzingVoorDeConsulent } from './toewijzing-volgen.js';

// R-041 Behandelen (docs/context/jeugd/regels.md): de jeugdconsulent ziet en behandelt alleen de aanvragen die nu aan hem
// zijn toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke
// weigering op een nummer is "bestaat niet", met één auditregel: ook voor een medewerker met alleen een Wmo-rol, een
// beheerder of een andere gemeente (V-J21, V-J23).

const DOEL = BEOORDELEN;
export interface JeugdwerkRegel {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: string;
  readonly beslissing: Beslissing;
  /** Hoe dringend het besluit is (R-038); null als er geen beslistermijn loopt. */
  readonly termijn: LopendeTermijn | null;
  readonly stand: Jeugdstand;
  /** Hoe ver het besluit is (R-043). */
  readonly besluit: Besluitstand;
  /** Wat er voor de consulent openstaat, afgeleid (R-039, R-040, R-043). */
  readonly taken: readonly Jeugdtaak[];
}

/** Een vastgelegde uitkomst over de andere ouder; de nieuwste geldt. */
export interface VastgelegdeUitkomst extends UitkomstOverDeAndereOuder {
  /** ISO-tijdstip van vastleggen. */
  readonly vastgelegdOp: string;
}

export interface JeugdzaakVoorDeConsulent extends JeugdwerkRegel {
  readonly hulpvraag: string;
  readonly kind: {
    readonly naam: string;
    readonly leeftijd: number | null;
    /**
     * De dag waarop het kind twaalf wordt, en alleen in het jaar ervoor: dan kan het de behandeling raken (R-039). Daarbuiten
     * null, want de dag verraadt de geboortedatum en die heeft de consulent hier niet nodig.
     */
    readonly wordtTwaalfOp: Kalenderdatum | null;
  };
  readonly aanvrager: { readonly naam: string };
  /** Stemde de ouder in met berichten over deze aanvraag via het portaal (B-007 art. 2:8)? */
  readonly instemmingPortaal: boolean;
  /** Wat de bron het laatst over dit gezag zei; null als ze nog nooit antwoordde. */
  readonly gezag: LaatsteGezag | null;
  readonly andereOuder: {
    /** Is er voor het besluit een uitkomst nodig (R-040)? */
    readonly nodig: boolean;
    /** Waarom er nu niet kan worden vastgesteld, of null. */
    readonly houdtTegen: RedenAndereOuder | null;
    /** De nieuwste eerst. */
    readonly uitkomsten: readonly VastgelegdeUitkomst[];
  };
  readonly blokkade: Blokkade | null;
  /** Trok de ouder de aanvraag in (R-049)? Dan komt er geen besluit en loopt er geen beslistermijn meer. */
  readonly intrekking: VastgelegdeIntrekking | null;
  /** In welke gemeente het kind zijn woonplaats heeft (R-047). */
  readonly woonplaats: {
    /** Waarom deze gemeente nu niet kan besluiten, of null. */
    readonly houdtTegen: RedenWoonplaats | null;
    readonly vastgelegd: (Woonplaats & { readonly vastgelegdOp: string }) | null;
  };
  /** De toewijzing aan de aanbieder (R-044, R-045), of null zolang er geen besluit is. */
  readonly toewijzing: ToewijzingVoorDeConsulent | null;
  /** Of het dossier dicht kan of is, en hoe lang het dan bewaard blijft (R-046). */
  readonly dossier: DossierVoorDeConsulent;
}

/** Vaste velden, ook genest (ADR-0024 P6): een test bewaakt dat er geen veld bij komt. Nooit een BSN. */
export const JEUGDWERK_VELDEN = [
  'id',
  'zaaknummer',
  'datumVanOntvangst',
  'voorziening',
  'beslissing',
  'termijn',
  'stand',
  'besluit',
  'taken',
] as const satisfies readonly (keyof JeugdwerkRegel)[];
export const JEUGDZAAK_VELDEN = [
  ...JEUGDWERK_VELDEN,
  'hulpvraag',
  'kind',
  'aanvrager',
  'instemmingPortaal',
  'gezag',
  'andereOuder',
  'blokkade',
  'intrekking',
  'woonplaats',
  'toewijzing',
  'dossier',
] as const satisfies readonly (keyof JeugdzaakVoorDeConsulent)[];

export type Zaakdeel = Omit<JeugdzaakVoorDeConsulent, 'hulpvraag'>;

/** Wat er bij een aanvraag is vastgelegd, en wat daaruit volgt. */
export async function zaakdeelVan(
  opslag: Jeugdwerkopslag,
  aanvraag: JeugdaanvraagMetToewijzing,
  vandaag: Kalenderdatum,
): Promise<Zaakdeel> {
  const paar = { ouder: aanvraag.aanvrager, jeugdige: aanvraag.jeugdige };
  const [kind, ouder] = [await opslag.wieIs(paar.jeugdige), await opslag.wieIs(paar.ouder)];
  const geboren = kind?.geboortedatum ? kalenderdatum(kind.geboortedatum) : null;
  const leeftijd = geboren && leeftijdOp(geboren, vandaag);
  const wordtTwaalfOp = geboren && leeftijd === LEEFTIJDSGRENS - 1 ? verjaardag(geboren, LEEFTIJDSGRENS) : null;
  const gezag = (await opslag.laatsteAntwoordOverGezag(paar)) ?? null;
  const nodig = gezag !== null && andereOuderNodig(gezag.antwoord);
  const uitkomsten = [...(await opslag.uitkomstenAndereOuder(aanvraag.id))].sort((a, b) => b.nummer - a.nummer);
  const laatsteUitkomst = uitkomsten[0]?.uitkomst;
  const woonplaats = await opslag.laatsteWoonplaats(aanvraag.id);
  const {
    stand: besluit,
    stukken,
    inrichtingVeranderd,
    productBeeindigd,
    teruggestuurd,
  } = await leesBesluit(opslag, aanvraag.id);
  const afgesloten = await opslag.taakafsluitingen(aanvraag.id);
  const vastgelegd = await opslag.aanbiedertoewijzing(aanvraag.id);
  const naarAanbieder = toewijzingVoorDeConsulent(vastgelegd, afgesloten);
  const { geslotenOp, retourenBijSluiten } = aanvraag;
  const taken =
    retourenBijSluiten !== null
      ? takenVanGesloten(retourenBijSluiten, vastgelegd, afgesloten)
      : openTaken({
          andereOuderNodig: nodig,
          laatsteUitkomst,
          leeftijd,
          teruggestuurd: teruggestuurd !== null,
          opnieuwAanbieden: inrichtingVeranderd || productBeeindigd,
          teVersturen: besluit === 'vastgesteld, nog te versturen',
          bekendgemaakt: besluit === 'bekendgemaakt',
          toetsen: await opslag.toetsenBijHandelingen(aanvraag.id),
          toewijzing: naarAanbieder.reden,
          afgesloten,
        });
  const toewijzing = naarAanbieder.toewijzing && {
    ...naarAanbieder.toewijzing,
    // Een gesloten dossier stuurt niets meer en trekt niets in.
    magOpnieuwVersturen: geslotenOp === null && naarAanbieder.toewijzing.magOpnieuwVersturen,
    magZelfAfronden: geslotenOp === null && naarAanbieder.toewijzing.magZelfAfronden,
  };
  const beslissing = beslissingVoor(aanvraag.datumVanOntvangst);
  return {
    id: aanvraag.id,
    zaaknummer: aanvraag.zaaknummer,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    voorziening: JEUGDVOORZIENINGEN.find((v) => v.id === aanvraag.voorziening)?.naam ?? aanvraag.voorziening,
    beslissing,
    termijn: lopendeTermijn(
      { einddatum: beslissing.einddatum, loopt: besluit !== 'bekendgemaakt' && geslotenOp === null },
      vandaag,
    ),
    stand: standVan(aanvraag.toewijzing, geslotenOp),
    besluit,
    taken,
    kind: { naam: naamVan(kind), leeftijd, wordtTwaalfOp },
    aanvrager: { naam: naamVan(ouder) },
    instemmingPortaal: aanvraag.instemmingPortaalOp !== null,
    gezag,
    andereOuder: {
      nodig,
      houdtTegen: houdtHetBesluitTegen(nodig, laatsteUitkomst),
      uitkomsten: uitkomsten.map(({ uitkomst, dag, manier, tijdstip }) => ({
        uitkomst,
        dag,
        manier,
        vastgelegdOp: tijdstip,
      })),
    },
    blokkade: (await opslag.laatsteBlokkade(paar))?.blokkade ?? null,
    intrekking: stukken.intrekking ?? null,
    woonplaats: {
      houdtTegen: woonplaatsHoudtTegen(woonplaats?.uitkomst),
      vastgelegd: woonplaats
        ? { uitkomst: woonplaats.uitkomst, grond: woonplaats.grond, vastgelegdOp: woonplaats.tijdstip }
        : null,
    },
    toewijzing,
    dossier: await dossierVan(
      opslag,
      aanvraag,
      {
        bekendmaking: stukken.bekendmaking,
        ingetrokken: stukken.intrekking !== undefined,
        toewijzing: toewijzing?.stand ?? null,
        taken,
      },
      vandaag,
    ),
  };
}

/** De open taken van één aanvraag op dit moment. */
export const takenVan = async (
  opslag: Jeugdwerkopslag,
  aanvraag: JeugdaanvraagMetToewijzing,
  tijdstip: string,
): Promise<readonly Jeugdtaak[]> =>
  (await zaakdeelVan(opslag, aanvraag, kalenderdatum(dagInNederland(tijdstip)))).taken;

const alsRegel = (zaak: Zaakdeel): JeugdwerkRegel => ({
  id: zaak.id,
  zaaknummer: zaak.zaaknummer,
  datumVanOntvangst: zaak.datumVanOntvangst,
  voorziening: zaak.voorziening,
  beslissing: zaak.beslissing,
  termijn: zaak.termijn,
  stand: zaak.stand,
  besluit: zaak.besluit,
  taken: zaak.taken,
});

/** Na het besluit loopt er geen beslistermijn meer: die zaken staan onderaan. */
const opVolgorde = (a: JeugdwerkRegel, b: JeugdwerkRegel): number =>
  Number(a.besluit === 'bekendgemaakt') - Number(b.besluit === 'bekendgemaakt') || opBeslisdatum(a, b);

export class JeugdzakenBehandelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /**
   * De eigen aanvragen, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. Een gesloten dossier staat er alleen
   * bij zolang er een antwoord van de aanbieder te lezen is.
   */
  async werkvoorraad(consulent: Jeugdmedewerker): Promise<JeugdwerkRegel[]> {
    if (!heeftDoel(consulent, 'jeugdconsulent', DOEL)) throw new GeenJeugdrol();
    return this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const vandaag = this.#vandaag();
      const regels: JeugdwerkRegel[] = [];
      for (const aanvraag of await zonderAfgedane(opslag, await opslag.aanvragenBij(consulent.id))) {
        regels.push(alsRegel(await zaakdeelVan(opslag, aanvraag, vandaag)));
      }
      regels.sort(opVolgorde);
      for (const { id } of regels) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, DOEL));
      }
      return regels;
    });
  }

  /** Eén aanvraag met de inhoud. Openen is geen oppakken. */
  async inzien(consulent: Jeugdmedewerker, id: string): Promise<JeugdzaakVoorDeConsulent> {
    const zaak = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await eigenAanvraag(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, DOEL));
      if (aanvraag === undefined) return undefined;
      return { ...(await zaakdeelVan(opslag, aanvraag, this.#vandaag())), hulpvraag: aanvraag.hulpvraag };
    });
    if (zaak === undefined) throw new JeugdaanvraagNietGevonden();
    return zaak;
  }

  /** Bewust oppakken. Nog een keer verandert niets en geeft geen auditregel, zoals bij de Wmo (R-004, S4). */
  async pakOp(consulent: Jeugdmedewerker, id: string): Promise<{ readonly id: string; readonly stand: Jeugdstand }> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, id, DOEL);
    const weigering = await metAuditBijBezet(
      () =>
        this.transacties.binnen(consulent.gemeente, async (opslag): Promise<Error | undefined> => {
          await opslag.vergrendelAanvraag(id);
          const aanvraag = await eigenAanvraag(opslag, consulent, id);
          if (aanvraag === undefined || aanvraag.geslotenOp !== null) {
            await opslag.schrijfAudit(regel('oppakken geweigerd'));
            return aanvraag === undefined
              ? new JeugdaanvraagNietGevonden()
              : new JeugdstandPastNiet('dossier gesloten');
          }
          const { toewijzing } = aanvraag;
          if (!toewijzing.opgepakt) {
            await opslag.voegOppakkingToe(id, toewijzing.nummer, this.nu());
            await opslag.schrijfAudit(regel('oppakken'));
          }
          return undefined;
        }),
      auditInNieuweTransactie(this.transacties, consulent.gemeente, regel('oppakken bezet')),
    );
    if (weigering !== undefined) throw weigering;
    return { id, stand: 'in behandeling' };
  }

  #vandaag(): Kalenderdatum {
    return kalenderdatum(dagInNederland(this.nu()));
  }
}
