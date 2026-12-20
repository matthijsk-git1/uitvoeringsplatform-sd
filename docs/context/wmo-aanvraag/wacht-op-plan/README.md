# Wacht op plan: de cases voor stap 8 en 9

De 42 cases voor stap 8 (aanvraag, besluit, beschikking) en stap 9 (het ketenbericht), bij de regels R-025 tot en met
R-033 in `../regels.md`. Het formaat is dat van `docs/context/wmo-melding/golden-cases/README.md`. Ze hadden eerst een
voorlopig nummer; sinds 2026-12-20 hebben ze hun GC-nummer: `V-E<n>` is GC-(128+n), dus GC-129 tot en met GC-157, en
`V-K<n>` is GC-(157+n), dus GC-158 tot en met GC-170. Oudere documenten (het plan, de reviews) noemen nog het
voorlopige nummer.

- "Opgesteld door / datum" is "voorstel, nog niet beoordeeld". Matthijs beoordeelt ze, zet ze op zijn naam en
  verplaatst ze naar `docs/context/wmo-aanvraag/golden-cases/`; die map is alleen-lezen voor een agent. Daarna is deze
  map leeg en gaat ze weg.
- De regels zijn gebouwd. Elke case heeft precies één test met het nummer vooraan (`it('GC-NNN: ...`) die elke datum
  en elke waarde tussen backticks uit "Verwacht" letterlijk toetst; `voorbeeldcasussen-dekking.test.ts` eist dat zodra
  de case in `golden-cases/` staat. Andere tests bij dezelfde case noemen het nummer achteraan.
- De ID's zijn synthetisch: `P-1` (Kees de Hoop), `P-2` (Marieke) en `P-3` (Anita) zijn de testinwoners; `C-15` is
  Fatima en `C-20` Daan; `A-1` een aanvraag, `TW-1` een toewijzing aan een aanbieder, `UB-1` een bericht in de
  uitgaande wachtrij. `BES-1` (een beschikking) en `AANB-1` (de nagebootste aanbieder) zijn namen voor de lezer: het
  systeem kent ze niet onder dat ID. Geen BSN, geen echte namen van organisaties.

## Wat er sinds het concept aan de inhoud veranderde (2026-12-20)

Bij het schrijven van de tests bleek waar een case iets anders zei dan wat er gebouwd en besloten is. Dat is in de
case aangepast, zodat Matthijs goedkeurt wat de test toetst:

- **Het object in de audit bij een beschikking** is de aanvraag `A-1`, niet `BES-1` (ADR-0037: de beschikking heeft
  geen eigen ID). In elf cases, elk met een regel in de toelichting: GC-144, GC-145, GC-147 tot en met GC-153, GC-158
  en GC-160.
- **`AANB-1`** staat in "Verwacht" niet meer tussen backticks (GC-158, GC-160, GC-161 en GC-170): de aanbieder komt
  uit de configuratie van de gemeente (R-031).
- **GC-154**: `ja` en `nee` staan niet meer tussen backticks; de test toetst de datums en "binnen de beslistermijn".
- **GC-156**: "Verwacht" noemt nu de functie `teammanager Wmo` uit de configuratie; eerst stond er geen toetsbare
  waarde.
- **GC-158**, punt 4: de auditregel van de verstrekking staat op het bericht `UB-1`, met de systeemactor en het doel
  `levering door aanbieder`; de persoon en de aanbieder staan niet in de regel zelf, "wie zag mijn gegevens" leidt ze
  af (ADR-0038).
- **GC-164**: "de toewijzing houdt haar toewijzingsnummer" in plaats van `TW-1` tussen backticks.
- **GC-166**: Daan heeft het ID `C-20`; "Verwacht" noemt de soort `retourbericht` en de aanleiding `uitgebleven`; de
  open vraag in de toelichting is weg, want ADR-0038 (optie 6A) regelt dat een afgeronde melding met een open taak
  meegaat bij overdragen.

## De cases

| Case | Onderwerp | Regel | Bestand |
| --- | --- | --- | --- |
| GC-129 | De inwoner vraagt aan na een verstrekt verslag | R-025, R-026, R-016, R-005 | `GC-129-inwoner-vraagt-aan-na-het-verslag.md` |
| GC-130 | Aanvragen kort na middernacht: de dag in Nederland telt | R-025, R-026 | `GC-130-aanvragen-kort-na-middernacht.md` |
| GC-131 | Aanvragen vóór het onderzoek en binnen de onderzoekstermijn wordt geweigerd | R-025, R-016 | `GC-131-aanvragen-voor-het-onderzoek-geweigerd.md` |
| GC-132 | Aanvragen nadat de onderzoekstermijn voorbij is zonder verslag | R-025, R-016, R-026 | `GC-132-aanvragen-na-een-te-laat-onderzoek.md` |
| GC-133 | De consulent registreert een aanvraag van een eerdere dag | R-025, R-026 | `GC-133-consulent-registreert-aanvraag-van-eerdere-dag.md` |
| GC-134 | Een aanvraag registreren met een dag van ontvangst in de toekomst wordt geweigerd | R-025 | `GC-134-registreren-met-dag-in-de-toekomst-geweigerd.md` |
| GC-135 | Een tweede aanvraag bij dezelfde melding wordt geweigerd | R-025 | `GC-135-tweede-aanvraag-bij-dezelfde-melding-geweigerd.md` |
| GC-136 | Een andere inwoner, of de melder namens, kan niet aanvragen | R-025, R-007 | `GC-136-andere-inwoner-of-melder-namens-vraagt-aan-geweigerd.md` |
| GC-137 | Beslistermijn bij een aanvraag op een gewone maandag | R-026 | `GC-137-beslistermijn-aanvraag-op-maandag.md` |
| GC-138 | Het einde van de beslistermijn valt in het weekend | R-026 | `GC-138-beslistermijn-eindigt-in-het-weekend.md` |
| GC-139 | Het einde van de beslistermijn valt op eerste kerstdag 2026 | R-026 | `GC-139-beslistermijn-eindigt-op-eerste-kerstdag.md` |
| GC-140 | Het einde van de beslistermijn valt op Goede Vrijdag 2027 | R-026 | `GC-140-beslistermijn-eindigt-op-goede-vrijdag.md` |
| GC-141 | De termijnstatus van de beslistermijn op de grenzen | R-027, R-026 | `GC-141-termijnstatus-beslistermijn-op-de-grenzen.md` |
| GC-142 | Een melding met een aanvraag komt omhoog in de werkvoorraad | R-027, R-003, R-002 | `GC-142-melding-met-aanvraag-komt-omhoog-in-de-werkvoorraad.md` |
| GC-143 | De teamleider ziet de beslistermijn in de teamwerkvoorraad, zonder inhoud | R-027, R-005 | `GC-143-teamleider-ziet-de-beslistermijn-zonder-inhoud.md` |
| GC-144 | In Vlietdorp gaat het concept naar de toets; vaststellen vóór de toets wordt geweigerd | R-028, R-029, R-030 | `GC-144-vlietdorp-concept-gaat-naar-de-toets.md` |
| GC-145 | In Heuvelstad is er geen toets: Hanna stelt vast | R-028, R-029, R-030 | `GC-145-heuvelstad-zonder-toets.md` |
| GC-146 | Een conceptbeschikking zonder motivering kan niet worden aangeboden of vastgesteld | R-028, R-030 | `GC-146-zonder-motivering-geen-aanbieden-of-vaststellen.md` |
| GC-147 | Wie voorbereidde, toetst de eigen zaak niet | R-029 | `GC-147-voorbereider-toetst-eigen-zaak-geweigerd.md` |
| GC-148 | De toetser stuurt terug met een reden; de consulent biedt opnieuw aan | R-029, R-028 | `GC-148-toetser-stuurt-terug-met-reden.md` |
| GC-149 | Terugsturen zonder reden wordt geweigerd | R-029 | `GC-149-terugsturen-zonder-reden-geweigerd.md` |
| GC-150 | Wat de toetser ziet | R-029, R-005 | `GC-150-wat-de-toetser-ziet.md` |
| GC-151 | Vaststellen en bekendmaken: dagtekening, bericht, afgerond | R-030, R-004, R-021 | `GC-151-vaststellen-en-bekendmaken.md` |
| GC-152 | Zonder instemming met het portaal wordt vaststellen geweigerd | R-030, R-027 | `GC-152-zonder-instemming-geen-bekendmaking.md` |
| GC-153 | Een consulent of teamleider zonder de rol stelt niet vast | R-030, R-005 | `GC-153-zonder-de-rol-besluitvormer-geweigerd.md` |
| GC-154 | Bekendmaken op de laatste dag en op de dag erna | R-026, R-030 | `GC-154-bekendmaken-op-de-laatste-dag-en-de-dag-erna.md` |
| GC-155 | De inwoner leest de beschikking; een ander niet | R-030, R-021 | `GC-155-alleen-de-client-leest-de-beschikking.md` |
| GC-156 | De ondertekening noemt de functie en het college, geen naam | R-030, R-024 | `GC-156-ondertekening-zonder-naam.md` |
| GC-157 | Na "ziet af" blijft de melding in de werkvoorraad | R-004, R-027, R-015 | `GC-157-ziet-af-blijft-in-de-werkvoorraad.md` |
| GC-158 | Na bekendmaking: één toewijzing, één bericht in de wachtrij | R-031, R-005 | `GC-158-na-bekendmaking-een-toewijzing-in-de-wachtrij.md` |
| GC-159 | Vóór bekendmaking gaat er geen bericht uit | R-031 | `GC-159-voor-bekendmaking-gaat-er-niets-uit.md` |
| GC-160 | "Niet via het berichtenverkeer" met een reden: geen bericht | R-031 | `GC-160-niet-via-het-berichtenverkeer.md` |
| GC-161 | Het bericht bevat de verplichte delen en het product, niet het verslag | R-031 | `GC-161-wat-er-in-het-bericht-staat.md` |
| GC-162 | De retourtermijn: drie werkdagen na de dag van verzenden | R-032 | `GC-162-retourtermijn-drie-werkdagen.md` |
| GC-163 | Geen retourbericht na drie werkdagen: een taak voor de consulent | R-032 | `GC-163-geen-retourbericht-wordt-een-taak.md` |
| GC-164 | Een afkeurend retourbericht: een taak met de retourcode | R-032 | `GC-164-afkeurend-retourbericht-wordt-een-taak.md` |
| GC-165 | Een goedkeurend retourbericht: geen taak | R-032 | `GC-165-goedkeurend-retourbericht-geen-taak.md` |
| GC-166 | Na herverdelen hoort de taak bij de nieuwe consulent | R-032, R-010 | `GC-166-taak-volgt-de-toewijzing-van-de-melding.md` |
| GC-167 | Na een transportfout: hetzelfde bericht met dezelfde identificatie | R-033 | `GC-167-na-transportfout-hetzelfde-bericht.md` |
| GC-168 | Na afkeur: een nieuw bericht met een nieuwe identificatie en hetzelfde toewijzingsnummer | R-033, R-032 | `GC-168-na-afkeur-een-nieuw-bericht.md` |
| GC-169 | Twee keer tegelijk opnieuw versturen: één bericht | R-033 | `GC-169-twee-keer-tegelijk-opnieuw-versturen.md` |
| GC-170 | De inwoner ziet de verstrekking aan de aanbieder | R-031, R-024 | `GC-170-verstrekking-in-wie-zag-mijn-gegevens.md` |

## Niet opgesteld, met de reden

- Twee aanvragen tegelijk bij één melding: een integratietest met twee transacties (LES-0015), genoemd in GC-135.
- Een aanvraag die te vroeg per post binnenkomt en als contactmoment wordt vastgelegd (besluit 2): dat is het
  bestaande gedrag van R-019; geen nieuwe case.
- Een jaar buiten de feestdagentabel voor de beslistermijn en de retourtermijn: hetzelfde gedrag als R-001
  (ADR-0015); een unittest bij de bouw, geen case.
- Atw art. 2 bij de beslistermijn: een test loopt elke aanvraagdatum in de jaren van de tabel na (R-026); geen case.
- Afwijzen, de zienswijze, een pgb, opschorten, intrekken, bekendmaken per post en wijzigen of intrekken van een
  toewijzing: buiten stap 8 en 9 (`plan-stap-8-en-9.md`, "Buiten dit plan").
