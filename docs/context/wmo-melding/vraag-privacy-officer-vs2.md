# Vraag aan de privacy officer: derden in het verslag (VS2)

Opgesteld op 2026-11-13, met akkoord van de eigenaar. Actie VS2 uit het dreigingsmodel
`docs/dreigingsmodel/verslag.md` (dreiging I6). Dit document stelt de vraag; het geeft geen
antwoord. Tot er een antwoord is, blijft het product zoals hieronder beschreven.

Labels: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag.

## De situatie

- [F] De wet vraagt de gemeente bij het onderzoek ook naar anderen te kijken: wat mantelzorg en
  hulp uit het sociale netwerk kunnen doen (B-001 art. 2.3.2 lid 4 onder c), en welke steun de
  mantelzorger zelf nodig heeft (lid 4 onder d). De letterlijke tekst staat in
  `zeven-onderwerpen.md`.
- [F] De gemeente mag voor het onderzoek gegevens verwerken van huisgenoten, voor zover nodig om vast
  te stellen welke hulp zij bieden, en van de mantelzorger en anderen in het netwerk, als de
  gegevens van henzelf of van de cliënt komen (B-001 art. 5.1.1 lid 1 tot en met 3, zoals het
  register het samenvat). Dat artikel gaat over verwerken. Het zegt niet wat de cliënt daarvan te zien krijgt.
- [F] De cliënt krijgt een schriftelijke weergave van de uitkomsten (B-001 art. 2.3.2 lid 8). In
  het product is dat het verslag, met de zeven onderwerpen (R-012, R-014).
- [F] In het portaal ziet de cliënt de hele laatste verstrekte versie: per onderwerp de tekst, de
  reden bij `niet van toepassing` en de herkomst (`eigen-verslag-inzien.ts`, R-014).
- [F] De consulent schrijft per onderwerp vrije tekst, tot 10.000 tekens (R-012). Niets in het
  product toetst wat daarin over een ander staat (I6).
- [F] De consulent verstrekt zelf, zonder tweede persoon. Verstrekken is accorderen
  (`besluiten-briefing-d.md` punt 3; R-014). Daar staat ook dat een vierogenregel later per gemeente
  kan.
- Het gevolg: wat de consulent over een mantelzorger, huisgenoot of iemand uit het netwerk schrijft,
  ook over diens gezondheid, staat in een document dat de cliënt krijgt. De derde weet dat
  misschien niet.

## De vragen

### 1. Wat mag de consulent over een derde schrijven?

- Vraag: welke gegevens over een mantelzorger, huisgenoot of iemand uit het netwerk mogen in het
  verslag dat de cliënt krijgt? Alleen wat die persoon kan en wil doen, of meer?
- Waarom: lid 4 onder c en d vraagt dit onderwerp te onderzoeken. Zonder grens schrijft elke
  consulent wat hij of zij nodig vindt.
- Keuze in het product: een uitleg bij de onderwerpen c en d in het sjabloon, of een waarschuwing
  vóór verstrekken.

### 2. Mag gezondheidsinformatie van een derde erin?

- Vraag: mag het verslag iets zeggen over de gezondheid van een ander dan de cliënt, bijvoorbeeld
  dat de mantelzorger overbelast of ziek is? Zo ja, onder welke voorwaarde?
- Waarom: gezondheidsgegevens zijn bijzondere persoonsgegevens (B-020, zoals `verslag.md` noemt).
  Lid 4 onder d vraagt naar de behoefte van de mantelzorger, en die hangt vaak met gezondheid
  samen.
- Keuze in het product: zo'n tekst toestaan, ontmoedigen, of een apart veld dat de cliënt niet ziet
  (zie vraag 4).

### 3. Moet de derde iets weten of ergens mee instemmen?

- Vraag: moet de gemeente de derde informeren dat er over hem of haar iets in het verslag staat,
  en dat de cliënt dat krijgt? Is daarvoor toestemming van de derde nodig?
- Waarom: de derde is geen gebruiker van het product en krijgt nu niets. Het register noemt een
  verbod op verstrekken aan anderen zonder toestemming (B-001 art. 5.3.2 tot en met 5.3.5), maar
  dat gaat over de gegevens van de betrokkene zelf. Of het ook geldt als de cliënt gegevens van een
  derde krijgt, weten we niet [Q].
- Keuze in het product: een vinkje of vastgelegde instemming bij verstrekken, of een bericht aan de
  derde. Voor dat laatste heeft het product geen kanaal.

### 4. Is er een rol voor weglaten of anonimiseren?

- Vraag: volstaat "de mantelzorger" zonder naam? Mag of moet een deel van wat de consulent over een
  derde weet buiten het verslag blijven, in een intern deel dat de cliënt niet ziet?
- Waarom: de cliënt heeft recht op inzage in het eigen dossier (B-001 art. 5.3.2). Een intern deel
  kan daarmee botsen. Dat kunnen wij niet beoordelen.
- Keuze in het product: een intern veld per onderwerp, of alles in de verstrekte versie zoals nu.

### 5. Vraagt verstrekken een tweede persoon?

- Vraag: moet een tweede persoon het verslag nakijken vóór het verstrekt wordt (vier ogen)? Altijd,
  of alleen als er iets over een derde of over gezondheid in staat? En wie is die tweede persoon?
- Waarom: een verstrekte versie verandert nooit meer (R-014). Een fout over een derde is dan niet
  meer terug te halen; hoogstens komt er een nieuwe versie (R-017).
- Keuze in het product: een stap `ter controle` vóór `verstrekken`, met een eigen auditregel, of per
  gemeente aan of uit. Dat raakt ADR-0028 en vraagt een plan.

### 6. Geldt dit ook voor correcties en de uitleg van de consulent?

- Vraag: gelden dezelfde regels voor wat de cliënt in een correctieverzoek schrijft (tot 2.000
  tekens), voor de uitleg van de consulent bij `niet overnemen` (tot 2.000 tekens) en voor een
  nieuwe versie na een correctie (R-017)? De reactie van de cliënt bestaat uit drie vaste antwoorden
  zonder vrije tekst (R-015); klopt het dat daar niets voor nodig is?
- Waarom: de uitleg ziet de cliënt volledig. Een correctie kan juist over een derde gaan.
  Vervangen versies blijven bewaard (R-017).
- Keuze in het product: dezelfde uitleg of controle bij de afhandeling van een correctie als bij
  verstrekken.

### 7. Kan de derde zelf iets laten verbeteren of weghalen?

- Vraag: als een mantelzorger vindt dat er iets onjuists over hem of haar in het verslag staat,
  langs welke weg kan die dat laten corrigeren of verwijderen?
- Waarom: in het product kan alleen de cliënt een correctie vragen (R-017). De derde heeft geen
  route.
- Keuze in het product: een handeling voor de consulent om op verzoek van een derde een nieuwe versie
  te maken. Een correctie op initiatief van de consulent is nu al een open vraag (R-017).

### 8. Welke bron hoort bij het antwoord?

- Vraag: op welke wet, welk artikel of welk beleid rust het antwoord op vraag 1 tot en met 7?
- Waarom: elke domeinregel verwijst naar een bron in het bronregister (ADR-0013). Wat de wet eist,
  rust op een openbare bron. Zonder bron kunnen we het antwoord niet als regel opnemen.

## Bronnen die al in het register staan

- [F] B-001, Wmo 2015: art. 2.3.2 lid 4 onder c en d (de onderwerpen), lid 8 (de schriftelijke
  weergave), art. 5.1.1 lid 1 tot en met 3 (gegevens van huisgenoten, mantelzorger en netwerk),
  art. 5.3.2 tot en met 5.3.5 (inzage, correctie, niet verstrekken aan anderen zonder toestemming,
  bewaren).
- [F] B-007, Awb: art. 2:8 en 2:19 onder b (verstrekken via het portaal).
- B-020, AVG: art. 5 lid 1 onder c en art. 25 lid 2 (minimale gegevensverwerking), art. 35 lid 3
  onder b (DPIA bij bijzondere persoonsgegevens). Volgens het register niet zelf nagelezen.
  `verslag.md` noemt art. 9 voor gezondheidsgegevens; daar heeft het register geen eigen rij voor.
- [F] B-025, Nationale ombudsman: een verslag dat niet klopt, wordt niet altijd aangepast; maak
  corrigeren eenvoudiger (p. 14 en 28).
- [Q] Het register heeft geen bron over het informeren van een derde, over de rechten van een
  derde bij inzage door de cliënt, of over een vierogenregel bij het verslag. Wij voegen er geen
  toe; we vragen de privacy officer welke bron geldt (vraag 8).

## Wat het product nu doet, tot er een antwoord is

- [F] De consulent schrijft vrije tekst; niets toetst wat er over derden in staat.
- [F] De consulent verstrekt alleen, zonder tweede persoon.
- [F] De cliënt ziet de hele laatste verstrekte versie, met de herkomst. Een concept ziet de cliënt
  nooit. Wie de melding namens de cliënt deed, ziet het verslag niet (`404`).
- [F] Elke raadpleging en elke wijziging van het verslag schrijft een auditregel.
- [A] Het product draait alleen met synthetische data. Daarom blijft het zo tot het antwoord er is.
  VS2 moet beantwoord zijn vóór er echte gegevens in komen.

## Verwant, niet in deze vraag

- Of de melder namens de status mag zien (V1 in `besluiten-golden-cases-personen.md`).
- De toets van werkaantekeningen (`besluiten-briefing-d.md` punt 6, GC-069).
- Documenten die de consulent vrijgeeft in het portaal (R-018, `docs/dreigingsmodel/documenten.md`).
  Een document kan ook over een derde gaan; dezelfde antwoorden helpen daar.
