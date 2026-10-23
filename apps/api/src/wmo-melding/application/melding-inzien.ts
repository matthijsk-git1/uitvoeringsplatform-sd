import type { Doel } from '../domain/doel.js';
import type { Kalenderdatum } from '../domain/kalenderdatum.js';
import { type Taak, taakVan } from '../domain/taak.js';
import { type OnderzoekUitgevoerd, onderzoekUitgevoerd } from '../domain/verslag.js';
import {
  type AuditSchrijver,
  type MeldingenLezer,
  type MeldingInhoudLezer,
  type Medewerker,
  magBehandelen,
} from './poorten.js';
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

/**
 * Een melding zoals de consulent hem inziet en het gesprek voorbereidt (GC-052, D-R01): de regel uit de
 * werkvoorraad, met de hulpvraag, of het onderzoek is uitgevoerd (R-013) en de taken met hun afgeleide
 * eigenaar (ADR-0029). Niets van andere meldingen.
 */
export interface MeldingDetail extends WerkvoorraadRegel {
  readonly hulpvraag: string | null;
  readonly onderzoek: OnderzoekUitgevoerd;
  readonly taken: readonly Taak[];
}

/** Eén melding inzien: alleen met de rol consulent en als die melding aan jou is toegewezen. Elke poging wordt geaudit. */
export class MeldingInzien {
  constructor(
    private readonly lezer: MeldingenLezer,
    private readonly audit: AuditSchrijver,
    private readonly vandaag: () => Kalenderdatum,
    /** De inhoud; alleen gelezen als de toegang klopt. */
    private readonly inhoud: MeldingInhoudLezer,
  ) {}

  async inzien(medewerker: Medewerker, id: string, peildatum: Kalenderdatum = this.vandaag()): Promise<MeldingDetail> {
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
    const regel = regelVoor(melding, peildatum);
    const { hulpvraag, eersteVerstrekking, taken } = await this.inhoud.inhoud(medewerker.gemeente, id);
    return {
      ...regel,
      hulpvraag,
      onderzoek: onderzoekUitgevoerd(eersteVerstrekking, regel.einddatum),
      taken: taken.map((t) => taakVan(t, melding.toegewezenAan)),
    };
  }
}
