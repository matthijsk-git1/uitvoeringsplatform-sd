import type { AuditRegel } from '../../audit/audittrail.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { schrijfAanvulbrief } from '../domain/aanvulbrief.js';
import { aanvulfout, type Aanvulverzoek, standVanDeAanvulling } from '../domain/aanvulling.js';
import type { Aanvulstuk } from '../domain/document.js';
import { feitenVoorDeBeoordeling } from '../domain/inkomensfeit.js';
import { type AanvullingVoorDeConsulent, leesAanvulling, toonAanvulling } from './aanvulling-lezen.js';
import { grensUit, leesBeoordeling } from './beoordeling-lezen.js';
import { vergrendelOpgepakte } from './bijstand-beoordelen.js';
import { BEOORDELEN, type EigenAanvraag, werkOnderLock } from './eigen-aanvraag.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerkopslag, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-061 en R-063 Om aanvulling vragen (docs/context/inkomen/regels.md): de consulent van de aanvraag vraagt één keer om stukken, met een laatste dag.
// - De brief staat in het portaal als de inwoner daarmee instemde (B-007 art. 2:8), en de kennisgever mailt erover. Anders stuurt de consulent haar per
//   post, op dezelfde dag [P]: de termijn staat stil vanaf de dag na de vraag.
// - Wat niet via het portaal binnenkomt, legt de consulent vast met de dag waarop de gemeente het ontving.

const AANVULLING = 'inkomensaanvulling';

export interface OntvangenBuitenHetPortaal {
  readonly soort: Aanvulstuk;
  readonly ontvangenOp: Kalenderdatum;
}

/** Een opgave is alleen te vragen zolang het antwoord er niet is (R-097; B-020 art. 5 lid 1 onder c). */
async function bekendeOpgaven(
  opslag: Inkomenswerkopslag,
  { id, datumVanOntvangst }: EigenAanvraag,
  vandaag: Kalenderdatum,
): Promise<readonly Aanvulstuk[]> {
  const { leefvorm, vermogen } = feitenVoorDeBeoordeling(await opslag.feiten(id), datumVanOntvangst, vandaag);
  return [
    ...(leefvorm === null ? [] : (['opgave woonsituatie'] as const)),
    ...(vermogen === null ? [] : (['opgave vermogen'] as const)),
    ...((await opslag.inkomensrekening(id)) === undefined ? [] : (['opgave rekeningnummer'] as const)),
  ];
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
      const bekend = [
        ...(raadsbesluit === null ? [] : ['besluit van de Raad']),
        ...(await bekendeOpgaven(opslag, aanvraag, vandaag)),
      ];
      if (gevraagd.stukken.some((stuk) => bekend.includes(stuk))) {
        return new InkomensinvoerGeweigerd('stuk is er al');
      }
      const verzoek: Aanvulverzoek = { ...gevraagd, gevraagdOp: vandaag, tijdstip };
      await opslag.voegAanvulverzoekToe(id, consulent.id, verzoek);
      if (aanvraag.instemmingPortaalOp !== null) {
        await opslag.voegBerichtToe({
          id: this.nieuwId(),
          aanvraag: id,
          soort: 'aanvulling gevraagd',
          inhoud: schrijfAanvulbrief(verzoek, aanvraag.datumVanOntvangst, grensUit(await opslag.parameters(), aanvraag)),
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
        return { klaar: toonAanvulling(aanvraag, aanvulling, grensUit(await opslag.parameters(), aanvraag), vandaag) };
      },
    );
  }
}
