# ADR-0040: Bewaren: de categorie en de bewaartermijn van een zaak afleiden

- Status: besloten
- Datum: 2026-12-20
- Beslisser: Matthijs, 2026-12-20 ("Goedgekeurd!", op de voorstellen van ADR-0040 en ADR-0041). Het plan staat in `docs/ontwerp/plan-stap-10.md` (besloten 2026-12-20,
  ST1 tot en met ST8); dit ADR werkt ST1, ST3, ST4 en ST8 uit voor fase B.

## Context

Stap 10 van de walking skeleton vraagt bij elke zaak en elk document de bewaartermijn en de grondslag. R-034
(`docs/context/archief/regels.md`) zegt wat er moet gelden; dit ADR zegt hoe het systeem het weet.

- [F] De Wmo bewaart vijftien jaar vanaf de laatste wijziging (B-001 art. 5.3.4 lid 1). De selectielijst van 2020
  geeft een verstrekte Wmo-voorziening de categorie 8.1.1 met vijftien jaar (B-052). Per document vraagt de
  Archiefregeling 2026 de categorie uit het selectiebesluit en de bewaartermijn (B-038 art. 2.5).
- [F] Besloten in het plan: per zaak, vanaf de laatste vastlegging (ST3); wat geen categorie heeft, blijft staan
  (ST4); een eigen context en module `archief` (ST1).
- [F] Geen tabel van een zaak heeft nu een categorie of een termijn. De tabellen hebben elk een eigen tijdstip
  (`toegevoegd_op`, `vastgelegd_op` en dergelijke); er is geen ene kolom "laatst gewijzigd".
- [F] De audit heeft per regel een tijdstip, een handeling, een objecttype en een object-ID, met een index op
  `(objecttype, object_id)` (migratie 0028). "Wie zag mijn gegevens" leidt daaruit af welke regels bij een persoon
  horen, en scheidt `raadplegen` van vastleggen (`domain/raadpleging.ts`, ADR-0036).
- [F] De auditregels van een zaak blijven, ook na vernietigen (ST6).
- [F] Het platform leidt af waar het kan (ADR-0029) en rekent met een peildatum (ADR-0015).
- [F] Een gemeente mag van het selectiebesluit afwijken (B-039 art. 3.9), en er is een ontwerp voor een
  selectiebesluit 2027 dat niet is gelezen (`bronnen-briefing-e-stap-10.md`, aanvulling 2026-12-20).

## Opties

### 1. Waar staan de categorieën?

#### Optie 1A: een tabel `bewaarcategorie` per gemeente
Een rij per categorie: het nummer uit het selectiebesluit, de omschrijving, de bewaartermijn in jaren, de grondslag
en het resultaat van de zaak waarbij ze hoort. Alleen de beheerrol schrijft; de app-rol leest. De migratie vult
voor de twee testgemeenten 8.1.1.
- Voor: zoals `gemeente_instelling` en `voorziening` (ADR-0037, optie 4A); een nieuw selectiebesluit of een
  afwijking van een gemeente is een rij, geen release. [P]
- Voor: de categorie die gold, kan in de verklaring van vernietiging worden overgenomen. [P]
- Tegen: een tabel voor nu één rij. Een gemeente zonder rij heeft geen categorie: dan staat overal "geen
  categorie". [F]

#### Optie 1B: vast in het domein
- Voor: het kleinst; de vijftien jaar komt uit de wet, niet uit de gemeente. [F]
- Tegen: het nummer 8.1.1 komt uit een lijst die een einddatum heeft (B-039 art. 7.2); een wijziging vraagt code. [F]

### 2. Hoe weet het systeem de laatste wijziging?

#### Optie 2A: afleiden uit de audit
De laatste auditregel bij de zaak die geen `raadplegen`, geen weigering, geen "bezet" en geen regel van de beheerrol
is. Welke regels bij een zaak horen: dezelfde afleiding per objecttype als "wie zag mijn gegevens".
Ook geen vastlegging zijn de auditregels van het vernietigen zelf: de controle (akkoord), de uitzondering en de
vernietiging van R-035 en R-036, te herkennen aan het doel `bewaartermijn bewaken` (ADR-0041, optie 2A). Zo zegt R-034
het ook: ze gaan over het vernietigen, niet over de zaak. Telden ze mee, dan verschoof een akkoord de vroegste dag en
verviel het daarmee zelf (ADR-0041, optie 1A). [F]
- Voor: geen kolom en geen trigger; elke vastlegging schrijft al een auditregel (harde regel), dus een nieuwe use
  case telt vanzelf mee. [F]
- Voor: één plek die zegt wat "bekijken" en wat "vastleggen" is, gedeeld met R-024. [F]
- Tegen: de bewaartermijn hangt dan aan de audit. Dat kan zolang de auditregels blijven (ST6); verandert dat
  antwoord, dan moet dit opnieuw. [F]
- Tegen: een nieuw objecttype moet in de afleiding, anders telt het niet mee en is de dag te vroeg. Een test per
  objecttype, en een test die elk objecttype uit de audit van de testruns eist. [P]
- Tegen: een auditregel van een weigering heet per use case anders (`... geweigerd`, `... bezet`); de afleiding
  herkent ze aan dat einde. Een test bewaakt de lijst. [P]

#### Optie 2B: het laatste tijdstip uit de tabellen van de zaak
- Voor: hangt niet aan de audit. [P]
- Tegen: een query over ruim vijftien tabellen, elk met een eigen kolom; een nieuwe tabel wordt makkelijk vergeten,
  en dan is de dag te vroeg zonder dat een test het ziet. [P]

#### Optie 2C: een kolom `laatste_wijziging` bij de melding, bijgewerkt door elke use case of een trigger
- Voor: één kolom om te lezen en te sorteren. [P]
- Tegen: bijwerken in plaats van afleiden (ADR-0029); de app-rol voegt nu alleen toe aan `melding`; een trigger op
  elke tabel van de zaak, en een herstel dat de triggers moet omzeilen (migratie 0026). [F]

### 3. Wanneer heeft een zaak een categorie?

#### Optie 3A: afgeleid uit het resultaat
Een melding die `afgerond` is met een bekendgemaakte beschikking heeft het resultaat "verstrekt" en daarmee de
categorie die de gemeente daarvoor heeft. Geen opgeslagen keuze.
- Voor: niemand kiest of vergeet een categorie; een nieuw resultaat (afwijzen, intrekken) is later een nieuwe
  afleiding met een nieuwe rij. [P]
- Tegen: een zaak die om een eigen reden een andere categorie moet krijgen, kan dat niet. [A] Niet nodig in stap 10.

#### Optie 3B: de consulent of de besluitvormer kiest de categorie bij het afronden
- Voor: dichter bij een zaaksysteem [A].
- Tegen: een extra handeling met een eigen fout; de selectielijst waardeert op het resultaat, niet op een keuze
  (B-052 par. 1.5). [F]

### 4. Waar komt de code?

#### Optie 4A: een eigen module `apps/api/src/archief/`
Het domein (de categorie, de vroegste dag, de lijst) in `archief/domain/`. De module leest de melding, de
beschikking en de audit via wat `wmo-melding`, `wmo-aanvraag` en `audit` aanbieden; ze schrijft in fase B niets.
- Voor: ST1; geen van de twee bestaande contexten groeit. [F]
- Tegen: de zaak in de werkplek toont de velden, dus `wmo-melding` roept `archief` aan; de richting moet vastliggen:
  `archief` kent de andere twee, niet andersom, en de controller voegt samen. [P]

## Besluit

**1A, 2A, 3A en 4A** (besloten 2026-12-20, het voorstel).

- De categorieën staan per gemeente in `bewaarcategorie`; de migratie vult 8.1.1 met vijftien jaar en de grondslag
  Wmo 2015 art. 5.3.4.
- De laatste wijziging en de vroegste dag van vernietigen worden bij elke opvraging afgeleid uit de audit, op een
  peildatum. De auditregels met het doel `bewaartermijn bewaken` tellen daarbij niet mee; een test bewaakt dat een
  akkoord of een uitzondering de vroegste dag niet verschuift (fase C, als die regels er komen).
- De categorie volgt uit het resultaat van de zaak. Zonder resultaat of zonder rij: "geen categorie".
- De vaste zin in het portaal (ST8) is een tekst in het portaal met de termijn en de grondslag uit de categorie;
  Matthijs stelt de tekst vast.

## Gevolgen

- Positief: geen kolom op een bestaande tabel en geen wijziging aan `audit`; een herstel uit een oudere back-up
  blijft werken (LES-0014). De metadata van B-038 art. 2.5 die ontbraken (categorie, bewaartermijn), zijn er voor
  elk document via zijn zaak.
- Negatief: de vroegste dag is zo goed als de afleiding per objecttype. De fout die telt, is een dag die te vroeg
  is; daarom toetst fase C bij het vernietigen opnieuw (ADR-0041) en vernietigt het systeem nooit uit zichzelf.
- Negatief: elke opvraging van een zaak rekent de laatste wijziging uit de audit. [A] Met de index van migratie
  0028 is dat één zoekactie per objecttype; bij de lijst van fase C per zaak. Te meten in fase B.
- Omkeerbaarheid: goed. Fase B schrijft alleen de tabel `bewaarcategorie`; alles daarnaast is lezen. Van 2A naar 2C
  kan later met een migratie die de kolom vult uit de audit.

## Open punten

- [Q] De Object Lock telt vijftien jaar vanaf het opslaan (ADR-0030) en is dus eerder voorbij dan de bewaartermijn
  vanaf de laatste wijziging. [P] De lock blijft een ondergrens tegen verwijderen door de app; de bewaartermijn
  bewaakt het systeem. Aanvulling op ADR-0030 in de PR van fase B.
- [Q] De metadata voor documenten die langer dan tien jaar blijven (B-038 art. 2.7 en 2.8): de programmatuur, de
  uitkomst van integriteitscontroles en een permanent kenmerk. Er is een sha256 per document, geen controle die hem
  later opnieuw uitrekent. Niet in stap 10. Archiefcollega.
- [Q] De verwijzing in `bewaarcategorie` naar het selectiebesluit: de lijst van 2020 (B-052) tot er een nieuw
  besluit is. Archiefcollega.
- [Q] Verslag, beschikking en bericht zijn ook documenten in de zin van de Archiefwet (B-022 art. 1.1) en staan als
  rijen in de database. Of de metadata van art. 2.5 daar per stuk moeten staan, of via de zaak volstaan:
  archiefcollega.

## Aanvulling 2026-12-22: een categorie per domein

Jeugd bewaart een dossier twintig jaar (B-052, 8.1.2; R-046 van jeugd). `bewaarcategorie` heeft daarom een kolom `domein` (migratie 0053), met één
categorie per domein en resultaat. Een domein neemt nooit de termijn van een ander over: zonder eigen rij is er geen categorie. Voor de Wmo
verandert er niets. De afleiding uit de audit (optie 2A) is dezelfde.

## Aanvulling 2026-12-27: drie resultaten en een termijn in weken voor Inkomen

- Status: besloten door Matthijs op 2026-12-27 (kaart: "Ja, in dezelfde tabel").
- [F] De selectielijst geeft voor een uitkering of inkomensvoorziening per resultaat een eigen termijn: verstrekt tien jaar (8.1), geweigerd vijf jaar (8.2), en afgebroken in het sociaal domein zes weken (8.4.1; B-052).
- [P] **`bewaarcategorie` krijgt een kolom `bewaartermijn_weken`**, en bij Inkomen zijn ook de resultaten `afgewezen` en `afgebroken` mogelijk (migratie 0110). Een rij heeft een termijn in jaren of in weken, nooit allebei.
- [P] Voor de Wmo en Jeugd verandert er niets: de database laat daar alleen `verstrekt` toe, en alleen jaren.
- [P] Bij Inkomen begint de termijn bij het sluiten van het dossier (R-071 van inkomen), en niet bij de laatste wijziging in de audit (optie 2A). Na het sluiten kan er niets veranderen zonder dat het dossier weer opengaat.
- [P] Een inrichtingsbestand noemt voor Inkomen precies drie categorieën, of geen als de gemeente dit domein niet gebruikt.
- Alternatief: een eigen tabel voor Inkomen. Niet gekozen: de gemeente zou termijnen dan op twee plekken bijhouden, terwijl een nieuw selectiebesluit voor alles tegelijk geldt.
- Alternatief: de weken omrekenen naar dagen of een deel van een jaar. Niet gekozen: dan staat er iets anders dan in de selectielijst.
- Negatief: het nummer is de sleutel van de tabel. Krijgt de Wmo later ook een categorie 8.2, dan moet de sleutel het domein erbij krijgen.
- Negatief: een termijn die pas later ingaat, is niet vooraf klaar te zetten. Een nieuw selectiebesluit voert de gemeente in op de dag dat het geldt.
