import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { inWerkvoorraad } from '../domain/status.js';
import type { AuditSchrijver, MeldingenLezer, Medewerker } from './poorten.js';
import { WERKVOORRAAD_VELDEN, regelVoor, sorteer, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

type EigenRegel = WerkvoorraadRegel & { readonly besluitTeruggestuurd?: true };
export const VELDEN_BIJ_TERUGSTUREN = [
  ...WERKVOORRAAD_VELDEN,
  'besluitTeruggestuurd',
] as const satisfies readonly (keyof EigenRegel)[];

export interface Werkvoorraad {
  readonly peildatum: Kalenderdatum;
  readonly meldingen: readonly EigenRegel[];
}

/** Geen rol consulent, of het doel `onderzoek` past niet bij de rollen (R-005): 403 zonder auditregel (B1, zoals T6). */
export class GeenConsulent extends Error {
  constructor() {
    super('Geen consulent');
    this.name = 'GeenConsulent';
  }
}

const DOEL: Doel = 'onderzoek';

/**
 * De werkvoorraad van een consulent: alleen de aan hem of haar toegewezen meldingen die niet
 * zijn afgerond (R-004), in de eigen gemeente, gesorteerd volgens R-003. Elke getoonde melding geeft een auditregel (ADR-0015).
 * Vereist de rol consulent in het token met het doel `onderzoek` (R-005, ADR-0024), zoals `MijnTeamsBekijken`; de
 * toewijzing volgt uit de query. Zonder rol of doel: GeenConsulent, vóór er iets gelezen is (besluit B1 in
 * docs/ontwerp/plan-achterstand-in-sporen.md: 403 zonder auditregel, want er is nog geen melding om op te schrijven).
 */
export class WerkvoorraadBekijken {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async voor(consulent: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<Werkvoorraad> {
    if (!consulent.rollen.includes('consulent') || !toetsDoel(consulent.rollen, DOEL).toegestaan) {
      throw new GeenConsulent();
    }
    const meldingen = await this.lezer.toegewezenAan(consulent.gemeente, consulent.id);
    const regels = sorteer(
      meldingen
        .filter((melding) => inWerkvoorraad(melding.status))
        .map((melding) => ({
          ...regelVoor(melding, peildatum),
          ...(melding.besluitTeruggestuurd ? { besluitTeruggestuurd: true as const } : {}),
        })),
    );
    for (const regel of regels) {
      await this.audit.schrijf(consulent.gemeente, {
        actor: consulent.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: regel.id,
        doel: DOEL,
      });
    }
    return { peildatum, meldingen: regels };
  }
}
