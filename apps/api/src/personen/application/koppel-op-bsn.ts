import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { beslisKoppeling, type Bsn, type Koppelgrond } from '../domain/koppelen.js';
import type { Brp } from './brp.js';
import { BsnBestaatAl, type Herkomstsoort, type Personenopslag } from './personenopslag.js';

// R-006 Koppelen van een persoon met een BSN (docs/context/wmo-melding/regels.md); ADR-0024 P4, ADR-0025. Voor elk domein
// hetzelfde (ADR-0042): een persoon hoort bij de gemeente, niet bij een domein. Wat de persoon in een zaak is, legt het
// domein zelf vast. De systeemactor koppelt, zonder gebruikerstoken (besluit K1). Auditregels met objecttype `persoon`
// (K3, K4); het BSN komt nooit in een auditregel, URL of log.

/** De vaste systeemactor (ADR-0025, 4): alleen `persoon koppelen`. */
export const SYSTEEMACTOR = { id: 'koppelen', rollen: ['systeem'] } as const;

export const KOPPELDOEL: Doel = 'persoon koppelen';

export const koppelregel = (handeling: string, persoon: string): AuditRegel => ({
  actor: SYSTEEMACTOR.id,
  actortype: 'systeem',
  handeling,
  objecttype: 'persoon',
  objectId: persoon,
  doel: KOPPELDOEL,
});

/** Een BSN uit DigiD, van de gezagsbron (de BRP), of opgegeven door iemand (invoer). */
export interface OntvangenBsn {
  readonly bsn: Bsn;
  readonly herkomst: Herkomstsoort;
}

export interface GekoppeldePersoon {
  readonly persoon: string;
  readonly nieuw: boolean;
  /** Waarop de koppeling rust, en waar het BSN vandaan kwam; het domein legt dit vast bij de betrokkenheid. */
  readonly grond: Koppelgrond;
  readonly koppelherkomst: string;
}

/** Een opgegeven BSN dat de BRP niet kent: niet gebruiken alsof het geverifieerd is (RG10). [Q] Verdere route open. */
export class BsnNietBevestigd extends Error {
  constructor() {
    super('Het opgegeven BSN is niet bevestigd door de BRP');
    this.name = 'BsnNietBevestigd';
  }
}

/** Wat het koppelen in de lopende transactie nodig heeft. */
export interface Koppelopslag {
  readonly personen: Personenopslag;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

/** Zoekt binnen een lopende transactie de persoon met dit BSN, of maakt hem aan met de gegevens uit de BRP. */
export async function koppelOpBsn(
  { brp, nieuwId }: { readonly brp: Brp; readonly nieuwId: () => string },
  gemeente: GemeenteId,
  opslag: Koppelopslag,
  ontvangen: OntvangenBsn,
): Promise<GekoppeldePersoon> {
  const herkomst = async (soort: Herkomstsoort): Promise<string> => {
    const id = nieuwId();
    await opslag.personen.voegHerkomstToe(id, soort);
    return id;
  };
  const beslissing = beslisKoppeling({ soort: 'bsn', bsn: ontvangen.bsn }, await opslag.personen.metBsn(ontvangen.bsn));
  if (beslissing.uitkomst === 'bestaande persoon') {
    const koppelherkomst = await herkomst(ontvangen.herkomst);
    await opslag.schrijfAudit(koppelregel('koppelen', beslissing.persoon));
    return { persoon: beslissing.persoon, nieuw: false, grond: beslissing.grond, koppelherkomst };
  }

  const gegevens = await brp.bevraag(gemeente, ontvangen.bsn);
  if (gegevens === undefined) {
    if (ontvangen.herkomst === 'invoer') throw new BsnNietBevestigd();
    // Een BSN uit DigiD of van de gezagsbron dat de BRP niet kent, is een fout in de koppeling met de bronnen.
    throw new Error(`BSN uit ${ontvangen.herkomst === 'digid' ? 'DigiD' : 'de BRP'} onbekend bij de BRP`);
  }
  const persoon = nieuwId();
  const koppelherkomst = await herkomst(ontvangen.herkomst);
  const brpHerkomst = ontvangen.herkomst === 'brp' ? koppelherkomst : await herkomst('brp');
  await opslag.schrijfAudit(koppelregel('raadplegen', persoon));
  await opslag.personen.voegToe({
    id: persoon,
    bsn: ontvangen.bsn,
    // Opgegeven door een melder namens en bevestigd door de BRP: de BRP is de herkomst (P4).
    bsnHerkomst: ontvangen.herkomst === 'digid' ? koppelherkomst : brpHerkomst,
    // Veld voor veld: wat een adapter verder meegeeft, komt niet in de persoon.
    voornamen: gegevens.voornamen,
    achternaam: gegevens.achternaam,
    geboortedatum: gegevens.geboortedatum,
    straat: gegevens.straat,
    huisnummer: gegevens.huisnummer,
    postcode: gegevens.postcode,
    woonplaats: gegevens.woonplaats,
    gegevensHerkomst: brpHerkomst,
  });
  await opslag.schrijfAudit(koppelregel('persoon aanmaken', persoon));
  await opslag.schrijfAudit(koppelregel('koppelen', persoon));
  return { persoon, nieuw: true, grond: beslissing.grond, koppelherkomst };
}

/** Maakte een ander tegelijk dezelfde persoon aan, dan vindt een tweede poging die (RG2 van R-006). `werk` is één transactie. */
export async function metTweedePoging<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    if (!(fout instanceof BsnBestaatAl)) throw fout;
    return werk();
  }
}
