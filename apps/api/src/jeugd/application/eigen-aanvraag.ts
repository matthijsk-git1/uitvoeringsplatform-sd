import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { HuidigeToewijzing } from '../domain/toewijzen.js';
import {
  auditregelVanMedewerker,
  heeftDoel,
  JEUGDAANVRAAG,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import {
  isVanEenOuder,
  type JeugdaanvraagMetToewijzing,
  type Jeugdwerkopslag,
  type Jeugdwerktransacties,
  type VanEenOuder,
} from './jeugdwerkopslag.js';

// R-041 Wat een jeugdconsulent aan een aanvraag mag doen (docs/context/jeugd/regels.md): alleen als ze nu aan hem is toegewezen,
// getoetst onder de lock en in dezelfde transactie als het werk (LES-0015). Wordt de zaak intussen herverdeeld, dan is er niets
// opgeslagen en is ze voor hem weg (V-J11).

export const BEOORDELEN: Doel = 'jeugdhulp beoordelen';

export type EigenAanvraag = JeugdaanvraagMetToewijzing & { readonly toewijzing: HuidigeToewijzing };

/** De aanvraag als deze medewerker haar nu mag behandelen: rol, doel én toewijzing. */
export async function eigenAanvraag(
  opslag: Pick<Jeugdwerkopslag, 'aanvraag'>,
  consulent: Jeugdmedewerker,
  id: string,
): Promise<EigenAanvraag | undefined> {
  if (!heeftDoel(consulent, 'jeugdconsulent', BEOORDELEN)) return undefined;
  const aanvraag = await opslag.aanvraag(id);
  if (!aanvraag?.toewijzing || aanvraag.toewijzing.consulent !== consulent.id) return undefined;
  return { ...aanvraag, toewijzing: aanvraag.toewijzing };
}

/** De invoer klopt niet: 422 met een vaste reden, zonder gegevens van de aanvraag. */
export class JeugdinvoerGeweigerd extends Error {
  constructor(readonly reden: string) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'JeugdinvoerGeweigerd';
  }
}

/** De aanvraag is niet in de stand die deze handeling vraagt: 409 met een vaste reden; er is niets gewijzigd. */
export class JeugdstandPastNiet extends Error {
  constructor(readonly reden: string) {
    super(`Dit kan nu niet: ${reden}`);
    this.name = 'JeugdstandPastNiet';
  }
}

/**
 * [P] Aan een gesloten dossier verandert niets meer (R-046), behalve wat de ouder nog kan zien en een antwoord van de aanbieder dat te
 * laat kwam. De brief die een intrekking, een doorsturing of een sluiting bevestigt, bestaat pas als het dossier dicht is (R-049, R-095,
 * R-096). En een zaak die zonder besluit dicht is, kan weer open.
 */
const OOK_NA_SLUITEN: readonly string[] = [
  'blokkeren',
  'blokkade opheffen',
  'taak afhandelen',
  'intrekkingsbrief openen',
  'eindebrief openen',
  'zaak heropenen',
];

/**
 * De aanvraag als deze consulent er nu aan mag werken, of waarom niet. [P] Eerst bewust oppakken (R-041): zo staat vast wie
 * de zaak behandelt voordat er iets wordt vastgelegd.
 */
export async function teBehandelen(
  opslag: Pick<Jeugdwerkopslag, 'aanvraag'>,
  consulent: Jeugdmedewerker,
  id: string,
  handeling: string,
): Promise<{ readonly aanvraag: EigenAanvraag } | { readonly weigering: Error }> {
  const aanvraag = await eigenAanvraag(opslag, consulent, id);
  if (aanvraag === undefined) return { weigering: new JeugdaanvraagNietGevonden() };
  // Een gesloten dossier behandelt niemand meer: daar hoeft het oppakken niet voor.
  if (aanvraag.geslotenOp !== null) {
    return OOK_NA_SLUITEN.includes(handeling)
      ? { aanvraag }
      : { weigering: new JeugdstandPastNiet('dossier gesloten') };
  }
  return aanvraag.toewijzing.opgepakt ? { aanvraag } : { weigering: new JeugdstandPastNiet('nog niet opgepakt') };
}

/** Wat het werk opleverde, of waarom het niet mag. Een weigering slaat niets op behalve haar auditregel. */
export type Werkuitkomst<T> = ({ readonly klaar: T } | { readonly weigering: Error }) & {
  /** Waar de auditregel over gaat; anders de aanvraag. */
  readonly object?: Pick<AuditRegel, 'objecttype' | 'objectId'>;
};

/**
 * Eén schrijvende handeling op een aanvraag die van deze consulent is en die hij heeft opgepakt. Precies één auditregel: de
 * handeling, "<handeling> geweigerd" of "<handeling> bezet".
 */
export async function werkAanEigenAanvraag<T>(
  transacties: Jeugdwerktransacties,
  consulent: Jeugdmedewerker,
  id: string,
  handeling: string,
  werk: (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag) => Promise<Werkuitkomst<T>>,
  objecttype: string = JEUGDAANVRAAG,
): Promise<T> {
  const regel = (h: string): AuditRegel => auditregelVanMedewerker(consulent, h, id, BEOORDELEN, objecttype);
  const uitkomst = await metAuditBijBezet(
    () =>
      transacties.binnen(consulent.gemeente, async (opslag): Promise<Werkuitkomst<T>> => {
        await opslag.vergrendelAanvraag(id);
        const mag = await teBehandelen(opslag, consulent, id, handeling);
        const gedaan: Werkuitkomst<T> = 'weigering' in mag ? mag : await werk(opslag, mag.aanvraag);
        await opslag.schrijfAudit({
          ...regel('klaar' in gedaan ? handeling : `${handeling} geweigerd`),
          ...gedaan.object,
        });
        return gedaan;
      }),
    auditInNieuweTransactie(transacties, consulent.gemeente, regel(`${handeling} bezet`)),
  );
  if ('weigering' in uitkomst) throw uitkomst.weigering;
  return uitkomst.klaar;
}

/** R-111: na een verwijzing is er geen aanvraag van een ouder, dus ook niets om in te trekken, aan te vullen, door te sturen of uit te stellen. */
export const GEEN_AANVRAAG_VAN_EEN_OUDER = 'geen aanvraag van een ouder';

export type EigenAanvraagVanOuder = VanEenOuder<EigenAanvraag>;

/** Alleen voor een zaak die een ouder begon; bij een andere zaak een weigering. */
export const alleenVanEenOuder =
  <T>(werk: (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraagVanOuder) => Promise<Werkuitkomst<T>>) =>
  async (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag): Promise<Werkuitkomst<T>> =>
    isVanEenOuder(aanvraag)
      ? werk(opslag, aanvraag)
      : { weigering: new JeugdstandPastNiet(GEEN_AANVRAAG_VAN_EEN_OUDER) };

/** Zoals `werkAanEigenAanvraag`, voor wat alleen kan met de ouder die aanvroeg. */
export const werkAanAanvraagVanOuder = <T>(
  transacties: Jeugdwerktransacties,
  consulent: Jeugdmedewerker,
  id: string,
  handeling: string,
  werk: (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraagVanOuder) => Promise<Werkuitkomst<T>>,
  objecttype: string = JEUGDAANVRAAG,
): Promise<T> => werkAanEigenAanvraag(transacties, consulent, id, handeling, alleenVanEenOuder(werk), objecttype);
