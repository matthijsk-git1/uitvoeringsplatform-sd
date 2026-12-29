import type { Doel } from '../../autorisatie/domain/doel.js';
import { DOMEINEN, type Domein } from '../../autorisatie/domain/doelomschrijving.js';
import {
  type Eenheid,
  geldendeEnKomendeParameters,
  PARAMETERS,
  type Parameterniveau,
  type Parameterrij,
} from '../../inkomen/domain/parameters.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { opNaamDanId } from '../../volgorde.js';
import { laatsteWijzigingen, type Onderdeel } from '../domain/inrichting.js';
import { auditregel, eisBeheerder } from './beheerhandeling.js';
import type {
  Beheerder,
  Beheertransacties,
  Inrichtingsrijen,
  Instelling,
  VerdeelregelRij,
  Wijkregel,
} from './poorten.js';

// R-050 De inrichting bekijken (AUD-014; ADR-0035 en ADR-0051, aanvulling 2026-12-25). Alleen de rol `beheerder` met het doel
// `inrichting beheren`; zonder die rol 403 zonder auditregel, zoals bij de teams. Alleen lezen: de ondertekening
// wijzigt de beheerder in `ondertekening-beheren.ts` (R-074), het aanbod in `aanbod-beheren.ts`
// (R-075), de verdeelregels in `verdeelregel-beheren.ts` (R-076) en de signaalgrenzen in `signaalgrenzen-beheren.ts` (R-077); de rest doet de beheerrol van de database.
// Elke keer kijken geeft een auditregel op de inrichting. Een verdeelregel op wijk noemt collega's, en geeft er daarom een op het team bij.

const DOEL: Doel = 'inrichting beheren';

export interface Inrichting extends Omit<Inrichtingsrijen, 'parameters' | 'verdeelregels' | 'wijzigingen'> {
  /** De bedragen en percentages voor bijzondere bijstand die nu gelden of nog komen (R-065 en R-066 van inkomen). */
  readonly inkomensbedragen: readonly Inkomensbedrag[];
  /** Per team van de Wmo hoe het vandaag verdeelt. */
  readonly verdeelregels: readonly VerdeelregelRij[];
  /** Per onderdeel de laatste wijziging, of null als er sinds het begin van de geschiedenis niets veranderde. */
  readonly laatstGewijzigd: Readonly<Record<Onderdeel, Date | null>>;
}

/** Eén bedrag of percentage, een heel getal in zijn eenheid. */
export interface Inkomensbedrag extends Pick<Parameterrij, 'naam' | 'waarde' | 'geldtVan' | 'geldtTotEnMet' | 'bron'> {
  /** Wie het vaststelt: het Rijk of de gemeente. */
  readonly niveau: Parameterniveau;
  readonly eenheid: Eenheid;
}

/** Vaste velden van het antwoord (BE-I1): geen ID van een regel, en niet wie iets wijzigde. */
export const INRICHTING_VELDEN = {
  inrichting: [
    'instelling',
    'voorzieningen',
    'producten',
    'aanbieders',
    'bewaartermijnen',
    'inkomensbedragen',
    'verdeelregels',
    'signaalgrenzen',
    'laatstGewijzigd',
  ],
  instelling: ['toets', 'voorbereiderMagVaststellen', 'ondertekening', 'meldenNamensAnder', 'gemeentecode'],
  inkomensbedrag: ['naam', 'niveau', 'eenheid', 'waarde', 'geldtVan', 'geldtTotEnMet', 'bron'],
  verdeelregel: ['team', 'soort', 'versie', 'wijken'],
  wijk: ['wijkcode', 'consulent'],
  signaalgrens: ['termijn', 'dagen'],
} as const satisfies {
  readonly inrichting: readonly (keyof Inrichting)[];
  readonly instelling: readonly (keyof Instelling)[];
  readonly inkomensbedrag: readonly (keyof Inkomensbedrag)[];
  readonly verdeelregel: readonly (keyof Inrichting['verdeelregels'][number])[];
  readonly wijk: readonly (keyof Wijkregel)[];
  readonly signaalgrens: readonly (keyof Inrichting['signaalgrenzen'][number])[];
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
  constructor(
    private readonly transacties: Beheertransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  async inrichting(beheerder: Beheerder): Promise<Inrichting> {
    eisBeheerder(beheerder, DOEL);
    return this.transacties.binnen(beheerder.gemeente, beheerder.id, async (opslag) => {
      const { wijzigingen, ...rijen } = await opslag.inrichting();
      const verdeelregels = [...rijen.verdeelregels].sort((a, b) => opNaamDanId(a.team, b.team));
      const raadplegen = (objecttype: string, objectId: string) =>
        opslag.schrijfAudit(auditregel(beheerder, 'raadplegen', { objecttype, objectId, doel: DOEL }));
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
        inkomensbedragen: geldendeEnKomendeParameters(rijen.parameters, dagInNederland(this.nu())).map(toonBedrag),
        verdeelregels: verdeelregels.map(({ team, soort, versie, wijken }) => ({
          team,
          soort,
          versie,
          wijken: [...wijken].sort((a, b) => a.wijkcode.localeCompare(b.wijkcode, 'nl')),
        })),
        signaalgrenzen: rijen.signaalgrenzen,
        laatstGewijzigd: laatsteWijzigingen(wijzigingen),
      };
    });
  }
}

const toonBedrag = ({ naam, waarde, geldtVan, geldtTotEnMet, bron }: Parameterrij): Inkomensbedrag => ({
  naam,
  niveau: PARAMETERS[naam].niveau,
  eenheid: PARAMETERS[naam].eenheid,
  waarde,
  geldtVan,
  geldtTotEnMet,
  bron,
});
