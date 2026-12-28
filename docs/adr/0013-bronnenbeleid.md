# ADR-0013: Bronnen: openbaar en intern, in eigen woorden

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs

## Context

Tot nu toe mocht de PoC alleen op openbare bronnen rusten: README, CLAUDE.md, het
bronregister en ADR-0008 zeggen dat. Openbare bronnen vertellen wat de wet eist, maar weinig
over wat er in de uitvoering voorkomt of misgaat. De golden cases blijven daardoor dun [A].

Centric heeft zo'n 25 jaar documentatie over de Suites voor het Sociaal Domein: handleidingen,
functionele ontwerpen, incidenten en klantvragen. Daarin zitten de randgevallen die de golden
cases missen. Die documentatie beschrijft wel vooral hoe de huidige Suite werkt, inclusief oude
productkeuzes en afwijkingen per klant [A]. Wie dat zonder toets overneemt, maakt de oude Suite
het antwoordmodel van de nieuwe.

## Opties

### Optie A: alleen openbare bronnen (de huidige regel)
- Voor: zuivere herkomst; alles is door iedereen na te lopen.
- Tegen: randgevallen en praktijkkennis ontbreken; golden cases blijven dun.

### Optie B: interne documenten in de repository opnemen
- Voor: alles bij de hand, ook voor Claude Code.
- Tegen: vertrouwelijke documenten op een persoonlijk GitHub-account (ADR-0008); niet meer te
  scheiden wat van Centric is en wat eigen werk is.

### Optie C: interne kennis gebruiken, in eigen woorden; documenten blijven buiten de repo
- Voor: de praktijkkennis komt in regels en golden cases, de documenten blijven bij Centric.
- Tegen: de vertaling is mensenwerk; buitenstaanders kunnen een interne bron niet nalopen.

## Besluit

Optie C. De regel "alleen openbare bronnen" vervalt en wordt:

- Het bronregister kent twee soorten bronnen: `B-NNN` voor openbaar en `I-NNN` voor intern.
- Interne documenten komen nooit in de repository: geen kopieën, citaten, schermafbeeldingen,
  datamodellen of broncode. Alleen de kennis eruit, in eigen woorden, als regel, begrip,
  randgeval of golden case.
- Een `I-`bron legt vast: titel, vindplaats binnen Centric, versie of datum, wie het las en
  wanneer, en in één zin wat is overgenomen. Zo is het later terug te vinden zonder dat het
  document in de repository staat.
- Wat de wet eist, rust altijd op een openbare bron. Een `I-`bron is genoeg voor praktijk,
  randgevallen en productkeuzes. Spreken een interne en een openbare bron elkaar tegen, dan
  wordt dat een [Q], geen regel en geen golden case.
- Geen klantnamen of persoonsgegevens uit interne bronnen. Een klant heet "een gemeente".
- Claude Code leest geen interne documenten. Matthijs vertaalt ze buiten de repository;
  Claude Code werkt alleen met het resultaat.

Aanvulling (2026-12-24, akkoord van Matthijs op die dag):

- Matthijs kan een intern document uitdrukkelijk aan Claude Code geven, voor één genoemd doel. Claude Code legt het document en
  verwijzingen ernaar nergens vast. Lessen gaan in eigen woorden naar Matthijs, en pas na zijn akkoord per les in de repository. Of dit
  past bij het informatiebeveiligingsbeleid van Centric, blijft een open vraag voor Matthijs. [Q]
- De regel hierboven dat Claude Code geen interne documenten leest, geldt voor al het andere.
- Zo'n bron staat in het bronregister met een algemene omschrijving, zonder titel en vindplaats (de eerste is I-024).

## Gevolgen

- Positief: regels en golden cases krijgen de randgevallen uit de praktijk, en per regel is
  zichtbaar wat op de wet rust en wat op Centric-praktijk.
- Negatief: de herkomst is minder eenvoudig uit te leggen dan "alleen openbaar".
- Negatief: of iets echt in eigen woorden is, controleert geen tool. De review in de pull
  request doet dat [P].
- Aangepast: CLAUDE.md (harde regels), README (herkomst), het bronregister (tabel voor
  interne bronnen) en de context van ADR-0008.
- [Q] Mag een samenvatting van interne documenten in een externe AI-dienst worden geplakt,
  zoals Claude chat? Afstemmen met het informatiebeveiligingsbeleid van Centric.
- Omkeerbaarheid: middel. Stoppen met `I-`bronnen kan altijd; kennis die al in regels en
  golden cases zit, is niet zomaar terug te halen. Wel is per regel te zien welke `I-`bron
  eraan ten grondslag ligt.
