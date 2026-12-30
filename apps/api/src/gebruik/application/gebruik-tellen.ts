import type { Gebruiker } from '../../authenticatie/token-controle.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Log } from '../../log/log.js';
import {
  bewaardVanaf,
  type Gebeurtenis,
  magTellen,
  SCHERMEN,
  type Teller,
  tellerVan,
  weekVan,
} from '../domain/gebruik.js';

// R-087 Tellen of schermen en formulieren gebruikt worden (ADR-0054). Van de gebruiker gaan alleen de gemeente en de rollen mee: het ID komt niet in de
// opslag, niet in de log en niet in de audit. Een auditregel zou juist vastleggen wie wanneer wat deed, en een teller is geen persoonsgegeven dat iemand
// raadpleegt of wijzigt.

export interface Gebruiksopslag {
  /** Of de gemeente het tellen aanzette. */
  staatAan(gemeente: GemeenteId): Promise<boolean>;
  /** Hoeveel medewerkers met deze rol in een team zitten en ooit inlogden; elke medewerker één keer. */
  medewerkersMet(gemeente: GemeenteId, rol: RolInTeam): Promise<number>;
  /** Eén erbij in deze week, en weg met de tellers van vóór `bewaardVanaf`. Niets als de gemeente het tellen intussen uitzette. */
  telOp(gemeente: GemeenteId, teller: Teller, week: Kalenderdatum, bewaardVanaf: Kalenderdatum): Promise<void>;
}

/** Bewust zonder het ID: wat hier niet binnenkomt, kan ook nergens heen. */
type Gemeenterollen = Pick<Gebruiker, 'gemeente' | 'rollen'>;

const TELROLLEN = Object.keys(SCHERMEN) as RolInTeam[];

export class GebruikTellen {
  constructor(
    private readonly opslag: Gebruiksopslag,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly logboek: Pick<Log, 'fout'>,
  ) {}

  /** Of de werkplek iets hoeft te sturen. Zo niet, dan stuurt ze niets. Lukt het nakijken niet, dan ook niet. */
  async stand({ gemeente, rollen }: Gemeenterollen): Promise<{ readonly tellen: boolean }> {
    try {
      for (const rol of TELROLLEN) {
        if (rollen.includes(rol) && (await this.telt(gemeente, rol))) return { tellen: true };
      }
    } catch (fout) {
      this.logboek.fout(gemeente, 'nakijken of gebruik telt mislukt', fout);
    }
    return { tellen: false };
  }

  /**
   * Telt één gebeurtenis, of doet niets: als het uit staat, als te weinig medewerkers de rol hebben, of als de gebruiker die rol niet heeft. De werkplek
   * hoort niet welke van de drie het was. Een teller die hapert, houdt het werk nooit tegen.
   */
  async tel({ gemeente, rollen }: Gemeenterollen, gebeurtenis: Gebeurtenis): Promise<void> {
    const gevonden = tellerVan(gebeurtenis);
    if (gevonden === null || !rollen.includes(gevonden.rol)) return;
    try {
      if (!(await this.telt(gemeente, gevonden.rol))) return;
      const vandaag = dagInNederland(this.nu());
      await this.opslag.telOp(gemeente, gevonden.teller, weekVan(vandaag), bewaardVanaf(vandaag));
    } catch (fout) {
      this.logboek.fout(gemeente, 'gebruik tellen mislukt', fout);
    }
  }

  private async telt(gemeente: GemeenteId, rol: RolInTeam): Promise<boolean> {
    // Eerst of het aan staat: staat het uit, dan is er verder niets te vragen.
    if (!(await this.opslag.staatAan(gemeente))) return false;
    return magTellen(true, await this.opslag.medewerkersMet(gemeente, rol));
  }
}
