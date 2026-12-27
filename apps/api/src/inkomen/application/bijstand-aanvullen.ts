import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Aanvulbrief, schrijfAanvulbrief } from '../domain/aanvulbrief.js';
import {
  aanvulfout,
  type Aanvulling,
  type Aanvulverzoek,
  type StandVanDeAanvulling,
  standVanDeAanvulling,
} from '../domain/aanvulling.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import {
  InkomensinvoerGeweigerd,
  InkomensstandPastNiet,
  leesBeoordeling,
  vergrendelOpgepakte,
} from './bijstand-beoordelen.js';
import { BEOORDELEN, type EigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-061 en R-063 Om aanvulling vragen (docs/context/inkomen/regels.md): de consulent van de aanvraag vraagt één keer om stukken, met een laatste dag.
// - De brief staat in het portaal als de inwoner daarmee instemde (B-007 art. 2:8), en de kennisgever mailt erover. Anders stuurt de consulent haar per
//   post, op dezelfde dag [P]: de termijn staat stil vanaf de dag na de vraag.
// - Wat niet via het portaal binnenkomt, legt de consulent vast met de dag waarop de gemeente het ontving.

const AANVULLING = 'inkomensaanvulling';

export interface AanvullingVoorDeConsulent extends Pick<StandVanDeAanvulling, 'stand' | 'stukken'> {
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  /** Staat de brief in het portaal, of stuurt de consulent haar per post? */
  readonly viaPortaal: boolean;
  readonly brief: Aanvulbrief;
}

/** Vaste velden: een test bewaakt dat er geen veld bij komt. */
export const AANVULLING_VELDEN = [
  'gevraagdOp',
  'uiterlijk',
  'stand',
  'stukken',
  'viaPortaal',
  'brief',
] as const satisfies readonly (keyof AanvullingVoorDeConsulent)[];

export const toonAanvulling = (
  aanvraag: Pick<EigenAanvraag, 'datumVanOntvangst' | 'instemmingPortaalOp'>,
  aanvulling: Aanvulling,
  vandaag: Kalenderdatum,
): AanvullingVoorDeConsulent => {
  const { stand, stukken } = standVanDeAanvulling(aanvulling, vandaag);
  return {
    gevraagdOp: aanvulling.verzoek.gevraagdOp,
    uiterlijk: aanvulling.verzoek.uiterlijk,
    stand,
    stukken,
    // Wie later instemde, kreeg deze brief nog per post.
    viaPortaal: aanvraag.instemmingPortaalOp !== null && aanvraag.instemmingPortaalOp <= aanvulling.verzoek.tijdstip,
    brief: schrijfAanvulbrief(aanvulling.verzoek, aanvraag.datumVanOntvangst),
  };
};

export interface OntvangenBuitenHetPortaal {
  readonly soort: Inkomensdocumentsoort;
  readonly ontvangenOp: Kalenderdatum;
}

export class BijstandAanvullen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Willekeurig: het ID van het bericht staat in de link van de mail. */
    private readonly nieuwId: () => string,
  ) {}

  vraag(
    consulent: Inkomensmedewerker,
    id: string,
    gevraagd: Pick<Aanvulverzoek, 'stukken' | 'uiterlijk'>,
  ): Promise<AanvullingVoorDeConsulent> {
    return this.#werk(consulent, id, 'opvragen', async (opslag, aanvraag, tijdstip, vandaag) => {
      if ((await leesAanvulling(opslag, id)) !== undefined) return new InkomensstandPastNiet('aanvulling al gevraagd');
      const { buitenDeRoute, raadsbesluit } = await leesBeoordeling(opslag, aanvraag, vandaag);
      if (buitenDeRoute.length > 0) return new InkomensstandPastNiet('buiten de route');
      const fout = aanvulfout(gevraagd, vandaag);
      if (fout !== null) return new InkomensinvoerGeweigerd(fout);
      if (raadsbesluit !== null && gevraagd.stukken.includes('besluit van de Raad')) {
        return new InkomensinvoerGeweigerd('stuk is er al');
      }
      const verzoek: Aanvulverzoek = { ...gevraagd, gevraagdOp: vandaag, tijdstip };
      await opslag.voegAanvulverzoekToe(id, consulent.id, verzoek);
      if (aanvraag.instemmingPortaalOp !== null) {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          soort: 'aanvulling gevraagd',
          inhoud: schrijfAanvulbrief(verzoek, aanvraag.datumVanOntvangst),
          toegankelijkOp: tijdstip,
        });
      }
      return true;
    });
  }

  /** Een stuk per post of aan de balie. Nog een keer hetzelfde verandert niets en geeft geen auditregel. */
  legOntvangstVast(
    consulent: Inkomensmedewerker,
    id: string,
    { soort, ontvangenOp }: OntvangenBuitenHetPortaal,
  ): Promise<AanvullingVoorDeConsulent> {
    return this.#werk(consulent, id, 'ontvangst vastleggen', async (opslag, _, tijdstip, vandaag) => {
      const aanvulling = await leesAanvulling(opslag, id);
      if (!aanvulling?.verzoek.stukken.includes(soort)) return new InkomensinvoerGeweigerd('stuk niet gevraagd');
      if (ontvangenOp > vandaag) return new InkomensinvoerGeweigerd('datum in de toekomst');
      if (ontvangenOp < aanvulling.verzoek.gevraagdOp) return new InkomensinvoerGeweigerd('ontvangen vóór de vraag');
      const alBekend = standVanDeAanvulling(aanvulling, vandaag).stukken.some(
        (s) => s.soort === soort && s.ontvangenOp !== null && s.ontvangenOp <= ontvangenOp,
      );
      if (alBekend) return false;
      await opslag.voegOntvangstToe({ aanvraag: id, actor: consulent.id, tijdstip }, { soort, ontvangenOp });
      return true;
    });
  }

  /** Onder de lock. Het werk zegt of er iets veranderde, of waarom het niet mag. */
  #werk(
    consulent: Inkomensmedewerker,
    id: string,
    handeling: string,
    werk: (
      opslag: Inkomenswerkopslag,
      aanvraag: EigenAanvraag,
      tijdstip: string,
      vandaag: Kalenderdatum,
    ) => Promise<boolean | Error>,
  ): Promise<AanvullingVoorDeConsulent> {
    const regel = (wat: string): AuditRegel => auditregelVanMedewerker(consulent, wat, id, BEOORDELEN, AANVULLING);
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      handeling,
      (opslag) => vergrendelOpgepakte(opslag, consulent, id),
      async (opslag, aanvraag) => {
        const tijdstip = this.nu();
        const vandaag = dagInNederland(tijdstip);
        const gedaan = await werk(opslag, aanvraag, tijdstip, vandaag);
        if (gedaan instanceof Error) return { weigering: gedaan };
        if (gedaan) await opslag.schrijfAudit(regel(handeling));
        const aanvulling = await leesAanvulling(opslag, id);
        if (aanvulling === undefined) throw new Error('De aanvulling is niet opgeslagen');
        return { klaar: toonAanvulling(aanvraag, aanvulling, vandaag) };
      },
    );
  }
}

export const leesAanvulling = async (
  opslag: Pick<Inkomenswerkopslag, 'aanvullingen'>,
  aanvraag: string,
): Promise<Aanvulling | undefined> => (await opslag.aanvullingen([aanvraag])).get(aanvraag);
