import type { Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { StukNaBesluit } from '../domain/document.js';
import { toonVervolg, type VervolgVoorDeConsulent, vergrendelToegekende } from './bijstand-vervolgen.js';
import { BEOORDELEN, werkOnderLock } from './eigen-aanvraag.js';
import { InkomensinvoerGeweigerd } from './inkomensfouten.js';
import { auditregelVanMedewerker, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-070 Een stuk dat na de toekenning per post kwam (docs/context/inkomen/regels.md; ADR-0030; V-I34; akkoord van Matthijs op 2026-12-28). De consulent van de aanvraag
// voegt het toe. Het doet hetzelfde als een stuk van de inwoner uit het portaal: het is een taak, en een gesloten dossier gaat er vanzelf van open.
// - De inhoud gaat buiten de transactie naar de bucket, zoals bij de inwoner: geen trage stap onder de lock (ADR-0033). Lukt het vastleggen daarna niet, dan blijft een los
//   object achter; dat accepteert ADR-0030.
// - Het systeem bewaart geen bestandsnaam: die kan zeggen waar de rechtszaak over gaat.

const HANDELING = 'toevoegen';
const DOCUMENT = 'inkomensdocument';

export class StukNaBesluitToevoegen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'bewaar'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  async voegToe(
    consulent: Inkomensmedewerker,
    aanvraag: string,
    soort: StukNaBesluit,
    inhoud: Uint8Array,
  ): Promise<VervolgVoorDeConsulent> {
    const regel = (handeling: string) => auditregelVanMedewerker(consulent, handeling, aanvraag, BEOORDELEN);
    // 1. De toegang en het bestand. Slaagt dat, dan is er nog niets toegevoegd en dus geen auditregel.
    const mediatype = await werkOnderLock(
      this.transacties,
      consulent,
      regel,
      HANDELING,
      (opslag) => vergrendelToegekende(opslag, consulent, aanvraag),
      async () => {
        const toets = toetsInhoud(inhoud);
        return toets.geldig ? { klaar: toets.mediatype } : { weigering: new InkomensinvoerGeweigerd(toets.fout) };
      },
    );
    // 2. De inhoud naar de objectopslag, buiten de transactie.
    const bewaard = await this.inhoudsopslag.bewaar(consulent.gemeente, inhoud, mediatype);
    // 3. De toegang opnieuw, onder de lock: de aanvraag kan intussen zijn herverdeeld.
    return werkOnderLock(
      this.transacties,
      consulent,
      regel,
      HANDELING,
      (opslag) => vergrendelToegekende(opslag, consulent, aanvraag),
      async (opslag, eigen) => {
        const toegevoegdOp = this.nu();
        const id = `ID-${this.nieuwId()}`;
        await opslag.voegDocumentToe({
          id,
          aanvraag,
          soort,
          mediatype,
          grootte: bewaard.grootte,
          sha256: bewaard.sha256,
          objectsleutel: bewaard.sleutel,
          objectversie: bewaard.versie,
          door: consulent.id,
          herkomst: 'medewerker',
          toegevoegdOp,
        });
        await opslag.schrijfAudit(auditregelVanMedewerker(consulent, HANDELING, id, BEOORDELEN, DOCUMENT));
        return { klaar: await toonVervolg(opslag, consulent, eigen.aanvraag, dagInNederland(toegevoegdOp)) };
      },
    );
  }
}
