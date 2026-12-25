import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { Afwezigheidopslag, Afwezigheidtransacties, AfwezigheidVanConsulent } from './afwezigheid-bijhouden.js';
import type { GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';

/** Afwezigheid in het geheugen, naast het verdelen: wat hier is vastgelegd, ziet het verdelen. Schrijven zonder lock faalt (LES-0015). */
export class GeheugenAfwezigheid implements Afwezigheidtransacties {
  perioden: AfwezigheidVanConsulent[] = [];
  /** De lock op elke medewerker blijft bezet. */
  bezet = false;
  /** Wat een ander deed terwijl deze transactie op de lock van de medewerker wachtte. */
  bijVergrendelen: () => void = () => {};
  /** Hetzelfde, bij de lock van het team. */
  bijVergrendelenTeam: () => void = () => {};
  #laatste = 0;

  constructor(private readonly verdelen: GeheugenVerdeelopslag) {}

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Afwezigheidopslag) => Promise<T>): Promise<T> {
    const sloten = new Set<string>();
    const eis = (medewerker: string | undefined) => {
      if (medewerker === undefined || !sloten.has(medewerker))
        throw new Error('schrijven zonder lock op de medewerker');
    };
    const vind = (id: string) => this.perioden.find((p) => p.id === id);
    const bewaar = (perioden: AfwezigheidVanConsulent[]) => {
      this.perioden = perioden;
      this.verdelen.afwezigheden = perioden;
    };
    return werk({
      vergrendelTeam: async (team) => {
        if (this.verdelen.bezet.has(team)) throw new MeldingBezet();
        if (sloten.size > 0) throw new Error('eerst het team, dan de medewerker: anders wachten twee op elkaar');
        this.bijVergrendelenTeam();
      },
      vergrendelMedewerker: async (medewerker) => {
        if (this.bezet) throw new MeldingBezet();
        sloten.add(medewerker);
        this.bijVergrendelen();
      },
      teamrollenVan: async (team, medewerker) =>
        this.verdelen.teamleden.filter((l) => l.team === team && l.medewerker === medewerker).map((l) => l.rol),
      consulentenIn: async (team) =>
        this.verdelen.teamleden.filter((l) => l.team === team && l.rol === 'consulent').map((l) => l.medewerker),
      afwezighedenVan: async (medewerkers) =>
        this.perioden
          .filter((p) => medewerkers.includes(p.medewerker))
          .sort((a, b) => (a.van < b.van ? -1 : a.van > b.van ? 1 : 0)),
      afwezigheid: async (id) => vind(id),
      legVast: async (afwezigheid) => {
        eis(afwezigheid.medewerker);
        const id = `AF-${++this.#laatste}`;
        bewaar([...this.perioden, { id, ...afwezigheid }]);
        return id;
      },
      zetEinddatum: async (id, totEnMet) => {
        eis(vind(id)?.medewerker);
        bewaar(this.perioden.map((p) => (p.id === id ? { ...p, totEnMet } : p)));
      },
      verwijder: async (id) => {
        eis(vind(id)?.medewerker);
        bewaar(this.perioden.filter((p) => p.id !== id));
      },
      schrijfAudit: async (regel) => void this.verdelen.audit.push({ gemeente, regel }),
    });
  }
}
