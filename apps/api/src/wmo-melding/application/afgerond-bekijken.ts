import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { nogInAfgerond, type WijzeVanAfronden } from '../domain/afgerond.js';
import type { AuditSchrijver, Medewerker } from './poorten.js';
import { GeenConsulent } from './werkvoorraad-bekijken.js';

/** Een afgeronde zaak in de lijst van de consulent (R-004): geen cliënt, voorziening of besluit. */
export interface AfgerondeZaak {
  readonly id: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly meldingsdatum: Kalenderdatum;
  /** De dag van bekendmaken, of de dag waarop de consulent de intrekking vastlegde. */
  readonly afgerondOp: Kalenderdatum;
  readonly wijze: WijzeVanAfronden;
}

/** Vaste velden (ADR-0024 P6); een test bewaakt ze. */
export const AFGERONDE_ZAAK_VELDEN = [
  'id',
  'zaaknummer',
  'meldingsdatum',
  'afgerondOp',
  'wijze',
] as const satisfies readonly (keyof AfgerondeZaak)[];

export interface AfgerondeZaken {
  readonly peildatum: Kalenderdatum;
  readonly zaken: readonly AfgerondeZaak[];
}

export interface AfgerondeZakenLezer {
  /** De afgeronde meldingen die nu aan deze consulent zijn toegewezen, afgerond op of na `vanaf`. */
  afgerondeVan(gemeente: GemeenteId, consulent: string, vanaf: Kalenderdatum): Promise<readonly AfgerondeZaak[]>;
}

const DOEL: Doel = 'onderzoek';
/** Zes weken en de langste verschuiving door weekend en feestdagen, ruim genomen: `nogInAfgerond` beslist. */
const RUIM_ZES_WEKEN_IN_DAGEN = 60;

/**
 * De eigen afgeronde zaken van een consulent, nog zes weken na het afronden (R-004, AUD-065). Een eigen vraag, zodat er alleen een spoor in de
 * audit komt als de consulent ernaar kijkt. Dezelfde toegang als de werkvoorraad: rol, doel en toewijzing; elke getoonde zaak geeft
 * een auditregel.
 */
export class AfgerondBekijken {
  constructor(
    private readonly lezer: AfgerondeZakenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  async voor(consulent: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<AfgerondeZaken> {
    if (!consulent.rollen.includes('consulent') || !toetsDoel(consulent.rollen, DOEL).toegestaan) {
      throw new GeenConsulent();
    }
    const rijen = await this.lezer.afgerondeVan(
      consulent.gemeente,
      consulent.id,
      plusDagen(peildatum, -RUIM_ZES_WEKEN_IN_DAGEN),
    );
    const zaken = rijen
      .filter((rij) => nogInAfgerond(rij.afgerondOp, peildatum))
      .map(({ id, zaaknummer, meldingsdatum, afgerondOp, wijze }): AfgerondeZaak => ({
        id,
        zaaknummer,
        meldingsdatum,
        afgerondOp,
        wijze,
      }))
      .sort((a, b) => b.afgerondOp.localeCompare(a.afgerondOp) || a.zaaknummer.localeCompare(b.zaaknummer));
    for (const { id } of zaken) {
      await this.audit.schrijf(consulent.gemeente, {
        actor: consulent.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: id,
        doel: DOEL,
      });
    }
    return { peildatum, zaken };
  }
}
