import type { Brp } from '../../personen/application/brp.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { actorVanInwoner, inwonerAlsObject } from '../../personen/application/actor-van-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { AuditSchrijver } from './poorten.js';

// De eigen gegevens uit de gesimuleerde BRP, om het meldformulier vooraf in te vullen (P1, flows stap 1;
// ADR-0026). Een raadpleging van persoonsgegevens, dus een auditregel `raadplegen` met doel `melden`
// (K4). Zonder BSN in het antwoord: het formulier heeft het niet nodig (ADR-0024 P4).

/** Wat de inwoner van zichzelf ziet, met de herkomst. */
export interface EigenGegevens {
  readonly voornamen: string;
  readonly achternaam: string;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly adres: {
    readonly straat: string;
    readonly huisnummer: string;
    readonly postcode: string;
    readonly woonplaats: string;
  };
  readonly herkomst: 'brp';
}

/** De BRP kent het BSN uit DigiD niet. */
export class GeenGegevensInDeBrp extends Error {
  constructor() {
    super('Geen gegevens in de BRP');
    this.name = 'GeenGegevensInDeBrp';
  }
}

const DOEL: Doel = 'melden';

export class EigenGegevensInzien {
  constructor(
    private readonly brp: Brp,
    private readonly lezer: PortaalLezer,
    private readonly audit: AuditSchrijver,
  ) {}

  async inzien(inwoner: Inwoner): Promise<EigenGegevens> {
    if (!inwoner.rollen.includes('inwoner') || !toetsDoel(inwoner.rollen, DOEL).toegestaan) throw new GeenInwoner();
    const { gemeente } = inwoner;
    // [P] De eigen persoon opzoeken om de actor te bepalen is geen raadpleging (ADR-0025); [Q] laten toetsen.
    const persoon = await this.lezer.persoonMetBsn(gemeente, inwoner.bsn);
    const gegevens = await this.brp.bevraag(gemeente, inwoner.bsn);

    // De BRP is bevraagd, dus altijd een auditregel, ook als ze niets kent.
    // Zonder persoon in de gemeente is er geen persoons-ID; dan de inlog, met actortype `inlog` (ADR-0025,
    // aanvulling 2026-11-12). Het object is dan ook de inlog, met objecttype `inlog` (aanvulling 2026-11-13).
    await this.audit.schrijf(gemeente, {
      ...actorVanInwoner(inwoner, persoon),
      handeling: 'raadplegen',
      ...inwonerAlsObject(inwoner, persoon),
      doel: DOEL,
    });
    if (!gegevens) throw new GeenGegevensInDeBrp();
    return {
      voornamen: gegevens.voornamen,
      achternaam: gegevens.achternaam,
      geboortedatum: gegevens.geboortedatum,
      adres: {
        straat: gegevens.straat,
        huisnummer: gegevens.huisnummer,
        postcode: gegevens.postcode,
        woonplaats: gegevens.woonplaats,
      },
      herkomst: 'brp',
    };
  }
}
