# Concept-specificaties voor de kernhandelingen

Concepten van Claude Code (2026-10-27) voor de drie kernhandelingen uit ADR-0006 (aanvulling
2026-10-27), gemaakt van de voorbeelden in `../flows-walking-skeleton.md`. Cucumber leest deze map niet.

**Sinds 2026-12-22** schrijft Claude Code specificaties direct in `tests/specificaties/`; de merge door Matthijs is de
goedkeuring (ADR-0006, aanvulling 2026-12-22). Deze map is alleen nog voor een concept dat Matthijs eerst los wil
lezen. Wat hieronder staat over verplaatsen en alleen-lezen, is hoe het tot die dag ging.

**Stand 2026-10-28:** alle drie goedgekeurd door Matthijs en door hem verplaatst naar `tests/specificaties/`
(herstelplan 3.2). De keuzes staan in het herstelplan. In `tests/scenarios.ts` zijn ze uitgesteld tot ze in 3.3
gebouwd zijn. Deze map is nu leeg op deze README na; die blijft staan voor de afspraken hieronder en voor de
volgende concepten.

| Bestand (nu in `tests/specificaties/`) | Kernhandeling | Regels | Eerst via |
| --- | --- | --- | --- |
| `melden-in-het-portaal.feature` | Melden in het portaal (stap 1), en het verdelen daarna (stap 3) | R-001, R-007, R-008, R-009, R-021 | API en browser (portaal); het verdelen eerst alleen via de API |
| `verslag-en-correctie.feature` | Het verslag verstrekken en een correctie (stap 5) | R-012, R-014, R-017 | API |
| `herverdelen.feature` | Herverdelen met een reden (stap 3) | R-010, R-022 | API |

**Stand 2026-11-14:** drie nieuwe concepten in deze map. Documenten en contactmoment zijn goedgekeurd door Matthijs
(2026-11-14, "Alles akkoord en doen"), met het voorstel om scenario 5 tot en met 7 van het contactmoment alleen via
de API te draaien; ze wachten op het verplaatsen naar `tests/specificaties/`, dat doet Matthijs (het pad is
alleen-lezen voor Claude Code). Overdragen is een concept ter goedkeuring.

**Stand 2026-11-23:** documenten en contactmoment door Matthijs verplaatst naar `tests/specificaties/`. In
`tests/scenarios.ts` zijn ze uitgesteld tot D2 en C2 ze bouwen. Overdragen staat nog hier.

**Stand 2026-12-03:** D2 en C2 zijn gebouwd. De scenario's van documenten staan sinds #292 (D2) in `UITGEVOERD`,
die van het contactmoment sinds #303 (C2); `UITGESTELD` in `tests/scenarios.ts` is leeg. Wat niet via de browser
kan, staat met een reden in `ALLEEN_VIA_DE_API`. Overdragen staat nog hier, als concept.

| Bestand | Handeling | Regels | Stand |
| --- | --- | --- | --- |
| `documenten.feature` | Documenten bij een melding (D1, stap 6) | R-005, R-018, R-020 | Goedgekeurd 2026-11-14; in `tests/specificaties/` sinds 2026-11-23; uitgevoerd sinds #292 (D2) |
| `contactmoment.feature` | Contactmoment vastleggen en registreren als melding (C1) | R-005, R-019 | Goedgekeurd 2026-11-14; in `tests/specificaties/` sinds 2026-11-23; uitgevoerd sinds #303 (C2) |
| `overdragen.feature` (nu in `tests/specificaties/`) | Werk overdragen (T3) | R-001, R-005, R-010, R-022, C-R06 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-09; uitgevoerd sinds 2026-12-09 |

**Stand 2026-12-05:** acht nieuwe concepten in deze map, voor gedrag dat gebouwd is zonder specificatie (spoor 5 in
`../plan-vervolg-in-sporen.md`). Samen 44 scenario's; alle bestanden zijn gelezen met de Gherkin-parser van het
project. Elk bestand noemt per scenario de regels en de golden cases, zet [Q] waar een golden case ontbreekt, en
eindigt met "Niet opgenomen": wat bewust geen scenario kreeg, met de reden. In `overdragen.feature` is de vraag over
het team-ID vervallen (#339).

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `overdragen.feature` (nu in `tests/specificaties/`) | Werk overdragen (T3) | R-001, R-005, R-010, R-022, C-R06 | 9 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-09; uitgevoerd sinds 2026-12-09 |
| `reageren-op-het-verslag.feature` (nu in `tests/specificaties/`) | Reageren op het verslag, en of aanvragen mogelijk is | R-014, R-015, R-016 | 9 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `verslag-versies.feature` (nu in `tests/specificaties/`) | Wat veranderde in een versie, en "concept veranderd" | R-014, R-017 | 6 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `zaak-voorbereiden.feature` (nu in `tests/specificaties/`) | Voorbereiden met alleen de eigen melding, en "onderzoek uitgevoerd" | R-011, R-013 | 6 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `mijn-teams.feature` (nu in `tests/specificaties/`) | De teamleider ziet de eigen teams met hun consulenten | R-022, ADR-0034 | 6 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `toewijzen-en-verdelen.feature` (nu in `tests/specificaties/`) | Verdelen na de melding, en toewijzen door de teamleider | R-009, R-010 | 4 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `herverdelen-aanvulling.feature` (nu in `tests/specificaties/`) | Wat `herverdelen.feature` nog niet dekt | R-010 | 3 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `berichten-en-kennisgeving.feature` (nu in `tests/specificaties/`) | Berichten in het portaal en de kennisgeving per e-mail | R-008, R-021 | 6 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |
| `melden-namens-een-ander.feature` (nu in `tests/specificaties/`) | Melden namens een ander, en wat de melder ziet | R-005, R-007, R-014 | 4 | Goedgekeurd door Matthijs 2026-12-08; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |

Vragen voor Matthijs die bij meer dan één bestand spelen. [F] Besloten door Matthijs op 2026-12-08, bij het goedkeuren
van alle negen bestanden: de keuzes in de concepten gelden. Testgegevens via de database-driver waar de API dat niet kan,
de mail in de specificatie (de kennisgever en Mailpit in de driver), "anders" met een toelichting bij een eerste
toewijzing, en scenario's zonder golden case met hun [Q] in het bestand.

- [F] (was [Q]) Testgegevens in een specificatie. `zaak-voorbereiden` heeft een verstrekking op een vaste dag nodig (GC-063,
  GC-064) en een afgeronde melding (GC-052); de API leest de echte klok (ADR-0015) en kent geen afronden. Dat kan
  alleen als testgegeven via de database-driver, zoals bij `overdragen`. Akkoord, of alleen in de unittests houden?
- [F] (was [Q]) De mail in een specificatie. De twee scenario's over de mail in `berichten-en-kennisgeving` vragen een ronde
  van de kennisgever tijdens de specificaties en Mailpit in de driver; nu draait de kennisgever daar niet.
- [F] (was [Q]) De reden bij een eerste toewijzing door de teamleider (`toewijzen-en-verdelen`): de vaste lijst met redenen is
  gemaakt voor herverdelen. Het concept gebruikt "anders" met een toelichting.
- [F] (was [Q]) Golden cases. Ruim de helft van de 44 scenario's heeft geen golden case; het staat per scenario in het
  bestand. In `verslag-versies` en `mijn-teams` geldt het voor elk scenario.

**Stand 2026-12-08:** `mijn-teams.feature` wordt uitgevoerd (spoor 5, stap 4): alle zes scenario's via de API, en vijf
ook via de werkplek in de browser (de eigen teams op Werk overdragen, met één team of met de keuze van het team). Alleen
via de API: een consulent die de teams probeert te bekijken, met de reden uit de kop van het bestand (zonder de rol
teamleider staat Werk overdragen niet in de kop).

**Stand 2026-12-07:** een nieuw concept van spoor 10 (`../plan-wie-zag-mijn-gegevens.md`, WZ1 tot en met WZ12
akkoord op 2026-12-07). Gelezen met de Gherkin-parser van het project.

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `wie-zag-mijn-gegevens.feature` (nu in `tests/specificaties/`) | De inwoner ziet wie zijn gegevens zag, wanneer en waarvoor (P5) | R-005, R-024 | 6 | Goedgekeurd door Matthijs 2026-12-07; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |

**Stand 2026-12-08:** `wie-zag-mijn-gegevens.feature` wordt uitgevoerd (spoor 5, stap 4): alle zes scenario's via de
API, en vier ook via het portaal in de browser. Alleen via de API: een inwoner van een andere gemeente, met de reden uit
de kop van het bestand, en de melding namens, omdat het portaal melden namens een ander niet aanbiedt (besluit van
Matthijs, 2026-12-08).

**Stand 2026-12-09:** `toewijzen-en-verdelen.feature` wordt uitgevoerd (spoor 5, stap 4): alle vier scenario's via de
API en in de browser (melden in het portaal, de werkvoorraad en de teamwerkvoorraad met "Toewijzen" in de werkplek). De
openstaande meldingen, de laatste toewijzing en de afwezigheid zijn testgegevens via de database-driver, voor de duur
van het scenario; alleen de toewijzing zelf blijft, met een afgeronde melding, want die geschiedenis groeit alleen.

**Stand 2026-12-09:** `herverdelen-aanvulling.feature` wordt uitgevoerd (spoor 5, stap 4): alle drie scenario's via de
API en via de werkplek in de browser (de teamwerkvoorraad, de zaak en de eigen werkvoorraad).

**Stand 2026-12-09:** `berichten-en-kennisgeving.feature` wordt uitgevoerd (spoor 5, stap 4): alle zes scenario's via de
API, en vier ook via het portaal in de browser (de berichten en de keuze voor de e-mail op `/berichten`). De twee over de
mail zelf alleen via de API: `scripts/ci/test-omgeving.sh` start de kennisgever naast de API-run, de stap wacht hoogstens
20 seconden op zijn auditregel en de driver leest de mail via de HTTP-API van Mailpit (besluit van Matthijs,
2026-12-09). Elk scenario over de mail gebruikt een eigen adres op example.nl, uniek per scenario.

**Stand 2026-12-09:** `melden-namens-een-ander.feature` wordt uitgevoerd (spoor 5, stap 4): alle vier scenario's
alleen via de API, met de reden uit de kop van het bestand: elk scenario begint met een melding namens een ander, en het
portaal biedt dat niet aan (besluit van Matthijs, 2026-12-08). De weigering bij "Instemmen bij een melding namens een
ander" toetst ook in de database van de gemeente dat de ander de cliënt is.

**Stand 2026-12-09:** `overdragen.feature` is goedgekeurd en door Matthijs verplaatst naar `tests/specificaties/`, met de
nieuwe naam 'Met de reden "anders" is bij overdragen een toelichting nodig' (die van herverdelen blijft). Het wordt
uitgevoerd (spoor 5, stap 4): alle negen scenario's via de API, en zes ook via de werkplek op Werk overdragen. De drie
die het scherm niet aanbiedt, staan in `ALLEEN_VIA_DE_API`, zoals de kop van het bestand voorstelt. Een afgeronde
melding is een testgegeven via de database-driver; een weigering staat in de audit op het team.

Ook op 2026-12-07: een concept van spoor 9 (`../plan-beheer-teams-en-medewerkers.md`, stap 6; BH1 tot en met BH10
akkoord op 2026-12-07). Gelezen met de Gherkin-parser van het project. Bram en Lotte zijn de testbeheerders in de
realms, met alleen de rol `beheerder` (ADR-0035).

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `beheer.feature` (nu in `tests/specificaties/`) | De beheerder richt teams en lidmaatschappen in en legt medewerkers vast (BH1 tot en met BH10) | R-005, R-022, R-023 | 11 | Goedgekeurd door Matthijs 2026-12-07; door hem verplaatst op 2026-12-08; in `tests/scenarios.ts` uitgesteld tot de stappen er zijn |

**Stand 2026-12-08:** `beheer.feature` wordt uitgevoerd (spoor 5, stap 4): alle elf scenario's via de API, en acht
ook via de werkplek in de browser (het scherm Teams en medewerkers, en voor de teamleider de eigen teams op Werk
overdragen). Drie alleen via de API, met de reden uit de kop van het bestand: een team van een andere gemeente, een
teamleider die een lid toevoegt, en een beheerder die een melding probeert in te zien (`ALLEEN_VIA_DE_API` in
`tests/scenarios.ts`).

**Stand 2026-12-09:** `reageren-op-het-verslag.feature` wordt uitgevoerd (spoor 5, stap 4): alle negen scenario's via
de API, en zes ook in de browser (het blok "Uw reactie" en mijn zaak in het portaal, de reactie bij de versie in de
werkplek). Drie weigeringen alleen via de API, met de reden uit de kop van het bestand: een andere inwoner, geen
verstrekt verslag, en geen antwoord over het verslag.

**Stand 2026-12-09:** `verslag-versies.feature` wordt uitgevoerd (spoor 5, stap 4): alle zes scenario's via de API, en
"De consulent ziet wat er veranderde in de nieuwe versie" ook via de werkplek in de browser (het uitklapblok bij versie
2). De andere vijf alleen via de API, met de redenen uit de kop van het bestand: geen uitklapblok bij versie 1, een
andere consulent krijgt het verslagscherm niet te zien, en "het concept elders opgeslagen" vraagt een tweede scherm.

**Stand 2026-12-09:** `zaak-voorbereiden.feature` wordt uitgevoerd (spoor 5, stap 4): alle zes scenario's via de API en
via de werkplek in de browser (de zaak). De meldingen van Kees, een afgeronde melding en een verstrekking op een vaste
dag zijn testgegevens via de database-driver, zoals besloten bij het goedkeuren.

**Stand 2026-12-10:** twee nieuwe concepten in deze map, van fase A van stap 8 en 9 (`../plan-stap-8-en-9.md`, stap
A5). Er is nog niets gebouwd: de regels R-025 tot en met R-033 staan in `docs/context/wmo-aanvraag/regels.md`, de
concept-cases V-E1 tot en met V-E29 en V-K1 tot en met V-K13 in `docs/context/wmo-aanvraag/wacht-op-plan/`, en
ADR-0037, 0038 en 0039 zijn besloten op 2026-12-10. Beide bestanden zijn gelezen met de Gherkin-parser van het project. Elk
scenario noemt de regels, de bron en de concept-case; elk bestand eindigt met "Niet opgenomen". De open vragen staan
in de kop van elk bestand.

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `aanvragen-en-beschikken.feature` | Aanvragen, de beslistermijn, voorbereiden, toetsen, vaststellen en bekendmaken (stap 8) | R-025 tot en met R-030 | 18 | Concept ter goedkeuring |
| `toewijzing-naar-aanbieder.feature` | De toewijzing naar de aanbieder, het retourbericht en opnieuw versturen (stap 9) | R-031, R-032, R-033 | 12 | Concept ter goedkeuring |

**Stand 2026-12-12:** `aanvragen-en-beschikken.feature` is goedgekeurd met 21 scenario's en staat sinds #457 in
`tests/specificaties/`. `toewijzing-naar-aanbieder.feature` is bij de bouw van stap C8 bijgewerkt naar 13 scenario's
(wat er veranderde, staat in ADR-0038, aanvulling C8) en de acceptatielaag is gebouwd; Matthijs keurt goed en
verplaatst, met de 13 scenario's in `tests/scenarios.ts` in dezelfde commit.

**Stand 2026-12-20:** één nieuw concept in deze map, van fase A van stap 10 (`../plan-stap-10.md`, stap A5). Er is
nog niets gebouwd: de regels R-034 tot en met R-036 staan in `docs/context/archief/regels.md`, de concept-cases V-B1
tot en met V-B8 en V-V1 tot en met V-V12 in `docs/context/archief/wacht-op-plan/`, en ADR-0040 en ADR-0041 zijn
voorgesteld, nog niet besloten. Het bestand is gelezen met de Gherkin-parser van het project.

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `bewaren-en-vernietigen.feature` | De bewaartermijn bij de zaak, de vernietigingslijst met de controle, en vernietigen met de verklaring (stap 10) | R-034, R-035, R-036 | 15 | Concept ter goedkeuring |

Nieuw bij deze concepten: Tara krijgt in Vlietdorp ook de rollen `toetser` en `besluitvormer`, Hanna in Heuvelstad
`besluitvormer` (besluit 5 en 7; stap B1). Er komen geen nieuwe testgebruikers bij.

**Stand 2026-12-22:** één nieuw concept in deze map, van stap J1 van Jeugd (`../plan-jeugd-als-tweede-domein.md`). Er is nog
niets gebouwd: de regels R-037 tot en met R-046 staan in `docs/context/jeugd/regels.md`, de concept-cases V-J1 tot en met V-J24
in `docs/context/jeugd/wacht-op-plan/`, ADR-0042 en ADR-0043 zijn besloten; ADR-0044 is voorgesteld. Het
bestand is gelezen met de Gherkin-parser van het project. De personen in dit bestand zijn nieuw; welke testgebruikers het worden, kiest
stap J3.

**Stand 2026-12-30:** er staat geen concept meer in deze map. De bestanden uit de standen van 2026-12-10, 2026-12-20 en 2026-12-22 staan in
`tests/specificaties/`, elk met de goedkeuring in de kop: `toewijzing-naar-aanbieder.feature` (2026-12-16, met 13 scenario's; #469),
`bewaren-en-vernietigen.feature` (2026-12-21) en `jeugdhulp-aanvragen.feature` (2026-12-22). ADR-0040 en ADR-0041 zijn besloten op 2026-12-20,
ADR-0044 op 2026-12-22.

| Bestand (in deze map) | Handeling | Regels | Scenario's | Stand |
| --- | --- | --- | --- | --- |
| `jeugdhulp-aanvragen.feature` | Jeugdhulp aanvragen voor een kind, van de aanvraag tot het gesloten dossier, met de weigeringen | R-037 tot en met R-046 | 16 | Concept ter goedkeuring |

**Stand 2026-12-23:** deze map is leeg op deze README na. De laatste drie concepten zijn goedgekeurd door Matthijs en staan in
`tests/specificaties/`: `toewijzing-naar-aanbieder.feature` (2026-12-16, 13 scenario's), `bewaren-en-vernietigen.feature`
(2026-12-21, 15 scenario's) en `jeugdhulp-aanvragen.feature` (2026-12-22). ADR-0040, ADR-0041 en ADR-0044 zijn besloten, en wat
hierboven "nog niets gebouwd" en "Concept ter goedkeuring" heet, is gebouwd en goedgekeurd.

## Overnemen

1. Matthijs leest elk scenario na: klopt het gedrag, ontbreekt er iets, staat er iets dat niet hoort?
   Een scenario mag eruit of erbij; dit is een voorstel.
2. Claude Code verplaatst het bestand naar `tests/specificaties/` en haalt de kopregel "CONCEPT ..." weg. De merge
   is de goedkeuring.
3. Claude Code zet de scenario's in `tests/scenarios.ts` (uitgevoerd of uitgesteld, met reden) en bouwt
   de DSL, de drivers en de stappen. Wat nog niet via de browser kan, komt in `ALLEEN_VIA_DE_API`.

## Gebruikte testgebruikers

Alleen gebruikers die al in de realms staan (`infra/keycloak/realms/`): Kees, Marieke en Anita (inwoners; Anita in
Heuvelstad), Fatima, Daan en Iris (consulenten; Iris in Heuvelstad), Tara en Hanna (teamleiders; Hanna in
Heuvelstad), Bram en Lotte (beheerders, sinds 2026-12-07; Lotte in Heuvelstad, niet de inwoner van vóór 2026-12-02). Marieke stemt nooit in met berichten via het portaal; andere tests rekenen daarop (LES-0011). Een
scenario zonder instemming gebruikt daarom Marieke.

Tot 2026-12-02 heetten de inwoners Sam, Noor en Lotte; sinds de testset van RvIG (ADR-0025, aanvulling 2026-12-02)
zijn het Kees, Marieke en Anita. De tekst onder "Open voor de bouw" is van 2026-10-27 en noemt nog Sam.

## Open voor de bouw

- **Een vaste datum bij het melden: besloten, B (Matthijs, 2026-10-28).** Het scenario hieronder staat nu in het
  concept; A komt pas terug als een scenario echt een vaste dag nodig heeft.
  Wat er speelde: het eerste scenario van `melden-in-het-portaal.feature` meldde eerst
  op zaterdag 7 november 2026 (voorbeeld 11). De API leest bij het melden de echte klok (`klok.ts`,
  ADR-0015); een test kan het tijdstip niet kiezen. Twee wegen:
  - A. Een testklok in de API, alleen aan in de testomgeving. Raakt ADR-0015 en het dreigingsmodel:
    in productie mag het tijdstip van een melding nooit van buiten te zetten zijn. Vraagt een ADR.
  - B. Het scenario zonder vaste datum: de bevestiging noemt als meldingsdatum de dag van vandaag,
    en een uiterste datum van het onderzoek en van het plan die bij die meldingsdatum horen. De vaste
    datums blijven getoetst in de golden cases (GC-001 t/m GC-003, GC-027 t/m GC-032), in de unittests.
  Advies: B nu, A pas als een scenario echt een vaste dag nodig heeft. Dan wordt het eerste scenario:

  ```gherkin
  Scenario: De bevestiging noemt de uiterste datums en de cliëntondersteuning
    Als "Sam" zich meldt voor zichzelf
    Dan noemt de ontvangstbevestiging vandaag als meldingsdatum
    En noemt de bevestiging de uiterste datum van het onderzoek bij die meldingsdatum
    En noemt de bevestiging tot wanneer een persoonlijk plan in elk geval kan
    En noemt de bevestiging de gratis cliëntondersteuning, ook voor de mantelzorger
  ```

- **Een browserdriver voor het portaal.** `tests/drivers/browser/` werkt nu alleen door de werkplek.
  Melden is de eerste kernhandeling via het portaal; de driver logt in als inwoner via de BFF van het
  portaal en zoekt op rol en toegankelijke naam. Playwright staat er al (ADR-0006); geen nieuwe
  dependency.
- **Twee rollen in één scenario.** In `verslag-en-correctie.feature` handelen een consulent (werkplek)
  en een inwoner (portaal). Zolang de werkplek geen scherm voor het verslag heeft, draait het hele
  bestand via de API.
