import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../domain/leeftijd.js';
import { type Jeugdstand, opBeslisdatum, standVan } from '../domain/toewijzen.js';
import { JEUGDVOORZIENINGEN } from '../domain/voorziening.js';
import { type Beslissing, beslissingVoor } from './beslissing.js';
import type { JeugdaanvraagMetToewijzing, Jeugdwerkopslag, Jeugdwerktransacties } from './jeugdwerkopslag.js';

// R-041 Behandelen (docs/context/jeugd/regels.md): de jeugdconsulent ziet en behandelt alleen de aanvragen die nu aan hem
// zijn toegewezen. Rol, doel en toewijzing samen, bij elk verzoek opnieuw en in dezelfde transactie als het werk. Elke
// weigering op een nummer is "bestaat niet", met één auditregel: ook voor een medewerker met alleen een Wmo-rol, een
// beheerder of een andere gemeente (V-J21, V-J23).

const DOEL: Doel = 'jeugdhulp beoordelen';
export const JEUGDAANVRAAG = 'jeugdaanvraag';

/** Wie de API aanroept: het interne ID uit het token, de gemeente uit de issuer en de rollen (ADR-0014). */
export interface Jeugdmedewerker {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
}

/** Bestaat niet, is niet aan jou toegewezen, of je hebt de rol niet: hetzelfde antwoord. */
export class JeugdaanvraagNietGevonden extends Error {
  constructor() {
    super('Aanvraag niet gevonden');
    this.name = 'JeugdaanvraagNietGevonden';
  }
}

/** Een lijst zonder de rol die erbij hoort; de route weigert dan al met 403, zonder auditregel. */
export class GeenJeugdrol extends Error {
  constructor() {
    super('Geen rol van Jeugd');
    this.name = 'GeenJeugdrol';
  }
}

export interface JeugdwerkRegel {
  readonly id: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly voorziening: string;
  readonly beslissing: Beslissing;
  readonly stand: Jeugdstand;
}

export interface JeugdzaakVoorDeConsulent extends JeugdwerkRegel {
  readonly hulpvraag: string;
  readonly kind: { readonly naam: string; readonly leeftijd: number | null };
  readonly aanvrager: { readonly naam: string };
}

/** Vaste velden, ook genest (ADR-0024 P6): een test bewaakt dat er geen veld bij komt. Nooit een BSN. */
export const JEUGDWERK_VELDEN = [
  'id',
  'datumVanOntvangst',
  'voorziening',
  'beslissing',
  'stand',
] as const satisfies readonly (keyof JeugdwerkRegel)[];
export const JEUGDZAAK_VELDEN = [
  ...JEUGDWERK_VELDEN,
  'hulpvraag',
  'kind',
  'aanvrager',
] as const satisfies readonly (keyof JeugdzaakVoorDeConsulent)[];

export function heeftDoel(medewerker: Jeugdmedewerker, rol: string, doel: Doel): boolean {
  return medewerker.rollen.includes(rol) && toetsDoel(medewerker.rollen, doel).toegestaan;
}

/** De auditregel van een medewerker van Jeugd: alleen interne ID's. */
export function auditregelVanMedewerker(
  medewerker: Jeugdmedewerker,
  handeling: string,
  objectId: string,
  doel: Doel,
  objecttype: string = JEUGDAANVRAAG,
): AuditRegel {
  return { actor: medewerker.id, actortype: 'medewerker', handeling, objecttype, objectId, doel };
}

function regelVan(aanvraag: JeugdaanvraagMetToewijzing): JeugdwerkRegel {
  return {
    id: aanvraag.id,
    datumVanOntvangst: aanvraag.datumVanOntvangst,
    voorziening: JEUGDVOORZIENINGEN.find((v) => v.id === aanvraag.voorziening)?.naam ?? aanvraag.voorziening,
    beslissing: beslissingVoor(aanvraag.datumVanOntvangst),
    stand: standVan(aanvraag.toewijzing),
  };
}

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
      const regels = (await opslag.aanvragenBij(consulent.id)).map(regelVan).sort(opBeslisdatum);
      for (const { id } of regels) {
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, 'raadplegen', id, DOEL));
      }
      return regels;
    });
  }

  /** Eén aanvraag met de inhoud. Openen is geen oppakken. */
  async inzien(consulent: Jeugdmedewerker, id: string): Promise<JeugdzaakVoorDeConsulent> {
    const zaak = await this.transacties.binnen(consulent.gemeente, async (opslag) => {
      const aanvraag = await this.#eigen(opslag, consulent, id);
      const handeling = aanvraag === undefined ? 'raadplegen geweigerd' : 'raadplegen';
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, DOEL));
      if (aanvraag === undefined) return undefined;
      const kind = await opslag.wieIs(aanvraag.jeugdige);
      const vandaag = kalenderdatum(dagInNederland(this.nu()));
      return {
        ...regelVan(aanvraag),
        hulpvraag: aanvraag.hulpvraag,
        kind: {
          naam: naam(kind),
          leeftijd: kind?.geboortedatum ? leeftijdOp(kalenderdatum(kind.geboortedatum), vandaag) : null,
        },
        aanvrager: { naam: naam(await opslag.wieIs(aanvraag.aanvrager)) },
      };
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
          const toewijzing = (await this.#eigen(opslag, consulent, id))?.toewijzing;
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

  /** De aanvraag als deze medewerker haar nu mag behandelen: rol, doel én toewijzing. */
  async #eigen(
    opslag: Jeugdwerkopslag,
    consulent: Jeugdmedewerker,
    id: string,
  ): Promise<JeugdaanvraagMetToewijzing | undefined> {
    if (!heeftDoel(consulent, 'jeugdconsulent', DOEL)) return undefined;
    const aanvraag = await opslag.aanvraag(id);
    return aanvraag?.toewijzing?.consulent === consulent.id ? aanvraag : undefined;
  }
}
