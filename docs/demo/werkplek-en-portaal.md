# Demo: van melding tot afgehandelde correctie, in werkplek en portaal

- Eerste versie: 2026-11-14, na de ronde "de werkplek van twee naar acht schermen" (stand:
  [`docs/reviews/2026-11-14-stand-werkplek-acht-schermen.md`](../reviews/2026-11-14-stand-werkplek-acht-schermen.md)).
- Bijgewerkt: 2026-12-06, tegen `main` op `12f6bd4` (na #387), met wat er sinds 2026-11-14 bij kwam: Mijn taken en een
  overdracht afhandelen, de termijnstatus "onderzoek uitgevoerd", de 409 bij herverdelen, het portaal op de bouwstenen
  van het design system, de link in de mail naar het bericht zelf, het bericht na registreren als melding, de 503 als
  iets even bezet is en `GET /gereed`.
- Bijgewerkt: 2026-12-10, met stap 8 (fase B): de aanvraag en het besluit, onder "De andere schermen". Dat deel is
  niet doorlopen met `pnpm lokaal`; de teksten komen uit de schermen en het schermenboek. Zie "Wat niet nagelopen is".
- Bijgewerkt: 2026-12-27, met bijzondere bijstand, onder "De andere schermen". Doorlopen in een proefomgeving met de klok op
  2027; zie "Wat niet nagelopen is".
- Doorlopen op 2026-12-06 met `pnpm lokaal` in de cloudomgeving, met Playwright (Chromium) als browser: alles onder
  "Het verhaal in Vlietdorp" en "De andere schermen", tenzij er "niet doorlopen" bij staat. Zie "Wat niet nagelopen
  is".
- Vervangt de korte "Zelf zien" in `plan-werkplek-zaak-en-verslag.md` (Heuvelstad, vóór T2) en
  `plan-werkplek-herverdelen-en-overdragen.md` (Vlietdorp, na H2). Die blijven staan als geschiedenis.
- Hoe elk scherm er in elke toestand uitziet, zonder iets te starten: [`docs/ontwerp/schermen/`](../ontwerp/schermen/README.md).

Alles is synthetisch: de gemeenten, de testgebruikers en de demomeldingen (`DEMO-*`) uit `scripts/lokaal.sh`. Typ
in de vrije tekstvelden alleen verzonnen tekst, en upload alleen een bestand dat je zelf hebt gemaakt, zonder
gegevens van echte mensen.

## Voorbereiden (vijf minuten)

1. `pnpm lokaal`. Vereist Docker, jq, openssl en de poorten 3000, 3001, 3002, 5173 en 5174 (`.claude/rules/lokaal.md`). Aan het
   eind staan de wachtwoorden van de testgebruikers op het scherm. Ze gelden tot de volgende start en staan nergens in
   een bestand: laat de terminal open.
2. Open **twee browsers** (of één gewoon venster en één privévenster):
   - **Browser A, de werkplek:** `http://localhost:5173`. Hierin loggen Tara en Fatima om de beurt in.
   - **Browser B, het portaal:** `http://localhost:5174`. Hierin is Kees ingelogd.

   Waarom twee: [F] uitloggen in de werkplek en het portaal beëindigt ook de sessie bij Keycloak (`uitlogUrl` in
   `apps/bff/src/auth/oidc-aanbieder.ts`), dus in browser A kun je wisselen tussen Tara en Fatima. [F] Werkplek en
   portaal van één gemeente delen de realm in Keycloak: in de browser waarin Kees in het portaal zit, logt de werkplek
   zonder te vragen in als Kees, en die weigert een inwoner. Je komt terug op het startscherm met "Met dit account kun
   je niet inloggen in de werkplek. De werkplek is voor medewerkers." (doorlopen op 2026-12-06).
3. Mailpit staat op `http://127.0.0.1:8025` (de mail van de kennisgever, die niets naar buiten stuurt; ADR-0031).

**Wie is wie in Vlietdorp** (realm `vlietdorp` en `scripts/lokaal.sh`):

| Gebruiker | Rol | Wat `lokaal.sh` zet |
| --- | --- | --- |
| `tara` | teamleider | Teamleider van Team Noord, waar de meldingen uit de wijk Noord komen, en van het standaardteam, waar de andere portaalmeldingen komen. Geen rol consulent, dus haar startscherm is de teamwerkvoorraad. Ook toetser en besluitvormer (ADR-0037): **Besluiten** in de kop |
| `fatima` | consulent | Consulent in Team Noord en het standaardteam; zes meldingen, `DEMO-VD-001` tot en met `006` |
| `daan` | consulent | Consulent in Team Noord en het standaardteam; twee meldingen, `DEMO-VD-007` en `008` |
| `joost` | jeugdteamleider | Teamleider van Team Jeugd, waar aanvragen voor jeugdhulp uit het portaal komen. Geen rol voor de Wmo |
| `jasmijn`, `jelle` | jeugdconsulent | Consulent in Team Jeugd; zien een aanvraag pas als Joost haar toewijst |
| `jamila` | jeugdbesluitvormer | Stelt een besluit over jeugdhulp vast dat Jasmijn of Jelle aanbood. Ziet geen beschikking van de Wmo |
| `imke` | inkomensteamleider | Teamleider van Team Inkomen, waar aanvragen voor bijzondere bijstand uit het portaal komen. Ziet geen inwoner en geen bedrag |
| `ivo`, `ilona` | inkomensconsulent | Consulent in Team Inkomen; zien een aanvraag pas als Imke haar toewijst |
| `ines` | inkomensbesluitvormer | Stelt een besluit over bijzondere bijstand vast dat Ivo of Ilona aanbood, of stuurt het terug. Werkt voor de hele gemeente, zonder team (ADR-0050) |
| `udo` | uitkeringsadministrateur | Betaalt een toegekend bedrag uit en houdt een betaling tegen. Werkt voor de hele gemeente, zonder team (ADR-0050). Ziet het bedrag en het rekeningnummer, geen beoordeling |
| `kees` | inwoner | Kees de Hoop, een gefingeerde persoon uit de testset van RvIG (B-030). Test-BSN `999990329`, in de gesimuleerde BRP en de realm |
| `marieke` | inwoner | Marieke Zaal, uit dezelfde testset. Test-BSN `999995236` |

[F] De consulenten staan in de werkplek op naam (Fatima Synthetisch, Daan Synthetisch): `lokaal.sh` zet de
synthetische naam uit de realm in de tabel `medewerker` (ADR-0034).

[F] De schermen tonen een kort zaaknummer, zoals `2026-000001`, en niet de naam `DEMO-VD-001` die hier en in de terminal
staat (R-051, ADR-0024). Na `pnpm infra:down` en een nieuwe start lopen ze in Vlietdorp gelijk op: `DEMO-VD-009` eindigt dan op
`000009`. Start je opnieuw zonder `infra:down`, dan krijgen de demomeldingen nieuwe, hogere nummers. De naam staat ook in het
adres van de zaak.

Een melding uit het portaal gaat naar het team van de wijk waar de inwoner woont (R-082). In Vlietdorp hoort alleen de wijk
Noord bij een team: Team Noord. Daar woont Kees volgens de verzonnen tabel in `infra/wijken/`. Een melding uit een andere wijk
komt bij het standaardteam. Beide teams verdelen niet automatisch, dus de melding komt bij het team te liggen, aan niemand
toegewezen (R-009). Dat is het begin van het verhaal. Een beheerder kan dat onder
**Inrichting van de gemeente** wijzigen in op aantal zaken (R-076). Doe dat pas na het verhaal, want `pnpm lokaal` zet het daarna niet terug.

Zulke meldingen blijven staan tot iemand ze toewijst, ook na een nieuwe `pnpm lokaal`, en de audit groeit met elke
weergave. `lokaal.sh` gooit ze niet weg, maar meldt het aan het eind als de teamwerkvoorraad gegroeid is (#275). Een
schone start: `pnpm infra:down` en dan opnieuw `pnpm lokaal`.

## Het verhaal in Vlietdorp (twintig minuten)

### 1. Kees meldt zich (portaal, browser B)

1. Kies Vlietdorp en log in als `kees`. **Mijn zaken** zegt "U heeft nog geen meldingen."
2. **Een nieuwe melding doen.** Stap 1 toont de gegevens uit de gesimuleerde BRP, stap 2 de hulpvraag, stap 3
   nakijken. [F] Het adres van Kees ligt in 's-Gravenhage: de inwoners van Vlietdorp komen uit de testset van RvIG en
   houden hun adres (ADR-0025, aanvulling 2026-12-02). Vink aan: **Ik ontvang berichten van de gemeente via dit
   portaal**. Zonder die instemming kan Fatima het verslag straks niet delen (Awb 2:8, R-014). [F] De instemming geldt
   daarna voor Kees, ook bij een volgende melding, en kan niet terug (`instemming_portaal`, migratie 0011).
   Onder het vakje komt dan de vraag naar een e-mailadres (niet verplicht). Vul er een verzonnen adres in, zoals
   `kees@example.org`: de mail over de ontvangstbevestiging staat daarna in Mailpit.
3. **Melding versturen.** "Uw melding is ontvangen" noemt de meldingsdatum, de uiterste datum van het onderzoek, tot
   wanneer een persoonlijk plan in elk geval kan en de cliëntondersteuning (R-008). Valt het einde van de zes weken in
   het weekend, dan zegt de uitleg dat het naar de eerstvolgende werkdag schuift (Atw art. 1). Met de instemming staat
   de ontvangstbevestiging ook bij **Berichten van de gemeente** (R-021). Een mail in Mailpit komt er bij deze eerste
   melding niet: zie "De mail van de kennisgever" onderaan.

[F] Het portaal is sinds 2026-12-06 gebouwd op de bouwstenen van het design system (`Kop`, `Mededeling`, `Kaart`;
#367 tot en met #383): de blokken op de schermen hebben nu een kop en een rand. De teksten en de volgorde bleven gelijk.

### 2. Tara wijst de melding toe (werkplek, browser A)

1. Kies Vlietdorp en log in als `tara`. Het startscherm is de **teamwerkvoorraad**: de negen `DEMO-VD-*` van Team
   Noord (`DEMO-VD-009` aan niemand toegewezen) en de melding van Kees, ook bij Team Noord, "niet toegewezen". Haar
   zaaknummer is hetzelfde als op het scherm van Kees na het versturen. De doelbalk zegt "Doel: termijnen bewaken". In de kop: Teamwerkvoorraad en Werk
   overdragen.
2. Bij de melding van Kees: **Toewijzen**. Onder de lijst komt het formulier. Bovenaan staat waarom ze bij dit team ligt: door de wijk waar de
   inwoner woont (R-082). Welke wijk dat is, staat er niet. Daaronder de consulenten van Team Noord op naam (Daan Synthetisch, Fatima Synthetisch). Een reden vraagt het scherm niet, want de melding ligt nog bij niemand (R-010).
3. Kies eerst niemand en dan **Bevestigen**: de API weigert (422, met een auditregel). Bovenaan het formulier
   staat "Toewijzen is niet gelukt. Kijk bij het veld wat er mist.", en bij het veld "Kies een consulent." Het scherm
   toetst niets zelf (beslispunt D in het plan voor herverdelen).
4. Kies **Fatima Synthetisch** en **Bevestigen**.
   De lijst wordt opnieuw opgehaald en zegt naar wie de melding ging; in de kolom Toegewezen staat nu Fatima.
5. **Uitloggen.**

### 3. Fatima pakt op en schrijft het verslag (werkplek, browser A)

1. Log in als `fatima`. **Mijn werkvoorraad**: de zes meldingen `DEMO-VD-001` tot en met `006` en de melding van Kees. In de kop ook
   **Mijn taken** en **Contactmoment vastleggen**.
2. Open de melding van Kees: de **zaak**, met tabbladen, de hulpvraag, de termijnen, "Onderzoek uitgevoerd: Nog niet: er is nog
   geen verslag verstrekt." en onder **Eerst nodig** de taak **Overdracht** (R-013, ADR-0029). Kies **Oppakken**: de status
   wordt "in behandeling".
3. Het tabblad **Verslag**. Zeven onderwerpen, "Onderwerp a" tot en met "g", met de wettekst als uitleg. Vul
   er zes in (inhoud en herkomst, of "niet van toepassing" met een reden) en kies **Opslaan**. Elke keer opslaan is
   één auditregel (R-012).
4. **Delen met de inwoner** en **Ja, delen**: geweigerd met "Het verslag is niet gedeeld: onderwerp g is leeg.", en
   bij onderwerp g zelf staat dat het leeg is (het veld `reden` uit de API, ADR-0028).
5. Vul het zevende onderwerp in, **Opslaan**, **Delen met de inwoner**, **Ja, delen**. Bovenaan staan nu de versie
   en "Gedeeld op"; het formulier staat op slot (R-014).
6. Terug naar **Mijn werkvoorraad**: de melding van Kees staat nu onderaan, met de termijnstatus **onderzoek
   uitgevoerd** in plaats van de dagen die over zijn (besluit 9, #382), en ze **wacht op** de inwoner: Kees kan nu een
   aanvraag doen (R-004). Op de zaak staat nu "Uitgevoerd op …, binnen de termijn."

[F] Bij een gedeeld verslag krijgt Kees geen bericht bij **Berichten van de gemeente** en dus ook geen mail: dat is
een open vraag bij R-014. Hij ziet het verslag op zijn melding.

### 4. Kees leest het verslag en vraagt een correctie (portaal, browser B)

1. **Mijn zaken**, **Melding van** (de datum van vandaag): onder **Aanvraag** staat nu "U kunt nu een aanvraag doen"
   (R-016). **Bekijk het verslag van het onderzoek**: de zeven onderwerpen, versie 1 en de dag van delen.
2. Optioneel: **Uw reactie** (R-015): drie vragen (klopt het verslag, bent u het eens met de oplossing, wilt u een
   aanvraag doen) en **Reactie versturen**. Zonder antwoord op de eerste vraag zegt het scherm "Geef aan of het
   verslag klopt."
3. Onder **Klopt er iets niet?**: typ wat er anders moet en kies **Correctie vragen**. Het verzoek staat open in de
   lijst: "open, de consulent bekijkt uw verzoek".

### 5. Fatima verwerkt de correctie (werkplek, browser A)

1. **Mijn taken** in de kop (W7, #360): de open taken bij de meldingen van Fatima, de oudste eerst, met de soort, de
   melding, de aanleiding en sinds wanneer. Bij de melding van Kees staan er twee: **Overdracht** (van het toewijzen
   door Tara) en **Correctieverzoek**. De doelbalk zegt dat elke melding in de lijst als raadpleging telt.
2. Kies **Correctieverzoek**: de link gaat naar het verzoek op het verslag. Het formulier staat weer open, met het
   blok "Correcties van de inwoner". Pas het onderwerp aan waar Kees om vroeg. (Via de zaak kan ook: de taak
   Correctieverzoek is daar dezelfde link.)
3. **Verwerken in een nieuwe versie**, dan **Ja, verwerken**. Versie 2 is gedeeld, het verzoek is "verwerkt in versie
   2" en het formulier staat weer op slot (R-017). Zonder wijziging weigert de API, en het scherm zegt dat het verslag
   niet is veranderd sinds de laatste versie.
4. Open **Wat veranderde in versie 2**: per onderwerp wat er was en wat het werd, en welke onderwerpen ongewijzigd zijn
   (#273). Elke keer openen is een auditregel.
5. Terug naar **Mijn taken**: de overdracht staat er nog. Kies **Afhandelen** (één klik, zonder vraag vooraf; besluit
   6, #365): "De overdracht van melding … is afgehandeld." en "Er zijn geen open taken bij de meldingen die aan jou zijn
   toegewezen." Op de zaak staan beide taken nu als afgehandeld.
6. Wil je ook de andere afloop zien: laat Kees nog een correctie vragen en kies **Niet overnemen**, met een uitleg
   die de inwoner leest (niet doorlopen op 2026-12-06).

### 6. Kees ziet de afhandeling (portaal, browser B)

Vernieuw het verslag: **versie 2**. Onder **Klopt er iets niet?** staat het verzoek als "verwerkt, het verslag is
aangepast". Open het: "De consulent heeft het verslag aangepast. U vindt het in versie 2 van het verslag." (Bij niet
overnemen staat daar de uitleg van Fatima.)

Daarmee is het verhaal rond: melding, toewijzen, oppakken, verslag, delen, correctie, nieuwe versie.

## De andere schermen

### Documenten (werkplek en portaal)

1. Fatima, op de zaak van Kees: het tabblad **Documenten**. De doelbalk zegt dat elk document in de lijst
   als raadpleging telt.
2. Kies een eigen bestand (PDF, JPEG of PNG, hoogstens 5 MB, zonder echte gegevens), de soort, de herkomst en de
   **Omschrijving van het document**, en **Document toevoegen**. In de lijst staat in de kolom "Ziet de inwoner
   het?": nee.
3. **Vrijgeven**, dan **Ja, vrijgeven**. Dat kan niet terug (R-018, DOC2).
4. Kees, op de melding in het portaal: het document staat onder **Documenten** en is op te halen (als bijlage, DOC5).
5. Kees, op dezelfde pagina: **Persoonlijk plan**, kies een eigen bestand en **Plan versturen** (R-020). Fatima
   vernieuwt de documenten: het plan staat erbij, met herkomst Inwoner. [Q] Het plan heeft daar een knop Vrijgeven
   (zie de stand).

### De aanvraag en het besluit (portaal en werkplek)

Na stap 3 van het verhaal is het verslag verstrekt, dus Kees kan een aanvraag doen (R-016). Vlietdorp toetst elke
beschikking; Tara is daar toetser en besluitvormer (ADR-0037). [P] Stap 8 kent alleen de aangevraagde voorziening
toe, in natura.

1. Kees, op de melding in het portaal: onder **Aanvraag** de link **Aanvraag doen**. Kies **hulp bij het
   huishouden** en **Aanvraag bevestigen**. Het scherm zegt "Uw aanvraag is ontvangen", met **Beslissing uiterlijk
   op**: twee weken na vandaag, of de eerste werkdag daarna (R-026). Bij **Berichten** staat de
   **Ontvangstbevestiging van uw aanvraag** (R-025).
2. Fatima, **Mijn werkvoorraad**: bij de melding van Kees staat in de kolom **Termijn** nu "beslistermijn: …", en
   **Einde termijn** is de uiterste beslisdatum (R-027). De melding wacht weer op Fatima. Tara ziet in de teamwerkvoorraad dezelfde termijn, zonder
   de voorziening.
3. Fatima, op de zaak van Kees: het tabblad **Besluit**. De
   doelbalk noemt het doel `besluit voorbereiden`. Links staat **Wat je invult**, ernaast de aanvraag en de **Vaste delen van de beschikking** uit
   het sjabloon. Je vult in: de motivering, de ingangsdatum, de einddatum en de omvang (volume, en de eenheid en de
   frequentie uit een keuzelijst). Vul alleen de motivering in. De balk onderin zegt dat je wijzigingen nog
   niet zijn opgeslagen; kies **Concept opslaan**, en dan **Aanbieden voor de toets**: "Aanbieden kan
   nog niet. Nog niet ingevuld: …" (R-028). Vul de rest in, sla op en bied aan: de **Stand** zegt dat de
   conceptbeschikking op de toets wacht. In **Mijn werkvoorraad** en bij de teamleider wacht de melding nu op de toetser.
4. Tara: **Besluiten** in de kop. De zaak van Kees staat erin met de uiterste beslisdatum en "wacht op de toets".
   Open haar: de aanvraag, het verslag zoals Kees het kreeg, de vaste delen en wat Fatima invulde; geen documenten
   (R-029). **Terugsturen** vraagt een reden; zonder reden zegt het scherm "Vul een reden in". Kies **Annuleren** en
   dan **Goedkeuren**: de conceptbeschikking wacht nu op vaststellen.
5. Tara, op hetzelfde scherm: **Vaststellen en bekendmaken**, en **Ja, vaststellen en bekendmaken**. Dat kan niet
   terug. De kaart **Bekendgemaakt** noemt de dagtekening (R-030). De melding is daarmee afgerond en staat niet meer
   bij het open werk van Fatima. Op het tabblad **Afgerond** van **Mijn werkvoorraad** staat ze nog zes weken (R-004).
6. Kees, **Berichten**: **Besluit op uw aanvraag**, met de beslissing, **Waarom dit besluit**, **Bent u het niet eens
   met dit besluit?** (bezwaar binnen zes weken, bij het college) en namens wie het besluit is genomen: de functie,
   geen naam. Onder **Wie zag mijn gegevens** staan per dag de medewerker die het besluit controleert en de medewerker die
   het besluit neemt, zonder naam (R-024).

Ook te zien:

- **Een aanvraag op papier:** zolang er geen aanvraag is, toont Besluit voorbereiden het formulier **Aanvraag
  registreren** (voorziening, hoe ze binnenkwam, dag van ontvangst). Een dag in de toekomst weigert de API.
- **Zonder instemming met het portaal** (Marieke) gaat de beschikking per post. Tara kiest **Vaststellen**; de
  beslistermijn loopt door. Fatima krijgt de taak **Besluit versturen**: ze opent de brief, drukt hem af en legt vast
  wanneer hij is verstuurd. Pas dan is de melding afgerond en gaat de toewijzing weg (R-030). Zonder instemming is er
  ook geen verstrekt verslag, dus een aanvraag kan daar pas als de zes weken van het onderzoek voorbij zijn (R-016);
  met `pnpm lokaal` is dat niet zomaar na te spelen. Op het scherm Aanvraag doen kan wie nog niet instemde dat alsnog doen met een
  keuzevakje; dan komt het besluit als bericht.
- **Heuvelstad toetst niet:** Iris biedt aan "om vast te stellen" en Hanna (besluitvormer) stelt vast zonder toets.

### Jeugdhulp aanvragen voor een kind (portaal)

Een ouder met gezag en een ouder zonder, naast elkaar (R-037 tot en met R-039 in `docs/context/jeugd/regels.md`; ADR-0043). Kies in het portaal steeds
Vlietdorp.

1. Log in als `karolien`. Onder **Jeugdhulp voor uw kind** op Mijn zaken staat **Jeugdhulp aanvragen**. Ze ziet Kyona (7 jaar): volgens de
   nagebootste gezagsbron heeft Karolien als enige het gezag.
2. Kies Kyona, beschrijf wat er speelt en verstuur. De ontvangstbevestiging noemt de uiterste beslisdatum: acht weken na vandaag, of
   de eerstvolgende werkdag (R-038). **Bekijk uw aanvraag** toont haar terug.
3. Log uit en log in als `karel`, de andere ouder, zonder gezag. **Jeugdhulp aanvragen** zegt alleen "U kunt nu niet via dit portaal jeugdhulp
   aanvragen." Het adres van de aanvraag van Karolien geeft "Aanvraag niet gevonden", hetzelfde als een nummer dat niet bestaat.

4. Log in de werkplek in als `joost`, teamleider van Team Jeugd. De aanvraag van Karolien staat in **Teamwerkvoorraad Jeugd**, zonder kind,
   ouder of hulpvraag. Kies **Toewijzen** en daarna Jasmijn.
5. Log in als `jasmijn`. De aanvraag staat in **Werkvoorraad Jeugd**. Open haar: nu staan de hulpvraag en Kyona er wel. **Oppakken** zet haar
   op `in behandeling`; openen doet dat niet.
6. Log in als `fatima` (Wmo) en open het adres van die aanvraag (`/jeugd/aanvragen/<nummer>`): "niet gevonden of niet aan jou toegewezen".
   `jelle`, een collega in hetzelfde Jeugdteam, krijgt hetzelfde. Elke poging staat in de audit.
7. Laat `joost` de aanvraag herverdelen naar Jelle, met een reden. Jasmijn ziet haar daarna niet meer, ook niet via het oude adres.

Met twee ouders die samen het gezag hebben (R-040 en R-042):

8. Log in het portaal in als `edwina` en vraag jeugdhulp aan voor Esmee. `ewald`, de andere ouder, kan ook voor Esmee aanvragen, maar ziet
   de aanvraag van Edwina niet.
9. Laat `joost` haar toewijzen aan Jasmijn, en laat `jasmijn` haar oppakken. De zaak zegt dat er nog niets over de andere ouder is vastgelegd.
   Leg **niet bereikt** vast: er ontstaat een taak. Leg daarna **geen bezwaar gebleken** vast: de taak verdwijnt en beide uitkomsten
   blijven staan. Edwina ziet hier niets van.
10. **Beoordeling**: vul een deel in en sla op. Het scherm noemt wat er nog ontbreekt.
11. **Documenten**: voeg een PDF toe. Edwina ziet het document pas in haar aanvraag nadat Jasmijn het heeft vrijgegeven.
12. Blokkeer Edwina op de zaak. Ververs haar scherm in het portaal: de aanvraag en het document zijn weg. Hef de blokkade op en ze zijn terug.

Daarna het besluit (R-043 en R-047). Het bericht komt alleen als Edwina bij het aanvragen instemde met berichten via het portaal; doe dat dus bij
stap 8, en zet op **Berichten** een e-mailadres op `example.nl` aan voor de mail.

13. **Woonplaats van het kind**: leg vast dat Esmee haar woonplaats in deze gemeente heeft, met de grond. Zonder dat kan het besluit niet worden
    aangeboden.
14. Vul de **Beoordeling** helemaal in, open **Besluit**, vul alles in, sla op en kies **Aanbieden om vast te stellen**. Jasmijn kan het zelf niet
    vaststellen.
15. Log in als `jamila`. Onder **Besluiten** staat de aanvraag, zonder naam van het kind. Open haar en kies **Vaststellen en bekendmaken**. `tara`,
    besluitvormer van de Wmo, ziet haar niet. Met **Terugsturen** gaat het besluit met een reden terug naar Jasmijn: zij krijgt de taak
    **Besluit teruggestuurd**, leest de reden bij **Besluit** onder **Eerst nodig** en biedt het opnieuw aan.
16. In Mailpit staat een mail aan Edwina, zonder de naam van het kind en zonder het woord Jeugd. In het portaal staat het besluit bij **Berichten** en
    bij de aanvraag, met de laatste dag voor bezwaar.
17. Bij Jasmijn staat nu de taak **bekendmaking aan de andere ouder**, want Ewald heeft ook gezag. Ze sluit haar zelf af.

**Zonder berichten via het portaal** gaat het besluit per post. Vraag met `karolien` jeugdhulp aan voor Kyona en laat het vakje over het portaal
leeg; herhaal stap 9 (zonder de andere ouder), 13 en 14. Jamila kiest nu **Vaststellen**. Jasmijn krijgt de taak **Besluit versturen**: bij
**Besluit** opent ze de brief, drukt hem af en legt vast wanneer hij is verstuurd. Pas dan loopt de termijn voor bezwaar en gaat de toewijzing
weg. Karolien ziet in het portaal de dag van versturen, niet de tekst.

Daarna de toewijzing aan de aanbieder (R-044 en R-045). Edwina en Esmee staan op hetzelfde adres, dus een telefoonnummer is niet nodig.

18. Open bij Jasmijn de aanvraag. De kaart **Toewijzing aan de aanbieder** zegt eerst dat het bericht klaarstaat. Ververs na een halve minuut: de
    nagebootste aanbieder heeft het geaccepteerd. Of de hulp is begonnen, weet het systeem niet.

**Na een verwijzing door de huisarts** (R-110 tot en met R-114, ADR-0058). `pnpm lokaal` laat één keer een nagebootste aanbieder hulp vragen voor Esmee. Na hooguit
twintig seconden is er een zaak. Edwina en Ewald zien daar in het portaal niets van.

- Log in als `joost`. De zaak staat in **Teamwerkvoorraad Jeugd** met "na een verwijzing" en een uiterste dag van vijf werkdagen. Wijs haar toe aan Jasmijn.
- Log in als `jasmijn` en pak de zaak op. Ze leest de aanbieder, de huisarts en wat er is gevraagd. Kies **Naar de toets** en beantwoord de drie vragen met ja: of de
  hulp nodig is, vraagt het scherm niet. Kies op de zaak **Gezag opvragen**.
- Open **Besluit**. Wat de aanbieder vroeg, staat er al. Vul de motivering in, sla op en bied aan. Laat `jamila` vaststellen.
- Jasmijn opent nu bij **Besluit** de brief aan Edwina en die aan Ewald. Pas daarna kan ze één dag van versturen vastleggen, en gaat de toewijzing naar de aanbieder.

Tot slot het dossier (R-046). Onder **Minder vaak nodig** zegt **Dossier sluiten** wat er nog openstaat; staat er niets meer, dan verschijnt de
knop.

19. Kies bij Jasmijn **Dossier sluiten** en lees de vraag. Na **Ja, dossier sluiten** staan er de categorie 8.1.2, twintig jaar en de vroegste dag
    van vernietigen: twintig jaar na het einde van de toekenning, of na de laatste wijziging als die later is. De aanvraag verdwijnt uit de
    werkvoorraad. Heropenen kan niet, en een dossier van Jeugd wordt in deze proof of concept niet vernietigd.

In de audit staat elke poging, met `namens` als de
gemeente het kind kent.

**Zonder klikken.** Dezelfde route, met de weigeringen, een afgekeurde toewijzing en de Wmo ernaast, staat in de specificatie
`jeugdhulp-aanvragen.feature`. `pnpm controle:omgeving` draait haar, zodra Matthijs haar heeft goedgekeurd. Wat ze bewijst, staat in het
[bewijsrapport](../reviews/2026-12-22-bewijsrapport-jeugd.md).

### Bijzondere bijstand voor de eigen bijdrage bij rechtsbijstand (portaal en werkplek)

Van aanvraag tot betaling, een terugvordering en een gesloten dossier (R-060 tot en met R-072 in `docs/context/inkomen/regels.md`; ADR-0047 tot en
met ADR-0050). **Kan pas vanaf 1 januari 2027:** de landelijke bedragen en het beleid van Vlietdorp gelden vanaf die dag. Eerder zegt het portaal dat
aanvragen niet kan. De bedragen hieronder gelden voor een aanvraag in de eerste helft van 2027. Er gaat geen geld ergens heen: het financiële systeem
is nagebootst.

1. Log in het portaal in als `kees` en kies bij Mijn zaken **Bijzondere bijstand aanvragen**. Vul in: woont alleen, inkomen `1.448,05`, vermogen niet
   boven de grens, rekeningnummer `NL91 ABNA 0417 1643 00` (een openbaar voorbeeldnummer), en zet het vakje voor berichten via het portaal aan. De
   bevestiging noemt de uiterste beslisdatum: acht weken later, of de eerstvolgende werkdag.
2. **Bekijk uw aanvraag** en stuur bij **Kies het besluit** een eigen, verzonnen PDF mee: het besluit van de Raad voor Rechtsbijstand.
3. Log in de werkplek in als `imke`. De aanvraag staat in de teamwerkvoorraad, zonder inwoner en zonder bedrag. Wijs haar toe aan Ivo.
4. Log in als `ivo` en kies **Oppakken**. Bij **Beoordeling** neemt hij het besluit van de Raad over: eigen bijdrage `196`, gewone toevoeging, verlaging
   toegepast. Daarna beantwoordt hij de vragen in hun vaste volgorde, drie keer ja met een toelichting, en slaat op.
5. **Berekening**, **Rekenen**: het inkomen ligt niet boven de vrijgestelde 120% van de norm, dus Kees draagt niets zelf. Voorstel: € 196,00 toekennen. Leg de
   berekening vast.
6. **Besluit**: schrijf de motivering en kies **Ter vaststelling aanbieden**. Ivo kan het zelf niet vaststellen.
7. Log in als `ines`. Onder **Besluiten** opent ze de aanvraag en kiest **Vaststellen en bekendmaken**. Kees ziet de brief meteen in het portaal, met
   de laatste dag voor bezwaar. Bij Ivo zijn de beoordeling en de berekening daarna alleen nog te lezen.
8. Log in als `udo`. Onder **Betalingen** staat € 196,00 klaar, met de dag waarop er uiterlijk betaald moet zijn. Kies **Vrijgeven**. Een halve minuut later staat
   de betaling op betaald. **Aansluiting** vergelijkt wat het platform vrijgaf met wat het financiële systeem betaalde.

Na het besluit verandert er iets:

9. `kees` stuurt in het portaal, bij **Is er iets veranderd?**, een verzonnen PDF als nieuw besluit van de Raad. `ivo` ziet bij **Na het besluit** dat er een stuk
   is te beoordelen, en kiest **Vastleggen wat erin staat**: een eigen bijdrage van `148`. Daarna **Iets vastleggen**,
   **De inwoner kreeg geld terug**: `48`, van de Raad. Het scherm rekent uit dat er hoogstens € 48,00 terug te vorderen is.
10. **Besluit voorbereiden**, **De gemeente vordert terug**, `48`, een motivering, en aanbieden. `ines` stelt het vast. Kees ziet beide besluiten naast elkaar.
11. `ivo`, tabblad **Dossier**: er staat niets meer open. Na **Dossier sluiten** staan er categorie 8.1, tien jaar en de vroegste dag van vernietigen. Er
    is teruggevorderd, en het systeem weet niet of Kees betaalde: het dossier blijft daarom ook na die dag staan.
12. Het dossier staat niet meer in de werkvoorraad. **Gesloten dossier zoeken** vindt het op zaaknummer. `imke` vindt het onder haar teamwerkvoorraad ook,
    ziet alleen bij wie het ligt, en geeft het aan Ilona.
13. `ilona` zoekt het op, pakt het op en legt bij **Na het besluit** vast dat de toevoeging is ingetrokken. Het dossier is daarmee vanzelf weer open: het
    tabblad **Dossier** zegt dat sluiten nog niet kan, en waarom.

**Een aanvraag op papier** (R-097, toegevoegd op 2027-01-02):

14. Log in als `ivo` en kies in de kop **Aanvraag op papier aannemen**. Typ het BSN van Kees (`apps/api/src/personen/adapters/testinwoners.ts`) en vergelijk
    naam, geboortedatum en adres. Kies een verzonnen PDF als scan, **Per post** en gisteren als dag van ontvangst, maar niet vóór 1 januari 2027. Vul het
    inkomen in en kies bij vermogen en rekeningnummer dat ze er niet in staan. Het scherm noemt daarna het zaaknummer.
15. `imke` wijst de aanvraag toe aan Ivo. Hij ziet wat er nog niet bekend is. Na **Om stukken vragen** staat er een brief om af te drukken, want Kees koos niet voor het
    portaal. Zonder rekeningnummer houdt **Besluit** een toekenning tegen.
16. `kees` ziet de aanvraag in het portaal, met wat er uit de brief is overgenomen. Bij **Wie zag mijn gegevens** staat dat een consulent haar invoerde.

Log in als `fatima` (Wmo) en open het adres van de aanvraag: "niet gevonden". Elke poging staat in de audit.

**Wat dit niet laat zien.** Of een inwoner een teruggevorderd bedrag betaalt. De vernietigingslijst van
`imke` is leeg: een dossier komt er pas op als de bewaartermijn voorbij is (R-073 van inkomen). Het overzicht van uitgezonderde dossiers eronder is dus ook leeg. Het scherm staat in het schermenboek
(`docs/ontwerp/schermen/werkplek/bijstand-vernietigingslijst--*.png`), en `bijzondere-bijstand-vernietigen.feature` vernietigt een dossier dat de test zelf maakt. En de inhoud is
nog niet bevestigd door een jurist en een uitkeringsadministrateur: dat moet vóór gebruik met echte gegevens. De punten staan in
`docs/context/inkomen/open-vragen.md`.

**Zonder klikken.** Een deel van de route staat in de specificaties `tests/specificaties/bijzondere-bijstand*.feature`.

### Bewaren en vernietigen (werkplek, portaal en de opdrachtregel)

Na de bekendmaking hierboven is de zaak van Kees afgerond met een toekenning. Daarmee heeft ze een categorie uit het
selectiebesluit en een bewaartermijn (R-034, ADR-0040).

1. Fatima, op de zaak van Kees: de kaart **Bewaren en vernietigen**, met de categorie "8.1.1 Wmo-voorziening
   verstrekt", de grondslag "Wmo 2015 art. 5.3.4", de **Laatste wijziging** (vandaag) en de **Vroegste dag van
   vernietigen** (vandaag over vijftien jaar). Bij een melding die nog loopt zegt de kaart "Geen categorie".
2. Fatima, **Documenten** van dezelfde zaak: onder de tabel staat dat de documenten de categorie en de dag van de
   zaak overnemen. Voeg een document toe en ga terug naar de zaak: de laatste wijziging blijft vandaag; alleen
   bekijken verschuift niets.
3. Kees, op zijn melding in het portaal: de kaart **Hoe lang bewaart de gemeente uw gegevens?**, met de termijn en de
   grondslag en zonder datum. [P] De tekst van die zin is een voorstel.
4. Tara: **Vernietigingslijst** in de kop. De doelbalk noemt het doel `bewaartermijn bewaken`. De lijst is leeg: een
   zaak komt er pas op als de vijftien jaar voorbij zijn (R-035). Met een zaak erop geeft Tara per zaak **Akkoord** of
   kiest ze **Uitzonderen**, met een reden en een einddatum; de werkplek vernietigt niets.
5. In een terminal, na `pnpm build`: `pnpm --filter @uitvoeringsplatform/api vernietig vlietdorp`. Zonder
   `--voer-uit` is dat een proef: "proef: er wordt niets vernietigd" en "klaar: zou vernietigen 0 zaken" (R-036,
   ADR-0041). Het commando leest `.env`, als de rol `vernietiger_vlietdorp`.

Niet te zien met wat `lokaal.sh` zet: een gevulde vernietigingslijst, het akkoord, de uitzondering en een echte
vernietiging met de verklaring. Die vragen een zaak van vijftien jaar oud. De schermen staan in het schermenboek
(`docs/ontwerp/schermen/werkplek/vernietigingslijst--*.png`); het vernietigen zelf draait in de specificatie
`bewaren-en-vernietigen.feature` en in `pnpm cluster:oefen-herstel`, op een zaak die de test zelf maakt.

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
   toegewezen bij Team Noord (R-009, R-082). Tara ziet haar in de teamwerkvoorraad.
6. [F] Kees stemde in stap 1 in met berichten via het portaal. Daarom staat er nu bij Kees, onder **Berichten van de
   gemeente**, een tweede ontvangstbevestiging (besluit 10, #376). Zonder die instemming komt er geen bericht; post is
   een open vraag. De werkplek zegt er zelf niets over.
7. [Q] Na het verlaten van het scherm kan het contactmoment niet meer worden geregistreerd: er is geen route die het
   teruggeeft (CM2).

### Een wijk aan een team koppelen (werkplek)

Doe dit na het verhaal hierboven: `pnpm lokaal` zet een keuze van de beheerder niet terug.

1. Log in als `bram`, de beheerder. **Inrichting** in de kop, en bij Wijken: **Wijken bekijken of aan een team koppelen**.
2. De tabel met wijken heeft een peildatum. De wijk Noord hoort bij Team Noord; Oost en Binnenstad hebben geen team, dus hun meldingen gaan naar het
   standaardteam. Vanaf 1 november 2027 staat er een waarschuwing dat de tabel oud is (R-082).
3. Bij Oost: **Wijzigen**, kies Team Noord en vandaag, en **Wijziging nakijken**. Het scherm zegt wat er verandert: nieuwe meldingen uit de wijk gaan naar
   Team Noord, wat er al ligt blijft liggen, en de teamleider wijst ze daar zelf toe. Er staat geen naam of adres van een inwoner bij.
4. **Ja, wijzigen**. De wijziging staat onder **Laatste wijzigingen**, met de naam van Bram: die komt uit zijn inlog.
5. Marieke woont in Oost. Log in het portaal in als `marieke` en doe een melding: Tara ziet haar bij Team Noord, met de reden in het formulier onder **Toewijzen**.
6. Log in als `lotte` (Heuvelstad): daar is nog geen tabel ingelezen, en het scherm zegt wat er dan nodig is.

### Welke schermen worden gebruikt (werkplek)

`pnpm lokaal` zet het tellen in Vlietdorp aan, met verzonnen aantallen van de afgelopen twee maanden (R-087). In een echte gemeente staat het uit. Drie verzonnen consulenten in Team Zuid
zorgen dat er genoeg zijn om te tellen; ze kunnen niet inloggen.

1. Log in als `fatima`, en klik boven de werkvoorraad op **Meer over dit doel**. Daar staat dat de gemeente telt, wat er niet bij staat en wie het ziet.
2. Kies in de kop **Contactmoment vastleggen**, klik **Telefoon** aan en ga zonder vast te leggen terug naar de werkvoorraad.
3. Log in als `bram`, de beheerder. **Inrichting** in de kop, en bij Gebruik van schermen: **Gebruik van schermen bekijken, aanzetten of uitzetten**. Kies bij Maand de laatste maand. Bij Contactmoment is er een
   keer begonnen en niet opgeslagen bij gekomen. Nergens staat dat het Fatima was.
4. Bij het besluit gaat bijna de helft niet door, het vaakst bij de motivering. Waarom, staat er niet: dat is een vraag voor de consulenten.
5. **Tellen uitzetten** zegt eerst dat alle aantallen weggaan. Een nieuwe start van `pnpm lokaal` zet de verzonnen aantallen terug.

### Waar ligt het werk (werkplek)

`pnpm lokaal` zet in Vlietdorp ook zaken klaar die al een besluit hebben (`DEMOKLAAR-*`): acht bij Team Noord, zes bij Team Jeugd en zes bij Team Inkomen. Ze staan op
niemands lijst, want het gaat hier om hoelang ze duurden. Een nieuwe start binnen dertig dagen zet er niets bij; daarna komt er een verse reeks naast.

1. Log in als `tara`, en kies in de teamwerkvoorraad het tabblad **Waar ligt het werk**. Per stap staat er hoeveel zaken er nu liggen en hoelang de langst wachtende (R-083).
2. Bovenaan staat hoelang een zaak van Team Noord duurde, van ontvangst tot bekendmaken, met daaronder de tijd bij de gemeente en bij de inwoner. De kolom **Duurde meestal** zegt
   hetzelfde per stap (R-086).
3. Bij **Versturen per post** staat "te weinig zaken": maar drie besluiten gingen per post, en onder de vijf staat er geen getal. Bij het Standaardteam staat dat overal.
4. Kies **Onderzoek**. Daar staan de zaken, de langst wachtende bovenaan, zonder de naam van de consulent.
5. Log in als `joost` of `imke` voor hetzelfde tabblad bij Jeugd en bij bijzondere bijstand. Bij Imke staat bij **Betalen** "te weinig zaken": de demozaken zijn afwijzingen.

### Werk overdragen (werkplek)

Doe dit na het verhaal hierboven: het verplaatst meldingen.

1. Fatima **Uitloggen**, log in als `tara`. **Werk overdragen** in de kop.
2. Tara is teamleider van twee teams, dus eerst het **Team**: Team Noord. Dan **Van consulent** Daan Synthetisch,
   **Naar consulent** Fatima Synthetisch, reden **Afwezig**. Boven de knop staat met de gekozen namen wat er overgaat.
3. **Overdragen**: twee meldingen (`DEMO-VD-007` en `008`), van Daan naar Fatima, met hun nummers. Elke melding
   krijgt een taak voor de overdracht; het werk gaat niet vanzelf terug (R-010, GC-048).
4. Van en naar dezelfde consulent: de API weigert (422) en bij Naar consulent staat "Het werk kan niet naar dezelfde
   consulent. Kies een andere."
5. In de teamwerkvoorraad staan de twee meldingen nu bij Fatima. Als Fatima: beide in de werkvoorraad, en in **Mijn
   taken** elk met een taak **Overdracht** en een knop **Afhandelen**.

### Afwezigheid vastleggen (werkplek)

1. Als `tara`: **Afwezigheid** in de kop, en weer Team Noord. Het scherm vraagt geen reden, en zegt dat ook.
2. Bij **Consulent** Daan Synthetisch, bij **Eerste dag** vandaag, en **Laatste dag** leeg. **Afwezigheid vastleggen**: Daan staat in de lijst, met "nog
   niet bekend" als laatste dag.
3. Een melding die de verdeelregel nu toewijst, slaat Daan over (R-009, GC-240). Wat al op zijn naam stond, blijft daar: dat gaat via
   **Werk overdragen**.
4. Is Daan er weer, vul dan bij de periode als laatste dag gisteren in. De periode verdwijnt uit de lijst en Daan doet weer mee.
5. Voor Jeugd draagt `joost` het werk van een consulent ook in één keer over: **Werk overdragen** in de kop (R-041 van jeugd, GC-242). Afwezigheid
   is er daar niet, want bij Jeugd wijst altijd een mens toe.

### Herverdelen als de melding intussen bij een ander ligt (werkplek)

[F] Het verzoek noemt de consulent zoals de lijst hem toonde. Ligt de melding intussen bij een ander, dan doet de API
niets en geeft 409, met een auditregel (besluit 11, #385). Zo zie je het, als Tara:

1. Open de **Teamwerkvoorraad** in twee tabbladen.
2. In het eerste tabblad: bij `DEMO-VD-009` (niet toegewezen) **Toewijzen** aan Fatima Synthetisch en **Bevestigen**.
3. In het tweede tabblad (dat nog "niet toegewezen" toont): dezelfde melding **Toewijzen** aan Daan Synthetisch. Het
   scherm zegt "Toewijzen van melding … is niet gedaan: de melding ligt intussen bij een andere
   consulent. De lijst is opnieuw opgehaald; kijk daar bij wie ze nu ligt." In de lijst staat ze bij Fatima.

Bij **Herverdelen** gaat het net zo. Doe dit vóór het overdragen hierboven, of reken erop dat Fatima dan drie
overdrachten in Mijn taken heeft. [F] Het schermenboek heeft deze toestand nog niet (bekend).

### De mail van de kennisgever (portaal en Mailpit)

- [F] **Bij de eerste melding komt er een mail als de inwoner een adres opgeeft.** Kruist Kees bij stap 3 van het melden aan dat hij
  berichten via het portaal ontvangt, dan vraagt het formulier ook een e-mailadres (niet verplicht; R-021). Het veld verschijnt alleen
  zolang hij nog niets koos. Vóór de eerste melding zegt **Berichten van de gemeente** dat het adres dan wordt gevraagd.
- [F] **Een later adres helpt niet voor dat eerste bericht.** Zonder adres sluit de kennisgever de ontvangstbevestiging
  af als "niet verstuurd" (reden `geen adres`), en een afgesloten bericht komt niet meer aan de beurt (`besluit`,
  `afgerond` en `aanDeBeurt` in `apps/api/src/wmo-melding/domain/kennisgeving.ts`).

Vulde Kees bij het melden geen adres in, dan zie je de mail zo:

1. Kees, na de melding van stap 1: **Berichten van de gemeente**, onder **E-mail als er een bericht klaarstaat** een
   verzonnen e-mailadres (zoals `kees@example.org`), vink **Ik wil een e-mail als er een bericht klaarstaat** aan en
   **Opslaan**.
2. Er moet een nieuw bericht komen. Dat kan op twee manieren; de instemming van stap 1 geldt nog (`heeftInstemming` in
   `melding-indienen.ts` en `contactmoment.ts`):
   - Fatima registreert een contactmoment van Kees als melding (stap 4 tot en met 6 van "Contactmoment" hierboven);
   - of Kees doet een tweede melding (**Een nieuwe melding doen**; niet doorlopen op 2026-12-06).
3. Binnen een ronde van de kennisgever (10 seconden in `pnpm lokaal`) staat de kennisgeving in Mailpit
   (`http://127.0.0.1:8025`), met als onderwerp "Er staat een bericht voor u klaar bij gemeente Vlietdorp". De mail
   noemt niets over de zaak (ADR-0031).
4. De link in de mail gaat naar het bericht zelf (`/berichten/…`, #353). Open hem in een browser waarin Kees niet is
   ingelogd: eerst het startscherm van het portaal, en na **Inloggen bij Vlietdorp** komt Kees meteen bij dat bericht
   uit, niet bij de lijst (KG12).

[F] **De mail toont nu de korte tekst**: dat er een bericht klaarstaat, bij welke gemeente, en de link. Vanaf
2027-01-01 noemt de mail ook wat het bericht is, wat het betekent en de termijn (Awb art. 2:10 lid 2; besluit 15,
optie b; #371). Welke tekst komt, hangt af van de dag van de kennisgeving, en de kennisgever leest daarvoor de klok
(`vandaagInNederland`). Er is geen instelling voor: vóór 2027-01-01 zie je de nieuwe tekst in `pnpm lokaal` niet zonder
de code te wijzigen of de klok van de machine te verzetten. Dat laatste raden we af: alles wat de API dan schrijft,
krijgt een tijdstip in de toekomst, ook de audit. De teksten per soort bericht staan in `KENNISGEVINGSTEKST` in
`apps/api/src/wmo-melding/domain/kennisgeving.ts`, en `kennisgeving.test.ts` toetst de mail van vóór en vanaf
2027-01-01.

De meldingen die zo ontstaan, komen, net als de eerste, aan niemand toegewezen in de teamwerkvoorraad van Tara.

Op een database waarin Kees al eerder meldde (een volume van een vorige `pnpm lokaal`), kan het adres al vóór stap 1 onder
**Berichten van de gemeente**; het formulier vraagt er dan niet meer om als hij al iets koos.

## Wat dit laat zien, en wat niet

- **Elk scherm van de werkplek** komt voorbij: startscherm, werkvoorraad, mijn taken, zaak, verslag met de verschillen
  tussen versies, documenten, teamwerkvoorraad met toewijzen en de 409 bij herverdelen, werk overdragen en
  contactmoment. Een adres dat niet bestaat (zoals `/bestaat-niet`) geeft "Pagina niet gevonden"; Tara op het adres
  van de zaak van Kees krijgt "Deze melding is niet gevonden of niet aan jou toegewezen." (de teamleider ziet de inhoud
  niet, T4), en op `/taken` "Dit scherm is er niet voor jouw rol."
- **Van het portaal:** start, mijn zaken, melden, ontvangstbevestiging, berichten met de voorkeur voor e-mail, één
  bericht via de link uit de mail, één melding met documenten en het persoonlijk plan, het verslag met reactie en een
  correctieverzoek.
- **Gereedheid van de API** (`GET /gereed`, #361): zonder token, `curl http://127.0.0.1:3000/gereed` geeft 200 en
  `{"status":"gereed"}` zolang minstens één gemeente te bedienen is, anders 503 (sinds 2026-12-23; daarvoor pas als elke
  database antwoordde). `GET /health` zegt alleen of de API leeft. Doorlopen op 2026-12-06.
- **Even bezet** (503 met `Retry-After`, #356, ADR-0033): wacht een verzoek te lang op een lock, dan zegt het scherm
  dat het even bezet is en over hoeveel seconden je het opnieuw kunt proberen; in het portaal bij melden "Het portaal
  is even bezet. Uw melding is niet verstuurd; probeer het over … seconden opnieuw." (#383). In een demo met één
  gebruiker per melding gebeurt dat niet vanzelf, en `lokaal.sh` kan het niet nabootsen. Zie het schermenboek: in
  `docs/ontwerp/schermen/portaal/` de bestanden met `bezet`, in `docs/ontwerp/schermen/werkplek/` die met `even-bezet`.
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
    (scenario 9, alleen via de API);
  - de taak "mogelijke dubbele persoon" (#354): die ontstaat alleen bij een nieuwe persoon zonder BSN die lijkt op
    iemand die de gemeente al kent (`persoon-koppelen.ts`), en de schermen van de demo maken geen persoon zonder BSN.
    De taak beoordelen (R-006, AUD-076) staat daarom alleen in de specificaties;
  - de feestdagen van 2028 (#387): een melding vanaf 2027-11-20 krijgt weer een einde van het onderzoek. Een melding
    krijgt in de demo altijd de datum van vandaag, dus dat zie je pas vanaf die dag;
  - een bericht bij een gedeeld verslag: dat is er niet (open vraag bij R-014).
- **Bekende losse eindjes** die je onderweg ziet: de status "onderzoek uitgevoerd" in de werkvoorraad heeft geen eigen
  kleur, en het schermenboek mist de toestand na een 409 bij herverdelen.

## Wat niet nagelopen is

- **Bewaren en vernietigen** (toegevoegd op 2026-12-21) is niet in een browser doorlopen: de cloudomgeving had toen
  geen Docker. De schermen komen uit het schermenboek en de componenttests; het commando is gedraaid tegen een eigen
  postgres en objectopslag.
- **Jeugdhulp aanvragen voor een kind** (toegevoegd op 2026-12-22) is niet met de hand doorlopen. De route loopt als specificatie via de API, en vijf
  scenario's ook via de browser, tegen een nagebootste Keycloak en mailserver.
- **Bijzondere bijstand** (toegevoegd op 2026-12-27) is van stap 1 tot en met 13 doorlopen in Chromium met Playwright, tegen de echte API, de BFF's en postgres.
  Niet met `pnpm lokaal`, want de regels gelden pas vanaf 2027: de klok stond vooruit, tussen februari en mei 2027, en Keycloak en de objectopslag waren
  nagebootst. Alleen de database liep op de echte datum. Vanaf 1 januari 2027 kan het met `pnpm lokaal`. Dat is nog niet gedaan.
- **Doorlopen op 2026-12-06**, tegen `main` op `12f6bd4`: `pnpm lokaal` in de cloudomgeving (met een zelf gestarte
  `dockerd`; de images kwamen zonder "429 Too Many Requests"), en de stappen in een Chromium die Playwright bestuurde,
  met een script per hoofdstuk (niet in de repository). Gedaan: het hele verhaal in Vlietdorp, de 422 bij toewijzen
  zonder reden, de reactie op het verslag, Mijn taken met de correctie en de overdracht, de verschillen tussen versie 1
  en 2, de documenten met vrijgeven en ophalen, het persoonlijk plan, het contactmoment (anoniem, onbekend, geen BSN en
  bij Kees) met registreren als melding en het bericht daarna, de mail in Mailpit met de link naar het bericht en het
  inloggen via die link, werk overdragen (ook van en naar dezelfde consulent) en de 409 bij toewijzen, `/gereed`, "niet
  gevonden" voor Tara en een inwoner die de werkplek weigert.
- **Niet doorlopen:** niet overnemen van een correctie, een tweede melding van Kees, herverdelen (wel toewijzen) met de
  409, Heuvelstad, en de schermen op telefoonformaat. De teksten daarvan zijn nagelezen in de code en het schermenboek.
  Een mens heeft de demo niet met de hand doorlopen; een schermlezer is niet gebruikt (#270).
- **De aanvraag en het besluit** (toegevoegd op 2026-12-10) zijn niet doorlopen met `pnpm lokaal`. De schermen zijn
  vastgelegd in het schermenboek (`portaal/aanvragen--*`, `werkplek/besluit-voorbereiden--*`, `werkplek/besluiten--*`)
  en lopen in de axe-runs en de specificatie `aanvragen-en-beschikken.feature` van de omgevingstest.
- Er is geen fout gevonden in de code, de schermen of `scripts/lokaal.sh`.
- Hoe snel de mail in Mailpit staat, hangt af van de ronde van de kennisgever (10 seconden in `pnpm lokaal`).
- De mail met de tekst van vanaf 2027-01-01 is niet gezien: zie "De mail van de kennisgever".
