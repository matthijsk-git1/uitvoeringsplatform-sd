import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Documentinhoud, Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import type { Mediatype } from '../../documentinhoud/domain/inhoud.js';
import type { Documentsoort } from '../domain/document.js';
import type { ActorVanInwoner } from '../../personen/application/actor-van-inwoner.js';
import { alsCliënt } from './correctie-vragen.js';
import type { Documenttransacties, OpgeslagenDocument } from './documentopslag.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { MeldingNietGevonden } from './melding-inzien.js';

// R-018 Documenten in het portaal (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 7 en
// 13; ADR-0030). Alleen de cliënt, met doel `eigen zaak volgen` (B-001 art. 5.3.2), en alleen wat de
// consulent heeft vrijgegeven.
// - De lijst: per document een auditregel `raadplegen`.
// - Ophalen: eerst de inhoud, dan de auditregel, dan het antwoord (zoals bij de consulent).
// Weigeren `404` met een auditregel `raadplegen geweigerd`: op het document als het bij de melding hoort
// maar niet is vrijgegeven, of als je niet de cliënt bent (GC-068); anders op de melding. Dat is een keuze
// voor het portaal, geen weigering van het wettelijke inzagerecht (punt 7): het formele inzageverzoek krijgt
// een eigen afhandeling.

const DOEL: Doel = 'eigen zaak volgen';

/** Een vrijgegeven document zoals de inwoner het ziet: zonder herkomst, zonder wie het toevoegde. */
export interface DocumentVoorDeInwoner {
  readonly id: string;
  readonly soort: Documentsoort;
  readonly onderwerp: string;
  readonly mediatype: Mediatype;
  readonly grootte: number;
  /** ISO-tijdstip waarop de consulent het vrijgaf. */
  readonly gedeeldOp: string;
}

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

const regel = (wie: ActorVanInwoner, handeling: string, objecttype: string, objectId: string): AuditRegel => ({
  ...wie,
  handeling,
  objecttype,
  objectId,
  doel: DOEL,
});

const voorDeInwoner = (d: OpgeslagenDocument & { vrijgegeven: { tijdstip: string } }): DocumentVoorDeInwoner => ({
  id: d.id,
  soort: d.soort,
  onderwerp: d.onderwerp,
  mediatype: d.mediatype,
  grootte: d.grootte,
  gedeeldOp: d.vrijgegeven.tijdstip,
});

const isVrijgegeven = (d: OpgeslagenDocument): d is OpgeslagenDocument & { vrijgegeven: { tijdstip: string } } =>
  d.vrijgegeven !== null;

function uit<T>(uitkomst: Uitkomst<T>): T {
  if ('gelukt' in uitkomst) return uitkomst.gelukt;
  throw uitkomst.weigering;
}

export class DocumentenVoorDeInwoner {
  constructor(
    private readonly portaal: PortaalLezer,
    private readonly transacties: Documenttransacties,
    private readonly inhoudsopslag: Inhoudsopslag,
  ) {}

  async lijst(inwoner: Inwoner, melding: string): Promise<DocumentVoorDeInwoner[]> {
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding);
    return uit(
      await this.transacties.binnen(inwoner.gemeente, async (opslag): Promise<Uitkomst<DocumentVoorDeInwoner[]>> => {
        if (persoon === undefined) {
          await opslag.schrijfAudit(regel(wie, 'raadplegen geweigerd', 'melding', melding));
          return { weigering: new MeldingNietGevonden() };
        }
        const zichtbaar = (await opslag.documenten(melding)).filter(isVrijgegeven);
        for (const d of zichtbaar) await opslag.schrijfAudit(regel(wie, 'raadplegen', 'document', d.id));
        return { gelukt: zichtbaar.map(voorDeInwoner) };
      }),
    );
  }

  async ophalen(inwoner: Inwoner, melding: string, id: string): Promise<Documentinhoud> {
    const { persoon, wie } = await alsCliënt(this.portaal, inwoner, melding);
    return uit(
      await this.transacties.binnen(inwoner.gemeente, async (opslag): Promise<Uitkomst<Documentinhoud>> => {
        const gevonden = await opslag.document(id);
        const hoortErbij = gevonden?.melding === melding ? gevonden : undefined;
        if (persoon === undefined || hoortErbij === undefined || !isVrijgegeven(hoortErbij)) {
          await opslag.schrijfAudit(
            regel(
              wie,
              'raadplegen geweigerd',
              hoortErbij ? 'document' : 'melding',
              hoortErbij ? hoortErbij.id : melding,
            ),
          );
          return { weigering: new MeldingNietGevonden() };
        }
        const inhoud = await this.inhoudsopslag.haal(inwoner.gemeente, {
          sleutel: hoortErbij.objectsleutel,
          versie: hoortErbij.objectversie,
          sha256: hoortErbij.sha256,
        });
        await opslag.schrijfAudit(regel(wie, 'raadplegen', 'document', hoortErbij.id));
        return { gelukt: { id: hoortErbij.id, mediatype: hoortErbij.mediatype, inhoud } };
      }),
    );
  }
}
