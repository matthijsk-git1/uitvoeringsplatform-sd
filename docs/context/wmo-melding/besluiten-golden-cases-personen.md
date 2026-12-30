# Golden cases GC-016 t/m GC-026: besluiten, open punten en randgevallen

- Peildatum: 2026-10-21
- Status: alle besluiten in deze notitie zijn door Matthijs genomen op 2026-10-21. Open blijven V1 (toets privacy officer) en de punten onder "Open punten".
- Opgesteld door / datum: Matthijs / 2026-10-21

## Nummering

Om botsingen met de projectbesluiten (T1, T4, B4, …) te voorkomen, gebruikt deze notitie eigen reeksen:

- **Q1–Q6**: de open vragen uit de briefing.
- **K1–K5**: besluiten die tijdens het uitwerken naar boven kwamen (voorheen B7–B11).
- **V1–V13**: open punten en twijfels (voorheen T1–T13).
- **RG1–RG13**: extra randgevallen (voorheen R1–R13).

Waar een case naar een projectbesluit verwijst, staat er voluit "projectbesluit T4".

## Inhoud van de map

- `golden-cases/`: GC-016 t/m GC-024 en GC-026. Deze gaan als eerste commit op de bouwbranch.
- `wacht-op-toets/GC-025`: niet gezaghebbend tot de privacy officer V1 heeft getoetst. Staat bewust buiten `golden-cases/`, zodat de dekkingstest er geen test voor eist.

## Besluiten uit de briefing (2026-10-21)

| # | Vraag | Besluit | Aard | Cases |
| --- | --- | --- | --- | --- |
| Q1 | Welk doel bij welke rol? | Consulent `onderzoek`, `besluit voorbereiden`, `persoon koppelen`; teamleider `termijnen bewaken`, `werk verdelen`; inwoner `eigen zaak volgen`, `melden` en `eigen melding volgen`. Teamleider mag niet koppelen. Automatisch koppelen doet de systeemactor (K1). | Eigen productregel [P] | GC-016 t/m GC-018, GC-023 t/m GC-026 |
| Q2 | Doel bij een geweigerde poging? | Optie A: het doel van de gevraagde use case. Zo werkt het nu. | Eigen productregel [P], huidige werking [F] | GC-017, GC-026 |
| Q3 | Doel van melden door de inwoner? | Optie B: nieuw doel `melden`. | Eigen productregel [P]; kandidaat-grondslag B-001 art. 2.3.2 lid 1 | GC-023, GC-024 |
| Q4 | Doel van de melder namens bij de status? | Optie B: nieuw doel `eigen melding volgen`. | Eigen productregel [P]; juridische basis open (V1) | GC-025 |
| Q5 | Wanneer lijkt iemand zonder BSN op een bestaande persoon? | Optie A: exact dezelfde achternaam en geboortedatum. Adres telt niet mee. | Eigen productregel [P] | GC-021 |
| Q6 | Zelfde naam en geboortedatum, ander BSN? | Twee personen, geen taak. Het BSN beslist. | Eigen productregel [P] | GC-022 |

De nieuwe doelen `melden` en `eigen melding volgen` worden bij de bouw aan de gesloten lijst toegevoegd. Bij `eigen melding volgen` staat als grondslag "eigen productregel", met V1 als [Q].

## Eigen besluiten (2026-10-21)

| # | Vraag | Besluit | Cases |
| --- | --- | --- | --- |
| K1 | Wie voert het automatische koppelen uit? | Een vaste systeemactor met een eigen rol, die alleen `persoon koppelen` mag. Dit is een pad zonder gebruikerstoken. De inwoner krijgt dat doel niet. De consulent houdt `persoon koppelen` voor het afhandelen van taken zoals TAAK-1. | GC-019 t/m GC-022 |
| K2 | Stuurt de aanvrager het doel mee? | Nee. Het doel hoort vast bij de use case, zoals de code nu werkt (`const DOEL`). De aanvrager kan dus niet met het doel schuiven, en een doel kan nooit bij een andere handeling worden gebruikt. Daarmee is ook de oude vraag of een doel vast bij een handeling hoort (B8) beantwoord. In de cases staat het doel daarom tussen haakjes achter de handeling. | Alle cases; GC-026 weigert nu op de relatie |
| K3 | Namen van handelingen en auditobjecten | Bestaande namen blijven: `raadplegen`, `raadplegen geweigerd`, `oppakken`, `oppakken geweigerd`. De teamwerkvoorraad gebruikt `raadplegen`, één regel per getoonde melding (projectbesluit T4). Nieuw: `koppelen`, `persoon aanmaken`, `melding indienen`, `status raadplegen`, alle met objecttype `persoon` bij koppelen en `melding` bij melden en status. | GC-016, GC-019 t/m GC-025 |
| K4 | Welke auditregels geeft de koppelstap? | Het aanmaken van een persoon krijgt een eigen regel `persoon aanmaken`, want het is een wijziging van persoonsgegevens (harde regel). De BRP-bevraging is een raadpleging en krijgt een eigen regel `raadplegen`. Beide met doel `persoon koppelen`. | GC-020 t/m GC-022 |
| K5 | Volgt een melding waarin het BSN ontbreekt of onbekend is dezelfde route als "geen BSN toegekend"? | Ja: dezelfde vijf gegevens en dezelfde taakregel (P4). Een wettelijke basis (B-001 art. 5.2.9 lid 6) claimen we alleen voor "niet toegekend". | GC-021 |

## Verwerkt na de review van Claude Code (2026-10-21)

- **GC-016**: de negen vaste velden uit projectbesluit T4 en `teamwerkvoorraad.feature`; één regel `raadplegen` per getoonde melding (objecttype `melding`); meldingsdatum 2026-10-19 en einddatum 2026-11-30 via R-001, met nog 40 dagen op 2026-10-21. Ruben is teamleider van TEAM-1 (projectbesluit T5); in GC-017 is dat ook aangepast.
- **GC-018**: 403 zonder auditregel (projectbesluit T6). Dit is een vastgelegde uitzondering op P6.
- **GC-019 t/m GC-022**: actor is de systeemactor (K1); extra regels voor aanmaken en BRP-bevraging (K4).
- **GC-023 en GC-024**: de peildatum is gelijk aan de testklok (2026-10-20).
- **GC-026**: weigering op de relatie in plaats van op een doel-handelingtabel (K2), met doel `eigen zaak volgen`.
- **GC-025**: verplaatst naar `wacht-op-toets/`.

## Open punten

- **V1 — Mag de gemeente de status aan een melder namens geven?** P3 zegt ja, maar de wettelijke basis is niet getoetst. Art. 1.1.1 maakt de cliënt tot betrokkene, niet de melder. **Besloten:** de privacy officer toetst dit; tot dan blijft GC-025 buiten `golden-cases/`. Komt uit de toets dat toestemming van de cliënt nodig is, dan komt die in de Gegeven-sectie van GC-025.
- **V2 — Wetteksten.** *Opgelost.* Hoofdstuk 5 Wmo en art. 10 Wabb staan nagelezen in het projectbronregister (2026-10-20).
- **V3 — Doel meesturen of afleiden?** *Opgelost in K2.*
- **V4 — Grondslag van `werk verdelen`.** Nog open in de briefing. Geen case gebruikt het.
- **V5 — Meldings-ID in de teamwerkvoorraad.** *Opgelost.* `id` is een van de negen vaste velden (projectbesluit T4).
- **V6 — Identiteit bij het onderzoek.** [F] B-001 art. 2.3.4 lid 1: bij het onderzoek stelt het college de identiteit vast met een identiteitsbewijs. Een persoon uit invoer (GC-021) is dus nog niet geïdentificeerd. *Doorgeschoven:* het artikel gaat het bronregister in, en de case hoort bij briefing D.
- **V7 — Wie handelt TAAK-1 af, en wat mag die zien van kandidaat P-1?** Ook open: krijgt het aanmaken van een taak een auditregel? Niet getoetst in GC-021.
- **V8 — Normalisatie bij vergelijken.** Hoofdletters, tussenvoegsels, diakrieten, meerdere voornamen, geboortenaam. GC-021 gebruikt exact gelijke waarden.
- **V9 — Hoe verwijst de koppel-auditregel naar de melding?** Alleen object P-1, of ook M-1 als gerelateerd object?
- **V10 — BSN-lekkage testen.** Het testharnas moet URL's, applicatielogs (ook foutmeldingen) en audit kunnen inspecteren. Opslag in het persoonsveld en in de request body is toegestaan.
- **V11 — Officiële test-BSN's.** *Opgelost.* Besloten door Matthijs op 2026-12-02: de test-BSN's komen uit het register (B-030, B-031), en `BSN-A` en `BSN-B` hebben in de tests een gereserveerd testnummer. Zie R-006 in `regels.md` en ADR-0025, aanvulling 2026-12-02.
- **V12 — Ontvangstdatum en tijdzone.** *Opgelost.* Projectbesluit B4: Nederlandse tijd, de dag van ontvangst (GC-011).
- **V13 — Doel is geen grondslag.** Een hulpvraag kan gezondheidsgegevens bevatten (AVG art. 9). De doelenlijst regelt waarvoor iemand iets ziet, niet of de verwerking rechtmatig is.
- **Nog te controleren in GC-016:** de waarden van `termijnstatus` en `uitleg`. De case toetst nu alleen dat ze aanwezig zijn. Als R-001 bij 40 resterende dagen een vaste waarde voorschrijft (de review noemde "ruim"), komt die erbij.

## Extra randgevallen (voorstel, nog geen golden cases)

| # | Situatie | Verwachte uitkomst [P] | Hangt af van |
| --- | --- | --- | --- |
| RG1 | Zelfde BSN in Vlietdorp en Heuvelstad | Twee aparte personen; Vlietdorp ziet niets uit Heuvelstad | P1 |
| RG2 | Twee meldingen tegelijk met hetzelfde nieuwe BSN | Daarna precies één persoon met dat BSN | P1, P4 |
| RG3 | Twee bestaande personen met hetzelfde BSN | Niet willekeurig kiezen, niet samenvoegen; een taak | Foutafhandeling nog open |
| RG4 | Aanvraag met een doel dat niet in de lijst staat | *Vervallen door K2:* de aanvrager stuurt geen doel mee | — |
| RG5 | Consulent met juiste rol, maar M-1 is niet aan haar toegewezen | 404 en auditregel; toetst de relatie apart | P6 |
| RG6 | Consulent vraagt de teamwerkvoorraad op met een ander doel | *Vervallen door K2*; de roltoets staat in GC-018 | — |
| RG7 | Melder namens vraagt de status van een melding waar hij niet bij betrokken is | 404 en auditregel | P6 |
| RG8 | Teamleider van een ander team vraagt de werkvoorraad van TEAM-1 op | 403 of 404: controleren tegen projectbesluiten T5 en T6 | Projectbesluit T6 |
| RG9 | Melding zonder BSN, en niemand lijkt erop | Nieuwe persoon, geen taak | P4, Q5 |
| RG10 | Melder namens typt een BSN dat niet door BRP is bevestigd | Niet koppelen alsof het geverifieerd is | Verificatieroute open |
| RG11 | Later komt een BSN beschikbaar voor een persoon zonder BSN | Niet stil samenvoegen; taak | Open |
| RG12 | "Namens" gekozen, maar het BSN van de cliënt is het eigen BSN | Corrigeren of behandelen als zelfmelding | Open |
| RG13 | Hetzelfde verzoek twee keer, of ontvangst rond middernacht | Eén melding; datum volgens projectbesluit B4 | Projectbesluit B4 |

## Bronnen

- [Wet maatschappelijke ondersteuning 2015, geldend vanaf 2026-07-01](https://wetten.overheid.nl/BWBR0035362/2026-07-01/0): art. 1.1.1, 2.3.2, 2.3.4 en 2.3.5, gelezen op 2026-10-21. Hoofdstuk 5 en Wabb art. 10: zie projectbronregister.

## Volgende stappen

1. Claude Code schrijft het bouwplan voor stap 1 en 2.
2. GC-016 t/m GC-024 en GC-026 als eerste commit op de bouwbranch.
3. V1 laten toetsen door de privacy officer; daarna kan GC-025 naar `golden-cases/`.
4. Per case het veld "Opgesteld door / datum" invullen na akkoord.
