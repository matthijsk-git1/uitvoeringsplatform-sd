import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { feitenVoorDeBeoordeling, type Toestemming } from '../domain/inkomensfeit.js';
import { auditregelVanAanvrager, eisAanvrager, InkomensaanvraagNietGevonden, persoonVan } from './aanvrager.js';
import type { Inkomensopslag, Inkomenstransacties } from './inkomensopslag.js';

// R-098 De partner stemt in met de aanvraag, of niet (docs/context/inkomen/regels.md; ADR-0056, optie 2A; B-073 art. 43 lid 2 [F]).
// - Alleen wie als partner bij deze aanvraag staat, met de eigen inlog. Voor ieder ander, ook voor de aanvrager zelf, bestaat ze hier niet, met een auditregel.
// - Het antwoord is een feit bij de aanvraag. Een ander antwoord komt erbij en geldt dan; hetzelfde antwoord verandert niets.
// - Tot het besluit is vastgesteld. Onder de lock op de aanvraag, die het vaststellen ook neemt.

const DOEL: Doel = 'bijstand toestemming geven';
const HANDELING = { ja: 'toestemming geven', nee: 'toestemming niet geven' } as const;

/** Er is al een besluit: het antwoord verandert daar niets meer aan. */
export class ToestemmingPastNiet extends Error {
  readonly reden = 'al vastgesteld';
  constructor() {
    super('Toestemming geven kan niet meer: er is al besloten');
    this.name = 'ToestemmingPastNiet';
  }
}

export class PartnertoestemmingGeven {
  constructor(
    private readonly transacties: Inkomenstransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async antwoord(inwoner: Inwoner, id: string, toestemming: Toestemming): Promise<void> {
    eisAanvrager(inwoner, DOEL);
    const { gemeente } = inwoner;
    const handeling = HANDELING[toestemming];
    const regel = (persoon: string | undefined, wat: string) =>
      auditregelVanAanvrager(inwoner, persoon, { handeling: wat, doel: DOEL, aanvraag: id });
    const weigering = await metAuditBijBezet(
      () =>
        this.transacties.binnen(gemeente, async (opslag) => {
          const persoon = await persoonVan(opslag, inwoner);
          const uitkomst = await this.#legVast(opslag, persoon, id, toestemming);
          const geweigerd = uitkomst instanceof Error;
          const erbij = geweigerd ? ' geweigerd' : uitkomst === 'had dit antwoord al' ? ' herhaald' : '';
          await opslag.schrijfAudit(regel(persoon, `${handeling}${erbij}`));
          return geweigerd ? uitkomst : undefined;
        }),
      auditInNieuweTransactie(this.transacties, gemeente, regel(undefined, `${handeling} bezet`)),
    );
    if (weigering !== undefined) throw weigering;
  }

  async #legVast(
    opslag: Inkomensopslag,
    persoon: string | undefined,
    id: string,
    toestemming: Toestemming,
  ): Promise<Error | 'vastgelegd' | 'had dit antwoord al'> {
    const aanvraag = await opslag.aanvraag(id);
    if (aanvraag === undefined || persoon === undefined || aanvraag.partner !== persoon) {
      return new InkomensaanvraagNietGevonden();
    }
    await opslag.vergrendelAanvraag(id);
    if (await opslag.heeftBesluit(id)) return new ToestemmingPastNiet();
    const op = this.nu();
    const vandaag = dagInNederland(op);
    const feiten = await opslag.feiten(id);
    const nu = feitenVoorDeBeoordeling(feiten, aanvraag.datumVanOntvangst, vandaag)['toestemming partner'];
    if (nu?.toestemming === toestemming) return 'had dit antwoord al';
    await opslag.voegFeitenToe({ aanvraag: id, herkomst: 'partner', door: persoon, op }, [
      {
        soort: 'toestemming partner',
        toestemming,
        volgnummer: Math.max(0, ...feiten.map((f) => f.volgnummer)) + 1,
        geldtVanaf: vandaag,
        bekendOp: vandaag,
        vervangt: null,
      },
    ]);
    return 'vastgelegd';
  }
}
