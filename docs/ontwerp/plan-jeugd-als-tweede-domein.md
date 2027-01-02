# Plan: Jeugd als tweede domein

- Datum: 2026-12-22
- **Status: akkoord van Matthijs op JB1 tot en met JB7 (2026-12-22).** Gebouwd tot en met J7; wat er onderweg veranderde, staat in het
  beslislogboek onderaan. ADR-0042, ADR-0043 en ADR-0044
  zijn besloten.
- Onderzochte commit: `d623f2f` (`main` na #520). Gelezen in een cloudcontainer; er is niets gedraaid tegen een
  database, Keycloak of cluster.
- Peildatum van de wetteksten: 2026-12-21. Wat per 2027-01-01 verandert, staat apart.
- Bronnen: `docs/bronnen/bronregister.md`. Nieuw voor dit plan zijn B-057 tot en met B-070; B-024, B-030, B-036 en
  B-052 zijn aangevuld.

Labels: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag. Een feit over de code is op de genoemde commit
gelezen. Dit plan is geen juridisch advies: waar een jurist of privacy officer nodig is, staat dat erbij.

## In het kort

- **Kan de Wmo-PoC de basis zijn?** [P] Voorlopig: ja voor de techniek (database per gemeente, audit, wachtrij, objectopslag,
  inloggen, XSD-toets), nee voor een deel van het procesmodel. De zaak ís nu een Wmo-melding. Taken, documenten,
  berichten, aanvraag en vernietigen wijzen er allemaal naar.
- **Het grootste gat is vertegenwoordiging.** [F] De code kent alleen "de persoon in het token is de cliënt". Een ouder
  die namens een kind handelt, bestaat niet. Bij Jeugd is dat de hoofdroute.
- **"Gezag onbekend" is geen randgeval.** [F] Volgens een presentatie van RvIG was in de BRP op 2025-03-20 bij 16% "gezag
  niet te bepalen" (B-067; de dia zegt niet waarvan). De menselijke route hoort dus in de eerste versie.
- **Het berichtenverkeer valt mee.** [F] De XSD's van de JW301 en JW302 hebben dezelfde klassen en elementen als de WMO301 en WMO302;
  alleen vier typen verschillen (B-062, B-056). [F] Wel moet de gezagsdrager mee in de toewijzing (B-061 OP002).
- **De bewaartermijn is anders.** [F] Twintig jaar bij een verstrekte jeugdhulpvoorziening, niet de vijftien van de Wmo
  (B-052, resultaat 8.1.2).
- **Aanbevolen route** [P]: één ouder met eenhoofdig gezag vraagt in het portaal jeugdhulp aan voor een kind van tien.
  Daarna gezamenlijk gezag als eerste uitbreiding, en vanaf het begin een geweigerde ouder zonder gezag.

## Route

### Eerst de vraag: melding of aanvraag

- [F] De Jeugdwet kent geen melding met een onderzoekstermijn zoals de Wmo. Artikel 2.3 vraagt een oordeel van het
  college en een deskundige toeleiding (B-024). [P] De route begint daarom met een **aanvraag** (B-007 art. 1:3 lid 3,
  4:1 en 4:2), en niet met een melding van zes weken.
- [F] De Jeugdwet noemt geen beslistermijn. Dan geldt een redelijke termijn, die in ieder geval verstreken is na acht
  weken zonder besluit of bericht van uitstel (B-007 art. 4:13 lid 2 en 4:14 lid 3). [Q] Een verordening kan een eigen
  termijn stellen; onze fictieve gemeenten hebben geen verordening jeugdhulp.
- [F] Het onderzoek heeft wel een vaste volgorde: de hulpvraag, de problemen of stoornissen, de nodige hulp naar aard en
  omvang, wat de ouders en het netwerk zelf kunnen, en pas dan de voorziening (B-063, r.o. 4.3.1). [P] Dat wordt de
  beoordeling, met eigen onderwerpen. De zeven onderwerpen van het Wmo-verslag gaan niet mee.

### Aanbevolen: route A, een ouder vraagt aan in het portaal

| Stap | Wat er gebeurt | Wie |
| --- | --- | --- |
| 1 | De ouder logt in met de eigen (gesimuleerde) DigiD. Het portaal vraagt de gezagsbron over welke kinderen deze ouder gezag heeft en toont alleen die. De ouder vraagt aan en krijgt een ontvangstbevestiging met de uiterste beslisdatum en de vertrouwenspersoon | ouder met gezag |
| 2 | De aanvraag komt bij het Jeugdteam. Een jeugdconsulent pakt haar bewust op, beoordeelt, en vraagt één noodzakelijk document | jeugdconsulent |
| 3 | De consulent bereidt de toekenning voor; een ander stelt vast. De ouder krijgt een bericht in het portaal en een mail zonder inhoud | jeugdconsulent, jeugdbesluitvormer |
| 4 | De toewijzing gaat als JW301 naar een nagebootste aanbieder; de JW302 komt terug. Bij afkeur of uitblijven ontstaat een taak | systeem, jeugdconsulent |
| 5 | Het dossier sluit als het besluit bekend is, de toewijzing is geaccepteerd en er niets meer openstaat. De bewaarcategorie en de termijn staan erbij | jeugdconsulent |

**Waarom:** deze route raakt alle negen onderdelen die we op hergebruik willen toetsen, en legt de moeilijkste vraag
(wie mag namens het kind) vooraan. Eenhoofdig gezag eerst houdt de eerste werkende route klein.

**Wat er aan het voorstel uit de opdracht verandert** [P]:

1. "Aantoonbaar bevoegd" betekent: opnieuw getoetst bij elke handeling, niet één keer bij het inloggen.
2. De uitvoeringsvariant wordt **inspanningsgericht**. [F] Dan spreken gemeente en aanbieder een product in een
   eenheid af (B-060 art. 1). Volume, eenheid en frequentie zitten al in ons Wmo-bericht. [F] Bij inspannings- en
   outputgericht is berichtenverkeer verplicht (B-060 art. 6c.1 lid 2 en 3; B-061 OP086). [F] Bij taakgericht worden in
   principe geen toewijzingsberichten gebruikt (B-061, proces toeleiden): die variant bewijst niets over de keten.
3. Eén product uit categorie 45, "Jeugdhulp ambulant" (B-062). [A] De productcode is fictief.
4. De ouder typt geen BSN van het kind. Dat scheelt een manier om nummers te raden.

### Alternatief: route B, een aanvraag aan de balie

De jeugdconsulent registreert de aanvraag nadat de identiteit, de relatie en de bevoegdheid aan de balie zijn
vastgesteld. Er is geen inzage in het portaal, en de beschikking gaat per post.

| | Route A, portaal | Route B, balie |
| --- | --- | --- |
| Bewijst vertegenwoordiging online | ja | nee |
| Bewijst berichten en veilige kennisgeving | ja | nee; post is nu niet gebouwd |
| Afhankelijk van een voorziening die nog niet vaststaat | ja: digitaal vertegenwoordigen van een kind (B-068) | nee |
| Eerste risico | een ouder ziet te veel | een medewerker legt verkeerd vast |
| Omvang | groter | kleiner |

[P] Route A. Route B is de terugval als de juridische of beveiligingsvragen over het portaal niet op tijd beantwoord
zijn. De stappen 2 tot en met 5 zijn in beide routes gelijk, dus die keuze verspilt weinig werk. De route via de
huisarts ([F] B-024 art. 2.6 lid 1 onder e) is niet gekozen: ze begint bij de aanbieder, met een verzoek om toewijzing
(JW315, B-061), en slaat de aanvraag door de ouder over. De opdracht sluit haar ook uit.

### Grenzen

Aanvulling 2027-01-02: de verwijzing door huisarts, jeugdarts en medisch specialist, spoedhulp en het pgb zijn ontworpen in ADR-0058, ADR-0059 en ADR-0060, en nog niet
gebouwd. Afwijzen en post kwamen er eerder al bij (ADR-0055 en ADR-0043). De tekst hieronder is die van 2026-12-22.

Niet gebouwd: andere verwijzers, gedwongen kader, spoed, pgb, declaraties, bezwaarafhandeling, afwijzen, een breed
gezinsdossier, start- en stopberichten van de aanbieder, kinderen vanaf twaalf jaar, een zelfstandig handelende
jeugdige, machtigingen, een voogd die een instelling is, post, vernietigen van Jeugdzaken, en delen tussen Wmo en Jeugd.

Deze wettelijke verplichtingen verdwijnen daarmee niet. Voor echt gebruik moet er iets voor zijn:

| Verplichting | Bron [F] | Wat de PoC doet [P] |
| --- | --- | --- |
| Hulp bij onmiddellijke nood, altijd bereikbaar | B-024 art. 2.6 lid 1 onder b | Vaste tekst bij het aanvragen met een verwijzing naar de gemeente; geen toets op spoed |
| Een verzoek om hulp dat niet digitaal kan | B-007 art. 4:1, 2:8 | Wie het portaal weigert, krijgt "neem contact op met de gemeente" |
| Afwijzen, met motivering en bezwaar | B-007 art. 3:45, 3:46, 7:1 | Niet mogelijk in het systeem; de zaak blijft open bij een mens |
| Uitstel melden als acht weken niet lukt | B-007 art. 4:14 lid 3 | De termijn is zichtbaar; de mededeling zelf is niet gebouwd |
| Overleg met school, zo nodig | B-024 art. 2.7 lid 1 | Een notitie in de beoordeling, geen koppeling |
| Informeren over de vertrouwenspersoon | B-024 art. 2.5 lid 1 | Wel gebouwd: in de ontvangstbevestiging en bij de zaak |

### Gemeente of aanbieder: voor wie geldt een regel

De Jeugdwet heeft veel regels die alleen voor de hulpverlener gelden. Die nemen we niet stil over voor de gemeente.

| Regel | Geldt voor | Handeling | Gevolg voor ons |
| --- | --- | --- | --- |
| B-024 art. 2.3, 2.5, 2.7, 2.14 | college | toeleiden, bepalen, inzetten, informeren | in de route |
| B-059 art. 2.1 en 5.1.1 | college (en aanbieder) | deskundigheid beschikbaar; taken door of onder verantwoordelijkheid van een geregistreerde professional, met uitzonderingen | bij de beoordeling staat onder wiens verantwoordelijkheid |
| B-024 art. 7.2.1, 7.2.2 | college en aanbieder | BSN van de jeugdige gebruiken en vaststellen | koppelen op BSN, zoals nu |
| B-024 art. 7.4.0 lid 1 | college | gegevens verwerken van jeugdige en ouders | grondslag van de doelen |
| B-024 art. 7.3.4, 7.3.5 | jeugdhulpverlener | toestemming voor de behandeling | niet gebouwd; geen voorwaarde voor de aanvraag |
| B-024 art. 7.3.10, 7.3.11 | jeugdhulpverlener | inzage en geheimhouding van het hulpverleningsdossier | niet van toepassing op ons dossier; voor ons gelden AVG, UAVG en Awb |
| B-024 art. 7.3.8 lid 3 | jeugdhulpverlener | dossier twintig jaar bewaren | geldt voor ons via de selectielijst (B-052), niet rechtstreeks |

### Wanneer is iets afgerond

| Begrip | Afgerond als | Níét hetzelfde als |
| --- | --- | --- |
| Aanvraag | er een besluit bekendgemaakt is. (Intrekken en niet behandelen, B-007 art. 4:5, zijn niet gebouwd) | ontvangen of beoordeeld |
| Besluit | het is vastgesteld én bekendgemaakt aan de aanvrager (B-007 art. 3:40, 3:41). De bezwaartermijn van zes weken loopt daarna nog (6:7, 6:8) | onherroepelijk |
| Toewijzing | er een JW302 is zonder retourcodes (B-061 IV028) | verzonden, of technisch ontvangen |
| Levering | de aanbieder heeft gestart of gestopt gemeld (JW305, JW307). Niet gebouwd: het scherm zegt "Start door de aanbieder: niet bekend in dit systeem" | een geaccepteerde toewijzing |
| Dossier | een medewerker het sluit, en dat kan alleen als besluit en toewijzing af zijn en geen taak, bericht of verzending openstaat | een bekendgemaakt besluit |

[F] Dat laatste is een echt verschil met nu: de Wmo-melding gaat al op `afgerond` bij het bekendmaken
(`apps/api/src/wmo-aanvraag/application/vaststellen.ts`), ook als de toewijzing nog moet lukken.

De toewijzing heeft vier zichtbare standen: **klaargezet**, **verzonden** (de keten nam het bericht aan; dat is ook
alles wat we over technische ontvangst weten), **geaccepteerd** (JW302 zonder codes) en **afgekeurd of uitgebleven**.
[F] Een afgekeurd bericht geldt als niet verzonden (B-061 OP286).

### Procesdiagram

```mermaid
flowchart TD
  subgraph Ouder
    A[Inloggen als zichzelf] --> B{Gezagsbron: over wie heb ik gezag?}
    B -->|geen kind, niet te bepalen, of bron stil| X[Neutrale melding: neem contact op]
    B -->|eenhoofdig of gezamenlijk| C[Kind kiezen en aanvragen]
  end
  C --> T{Bevoegd op dit moment?}
  T -->|nee| X
  T -->|ja| D[Ontvangen, termijn acht weken]
  subgraph Gemeente
    D --> E[Consulent pakt bewust op]
    E --> F[Beoordelen en één document]
    F --> G{Andere ouder met gezag?}
    G -->|nee| H[Toekenning voorbereiden]
    G -->|ja, geen bezwaar gebleken| H
    G -->|bezwaar of onbekend| M[Taak voor een mens, geen besluit]
    M --> G
    H --> I[Een ander stelt vast en maakt bekend]
  end
  I --> K[Bericht en mail zonder inhoud]
  K --> L{Nog bevoegd bij mailen en openen?}
  L -->|nee| X
  L -->|ja| L2[Ouder leest de beschikking]
  I --> N[Toewijzing klaargezet]
  subgraph Keten
    N --> O{JW301 aangenomen?}
    O -->|transportfout| O2[Zelfde bericht opnieuw]
    O2 --> O
    O -->|ja| P{JW302}
    P -->|afgekeurd of uitgebleven| Q[Taak: herstellen en nieuw bericht]
    Q --> N
    P -->|zonder codes| R[Geaccepteerd]
  end
  R --> S{Nog iets open?}
  S -->|ja| Q2[Dossier blijft open]
  S -->|nee| U[Dossier sluiten, bewaarcategorie 8.1.2]
```

**Wat er bij het sluiten overblijft** [P]: één Jeugddossier als archiefobject. Het bestaat uit de aanvraag, de vaststellingen
van bevoegdheid, de uitkomst over de andere ouder, de beoordeling, het document, de beschikking, de berichten en de
toewijzing met haar retourbericht. Het scherm noemt de categorie, de grondslag en de vroegste dag van vernietigen, en
wat na het sluiten nog kan komen: een start- of stopbericht, een bezwaar binnen zes weken, een laat retourbericht.

De stand van een zaak (ontvangen, in behandeling, wacht op een mens, besloten, gesloten) leiden we af uit wat er is
vastgelegd, zoals ADR-0029 dat voor de Wmo doet.

## Wie mag wat

### Zeven dingen die niet hetzelfde zijn

| Begrip | Vraag | Waar het vandaan komt |
| --- | --- | --- |
| Authenticatie | Wie logt in? | (gesimuleerde) DigiD |
| Identiteit | Welke persoon is dat? | BSN uit het token, gekoppeld in `personen` |
| Relatie | Is dit de ouder van het kind? | BRP. [F] De Jeugdwet noemt ook een stiefouder of een andere verzorger "ouder" (B-024 art. 1.1); dat zegt niets over gezag |
| Gezag | Wie heeft gezag of voogdij? | [F] B-057 art. 1:245. De BRP leidt het af met regels (B-067); het gezagsregister van de rechtbank is een andere bron (B-057 art. 1:244) |
| Bevoegdheid | Mag deze persoon déze handeling nu doen? | onze toets: gezag, plus bezwaar van de andere ouder, een blokkade, de leeftijd en de zaak |
| Toestemming | Stemt iemand in met een verwerking of behandeling? | [F] B-058 art. 5: onder zestien de vertegenwoordiger. Geldt niet voor een wettelijke taak met eigen grondslag |
| Grondslag | Waarom mag de gemeente dit verwerken? | [F] B-024 art. 7.4.0 lid 1; B-020 art. 6 |

"Instemmen met berichten via het portaal" ([F] B-007 art. 2:8) is weer iets anders dan toestemming voor een
verwerking. Het zegt alleen dat iemand elektronisch bereikbaar is.

### Bewijs van bevoegdheid

- [F] De BRP API geeft bij een minderjarige één van zes antwoorden: gezamenlijk ouderlijk gezag, eenhoofdig ouderlijk gezag,
  gezamenlijk gezag, voogdij, gezag niet te bepalen, of tijdelijk geen gezag (B-067). [P] Onze nagebootste bron
  gebruikt precies die zes, plus "bron niet bereikbaar".
- [P] Elke vaststelling krijgt een rij die nooit verandert: over wie, bron, antwoord, tijdstip, en voor welke handeling. Bij
  een vaststelling door een medewerker ook welk stuk is gezien, niet de inhoud.
- [P] **Geldigheid: alleen voor deze ene handeling.** De sessie onthoudt geen bevoegdheid. Een oude vaststelling is bewijs van
  toen, nooit toegang voor nu. Dat kost een bevraging per verzoek; meten we in de eerste stap.
- [P] Een medewerker kan een **blokkade** vastleggen, bijvoorbeeld na een uitspraak die nog niet in de bron staat. Die gaat
  boven elk positief antwoord en werkt bij het volgende verzoek.
- [P] Antwoordt de bron niet, dan is het antwoord nee.

### Beslismatrix per actor

"Mens" betekent: niet via het systeem, een medewerker beoordeelt. "Nee" geeft altijd hetzelfde neutrale antwoord.

| Actor | Portaal, dit kind zien | Aanvraag indienen | Instemmen met portaalberichten | Stukken inzien en downloaden | Wijzigen of aanvullen | Beschikking ontvangen | Delen met de aanbieder |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Ouder, eenhoofdig gezag | ja | ja [F] B-057 1:253i lid 3 | ja, voor zichzelf | ja [F] B-058 art. 5 lid 4 onder a | ja | ja, als aanvrager | niet door de ouder; de gemeente doet het |
| Ouder, gezamenlijk gezag | ja | ja, zolang geen bezwaar van de ander is gebleken [F] 1:253i lid 1 | ja, voor zichzelf | ja | ja, als aanvrager | ja, als aanvrager. De andere ouder: [Q] 3 | gemeente |
| Ouder zonder gezag | nee | nee | nee | nee. Mens, op verzoek [F] 1:377c | nee | nee | nee |
| Stief- of andere verzorgende ouder | nee | mens: kan wel "ouder" zijn voor eigen hulp [F] B-024 1.1 | nee | mens | nee | mens | nee |
| Voogd, natuurlijk persoon | mens [P] | mens; wel bevoegd [F] 1:337 | mens | mens | mens | mens | gemeente |
| Gemachtigde | mens [P] | mens [F] B-007 2:1 lid 2 en 3 | mens | mens | mens | mens | nee |
| Jeugdige van tien | nee [P] | mens [Q] 5 | nee | via de vertegenwoordiger [F] B-058 5 lid 4 a | mens: de mening komt in de beoordeling | via de vertegenwoordiger | nee |
| Jeugdige vanaf twaalf | niet ondersteund: mens. [F] Tussen twaalf en zestien kunnen de jeugdige én de vertegenwoordiger de rechten uitoefenen (5 lid 4 b) | mens | mens | mens | mens | mens | mens |
| Jeugdconsulent met de zaak | n.v.t. | registreren, bij route B | nee | ja | eigen beoordeling | nee | start de toewijzing niet zelf |
| Andere jeugdconsulent | n.v.t. | nee | nee | nee | nee | nee | nee |
| Jeugdteamleider van het team | n.v.t. | nee | nee | alleen vaste velden zonder inhoud | toewijzen | nee | nee |
| Jeugdbesluitvormer | n.v.t. | nee | nee | wat ter vaststelling ligt | nee | stelt vast en maakt bekend | gevolg van vaststellen |
| Wmo-medewerker (zonder Jeugdrol) | n.v.t. | nee | nee | nee, ook niet het bestaan | nee | nee | nee |
| Beheerder | n.v.t. | nee | nee | nee | alleen teams en leden | nee | nee |
| Aanbieder | nee | nee | nee | alleen het bericht | nee | nee | ontvangt wat nodig is |

### Beslismatrix per handeling

De toets staat in de use case, binnen de transactie. "Opnieuw" betekent een verse vraag aan de gezagsbron.

| Handeling | Doel [P] | Gegevens | Grondslag | Wanneer opnieuw toetsen |
| --- | --- | --- | --- | --- |
| Kinderen tonen | `jeugd zaak volgen` | voornaam en leeftijd van kinderen onder gezag | [F] B-024 7.4.0 lid 1 a; [Q] 2 of een portaal gezag vooraf mag opvragen | elke keer dat het scherm laadt |
| Aanvraag indienen | `jeugdhulp aanvragen` | naam, adres, hulpvraag | [F] B-007 4:2; B-024 7.4.0 | vlak voor het opslaan |
| Instemmen met het portaal | `jeugd zaak volgen` | persoon, zaak, tijdstip | [F] B-007 2:8 | bij het instemmen |
| Zaak, bericht of document openen | `jeugd zaak volgen` | alleen wat is vrijgegeven | [F] B-020 15; B-058 5 lid 4 | bij elke opening en elke download |
| Beoordelen | `jeugdhulp beoordelen` | hulpvraag, problemen, eigen mogelijkheden, mening van het kind | [F] B-024 2.3, 7.4.0 lid 1 a | bij oppakken: is dit team en deze persoon nog aan zet |
| Vaststellen en bekendmaken | `jeugdbesluit nemen` | concept, beoordeling, uitkomst over de andere ouder | [F] B-007 3:41, 3:46, 10:3 | bevoegdheid van de aanvrager, bezwaar, blokkade |
| Kennisgeving mailen | `kennisgeving sturen` | alleen het adres en de soort bericht | [F] B-007 2:10 | vlak voor elke verzendpoging |
| Delen met de aanbieder | `jeugdhulp inzetten` | BSN, naam, adres, product, gezagsdrager | [F] B-024 7.4.0 lid 1 a en c, 2.15; B-060 6c.1; B-061 OP002. [Q] 4 | vlak voor elke verzendpoging: wie is nu gezagsdrager |
| Dossier sluiten | `jeugddossier afsluiten` | open punten, categorie | [F] B-052 | is er echt niets open |

### Gezamenlijk gezag

- [F] Bij gezamenlijk gezag vertegenwoordigen ouders samen. Eén ouder alleen mag ook, "mits niet van bezwaren van de
  andere ouder is gebleken" (B-057 art. 1:253i lid 1). Een geschil gaat naar de rechter (1:253a). [A] Dat artikel gaat
  over "burgerlijke handelingen"; we nemen aan dat het ook geldt voor een aanvraag bij de gemeente.
- [F] De Centrale Raad van Beroep oordeelde in 2011 dat het bezwaar van een ouder met gezag een toekenning tegenhield
  (B-066). [A] Dat ging over de Wet op de jeugdzorg, die instemming uitdrukkelijk eiste. Een uitspraak onder de
  Jeugdwet over dezelfde vraag heb ik niet gevonden: [Q] 1.
- [P] De regel in de PoC: één ouder mag aanvragen. Er wordt pas vastgesteld als een medewerker heeft vastgelegd wat er over de andere ouder
  bekend is. "Geen bezwaar gebleken" laat het besluit door. "Bezwaar", "niet bereikt" en "gezag niet te bepalen" doen
  dat niet, en geven een taak. Het systeem zegt nooit zelf dat zwijgen instemmen is.
- [F] Wie niet aanvroeg en naar verwachting bedenkingen heeft, krijgt onder voorwaarden eerst gelegenheid voor een zienswijze (B-007 art. 4:8).
  Dat is mensenwerk in deze PoC.

### De ouder zonder gezag

- [F] Die ouder heeft een eigen recht op informatie: wie beroepshalve belangrijke feiten over het kind kent, vertelt
  dat desgevraagd, tenzij de gezagdrager ze ook niet zou krijgen of het belang van het kind zich verzet (B-057 art.
  1:377c). De ouder met gezag moet de ander zelf ook informeren (1:377b).
- [P] Dat is een weging per vraag door een mens, geen knop "dossier inzien". Het portaal verwijst naar de gemeente. Zelf jeugdhulp
  aanvragen lukt meestal ook niet: [F] in 2023 wees de Raad zo'n aanvraag af van een vader zonder gezag die niet voor
  zijn kinderen zorgde (B-064). [F] Hij was wél belanghebbende bij zijn eigen aanvraag, dus een aanvraag op papier moet
  een besluit krijgen.

### Leeftijd

- [P] De route steunt alleen kinderen die **op het moment van de handeling** jonger zijn dan twaalf. De leeftijd rekenen we elke keer
  uit, met de peildatum.
- [P] Wordt het kind twaalf tijdens de zaak, dan sluit het portaal voor deze zaak en krijgt de consulent een taak. De ouder
  verliest dan niets wettelijks; ons scherm kan de eigen rechten van de jeugdige nog niet aan.
- [F] Andere grenzen: zestien voor toestemming (B-058 art. 5 lid 1) en achttien voor meerderjarigheid (B-057 art.
  1:233). [F] Jeugdhulp kan in bepaalde gevallen na achttien doorlopen (B-024 art. 1.1). [P] Alles daarbuiten gaat naar een mens.
- [F] Leeftijd en ontwikkeling tellen mee bij het bepalen van de hulp (B-024 art. 2.3 lid 1). [P] De consulent legt vast hoe
  het kind betrokken is, of waarom niet. Zonder dat kan de beoordeling niet worden aangeboden.

## Architectuur

### Gedeeld en eigen

```mermaid
flowchart TB
  subgraph Processen[Gedeelde processen, met een poort per domein]
    BV[Verzendproces: wachtrij, pogingen, retour]
    KG[Kennisgeving: 48 uur, pogingen, mail]
    AR[Archief: categorie en termijn]
  end
  subgraph Domeinen[Domeinen, zonder pijl ertussen]
    W[Wmo: melding, onderzoek, aanvraag, besluit, iWmo-adapter]
    J[Jeugd: aanvraag, bevoegdheid, beoordeling, besluit, dossier, iJw-adapter]
  end
  B[Gedeelde basis: personen en de poort Gezagsbron, doelen en rollen per domein, audit, teams, kalender, objectopslag]
  Processen -->|vraagt| W
  Processen -->|vraagt| J
  W --> B
  J --> B
```

Tussen de Wmo en Jeugd loopt geen pijl, en dat blijft zo. Een test toetst dat (de aanpak van
`apps/api/src/wmo-aanvraag/grenzen.test.ts`): `jeugd` importeert niets uit `wmo-*` en noemt geen Wmo-tabel in SQL, en
andersom. De gedeelde modules kennen geen van beide; een domein levert zelf de adapter.

**Wie is eigenaar van wat** [P]

| Eigenaar | Gegevens en beslissingen |
| --- | --- |
| `jeugd` | aanvraag, betrokkenen en hun rol, vaststelling van bevoegdheid, blokkade, uitkomst over de andere ouder, beoordeling, documenten bij de zaak, besluit, berichten, toewijzing, sluiten. Beslist wie een Jeugdzaak ziet |
| `wmo-*` | alles wat er nu staat; verandert niet in gedrag |
| `personen` | wie een persoon is, en hoe je de BRP en de gezagsbron bevraagt. Beslist niet wat iemand mag |
| gedeeld verzendproces | wanneer een bericht aan de beurt is, pogingen, retourtermijn. Weet niet wat erin staat |
| `archief` | categorie en rekenregel. Vraagt het domein wat de laatste vastlegging was en of iets openstaat |

**Wat er al besloten was.** De afspraken P6 (rol, relatie en doel, per domein te splitsen bij een tweede domein) en P7 (over
de grens van een domein standaard niets, ook geen signaal) uit
`docs/context/wmo-melding/besluiten-personen-en-doelen.md`, en ADR-0024 over personen en betrokkenen, blijven staan. Dit plan
vult ze in en wijkt er niet van af.

**Geen universeel zaakmodel.** [P] Er komt geen tabel `zaak`. Twee domeinen met verschillende betrokkenen, termijnen en
eindpunten zijn te weinig bewijs voor een gemeenschappelijke vorm.

### Gegevensmodel op hoofdlijnen

Namen zijn voorlopig. Elke tabel groeit alleen (ADR-0029); de rechten per databaserol volgen ADR-0012.

| Tabel | Belangrijkste velden | Opmerking |
| --- | --- | --- |
| `jeugdaanvraag` | jeugdige, aanvrager, weg, ontvangen op, hulpvraag, team | de zaak; geen `melding` |
| `jeugdbetrokkenheid` | aanvraag, persoon, rol (jeugdige, ouder) | geen rol "heeft gezag": dat is een momentopname |
| `bevoegdheidsvaststelling` | vertegenwoordiger, jeugdige, bron, antwoord, handeling, tijdstip | bewijs, geen toegang |
| `bevoegdheidsblokkade` en opheffing | persoon, jeugdige, reden (code), medewerker | gaat boven de bron |
| `jeugdtoewijzing_consulent` | aanvraag, medewerker, sinds | bepaalt toegang |
| `andere_gezagsouder` | aanvraag, uitkomst, medewerker, tijdstip | laatste rij telt |
| `jeugdbeoordeling` | aanvraag, versie, onderwerpen, verantwoordelijke professional | eigen onderwerpen |
| `jeugddocument` | aanvraag, soort, herkomst, sha256, vrijgegeven op | object in dezelfde bucket per gemeente, eigen voorvoegsel |
| `jeugdbesluit` | aanvraag, versie, voorziening, omvang, vastgesteld door, dagtekening | |
| `jeugdbericht` | aanvraag, geadresseerde, soort, momentopname | openen vraagt een verse toets |
| `jeugdtoewijzing`, `jeugd_uitgaand_bericht`, `jeugdretour` | toewijzingsnummer, identificatie, XML, stand | [F] het nummer is uniek per gemeente per domein (B-061 TR332) |
| `jeugdtaak` | aanvraag, soort, aanleiding, afgehandeld | |
| `jeugdsluiting` | aanvraag, medewerker, tijdstip, aantal antwoorden van de aanbieder | meer antwoorden dan toen: een taak |

Bestaande tabellen die veranderen: `audit` krijgt een kolom `namens` (leeg toegestaan), `team` een kolom `domein` (standaard `wmo`), en
`bewaarcategorie` een kolom `domein`, met één categorie per domein en resultaat. `persoon` verandert niet, zoals ADR-0024
al zei.

### Audit

[F] Een auditregel heeft nu actor, handeling, object, doel en tijdstip. De uitkomst zit in de naam van de handeling
(`... geweigerd`). "Namens wie" ontbreekt (`apps/api/src/audit/audittrail.ts`). [P] Eén kolom erbij, `namens`, met het interne
ID van het kind, ook bij een weigering waar het kind bekend is. De uitkomst blijft in de handeling, dan veranderen de Wmo-regels niet. Het domein volgt uit het
doel. [F] Een wijziging aan `audit` raakt het herstel uit een oudere back-up (LES-0014); de migratie krijgt daarom een
test met zo'n back-up.

## Hergebruik per onderdeel

De classificatie is **voorlopig** en wordt na de bouw opnieuw vastgesteld. "Techniek", "proces" en "regels" staan
apart: iets kan technisch passen en juridisch niet. De vier klassen: **ongewijzigd**, **uitgebreid** (voor beide
domeinen), **eigen Jeugd** en **onbewezen**.

| # | Onderdeel | Techniek | Proces | Juridische regels |
| --- | --- | --- | --- | --- |
| 1 | Personen en vertegenwoordiging | uitgebreid | eigen Jeugd | eigen Jeugd |
| 2 | Zaken en taken | onbewezen | eigen Jeugd | eigen Jeugd |
| 3 | Documenten | ongewijzigd | eigen Jeugd | eigen Jeugd |
| 4 | Communicatie | uitgebreid | uitgebreid | uitgebreid (Awb), toets eigen Jeugd |
| 5 | Teams en autorisaties | uitgebreid | uitgebreid | eigen Jeugd |
| 6 | Besluitvorming | onbewezen | eigen Jeugd | eigen Jeugd; Awb-termijnen deels gedeeld |
| 7 | Berichtenverkeer | uitgebreid | uitgebreid | eigen Jeugd (iJw) |
| 8 | Auditing | uitgebreid | ongewijzigd | eigen Jeugd (doelen) |
| 9 | Archivering | uitgebreid | uitgebreid | eigen Jeugd (categorie) |

### 1. Personen en vertegenwoordiging

- **Nu:** `apps/api/src/personen/application/personenopslag.ts`, `apps/api/src/personen/application/brp.ts`,
  `apps/api/src/personen/domain/koppelen.ts`, `apps/api/src/personen/adapters/testinwoners.ts`.
- **Gedeeld contract:** persoon zoeken en koppelen op BSN; `Brp.bevraag`.
- **Wmo-aanname:** [F] wie inlogt, is de cliënt (`apps/api/src/wmo-melding/application/eigen-zaak-inzien.ts`). `betrokkenheid` kent alleen
  `cliënt` en `melder namens`. De BRP-poort geeft geen ouders, kinderen of gezag.
- **Jeugdbehoefte:** kind, ouder en gezag los van elkaar, en een toets per handeling.
- **Oplossing** [P]**:** een tweede poort `Gezagsbron` in `personen` (over wie heeft deze persoon gezag; wie heeft gezag over dit kind).
  De regel wat dat betekent, staat in `jeugd`.
- **Risico:** een persoon die al in de Wmo bestaat, verraadt bij het koppelen dat er een Wmo-zaak is.
- **Bewijstest:** dezelfde aanvraag met en zonder bestaande Wmo-persoon geeft hetzelfde antwoord, dezelfde velden en
  dezelfde auditregels voor de ouder.

### 2. Zaken en taken

- **Nu:** tabel `melding` met verplichte verwijzingen vanuit `taak`, `document` en `aanvraag`
  (`apps/api/src/database/schema.ts`); `apps/api/src/wmo-melding/domain/taak.ts`,
  `apps/api/src/wmo-melding/application/taakopslag.ts`, `apps/api/src/wmo-melding/application/melding-oppakken.ts`.
- **Gedeeld contract:** geen. Wel een patroon: eerst de lock, dan toetsen (ADR-0033), afgeleide eigenaar (ADR-0029).
- **Wmo-aanname:** [F] een zaak is een melding met een onderzoekstermijn van zes weken; een taak hoort bij een melding.
- **Jeugdbehoefte:** aanvraag met acht weken, meer betrokkenen, een taak voor bevoegdheid.
- **Oplossing** [P]**:** eigen tabellen en use cases. Het patroon kopiëren we; pas als de kopie aantoonbaar gelijk is, wordt het gedeeld.
- **Risico:** dubbele code die uit elkaar loopt. In het bewijsrapport tellen we de regels die gelijk bleven.
- **Bewijstest:** twee gelijktijdige transacties op dezelfde Jeugdzaak (de aanpak van LES-0015) en de grenzentest.

### 3. Documenten

- **Nu:** `apps/api/src/objectopslag/`, `apps/api/src/wmo-melding/domain/document.ts`,
  `apps/api/src/wmo-melding/application/documenten-consulent.ts`, `apps/api/src/wmo-melding/application/documenten-inwoner.ts`.
- **Gedeeld contract:** de opslag van een object met controlegetal en Object Lock.
- **Wmo-aanname:** [F] documentsoorten en onderwerpen zijn van de Wmo; het object staat vijftien jaar vast (ADR-0030).
- **Jeugdbehoefte:** eigen soorten, een verse toets bij elke download, twintig jaar.
- **Oplossing** [P]**:** dezelfde opslag met een termijn als parameter; eigen metadata en use cases.
- **Risico:** een lock van vijftien jaar beschermt een Jeugddocument de laatste vijf jaar niet meer. De termijn staat nu op de hele bucket.
- **Bewijstest:** ouder verliest gezag tussen lijst en download, en krijgt geen byte.

### 4. Communicatie

- **Nu:** `apps/api/src/wmo-melding/application/berichten.ts`, `apps/api/src/kennisgeving/` (tot J6 in `wmo-melding`),
  `apps/api/src/wmo-melding/domain/kennisgeving.ts`, `apps/api/src/kennisgever/`.
- **Gedeeld contract:** wachtrij, 48 uur, pogingen, mail zonder inhoud.
- **Wmo-aanname:** [F] een bericht is van één persoon, en die mag het altijd openen; de verzender toetst geen
  bevoegdheid. De soorten en datums staan vast in de code en in checks op de tabel.
- **Jeugdbehoefte:** toetsen vlak voor het mailen en bij het openen; een mail die het kind en Jeugd niet noemt.
- **Oplossing** [P]**:** de kennisgever krijgt per domein een bron met één extra vraag: mag dit nog? Nee geeft de uitkomst "niet
  verstuurd, niet meer bevoegd".
- **Risico:** [Q] 6: hoe concreet moet de mail zijn vanaf 2027-01-01 (B-007 art. 2:10 lid 2), zonder "Jeugd" te noemen in een
  gedeelde mailbox?
- **Bewijstest:** gezag eindigt tussen klaarzetten en mailen; Mailpit blijft leeg en een oude link geeft niets.

### 5. Teams en autorisaties

- **Nu:** `apps/api/src/wmo-melding/domain/rol-doel.ts`, `apps/api/src/wmo-melding/domain/doel.ts`,
  `apps/api/src/authenticatie/token-controle.ts`, `apps/api/src/wmo-melding/adapters/database/team-opslag.ts`,
  `apps/api/src/beheer/`.
- **Gedeeld contract:** rol, relatie en doel samen, server-side.
- **Wmo-aanname:** [F] rollen hebben geen domein. Een `besluitvormer` ziet elk besluit van de gemeente. Teams hebben geen domein. De
  controle "nog werk in dit team" telt alleen meldingen (`apps/api/src/beheer/adapters/database/beheer-opslag.ts`).
- **Jeugdbehoefte:** een Wmo-besluitvormer mag een Jeugdbesluit niet zien, ook geen teller.
- **Oplossing** [P]**:** eigen rollen `jeugdconsulent`, `jeugdteamleider` en `jeugdbesluitvormer`; een domein bij het team; "nog werk" vraagt elk domein.
  Iemand mag beide rollen hebben, maar elk scherm en elke query blijft binnen één domein.
- **Risico:** een nieuwe rol komt op meer plekken terug dan de routes: realms, BFF, `GET /ik` (LES-0019).
- **Bewijstest:** de matrix van zes tokens tegen alle routes van beide domeinen, automatisch uit de routelijst.

### 6. Besluitvorming

- **Nu:** `apps/api/src/wmo-aanvraag/application/beschikking-voorbereiden.ts`,
  `apps/api/src/wmo-aanvraag/application/vaststellen.ts`, `apps/api/src/wmo-aanvraag/domain/beslistermijn.ts`,
  `apps/api/src/wmo-aanvraag/domain/conceptbeschikking.ts`.
- **Gedeeld contract:** voorbereiden en vaststellen door twee mensen; versie meesturen; alles in één transactie.
- **Wmo-aanname:** [F] een aanvraag kan pas na het onderzoek, met twee weken beslistermijn; het sjabloon noemt Wmo-artikelen; vaststellen rondt de zaak af.
- **Jeugdbehoefte:** acht weken vanaf de aanvraag; de uitkomst over de andere ouder als voorwaarde; een inhoudelijk
  oordeel van een deskundige.
- **Oplossing** [P]**:** eigen besluit. Alleen de kalender en de rekenregel voor de bezwaartermijn (Awb, voor beide gelijk) worden gedeeld.
- **Risico:** [F] een gemeente moet in de verordening uitwerken wat eigen mogelijkheden zijn (B-024 art. 2.9; B-065). Die
  verordening hebben onze fictieve gemeenten niet. Daarom kent de PoC alleen toe en wijst ze nooit af.
  Aangevuld op 2026-12-31: afwijzen kan nu wel, met die grond alleen als de gemeente het artikel invulde (R-093 van jeugd, ADR-0055).
- **Bewijstest:** dezelfde persoon kan niet voorbereiden en vaststellen; zonder uitkomst over de andere ouder geen besluit.

### 7. Berichtenverkeer

- **Nu:** `apps/api/src/wmo-aanvraag/application/ketenverzender.ts`, `apps/api/src/wmo-aanvraag/application/keten.ts`,
  `apps/api/src/wmo-aanvraag/application/berichtenformaat.ts`, `apps/api/src/wmo-aanvraag/adapters/iwmo/`,
  `apps/api/src/wmo-aanvraag/adapters/keten/nagebootste-keten.ts`, `apps/api/src/wmo-aanvraag/domain/retourtermijn.ts`.
- **Gedeeld contract:** `Keten` (aanbieden, retour ophalen) en `Berichtenformaat` (maken, lezen) zijn al los van de Wmo-inhoud.
- **Wmo-aanname:** [F] de verzender importeert Wmo-doelen en -taken, en de taak hangt aan een melding.
- **Jeugdbehoefte:** [F] iJw 3.2 is in productie, zonder opvolger in ontwikkeling (B-061). [F] Eén retour per bericht (IV028), binnen
  drie werkdagen (OP090), een unieke identificatie (TR056), en opnieuw versturen houdt het toewijzingsnummer (IV066):
  dezelfde regels als iWmo. [F] Nieuw: de gezagsdrager gaat mee als relatie (OP001, OP002), met naam en een adres of
  telefoonnummer (OP130), en alleen als dat nodig is (OP076). [F] Een ouder krijgt relatiesoort 10, een voogd 11 (B-062).
- **Oplossing** [P]**:** het verzendproces wordt een gedeelde module zodra Jeugd het echt gebruikt. Elk domein houdt eigen tabellen, formaat en taak.
- **Risico:** het verplaatsen van werkende Wmo-code. Daarom een aparte PR zonder ander gedrag. Twee ouders op verschillende
  adressen: het bericht mag een geheim adres niet bij de ander brengen, en [F] het berichtenverkeer wordt niet gebruikt
  als dat de veiligheid ernstig in gevaar brengt (OP003).
- **Bewijstest:** één testset voor het verzendproces die voor beide domeinen draait, en de bestaande Wmo-tests ongewijzigd groen.

### 8. Auditing

- **Nu:** `apps/api/src/audit/audittrail.ts`, `apps/api/src/wmo-melding/application/raadplegingen-bekijken.ts`,
  `apps/api/src/wmo-melding/adapters/database/raadplegingen-opslag.ts`.
- **Gedeeld contract:** één regel per handeling, alleen interne ID's, alleen toevoegen.
- **Wmo-aanname:** [F] `audittrail.ts` importeert de doelen uit `wmo-melding`. "Wie zag mijn gegevens" zoekt alleen in Wmo-objecten.
- **Jeugdbehoefte:** namens wie; eigen doelen met een Jeugdgrondslag.
- **Oplossing** [P]**:** elk domein levert zijn doelen; `audit` kent de optelsom en krijgt `namens`.
- **Risico:** "Wie zag mijn gegevens" zou Jeugd stil weglaten. [P] In deze PoC zegt het scherm "Alleen raadplegingen voor de Wmo"; Jeugd
  erbij is een aparte keuze, want een ouder zou dan ook zien wie de andere ouder is ([Q] 7). Sinds 2026-12-30 staat Jeugd er wel in, zonder de andere ouder.
- **Bewijstest:** elke route van Jeugd geeft per uitkomst precies de verwachte regel, en geen regel bevat een BSN, naam of hulpvraag.

### 9. Archivering

- **Nu:** `apps/api/src/archief/domain/bewaartermijn.ts`, `apps/api/src/archief/adapters/database/bewaring-opslag.ts`,
  `apps/api/src/archief/adapters/database/vernietig-opslag.ts`, `apps/api/src/archief/domain/vernietigingslijst.ts`.
- **Gedeeld contract:** de termijn volgt uit de categorie en de laatste vastlegging.
- **Wmo-aanname:** [F] één categorie per resultaat voor de hele gemeente; de SQL noemt Wmo-tabellen; "afgerond" is een melding met een beschikking.
- **Jeugdbehoefte:** [F] 8.1.2, individuele jeugdhulpvoorziening verstrekt: vernietigen na twintig jaar, of zoveel langer als de
  zorg van een goed jeugdhulpverlener vraagt, en eerder op verzoek (B-052). [F] Een geweigerde aanvraag valt onder 8.2,
  een ingetrokken onder 8.4.1 (B-069).
- **Oplossing** [P]**:** `domein` bij de categorie, en een poort waarmee het domein de laatste vastlegging en open punten levert. Een
  Jeugdzaak zonder categorie toont "geen categorie, wordt niet vernietigd".
- **Risico:** [F] het Wmo-vernietigen verwijdert een persoon als geen Wmo-tabel meer naar hem wijst. Zodra Jeugd ook naar die persoon wijst,
  faalt dat op de database en blijft de Wmo-zaak staan, of verdwijnt er bewijs. Dit moet opgelost zijn in de **eerste** PR met een Jeugdtabel.
- **Bewijstest:** een persoon met een oude Wmo-zaak en een open Jeugdzaak: de Wmo-zaak gaat weg, de persoon blijft, en
  de verklaring en de uitvoer noemen Jeugd niet.

### Grootste onzekerheden en de kleinste proef

| # | Onzekerheid | Kleinste proef | Verandert het plan als |
| --- | --- | --- | --- |
| O1 | Is een verse gezagstoets bij elk verzoek snel en bruikbaar genoeg? | Nagebootste bron met een instelbare vertraging, één route, meten | het scherm merkbaar traag wordt: dan één vraag per scherm, nooit per sessie |
| O2 | Blijft het verzendproces hetzelfde als je de Wmo-imports eruit haalt? | Alleen `ketenverzender.ts` op een lokale branch verplaatsen en de bestaande tests draaien | de Wmo-tests moeten veranderen: dan een eigen verzender voor Jeugd. **Gedaan in J7, gelukt**; zie onder de tabel |
| O3 | Past de JW301 met een gezagsdrager door de XSD met onze XML-code? | Eén voorbeeldbericht als test, zonder database | de adapter meer dan de relatie en het product moet wijzigen. **Gedaan op 2026-12-22, gelukt**; zie onder de tabel |
| O4 | Overleeft het herstel de kolom `namens`? | Alleen de migratie, met `scripts/ci/test-herstel-schema.sh` op een back-up van ervoor | het herstel faalt: dan een aparte tabel naast `audit`. **Gedaan op 2026-12-22, gelukt**; zie onder de tabel |
| O5 | Kunnen twee domeinen één persoon delen zonder iets te verraden? | De persoon-met-twee-zaken als integratietest, vóór het eerste scherm | tijd, foutcode of audit verschilt |
| O6 | Hoeveel van de aanvraag en het besluit is echt gelijk? | Na stap J6 de twee use cases naast elkaar leggen | meer dan de Awb-rekenregels gelijk is: dan pas extraheren |

**Uitkomst O2** [F]: ja. Het proces staat in `apps/api/src/berichtenverkeer/` en in de tests van de Wmo veranderden alleen de paden van
imports. Van de 321 regels van de verzender bleven er ongeveer 60 bij de Wmo: het doel, de naam in de audit en de taak bij de melding.

**Uitkomst O3** [F]: een JW301 uit onze eigen XML-code, met een ouder als relatie, is geldig volgens de XSD van iJw 3.2.0. Naast de
relatie en het product veranderen alleen de namespaces en de berichtcode. De XSD laat ook een bericht **zonder** gezagsdrager door, en
een gezagsdrager zonder adres of telefoonnummer. Die eisen (B-061 OP002 en OP130) toetsen we dus zelf (R-044).

**Uitkomst O4** [F]: met een extra kolom `namens` in `audit` slaagt `scripts/ci/test-herstel-schema.sh`, ook voor back-ups van vóór die
kolom. Een waarde in `namens` van na de back-up staat er na het herstel nog. Beide proeven waren lokaal; er staat niets van in de repository.

**Uitkomst O6** [F], na J6: de use cases en regels voor het besluit van beide domeinen naast elkaar gelegd, op regels die letterlijk gelijk zijn
(zonder commentaar, imports en losse haakjes):

| Wmo | Jeugd | Regels bij Jeugd | Letterlijk gelijk |
| --- | --- | --- | --- |
| `beschikking-voorbereiden.ts` | `besluit-voorbereiden.ts` | 139 | 9 |
| `vaststellen.ts` | `jeugdbesluiten.ts` | 203 | 12 |
| `conceptbeschikking.ts` | `domain/besluit.ts` | 204 | 30 |

De opzet is dezelfde: een versie meesturen, eerst de lock, dan toetsen, dan alles in één transactie. De inhoud niet. Gelijk zijn de controle op
de datums en de zin over bezwaar en ondertekening. [P] Daarom halen we niets uit elkaar; het telt mee in het bewijsrapport. De meting vindt alleen
letterlijk gelijke regels en zegt dus niets over code die hetzelfde doet in andere woorden.

## Dreigingsmodel

Methode: wie wil wat, langs welke weg. `docs/dreigingsmodel/portaal.md` blijft gelden. De tests staan in de laatste kolom;
elk misbruikpad krijgt er minstens één.

| # | Misbruik | Weg | Maatregel [P] | Test |
| --- | --- | --- | --- | --- |
| D1 | Ex-partner zonder gezag zoekt het kind | portaal, geraden ID, oude link | toets per handeling, zelfde 404 en tekst als "bestaat niet" | N1; elke route met een vreemd ID |
| D2 | Ouder verloor gezag maar heeft nog een sessie, open tabblad of link | cache, terugknop, download | geen bevoegdheid in de sessie; `no-store`; geen los te gebruiken downloadadres | N3a, N3c; `terug-na-uitloggen` voor Jeugd |
| D3 | Mail verraadt dat er iets met een kind is | gedeelde mailbox | geen kind, zaak of Jeugd in onderwerp en tekst; toets vóór elke poging | N3b; vaste lijst verboden woorden |
| D4 | Adres van een ouder of kind komt bij de ander | beschikking, bericht, toewijzing | adres van de andere ouder nooit in het portaal; het bericht alleen met wat de standaard eist | veldenlijst per antwoord; twee ouders op twee adressen |
| D5 | Wmo-medewerker is nieuwsgierig naar Jeugd, of andersom | directe API, zoeken, tellers, taken, `/besluiten` | eigen rollen, tabellen en queries; geen teller over domeinen heen | N4, beide kanten |
| D6 | Het bestaan van een zaak lekt | andere foutcode, tijd, "persoon bestaat al", "nog werk in dit team" | gelijke antwoorden; beheer zegt alleen "nog werk" | N4, en tijdvergelijking als waarneming, niet als poort |
| D7 | Tegenstrijdige ouders gebruiken het systeem tegen elkaar | aanvraag buiten de ander om | geen vaststelling zonder vastgelegde uitkomst | N2 |
| D8 | Medewerker zet een blokkade of uitkomst om te hinderen of te helpen | werkplek | reden verplicht, auditregel, opheffen is een nieuwe rij | audit per stap |
| D9 | Vervalst of dubbel retourbericht | keten | afzender en identificatie toetsen, precies één keer verwerken | N6 |
| D10 | BSN's raden | aanvraagformulier | geen veld voor een BSN | invoer met extra veld wordt geweigerd |
| D11 | Gevoelige inhoud in logs of fouten | hulpvraag in een exceptie of XML | vaste foutteksten; logtest met herkenbare inhoud | run met een merkwoord dat nergens in logs, audit en mail mag staan |
| D12 | Gemeente A vraagt iets van gemeente B | token, ID | database per gemeente uit de issuer | bestaande test, uitgebreid met Jeugd |
| D13 | Gezagsbron staat stil en iemand maakt de toets losser | storing | dicht bij storing; geen instelling om hem uit te zetten | bron uit, alle routes dicht, wel een auditregel |

**Wat het simuleren wel en niet bewijst.** De nagebootste gezagsbron bewijst dat onze code de zes antwoorden goed verwerkt en
opnieuw vraagt. Ze bewijst niet dat de echte bron juist, compleet of op tijd is, of dat wij erop mogen aansluiten. De
nagebootste keten bewijst dat ons bericht door de XSD komt en dat retouren en storingen goed gaan. Ze bewijst niet dat
een aanbieder het bericht accepteert, of dat VECOZO het doorlaat. De gesimuleerde DigiD zegt niets over het vereiste
betrouwbaarheidsniveau; [F] met DigiD Machtigen was het nodige niveau begin 2026 nog niet te halen (B-068). [F] Digitaal vertegenwoordigen van een kind was begin 2026 nog een pilot; het ministerie
verwachtte het per 2026-07-01 voor kinderen tot twaalf (B-068). [Q] Of dat gelukt is, heb ik niet kunnen vaststellen.

## Scenario's

Concept, nog geen specificatie. Na akkoord worden het concept-cases in `docs/context/jeugd/wacht-op-plan/` en een concept-feature in
`docs/ontwerp/concept-specificaties/`. Ouder O heeft gezag, kind K is geboren op 2016-05-01, consulent C heeft de zaak.

### De positieve route

```gherkin
Scenario: P1 Een ouder met eenhoofdig gezag krijgt jeugdhulp voor een kind van tien
  # B-057 1:245, 1:253i lid 3; B-007 4:13, 3:41; B-063; B-061 IV028, OP002; B-052 8.1.2
  Gegeven ouder O heeft volgens de gezagsbron alleen het gezag over kind K, tien jaar oud
  En O stemde in met berichten via het portaal
  Als O op 2027-02-08 jeugdhulp aanvraagt voor K
  Dan krijgt O een ontvangstbevestiging met de uiterste beslisdatum 2027-04-05 en de vertrouwenspersoon
  Als consulent C de aanvraag oppakt, beoordeelt en een toekenning voorbereidt
  En besluitvormer B haar vaststelt
  Dan ziet O de beschikking in het portaal en noemt de mail K en Jeugd niet
  En krijgt de aanbieder één toewijzing met K als cliënt en O als gezagsdrager
  Als de aanbieder een retourbericht zonder retourcodes stuurt
  Dan is de toewijzing geaccepteerd en kan C het dossier sluiten
  En staat bij het dossier categorie 8.1.2, twintig jaar, met de vroegste dag van vernietigen
```

Audit bij P1: een regel per handeling van O met `namens` K; vaststelling van bevoegdheid, aanvragen, oppakken,
beoordelen, vaststellen, toewijzen, elke verzendpoging, retour en sluiten. Geen regel met inhoud.

### De negatieve scenario's

Bij alle weigeringen geldt: de aanvrager ziet één neutrale tekst, en er ontstaat geen zaak, persoon, taak, bericht, mail of ketenbericht.

```gherkin
Scenario: N1 Een ouder zonder gezag probeert het toch
  # B-057 1:245, 1:377c; B-064
  Gegeven ouder Z is ouder van K maar heeft geen gezag
  En er loopt een aanvraag voor K van ouder O
  Als Z het portaal opent, het nummer van de zaak gebruikt, een document downloadt of voor K aanvraagt
  Dan krijgt Z elke keer hetzelfde antwoord als bij een zaak die niet bestaat
  En leest Z dat vragen over een kind bij de gemeente gesteld kunnen worden
  En krijgt O geen bericht over de poging

Scenario: N2 Gezamenlijk gezag en de andere ouder maakt bezwaar
  # B-057 1:253i lid 1, 1:253a; B-007 4:8; B-066; [Q] 1
  Gegeven O en P hebben samen gezag over K en O vroeg aan
  Als C vastlegt dat P bezwaar heeft
  Dan kan B de toekenning niet vaststellen
  En staat bij de zaak een taak voor een menselijke beoordeling
  En ziet O niet wat P heeft gezegd

Scenario: N2b Niets bekend over de andere ouder
  # B-057 1:253i lid 1; [P] JB5
  Gegeven O en P hebben samen gezag en over P is niets vastgelegd
  Als B probeert vast te stellen
  Dan kan dat niet, en is de reden "over de andere ouder is nog niets vastgelegd"

Scenario: N2c Het gezag is niet te bepalen
  # B-067
  Gegeven de gezagsbron zegt "niet te bepalen" voor K
  Als O voor K wil aanvragen
  Dan toont het portaal K niet en verwijst het naar de gemeente
  En staat in de audit een weigering zonder de reden voor O

Scenario: N3a Het gezag eindigt tijdens de sessie
  # B-057 1:245; B-020 art. 5 lid 1 en 32
  Gegeven O is ingelogd en heeft de zaak van K open
  Als het gezag van O eindigt en O op een knop, link of de terugknop drukt
  Dan krijgt O niets meer van K te zien en wordt er niets opgeslagen

Scenario: N3b Het gezag eindigt nadat de kennisgeving klaarstaat
  # B-007 2:10
  Gegeven de beschikking is bekendgemaakt en de mail is nog niet verstuurd
  Als het gezag van O eindigt voordat de kennisgever aan de beurt is
  Dan gaat er geen mail uit en krijgt C een taak om de bekendmaking te beoordelen

Scenario: N3c Het gezag eindigt voor de download en de verzending
  # B-057 1:245; B-020 art. 32; B-061 OP002
  Gegeven O ziet een document in de lijst en een toewijzing staat klaar om opnieuw te gaan
  Als het gezag van O eindigt
  Dan krijgt O het document niet
  En gaat de toewijzing niet weg met O als gezagsdrager, maar ontstaat een taak

Scenario: N4a Een Wmo-medewerker zoekt een Jeugdzaak
  # B-001 5.1.1 lid 4; B-024 7.4.0
  Gegeven O is cliënt in een Wmo-zaak en ouder in een Jeugdzaak
  Als de Wmo-consulent, -teamleider, -besluitvormer of beheerder zoekt, telt, een lijst opent of het nummer van de Jeugdzaak gebruikt
  Dan is nergens te zien dat er iets bij Jeugd loopt

Scenario: N4b Een Jeugdmedewerker zoekt een Wmo-zaak
  # B-020 art. 5 lid 1 onder b en c; [Q] 9
  Gegeven dezelfde O
  Als de jeugdconsulent, -teamleider of -besluitvormer hetzelfde doet voor de Wmo-zaak
  Dan is nergens te zien dat er iets bij de Wmo loopt

Scenario: N4c Dezelfde persoon in een andere gemeente
  # B-024 art. 1.1 (woonplaats); B-020 art. 32
  Gegeven K heeft een zaak in Vlietdorp
  Als een jeugdconsulent van Heuvelstad het nummer van de zaak of het document gebruikt
  Dan bestaat die zaak daar niet, en schrijft alleen Heuvelstad een auditregel

Scenario: N4d Een medewerker met beide rollen
  # B-020 art. 5 lid 1 onder b; P6 en P7
  Gegeven een medewerker is Wmo-consulent en jeugdconsulent en heeft alleen de Wmo-zaak van O
  Als die medewerker in de Wmo-schermen werkt of het nummer van de Jeugdzaak gebruikt
  Dan staat er in de Wmo-schermen niets van Jeugd en blijft de Jeugdzaak dicht

Scenario: N4e Een inwoner met twee hoedanigheden
  # B-020 art. 5 lid 1 onder b; B-057 1:245
  Gegeven O is cliënt in een Wmo-zaak en verliest het gezag over K
  Als O het portaal opent
  Dan ziet O de eigen Wmo-zaak zoals altijd en niets meer van K

Scenario: N5 Het kind wordt twaalf tijdens de zaak
  # B-058 5 lid 4 onder b
  Gegeven K wordt twaalf en de zaak loopt nog
  Als O daarna de zaak opent
  Dan verwijst het portaal naar de gemeente en heeft C een taak
  En lopen termijn, besluit en toewijzing gewoon door

Scenario: N6a Hetzelfde retourbericht komt twee keer
  # B-061 IV028, TR056
  Gegeven de toewijzing is afgekeurd en C heeft een taak
  Als hetzelfde retourbericht opnieuw binnenkomt
  Dan verandert er niets en is er nog steeds één taak

Scenario: N6b Een retourbericht komt te laat of na het sluiten
  # B-061 OP090, OP080
  Gegeven C stuurde een nieuw bericht omdat het retour uitbleef, of het dossier is gesloten
  Als het oude retourbericht alsnog binnenkomt
  Dan hoort het bij het oude bericht en blijft de stand van het nieuwe staan
  En krijgt het team bij een gesloten dossier een taak, zonder dat het dossier vanzelf opengaat

Scenario: N6c Afgekeurd, hersteld en niet dubbel verzonden
  # B-061 OP286, IV066
  Gegeven de toewijzing is afgekeurd
  Als C twee keer snel achter elkaar op opnieuw versturen drukt
  Dan gaat er één nieuw bericht weg met een nieuwe identificatie en hetzelfde toewijzingsnummer

Scenario: N6d Herverdelen tijdens de behandeling
  # B-020 art. 5 lid 1 en 32; ADR-0027
  Gegeven C heeft de beoordeling open
  Als de teamleider de zaak aan consulent D geeft en C daarna opslaat
  Dan wordt er niets opgeslagen en ziet C de zaak niet meer
  En zijn de open taken van D
```

### Wat elk negatief scenario bewijst

| Scenario | Zichtbaar | Audit | Mag niet gebeuren |
| --- | --- | --- | --- |
| N1 | neutrale tekst | `... geweigerd`, actor Z, `namens` K als K bekend is | bericht aan O; naam van K; verschil met "bestaat niet" |
| N2, N2b | medewerker: de reden. Ouder: "in behandeling" | poging tot vaststellen geweigerd | besluit, bericht, toewijzing |
| N2c | verwijzing naar de gemeente | vaststelling met het antwoord van de bron | een lege zaak of een automatische taak zonder contact |
| N3a, N3c | neutrale tekst | weigering per poging | nog één byte uit cache of opslag |
| N3b | taak voor C | `kennisgeving niet verstuurd` | mail; een poging elke tien seconden |
| N4a tot en met N4e | niets van het andere domein of de andere gemeente | weigering in het domein en de gemeente van de vrager | teller, naam, andere foutcode, een gezamenlijke lijst |
| N5 | verwijzing; taak voor C | toegang geweigerd, taak gemaakt | de termijn stopt |
| N6a tot en met N6d | één stand, één taak | elke ontvangst en poging | tweede toewijzingsnummer, dubbele zending, vanzelf heropenen |

### Goedkeuring

1. Matthijs beslist over dit plan. Pas daarna schrijf ik regels, cases en ADR's, als concept.
2. De regels krijgen de volgende vrije nummers na R-036, de cases een voorlopig nummer `V-J…`.
3. Per ADR een eigen akkoord. De concept-cases keurt Matthijs goed met een script dat ze naar `golden-cases/` zet, zoals bij stap 10.
4. De feature zet Matthijs zelf in `tests/specificaties/`. Ik wijzig geen goedgekeurde case of specificatie.

## Stappen voor de bouw

Pas na akkoord. Elke PR is zelf te demonstreren en terug te draaien. Omvang: S, M of L ten opzichte van elkaar. Tests komen eerst.

| Stap | Resultaat voor de gebruiker | Wat verandert er | Hangt af van | Risico | Omvang |
| --- | --- | --- | --- | --- | --- |
| J1 | Regels, cases, ADR's en dreigingsmodel om goed te keuren | alleen `docs/` | akkoord op dit plan | verkeerde uitleg van de wet | M |
| J2 | Geen zichtbaar verschil; de basis is veilig om op te bouwen | `namens` in audit, doelen per domein, domein bij team, persoon blijft als Jeugd hem kent | J1 | herstel, Wmo-regressie | M |
| J3 | Ouder met gezag vraagt aan en ziet "mijn aanvraag"; ouder zonder gezag krijgt niets | poort `Gezagsbron`, module `jeugd`, eerste tabellen, routes, twee portaalschermen, testpersonen | J2 | D1, D2, D6 | L |
| J4 | Jeugdconsulent ziet de eigen werkvoorraad en pakt op; Wmo ziet niets | rollen in realms en BFF, werkvoorraad, zaakscherm | J3 | D5, inlogpoort | M |
| J5 | Beoordelen, één document, uitkomst over de andere ouder | beoordeling, document, taak, gezamenlijk gezag | J4 | D4, D7 | L |
| J6 | Een besluit, een bericht en een veilige mail | besluit, bericht, kennisgever met bron per domein | J5 | D3, bekendmaking | L |
| J7 | Geen zichtbaar verschil | verzendproces los van Wmo, zonder ander gedrag | J6 | Wmo-regressie | M |
| J8 | Toewijzing bij de aanbieder, afkeur en herstel zichtbaar | iJw-adapter, XSD's ophalen, toets op een geldig bericht al bij het aanbieden, retour, taak met reden, opnieuw versturen | J7 | dubbel verzenden | L |
| J9 | Dossier sluiten met bewaartermijn | sluiten, categorie 8.1.2 (ook voor de iJw-berichten), termijn niet vóór de einddatum van de toekenning, poort van archief | J8 | te vroeg sluiten | S |
| J10 | Demo en bewijsrapport | acceptatielaag, toegankelijkheid, demo, metingen | J9 en de goedgekeurde feature | tijd in CI | M |

| Stap | Acceptatietest | Demo | Terugdraaien |
| --- | --- | --- | --- |
| J1 | controles op regels en bronnen | lezen | revert |
| J2 | herstel uit een oudere back-up; persoon met twee domeinen; alle Wmo-tests | geen | code terug; lege kolommen mogen blijven |
| J3 | P1 tot en met de bevestiging, N1, N2c, N3a, N4c | O en Z naast elkaar | routes uit de module; geen Wmo-tabel geraakt |
| J4 | N4a, N4b, N4d, N4e, N6d | twee medewerkers, twee domeinen | rollen uit de realm |
| J5 | N2, N2b, N3c (document), N5 | gezamenlijk gezag met bezwaar | revert; tabellen blijven leeg |
| J6 | P1 tot en met de mail, N3b | mail in Mailpit | bron Jeugd uit de kennisgever |
| J7 | de bestaande tests, zonder één wijziging in verwachting | geen | revert van één PR |
| J8 | P1 tot en met geaccepteerd, N3c (verzending), N6a tot en met N6c | afkeur, taak, herstel | bron Jeugd uit de verzender |
| J9 | sluiten geweigerd met iets open; 8.1.2 en geen categorie | dossier van begin tot eind | revert |
| J10 | alles via de API, een kleine keuze via de browser | volledige route | n.v.t. |

- **J3 is de eerste echte plak**, van portaal tot database en audit, voor een bevoegde én een geweigerde ouder. Blijkt daar dat O1 of O5
  niet lukt, dan stop ik en leg ik route B voor.
- [P] De proeven O3 en O4 doe ik lokaal tijdens J1. Ze komen pas met hun eigen stap in de repository.
- Raakt een stap `infra/` of de database, dan draait de volle run. Fixes bundel ik per push.

**Migraties en nummers.** [F] Eerstvolgend vrij op de onderzochte commit: migratie 0043, ADR-0042, GC-192, R-037. Wie het eerst op `main` komt, krijgt het nummer.
PR #521 (feestdagentabel) raakt dezelfde kalendercode; J2 begint daarom na die merge.

### Agents en integratie

[P] Deze onderzoeken kunnen los van elkaar door aparte agents, elk met alleen een verslag als uitkomst:

1. JW301 en JW302 per element en regel tegen de WMO301 en WMO302 (O3).
2. De testpersonen: [F] in de testset van B-030 staan kinderen van tien met verschillende gezagssituaties, zoals Lg01_180 (geboren
   2016-05-01, moeder zonder gezamenlijk gezag) en Lg01_110 (geboren 2016-12-31, ouders gehuwd, indicatie gezag 2). [A]
   Alleen de overzichtsregels zijn gelezen, niet de hele persoonslijsten.
3. Een tegenlezer die alleen de beslismatrix en de tests krijgt, en probeert erlangs te komen.
4. Rechtspraak onder de Jeugdwet over gezamenlijk gezag, als voorwerk voor een jurist.

De bouw doe ik in één draad en in volgorde, want J2 tot en met J9 raken dezelfde bestanden (schema, doelen, scenario's). Eén draad bewaakt de integratie:
nummers, de grenzentest, de Wmo-tests en het beslislogboek in dit plan. Mergen doet Matthijs.

### Schermen

[P] Eén werkplek en één portaal, met per domein eigen schermen in dezelfde rustige opzet als werkplekvariant A en NL
Design System. De kop zegt "Werkplek Jeugd"; de doelbalk noemt rol en doel. Wie beide rollen heeft, kiest een domein; er is geen gezamenlijke lijst.
[F] Nu staat "Werkplek Wmo" en "Mijn Wmo" vast in `apps/werkplek/src/Kop.tsx` en `apps/portaal/src/App.tsx`. We vragen
geen extra gegevens op om een overzicht te vullen: geen school, broers of zussen, of andere hulp.

## Beslissingen voor Matthijs

| # | Beslissing | Advies | Gevolg van een andere keuze |
| --- | --- | --- | --- |
| JB1 | Route A (portaal) of B (balie) | **A**, met eenhoofdig gezag eerst en gezamenlijk gezag in J5 | B is kleiner maar bewijst vertegenwoordiging en berichten niet |
| JB2 | Eigen context `jeugd` met eigen tabellen, of `melding` verbreden | **Eigen context** | Verbreden scheelt eerst code, maar raakt elke Wmo-query en maakt lekken makkelijker |
| JB3 | Eigen Jeugdrollen, of bestaande rollen met een domein bij het team | **Eigen rollen**, plus een domein bij het team | Zonder eigen rollen ziet elke besluitvormer beide domeinen tot elke query is aangepast |
| JB4 | Bevoegdheid bij elke handeling opnieuw vragen, en dicht bij twijfel | **Ja** | Eén keer per sessie is sneller, maar N3a tot en met N3c kunnen dan niet |
| JB5 | Bij gezamenlijk gezag: mag één ouder aanvragen, en wanneer mag je toekennen | **Eén mag aanvragen; toekennen pas na een vastgelegde uitkomst "geen bezwaar gebleken"** | Vooraf beide instemmingen is strenger dan de wet lijkt te vragen; niets vastleggen is te los |
| JB6 | Alleen kinderen onder twaalf | **Ja** | Vanaf twaalf hoort de jeugdige zelf toegang te krijgen; dat is een eigen ontwerp |
| JB7 | `namens` in de audittabel, en het verzendproces pas delen in J7 | **Ja** | Een aparte tabel is veiliger voor het herstel, maar splitst één gebeurtenis over twee plekken |

Eén "akkoord" op alle adviezen is genoeg om J1 te starten. De ADR's uit J1 (domeingrens en rollen, bevoegdheid, gedeeld verzendproces met iJw) krijgen elk nog een eigen akkoord.

**Wat intussen veilig door kan:** de vier onderzoeken hierboven en de proeven O3 en O4, lokaal en zonder PR. Verder niets.

## Vragen voor anderen

Deze blokkeren alleen het genoemde onderdeel. Met synthetische gegevens kan de PoC de voorgestelde keuze [P] tonen.

| # | Vraag [Q] | Voor | Blokkeert |
| --- | --- | --- | --- |
| 1 | Houdt bezwaar van de andere gezagsouder een toekenning onder de Jeugdwet tegen, en welke inspanning moet de gemeente doen om die ouder te bereiken? | jurist | echt gebruik van J5 en J6 |
| 2 | Mag een portaal vooraf opvragen over welke kinderen iemand gezag heeft, en met welke autorisatie? Is digitaal vertegenwoordigen tot twaalf jaar beschikbaar? | privacy officer, architect | echte aansluiting, niet de simulatie |
| 3 | Moet de beschikking ook aan de andere ouder met gezag worden bekendgemaakt (B-007 art. 3:41)? | jurist | wie in J6 een bericht krijgt; [P] nu alleen de aanvrager, met een taak bij gezamenlijk gezag |
| 4 | Is B-024 art. 7.4.0 lid 1 genoeg grondslag om gegevens van kind én gezagsdrager aan de aanbieder te geven? Ik vond geen artikel zoals art. 5.2.1 in de Wmo | privacy officer | echt berichtenverkeer |
| 5 | Kan een kind van tien zelf om hulp vragen, en wie handelt dan? | jurist, jeugdprofessional | niets: gaat naar een mens |
| 6 | Hoe concreet moet de mail vanaf 2027-01-01 zijn als "Jeugd" noemen al te veel zegt? | privacy officer, jurist | de tekst in J6 |
| 7 | Wat ziet een ouder in "wie zag mijn gegevens" over een kind, en ziet die dan de andere ouder? [P] Gebouwd op 2026-12-30, na akkoord van Matthijs: alleen bij aanvragen die de ouder zelf deed, zolang hij nu gezag heeft; niets over de andere ouder (V-J26). Is dat goed? En hoe krijgen de andere ouder en een kind vanaf twaalf hun inzage, en mag de lijst dicht bij een zorg over de veiligheid van het kind? | privacy officer | gebruik met echte gegevens |
| 8 | Begint de twintig jaar bij het sluiten van de zaak, bij de laatste wijziging of bij het einde van de hulp, en hoe weeg je "zoveel langer"? En volgt een los iJw-bericht de termijn van de zaak? | archivaris | alleen vernietigen, dat niet gebouwd wordt |
| 9 | Mogen Wmo-gegevens voor een Jeugdvraag gebruikt worden? Andersom mag het alleen met uitdrukkelijke toestemming (B-001 art. 5.1.1 lid 4) | privacy officer | niets: de grens blijft dicht |

## Wat verandert er per 2027-01-01

- [F] Verzamelwet gegevensverwerking VWS II.b (B-036): in de Jeugdwet komen er in art. 7.4.0 twee leden bij, over gegevens van CIZ en zorgkantoor, en wijzigt art. 8.1.4 over het
  pgb. Geen van beide raakt de route.
- [F] Van de Wet verbetering beschikbaarheid jeugdzorg treden dan de regionale taken in werking (B-070). In art. 7.4.0 lid 1 komt "de
  Jeugdregio" naast het college. Raakt de route niet; wel later de vraag wie contracteert.
- [F] Awb art. 2:10 lid 2 over de inhoud van de kennisgeving (B-007), en de Archiefwet 2026 (B-022). Beide gelden al voor de Wmo in deze repository.
- [P] In de eerste bouwstap na 2027-01-01 lees ik deze artikelen opnieuw, in de versie die dan geldt. J1 is van vóór die datum.
  - Gedaan op 2027-01-02. Van de gelezen artikelen van de Jeugdwet veranderden alleen art. 7.2.6, 7.4.0 en 8.1.4. Geen van drie verandert een regel die al gebouwd is. In art. 7.4.0
    lid 1 staat de Jeugdregio nu naast het college. Art. 8.1.4 telt pas bij het terugvorderen van een pgb, en dat hoort niet bij ADR-0060. Het bronregister noemt de gelezen versie (B-024,
    B-059 en B-060).

## Wat het bewijsrapport straks moet zeggen

Het rapport staat in [`docs/reviews/2026-12-22-bewijsrapport-jeugd.md`](../reviews/2026-12-22-bewijsrapport-jeugd.md), met de classificatie na de bouw.

Per onderdeel de classificatie voor en na de bouw, met het testresultaat en het aantal gewijzigde Wmo-regels. En wat er nodig is vóór een derde domein.

Voorlopige hypothesen, niet onderzocht en niet gebouwd [A]:

- **Participatie:** een aanvraag door twee partners samen lijkt op gezamenlijk handelen, maar niet op gezag. Het verzendproces is er
  waarschijnlijk niet nodig; doorlopende uitkeringen passen niet op een zaak met één einde.
- **Inkomen:** een berekening met bedragen vraagt eigen regels en controle. Personen, audit, teams, berichten en archief zijn de kandidaten voor hergebruik.
- **Vóór een derde domein** [P]**:** doelen, rollen en teams per domein (J2 en J4), een poort per domein voor bericht, verzending en archief (J6, J7, J9), en
  "wie zag mijn gegevens" over domeinen heen. Pas dan is te zeggen of een gemeenschappelijke zaak loont.

## Beslislogboek

| Datum | Wat | Door |
| --- | --- | --- |
| 2026-12-22 | Plan opgesteld, wacht op akkoord | Claude Code |
| 2026-12-22 | Akkoord op alle adviezen, JB1 tot en met JB7; J1 mag starten, elk ADR vraagt nog een eigen akkoord | Matthijs |
| 2026-12-22 | Proeven O3 en O4 gedaan, beide gelukt. Gevolg: een eigen toets op de gezagsdrager in het bericht (R-044) | Claude Code |
| 2026-12-22 | Akkoord op ADR-0042: eigen context, rollen, doelen en teams | Matthijs |
| 2026-12-22 | Akkoord op ADR-0043: de bevoegdheid per handeling, en `namens` in de audit | Matthijs |
| 2026-12-22 | Kind kiezen met een uitgerekende sleutel in plaats van een opgeslagen persoon: voorstel in ADR-0043, optie 2A | Claude Code |
| 2026-12-22 | J2: de poort `Gezagsbron` en de verhuizing van de kalender gaan naar J3, waar ze voor het eerst gebruikt worden | Claude Code |
| 2026-12-22 | J3: testgezin Karolien (gezag), Karel (geen gezag) en Kyona (7) uit de testset van RvIG; de concept-cases houden hun verzonnen namen | Claude Code |
| 2026-12-22 | J3: O5 aangetoond op een echte database. O1 voor ons eigen deel (enkele milliseconden per verzoek); wat een echte gezagsbron erbij doet, is niet te meten, wel begrensd op twee seconden. Route A gaat door | Claude Code |
| 2026-12-22 | J3: de andere ouder met gezag ziet de aanvraag pas vanaf J5; het bericht en de mail komen in J6 | Claude Code |
| 2026-12-22 | J4: de stand van een aanvraag volgt uit de toewijzingen; oppakken hoort bij één toewijzing, dus na herverdelen begint het opnieuw | Claude Code |
| 2026-12-22 | J4: de eerste toewijzing vraagt geen reden, herverdelen wel, met de redenen van R-010 | Claude Code |
| 2026-12-22 | J4: geen gezamenlijke lijst; wie in beide domeinen werkt, wisselt in de kop | Claude Code |
| 2026-12-22 | J4: het formulier om te herverdelen is gedeeld; de bestaande tests van de Wmo-schermen zijn daarvoor niet aangepast | Claude Code |
| 2026-12-22 | J5: testgezin met gezamenlijk gezag: Edwina, Ewald en Esmee uit de testset van RvIG | Claude Code |
| 2026-12-22 | J5: de andere ouder met gezag ziet de aanvraag niet in het portaal; of dat mag of moet, is een vraag voor de privacy officer. Dit vervangt de regel van J3 hierboven | Claude Code |
| 2026-12-22 | J5: vastleggen, blokkeren en beoordelen kan pas na het oppakken | Claude Code |
| 2026-12-22 | J5: meer dan één document per aanvraag mag; het plan noemde er één | Claude Code |
| 2026-12-22 | J5: wat voor elk domein gelijk is aan een document is gedeeld (inhoud en bestandscontrole in de API, de lijst en het vrijgeven in werkplek en portaal). De regels, de tabellen en de soorten zijn per domein | Claude Code |
| 2026-12-22 | J5: de integratietest van de bewaring (Wmo) ving dat twee nieuwe objecttypes in de audit nergens waren ingedeeld. Dat is bewust werk per domein: elk objecttype krijgt een plek | Claude Code |
| 2026-12-22 | Akkoord op berichten en mail bij Jeugd (ADR-0031, aanvulling): één kennisgever met een bron per domein, en een mail zonder kind, nummer en het woord Jeugd | Matthijs |
| 2026-12-22 | Akkoord op drie aanvullingen: de woonplaats vastleggen vóór het besluit (R-047, J6), een taak met reden als een toewijzing niet weg kan (R-044, J8), en iJw-berichten die de termijn van de zaak volgen (R-046, J9) | Matthijs |
| 2026-12-22 | Akkoord op drie aanvullingen: gezag in onderzoek is twijfel (R-039, J6), al bij het aanbieden toetsen of er een geldig bericht te maken is (R-044, J8), en de twintig jaar niet eerder laten beginnen dan de einddatum van de toekenning (R-046, J9) | Matthijs |
| 2026-12-22 | J6: een nieuwe versie van het concept of de beoordeling trekt de aanbieding in; de jeugdbesluitvormer stuurt niet terug | Claude Code |
| 2026-12-22 | J6: de functie en het mandaatbesluit zijn dezelfde als bij de Wmo; of dat klopt, is een vraag | Claude Code |
| 2026-12-22 | J6: één lijst met berichten in het portaal voor beide domeinen; elk domein beslist zelf of je een bericht nu mag openen | Claude Code |
| 2026-12-22 | J6: de tekst van een besluit wordt in het portaal door één onderdeel getoond, voor Wmo en Jeugd | Claude Code |
| 2026-12-22 | J6: O6 gemeten. De opzet van voorbereiden en vaststellen is gelijk, de code bijna niet; we halen niets uit elkaar | Claude Code |
| 2026-12-22 | Akkoord op ADR-0044: het verzendproces delen, eigen wachtrijen, en de XSD's ophalen met een script | Matthijs |
| 2026-12-22 | J7: het verzendproces is een gedeelde module; O2 beantwoord zonder een verwachting in een Wmo-test te veranderen | Claude Code |
| 2026-12-22 | J7: de XML-code en de XSD-toets verhuizen pas in J8, als iJw ze gebruikt | Claude Code |
| 2026-12-22 | J8: de code voor XML en XSD is nu gedeeld; per domein blijft alleen het verschil tussen iWmo en iJw over | Claude Code |
| 2026-12-22 | J8: deelt de ouder geen adres met het kind, dan vult de consulent bij het voorbereiden een telefoonnummer in; zonder dat kan het besluit niet worden aangeboden | Claude Code |
| 2026-12-22 | J8: een extra stand `geen bericht`, voor een toewijzing die een mens zelf moet doorgeven of herstellen | Claude Code |
| 2026-12-22 | J8: geen auditregel `retourbericht dubbel`: het systeem vraagt zelf om het antwoord en krijgt er dus nooit twee | Claude Code |
| 2026-12-22 | J8: de verstrekking aan de aanbieder staat bij Jeugd niet in "wie zag mijn gegevens"; dat hoort bij vraag 7 | Claude Code |
| 2026-12-22 | J9: een dossier van Jeugd krijgt de rekenregel van archief, met een eigen categorie en een later begin; de Wmo-regel is niet veranderd | Claude Code |
| 2026-12-22 | J9: een gesloten dossier gaat niet meer open. Blokkeren en een laat antwoord van de aanbieder kunnen nog wel | Claude Code |
| 2026-12-22 | J9: de taak over een kind van twaalf houdt het sluiten niet tegen, want die gaat nooit dicht | Claude Code |
| 2026-12-22 | J10: de zestien scenario's gebruiken de testinwoners van J3 en J5; wie het gezag heeft, zet elk scenario zelf | Claude Code |
| 2026-12-22 | J10: V-J15 (gezag weg vóór de mail) blijft een integratietest. Naast een draaiende kennisgever is dat moment niet vast te houden | Claude Code |
| 2026-12-22 | J10: vijf scenario's lopen ook via de browser, één daarvan in het cluster. De concept-cases V-J1 tot en met V-J25 hebben elk een test; ze als golden case goedkeuren is een eigen stap, zoals bij stap 10 | Claude Code |
| 2026-12-22 | Grens: verandert het gezag, dan merkt het systeem dat pas bij de volgende handeling. Een abonnement op wijzigingen in de BRP hoort niet bij deze route | Claude Code |
| 2026-12-22 | Buiten de route, als vervolg: een verzoek van de aanbieder om de toewijzing te wijzigen (JW317), en de controle daarop. Start- en stopberichten staan al bij de grenzen | Claude Code |
| 2026-12-30 | Vraag 7: jeugdhulp staat in "wie zag mijn gegevens", alleen bij aanvragen die de ouder zelf deed en zolang hij gezag heeft (ADR-0036 en ADR-0043, aanvullingen van die dag) | Matthijs |
| 2027-01-02 | Verwijzing door een arts, spoedhulp en pgb: akkoord op alle tien de adviezen, de nieuwe ADR's, de rechten en het datamodel (ADR-0058, ADR-0059, ADR-0060; R-110 tot en met R-124). Later die dag: de bouw in vier pull requests na dit ontwerp, in plaats van zeven | Matthijs |
