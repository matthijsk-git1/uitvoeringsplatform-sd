import type { Doelomschrijving } from './doelomschrijving.js';

// R-005 De doelen die bij geen domein horen (docs/context/wmo-melding/regels.md): personen, berichten, bewaren en beheer.

export const GEDEELDE_DOELEN = [
  {
    code: 'bewaartermijn bewaken',
    domein: null,
    // [A] Eigen lezing van de grondslag (ADR-0041, optie 2A; R-035 en R-036 in docs/context/archief/regels.md):
    // vernietigen als de bewaartermijn voorbij is (B-022), en de termijn van de Wmo zelf (B-001).
    grondslag: 'B-022, art. 5.3; B-001, art. 5.3.4',
    omschrijving: 'Controleren welke zaken voorbij hun bewaartermijn zijn, en ze vernietigen; zonder de inhoud.',
  },
  {
    code: 'persoon koppelen',
    domein: null,
    grondslag: 'B-001, art. 5.2.9 lid 3; B-028, art. 10',
    omschrijving: 'Vaststellen om welke persoon het gaat.',
  },
  {
    code: 'eigen zaak volgen',
    domein: null,
    grondslag: 'B-001, art. 5.3.2',
    omschrijving: 'De betrokkene ziet de eigen gegevens en de raadplegingen ervan.',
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
    code: 'inrichting beheren',
    domein: null,
    // [Q] Voorstel: B-020 (AVG) art. 5 lid 2 en art. 24 lid 1 (kunnen aantonen); de privacy officer toetst, met BE-A2 in
    // docs/dreigingsmodel/beheer.md.
    grondslag: 'Eigen productregel (R-050; ADR-0051)',
    omschrijving:
      'De inrichting van de gemeente bekijken en wijzigen: toets en ondertekening, voorzieningen, producten, aanbieders, bewaartermijnen en verdeelregels.',
  },
  {
    code: 'inrichting goedkeuren',
    domein: null,
    // [Q] Voorstel: dezelfde als bij `inrichting beheren`; de privacy officer toetst, met BE-A2 in docs/dreigingsmodel/beheer.md.
    grondslag: 'Eigen productregel (R-079; ADR-0052)',
    omschrijving: 'Een voorstel van een beheerder voor de inrichting bekijken, goedkeuren of afwijzen.',
  },
  {
    code: 'gegevens veiligstellen',
    domein: null,
    // [Q] Voorstel: B-020 (AVG) art. 32 lid 1 onder c; de privacy officer toetst (ADR-0035, BH7; actie BE-A2).
    grondslag: 'Eigen productregel (ADR-0035, BH7)',
    omschrijving: 'Een back-up maken van de database van een gemeente, of hem terugzetten.',
  },
] as const satisfies readonly Doelomschrijving[];
