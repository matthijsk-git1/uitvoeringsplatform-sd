import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { metTweedePoging } from '../../personen/application/koppel-op-bsn.js';
import { naamVan } from '../../personen/domain/naam.js';
import { VASTGESTELD_NA_VERWIJZING_VELDEN } from '../domain/besluit.js';
import { type Besluitbrief, teVersturen } from './besluit-per-post.js';
import { JEUGDBESLUIT } from './besluitstukken.js';
import {
  BEOORDELEN,
  type EigenAanvraag,
  JeugdinvoerGeweigerd,
  JeugdstandPastNiet,
  teBehandelen,
  werkAanEigenAanvraag,
} from './eigen-aanvraag.js';
import { type GezagsdragersVragen, redenTegenGezag } from './gezagsdragers-vragen.js';
import { auditregelVanMedewerker, JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { isVanEenOuder, type Jeugdwerkopslag, type Jeugdwerktransacties } from './jeugdwerkopslag.js';
import { GEEN_VERWIJZING } from './verwijzing-toetsen.js';

// R-114 De brief na een verwijzing (docs/context/jeugd/regels.md; ADR-0058): elke ouder met gezag krijgt een eigen brief. Openen vraagt opnieuw wie het gezag
// heeft. In de brief staat niet dat er nog een ouder is, en geen adres (JG-I24). De dag van versturen legt `besluit-per-post.ts` vast.

const OPENEN = 'brief openen';

export const BRIEF_NA_VERWIJZING_VELDEN = ['zaaknummer', 'aan', ...VASTGESTELD_NA_VERWIJZING_VELDEN] as const;

export class BriefNaVerwijzing {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly gezag: Pick<GezagsdragersVragen, 'vraag'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De brief aan één ouder; zo vaak als nodig, tot het besluit is verstuurd. Een ouder zonder gezag in deze zaak: bestaat niet. */
  async open(consulent: Jeugdmedewerker, id: string, ouder: string): Promise<Besluitbrief> {
    const { gemeente } = consulent;
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    const teOpenen = async (opslag: Jeugdwerkopslag, aanvraag: EigenAanvraag) => {
      if (isVanEenOuder(aanvraag)) return { weigering: new JeugdstandPastNiet(GEEN_VERWIJZING) };
      const ligt = await teVersturen(opslag, aanvraag, vandaag);
      if ('weigering' in ligt) return ligt;
      const bekend = (await opslag.gezagsvragen(id)).some((v) => v.ouders.includes(ouder));
      return bekend ? ligt : { weigering: new JeugdaanvraagNietGevonden() };
    };

    // Eerst zonder de bron: wat al niet kan, vraagt geen gezag op.
    const vooraf = await this.transacties.binnen(gemeente, async (opslag) => {
      const mag = await teBehandelen(opslag, consulent, id, OPENEN);
      const ligt = 'weigering' in mag ? mag : await teOpenen(opslag, mag.aanvraag);
      if (!('weigering' in ligt) && 'aanvraag' in mag) return { aanvraag: mag.aanvraag };
      const handeling = `${OPENEN} geweigerd`;
      await opslag.schrijfAudit(auditregelVanMedewerker(consulent, handeling, id, BEOORDELEN, JEUGDBESLUIT));
      return 'weigering' in ligt ? ligt : { weigering: new JeugdaanvraagNietGevonden() };
    });
    if ('weigering' in vooraf) throw vooraf.weigering;
    const gevraagd = await this.gezag.vraag(gemeente, vooraf.aanvraag, OPENEN, tijdstip);

    return metTweedePoging(() =>
      werkAanEigenAanvraag(
        this.transacties,
        consulent,
        id,
        OPENEN,
        async (opslag, aanvraag) => {
          const ligt = await teOpenen(opslag, aanvraag);
          if ('weigering' in ligt) return ligt;
          const vraag = await gevraagd.legVast(opslag);
          const reden = await redenTegenGezag(opslag, vraag, aanvraag.jeugdige);
          if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
          // Het gezag veranderde: deze ouder krijgt geen brief meer. De zaak toont nu wie wel.
          if (!vraag.ouders.includes(ouder)) return { weigering: new JeugdstandPastNiet('gezag veranderd') };
          await opslag.voegBriefopeningToe({ aanvraag: id, vraag: vraag.id, ouder, actor: consulent.id, tijdstip });
          return {
            klaar: { zaaknummer: aanvraag.zaaknummer, aan: naamVan(await opslag.wieIs(ouder)), ...ligt.besluit },
          };
        },
        JEUGDBESLUIT,
      ),
    );
  }
}
