import type { Kalenderdatum } from '../domain/kalenderdatum.js';
import { inWerkvoorraad } from '../domain/status.js';
import type { AuditSchrijver, Consulent, MeldingenLezer } from './poorten.js';
import { regelVoor, sorteer, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

export interface Werkvoorraad {
  readonly peildatum: Kalenderdatum;
  readonly meldingen: readonly WerkvoorraadRegel[];
}

/**
 * De werkvoorraad van een consulent: alleen de aan hem of haar toegewezen meldingen die niet
 * zijn afgerond (R-004), in de eigen gemeente, gesorteerd volgens R-003. Elke getoonde melding geeft een auditregel (ADR-0015).
 */
export class WerkvoorraadBekijken {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async voor(consulent: Consulent, peildatum: Kalenderdatum = this.vandaag()): Promise<Werkvoorraad> {
    const meldingen = await this.lezer.toegewezenAan(consulent.gemeente, consulent.id);
    const regels = sorteer(
      meldingen.filter((melding) => inWerkvoorraad(melding.status)).map((melding) => regelVoor(melding, peildatum)),
    );
    for (const regel of regels) {
      await this.audit.schrijf(consulent.gemeente, {
        actor: consulent.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: regel.id,
        doel: 'onderzoek',
      });
    }
    return { peildatum, meldingen: regels };
  }
}
