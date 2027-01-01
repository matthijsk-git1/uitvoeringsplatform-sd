import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { inWerkvoorraad, toonstatus } from '../domain/status.js';
import type { Taaksoort } from '../domain/taak.js';
import type { WachtOp } from '../domain/wacht-op.js';
import type { AuditSchrijver, MeldingenLezer, Medewerker } from './poorten.js';
import { WERKVOORRAAD_VELDEN, regelVoor, sorteer, wachtOpBij, type WerkvoorraadRegel } from './werkvoorraad-regel.js';

/** Een eigen melding: met wie aan zet is en welke taken er openstaan (R-004, AUD-065). */
export interface EigenRegel extends WerkvoorraadRegel {
  readonly wachtOp: WachtOp;
  /** De soort van elke open taak, dezelfde als in Mijn taken. Nooit de inhoud. */
  readonly taken: readonly Taaksoort[];
}

/** Vaste velden (ADR-0024 P6); een test bewaakt ze. */
export const EIGEN_WERKVOORRAAD_VELDEN = [
  ...WERKVOORRAAD_VELDEN,
  'wachtOp',
  'taken',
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
    const grenzen = await this.lezer.signaalgrenzen(consulent.gemeente);
    const regels = sorteer(
      meldingen
        .filter((melding) => inWerkvoorraad(toonstatus(melding)))
        .map((melding) => ({
          ...regelVoor(melding, peildatum, grenzen),
          wachtOp: wachtOpBij(melding, this.vandaag()),
          taken: melding.openTaken ?? [],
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
