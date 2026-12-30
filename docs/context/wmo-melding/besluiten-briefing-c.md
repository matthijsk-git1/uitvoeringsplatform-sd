# Besluiten briefing C

Besloten door Matthijs op 2026-10-21 (woensdag).

Per open vraag de optie die de cases gebruiken. Alles hieronder is **eigen
productregel [P]**, tenzij er een bron staat. Regel-ID's zijn voorlopig.

De cases heten nu GC-038 t/m GC-049; dat was C-1 t/m C-12, in dezelfde volgorde.

## 1. Verdeelregel Vlietdorp: op wijk (C-R01)

- **Gebruikt:** een wijk is een code die de gemeente beheert. Een versiebeheerde tabel
  koppelt elke wijk aan precies één consulent. Die consulent moet teamlid zijn (T3) en
  beschikbaar; anders vindt de regel niemand (zie 3).
- **Cases:** GC-038, GC-041, GC-043.
- **Nog te kiezen:** hoe de wijkcode op de melding komt. Uit het postcodegebied (vier
  cijfers) van het woonadres ligt voor de hand, maar dan raadpleegt het systeem een
  adres voor `werk verdelen`. Dat verdient een eigen case en past bij punt 8.
- **Bewust niet:** meer consulenten per wijk. Dan heb je een tweede regel nodig om te
  kiezen (bijvoorbeeld caseload binnen de wijk). Kan later.
- **Vervangen op 2026-12-29:** een wijk hoort bij een team in plaats van bij één consulent (akkoord van Matthijs): R-082 en ADR-0027, derde aanvulling van
  2026-12-29. GC-038, GC-041 en GC-043 zijn daarop aangepast.

## 2. Verdeelregel Heuvelstad: op caseload (C-R02)

- **Gebruikt:** caseload = meldingen in het eigen team die aan de consulent zijn
  toegewezen en niet `afgerond` zijn, vlak vóór de toewijzing. Alleen beschikbare
  teamleden doen mee. Laagste caseload wint; bij gelijke stand wint wie het langst geen
  toewijzing kreeg; daarna het ID als tekst.
- **Cases:** GC-039, GC-040, GC-042.
- **Waarom:** laagste ID is voorspelbaar maar niet eerlijk; bij gelijke stand wint
  steeds dezelfde. "Wie het langst geen toewijzing kreeg" is eerlijker en nog steeds
  testbaar.
- **Bewust niet meegewogen:** deeltijd, zwaarte, werk in andere teams.

## 3. Geen consulent gevonden (C-R03)

- **Gebruikt:** optie A. De melding blijft bij het team, zonder consulent. De
  teamleider krijgt een signaal met een reden (`wijk onbekend` of
  `niemand beschikbaar`). Geen `404`: het is een uitkomst, geen weigering.
  Sinds 2026-12-29 komt `wijk onbekend` niet meer voor (punt 1).
- **Cases:** GC-041, GC-042.
- **Waarom:** zonder consulent kan niemand de melding openen (T3), terwijl de termijn
  doorloopt (R-001). Het signaal is wat voorkomt dat dat stil gebeurt.

## 4. Reden bij herverdelen (C-R05)

- **Gebruikt:** vaste lijst `afwezig`, `uit dienst`, `te hoge belasting`, `anders`;
  bij `anders` een verplichte toelichting.
- **Cases:** GC-044, GC-045, GC-046, GC-047.
- **Waarom:** te tellen en te rapporteren, en het houdt inhoud over de inwoner uit een
  veld dat daar niet voor is.

## 5. Overdracht bij afwezigheid (C-R06)

- **4b, wat gaat over:** alles wat niet `afgerond` is. Wat bij een afwezige blijft,
  is voor niemand bereikbaar (T3). "Wat aandacht vraagt" is niet gedefinieerd en
  vraagt een oordeel over inhoud die de teamleider niet ziet (T4).
- **4a, terugkeer:** nooit automatisch. Terugzetten is een nieuwe herverdeling met
  reden en auditregel.
- **Vorm:** één opdracht, alles of niets; per melding een eigen taak en een eigen
  auditregel.
- **Cases:** GC-047, GC-048.

## 6. Is een teller een raadpleging? (vraag 5)

- **Voorstel, geen case deze ronde:** ja, behandel het opvragen van een teller als
  raadpleging met één auditregel per opvraging, doel `termijnen bewaken`, objecttype
  `team`. In een klein team is "4 verstreken" soms tot personen terug te voeren, en een
  auditregel kost weinig. Dat is een voorzichtige productkeuze, geen juridisch oordeel
  dat elk getal een persoonsgegeven is.

## 7. Werkverdeler: eigen rol of taak van de teamleider? (vraag 6)

- **Gebruikt:** taak van de teamleider, voor het eigen team.
- **Advies voor later:** leg het vast als bevoegdheid `verdelen` die nu bij de
  teamleider hoort. Wil een gemeente een coördinator laten verdelen, dan geef je die
  persoon de bevoegdheid, zonder nieuwe rol.

## 8. Grondslag van doel `werk verdelen` (R-005 staat op [Q])

- **Voorstel:** verdelen is een noodzakelijke stap om het onderzoek "zo spoedig
  mogelijk" uit te voeren (B-001 art. 2.3.2 lid 1, gelezen). Dan ligt dezelfde
  grondslag voor de hand als bij `onderzoek`: B-001 art. 5.1.1 voor art. 2.3.2, met
  AVG art. 6 lid 1 onder e (taak van algemeen belang).
- **Voorwaarde die het makkelijker maakt:** de verdeelregel gebruikt alleen wijkcode,
  teamlidmaatschap, beschikbaarheid en tellingen; nooit de hulpvraag. Dan verwerkt
  verdelen geen gezondheidsgegevens en is AVG art. 9 niet nodig.
- **Let op:** art. 5.1.1 en AVG art. 6 heb ik niet op de officiële bron kunnen lezen
  (zie `bronnen-briefing-c.md`). Laat dit door privacy of juridische zaken toetsen voordat
  `werk verdelen` uit de [Q] gaat.
- **Besloten:** gebouwd met grondslag als [Q]; toetsing door de privacy officer loopt.

## 9. `422` bij een invoerfout

- **Besloten:** `422` bij een invoerfout, zonder persoonsgegevens (GC-045). Een
  invoerfout is geen weigering van toegang. "Je mag dit niet" blijft `404` (GC-046,
  GC-049).
- **Waarom:** de teamleider ziet de melding al in de werkvoorraad, dus `404` verbergt in
  GC-045 niets en laat de gebruiker in het ongewisse.

## 10. Mag de teamleider meer zien dan de termijn? (vraag 7)

- **Gebruikt:** nee. T4 blijft de grens.
- **Waarom:** de soort hulpvraag zegt vaak iets over gezondheid of beperking [A]. Dat
  is voor verdelen niet nodig en zou de grondslag van punt 8 zwaarder maken
  (doelbinding en minimalisatie, B-020 art. 5; niet zelf nagelezen). B-003 heb ik niet
  kunnen vinden, dus ik leun er niet op.
- **Als het toch nodig blijkt:** een apart besluit met een eigen doel, en eerst een
  toets op noodzaak.

## 11. Auditmodel in deze cases

- **Gebruikt:** één handeling, één auditregel per melding. De taak (GC-044, GC-047) en het
  signaal (GC-041, GC-042) horen bij die handeling en krijgen geen eigen auditregel.
- **Volgt K3** (`besluiten-golden-cases-personen.md`): geen apart resultaatveld; een
  weigering is een eigen handeling. Nieuwe namen, aan K3 toe te voegen:
  - `toewijzen`: de systeemactor wijst toe (GC-038 t/m GC-040);
  - `toewijzen zonder consulent`: de verdeelregel vond niemand (GC-041, GC-042). Geen
    weigering, wel iets anders dan een geslaagde toewijzing; ik koos een eigen naam
    zodat de test ze uit elkaar houdt;
  - `herverdelen` en `herverdelen geweigerd` (GC-044 t/m GC-046);
  - `overdragen` (GC-047).
- **Volgt K2 en Q2:** het doel hoort bij de use case. Herverdelen en overdragen hebben
  `werk verdelen`, ook bij een weigering; raadplegen heeft `onderzoek` (GC-049).
- **Vraagt een aanvulling op Q1:** de systeemactor heeft nu alleen doel
  `persoon koppelen`. Voor automatisch toewijzen moet `werk verdelen` erbij.

## 12. Geen halve wijzigingen

- **Gebruikt:** een handeling wordt helemaal vastgelegd of helemaal niet. Een weigering
  laat alleen de auditregel achter. Een bulkoverdracht is alles of niets.

## 13. Aanvulling 2026-10-28: de wijkcode van een portaalmelding

Besloten door Matthijs op 2026-10-28 (herstel- en bewijsplan, stap 2.2).

- **Besluit:** nu niet. Een melding uit het portaal krijgt geen wijkcode. In Vlietdorp, dat op wijk verdeelt
  (punt 1, C-R01), geeft dat `wijk onbekend`: geen toewijzing, wel een signaal voor de teamleiders van het team
  (GC-041). Dat is het gedrag uit ADR-0027, en het blijft het gedrag voor de PoC.
- **Inbreng van Matthijs voor later:** de BRP kent geen wijkcode of gemeentedeel als los gegeven. De
  verblijfplaats in de BRP bestaat vooral uit adresgegevens die gekoppeld zijn aan de BAG (Basisregistratie
  Adressen en Gebouwen). Een postcode is daarom een bruikbaarder basis om een wijk af te leiden. [A] Nog zonder
  bron in het bronregister; voor een wijkcode uit het adres eerst een B-bron over de verblijfplaats in de BRP en
  de BAG.
- **Gevolg:** ADR-0027 spreekt over "de wijkcode uit het adres". Komt dat er, dan is het nieuw productgedrag met
  een eigen plan, een aanvulling op ADR-0027 en een B-bron. Een tabel van postcode naar wijk per gemeente is dan
  de eerste optie om te onderzoeken.
- **Vervangen op 2026-12-29:** dat plan is er, met akkoord van Matthijs. De wijk komt uit een tabel van het CBS (B-108), op postcode en huisnummer: R-081 en ADR-0027, aanvulling
  2026-12-29. Het signaal `wijk onbekend` is vervallen: een onbekende wijk houdt het verdelen niet meer tegen (R-082).

## 14. Aanvulling 2026-10-28: verdelen in de demo

Besloten door Matthijs op 2026-10-28 (herstel- en bewijsplan, stap 2.3; audit T-26).

- **Besluit:** de demo van `pnpm lokaal` krijgt per gemeente een teamleider en een verdeelregel op het
  standaardteam, het team dat meldingen uit het portaal krijgt:
  - in Vlietdorp Tara als teamleider, met een regel op wijk;
  - in Heuvelstad Hanna als teamleider, met een regel op caseload en Iris als consulent.
  
  Zo laat de demo beide paden zien: in Heuvelstad toewijzen op caseload, in Vlietdorp het signaal bij een
  onbekende wijk, met de melding zichtbaar voor de teamleider.
- **Gewijzigd op 2026-12-29:** de regel op wijk bestaat niet meer (R-082). In Vlietdorp verdeelt het standaardteam niet automatisch; de melding is nog steeds zichtbaar voor Tara.
- **Alleen `pnpm lokaal`:** het cluster heeft geen demomeldingen en krijgt deze gegevens ook niet.
- **Geen productgedrag:** de regels en de toegang blijven gelijk. Het zijn demogegevens, zoals het demoteam Team
  Noord.
