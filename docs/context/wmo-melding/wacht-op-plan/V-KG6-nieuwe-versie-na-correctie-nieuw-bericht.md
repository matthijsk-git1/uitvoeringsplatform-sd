# V-KG6: Een nieuwe versie na een correctie maakt een tweede bericht (concept)

- Regel: R-017 (correctie van het verslag), R-014, R-021
- Bron: B-001 art. 5.3.2 (correctie) [F]; B-007 art. 2:10 lid 1, 2:19 onder b en 2:25 [F]; voorstel
  `docs/ontwerp/voorstel-bericht-bij-het-verslag.md` [P], nog niet besloten; ADR-0029 (afleiden); ADR-0031 en ADR-0028,
  aanvullingen 2026-12-06 (voorgesteld).
- Peildatum: 2027-01-19 (dinsdag)
- Gegeven: zoals V-KG5. Versie 1 van V-1 is op 2027-01-12 om 11:00 verstrekt aan P-1, met bericht B-a. Op
  donderdag 2027-01-14 vraagt P-1 in het portaal om een correctie van onderwerp a (verzoek CV-1). Op dinsdag 2027-01-19
  om 15:00 Nederlandse tijd verwerkt C-15 CV-1 met een aangepast onderwerp a. Handeling: `corrigeren`.
- Verwacht:
  1. V-1 heeft versie 2, verstrekt aan P-1 op 2027-01-19 om 15:00; versie 1 heet `vervangen` en verandert niet; CV-1 is
     `verwerkt` met versie 2. [F] R-017, GC-058
  2. Voor P-1 staat een tweede bericht B-b van soort `verslag`, toegankelijk op 2027-01-19 om 15:00, met een eigen
     willekeurig ID, dat naar versie 2 verwijst. B-a blijft bestaan en verwijst nog naar versie 1. [P] voorstel, punt 1;
     [F] B-007 art. 2:25 (het bericht verandert niet)
  3. Er is één auditregel `corrigeren` op V-1; het bericht krijgt geen eigen auditregel. [P]
  4. Uiterlijk op donderdag 2027-01-21 om 15:00 krijgt P-1 een e-mail bij B-b. Die noemt dat het een nieuwe versie van
     het verslag is, na zijn verzoek om correctie, dat deze de vorige vervangt, en geen termijn. [F] B-007 art. 2:10 lid
     1 en 2; [P] de tekst stelt Matthijs vast (vraag 4 en 5 in het voorstel)
  5. Opent P-1 B-b, dan ziet hij "Er is een nieuwe versie van het verslag", versie 2 van 2027-01-19. [P] voorstel, punt 2
  6. Opent P-1 B-a, dan ziet hij versie 1 van 2027-01-12 en daarbij dat er intussen een nieuwere versie is. De link gaat
     naar het verslag, en dat toont versie 2. [F] R-014 (alleen de laatste versie); [P] voorstel, punt 2 en vraag 6
- Toelichting:
  - Concept bij het voorstel van 2026-12-06, opgesteld door Claude Code voor de eigenaar. De golden case schrijft
    Matthijs.
  - Verwachting 6 is afgeleid bij het openen (ADR-0029), niet opgeslagen in B-a. Bij vraag 6 optie b valt het tweede
    deel van verwachting 6 weg.
  - Een correctie die niet wordt overgenomen, maakt geen versie en geen bericht; of er dan een bericht hoort, is vraag 2
    in het voorstel.
- Opgesteld door / datum: voorstel, nog niet beoordeeld (Claude Code, voorstel bericht bij het verslag, 2026-12-06)
