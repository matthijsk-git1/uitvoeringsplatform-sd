# Lessen uit de praktijk

Twaalf lessen uit drie interne onderzoeken (I-024), in eigen woorden. Matthijs keurde ze goed op 2026-12-24. Het zijn aanwijzingen uit de praktijk,
geen wettelijke eisen (ADR-0013): er rust geen domeinregel op.

## Voor Werk en Inkomen

| # | Les | Waar het terugkomt |
| --- | --- | --- |
| 1 | Herrekenen over een periode die al betaald is, is het lastigste en meest foutgevoelige deel van dit domein | Een tweede besluit zit vanaf de eerste versie in het ontwerp (ADR-0047) |
| 2 | Welke regel geldt, hangt af van de periode waar het om gaat, niet van de dag waarop iemand rekent | De maand van aanvraag bepaalt parameters en regelversie (ADR-0048) |
| 3 | Bedragen en overgangsregels met de hand in de database aanpassen is een bron van fouten en van beheerlast | Bedragen zijn gegevens met een periode en een bron, en komen er met één commando in (ADR-0048) |
| 4 | Een vlag per nieuwe regeling moet door veel onderdelen heen, en de geschiedenis wordt daarbij snel vergeten | Een versie van de rekenregels heeft een ingangsdatum en verandert niet meer (ADR-0048) |
| 5 | Een wetswijziging in de rekenregels kost vooral testtijd | Doorgerekende voorbeelden vóór de eerste regel code (`docs/context/inkomen/wacht-op-plan/`) |
| 6 | Medewerkers willen een herberekening kunnen uitleggen en zelf kunnen herstellen | De stappen staan op het scherm en bij het besluit (R-067). Zelf herstellen is nog niet ontworpen |
| 7 | Een proefberekening die iets anders laat zien dan de echte, geeft schijnzekerheid | De proefberekening gebruikt dezelfde regels, legt niets vast en toont het verschil (ADR-0048, V-I7) |
| 8 | Aanvraag, besluit en betaling raken los van elkaar als elk een eigen administratie heeft | Elke betaling hoort bij één besluit, en elk besluit bij één aanvraag (R-068, R-069, ADR-0049) |

## Voor de bestaande werkplek

Onder deze vier liggen geen interviews, metingen of observaties van medewerkers. Het zijn dus vragen om te toetsen, geen bewijs.

| # | Les | Wat het betekent |
| --- | --- | --- |
| 9 | Werk verdelen, termijnen bewaken en overdragen zijn belangrijker voor medewerkers dan hoe een scherm eruitziet | Die onderdelen eerst toetsen in de praktijkproef |
| 10 | Medewerkers houden een deel van het werk buiten het systeem bij en typen het daarna over | In de proef vragen wat men ernaast bijhoudt, en waarom |
| 11 | Lagen over lagen en teruggaan naar een lege lijst kosten overzicht | Filters en plek in de lijst bewaren bij teruggaan; geen venster boven een venster |
| 12 | Meer signalen is niet vanzelf beter: er is een risico op te veel meldingen en extra administratie | Alleen een signaal als er iets te doen is |
