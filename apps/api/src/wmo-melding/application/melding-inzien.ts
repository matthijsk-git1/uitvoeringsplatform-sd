import type { Doel } from '../domain/doel.js';
import type { Kalenderdatum } from '../domain/kalenderdatum.js';
import { type AuditSchrijver, type MeldingenLezer, type Medewerker, magBehandelen } from './poorten.js';
import { regelVoor, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

/**
 * Bestaat niet in de eigen gemeente, is niet aan jou toegewezen, of je hebt de rol niet: hetzelfde
 * antwoord (ADR-0015, ADR-0020).
 */
export class MeldingNietGevonden extends Error {
  constructor() {
    super('Melding niet gevonden');
    this.name = 'MeldingNietGevonden';
  }
}

const DOEL: Doel = 'onderzoek';

/** Eén melding inzien: alleen met de rol consulent en als die melding aan jou is toegewezen. Elke poging wordt geaudit. */
export class MeldingInzien {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async inzien(
    medewerker: Medewerker,
    id: string,
    peildatum: Kalenderdatum = this.vandaag(),
  ): Promise<WerkvoorraadRegel> {
    const melding = await this.lezer.haal(medewerker.gemeente, id);
    const toegestaan = magBehandelen(medewerker, melding, DOEL);

    await this.audit.schrijf(medewerker.gemeente, {
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling: toegestaan ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });

    if (!toegestaan) throw new MeldingNietGevonden();
    return regelVoor(melding, peildatum);
  }
}
