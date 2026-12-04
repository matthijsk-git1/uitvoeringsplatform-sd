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
   - **Browser B, het portaal:** `http://localhost:5174`. Hierin is Kees ingelogd.

   Waarom twee: [F] uitloggen in de werkplek en het portaal beëindigt ook de sessie bij Keycloak (`uitlogUrl` in
   `apps/bff/src/auth/oidc-aanbieder.ts`), dus in browser A kun je wisselen tussen Tara en Fatima. [A] Werkplek en
   portaal van één gemeente delen de realm in Keycloak; in één browser logt de werkplek dan in als Kees, en die weigert
   een inwoner (terug naar het startscherm met "Met dit account kun je niet inloggen in de werkplek. De werkplek is
   voor medewerkers.").
3. Mailpit staat op `http://127.0.0.1:8025` (de mail van de kennisgever, die niets naar buiten stuurt; ADR-0031).

**Wie is wie in Vlietdorp** (realm `vlietdorp` en `scripts/lokaal.sh`):

| Gebruiker | Rol | Wat `lokaal.sh` zet |
| --- | --- | --- |
| `tara` | teamleider | Teamleider van Team Noord en van het standaardteam (waar portaalmeldingen komen). Geen rol consulent, dus haar startscherm is de teamwerkvoorraad |
| `fatima` | consulent | Consulent in Team Noord en het standaardteam; zes meldingen `DEMO-VD-FATIMA-*` |
| `daan` | consulent | Consulent in Team Noord en het standaardteam; twee meldingen `DEMO-VD-DAAN-*` |
| `kees` | inwoner | Kees de Hoop, een gefingeerde persoon uit de testset van RvIG (B-030). Test-BSN `999990329`, in de gesimuleerde BRP en de realm |
| `marieke` | inwoner | Marieke Zaal, uit dezelfde testset. Test-BSN `999995236` |

De verdeelregel op het standaardteam in Vlietdorp is op wijk. Een melding uit het portaal heeft geen wijk, dus
komt ze bij het team te liggen, aan niemand toegewezen (R-009, C-R01). Dat is het begin van het verhaal.

Zulke meldingen blijven staan tot iemand ze toewijst, ook na een nieuwe `pnpm lokaal`, en de audit groeit met elke
weergave. `lokaal.sh` gooit ze niet weg, maar meldt het aan het eind als de teamwerkvoorraad gegroeid is (#275). Een
schone start: `pnpm infra:down` en dan opnieuw `pnpm lokaal`.

## Het verhaal in Vlietdorp (twintig minuten)

### 1. Kees meldt zich (portaal, browser B)

1. Kies Vlietdorp en log in als `kees`.
2. **Een nieuwe melding doen.** Stap 1 toont de gegevens uit de gesimuleerde BRP, stap 2 de hulpvraag, stap 3
   nakijken. [F] Het adres van Kees ligt in 's-Gravenhage: de inwoners van Vlietdorp komen uit de testset van RvIG en
   houden hun adres (ADR-0025, aanvulling 2026-12-02). Vink aan: **Ik ontvang berichten van de gemeente via dit portaal**. Zonder die instemming kan Fatima het
   verslag straks niet delen (Awb 2:8, R-014). [F] De instemming geldt daarna voor Kees, ook bij een volgende melding,
   en kan niet terug (`instemming_portaal`, migratie 0011).
3. **Melding versturen.** De ontvangstbevestiging noemt de meldingsdatum, de uiterste datum van het onderzoek, tot
   wanneer een persoonlijk plan kan en de cliëntondersteuning (R-008). Met de instemming staat ze ook bij **Berichten
   van de gemeente** (R-021). Een mail in Mailpit komt er bij deze eerste melding niet: zie "De mail van de
   kennisgever" onderaan.

### 2. Tara wijst de melding toe (werkplek, browser A)

1. Kies Vlietdorp en log in als `tara`. Het startscherm is de **teamwerkvoorraad**: de negen `DEMO-VD-*` van Team
   Noord en de melding van Kees in het standaardteam, "niet toegewezen". De doelbalk zegt "Doel: termijnen bewaken".
   In de kop: Teamwerkvoorraad en Werk overdragen.
2. Bij de melding van Kees: **Toewijzen**. Onder de regel komt het formulier: de consulenten van het standaardteam
   op naam (Daan Synthetisch, Fatima Synthetisch), de reden en de toelichting.
3. Laat eerst de reden leeg en kies **Bevestigen**: de API weigert (422, met een auditregel) en de fout staat bij
   het veld. Het scherm toetst niets zelf (beslispunt D in het plan voor herverdelen).
4. Kies **Fatima Synthetisch**, reden **Te hoge belasting** (of **Anders**, met een toelichting) en **Bevestigen**.
   De lijst wordt opnieuw opgehaald en zegt naar wie de melding ging; in de kolom Toegewezen staat nu Fatima.
5. **Uitloggen.**

### 3. Fatima pakt op en schrijft het verslag (werkplek, browser A)

1. Log in als `fatima`. **Mijn werkvoorraad**: de zes `DEMO-VD-FATIMA-*` en de melding van Kees. In de kop ook
   **Contactmoment vastleggen**.
2. Open de melding van Kees: de **zaak**, met de hulpvraag, de termijnen, of het onderzoek is uitgevoerd, en de taak
   **Overdracht**, "van jou" (R-013, ADR-0029). Kies **Oppakken**: de status wordt "in behandeling".
3. **Verslag van het onderzoek.** Zeven onderwerpen, "Onderwerp a" tot en met "g", met de wettekst als uitleg. Vul
   er zes in (inhoud, of "niet van toepassing" met een reden) en kies **Opslaan**. Elke keer opslaan is één
   auditregel (R-012).
4. **Delen met de inwoner** en **Ja, delen**: geweigerd, met de fout bij het lege onderwerp (het veld `reden` uit de
   API, ADR-0028).
5. Vul het zevende onderwerp in, **Opslaan**, **Delen met de inwoner**, **Ja, delen**. Bovenaan staan nu de versie
   en "Gedeeld op"; het formulier staat op slot (R-014).

### 4. Kees leest het verslag en vraagt een correctie (portaal, browser B)

1. **Mijn zaken**, **Melding van** (de datum van vandaag), **Bekijk het verslag van het onderzoek**: de zeven
   onderwerpen, versie 1 en de dag van delen.
2. Optioneel: **Uw reactie** (R-015), en **Reactie versturen**.
3. Onder **Klopt er iets niet?**: typ wat er anders moet en kies **Correctie vragen**. Het verzoek staat open in de
   lijst.

### 5. Fatima verwerkt de correctie (werkplek, browser A)

1. Open de zaak opnieuw: er is een taak **Correctieverzoek**, "van jou". De taak is een link naar het verzoek op het
   verslag.
2. Het formulier staat weer open, met het blok "Correcties van de inwoner". Pas het onderwerp aan waar Kees om vroeg.
3. **Verwerken in een nieuwe versie**, dan **Ja, verwerken**. Versie 2 is gedeeld, het verzoek is verwerkt en het
   formulier staat weer op slot (R-017). Zonder wijziging weigert de API, en het scherm zegt dat het verslag niet is
   veranderd sinds de laatste versie.
4. Wil je ook de andere afloop zien: laat Kees nog een correctie vragen en kies **Niet overnemen**, met een uitleg
   die de inwoner leest.

### 6. Kees ziet de afhandeling (portaal, browser B)

Vernieuw het verslag: **versie 2**. Open het correctieverzoek: "verwerkt, het verslag is aangepast" (of bij niet
overnemen de uitleg van Fatima).

Daarmee is het verhaal rond: melding, toewijzen, oppakken, verslag, delen, correctie, nieuwe versie.

## De andere schermen

### Documenten (werkplek en portaal)

1. Fatima, op de zaak van Kees: **Naar de documenten bij melding …**. De doelbalk zegt dat elk document in de lijst
   als raadpleging telt.
2. Kies een eigen bestand (PDF, JPEG of PNG, hoogstens 5 MB, zonder echte gegevens), de soort, de herkomst en de
   **Omschrijving van het document**, en **Document toevoegen**. In de lijst staat in de kolom "Ziet de inwoner
   het?": nee.
3. **Vrijgeven**, dan **Ja, vrijgeven**. Dat kan niet terug (R-018, DOC2).
4. Kees, op de melding in het portaal: het document staat onder **Documenten** en is op te halen (als bijlage, DOC5).
5. Kees, op dezelfde pagina: **Persoonlijk plan**, kies een eigen bestand en **Plan versturen** (R-020). Fatima
   vernieuwt de documenten: het plan staat erbij, met herkomst Inwoner. [Q] Het plan heeft daar een knop Vrijgeven
   (zie de stand).

### Contactmoment (werkplek)

1. Fatima: **Contactmoment vastleggen** in de kop. Lees de uitleg: een contactmoment is geen melding, start geen
   termijn en komt niet in de werkvoorraad (R-019).
2. Anoniem: kanaal **Telefoon**, onderwerp **Algemene voorziening**, BSN leeg, **Contactmoment vastleggen**. Vastgelegd,
   zonder knop om te registreren: de inwoner meldt dan zelf.
3. Onbekend: BSN `999998407`, een gereserveerd testnummer dat Vlietdorp niet kent (zo ook in de tests). [F] De API
   toetst de personen van de gemeente, niet de BRP (`ContactmomentVastleggen`): ook een BSN dat de BRP wel kent, wordt
   geweigerd zolang de gemeente de persoon niet kent. Niet vastgelegd, met een vaste zin zonder het BSN; het veld is
   leeg (CM5, CM10). [F] Negen cijfers die de elfproef niet halen, zoals `999998620`, zijn geen BSN: de API weigert de
   invoer en het scherm vraagt het BSN te controleren (R-006).
4. Bij Kees: BSN `999990329`. Dat kan nu, omdat Vlietdorp Kees kent sinds de melding van stap 1 (R-019: alleen een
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

### De mail van de kennisgever (portaal en Mailpit)

Doe dit na het verhaal: het maakt een tweede melding van Kees.

- [F] **Bij de eerste melding komt er geen mail.** Een inwoner kan een e-mailadres pas opgeven als hij een persoon is
  in de gemeente; dat wordt Kees pas met de eerste melding. Daarvoor geven het lezen en instellen van de voorkeur 404
  (`apps/api/src/wmo-melding/application/berichten.ts`), en op **Berichten van de gemeente** staat onder **E-mail als
  er een bericht klaarstaat** dat de voorkeur niet kon worden opgehaald.
- [F] **Een later adres helpt niet voor dat eerste bericht.** Zonder adres sluit de kennisgever de ontvangstbevestiging
  af als "niet verstuurd" (reden `geen adres`), en een afgesloten bericht komt niet meer aan de beurt (`besluit`,
  `afgerond` en `aanDeBeurt` in `apps/api/src/wmo-melding/domain/kennisgeving.ts`).

Zo zie je de mail wel:

1. Kees, na de melding van stap 1: **Berichten van de gemeente**, onder **E-mail als er een bericht klaarstaat** een
   verzonnen e-mailadres, en opslaan.
2. Kees doet een tweede melding (**Een nieuwe melding doen**). [F] De instemming van stap 1 geldt nog
   (`heeftInstemming` in `melding-indienen.ts`), dus de ontvangstbevestiging komt weer bij de berichten, nu met een
   adres.
3. Binnen een ronde van de kennisgever (10 seconden in `pnpm lokaal`) staat de kennisgeving in Mailpit
   (`http://127.0.0.1:8025`). De mail noemt niets over de zaak (ADR-0031).

De tweede melding komt, net als de eerste, aan niemand toegewezen in de teamwerkvoorraad van Tara.

Op een database waarin Kees al eerder meldde (een volume van een vorige `pnpm lokaal`), kan het adres al vóór stap 1;
dan komt de mail bij de eerste melding van de demo. [Q] Dat een inwoner vóór de eerste melding geen adres kan opgeven,
staat in de stand.

## Wat dit laat zien, en wat niet

- **Elk scherm van de werkplek** komt voorbij: startscherm, werkvoorraad, zaak, verslag, documenten,
  teamwerkvoorraad met toewijzen, werk overdragen en contactmoment. Een adres dat niet bestaat (zoals
  `/bestaat-niet`) geeft "Pagina niet gevonden"; Tara op het adres van de zaak van Kees krijgt "niet gevonden" (de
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
  - verdelen op caseload: dat gebeurt in Heuvelstad, met `anita`, `iris` en `hanna`. Een melding van Anita komt
    meteen bij Iris. Het standaardteam van Heuvelstad heeft alleen Iris als consulent, dus daar kan stap 2 niet (er
    is niets toe te wijzen, en herverdelen naar Iris weigert de API met 422 omdat zij de melding al heeft) en werk
    overdragen ook niet. Vanaf stap 3 loopt het verhaal daar hetzelfde, met `iris` en `anita`;
  - een collega die een correctie probeert af te handelen: de werkplek biedt Daan geen knop, alleen "niet gevonden"
    (scenario 9, alleen via de API).

## Wat niet nagelopen is

- De demo is niet van begin tot eind doorgelopen: deze cloudomgeving heeft geen Docker. Elke stap is nagelezen in de
  code en de schermen; de kernhandelingen zijn ook groen in de specificaties via de browser (43 scenario's, job
  `omgeving` en `cluster` op #251).
- Hoe snel de mail in Mailpit staat, hangt af van de ronde van de kennisgever (10 seconden in `pnpm lokaal`).
- De mail van de kennisgever: eerst stond hier dat je het adres vóór het melden instelt. Dat kan niet bij een verse
  database (review #252, M1); de volgorde hieronder is nagelezen in `berichten.ts`, `melding-indienen.ts` en
  `kennisgeving.ts`, niet uitgeprobeerd.
