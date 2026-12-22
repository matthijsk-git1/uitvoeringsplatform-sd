# Bronnen briefing E, deel ketenbericht

Geraadpleegd op 2026-12-05 (zaterdag), voor stap 9 van de walking skeleton: na het besluit gaat
een toewijzing (WMO301) naar de aanbieder, en de aanbieder antwoordt met een retourbericht
(WMO302). De aanvraag en het besluit (stap 8) staan in `bronnen-briefing-e.md`, niet hier.

De nieuwe bronnen heetten hier eerst `B-nieuw-k1` tot en met `B-nieuw-k8`. Op 2026-12-05 zijn ze
opnieuw gelezen en als B-040 tot en met B-047 in `docs/bronnen/bronregister.md` gezet (k1 is B-040,
k8 is B-047).

Welke release geldt: [F] iWmo 3.2 is in productie (B-040, B-043). Een iWmo 3.3 ("iWmo
2027") stond gepland per 2027-01-01, maar hangt aan het wetsvoorstel over de eigen bijdrage (ivb).
Dat is controversieel verklaard; kenmerken en planning zijn "nog niet bekend" (B-042). Het
informatiemodel toont voor iWmo geen release in ontwikkeling (B-043). De geplande wijziging
gaat over de tijdelijke stop bij de levering, niet over WMO301 of WMO302 (B-041).

| ID | Titel en URL | Regel of onderdeel en wat erin staat, in eigen woorden | Versie of datum | Gelezen? |
| --- | --- | --- | --- | --- |
| B-002 | Informatiemodel iWmo 3.2, berichten, https://informatiemodel.istandaarden.nl/informatiemodel/iwmo/3.2/berichten/ | WMO301 is de toewijzing van Wmo-ondersteuning aan een aanbieder; WMO302 is het retourbericht daarop. WMO301 bevat een header (afzender, ontvanger, berichtidentificatie), de cliënt (BSN, geboortedatum, geslacht, naam, en zo nodig bijzondere communicatie zoals een tolk, juridische status, wettelijke vertegenwoordiging en relaties met contactgegevens) en per toegewezen product het toewijzingsnummer, product, ingangs- en einddatum, omvang of budget en commentaar. WMO302 neemt de header over en voegt eigen identificatie, dagtekening en retourcodes toe. | iWmo 3.2, in productie | ja, 2026-12-05 |
| B-002 | Idem, proces Toeleiden Wmo, https://informatiemodel.istandaarden.nl/informatiemodel/iwmo/3.2/processen/proces-toeleiden-wmo/ | Stelt de gemeente vast dat een toewijzing moet worden afgegeven, dan stuurt ze een toewijzingsbericht; dat is de opdracht aan de aanbieder om te leveren (een rechtmatigheidsbericht). Bij de uitvoeringsvariant taakgericht worden in principe geen toewijzingen gestuurd. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, OP090, OP090x2, OP090x4, https://informatiemodel.istandaarden.nl/informatiemodel/iwmo/3.2/regels/bedrijfsregel/op090/ | OP090: op elk ontvangen bericht gaat binnen drie werkdagen na ontvangst een retourbericht terug. In de toelichting: de partij die het heenbericht stuurde, moet zelf opmerken dat het retourbericht ontbreekt en actie ondernemen. OP090x2: kan de ontvanger geen retourbericht maken, dan meldt hij dat buiten het berichtenverkeer aan de verzender. OP090x4: op een declaratie geldt tien werkdagen. Wat een werkdag is, staat er niet. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, IV028 en IV032, https://informatiemodel.istandaarden.nl/informatiemodel/iwmo/3.2/regels/invulinstructie/iv028/ | Per heenbericht precies één retourbericht. Een retourbericht zonder retourcodes betekent: volledig goedgekeurd. Vier controleniveaus: faalt de XSD, dan krijgt de afzender een foutmelding en komt er geen retourbericht; faalt een XSLT-controle, dan alleen de header met een algemene afkeurcode; bij een fout op niveau 3 of 4 (tegen eerdere berichten of een externe bron) komen de cliënt en zijn berichtklassen terug met per klasse een code, en is het hele bericht afgekeurd. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, OP065, OP286, OP047, OP095 | OP065: het retourbericht bevat alleen cliënten met een afgekeurde berichtklasse. OP286: een technische fout geeft afkeur van het hele bericht; dat geldt als niet verzonden. OP047: een bericht dat niet aan de standaard voldoet, mag worden afgekeurd. OP095: niet afkeuren op informatie waar de verzender geen toegang toe heeft. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, TR056, het datatype CDT_BerichtIdentificatie en het element IdentificatieRetour | Een bericht identificeert zich met een naam of nummer (1 tot 12 posities) en een dagtekening (de verzenddatum, niet in de toekomst). TR056: de identificatie is per berichtsoort uniek voor de verzender; anders afkeur op niveau 3. Het retourbericht heeft een eigen identificatie. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, OP080 | Aan tijdstip en volgorde van ontvangst mag niemand betekenis hechten. Advies in de toelichting: wacht op het retourbericht voordat je een vervolgbericht stuurt, om afkeur te voorkomen. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, OP087, OP033x1, IV066 | OP087: een toewijzingsbericht bevat voor één cliënt en één aanbieder altijd alle toewijzingen die op of na de aanmaakdatum gelden, plus wat sinds het vorige bericht veranderde. IV066: een nieuwe toekenning krijgt een nieuw toewijzingsnummer; een wijziging houdt het nummer; opnieuw versturen verandert het nummer niet. OP033x1: wijzigen mag beperkt (einddatum, verwijderen, volume of budget), deels alleen in overleg met de aanbieder; de meest recente toewijzing op datum en tijd telt. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, UP001, UP004, UP007, OP086, OP043 | UP001: de berichten zijn voor maatwerkvoorzieningen in natura. UP007: de gemeente legt in een beschikking vast of de cliënt recht heeft; UP004: de gemeente coördineert de inzet met toewijzingen. OP086: inspannings- en outputgerichte producten worden altijd met een bericht toegewezen. OP043: een pgb en een toewijzing voor hetzelfde product mogen niet tegelijk gelden. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, UP003, OP003, OP039, OP079, OP191, OP192 | UP003: privacy via de AVG. OP003: geen berichtenverkeer als een professional vindt dat de overdracht de veiligheid van de cliënt ernstig in gevaar brengt (bijvoorbeeld een opvanghuis). OP079: BSN verplicht. OP039: cliëntgegevens zoals in de eigen administratie. OP191: zo weinig mogelijk vrije tekst; commentaar zonder tot een persoon herleidbare gegevens, tenzij die persoon toestemming gaf. OP192: XML, UTF-8 zonder BOM, CRLF. | iWmo 3.2 | ja, 2026-12-05 |
| B-002 | Idem, OP274, OP344, proces Beoordelen Wmo | Na een verzoek om toewijzing van de aanbieder (WMO315) antwoordt de gemeente binnen vijf werkdagen per product met een toewijzing of een afwijzing (WMO319). Niet de route van stap 9, wel dezelfde berichten. | iWmo 3.2 | ja, 2026-12-05 |
| B-040 | iStandaarden, Release 3.2 iWmo, https://www.istandaarden.nl/domain/iwmo/specificaties/release-3-2-0 | Status "Current"; minor release; implementatie 2023-04-01, in gebruik vanaf 2023-04-03, big bang. De iWmo-pagina noemt 3.2 als huidige release. | Pagina bijgewerkt 2026-03-11; complete set versie 24 van 2025-11-24 | ja, 2026-12-05 |
| B-041 | Zorginstituut Nederland, Advies releases iEb 2027 en iWmo 2027, PDF via https://www.istandaarden.nl/algemeen/referentiegroep-iwmo-2027 | iWmo 2027 heet iWmo 3.3 (minor), ingangsdatum 2027-01-01, gekoppeld aan het wetsvoorstel ivb. Inhoud: de aanbieder meldt altijd een tijdelijke stop na 31 dagen onderbreking, met een reden. Geen wijziging van WMO301 of WMO302 beschreven. | Publicatie 2025-07-29 | ja, 2026-12-05 (§1–§3.1.3) |
| B-042 | iStandaarden, Release 2027 iEb, https://www.istandaarden.nl/domain/ieb/specificaties/release-2027 | Het wetsvoorstel is na de val van het kabinet controversieel verklaard; kenmerken en planning van de nieuwe releases van iWmo en iEb zijn nog niet bekend. | Pagina 2026-06-30 | ja, 2026-12-05 |
| B-043 | Informatiemodel iStandaarden, overzicht, https://informatiemodel.istandaarden.nl/ | Per standaard de release in productie en in ontwikkeling: iWmo 3.2 in productie, geen iWmo in ontwikkeling. | Geraadpleegd 2026-12-05 | ja, 2026-12-05 |
| B-044 | Zorginstituut Nederland, Handreiking uitvoeringsvarianten iWmo en iJw, PDF via https://www.istandaarden.nl/algemeen/werken-met-iwmo | Inspanningsgericht en outputgericht: de gemeente legt in een beschikking vast welke ondersteuning de cliënt krijgt en geeft op basis daarvan een of meer toewijzingen af. Taakgericht: geen toewijzing door de gemeente. Meldt de cliënt zich eerst bij de aanbieder, dan vraagt die de toewijzing aan. | Versie 1.4, september 2026 | ja, 2026-12-05 (§2 en de berichtentabel) |
| B-045 | Zorginstituut Nederland, webinar Zorgadministratie en berichtenverkeer voor experts, PDF via https://www.istandaarden.nl/algemeen/ondersteunende-documenten-iwmo-3-2 | Toewijzing is niet de beschikking: de beschikking is voor de cliënt en gaat buiten het berichtenverkeer; de toewijzing is de opdracht aan de aanbieder. Retourberichten altijd sturen. Kan de aanbieder niet leveren, dan meldt hij dat buiten het berichtenverkeer en trekt de gemeente de toewijzing in (einddatum gelijk aan ingangsdatum, reden "verwijderd"). Bevat geen definitie van werkdag. | 2025-11-12, publicatie 2025-12-15 | ja, 2026-12-05 (dia 15–60) |
| B-046 | VECOZO, dienst Berichtenverkeer Wmo en de supportpagina's over afkeur en aflevering, https://www.vecozo.nl/diensten/berichtenverkeer-wmo/ | Gemeenten en aanbieders wisselen de berichten uit via VECOZO; VECOZO controleert de berichten technisch (ontvangst, XSD, XSLT) en stuurt een goedgekeurd bericht door naar het BIDN (voorheen Inlichtingenbureau), het schakelpunt voor gemeenten. Een technisch afgekeurd bericht gaat niet door; de indiener krijgt een foutbericht. Twee retourberichten op één heenbericht zijn tegen de ketenafspraken; VECOZO keurt het tweede af. | Geraadpleegd 2026-12-05, zonder datum | ja, 2026-12-05 |
| B-047 | iStandaarden, Begrippenlijst, https://www.istandaarden.nl/algemeen/begrippenlijst | Gegevensknooppunt: ICT-voorziening voor uitwisseling tussen ketenpartijen, zoals het Gemeentelijk Gegevensknooppunt (GGK, beheerd door het Inlichtingenbureau) en het VECOZO-schakelpunt. Heenbericht en retourbericht: een heenbericht wordt door de ontvanger beantwoord met een retourbericht. Geen begrip "werkdag". | Geraadpleegd 2026-12-05, zonder datum | ja, 2026-12-05 |
| B-001 | Wmo 2015, art. 5.2.1, uit https://repository.officiele-overheidspublicaties.nl/bwb/BWBR0035362/2026-07-01_0/xml/BWBR0035362_2026-07-01_0.xml | Lid 1: het college mag persoonsgegevens, ook over gezondheid, verstrekken die het kreeg in het onderzoek (art. 2.3.2) en enkele andere routes; gegevens uit Jeugdwet, Participatiewet en schuldhulp alleen met uitdrukkelijke toestemming. Lid 2 onder a: alleen aan de aanbieder die zich tot de levering heeft verbonden, voor zover noodzakelijk voor die levering. Onder c: aan de SVB voor het pgb. | Versie 2026-07-01, geen einddatum in het manifest | ja, 2026-12-05 |
| B-001 | Idem, art. 2.3.6 lid 1 en 5.1.1 lid 1 | Art. 2.3.6: op wens van de cliënt een pgb in plaats van levering in natura, onder voorwaarden. Art. 5.1.1 lid 1: verwerken van gegevens van de cliënt en van echtgenoot, ouders, inwonende kinderen en huisgenoten, voor zover nodig voor onder meer art. 2.3.5 en 2.3.6. | Versie 2026-07-01 | ja, 2026-12-05 |

Niet gelezen, met reden:

- Inlichtingenbureau of BIDN (`inlichtingenbureau.nl`): niet bereikbaar vanuit deze omgeving
  (502 van de proxy). Wat er over het GGK staat, komt uit B-046 en B-047.
- iPgb (pgb via de SVB): alleen een nieuwsbericht op istandaarden.nl gezien (iPgb 2.4 vanaf
  2027-06-21); de standaard niet gelezen. Niet nodig zolang stap 9 alleen over natura gaat.
- De XSD's, de XSLT's, de casuïstiek en de voorbeeldberichten van iWmo 3.2: wel gevonden
  (repository.istandaarden.nl), niet gedownload of gelezen.
- wetten.overheid.nl: blokkeert de omgeving (veiligheidscontrole); de wettekst komt uit de
  officiële repository.
- Een definitie van "werkdag" voor OP090: niet gevonden in de regels, de invulinstructies, de
  begrippenlijst, de handreiking of het webinar. Zie `twijfels-briefing-e-ketenbericht.md`, vraag 2.

## Opnieuw gelezen op 2026-12-10 (stap A1 van het plan)

Voor de regels R-031 tot en met R-033 en voor ADR-0039. Gelezen: de klassen Header, Client en ToegewezenProduct van de
WMO301 in het informatiemodel (B-002), de pagina Copyright van iStandaarden (B-055, nieuw) en de XSD's van iWmo 3.2
(B-056, nieuw; gedownload om te lezen, niet in de repository gezet).

### Wat een WMO301 verplicht bevat

| Deel | Verplicht | Optioneel | Bron |
| --- | --- | --- | --- |
| Header | Berichtcode, versie (3) en subversie (2), afzender (gemeentecode van vier cijfers), ontvanger (AGB-code van acht cijfers), berichtidentificatie (een tot twaalf posities, met de dagtekening) en de XSD-versie | – | B-002 klasse Header; CS015, CS025, RS035, RS036, TR056, TR135 |
| Cliënt | BSN (elfproef, CS002), geboortedatum, geslacht, naam (geslachtsnaam en naamgebruik; voornamen en voorletters optioneel) en **ten minste één adres** (BRP-, correspondentie- of verblijfadres, TR061) | Communicatie (zoals een tolk), juridische status, wettelijke vertegenwoordiging, commentaar, relaties, telefoon en e-mailadres | B-002 klasse Client; B-056 |
| Toegewezen product | Toewijzingsnummer (hoogstens negen cijfers, uniek per gemeente per domein, TR332, OP275), toewijzingsdatum, toewijzingstijd en ingangsdatum | Referentie van de aanbieder (alleen na een verzoek van de aanbieder, TR379), reden wijziging, commentaar | B-002 klasse ToegewezenProduct |
| Toegewezen product, voorwaardelijk | Het product (categorie; de code optioneel) als er geen budget is (CD079); de omvang (volume, eenheid, frequentie) als de productcode is gevuld (CD041); de einddatum bij een frequentie per week of bij een budget (CD075, CD076) | Budget (dan geen omvang, CD077, CD078) | B-002; B-056 |

Wat dat betekent voor de aannames in het plan:

- [F] De aanname "bij het voorbereiden vult de consulent ook in wat de toewijzing nodig heeft: ingangsdatum, einddatum
  en omvang" klopt met de standaard: de ingangsdatum is altijd verplicht; met een productcode is de omvang verplicht;
  met een omvang per week is de einddatum verplicht.
- [F] **Nieuw voor K6:** het adres van de cliënt is een verplicht deel van het bericht (TR061). Bij "de verplichte
  elementen" hoort dus ook een adres; dat is het BRP-adres. Het geslacht is ook verplicht, met de waarde "onbekend" als
  mogelijkheid. De vraag aan de privacy officer (K6) gaat over de optionele gegevens; de verplichte volgen uit de
  standaard.
- [F] **Voor K8:** de productcategorie is een vaste lijst in de XSD (onder meer 01 hulp bij het huishouden en 02
  begeleiding). De productcode is in de XSD vrije tekst van een tot vijf posities. De XSD toetst dus niet op de
  landelijke productcodelijst; dat doet TR381, een controle verderop in de keten. De aanname in K8 ("de validatie toetst
  waarschijnlijk op de codelijst") geldt voor de keten, niet voor de XSD. Eigen codes in hetzelfde formaat komen door
  de XSD.
- [F] De toewijzingsdatum mag niet na de dagtekening van het bericht liggen (TR134), en de dagtekening niet in de
  toekomst (TR135).

### De voorwaarden van iStandaarden (K5)

- [F] De pagina Copyright (B-055) zegt: het auteursrecht op teksten, afbeeldingen en documenten ligt bij Zorginstituut
  Nederland. Verwijzen met een hyperlink en de bron in eigen woorden omschrijven mag. Passages overnemen op de eigen
  website mag met de bronvermelding "Bron: Zorginstituut Nederland – www.istandaarden.nl".
- [F] De pagina zegt niets over het opnemen of verspreiden van XSD's of codelijsten in een repository. De XSD's zelf
  bevatten geen licentie of voorwaarden (B-056). De releasepagina merkt de XSD's, de XSLT's, de codelijsten, de regels
  op berichten, de casuïstiek en de voorbeeldberichten als "Open data" (B-040); wat dat merk toestaat, staat nergens
  op de site die ik kon lezen.
- [P] Daarom komen de XSD's niet in de repository. Een script haalt de zip op bij het bouwen en testen en toetst de
  sha256 (B-056). Dat is de terugvaloptie uit het plan; ADR-0039 werkt het uit.
- [Q] Voor de servicedesk van iStandaarden, naast K2 en K8: mag een leverancier de XSD's en de productcodelijst in een
  openbare of besloten repository opnemen, en onder welke vermelding?
- [F] Een detail voor ADR-0039: `WMO301.xsd` verwijst naar `basisschema.xsd` in kleine letters, het bestand in de zip
  heet `Basisschema.xsd`. Op een bestandssysteem dat hoofdletters onderscheidt (Linux, het image) vindt een validator
  het basisschema niet zonder hernoemen of een eigen resolver.

Op 2026-12-12 (stap C1) gelezen: `WMO302.xsd` geheel, en uit `Basisschema.xsd` de typen die de WMO301 en de WMO302
gebruiken (gemeente, AGB-code, BSN, geslacht, adres, datum, tijd, nummer, retourcode). Niet gelezen: de XSLT's, de
codelijsten (Excel) en de voorbeeldberichten.
