// R-005 Doel van een raadpleging of handeling (docs/context/wmo-melding/regels.md).
// Eigen productregel [P] op wettelijke grondslagen: ADR-0024, besluiten P5 in
// docs/context/wmo-melding/besluiten-personen-en-doelen.md. Een doel zegt waarvoor iemand gegevens
// ziet of wijzigt, niet wat die doet; de handeling staat in een eigen kolom van de audit.

export interface Doelomschrijving {
  readonly code: string;
  /** Het domein waarvoor het doel geldt; null als het doel bij geen domein hoort. */
  readonly domein: 'wmo' | null;
  /** Een bron uit docs/bronnen/bronregister.md, of uitdrukkelijk een eigen productregel. */
  readonly grondslag: string;
  readonly omschrijving: string;
}

export const DOELEN = [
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
    code: 'bewaartermijn bewaken',
    domein: null,
    // [A] Eigen lezing van de grondslag (ADR-0041, optie 2A; R-035 en R-036 in docs/context/archief/regels.md):
    // vernietigen als de bewaartermijn voorbij is (B-022), en de termijn van de Wmo zelf (B-001).
    grondslag: 'B-022, art. 5.3; B-001, art. 5.3.4',
    omschrijving: 'Controleren welke zaken voorbij hun bewaartermijn zijn, en ze vernietigen; zonder de inhoud.',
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
    code: 'persoon koppelen',
    domein: null,
    grondslag: 'B-001, art. 5.2.9 lid 3; B-028, art. 10',
    omschrijving: 'Vaststellen om welke persoon het gaat.',
  },
  {
    code: 'levering door aanbieder',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.2.1 lid 1 en 2',
    omschrijving: 'Gegevens aan de aanbieder geven die nodig zijn om een maatwerkvoorziening te leveren.',
  },
  {
    code: 'eigen zaak volgen',
    domein: null,
    grondslag: 'B-001, art. 5.3.2',
    omschrijving: 'De betrokkene ziet de eigen gegevens en de raadplegingen ervan.',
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
    code: 'kennisgeving sturen',
    domein: null,
    grondslag: 'B-007, art. 2:10 lid 1',
    omschrijving: 'De inwoner per e-mail laten weten dat er een bericht in het portaal klaarstaat (ADR-0031).',
  },
  {
    code: 'toegang inrichten',
    domein: null,
    // [Q] Voorstel: B-020 (AVG) art. 32 lid 1 onder b en lid 4; de privacy officer toetst (ADR-0035, BH7; actie BE-A2
    // in docs/dreigingsmodel/beheer.md). Ook open: valt het verwerken van de namen van medewerkers daaronder, of onder
    // een andere grond uit art. 6 lid 1. Tot dan een eigen productregel, zoals `werk verdelen`.
    grondslag: 'Eigen productregel (R-023; ADR-0035, BH7)',
    omschrijving: 'Teams, medewerkers en lidmaatschappen inrichten: wie in welk team zit, met welke rol.',
  },
  {
    code: 'gegevens veiligstellen',
    domein: null,
    // [Q] Voorstel: B-020 (AVG) art. 32 lid 1 onder c; de privacy officer toetst (ADR-0035, BH7; actie BE-A2).
    grondslag: 'Eigen productregel (ADR-0035, BH7)',
    omschrijving: 'Een back-up maken van de database van een gemeente, of hem terugzetten.',
  },
  {
    code: 'afstemmen met ander domein',
    domein: 'wmo',
    grondslag: 'B-001, art. 5.1.1 lid 4: alleen met uitdrukkelijke toestemming',
    omschrijving: 'Afstemmen met de contactpersoon in een ander domein (P7; alleen ontwerp).',
  },
] as const satisfies readonly Doelomschrijving[];

export type Doel = (typeof DOELEN)[number]['code'];
