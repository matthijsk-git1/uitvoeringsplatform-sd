import type { Doel } from '../../autorisatie/domain/doel.js';
import { DOMEINEN, type Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { opNaamDanId } from '../../volgorde.js';
import { laatsteWijzigingen, type Onderdeel } from '../domain/inrichting.js';
import type {
  Beheerder,
  Beheertransacties,
  Inrichtingsrijen,
  Instelling,
  VerdeelregelRij,
  Wijkregel,
} from './poorten.js';
import { GeenBeheerder } from './teams-beheren.js';

// R-050 De inrichting bekijken (AUD-014; ADR-0035 en ADR-0051, aanvulling 2026-12-25). Alleen de rol `beheerder` met het doel
// `inrichting beheren`; zonder die rol 403 zonder auditregel, zoals bij de teams. Alleen lezen: wijzigen doet de beheerrol van de database.
// Elke keer kijken geeft een auditregel op de inrichting. Een verdeelregel op wijk noemt collega's, en geeft er daarom een op het team bij.

const DOEL: Doel = 'inrichting beheren';

export interface Inrichting extends Omit<Inrichtingsrijen, 'verdeelregels' | 'wijzigingen'> {
  /** Per team de versie die nu geldt. */
  readonly verdeelregels: readonly Omit<VerdeelregelRij, 'id'>[];
  /** Per onderdeel de laatste wijziging, of null als er sinds het begin van de geschiedenis niets veranderde. */
  readonly laatstGewijzigd: Readonly<Record<Onderdeel, Date | null>>;
}

/** Vaste velden van het antwoord (BE-I1): geen ID van een regel, en niet wie iets wijzigde. */
export const INRICHTING_VELDEN = {
  inrichting: [
    'instelling',
    'voorzieningen',
    'producten',
    'aanbieders',
    'bewaartermijnen',
    'verdeelregels',
    'laatstGewijzigd',
  ],
  instelling: ['toets', 'voorbereiderMagVaststellen', 'ondertekening', 'meldenNamensAnder', 'gemeentecode'],
  verdeelregel: ['team', 'soort', 'versie', 'wijken'],
  wijk: ['wijkcode', 'consulent'],
} as const satisfies {
  readonly inrichting: readonly (keyof Inrichting)[];
  readonly instelling: readonly (keyof Instelling)[];
  readonly verdeelregel: readonly (keyof Inrichting['verdeelregels'][number])[];
  readonly wijk: readonly (keyof Wijkregel)[];
};

interface VanEenDomein {
  readonly domein: Domein;
}

/** Eerst per domein, in de vaste volgorde, en daarbinnen op deze tekst. */
const perDomein =
  <T extends VanEenDomein>(tekst: (rij: T) => string) =>
  (a: T, b: T): number =>
    DOMEINEN.indexOf(a.domein) - DOMEINEN.indexOf(b.domein) || tekst(a).localeCompare(tekst(b), 'nl');

export class InrichtingBekijken {
  constructor(private readonly transacties: Beheertransacties) {}

  async inrichting(beheerder: Beheerder): Promise<Inrichting> {
    if (!beheerder.rollen.includes('beheerder') || !toetsDoel(beheerder.rollen, DOEL).toegestaan) {
      throw new GeenBeheerder();
    }
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const { wijzigingen, ...rijen } = await opslag.inrichting();
      const verdeelregels = [...rijen.verdeelregels].sort((a, b) => opNaamDanId(a.team, b.team));
      const raadplegen = (objecttype: string, objectId: string) =>
        opslag.schrijfAudit({
          actor: beheerder.id,
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype,
          objectId,
          doel: DOEL,
        });
      await raadplegen('inrichting', beheerder.gemeente);
      for (const { team, wijken } of verdeelregels) if (wijken.length > 0) await raadplegen('team', team.id);
      return {
        instelling: rijen.instelling && {
          ...rijen.instelling,
          ondertekening: [...rijen.instelling.ondertekening].sort(perDomein((o) => o.functie ?? '')),
        },
        voorzieningen: [...rijen.voorzieningen].sort(perDomein((v) => v.naam)),
        producten: [...rijen.producten].sort(perDomein((p) => `${p.voorziening} ${p.aanbieder}`)),
        aanbieders: [...rijen.aanbieders].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
        bewaartermijnen: [...rijen.bewaartermijnen].sort(perDomein((b) => b.nummer)),
        verdeelregels: verdeelregels.map(({ team, soort, versie, wijken }) => ({
          team,
          soort,
          versie,
          wijken: [...wijken].sort((a, b) => a.wijkcode.localeCompare(b.wijkcode, 'nl')),
        })),
        laatstGewijzigd: laatsteWijzigingen(wijzigingen),
      };
    });
  }
}
