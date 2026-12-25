import type { AuditRegel } from '../../audit/audittrail.js';
import { actorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { type Kennisgevingvoorkeur, toetsVoorkeur } from '../domain/voorkeur.js';

// R-021 Het e-mailadres bij de eerste melding of aanvraag (docs/context/wmo-melding/regels.md; ADR-0031, aanvulling
// 2026-12-25). Het adres komt er in dezelfde transactie bij als de melding of de aanvraag, dus nooit bij iemand zonder zaak.

/** Het adres heeft geen geldige vorm. De fout noemt het adres nooit. */
export class OngeldigEmailadres extends Error {
  readonly reden = 'geen geldig e-mailadres';
  constructor() {
    super('Het e-mailadres is niet geldig');
    this.name = 'OngeldigEmailadres';
  }
}

/**
 * Het adres zoals het bewaard wordt, of undefined als de inwoner er geen opgaf. Zonder instemming met berichten in het portaal
 * (B-007 art. 2:8) komt er ook geen mail; de grens weigert die combinatie al.
 */
export function opgegevenAdres(
  emailadres: string | undefined,
  instemmingPortaal: boolean,
): string | undefined | OngeldigEmailadres {
  if (emailadres === undefined) return undefined;
  if (!instemmingPortaal) throw new Error('Een e-mailadres vraagt instemming met berichten in het portaal');
  const toets = toetsVoorkeur({ adres: emailadres, wilKennisgeving: true });
  return toets.geldig && toets.voorkeur.adres !== null ? toets.voorkeur.adres : new OngeldigEmailadres();
}

/** Wat een domein nodig heeft om de eerste voorkeur vast te leggen, binnen zijn eigen transactie. */
export interface Voorkeuropslag {
  /** De laatste voorkeur van deze persoon, of undefined als die er nooit een instelde. */
  voorkeur(persoon: string): Promise<Kennisgevingvoorkeur | undefined>;
  /** Tot het einde van de transactie legt niemand anders voor deze persoon een voorkeur vast. */
  vergrendelVoorkeur(persoon: string): Promise<void>;
  voegVoorkeurToe(persoon: string, voorkeur: Kennisgevingvoorkeur, tijdstip: string): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/**
 * Legt het adres vast als eerste voorkeur, met een eigen auditregel zonder het adres. Koos de inwoner al eerder, ook als dat
 * "geen e-mail" was, dan blijft die keuze gelden; daarom eerst de lock en dan pas kijken. Het tijdstip is dat van ontvangst: daaraan herkent een herhaling welk adres
 * bij de inzending hoorde (ADR-0046).
 */
export async function legEersteVoorkeurVast(
  opslag: Voorkeuropslag,
  inwoner: Inwoner,
  persoon: string,
  adres: string | undefined,
  tijdstip: string,
): Promise<void> {
  if (adres === undefined) return;
  await opslag.vergrendelVoorkeur(persoon);
  if ((await opslag.voorkeur(persoon)) !== undefined) return;
  await opslag.voegVoorkeurToe(persoon, { adres, wilKennisgeving: true }, tijdstip);
  await opslag.schrijfAudit({
    ...actorVanInwoner(inwoner, persoon),
    handeling: 'kennisgeving instellen',
    objecttype: 'kennisgeving',
    objectId: persoon,
    doel: 'eigen zaak volgen',
  });
}

/**
 * Hoort dit adres bij dezelfde inzending (ADR-0046)? `eerder` is het adres dat toen is vastgelegd. Bleef er een eerdere keuze gelden,
 * dan is er niets vastgelegd en verandert een adres ook nu niets: dan telt het niet mee, zodat een herhaling het eerste antwoord krijgt.
 */
export async function pastAdresBijInzending(
  opslag: Pick<Voorkeuropslag, 'voorkeur'>,
  persoon: string,
  eerder: string | undefined,
  adres: string | undefined,
): Promise<boolean> {
  return eerder === adres || (eerder === undefined && (await opslag.voorkeur(persoon)) !== undefined);
}
