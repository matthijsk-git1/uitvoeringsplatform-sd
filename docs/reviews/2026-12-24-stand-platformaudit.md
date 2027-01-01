# Stand van de bevindingen uit de platformaudit

- **Datum:** 2026-12-25. Bijgewerkt op 2026-12-26: wat gebouwd was, staat nu op `main` (#599 tot en met #606).
  Bijgewerkt op 2026-12-29 na de bouw van bijzondere bijstand en het beheer van de inrichting: AUD-099 tot en met AUD-106, en de reden bij AUD-053, AUD-072, AUD-091 en AUD-098
- **Bron:** de platformaudit van Wmo en Jeugd op `4ae466f`, 106 bevindingen (AUD-001 tot en met AUD-106). Het rapport
  staat in de projectbestanden, niet in de repository.
- **Opgesteld door:** Claude Code. De standen zijn een voorstel [P]; de merge door Matthijs is het besluit.

**Kort:** elke bevinding heeft één van drie standen (AUD-077): 75 oppakken, 29 uitgesteld en 2 afgewezen. Alles
wat is opgepakt, is gebouwd of wacht op een antwoord van buiten. Het werklog in de projectbestanden houdt de voortgang per
bevinding bij; dit document verandert alleen als een besluit verandert.

## Oppakken

| Nr. | Bevinding | Reden, of waar het staat |
| --- | --- | --- |
| AUD-001 | Een Wmo-besluit kan steunen op een verslagversie die toetser en besluitvormer niet lazen | Klaar: #546 |
| AUD-002 | Wordt een kind twaalf vóór het besluit, dan kan de zaak niet worden beslist en niet worden gesloten | Klaar: #557 en #562 |
| AUD-003 | Een zaak kan alleen eindigen met een toekenning | Deels klaar: intrekken in #565 en #570. Afwijzen, niet behandelen, doorsturen en sluiten zijn besloten op 2026-12-31 (ADR-0055) en worden in vijf stappen gebouwd; afwijzen, om een aanvulling vragen en niet behandelen zijn gebouwd, bij de Wmo en bij Jeugd; doorsturen en sluiten zijn gebouwd bij de Wmo; de vragen aan jurist en archivaris staan daar |
| AUD-004 | Een jeugdhulpaanvraag zonder instemming met het portaal kan worden aangeboden maar nooit worden vastgesteld | Klaar: #557, #558, #560 en #563. Het bewijs van verzending is een vraag aan de jurist |
| AUD-005 | Een herstel uit een back-up maakt de blokkade van een ouder stil ongedaan | Klaar: #553 |
| AUD-006 | Herstel mislukt zodra de audittrail groeit | Klaar: #555 |
| AUD-007 | Een storing bij één gemeente haalt alle gemeenten offline | Klaar: #556 |
| AUD-008 | Er is geen geplande, versleutelde en volledige back-up, en er zijn geen herstelafspraken | Deels klaar: weggooien van het lokale cluster wist geen back-ups (#582). Geplande en versleutelde back-ups wachten op de keuze van de hosting |
| AUD-009 | Er is geen bewaking, alarmering of draaiboek | Deels klaar: een draaiboek per storing (#582). Logregels met een verzoeknummer (#603). Alarmering wacht op de hosting |
| AUD-012 | Wie een rol geeft of krijgt is nergens vastgelegd, en medewerkers loggen in zonder tweede factor | Klaar: #603 |
| AUD-014 | Vrijwel alle inrichting is alleen met SQL, een migratie of code te wijzigen | Klaar: #602 |
| AUD-015 | Inrichting heeft geen geschiedenis, ingangsdatum, goedkeuring of audit en werkt direct door in lopende zaken | Klaar: #578. ADR-0051 |
| AUD-016 | Een aangeboden besluit volgt ongemerkt de inrichting van nu | Klaar: #581 |
| AUD-017 | Een nieuw Wmo-team kan geen werk krijgen | Klaar: de waarschuwing bij een nieuw team (#576) en welk team nieuwe zaken krijgt (#602) |
| AUD-018 | Een medewerker zonder account of rol krijgt automatisch zaken | Klaar: #594 |
| AUD-019 | Zaken zijn niet te herkennen: een UUID als naam, en bij de Wmo geen persoon | Klaar: #604. De naam in de werkvoorraad en zoeken op naam zijn een vraag aan de privacyfunctionaris |
| AUD-020 | Een teruggestuurd Wmo-besluit blijft onopgemerkt | Klaar: #547 |
| AUD-021 | Getypte tekst gaat verloren in de Wmo | Klaar: #568, en de reden van terugsturen in #576 |
| AUD-022 | Een zaak gaat dicht terwijl een correctieverzoek openstaat, en wie beslist ziet dat niet | Klaar: #587 |
| AUD-023 | Een late afkeur van een ketenbericht geeft geen nieuw werk en kan niet opnieuw worden verstuurd | Klaar: #577 |
| AUD-024 | Of een Wmo-bericht geldig is, blijkt pas bij het bekendmaken | Klaar: #587 |
| AUD-025 | Het antwoord van de inwoner kan op een verslagversie komen die deze niet las | Klaar: #572 |
| AUD-026 | Een dubbele klik of herhaalde verzending maakt twee zaken | Klaar: #571, #573, #574 en #584. ADR-0046 |
| AUD-027 | Vervalt het gezag na het besluit, dan is er geen handeling om de toewijzing af te ronden | Klaar: #577 en #595 |
| AUD-028 | Een afgekeurde jeugdtoewijzing kan zonder reden worden weggezet, waarna het dossier dicht mag | Klaar: #595 |
| AUD-030 | Een jeugdbesluit wordt ondertekend door de "teammanager Wmo" | Klaar: #592 |
| AUD-031 | De Wmo toetst gezag of machtiging niet: een ouder zonder gezag kan namens het kind melden | Klaar: #591 |
| AUD-032 | Functiescheiding bij het besluit verschilt per domein | Klaar: #591 |
| AUD-033 | Er is geen maatregel tegen behandeling van de eigen zaak of die van familie, en geen afgeschermd dossier | Klaar: #582. Benoemd in de dreigingsmodellen. Een afgeschermd dossier vraagt een eigen besluit en een antwoord van de privacyfunctionaris |
| AUD-035 | "Wie zag mijn gegevens" laat geen raadpleging door Jeugd zien | Klaar: #584. De zin in het portaal. Wat de inzage over Jeugd toont en aan wie, is een vraag aan de privacyfunctionaris |
| AUD-037 | Archief en vernietigen zijn Wmo-code onder een algemene naam, en Jeugd kan niet vernietigen | Klaar: #582. De zin in ADR-0042. Het vernietigen per domein wacht op een derde domein of op AUD-036 |
| AUD-038 | Na verlies van de database komt een vernietigde zaak terug, zonder waarschuwing | Deels klaar: het register van vernietigde zaken (#583). Geplande back-ups wachten op de keuze van de hosting |
| AUD-039 | Een persoon kan blijven staan nadat de laatste zaak is vernietigd | Klaar: #585. De termijn van een contactmoment is een vraag aan de archivaris |
| AUD-040 | Geen hersteltoets bevat een jeugdzaak, en niets dwingt dat af | Klaar: #549 |
| AUD-043 | Eén bericht met een onverwachte fout blokkeert de hele wachtrij | Klaar: #577. LES-0033 |
| AUD-044 | Een geslaagde aanname door de keten laat geen spoor na als het opslaan daarna mislukt | Klaar: #596 |
| AUD-045 | Een kennisgeving of verdeling die niet lukt, ziet niemand in de werkplek | Klaar: #601 |
| AUD-046 | Wie nog geen zaak heeft, kan geen e-mailadres opgeven en mist de mail over de eerste zaak | Klaar: #600 |
| AUD-047 | Een onmogelijke ingangsdatum komt tot in het bericht aan de aanbieder | Klaar: #585 |
| AUD-048 | De uitrol bewaakt niet of het schema bij de code past | Klaar: #566 |
| AUD-049 | Verbindingen, geheimen en verzenders groeien per gemeente, met gedeelde uitval | Deels klaar: een begroting van de verbindingen (#582). Een query die te lang duurt, stopt (#603) |
| AUD-050 | Een nieuwe gemeente krijgt een lege inrichting, en de lijst voor aansluiten is onvolledig | Klaar: #606 |
| AUD-051 | De tests zeggen niets over volume en storing | Klaar: #603 |
| AUD-052 | De grenstests laten omwegen toe en een nieuwe module valt erbuiten | Klaar: #582 |
| AUD-054 | "Niet Jeugd" betekent op veel plekken "Wmo", en een domein aanmelden is handwerk | Klaar: #603 |
| AUD-056 | In de Wmo-besluitketen valt de bevestiging buiten beeld en raakt de focus kwijt | Klaar: #576 |
| AUD-057 | Twee portaalformulieren melden een fout niet aan een schermlezer | Klaar: #575 |
| AUD-058 | De toegankelijkheidstests zien focus, aankondiging en smalle werkplekschermen niet | Deels klaar: de geautomatiseerde checks (#576). De proef met een schermlezer moet een mens doen |
| AUD-062 | Zes werkplekschermen worden breder dan een smal scherm | Klaar: #576 |
| AUD-064 | Een verlopen sessie wordt ongelijk uitgelegd, en de gebruiker raakt de plek kwijt | Klaar: overal dezelfde uitleg bij een verlopen sessie (#586), en na het inloggen terug naar dezelfde zaak (#601) |
| AUD-066 | Een besluitvormer van Jeugd kan een besluit niet teruggeven | Klaar: #599 |
| AUD-067 | Overdragen verplaatst het werk maar niet de kennis, en een eerste toewijzing vraagt een onpassende reden | Klaar: #605 |
| AUD-069 | Vervanging kent geen periode, geen afwezigheid in het scherm en geen terugkeer | Klaar: #602. De bewaartermijn van een afwezigheid is een vraag aan de privacyfunctionaris |
| AUD-071 | Een aanbieder of product beëindigen kan niet netjes | Klaar: #605 |
| AUD-073 | De inrichting bij een eerder besluit is maar gedeeltelijk te reconstrueren | Klaar: #606 |
| AUD-074 | De werkplek toont bij een bekendgemaakt Wmo-besluit de ondertekening van nu | Klaar: #581 |
| AUD-075 | Het beheerscherm mist overzicht, historie en bescherming tegen vergissingen | Klaar: de kop, een bevestiging en de fout bij het veld (#586), een pagina per team en de geschiedenis (#602) |
| AUD-076 | De taak "mogelijke dubbele persoon" kan niemand afhandelen | Klaar: #605. Twee personen samenvoegen vraagt een eigen ADR |
| AUD-077 | Bekende punten uit eigen reviews blijven zonder opvolging openstaan | Dit document |
| AUD-085 | De teamleider keurt vernietiging goed zonder te zien dat een toekenning nog loopt | Klaar: #593 |
| AUD-086 | README, enkele ADR's en een test lopen achter | Klaar: #582 |
| AUD-087 | Binnen een gemeente scheidt alleen de code de domeinen | Klaar: #582. Samen met AUD-052 |
| AUD-089 | Lijsten zonder grens, met een losse auditregel per getoonde zaak | Klaar: #603. De lijsten blijven snel met de jaren. De groei van de audit zelf wacht op opschaling; het dreigingsmodel aanvaardt die voor de PoC |
| AUD-090 | Algemene regels staan per domein opnieuw in de code | Klaar: #585 |
| AUD-093 | De bouwsteen Veld dekt datum, e-mail, bestand en keuzevakje niet | Klaar: #586 |
| AUD-094 | Het portaal kan niet omgaan met een verkeerd adres | Klaar: #586 |
| AUD-096 | Kleine afwerkingsfouten die het beeld onrustig maken | Klaar: #586 |
| AUD-097 | Een gebruikte versie van de verdeelregel is nog te wijzigen | Klaar: #606 |
| AUD-099 | Herstel uit een back-up kan een betaalopdracht opnieuw laten uitgaan | Klaar voor bijzondere bijstand: het betaalproces (#632), en betalen dat na een herstel stil ligt tot een mens het nagaat (#633). ADR-0049. Het financiële systeem is nagebootst |
| AUD-100 | Zaak en besluit kennen één uitkomst en één eind, geen reeks over perioden | Klaar voor bijzondere bijstand: een reeks besluiten op één aanvraag (#630 en #634). ADR-0047. De Wmo en Jeugd houden hun eigen vorm van besluit |
| AUD-101 | Bedragen, normversies en herhaalbare berekening ontbreken | Klaar voor bijzondere bijstand: de rekenkern (#610), de bedragen als gegevens (#615) en een bewaarde berekening die is na te rekenen (#626 en #631). ADR-0048 |
| AUD-102 | Er is geen bronbasis voor Werk en Inkomen | Deels klaar: bronnen en ontwerp in #567 en #569, en gebouwd na het besluit van 2026-12-26 (#610 tot en met #637). Het nalezen door een jurist en een uitkeringsadministrateur moet nog |
| AUD-104 | Elk domein heeft precies één behandelrol en één leidrol | Klaar: #614. Bijzondere bijstand heeft vier rollen (ADR-0042, aanvulling 2026-12-26) |
| AUD-105 | Een nieuw proces met een eigen databaserol kost veel infrastructuur | Klaar: #612 en #613. ADR-0050 |
| AUD-106 | Er is geen rol om een inrichtingswijziging goed te keuren | Klaar: de rol `goedkeurder` (#656 en #657). Alleen een controle uitzetten en nieuw beleid voor bijzondere bijstand vragen een tweede persoon (ADR-0052) |

## Uitgesteld

| Nr. | Bevinding | Reden, of waar het staat |
| --- | --- | --- |
| AUD-010 | Alles draait één keer en de sessies staan in het geheugen | Tot de keuze van de hosting. De sessies en de aantallen hangen daarvan af |
| AUD-011 | Alle koppelingen met de buitenwereld zijn nagebootst | Tot er een gemeente is om mee aan te sluiten. Inloggen en de BRP komen dan eerst |
| AUD-013 | De gemeente kan accounts en rollen niet beheren en niet inzien | Tot een gemeente aansluit. Wie accounts beheert, gemeente of leverancier, is niet beslist |
| AUD-029 | De ouder raakt een bekendgemaakt jeugdbesluit kwijt tijdens de bezwaartermijn | Tot het antwoord van de jurist: mag de ouder het besluit nog zien als het kind twaalf is |
| AUD-034 | De audittrail wordt geschreven maar door niemand gelezen | Tot het antwoord van de privacyfunctionaris: wie bij de gemeente leest de audittrail |
| AUD-036 | Er is geen route om gegevens te wissen op verzoek van de inwoner | Tot het antwoord van de jurist over wissen naast de bewaarplicht. Samen met AUD-084 |
| AUD-041 | Audit, contactmomenten en medewerkergegevens hebben geen bewaartermijn | Tot het antwoord van de archivaris over de termijnen |
| AUD-042 | Een nieuwe bewaartermijn werkt met terugwerkende kracht | Tot het antwoord van de archivaris: welke selectielijst geldt over een jaargrens |
| AUD-053 | Het contract tussen API en schermen is overgetypt | Was: tot een derde domein. Dat domein is er sinds #637, dus deze reden is voorbij. [Q] Oppakken of verder uitstellen: bij de maandelijkse blik. Vraagt een ADR |
| AUD-055 | Navigatie, titels en gesloten lijsten gaan uit van twee domeinen | De kop en de titel van de werkplek zijn klaar voor meer domeinen (2026-12-26); de rest bij het derde domein |
| AUD-059 | Het eerste beeld bestaat uit uitleg en filters, niet uit werk | Klaar (2026-12-26): de doelbalk is één regel, de filters staan op één regel en de uitleg bij de termijnen staat achter één knop. Op 1280 bij 720 staan er minstens vijf zaken in beeld |
| AUD-060 | Uitzonderingen zien er hetzelfde uit als gewone gegevens | Klaar (2026-12-26): wat tegenhoudt, aandacht vraagt of goed is om te weten staat bij Wmo en Jeugd in één blok "Eerst nodig", met een eigen woord en pictogram en de knop erbij |
| AUD-061 | Het Wmo-verslag is een lang wettelijk formulier, ook voor de inwoner | De stijl is om (2026-12-26). De inhoud wacht tot de titels zijn vastgesteld en getoetst bij inwoners |
| AUD-063 | Lange lijsten zijn niet te overzien | Klaar (2026-12-26). De vier werkvoorraden hebben zoeken, filters met aantallen en vijftien regels per pagina. "Wie zag mijn gegevens" in het portaal heeft één kop per dag |
| AUD-065 | De lijst zegt niet wie aan zet is, en afgerond werk is onvindbaar | Klaar (2026-12-26): elke werkvoorraad van Wmo en Jeugd zegt op wie een zaak wacht, ook voor de teamleider, en de Wmo-consulent vindt een afgeronde zaak nog zes weken in de lijst Afgerond |
| AUD-068 | Wmo en Jeugd gedragen zich verschillend zonder functionele reden | De lijsten werken gelijk en Jeugd heeft de termijnkleuren van de Wmo (2026-12-26); de zaakkop, het intrekken en de open taken in de lijst zijn gelijk (2026-12-26). Ook de schermen waar je iets invult, toetst of vaststelt hebben één indeling (2026-12-26). Het zaakverloop bij Jeugd is niet gebouwd |
| AUD-070 | De productinrichting is te smal voor een echte gemeente | Tot het besluit of tarieven en facturatie bij het platform horen |
| AUD-072 | Gemeentenaam, teksten, signaalgrenzen en afzender zijn voor elke gemeente gelijk of afgeleid | De signaalgrenzen beheert de gemeente zelf (#654), en haar naam kan ze alleen lezen (ADR-0052). De teksten en de afzender: tot een gemeente aansluit, zoals eerder besloten bij issue #487 |
| AUD-078 | Twee ontwerpstijlen in één taak, en een schil die niet uitlijnt | Variant A is voorlopig de standaard (ADR-0007, aanvulling 2026-12-26). De werkplek en het portaal zijn om. De proef met gebruikers moet nog |
| AUD-079 | De status van een Wmo-melding is nergens een voorwaarde | Geen gevolg voor een besluit gevonden, de telling van nieuwe zaken klopt alleen minder goed. Mee met een wijziging in de Wmo-route |
| AUD-080 | De BRP wordt bevraagd terwijl de zaak is vergrendeld | Tot een echte koppeling met de BRP, zoals eerder besloten bij issue #484 |
| AUD-081 | Een nieuwe taak "bevoegdheid veranderd" kan door een tijdvenster als afgesloten gelden | Klein tijdvenster. Mee met een wijziging in de gezagstoets |
| AUD-082 | Valt het gezag kort weg, dan komt de mail over het besluit niet meer | Zeldzaam, en het besluit staat wel in het portaal. Mee met een wijziging in de kennisgever |
| AUD-083 | Documenten zonder databaserij blijven in de opslag, terwijl de verklaring "compleet" zegt | Tot de eerste echte vernietiging. Geen route geeft toegang tot zo'n document |
| AUD-084 | De Object Lock is korter dan de bewaartermijn van Jeugd | Eén besluit met AUD-036, want langer vastzetten en wissen op verzoek trekken in tegengestelde richting. Het gevolg begint pas na vijftien jaar |
| AUD-091 | Kleine technische kopieën en losse sleutels | Was: tot een derde domein. Dat domein is er sinds #637, dus deze reden is voorbij. [Q] Oppakken of verder uitstellen: bij de maandelijkse blik |
| AUD-095 | Laden, fouten en herstellen zijn per scherm opnieuw geschreven | Mee met een scherm dat toch open gaat |
| AUD-098 | Termijnregels hebben geen versie | Was: tot de eerste wijziging van een termijn, of tot de bouw van Werk en Inkomen. Dat domein is er sinds #637, dus deze reden is voorbij. [Q] Oppakken of verder uitstellen: bij de maandelijkse blik |
| AUD-103 | Huishouden en actuele persoonsgegevens ontbreken, en de audit kent geen betrokkenheid per periode | Tot een route met een partner of een gezin. Bijzondere bijstand is er nu alleen voor alleenstaanden (IB2) |

## Afgewezen

| Nr. | Bevinding | Reden, of waar het staat |
| --- | --- | --- |
| AUD-088 | Een deel van de weigeringen laat geen spoor na | De audit raadt zelf aan dit zo te laten. Een telling van weigeringen hoort bij AUD-034 |
| AUD-092 | Modules hangen wederzijds van elkaar af | Melding en aanvraag zijn samen één domein, en de grenstest behandelt ze zo. De band tussen `archief` en `database` hoort bij AUD-037 |

## Eerdere punten die hiermee worden geregeld

- T-08 uit [`2026-10-28-audit-testaanpak.md`](2026-10-28-audit-testaanpak.md) (dubbel versturen) is AUD-026. Een test voor
  gelijktijdig oppakken tegen een echte database is er nog niet.
- Issues #257 en #272 zijn AUD-021 (#568), #485 is AUD-023, #484 is AUD-080 en #487 is AUD-072.

## De maandelijkse blik

Eén keer per maand, samen met het verbruik van GitHub Actions: loop de uitgestelde rijen na en kijk of de reden nog klopt.
Klopt die niet meer, dan verandert de stand hier. Eerste keer: eind januari 2027.
