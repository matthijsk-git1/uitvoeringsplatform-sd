# Wacht op plan: concept-cases voor stap 8 en 9

Concepten van Claude Code met een voorlopig nummer: `V-E<n>` voor stap 8 (aanvraag, besluit, beschikking) en `V-K<n>`
voor stap 9 (het ketenbericht). Ze horen bij de regels R-025 tot en met R-033 in `../regels.md` en bij stap A3 van
`docs/ontwerp/plan-stap-8-en-9.md`. Het formaat is dat van `docs/context/wmo-melding/golden-cases/README.md`.

- "Opgesteld door / datum" is "voorstel, nog niet beoordeeld". Matthijs beoordeelt ze, zet ze op zijn naam en
  verplaatst ze naar `docs/context/wmo-aanvraag/golden-cases/`; die map is alleen-lezen voor een agent en bestaat nog
  niet. Ze krijgen dan een GC-nummer vanaf GC-129.
- Ze verhuizen in de pull request van hun bouwstap, samen met hun tests: `voorbeeldcasussen-dekking.test.ts` eist voor
  elke case in `golden-cases/` een test met het GC-nummer vooraan die de verwachte uitkomst toetst.
- Er is nog niets gebouwd. De datums zijn nagerekend met de feestdagentabel en de verschuiving van R-001:
  `apps/api/src/concept-cases-wmo-aanvraag.test.ts` (in `pnpm controle`). Die test toetst ook de weekdag bij elke datum.
- De ID's zijn synthetisch: `P-1` (Kees de Hoop), `P-2` (Marieke) en `P-3` (Anita) zijn de testinwoners; `C-15` is
  Fatima; `A-1` een aanvraag, `BES-1` een beschikking, `TW-1` een toewijzing aan een aanbieder, `UB-1` een bericht in de
  uitgaande wachtrij, `AANB-1` de nagebootste aanbieder. Geen BSN, geen echte namen van organisaties.

## Wat Matthijs moet weten voor hij goedkeurt

- **Namen die nog een voorstel zijn** en in veel cases tussen backticks staan: het doel `aanvraag doen` (R-025), de
  berichtsoort `ontvangstbevestiging aanvraag`, de standen van een conceptbeschikking (`wacht op toets`,
  `teruggestuurd`, `wacht op vaststellen`, `bekendgemaakt`; R-029), de handelingen `toewijzen` en `opnieuw versturen`
  en de taaksoort `retourbericht`. Ze worden vast in ADR-0037 en ADR-0038. Verandert een naam, dan verandert de case
  mee vóór ze een golden case wordt.
- **V-E16 tot en met V-E18** gaan uit van het voorstel in R-028: stap 8 kent de aangevraagde voorziening toe, niets
  anders.
- **V-E23** noemt de laatste dag van de bezwaartermijn in de kennisgeving. Dat is een [A] met een vraag voor de
  juridische toets (R-030).
- **V-E19** vraagt een consulent die ook toetser is. Die is er niet in de realm; de test gebruikt een eigen
  testgebruiker.
- **V-E25**: of een weigering op de rol een auditregel schrijft, legt ADR-0037 vast.
- **V-K3**: wie "niet via het berichtenverkeer" beslist, is een voorstel (R-031).
- **V-K6 en V-K9** raken een open punt: na bekendmaken is de melding `afgerond`, en een taak bij een afgeronde
  melding is nieuw (R-032). V-K9 kan pas worden goedgekeurd als ADR-0038 dat regelt.
- **V-K7**: de retourcode is synthetisch; de echte codelijst is nog niet gelezen (stap C1).

## De concepten

| Concept | Onderwerp | Regel | Bestand |
| --- | --- | --- | --- |
| V-E1 | De inwoner vraagt aan na een verstrekt verslag | R-025, R-026, R-016, R-005 | `V-E1-inwoner-vraagt-aan-na-het-verslag.md` |
| V-E2 | Aanvragen kort na middernacht: de dag in Nederland telt | R-025, R-026 | `V-E2-aanvragen-kort-na-middernacht.md` |
| V-E3 | Aanvragen vóór het onderzoek en binnen de onderzoekstermijn wordt geweigerd | R-025, R-016 | `V-E3-aanvragen-voor-het-onderzoek-geweigerd.md` |
| V-E4 | Aanvragen nadat de onderzoekstermijn voorbij is zonder verslag | R-025, R-016, R-026 | `V-E4-aanvragen-na-een-te-laat-onderzoek.md` |
| V-E5 | De consulent registreert een aanvraag van een eerdere dag | R-025, R-026 | `V-E5-consulent-registreert-aanvraag-van-eerdere-dag.md` |
| V-E6 | Een aanvraag registreren met een dag van ontvangst in de toekomst wordt geweigerd | R-025 | `V-E6-registreren-met-dag-in-de-toekomst-geweigerd.md` |
| V-E7 | Een tweede aanvraag bij dezelfde melding wordt geweigerd | R-025 | `V-E7-tweede-aanvraag-bij-dezelfde-melding-geweigerd.md` |
| V-E8 | Een andere inwoner, of de melder namens, kan niet aanvragen | R-025, R-007 | `V-E8-andere-inwoner-of-melder-namens-vraagt-aan-geweigerd.md` |
| V-E9 | Beslistermijn bij een aanvraag op een gewone maandag | R-026 | `V-E9-beslistermijn-aanvraag-op-maandag.md` |
| V-E10 | Het einde van de beslistermijn valt in het weekend | R-026 | `V-E10-beslistermijn-eindigt-in-het-weekend.md` |
| V-E11 | Het einde van de beslistermijn valt op eerste kerstdag 2026 | R-026 | `V-E11-beslistermijn-eindigt-op-eerste-kerstdag.md` |
| V-E12 | Het einde van de beslistermijn valt op Goede Vrijdag 2027 | R-026 | `V-E12-beslistermijn-eindigt-op-goede-vrijdag.md` |
| V-E13 | De termijnstatus van de beslistermijn op de grenzen | R-027, R-026 | `V-E13-termijnstatus-beslistermijn-op-de-grenzen.md` |
| V-E14 | Een melding met een aanvraag komt omhoog in de werkvoorraad | R-027, R-003, R-002 | `V-E14-melding-met-aanvraag-komt-omhoog-in-de-werkvoorraad.md` |
| V-E15 | De teamleider ziet de beslistermijn in de teamwerkvoorraad, zonder inhoud | R-027, R-005 | `V-E15-teamleider-ziet-de-beslistermijn-zonder-inhoud.md` |
| V-E16 | In Vlietdorp gaat het concept naar de toets; vaststellen vóór de toets wordt geweigerd | R-028, R-029, R-030 | `V-E16-vlietdorp-concept-gaat-naar-de-toets.md` |
| V-E17 | In Heuvelstad is er geen toets: Hanna stelt vast | R-028, R-029, R-030 | `V-E17-heuvelstad-zonder-toets.md` |
| V-E18 | Een conceptbeschikking zonder motivering kan niet worden aangeboden of vastgesteld | R-028, R-030 | `V-E18-zonder-motivering-geen-aanbieden-of-vaststellen.md` |
| V-E19 | Wie voorbereidde, toetst de eigen zaak niet | R-029 | `V-E19-voorbereider-toetst-eigen-zaak-geweigerd.md` |
| V-E20 | De toetser stuurt terug met een reden; de consulent biedt opnieuw aan | R-029, R-028 | `V-E20-toetser-stuurt-terug-met-reden.md` |
| V-E21 | Terugsturen zonder reden wordt geweigerd | R-029 | `V-E21-terugsturen-zonder-reden-geweigerd.md` |
| V-E22 | Wat de toetser ziet | R-029, R-005 | `V-E22-wat-de-toetser-ziet.md` |
| V-E23 | Vaststellen en bekendmaken: dagtekening, bericht, afgerond | R-030, R-004, R-021 | `V-E23-vaststellen-en-bekendmaken.md` |
| V-E24 | Zonder instemming met het portaal wordt vaststellen geweigerd | R-030, R-027 | `V-E24-zonder-instemming-geen-bekendmaking.md` |
| V-E25 | Een consulent of teamleider zonder de rol stelt niet vast | R-030, R-005 | `V-E25-zonder-de-rol-besluitvormer-geweigerd.md` |
| V-E26 | Bekendmaken op de laatste dag en op de dag erna | R-026, R-030 | `V-E26-bekendmaken-op-de-laatste-dag-en-de-dag-erna.md` |
| V-E27 | De inwoner leest de beschikking; een ander niet | R-030, R-021 | `V-E27-alleen-de-client-leest-de-beschikking.md` |
| V-E28 | De ondertekening noemt de functie en het college, geen naam | R-030, R-024 | `V-E28-ondertekening-zonder-naam.md` |
| V-E29 | Na "ziet af" blijft de melding in de werkvoorraad | R-004, R-027, R-015 | `V-E29-ziet-af-blijft-in-de-werkvoorraad.md` |
| V-K1 | Na bekendmaking: één toewijzing, één bericht in de wachtrij | R-031, R-005 | `V-K1-na-bekendmaking-een-toewijzing-in-de-wachtrij.md` |
| V-K2 | Vóór bekendmaking gaat er geen bericht uit | R-031 | `V-K2-voor-bekendmaking-gaat-er-niets-uit.md` |
| V-K3 | "Niet via het berichtenverkeer" met een reden: geen bericht | R-031 | `V-K3-niet-via-het-berichtenverkeer.md` |
| V-K4 | Het bericht bevat de verplichte delen en het product, niet het verslag | R-031 | `V-K4-wat-er-in-het-bericht-staat.md` |
| V-K5 | De retourtermijn: drie werkdagen na de dag van verzenden | R-032 | `V-K5-retourtermijn-drie-werkdagen.md` |
| V-K6 | Geen retourbericht na drie werkdagen: een taak voor de consulent | R-032 | `V-K6-geen-retourbericht-wordt-een-taak.md` |
| V-K7 | Een afkeurend retourbericht: een taak met de retourcode | R-032 | `V-K7-afkeurend-retourbericht-wordt-een-taak.md` |
| V-K8 | Een goedkeurend retourbericht: geen taak | R-032 | `V-K8-goedkeurend-retourbericht-geen-taak.md` |
| V-K9 | Na herverdelen hoort de taak bij de nieuwe consulent | R-032, R-010 | `V-K9-taak-volgt-de-toewijzing-van-de-melding.md` |
| V-K10 | Na een transportfout: hetzelfde bericht met dezelfde identificatie | R-033 | `V-K10-na-transportfout-hetzelfde-bericht.md` |
| V-K11 | Na afkeur: een nieuw bericht met een nieuwe identificatie en hetzelfde toewijzingsnummer | R-033, R-032 | `V-K11-na-afkeur-een-nieuw-bericht.md` |
| V-K12 | Twee keer tegelijk opnieuw versturen: één bericht | R-033 | `V-K12-twee-keer-tegelijk-opnieuw-versturen.md` |
| V-K13 | De inwoner ziet de verstrekking aan de aanbieder | R-031, R-024 | `V-K13-verstrekking-in-wie-zag-mijn-gegevens.md` |

## Niet opgesteld, met de reden

- Twee aanvragen tegelijk bij één melding: een integratietest met twee transacties (LES-0015), genoemd in V-E7.
- Een aanvraag die te vroeg per post binnenkomt en als contactmoment wordt vastgelegd (besluit 2): dat is het
  bestaande gedrag van R-019; geen nieuwe case.
- Een jaar buiten de feestdagentabel voor de beslistermijn en de retourtermijn: hetzelfde gedrag als R-001
  (ADR-0015); een unittest bij de bouw, geen case.
- Atw art. 2 bij de beslistermijn: een test loopt elke aanvraagdatum in de jaren van de tabel na (R-026); geen case.
- Afwijzen, de zienswijze, een pgb, opschorten, intrekken, bekendmaken per post en wijzigen of intrekken van een
  toewijzing: buiten stap 8 en 9 (`plan-stap-8-en-9.md`, "Buiten dit plan").
