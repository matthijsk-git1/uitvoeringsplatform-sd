---
paths:
  - "scripts/lokaal.sh"
  - "infra/compose/**"
  - "infra/keycloak/**"
  - "docs/demo/**"
---

# Lokale omgeving

- `pnpm infra:up` / `pnpm infra:down`: lokale omgeving starten en weggooien: postgres, Keycloak,
  de objectopslag (SeaweedFS, ADR-0030; S3 op `127.0.0.1:8333`, per gemeente een bucket met Object
  Lock, en een voor Inkomen (ADR-0050); vereist `OBJECTOPSLAG_BEHEER_PASSWORD`, `OBJECTOPSLAG_REGISTER_PASSWORD`, `OBJECTOPSLAG_APP_<NAAM>_PASSWORD` en
  `OBJECTOPSLAG_INKOMEN_<NAAM>_PASSWORD` in `.env`) en
  Mailpit (ADR-0031; vangt alle mail op en stuurt niets door: SMTP op `127.0.0.1:1025`, de mail in de
  browser op `http://127.0.0.1:8025`). Postgres maakt bij een leeg volume per gemeente ook de rol
  `kennisgever_<gemeente>` (`KENNISGEVER_<NAAM>_PASSWORD` in `.env`) en `teambeheer_<gemeente>` voor de beheerroutes
  (`TEAMBEHEER_<NAAM>_PASSWORD`, ADR-0035) en `ketenverzender_<gemeente>` voor de uitgaande wachtrij
  (`KETENVERZENDER_<NAAM>_PASSWORD`, ADR-0038) en `vernietiger_<gemeente>` voor het beheercommando dat vernietigt
  (`VERNIETIGER_<NAAM>_PASSWORD`, ADR-0041; niet voor de API) en `inkomen_<gemeente>` (`INKOMEN_<NAAM>_PASSWORD`, ADR-0050; ook voor de API); een volume van daarvoor krijgt ze
  met `pnpm --filter @uitvoeringsplatform/api rollen --voer-uit` (`pnpm lokaal` doet dat zelf), anders weigert migratie 0017, 0027, 0032, 0033, 0034, 0036, 0038, 0039 of 0086. Hetzelfde voor een volume met personen van vóór de
  elfproef (een BSN dat haar niet haalt): anders weigert migratie 0022
- `pnpm lokaal`: alles lokaal met één commando (`scripts/lokaal.sh`). Maakt zo nodig `.env`
  met willekeurige wachtwoorden (en vult een bestaande `.env` aan met wat ontbreekt), start de infra, migreert, zet de landelijke bedragen van Inkomen erin (`normen`, ADR-0048), leest de verzonnen wijken van Vlietdorp in (`wijken`, R-081), laadt synthetische demomeldingen
  (`DEMO-*`, zonder persoonsgegevens), zet in Vlietdorp zaken klaar die al een besluit hebben (`DEMOKLAAR-*`, uit `infra/demo/afgeronde-zaken.sql`, voor R-086; hoogstens eens per dertig dagen), zet daar het tellen van schermgebruik aan met verzonnen aantallen en drie verzonnen consulenten in Team Zuid (`infra/demo/schermgebruik.sql`, R-087; elke start opnieuw), laat één keer een nagebootste aanbieder hulp vragen voor Esmee na een verwijzing door de huisarts (`infra/demo/verzoek-jeugdhulp.xml`, R-110 van jeugd) en geeft het standaardteam, waar portaalmeldingen terechtkomen, per gemeente een
  teamleider en een verdeelregel (Vlietdorp: Tara, niet automatisch, met Fatima en Daan als consulent; Heuvelstad: Hanna, op caseload
  met Iris; Tara is ook toetser en besluitvormer, Hanna ook besluitvormer, ADR-0037), koppelt de wijk Noord, waar Kees woont, aan Team Noord als er nog niets over die wijk is vastgelegd (R-082), zet Joost (teamleider), Jasmijn en Jelle (Vlietdorp) en Jorien (Heuvelstad) in Team Jeugd (R-041 van jeugd; Jamila is de jeugdbesluitvormer van Vlietdorp, zonder team, R-043 van jeugd), zet Imke (teamleider), Ivo en Ilona (Vlietdorp) en Inge (Heuvelstad) in Team Inkomen (R-072 van inkomen; Ines, inkomensbesluitvormer, en Udo, uitkeringsadministrateur, werken zonder team), geeft beide gemeenten een verzonnen beleid voor bijzondere bijstand als dat er nog niet staat (R-065 van inkomen), zet de testmedewerkers met hun synthetische naam uit de realm in `medewerker` (ADR-0034), zet per start een vers secret voor de clients `werkplek` en
  `portaal` en een vers wachtwoord per testgebruiker in Keycloak (alleen in het geheugen en in de
  terminal; ook voor de testbeheerders `bram` (Vlietdorp) en `lotte` (Heuvelstad), met alleen de rol `beheerder`,
  ADR-0035, en voor `gijs` (Vlietdorp, alleen `goedkeurder`) en `greet` (Heuvelstad, `beheerder` en `goedkeurder`), ADR-0052), en start API, BFF en werkplek (5173), en de BFF van het portaal (3002) en het portaal
  (5174, ADR-0026), en de kennisgever (elke 10 seconden; de mail in Mailpit op `http://127.0.0.1:8025`,
  ADR-0031) en de ketenverzender (elke 10 seconden, met de nagebootste keten; ADR-0038). Meldt aan het eind als de teamwerkvoorraad gegroeid is (meldingen uit het portaal aan niemand
  toegewezen, teams uit oude testruns; gooit niets weg, #275). Vereist Docker, jq, openssl en de poorten 3000, 3001,
  3002, 5173 en 5174. Een demo met alle
  schermen van werkplek en portaal: `docs/demo/werkplek-en-portaal.md`
