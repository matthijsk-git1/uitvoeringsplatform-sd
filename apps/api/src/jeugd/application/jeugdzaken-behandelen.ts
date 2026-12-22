import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  andereOuderNodig,
  houdtHetBesluitTegen,
  type RedenAndereOuder,
  type UitkomstOverDeAndereOuder,
} from '../domain/andere-ouder.js';
import type { Bronantwoord } from '../domain/bevoegdheid.js';
import type { Blokkade } from '../domain/blokkade.js';
import { leeftijdOp } from '../domain/leeftijd.js';
import { type Jeugdtaak, openTaken } from '../domain/taken.js';
import { type Jeugdstand, opBeslisdatum, standVan } from '../domain/toewijzen.js';
import { JEUGDVOORZIENINGEN } from '../domain/voorziening.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import { BEOORDELEN, eigenAanvraag } from './eigen-aanvraag.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import type { JeugdaanvraagMetToewijzing, Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-041 Behandelen (docs/context/jeugd/regels.md): de jeugdconsulent ziet en behandelt alleen de aanvragen die nu aan hem
// zijn toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke
// weigering op een nummer is "bestaat niet", met één auditregel: ook voor een medewerker met alleen een Wmo-rol, een
// beheerder of een andere gemeente (V-J21, V-J23).

const DOEL = BEOORDELEN;
export interface JeugdwerkRegel {
  readonly id: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: string;
  readonly beslissing: Beslissing;
  readonly stand: Jeugdstand;
  /** Wat er voor de consulent openstaat, afgeleid (R-039, R-040). */
  readonly taken: readonly Jeugdtaak[];
}

/** Een vastgelegde uitkomst over de andere ouder; de nieuwste geldt. */
export interface VastgelegdeUitkomst extends UitkomstOverDeAndereOuder {
  /** ISO-tijdstip van vastleggen. */
  readonly vastgelegdOp: string;
}

export interface JeugdzaakVoorDeConsulent extends JeugdwerkRegel {
  readonly hulpvraag: string;
  readonly kind: { readonly naam: string; readonly leeftijd: number | null };
  readonly aanvrager: { readonly naam: string };
  /** Wat de bron het laatst over de aanvrager zei, bij een handeling van die ouder; null als ze nog nooit antwoordde. */
  readonly gezag: { readonly antwoord: Bronantwoord; readonly op: string } | null;
  readonly andereOuder: {
    /** Is er voor het besluit een uitkomst nodig (R-040)? */
    readonly nodig: boolean;
    /** Waarom er nu niet kan worden vastgesteld, of null. */
    readonly houdtTegen: RedenAndereOuder | null;
    /** De nieuwste eerst. */
    readonly uitkomsten: readonly VastgelegdeUitkomst[];
  };
  readonly blokkade: Blokkade | null;
}

/** Vaste velden, ook genest (ADR-0024 P6): een test bewaakt dat er geen veld bij komt. Nooit een BSN. */
export const JEUGDWERK_VELDEN = [
  'id',
  'datumVanOntvangst',
  'voorziening',
  'beslissing',
  'stand',
  'taken',
] as const satisfies readonly (keyof JeugdwerkRegel)[];
export const JEUGDZAAK_VELDEN = [
  ...JEUGDWERK_VELDEN,
  'hulpvraag',
  'kind',
  'aanvrager',
  'gezag',
  'andereOuder',
  'blokkade',
] as const satisfies readonly (keyof JeugdzaakVoorDeConsulent)[];

type Zaakdeel = Omit<JeugdzaakVoorDeConsulent, 'hulpvraag'>;

/** Wat er bij een aanvraag is vastgelegd, en wat daaruit volgt. */
async function stelSamen(
  opslag: Jeugdwerkopslag,
  aanvraag: JeugdaanvraagMetToewijzing,
  vandaag: Kalenderdatum,
): Promise<Zaakdeel> {
  const paar = { ouder: aanvraag.aanvrager, jeugdige: aanvraag.jeugdige };
  const [kind, ouder] = [await opslag.wieIs(paar.jeugdige), await opslag.wieIs(paar.ouder)];
  const leeftijd = kind?.geboortedatum ? leeftijdOp(kalenderdatum(kind.geboortedatum), vandaag) : null;
  const gezag = (await opslag.laatsteAntwoordOverGezag(paar)) ?? null;
  const nodig = gezag !== null && andereOuderNodig(gezag.antwoord);
  const uitkomsten = [...(await opslag.uitkomstenAndereOuder(aanvraag.id))].sort((a, b) => b.nummer - a.nummer);
  const laatsteUitkomst = uitkomsten[0]?.uitkomst;
  return {
    id: aanvraag.id,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    voorziening: JEUGDVOORZIENINGEN.find((v) => v.id === aanvraag.voorziening)?.naam ?? aanvraag.voorziening,
    beslissing: beslissingVoor(aanvraag.datumVanOntvangst),
    stand: standVan(aanvraag.toewijzing),
    taken: openTaken({ andereOuderNodig: nodig, laatsteUitkomst, leeftijd }),
    kind: { naam: naam(kind), leeftijd },
    aanvrager: { naam: naam(ouder) },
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
  };
}

const alsRegel = ({ id, datumVanOntvangst, voorziening, beslissing, stand, taken }: Zaakdeel): JeugdwerkRegel => ({
  id,
  datumVanOntvangst,
  voorziening,
  beslissing,
  stand,
  taken,
});

const naam = (p: { readonly voornamen: string | null; readonly achternaam: string | null } | null): string =>
  [p?.voornamen, p?.achternaam].filter((deel) => deel).join(' ');

export class JeugdzakenBehandelen {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen aanvragen, wat het eerst besloten moet zijn bovenaan; een auditregel per aanvraag. */
  async werkvoorraad(consulent: Jeugdmedewerker): Promise<JeugdwerkRegel[]> {
    if (!heeftDoel(consulent, 'jeugdconsulent', DOEL)) throw new GeenJeugdrol();
    return this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const vandaag = this.#vandaag();
      const regels: JeugdwerkRegel[] = [];
      for (const aanvraag of await opslag.aanvragenBij(consulent.id)) {
        regels.push(alsRegel(await stelSamen(opslag, aanvraag, vandaag)));
      }
      regels.sort(opBeslisdatum);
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
      return { ...(await stelSamen(opslag, aanvraag, this.#vandaag())), hulpvraag: aanvraag.hulpvraag };
    });
    if (zaak === undefined) throw new JeugdaanvraagNietGevonden();
    return zaak;
  }

  /** Bewust oppakken. Nog een keer verandert niets en geeft geen auditregel, zoals bij de Wmo (R-004, S4). */
  async pakOp(consulent: Jeugdmedewerker, id: string): Promise<{ readonly id: string; readonly stand: Jeugdstand }> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, id, DOEL);
    const gelukt = await metAuditBijBezet(
      () =>
        this.transacties.binnen(consulent.gemeente, async (opslag) => {
          await opslag.vergrendelAanvraag(id);
          const toewijzing = (await eigenAanvraag(opslag, consulent, id))?.toewijzing;
          if (!toewijzing) {
            await opslag.schrijfAudit(regel('oppakken geweigerd'));
            return false;
          }
          if (!toewijzing.opgepakt) {
            await opslag.voegOppakkingToe(id, toewijzing.nummer, this.nu());
            await opslag.schrijfAudit(regel('oppakken'));
          }
          return true;
        }),
      auditInNieuweTransactie(this.transacties, consulent.gemeente, regel('oppakken bezet')),
    );
    if (!gelukt) throw new JeugdaanvraagNietGevonden();
    return { id, stand: 'in behandeling' };
  }

  #vandaag(): Kalenderdatum {
    return kalenderdatum(dagInNederland(this.nu()));
  }
}
