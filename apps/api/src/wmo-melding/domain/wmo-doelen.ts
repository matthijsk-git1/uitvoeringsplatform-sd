import type { Doelomschrijving } from '../../autorisatie/domain/doelomschrijving.js';

// R-005 De doelen van de Wmo, en welke rol ze mag gebruiken (docs/context/wmo-melding/regels.md; ADR-0042, optie 3A). De
// lijst over alle domeinen staat in `autorisatie/domain/doel.ts`, de toets in `autorisatie/domain/rol-doel.ts`.

export const WMO_DOELEN = [
  {
    code: 'onderzoek',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.1.1 lid 1, voor art. 2.3.2',
    omschrijving: 'Het onderzoek na een melding uitvoeren.',
  },
  {
    code: 'besluit voorbereiden',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.1.1 lid 1, voor art. 2.3.5',
    omschrijving: 'Een besluit op een aanvraag voorbereiden.',
  },
  {
    code: 'besluit toetsen',
    domein: 'wmo',
    // [A] Eigen lezing: de grondslag van `besluit voorbereiden` (ADR-0037, optie 6A). De toets zelf is een eigen
    // productregel (R-029; besluit 5 in docs/context/wmo-aanvraag/besluiten-briefing-e.md).
    grondslag: 'B-001, art. 5.1.1 lid 1, voor art. 2.3.5',
    omschrijving: 'Een voorbereid besluit toetsen voordat het wordt vastgesteld.',
  },
  {
    code: 'besluit nemen',
    domein: 'wmo',
    // [A] Eigen lezing, zoals bij `besluit toetsen` (ADR-0037, optie 6A; R-030).
    grondslag: 'B-001, art. 5.1.1 lid 1, voor art. 2.3.5',
    omschrijving: 'Een besluit op een aanvraag vaststellen en bekendmaken.',
  },
  {
    code: 'termijnen bewaken',
    domein: 'wmo',
    grondslag: 'B-001, art. 2.3.2 lid 1 en art. 2.3.5 lid 2',
    omschrijving: 'Bewaken dat de wettelijke termijnen worden gehaald; zonder de inhoud.',
  },
  {
    code: 'werk verdelen',
    domein: 'wmo',
    // [Q] Voorstel: B-001 art. 5.1.1 voor art. 2.3.2, met AVG (B-020) art. 6 lid 1 onder e; niet nagelezen.
    // Gebouwd met de grondslag als [Q]; de toetsing door de privacy officer loopt (besluiten-briefing-c.md punt 8).
    grondslag: 'Eigen productregel (besluiten-teamleider T4, T7)',
    omschrijving: 'Meldingen toewijzen en herverdelen binnen een team.',
  },
  {
    code: 'levering door aanbieder',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.2.1 lid 1 en 2',
    omschrijving: 'Gegevens aan de aanbieder geven die nodig zijn om een maatwerkvoorziening te leveren.',
  },
  {
    code: 'melden',
    domein: 'wmo',
    // [Q] Kandidaat-grondslag (besluiten-golden-cases-personen Q3), nog niet getoetst.
    grondslag: 'B-001, art. 2.3.2 lid 1',
    omschrijving: 'Een melding doen, voor zichzelf of namens een ander.',
  },
  {
    code: 'eigen melding volgen',
    domein: 'wmo',
    // [Q] Of de status aan een melder namens mag, toetst de privacy officer (V1); niet art. 5.3.2,
    // want de melder namens is niet de betrokkene.
    grondslag: 'Eigen productregel (ADR-0024 P3; besluiten-golden-cases-personen Q4)',
    omschrijving: 'De melder namens een ander volgt de status van die melding, zonder de inhoud.',
  },
  {
    code: 'reageren op eigen zaak',
    domein: 'wmo',
    // Het onderzoek gebeurt in samenspraak met de cliënt (besluiten-briefing-d.md punt 8).
    grondslag: 'B-001, art. 2.3.2 lid 1',
    omschrijving: 'De cliënt reageert op het verslag van het onderzoek: klopt het, eens met de oplossing, aanvragen.',
  },
  {
    code: 'aanvraag doen',
    domein: 'wmo',
    // ADR-0037, optie 6A (besloten 2026-12-10); R-025 in docs/context/wmo-aanvraag/regels.md.
    grondslag: 'B-001, art. 2.3.5 lid 1',
    omschrijving: 'De cliënt vraagt een maatwerkvoorziening aan.',
  },
  {
    code: 'persoonlijk plan indienen',
    domein: 'wmo',
    grondslag: 'B-001, art. 2.3.2 lid 2',
    omschrijving: 'De cliënt dient een persoonlijk plan in; het wordt nooit geweigerd (R-VB3).',
  },
  {
    code: 'contact vastleggen',
    domein: 'wmo',
    // [Q] Geen grondslag gevonden voor een informatievraag met naam; gebouwd met de grondslag als open vraag,
    // de privacy officer toetst (besluiten-briefing-b.md, besluiten voor de bouw punt 2).
    grondslag: 'Eigen productregel (R-VB2; besluiten-briefing-b.md, besluiten voor de bouw punt 2)',
    omschrijving: 'Een contactmoment vastleggen dat aan een bekende persoon hangt; geen melding.',
  },
  {
    code: 'melding ontvangen',
    domein: 'wmo',
    grondslag: 'B-001, art. 2.3.2 lid 1',
    omschrijving: 'Een medewerker legt een melding vast, zoals een contactmoment dat al een melding was.',
  },
  {
    code: 'afstemmen met ander domein',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.1.1 lid 4: alleen met uitdrukkelijke toestemming',
    omschrijving: 'Afstemmen met de contactpersoon in een ander domein (P7; alleen ontwerp).',
  },
] as const satisfies readonly Doelomschrijving[];

type WmoDoel = (typeof WMO_DOELEN)[number]['code'];

/** De doelen van de Wmo per rol. Een rol die ook gedeelde doelen heeft, krijgt die in `rol-doel.ts` erbij. */
export const WMO_DOELEN_PER_ROL = {
  consulent: ['onderzoek', 'besluit voorbereiden', 'contact vastleggen', 'melding ontvangen'],
  teamleider: ['termijnen bewaken', 'werk verdelen'],
  // Elk één doel, en geen doel van een ander: wie toetst of besluit, bereidt daarmee niet voor (besluit 5 en 7).
  toetser: ['besluit toetsen'],
  besluitvormer: ['besluit nemen'],
  inwoner: ['melden', 'eigen melding volgen', 'reageren op eigen zaak', 'persoonlijk plan indienen', 'aanvraag doen'],
  // Het verdelen (besluiten-briefing-c.md punt 11; ADR-0027), en de toewijzing voor de aanbieder (ADR-0038, optie 1A;
  // R-031 in docs/context/wmo-aanvraag/regels.md).
  systeem: ['werk verdelen', 'levering door aanbieder'],
} as const satisfies Readonly<Record<string, readonly WmoDoel[]>>;
