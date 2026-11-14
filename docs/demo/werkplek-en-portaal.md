# Demo: van melding tot afgehandelde correctie, in werkplek en portaal

- Datum: 2026-11-14, na de ronde "de werkplek van twee naar acht schermen" (stand:
  [`docs/reviews/2026-11-14-stand-werkplek-acht-schermen.md`](../reviews/2026-11-14-stand-werkplek-acht-schermen.md))
- Nagelezen tegen `main` op `a98437c` (na #251): `scripts/lokaal.sh`, de realms in `infra/keycloak/realms/` en de
  schermen in `apps/werkplek/src/` en `apps/portaal/src/`. De demo zelf is in deze ronde niet doorgelopen: de
  cloudomgeving heeft geen Docker (zie "Wat niet nagelopen is").
- Vervangt de korte "Zelf zien" in `plan-werkplek-zaak-en-verslag.md` (Heuvelstad, vóór T2) en
  `plan-werkplek-herverdelen-en-overdragen.md` (Vlietdorp, na H2). Die blijven staan als geschiedenis.
- Hoe elk scherm er in elke toestand uitziet, zonder iets te starten: [`docs/ontwerp/schermen/`](../ontwerp/schermen/README.md).

Alles is synthetisch: de gemeenten, de testgebruikers en de demomeldingen (`DEMO-*`) uit `scripts/lokaal.sh`. Typ
in de vrije tekstvelden alleen verzonnen tekst, en upload alleen een bestand dat je zelf hebt gemaakt, zonder
gegevens van echte mensen.

## Voorbereiden (vijf minuten)

1. `pnpm lokaal`. Vereist Docker, jq, openssl en de poorten 3000, 3001, 3002, 5173 en 5174 (`CLAUDE.md`). Aan het
   eind staan de wachtwoorden van de testgebruikers op het scherm. Ze gelden tot de volgende start en staan nergens in
   een bestand: laat de terminal open.
2. Open **twee browsers** (of één gewoon venster en één privévenster):
   - **Browser A, de werkplek:** `http://localhost:5173`. Hierin loggen Tara en Fatima om de beurt in.
   - **Browser B, het portaal:** `http://localhost:5174`. Hierin is Sam ingelogd.

   Waarom twee: [F] uitloggen in de werkplek en het portaal beëindigt ook de sessie bij Keycloak (`uitlogUrl` in
   `apps/bff/src/auth/oidc-aanbieder.ts`), dus in browser A kun je wisselen tussen Tara en Fatima. [A] Werkplek en
   portaal van één gemeente delen de realm in Keycloak; in één browser logt de werkplek dan in als Sam, en die weigert
   een inwoner (terug naar het startscherm met "geen medewerker").
3. Mailpit staat op `http://127.0.0.1:8025` (de mail van de kennisgever, die niets naar buiten stuurt; ADR-0031).

**Wie is wie in Vlietdorp** (realm `vlietdorp` en `scripts/lokaal.sh`):

| Gebruiker | Rol | Wat `lokaal.sh` zet |
| --- | --- | --- |
| `tara` | teamleider | Teamleider van Team Noord en van het standaardteam (waar portaalmeldingen komen). Geen rol consulent, dus haar startscherm is de teamwerkvoorraad |
| `fatima` | consulent | Consulent in Team Noord en het standaardteam; zes meldingen `DEMO-VD-FATIMA-*` |
| `daan` | consulent | Consulent in Team Noord en het standaardteam; twee meldingen `DEMO-VD-DAAN-*` |
| `sam` | inwoner | Synthetisch BSN `111111111` in de gesimuleerde BRP en de realm |
| `noor` | inwoner | Synthetisch BSN `222222222` |

De verdeelregel op het standaardteam in Vlietdorp is op wijk. Een melding uit het portaal heeft geen wijk, dus
komt ze bij het team te liggen, aan niemand toegewezen (R-009, C-R01). Dat is het begin van het verhaal.

[F] De samenvatting die `lokaal.sh` aan het eind toont, zegt bij `tara` nog "in de werkplek nog geen scherm
(week 3)". Dat klopt niet meer: de teamwerkvoorraad bestaat. Een kandidaat-issue in de stand.

## Het verhaal in Vlietdorp (twintig minuten)

### 1. Sam meldt zich (portaal, browser B)

1. Kies Vlietdorp en log in als `sam`.
2. Optioneel, voor de mail: **Berichten van de gemeente**, vul bij de kennisgeving een verzonnen e-mailadres in en
   sla op. Doe dat vóór het melden: [F] een bericht zonder adres wordt afgesloten als "niet verstuurd" en krijgt later
   geen mail meer (`afgerond` en `aanDeBeurt` in `apps/api/src/wmo-melding/domain/kennisgeving.ts`).
3. **Een nieuwe melding doen.** Stap 1 toont de gegevens uit de gesimuleerde BRP, stap 2 de hulpvraag, stap 3
   nakijken. Vink aan: **Ik ontvang berichten van de gemeente via dit portaal**. Zonder die instemming kan Fatima het
   verslag straks niet delen (Awb 2:8, R-014). [F] De instemming geldt daarna voor Sam, ook bij een volgende melding,
   en kan niet terug (`instemming_portaal`, migratie 0011).
4. **Melding versturen.** De ontvangstbevestiging noemt de meldingsdatum, de uiterste datum van het onderzoek, tot
   wanneer een persoonlijk plan kan en de cliëntondersteuning (R-008). Met de instemming staat ze ook bij de berichten
   (R-021); met een adres staat binnen ongeveer tien seconden een mail in Mailpit (de kennisgever loopt in `pnpm
   lokaal` elke 10 seconden).

### 2. Tara wijst de melding toe (werkplek, browser A)

1. Kies Vlietdorp en log in als `tara`. Het startscherm is de **teamwerkvoorraad**: de negen `DEMO-VD-*` van Team
   Noord en de melding van Sam in het standaardteam, "niet toegewezen". De doelbalk zegt "Doel: termijnen bewaken".
   In de kop: Teamwerkvoorraad en Werk overdragen.
2. Bij de melding van Sam: **Toewijzen**. Onder de regel komt het formulier: de consulenten van het standaardteam
   op naam (Daan Synthetisch, Fatima Synthetisch), de reden en de toelichting.
3. Laat eerst de reden leeg en kies **Bevestigen**: de API weigert (422, met een auditregel) en de fout staat bij
   het veld. Het scherm toetst niets zelf (beslispunt D in het plan voor herverdelen).
4. Kies **Fatima Synthetisch**, reden **Te hoge belasting** (of **Anders**, met een toelichting) en **Bevestigen**.
   De lijst wordt opnieuw opgehaald en zegt naar wie de melding ging; in de kolom Toegewezen staat nu Fatima.
5. **Uitloggen.**

### 3. Fatima pakt op en schrijft het verslag (werkplek, browser A)

1. Log in als `fatima`. **Mijn werkvoorraad**: de zes `DEMO-VD-FATIMA-*` en de melding van Sam. In de kop ook
   **Contactmoment vastleggen**.
2. Open de melding van Sam: de **zaak**, met de hulpvraag, de termijnen, of het onderzoek is uitgevoerd, en de taak
   **Overdracht**, "van jou" (R-013, ADR-0029). Kies **Oppakken**: de status wordt "in behandeling".
3. **Verslag van het onderzoek.** Zeven onderwerpen, "Onderwerp a" tot en met "g", met de wettekst als uitleg. Vul
   er zes in (inhoud, of "niet van toepassing" met een reden) en kies **Opslaan**. Elke keer opslaan is één
   auditregel (R-012).
4. **Delen met de inwoner** en **Ja, delen**: geweigerd, met de fout bij het lege onderwerp (het veld `reden` uit de
   API, ADR-0028).
5. Vul het zevende onderwerp in, **Opslaan**, **Delen met de inwoner**, **Ja, delen**. Bovenaan staan nu de versie
   en "Gedeeld op"; het formulier staat op slot (R-014).

### 4. Sam leest het verslag en vraagt een correctie (portaal, browser B)

1. **Mijn zaken**, de melding van vandaag, **Verslag**: de zeven onderwerpen, versie 1 en de dag van delen.
2. Optioneel: **Uw reactie** (R-015), en **Reactie versturen**.
3. Onder **Klopt er iets niet?**: typ wat er anders moet en kies **Correctie vragen**. Het verzoek staat open in de
   lijst.

### 5. Fatima verwerkt de correctie (werkplek, browser A)

1. Open de zaak opnieuw: er is een taak **Correctieverzoek**, "van jou". De taak is een link naar het verzoek op het
   verslag.
2. Het formulier staat weer open, met het blok "Correcties van de inwoner". Pas het onderwerp aan waar Sam om vroeg.
3. **Verwerken in een nieuwe versie**, dan **Ja, verwerken**. Versie 2 is gedeeld, het verzoek is verwerkt en het
   formulier staat weer op slot (R-017). Zonder wijziging weigert de API, en het scherm zegt dat het verslag niet is
   veranderd sinds de laatste versie.
4. Wil je ook de andere afloop zien: laat Sam nog een correctie vragen en kies **Niet overnemen**, met een uitleg
   die de inwoner leest.

### 6. Sam ziet de afhandeling (portaal, browser B)

Vernieuw het verslag: **versie 2**. Open het correctieverzoek: "verwerkt, het verslag is aangepast" (of bij niet
overnemen de uitleg van Fatima).

Daarmee is het verhaal rond: melding, toewijzen, oppakken, verslag, delen, correctie, nieuwe versie.

## De andere schermen

### Documenten (werkplek en portaal)

1. Fatima, op de zaak van Sam: **Naar de documenten bij melding …**. De doelbalk zegt dat elk document in de lijst
   als raadpleging telt.
2. Kies een eigen bestand (PDF, JPEG of PNG, hoogstens 5 MB, zonder echte gegevens), de soort, de herkomst en de
   **Omschrijving van het document**, en **Document toevoegen**. In de lijst: "zichtbaar voor de inwoner: nee".
3. **Vrijgeven**, dan **Ja, vrijgeven**. Dat kan niet terug (R-018, DOC2).
4. Sam, op de melding in het portaal: het document staat onder **Documenten** en is op te halen (als bijlage, DOC5).
5. Sam, op dezelfde pagina: **Persoonlijk plan**, kies een eigen bestand en **Plan versturen** (R-020). Fatima
   vernieuwt de documenten: het plan staat erbij, met herkomst Inwoner. [Q] Het plan heeft daar een knop Vrijgeven
   (zie de stand).

### Contactmoment (werkplek)

1. Fatima: **Contactmoment vastleggen** in de kop. Lees de uitleg: een contactmoment is geen melding, start geen
   termijn en komt niet in de werkvoorraad (R-019).
2. Anoniem: kanaal **Telefoon**, onderwerp **Algemene voorziening**, BSN leeg, **Contactmoment vastleggen**. Vastgelegd,
   zonder knop om te registreren: de inwoner meldt dan zelf.
3. Onbekend: BSN `999999999` (een nummer dat de gesimuleerde BRP niet kent; zo ook in de tests). Niet vastgelegd,
   met een vaste zin zonder het BSN; het veld is leeg (CM5, CM10).
4. Bij Sam: BSN `111111111`. Dat kan nu, omdat Vlietdorp Sam kent sinds de melding van stap 1 (R-019: alleen een
   persoon die de gemeente al kent). Vastgelegd "aan een inwoner die de gemeente kent", zonder te zeggen wie.
5. **Registreren als melding**: het nummer, de meldingsdatum (de dag van het contactmoment) en de zin dat de
   melding wordt verdeeld. Ze komt niet bij Fatima: in Vlietdorp ligt ze, net als die van stap 1, aan niemand
   toegewezen bij het standaardteam (R-009). Tara ziet haar in de teamwerkvoorraad.
6. [Q] Na het verlaten van het scherm kan het contactmoment niet meer worden geregistreerd: er is geen route die het
   teruggeeft (CM2).

### Werk overdragen (werkplek)

Doe dit na het verhaal hierboven: het verplaatst meldingen.

1. Fatima **Uitloggen**, log in als `tara`. **Werk overdragen** in de kop.
2. Tara is teamleider van twee teams, dus eerst het **Team**: Team Noord. Dan **Van consulent** Daan Synthetisch,
   **Naar consulent** Fatima Synthetisch, reden **Afwezig**. Boven de knop staat met de gekozen namen wat er overgaat.
3. **Overdragen**: twee meldingen (`DEMO-VD-DAAN-1` en `-2`), van Daan naar Fatima, met hun nummers. Elke melding
   krijgt een taak voor de overdracht; het werk gaat niet vanzelf terug (R-010, GC-048).
4. Van en naar dezelfde consulent: de API weigert (422) en de fout staat bij Naar consulent.
5. In de teamwerkvoorraad staan de twee meldingen nu bij Fatima. Als Fatima: beide in de werkvoorraad, met een taak
   Overdracht "van jou".

## Wat dit laat zien, en wat niet

- **Elk scherm van de werkplek** komt voorbij: startscherm, werkvoorraad, zaak, verslag, documenten,
  teamwerkvoorraad met toewijzen, werk overdragen en contactmoment. Een adres dat niet bestaat (zoals
  `/bestaat-niet`) geeft "Pagina niet gevonden"; Tara op het adres van de zaak van Sam krijgt "niet gevonden" (de
  teamleider ziet de inhoud niet, T4).
- **Van het portaal:** start, mijn zaken, melden, ontvangstbevestiging, berichten, één melding met documenten en het
  persoonlijk plan, het verslag en een correctieverzoek.
- **De audit** staat niet op een scherm. Wie wil zien wat er is geschreven: de tabel `audit` in
  `gemeente_vlietdorp`, als beheerrol (`docker compose -f infra/compose/docker-compose.yml --env-file .env exec
  postgres psql -U <POSTGRES_ADMIN_USER uit .env> -d gemeente_vlietdorp`). "Wie zag mijn gegevens" (P5) is niet
  gebouwd.
- **Niet te zien met wat `lokaal.sh` zet:**
  - een teamleider die ook consulent is: geen testgebruiker heeft beide rollen (de schermen in
    `docs/ontwerp/schermen/werkplek/teamwerkvoorraad--beide-rollen*.png`);
  - verdelen op caseload: dat gebeurt in Heuvelstad, met `lotte`, `iris` en `hanna`. Een melding van Lotte komt
    meteen bij Iris; de rest van het verhaal loopt daar hetzelfde, behalve werk overdragen (het standaardteam van
    Heuvelstad heeft één consulent);
  - een collega die een correctie probeert af te handelen: de werkplek biedt Daan geen knop, alleen "niet gevonden"
    (scenario 9, alleen via de API).

## Wat niet nagelopen is

- De demo is niet van begin tot eind doorgelopen: deze cloudomgeving heeft geen Docker. Elke stap is nagelezen in de
  code en de schermen; de kernhandelingen zijn ook groen in de specificaties via de browser (43 scenario's, job
  `omgeving` en `cluster` op #251).
- Hoe snel de mail in Mailpit staat, hangt af van de ronde van de kennisgever (10 seconden in `pnpm lokaal`).
