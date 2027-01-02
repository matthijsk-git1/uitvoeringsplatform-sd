import { eisDoel } from '../../autorisatie/domain/rol-doel.js';
import type { Retourlezer } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Keten } from '../../berichtenverkeer/application/keten.js';
import {
  KETENVERZENDER,
  type Verzendinstellingen,
  type Verzendopslag,
  Verzendproces,
  type Verzendtransacties,
} from '../../berichtenverkeer/application/verzendproces.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Gezagsbron } from '../../personen/application/gezagsbron.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import {
  type BerichtMetVerloop,
  isNieuweReden,
  type Toewijzingsreden,
  type Toewijzingstaak,
} from '../domain/aanbiedertoewijzing.js';
import type { Jeugdopslag } from './jeugdopslag.js';
import { gezagsoordeelOver, gezagVolgens } from './kinderen-toetsen.js';
import { LEVEREN } from './toewijzingsberichten.js';

// R-044 en R-045 Het verzendproces voor Jeugd (docs/context/jeugd/regels.md; ADR-0044, optie 1A en 2A). Hoe een bericht weggaat en
// hoe het antwoord erbij komt, staat in `berichtenverkeer`, voor elk domein gelijk. Hier alleen wat van Jeugd is:
// - vlak voor elke poging een verse toets van het gezag (R-039, V-J17). Het bericht noemt de ouder als gezagsdrager; klopt dat niet meer,
//   of zwijgt de bron, dan blijft het bericht klaarstaan en krijgt de consulent een taak die zegt waarom;
// - [P] de leeftijd telt niet: ook een kind dat twaalf is of wordt, krijgt de hulp waarover is besloten (AUD-002);
// - staat er geen ouder in het bericht, dan valt er geen gezag te toetsen en mag het weg (R-110, R-114);
// - een taak noemt een nieuwe reden, en alleen dan komt er een bij. De auditregel komt er bij elke toets.

export const JEUGDBERICHT_NAAR_AANBIEDER = 'jeugduitgaandbericht';

/** Over wie een bericht gaat, om het gezag te toetsen. De BSN's komen niet verder dan de bron. */
export interface BerichtOmTeVerzenden {
  readonly aanvraag: string;
  readonly ouder: string;
  readonly bsnOuder: Bsn;
  readonly jeugdige: string;
  readonly bsnJeugdige: Bsn;
  readonly geblokkeerd: boolean;
}

/** Binnen de transactie met het slot op één bericht. */
export interface Jeugdverzendopslag extends Verzendopslag, Pick<Jeugdopslag, 'voegVaststellingToe'> {
  /**
   * Undefined als het bericht al is aangenomen: dan leest de verzender niets meer over het gezin. Null als er geen ouder in staat (R-110, R-114): een
   * retourbericht, of een toewijzing waarvan de aanbieder de gezagsdrager al kent.
   */
  teToetsen(bericht: string): Promise<BerichtOmTeVerzenden | null | undefined>;
  /** Wat er met dit bericht gebeurde, met zijn taken in volgorde van tijd. */
  verloopVan(
    bericht: string,
  ): Promise<{ readonly bericht: BerichtMetVerloop; readonly taken: readonly Toewijzingstaak[] }>;
  /** False bij een bericht zonder toewijzing: een retourbericht heeft geen zaak om een taak bij te zetten. */
  voegToewijzingstaakToe(
    taak: Omit<Toewijzingstaak, 'id' | 'bericht'> & { readonly bericht: string },
  ): Promise<boolean>;
}

async function meldTaak(
  opslag: Jeugdverzendopslag,
  bericht: string,
  reden: Toewijzingsreden,
  tijdstip: string,
): Promise<boolean> {
  const verloop = await opslag.verloopVan(bericht);
  if (!isNieuweReden(verloop.taken, verloop.bericht, reden)) return false;
  return opslag.voegToewijzingstaakToe({ bericht, reden, tijdstip });
}

export class Jeugdverzender extends Verzendproces<Jeugdverzendopslag> {
  constructor(
    transacties: Verzendtransacties<Jeugdverzendopslag>,
    keten: Keten,
    formaat: Retourlezer,
    /** Met een tijdslimiet: te laat telt als niet bereikbaar. */
    bron: Gezagsbron,
    nieuwId: () => string,
    instellingen: Verzendinstellingen = {},
    eis: typeof eisDoel = eisDoel,
  ) {
    super(
      {
        doel: LEVEREN,
        objecttype: JEUGDBERICHT_NAAR_AANBIEDER,
        transacties,
        keten,
        formaat,
        maakTaak: (bericht, aanleiding, opslag, nu) => meldTaak(opslag, bericht, aanleiding, nu),
        magWeg: async (gemeente: GemeenteId, id: string, tijdstip: string, opslag: Jeugdverzendopslag) => {
          const bericht = await opslag.teToetsen(id);
          if (bericht === undefined) throw new Error('Een bericht van Jeugd zonder ouder en kind in de database');
          if (bericht === null) return true;
          const over = await gezagVolgens(bron, gemeente, bericht.bsnJeugdige);
          const getoetst = gezagsoordeelOver(bericht.bsnOuder, bericht, over);
          const { uitkomst } = getoetst.bevoegdheid;
          await opslag.voegVaststellingToe({
            id: `JV-${nieuwId()}`,
            ouder: bericht.ouder,
            jeugdige: bericht.jeugdige,
            aanvraag: bericht.aanvraag,
            handeling: 'verzenden',
            tijdstip,
            bron: bron.naam,
            antwoord: getoetst.antwoord,
            inOnderzoek: getoetst.inOnderzoek,
            uitkomst,
          });
          if (uitkomst === 'bevoegd') return true;
          const reden = uitkomst === 'bron niet bereikbaar' ? uitkomst : 'gezagsdrager veranderd';
          await meldTaak(opslag, id, reden, tijdstip);
          // Ook zonder nieuwe taak: elke toets vraagt de bron iets over het gezin (ADR-0043, LES-0024). Mag het bericht weg, dan volgt er
          // altijd een poging, en die heeft haar eigen auditregel.
          await opslag.schrijfAudit({
            actor: KETENVERZENDER.id,
            actortype: 'systeem',
            handeling: 'verstrekken aan aanbieder tegengehouden',
            objecttype: JEUGDBERICHT_NAAR_AANBIEDER,
            objectId: id,
            doel: LEVEREN,
          });
          return false;
        },
      },
      instellingen,
      eis,
    );
  }
}
