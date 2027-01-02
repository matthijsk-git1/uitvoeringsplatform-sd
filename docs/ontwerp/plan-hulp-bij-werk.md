# Plan: hulp bij werk aanvragen, met een plan van aanpak

- Datum: 2027-01-02
- **Status: akkoord op hoofdlijnen (Matthijs, 2027-01-02, WB1 tot en met WB7).** De twee ontwerpvoorstellen zijn uitgewerkt en besloten in ADR-0061 en ADR-0062. Er is niets gebouwd, en er is geen besluit om te bouwen.
- Onderzochte commit: `a79b396e` (`main`). Er is niets gedraaid tegen een database, Keycloak of cluster.
- Peildatum van de bronnen: 2027-01-02. Het recht dat telt, is dat vanaf 2027-01-01.

Labels: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag. Dit plan is geen juridisch advies. De regels staan in [`docs/context/werk/regels.md`](../context/werk/regels.md).

## In het kort

- **De route** [P]: een inwoner van 27 jaar of ouder met algemene bijstand vraagt een cursus of opleiding aan. De gemeente onderzoekt en besluit. Daarna maken ze samen een plan, en evalueren ze dat op een vaste dag.
- **Waarom deze eerst** [P]: aanvragen, onderzoeken en besluiten lijken op wat er al is. Nieuw is wat daarna komt: een plan dat verandert, en een evaluatie die terugkomt.
- **Hulp bij werk is geen gunst** [F]: wie algemene bijstand krijgt, heeft aanspraak op ondersteuning, en op een voorziening die het college nodig vindt (B-073 art. 10 lid 1). De gemeente kiest welke, en moet uitleggen waarom
  die bij deze inwoner past (B-151, B-152).
- **Het grootste risico zit in het plan** [P]: een afspraak kan ongemerkt een plicht worden. Dan is het een besluit, met een brief en bezwaar (B-150, B-153 [F]).
- **Er gaat in deze route geen geld om** [P]. De opleider betalen gebeurt buiten het systeem.

## De route

| Stap | Wat er gebeurt | Wie | Regels |
| --- | --- | --- | --- |
| 1 | Aanvragen in het portaal, met twee vragen. Ontvangstbevestiging met de uiterste beslisdatum | inwoner | R-130, R-131 |
| 2 | Nagaan of iemand in de route past. Zo niet, dan gaat de aanvraag naar een mens buiten het systeem | werkconsulent | R-132 |
| 3 | Gesprek en vijf vragen, zo nodig één keer om aanvulling vragen | werkconsulent | R-133 |
| 4 | Voorbereiden, vaststellen en bekendmaken | werkconsulent, werkbesluitvormer | R-134 |
| 5 | Het plan van aanpak. De inwoner leest het en kan reageren | inwoner en werkconsulent | R-135 |
| 6 | Evalueren: doorgaan, bijstellen of afronden. Dit komt terug tot de hulp klaar is | inwoner en werkconsulent | R-136 |
| 7 | Sluiten, bewaren, en na de termijn vernietigen | werkconsulent, vernietiger | R-137 |

```mermaid
sequenceDiagram
  actor I as Inwoner
  participant C as Werkconsulent
  participant B as Werkbesluitvormer
  I->>C: aanvraag
  C->>I: gesprek, zo nodig vraag om aanvulling
  C->>B: onderzoek en voorstel voor het besluit
  B->>I: besluit 1, met bezwaar
  C->>I: plan, versie 1
  I->>C: eens, of niet eens met toelichting
  loop elke evaluatie
    C->>I: samen evalueren
    alt alleen een eigen stap verandert
      C->>I: plan, nieuwe versie
    else een verplichting of de hulp zelf verandert
      C->>B: voorstel voor een nieuw besluit
      B->>I: nieuw besluit, met bezwaar
      C->>I: plan, nieuwe versie
    end
  end
  C->>I: afgerond, dossier sluit
```

Wat niet in de route zit, staat in [`docs/context/werk/README.md`](../context/werk/README.md).

## Wat er al is, en wat nieuw is

| Onderdeel | Stand |
| --- | --- |
| Aanvragen in het portaal, ontvangstbevestiging, aanvullen, beslistermijn | er is een voorbeeld bij bijzondere bijstand; de tabellen en schermen zijn nieuw |
| Verdelen, oppakken, herverdelen en teams | er is een voorbeeld; de rollen en het team van Werk zijn nieuw |
| Besluiten in een reeks | de vorm van ADR-0047 past; de soorten zijn nieuw |
| Plan van aanpak met versies en een reactie van de inwoner | **nieuw**; het verslag bij de Wmo (ADR-0028) heeft ook versies en een reactie |
| Een evaluatie die steeds terugkomt | **nieuw**; afleiden volgens ADR-0029 |
| Sluiten, bewaartermijn en vernietigen | er is een voorbeeld; de categorie is een open vraag (W8) |

## Twee ontwerpvoorstellen, op hoofdlijnen

O1 is ADR-0061 en O2 is ADR-0062, elk met een eigen akkoord. Wijkt een ADR af van de hoofdlijn hieronder, dan geldt het ADR. Alle keuzes hieronder zijn [P].

### O1. Plan, besluit en evaluatie

De wet zegt wat er in een plan staat (B-073 art. 44a [F]), en bij mensen tot 27 jaar ook dat het een bijlage bij het besluit over bijstand is (art. 44 lid 4 [F]). Voor wie ouder is, zegt ze niet waar het plan bij hoort.

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Het plan is een bijlage bij het besluit | één document, de status is duidelijk | elke kleine wijziging vraagt een nieuw besluit, of het plan blijft achter |
| **B. Het plan staat apart, met versies. Een verplichting of andere hulp vraagt eerst een besluit** | kleine afspraken zijn snel aan te passen, en een plicht krijgt altijd een brief en bezwaar | iemand moet per afspraak het onderscheid maken, en kan zich vergissen |
| C. Elke versie van het plan is een besluit | geen twijfel over bezwaar | veel brieven, ook over dingen die de inwoner zelf wil doen |

**Voorstel: B.**

- `werkbesluit`: aanvraag, volgnummer, soort, inhoud, vastgesteld door en op. Alleen toevoegen, zoals ADR-0047.
- `plan` heeft versies, en elke versie heeft afspraken met een soort. Een `verplichting` verwijst verplicht naar een bekendgemaakt besluit. De database dwingt die verwijzing af.
- `evaluatie` en `planreactie` zijn rijen die alleen worden toegevoegd. Of een evaluatie komt, nadert of te laat is, wordt afgeleid.
- **Kleinste proef:** V-W7 en V-W8 achter elkaar. Een plan met een verplichting zonder besluit is ook rechtstreeks in de database niet op te slaan.

### O2. Een eigen context, rollen en databaserol

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Werk bij Inkomen voegen | één wet, minder code en rollen | een werkconsulent kan dan bij inkomen en schulden, en andersom |
| **B. Een eigen context `werk`, drie rollen en de databaserol `werk_<gemeente>`** | iedereen ziet alleen wat bij de taak hoort, ook als de code een fout heeft | een vierde domein om te onderhouden; wie beide taken doet, heeft twee rollen nodig |
| C. Een eigen context, met de databaserol van Inkomen | geen nieuwe databaserol | een vergeten filter toont gegevens van het andere domein |

**Voorstel: B**, zoals ADR-0050 voor Inkomen.

- `werkconsulent` en `werkteamleider` werken in een team, `werkbesluitvormer` voor de hele gemeente (R-138).
- De rol komt op een gevulde database met het bestaande commando `rollen`.
- Documenten zitten niet in de eerste versie. Komen ze er, dan krijgt Werk een eigen bucket, zoals Inkomen.
- **Kleinste proef:** V-W12 en V-W16, rechtstreeks tegen de database.

## Bouwstappen, als daartoe besloten wordt

[P] Nu wordt er niets gebouwd. Elke stap is een pull request, met de tests eerst. Verwante stappen kunnen samen als Matthijs dat wil.

| Stap | Wat er daarna kan | Wat erbij hoort |
| --- | --- | --- |
| S1 | De termijn, de soorten besluit, het plan en de evaluatiedag kloppen in de domeinlaag | `werk/regels.md` in `regel-ids.test.ts`; nog geen database |
| S2 | Een medewerker heeft een rol en een team van Werk, en andere domeinen zien niets | ADR bij O2, dreigingsmodel, databaserol en audit; volle run |
| S3 | Een inwoner vraagt aan en krijgt een bevestiging | R-130 en R-131, API en portaal |
| S4 | De consulent pakt op, gaat na of iemand past, onderzoekt en vraagt aan te vullen | R-132 en R-133, API en werkplek |
| S5 | De besluitvormer stelt vast en de inwoner leest het besluit | ADR bij O1, R-134 |
| S6 | Inwoner en consulent hebben een plan met versies, en de inwoner reageert | R-135 |
| S7 | Evaluaties komen op tijd terug, en bijstellen vraagt waar nodig een nieuw besluit | R-136 |
| S8 | Het dossier sluit, krijgt een bewaartermijn en is daarna te vernietigen | R-137 |
| S9 | De hele route is te zien en te toetsen | specificatie, toegankelijkheid, demo en bewijsrapport |

S2 en S5 raken autorisatie en datamodel en wachten op hun ADR. De uitbreidingen van Jeugd en bijzondere bijstand raken dezelfde lijsten met rollen, doelen en migraties. Beginnen als die klaar zijn, scheelt conflicten.

## Wanneer de route bewezen is

1. Elke regel heeft een bron, en een jurist, een privacyfunctionaris en een consulent werk hebben ze nagelezen.
2. Elk besluit zegt waaruit de hulp bestaat, waarom die past en hoelang ze duurt (V-W1, V-W6).
3. Een verplichting zonder bekendgemaakt besluit is niet op te slaan, ook niet buiten de API om (V-W7).
4. Na een wijziging zijn het oude plan en het oude besluit nog te lezen zoals ze waren (V-W7, V-W8).
5. Een evaluatie die te laat is, blijft zichtbaar en leidt tot niets vanzelf (V-W9).
6. Zwijgen van de inwoner staat nergens als akkoord (V-W10).
7. Wie voorbereidt, stelt niet vast, ook niet buiten de API om (V-W12).
8. Een medewerker van een ander domein ziet niet dat de zaak bestaat (V-W16).

## Beslissingen voor Matthijs

| # | Beslissing | Advies | Belangrijkste nadeel van het advies |
| --- | --- | --- | --- |
| WB1 | De grenzen: één inwoner van 27 jaar of ouder, met algemene bijstand van deze gemeente, zelf via het portaal | **Ja** | Wie geen bijstand krijgt of jonger is, heeft soms ook recht op hulp en gaat nog buiten het systeem om |
| WB2 | Eén soort hulp, een cursus of opleiding, zonder betaling in het systeem | **Ja** | Inkopen en betalen gebeurt erbuiten; het systeem weet niet of de cursus echt is geregeld |
| WB3 | O1: het plan staat apart, met versies; een verplichting of andere hulp vraagt eerst een besluit | **Optie B, uitwerken tot ADR** | De consulent moet per afspraak kiezen, en een verkeerde keuze ontneemt de inwoner bezwaar |
| WB4 | O2: een eigen context `werk` met drie eigen rollen | **Ja, uitwerken tot ADR** | In een kleine gemeente heeft iemand die beide doet twee rollen nodig, en twee werkvoorraden |
| WB5 | O2: een eigen databaserol `werk_<gemeente>` | **Ja, uitwerken tot ADR** | Nog een rol, wachtwoord en verbinding per gemeente |
| WB6 | Geen diagnose of medicijnen vastleggen, alleen wat iemand kan en nodig heeft | **Ja** | Open velden zijn niet af te dwingen, en wie medisch advies nodig heeft, valt buiten de route |
| WB7 | De inwoner ziet het plan en kan reageren, maar akkoord is geen voorwaarde | **Ja** | De inwoner kan zich gepasseerd voelen, terwijl de wet "in samenspraak" zegt |

WB3, WB6 en WB7 raken de inwoner het meest. De vragen erbij voor deskundigen zijn W1, W3 en W4 in [`open-vragen.md`](../context/werk/open-vragen.md).

## Wat ik niet heb kunnen vaststellen

- De officiële tekst van de Participatiewet per 2027-01-01 mist nog wijzigingen die wel gelden (B-074). Ik las de wet en de wijzigingswet naast elkaar. Komt er een nieuwere tekst, dan moeten R-130 tot en met R-138 worden nagelezen.
- B-150 en B-151 gaan over de Wet werk en bijstand. Voor het maatwerk zegt de Raad dat het ook onder de Participatiewet geldt (B-152). Dat een afspraak een besluit kan zijn, zegt hij daar niet; de toelichting bij de wet wijst dezelfde
  kant op (B-153).
- Ik las één regionale verordening (B-154). Die laat zien wat kan, niet wat gebruikelijk is.
- Er komen regels over Werkcentra. Het wetsvoorstel was op 2027-01-02 nog niet aangenomen. Deze route heeft er geen koppeling mee.
- Hoe vaak consulenten evalueren en of de vijf vragen kloppen, weet ik niet (W7).

## Daarna

De tweede flow ligt voor de hand [P]: afspraken op initiatief van de gemeente. Beschikkingen over arbeidsinschakeling en de tegenprestatie van vóór 2027 moeten binnen twaalf maanden worden herzien (B-073 art. 78ff lid 4 [F]). Die flow
gebruikt hetzelfde besluit, plan en dezelfde evaluatie.

## Beslislogboek

| Datum | Wat | Door |
| --- | --- | --- |
| 2027-01-02 | Eerste flow voor Werk: "Hulp bij werk aanvragen, met plan". Alleen ontwerp | Matthijs |
| 2027-01-02 | Bronnen, regels, concept-cases, open vragen en dit plan opgesteld; wacht op WB1 tot en met WB7 | Claude Code |
| 2027-01-02 | Akkoord op alle adviezen, WB1 tot en met WB7. Geen besluit om te bouwen | Matthijs |
| 2027-01-02 | ADR-0061 en ADR-0062 voorgesteld; nieuw daarin is de soort besluit `wijziging` | Claude Code |
| 2027-01-02 | ADR-0061 en ADR-0062 besloten, elk met een eigen akkoord. Geen besluit om te bouwen | Matthijs |
