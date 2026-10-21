import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import type { Doel } from '../domain/doel.js';
import { toetsDoel } from '../domain/rol-doel.js';
import type { Inwoner } from './melding-indienen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { AuditSchrijver } from './poorten.js';
import type { Betrokkenheidsrol } from './zaakopslag.js';

// R-007: de inhoud van een melding en het verslag ziet in het portaal alleen de cliënt (ADR-0024 P3,
// P6). Doel `eigen zaak volgen` (B-001, art. 5.3.2). De melder namens krijgt 404 en een auditregel.

/** Wat de cliënt van de eigen melding ziet. */
export interface EigenZaak {
  readonly id: string;
  /** JJJJ-MM-DD */
  readonly meldingsdatum: string;
  readonly status: string;
  readonly hulpvraag: string | null;
  readonly verslagen: readonly string[];
}

/** Vaste velden; een test bewaakt dat er geen bij komt (P6). */
export const EIGEN_ZAAK_VELDEN = [
  'id',
  'meldingsdatum',
  'status',
  'hulpvraag',
  'verslagen',
] as const satisfies readonly (keyof EigenZaak)[];

export interface PortaalLezer {
  /** Het interne ID van de persoon met dit BSN in de eigen gemeente. */
  persoonMetBsn(gemeente: GemeenteId, bsn: Bsn): Promise<string | undefined>;
  rollenBij(gemeente: GemeenteId, melding: string, persoon: string): Promise<Betrokkenheidsrol[]>;
  zaak(gemeente: GemeenteId, melding: string): Promise<EigenZaak | undefined>;
}

const DOEL: Doel = 'eigen zaak volgen';

export class EigenZaakInzien {
  constructor(
    private readonly lezer: PortaalLezer,
    private readonly audit: AuditSchrijver,
  ) {}

  async inzien(inwoner: Inwoner, id: string): Promise<EigenZaak> {
    const { gemeente } = inwoner;
    // [P] De eigen persoon opzoeken om de actor te bepalen is geen raadpleging (ADR-0025); [Q] laten toetsen.
    const persoon = await this.lezer.persoonMetBsn(gemeente, inwoner.bsn);
    const rollen = persoon === undefined ? [] : await this.lezer.rollenBij(gemeente, id, persoon);
    const toegestaan =
      inwoner.rollen.includes('inwoner') && toetsDoel(inwoner.rollen, DOEL).toegestaan && rollen.includes('cliënt');
    const zaak = toegestaan ? await this.lezer.zaak(gemeente, id) : undefined;

    await this.audit.schrijf(gemeente, {
      // [Q] Zonder persoon in de gemeente is er geen persoons-ID; dan het interne ID van de inlog.
      actor: persoon ?? inwoner.id,
      actortype: 'persoon',
      handeling: zaak ? 'raadplegen' : 'raadplegen geweigerd',
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });
    if (!zaak) throw new MeldingNietGevonden();
    return {
      id: zaak.id,
      meldingsdatum: zaak.meldingsdatum,
      status: zaak.status,
      hulpvraag: zaak.hulpvraag,
      verslagen: zaak.verslagen,
    };
  }
}
