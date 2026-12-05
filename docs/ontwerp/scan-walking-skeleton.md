# Scan voor de walking skeleton: wet, praktijk, standaarden en gewenst gedrag

Status: voorstel, 2026-10-20. Input voor het plan voor de flows en lo-fi ontwerpen (PoC-plan,
punt 1 na week 4). Dit is nog geen ontwerp en nog geen besluit.

Per stap van de walking skeleton staan vier lagen naast elkaar:

- **Wet**: wat de wet eist, altijd met een `B-`bron.
- **Nu**: hoe het werk nu gaat volgens interne documentatie (`I-`bronnen). Dat zijn samenvattingen
  door Copilot, niet zelf nagelezen. Bijna alle concrete beschrijving komt uit I-004: één gemeente.
  Bronnen met "gewenst" zeggen wat een gemeente vraagt, niet hoe het nu gaat.
- **Elders**: wat openbare standaarden en onderzoek zeggen (`B-`bronnen).
- **Gewenst [P]**: welk gedrag wij willen stimuleren. Hoe het nu gaat, is niet vanzelf hoe het
  moet. Getoetst aan de ontwerpprincipes en de grenzen voor gedragsontwerp uit het basisdocument.

Per stap ook de toets voor Jeugd, en waar nodig een regel over Inkomen en Werk (afspraak van
2026-10-20: de flows blijven Wmo, de keuzes die later duur zijn, toetsen we nu al breder).

De stappen zijn de tien van de walking skeleton uit het basisdocument.

## Wat in alle stappen terugkomt

1. **Het verslag is de spil, en daar gaat het nu mis.**
   - [F] De wet: het college geeft de cliënt een schriftelijke weergave van de uitkomsten van het
     onderzoek (B-001, art. 2.3.2 lid 8). Dat het verslag ondertekend moet worden, staat er niet.
   - [F] Bij één gemeente krijgt de inwoner het verslag, stuurt het ondertekend terug, en kan het
     ondertekende verslag de aanvraag zijn (I-004).
   - [F] De Nationale ombudsman: gemeenten passen een verslag dat niet klopt niet altijd aan; burgers
     tekenen soms toch, om niet lastig gevonden te worden; tekenen "voor akkoord" kan volgens de
     ombudsman bezwaar tegen het besluit in de weg staan (B-025, p. 14). Aanbeveling: maak het
     corrigeren van het verslag eenvoudiger (p. 28).
   - [P] Haal drie dingen uit elkaar: het verslag klopt (de inwoner corrigeert makkelijk, en ziet
     wat er met zijn correctie gebeurt), de inwoner vraagt aan, en de inwoner is het eens met de
     voorgestelde oplossing. Dat laatste is geen voorwaarde voor de aanvraag.
   - [Q] Of ondertekenen voor akkoord bezwaar echt beperkt, is de bewering van de ombudsman; niet
     zelf juridisch getoetst.
2. **Eén keer vragen.**
   - [F] Ombudsman, aanbeveling 1: vraag niet telkens hetzelfde uit (B-025, p. 28).
   - [F] NL Design System, richtlijn "Stel een vraag één keer" en "Waarom is informatie nodig"
     (B-004; de richtlijnen zijn in beta).
   - [P] Vooringevuld met herkomst; elk veld zegt waarom het nodig is (wet, beleid of eigen keuze).
3. **Overdrachten in het systeem, niet per e-mail.**
   - [F] Bij één gemeente lopen overdrachten tussen administratie en consulent per e-mail, ook met
     gevoelige gegevens (I-004, lager vertrouwen).
   - [P] Elke overdracht is een taak met een eigenaar en een auditregel. Persoonsgegevens gaan niet
     per e-mail. Dat volgt uit de harde regel over de audittrail.
4. **Zicht op alles wat binnenkomt.**
   - [F] Bij één gemeente worden vragen die geen melding worden, niet geregistreerd; daardoor is er
     geen overzicht van alles wat binnenkomt (I-004, lager vertrouwen).
   - [P] Een contactmoment kan worden vastgelegd zonder dat het een melding is. Dat helpt ook bij
     niet-gebruik en proactief signaleren.
   - [Q] Welke gegevens mag je van een vraag zonder melding bewaren, met welk doel en hoe lang
     (minimale gegevensverwerking, B-020)?
5. **De inwoner ziet waar hij staat.**
   - [F] Ombudsman: het proces is traag en onduidelijk, de communicatie niet altijd duidelijk en
     compleet, en waarom iets is afgewezen niet altijd duidelijk (B-025, p. 14).
   - [P] De inwoner ziet de status, de volgende stap, de termijn en wie zijn consulent is.
6. **Overzicht zonder export.**
   - [F] Bij één gemeente maakt een kwaliteitsmedewerker elke week een Excel-export van afgeronde
     zaken (I-004, lager vertrouwen).
   - [P] Het overzicht zit in het platform, met dezelfde autorisatie en audit. Een export is ook
     een raadpleging.
   - [Q] Welke stuurinformatie gebruiken teamleiders en kwaliteitsmedewerkers echt? Niet gevonden
     in de interne documentatie (bronregister, "Niet gevonden").
7. **Regeldruk.**
   - [F] Sociaal werkers die vanuit de Wmo werken, ook in de indicatiestelling, besteden volgens
     een enquête gemiddeld 37% van hun tijd aan administratie en regeldruk; zelf vinden ze 19% de
     norm (B-026, p. 55; 192 respondenten, van wie ongeveer de helft halverwege afhaakte, p. 6). Het
     is onduidelijk welke administratie de wet echt eist (p. 55).
   - [A] Voor gemeentelijke Wmo-consulenten is dat niet apart gemeten.
   - [P] Per veld vastleggen waarom het nodig is. Wat geen grond heeft, vragen we niet.

## Per stap

### 1. De inwoner meldt zich via het inwonerportaal; bekende gegevens zijn vooringevuld

- **Wet**
  - [F] Het college bevestigt de ontvangst van de melding (B-001, art. 2.3.2 lid 1). Een
    elektronisch bericht is ontvangen zodra het het systeem bereikt (B-007, art. 2:20).
  - [F] Het college wijst de cliënt op de mogelijkheid van een persoonlijk plan en geeft hem binnen
    zeven dagen na de melding de gelegenheid het in te dienen (art. 2.3.2 lid 2).
  - [F] Het college wijst de cliënt en zijn mantelzorger op gratis cliëntondersteuning (lid 3).
- **Nu**: meldingen komen binnen via telefoon, e-mail, klantcontact, een consulent of de website
  (I-004, I-009). Een gemeente vraagt een digitale zelfmelding met DigiD (I-011, gewenst). Bij een
  telefonische melding met direct een afspraak krijgt de inwoner alleen de afspraakbrief (I-004).
- **Elders**
  - NL Design System: formulieren in meerdere stappen tonen de voortgang en sluiten af met een
    samenvatting (B-004).
  - GOV.UK: laat de gebruiker zijn antwoorden nakijken en per antwoord wijzigen voordat hij
    verstuurt (B-027).
- **Gewenst [P]**: de ontvangstbevestiging noemt meteen het persoonlijk plan, met de uiterste datum,
  en de cliëntondersteuning, omdat de wet beide aan de melding koppelt. Het persoonlijk plan kan in
  het portaal worden toegevoegd.
- **Jeugd**: [Q] in het gelezen deel van de Jeugdwet staat geen melding met een onderzoekstermijn
  zoals in de Wmo (B-024, niet volledig gelezen). De Jeugdwet spreekt van de jeugdige of zijn ouders
  (art. 2.3): een melding moet meer dan één betrokkene kunnen hebben.

### 2. Het systeem koppelt de inwoner aan een bestaande cliënt of maakt een nieuwe aan

- **Wet**: geen eis gevonden over het koppelen zelf. Minimale gegevensverwerking en privacy by
  default (B-020, art. 5 lid 1 onder c en art. 25; gelezen 2026-12-05).
- **Nu**: eerst wordt een bestaande cliënt gezocht, pas daarna een nieuwe gemaakt; registreren zonder
  BRP kan, met vastlegging van de verificatie; automatisch koppelen bij een digitale melding is niet
  beschreven (I-008).
- **Elders**: GEMMA, integraal klantbeeld: gegevens over een klant mogen niet zomaar worden
  samengevoegd; inzage vereist een doel; een medewerker in het sociaal domein ziet alleen wat zijn
  taak vraagt. Een van de vier vermogens is gegevens uit verschillende systemen privacy-correct aan
  dezelfde klant koppelen (B-003).
- **Gewenst [P]**: het systeem stelt een koppeling voor en zegt waarop die rust (bijvoorbeeld het BSN
  uit de gesimuleerde DigiD); het voegt nooit stil samen.
- **Breder**: dit is de keuze die later het duurst is. Het ADR over personen en doelen (inwoner,
  cliënt per domein, huishouden, betrokkenen, doel van een raadpleging) komt vóór de bouw van stap 1
  en 2. [A] Bij Jeugd zijn er jeugdige, ouders en gezag; bij Inkomen een huishouden als eenheid; niet
  onderzocht.

### 3. De melding komt in de werkvoorraad en wordt op regels toegewezen; de onderzoekstermijn start

- **Wet**: [F] zes weken na de melding (B-001, art. 2.3.2 lid 1), met de Algemene termijnenwet
  (B-006). Staat al in R-001.
- **Nu**
  - Bij één gemeente wijst de telefoondienst direct toe en plant de afspraak (I-004). In een
    procesdiagram verdeelt het team de teamwerkvoorraad in overleg (I-009). Een algemene verdeelregel
    is niet gevonden.
  - Gewenst door gemeenten: werk zelf oppakken of laten toewijzen, werk van een afwezige collega in
    één keer overdragen (I-021), verdelen op caseload (I-022), een werkverdeler (I-010).
- **Gewenst [P]**: de verdeelregel is configuratie per gemeente (de twee fictieve gemeenten
  verschillen er bewust in); herverdelen kan met de hand, met een reden; de termijn is vanaf het
  begin zichtbaar. Werkvoorraad, toewijzing en teams bestaan al (ADR-0015, ADR-0020).
- **Jeugd**: [A] dezelfde werkvoorraad kan, met een ander termijnregime.

### 4. De consulent opent een taakgerichte werkplek met het doelgebonden cliëntbeeld

- **Wet**: [F] het college mag persoonsgegevens verwerken voor zover dat nodig is, onder meer voor
  het onderzoek (B-001, art. 5.1.1 lid 1; gelezen 2026-10-20, bronregister).
- **Nu**: de consulent leest vooraf de hulpvraag en oude of lopende dossiers (I-009); bij een
  herindicatie ook het eerdere plan, de evaluatie en het besluit (I-004). Een gemeente wil dat de
  consulent ziet welke voorzieningen en medewerkers al bij het huishouden betrokken zijn (I-010,
  gewenst).
- **Elders**: GEMMA: alleen wat de taak vraagt (B-003).
- **Gewenst [P]**: de domeinoverstijgende flow, alleen als ontwerp: de Wmo-consulent ziet dát er in
  het huishouden iets met Jeugd loopt en wie daar contactpersoon is, maar niet wat. Meer zien vraagt
  een doel en een auditregel.
- [Q] Mag zelfs het "dat" worden getoond, en op welke grond? Hoort in het ADR over personen en doelen.

### 5. Na het gesprek legt de consulent het verslag vast in een gestructureerd sjabloon

- **Wet**
  - [F] Het onderzoek gaat in ieder geval over zeven onderwerpen: behoeften en voorkeuren, eigen
    kracht, het sociale netwerk, ondersteuning van de mantelzorger, algemene voorzieningen,
    samenwerking met andere partijen, en de bijdrage in de kosten (B-001, art. 2.3.2 lid 4).
  - [F] Een persoonlijk plan wordt bij het onderzoek betrokken (lid 5); de cliënt hoort over het
    persoonsgebonden budget (lid 6); de cliënt levert de gegevens die nodig zijn (lid 7); de cliënt
    krijgt een schriftelijke weergave van de uitkomsten (lid 8).
- **Nu**: de handleiding beschrijft de onderwerpen van het onderzoek, maar geen verplichte indeling
  van het verslag (I-006). Bij één gemeente gaat het verslag naar de inwoner en komt het ondertekend
  terug (I-004). Wie het verslag accordeert, is niet gevonden.
- **Elders**: zie "Het verslag is de spil" hierboven (B-025).
- **Gewenst [P]**
  - Het sjabloon volgt de zeven onderwerpen van lid 4 als minimum. Dat is de wet, geen
    productkeuze.
  - Per onderwerp vooringevuld met herkomst.
  - De inwoner kan in het portaal reageren en correcties vragen; hij ziet wat ermee gebeurt.
  - "Het verslag klopt" staat los van "ik vraag aan".
- [Q] Het basisdocument zegt dat de consulent accordeert. Wie accordeert: de consulent zelf of een
  tweede persoon? Niet gevonden in de interne documentatie.
- **Jeugd**: [Q] onderzoek en verslag in de Jeugdwet zijn nog niet nagelezen.

### 6. Documenten worden geüpload en aan het dossier gekoppeld

- **Wet**: [F] de overheid houdt archiefbescheiden in goede, geordende en toegankelijke staat
  (B-021, art. 3); vernietigen gebeurt volgens selectielijsten (art. 5).
- **Nu**: documenten horen bij onderzoeksnotities (I-006); medisch advies en offertes horen bij het
  onderzoek of een deelzaak, en werkaantekeningen gaan weg na het verslag (I-004).
- **Gewenst [P]**: elk document heeft een herkomst en een doel; werkaantekeningen zijn zichtbaar
  tijdelijk.
- [Q] De selectielijst zelf is nog geen `B-`bron; de termijnen in I-016 zijn de vertaling van Centric.

### 7. De regelmotor bewaakt de termijnen en signaleert risico op overschrijding

- **Wet**: [F] zes weken voor het onderzoek (art. 2.3.2 lid 1); twee weken voor de beschikking na
  ontvangst van de aanvraag (art. 2.3.5 lid 2).
- **Nu**: de werkvoorraad signaleert overschreden termijnen (I-023, lager vertrouwen).
- **Elders**: ombudsman: houd je aan de termijnen van de Wmo (B-025, p. 28).
- **Gewenst [P]**: signaleren vóórdat de termijn verstrijkt (bestaat voor de melding: R-001 en de
  termijnstatus). De beschikkingstermijn begint bij de aanvraag; de aanvraag krijgt dus een eigen,
  zichtbare datum, los van het verslag.

### 8. De consulent bereidt een besluit voor; het systeem maakt een conceptbeschikking

- **Wet**: [F] de beschikking binnen twee weken na de aanvraag (art. 2.3.5 lid 2); wanneer een
  voorziening wordt verstrekt (lid 3); afstemming op de omstandigheden en andere ondersteuning
  (lid 5). Mandaat is iets anders dan toewijzing (B-007, art. 10:1; besluiten-teamleider T7).
- **Nu**: beschikkingen ontstaan uit sjablonen met tekstonderdelen (I-013). Wie het besluit verwerkt,
  kiest de gemeente (I-007). Bij één gemeente is er een toetsroute met een toetser die nooit een
  eigen zaak toetst (I-004); wanneer een zaak naar een toetser moet, is niet gevonden.
- **Gewenst [P]**: een tweede paar ogen is een regel per gemeente, met uitleg wanneer en waarom;
  afwijken van de standaardroute kan met een motivering.
- **Jeugd**: [A] de beslistermijn volgt uit de Awb, niet uit een eigen regeling zoals in de Wmo;
  niet nagelezen.

### 9. Eén ketenbericht gaat naar een gesimuleerde aanbieder (iWmo)

- **Elders (standaard)**: [F] in iWmo 3.2 wijst de gemeente toe met een WMO301 en antwoordt de
  aanbieder met een WMO302. Op een ontvangen bericht volgt binnen drie werkdagen een retourbericht,
  en de verzender bewaakt dat het komt (B-002, regel OP090). Niet op elk bericht: faalt de XSD-controle,
  dan komt er een foutmelding en geen retourbericht (IV028, IV032), en een declaratie heeft tien werkdagen
  (OP090x4). Nagelezen 2026-12-05 (`docs/context/wmo-aanvraag/bronnen-briefing-e-ketenbericht.md`).
- **Nu**: WMO301 en WMO302 (I-006); een afwijzing kan als signaal in een werkvoorraad komen (I-014);
  bij één gemeente wordt niet bewaakt of de WMO302 binnenkomt (I-004); berichten kunnen opnieuw
  worden verzonden (I-020).
- **Gewenst [P]**: het platform bewaakt de drie werkdagen zelf en zet een taak in de werkvoorraad
  als het retourbericht uitblijft. Dat is de standaard, geen extraatje.
- **Jeugd**: [A] iJw heeft een eigen informatiemodel met een vergelijkbare toewijzing; niet
  nagelezen.

### 10. Elke raadpleging en handeling staat in de audittrail, met doel; bewaarmetadata zijn gezet

- **Wet**
  - [F] Archiefwet 1995, art. 3 en 5 (B-021). Een nieuwe Archiefwet is aangenomen en treedt
    in werking per 2027-01-01 (B-022; gelezen 2026-12-05).
  - [F] Metagegevens volgens een vastgesteld schema (B-023, art. 19; de versie van 2014, de laatste,
    nagelezen 2026-12-05; per 2027-01-01 vervangen door de Archiefregeling 2026, B-038).
  - [F] Een betrokkene heeft recht op de data en doelen van raadplegingen van zijn gegevens (B-019,
    dictum 1 en 2; gelezen 2026-12-05).
- **Nu**: logging van gebeurtenis, gebruiker, apparaat, resultaat en tijdstip (I-015); vernietigen in
  drie stappen, met controle door de vakafdeling (I-017).
- **Bestaand**: een auditregel per raadpleging, met doel (ADR-0015; tabel `audit`).
- **Gewenst [P]**: de bewaartermijn hoort vanaf het begin bij het dossiertype, als metadata.

## Wat dit betekent voor het plan

- [P] De flows volgen de tien stappen, per rol (inwoner, consulent, teamleider), met het verslag als
  scharnier tussen onderzoek en aanvraag.
- [P] Eén domeinoverstijgende flow (stap 4), alleen als ontwerp.
- [P] Eerst het ADR over personen en doelen, vóór de bouw van stap 1 en 2.
- [Q] Voor het klantpanel of Centric:
  - Wie accordeert het verslag?
  - Wanneer moet een zaak langs een toetser?
  - Welke stuurinformatie gebruiken teamleiders echt?
  - Wat leggen we vast van een vraag die geen melding wordt?
- Inkomen en Werk staan op de lijst voor later, met een eigen bronnenonderzoek.

## Wat deze scan niet dekt

- Hoe andere producten werken: hun schermen zijn niet openbaar. Marktconsultaties laten zien wat
  gemeenten vragen (I-018), niet hoe producten werken.
- Onderzoek naar de werkwijze van gemeentelijke Wmo-consulenten zelf; B-026 gaat over sociaal
  werkers.
- Ontwerppatronen voor medewerkers: GOV.UK en NL Design System richten zich vooral op formulieren
  voor burgers.
