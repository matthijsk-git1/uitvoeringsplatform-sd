import type { Kalenderdatum } from '../domain/kalenderdatum.js';
import type { AuditSchrijver, Consulent, MeldingenLezer } from './poorten.js';
import { regelVoor, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

/** Bestaat niet in de eigen gemeente, of is niet aan jou toegewezen: hetzelfde antwoord (ADR-0015). */
export class MeldingNietGevonden extends Error {
  constructor() {
    super('Melding niet gevonden');
    this.name = 'MeldingNietGevonden';
  }
}

const DOEL = 'melding inzien';

/** Eén melding inzien: alleen als die aan de consulent is toegewezen. Elke poging wordt geaudit. */
export class MeldingInzien {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async inzien(
    consulent: Consulent,
    id: string,
    peildatum: Kalenderdatum = this.vandaag(),
  ): Promise<WerkvoorraadRegel> {
    const melding = await this.lezer.haal(consulent.gemeente, id);
    const toegestaan = melding !== undefined && melding.toegewezenAan === consulent.id;

    await this.audit.schrijf(consulent.gemeente, {
      actor: consulent.id,
      handeling: toegestaan ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });

    if (!toegestaan) throw new MeldingNietGevonden();
    return regelVoor(melding, peildatum);
  }
}
