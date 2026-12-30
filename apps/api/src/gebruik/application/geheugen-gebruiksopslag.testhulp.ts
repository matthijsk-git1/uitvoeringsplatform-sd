import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Teller } from '../domain/gebruik.js';
import type { Gebruiksopslag } from './gebruik-tellen.js';

/** De tellers in het geheugen, met `week soort onderwerp bij` als sleutel. */
export class GeheugenGebruiksopslag implements Gebruiksopslag {
  tellers: Record<string, number> = {};

  constructor(
    private readonly stand: {
      readonly aan: boolean;
      readonly medewerkers: Readonly<Partial<Record<RolInTeam, number>>>;
    },
  ) {}

  staatAan(): Promise<boolean> {
    return Promise.resolve(this.stand.aan);
  }

  medewerkersMet(_g: GemeenteId, rol: RolInTeam): Promise<number> {
    return Promise.resolve(this.stand.medewerkers[rol] ?? 0);
  }

  telOp(_gemeente: GemeenteId, { soort, onderwerp, bij }: Teller, week: Kalenderdatum, vanaf: Kalenderdatum) {
    const sleutel = `${week} ${soort} ${onderwerp} ${bij}`;
    this.tellers[sleutel] = (this.tellers[sleutel] ?? 0) + 1;
    this.tellers = Object.fromEntries(Object.entries(this.tellers).filter(([s]) => s.slice(0, 10) >= vanaf));
    return Promise.resolve();
  }
}
