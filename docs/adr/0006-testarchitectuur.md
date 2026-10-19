# ADR-0006: Testarchitectuur: drie lagen en screenplay

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Acceptatietests die knoppen en velden noemen breken bij elke UI-wijziging en laten bedrijfslogica ongemerkt in de frontend sluipen. Bron: Farley en Humble, Continuous Delivery; Kerkvliet, Why Your DSL Needs Two Drivers (2026). [F]

## Besluit

Drie lagen: specificaties in domeintaal (tests/specificaties/), een DSL volgens het screenplay pattern (tests/dsl/) en protocol drivers (tests/drivers/). Geselecteerde kernhandelingen moeten via een browser- en een API-driver werken; dat is een architectuurtest, geen verplichting voor elk scenario. Per niveau een eigen doel: domein- en unittests voor regels en invarianten, API-acceptatietests voor use cases, autorisatie en audit, browser-golden-paths voor gebruikersinteractie, contracttests voor ketenberichten, en securitytests voor tenantgrenzen. Specificaties en golden cases zijn alleen-lezen voor de agent.

## Aanvulling (2026-10-17, Matthijs)

Tools voor de browserdriver en de toegankelijkheidscheck vallen onder dit besluit: `playwright` (de library, niet de testrunner; ADR-0002 noemt Playwright al) en `axe-core` met `@axe-core/playwright`.

Uitwerking browserdriver:
- `tests/drivers/browser/` implementeert dezelfde DSL-poort als de API-driver; de scenario's en stappen blijven gelijk. `DRIVER=browser` kiest de browser, zonder `DRIVER` de API.
- De driver werkt door de werkplek en de BFF heen (ADR-0018), zoekt op rol en toegankelijke naam, en logt in via het echte Keycloak-formulier.
- De omgevingstest draait alle uitgevoerde scenario's twee keer: via de API en via de browser, met de gebouwde werkplek in `vite preview` op `localhost:5173`.
- Aanvulling (2026-10-17, bouwplan teamleider, beslispunt 3): een uitgevoerd scenario waarvoor de werkplek nog geen scherm heeft, staat in `ALLEEN_VIA_DE_API` in `tests/scenarios.ts`, met een reden. De browserrun slaat het over; de API-run voert het uit. `controleer-scenarios.ts` bewaakt dat zo'n scenario uitgevoerd is en een reden heeft. Eerste gebruik: de scenario's waarin een teamleider handelt (besluiten-teamleider T7). Komt het scherm er, dan gaat het scenario uit de lijst.
- Toegankelijkheid: `tests/toegankelijkheid/werkplek.ts` draait axe op elke pagina en toestand van de werkplek (startscherm, ook na een mislukte inlog; werkvoorraad met alle termijnstatussen; een melding, ook na oppakken en als hij niet gevonden wordt), met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A en AA. Elke overtreding laat de omgevingstest falen. Een automatische check vindt maar een deel van de problemen; handmatig toetsen blijft nodig (PoC-plan). Een tijdelijk te laag contrast op de knop Oppakken liet de check falen terwijl alle functionele tests groen bleven (2026-10-17).
- Aanvulling (2026-10-19): dezelfde browserrun en axe draaien ook tegen het lokale cluster (`scripts/cluster/specificaties.sh`, ADR-0021), achter nginx in plaats van `vite preview`. De scenario's in `ALLEEN_VIA_DE_API` draaien daar niet: de API is van buiten het cluster niet bereikbaar. Ze draaien wel in de omgevingstest.
- Bewijs dat de tweede driver iets toevoegt: een fout die alleen in de frontend zat (een verkeerd getoonde termijnstatus) liet de browserrun falen terwijl de API-run groen bleef (2026-10-17).

## Gevolgen

- Positief: tests overleven UI-wijzigingen; frontendlogica wordt zichtbaar; de agent kan de lat niet verlagen.
- Negatief: meer opzetwerk aan het begin.
- Omkeerbaarheid: hoog.
