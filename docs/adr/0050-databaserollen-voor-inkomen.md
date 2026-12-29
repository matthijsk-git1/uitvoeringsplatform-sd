# ADR-0050: Inkomen: eigen databaserollen voor het domein en voor het betaalproces

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord op 2026-12-24). Dit ADR werkt IB8 uit `docs/ontwerp/plan-bijzondere-bijstand.md` uit. Het is geen besluit
  om te bouwen.

## Context

Een medewerker van de Wmo of Jeugd mag niets zien van een inkomenszaak, ook niet dát er een is (R-072, B-073 art. 65). Nu houdt vooral de code de domeinen uit elkaar.

- [F] De rol `app_<gemeente>` heeft rechten op alle tabellen van de Wmo én van Jeugd (AUD-087). Een test bewaakt dat code van het ene domein geen tabel van het andere noemt
  (`domeingrenzen.test.ts`).
- [F] Vier processen of taken hebben al een eigen rol met minder rechten: `kennisgever_`, `teambeheer_`, `ketenverzender_` en `vernietiger_` (ADR-0012).
- [F] De audit is één tabel per gemeente. De app-rol leest haar helemaal, onder meer voor "wie zag mijn gegevens" (ADR-0036). In een auditregel staat het objecttype.
- [F] Documenten staan in één bucket per gemeente, en de API heeft daar één sleutel voor (ADR-0030).
- [F] Rollen ontstaan alleen op een leeg volume (`infra/compose/init/01-gemeenten.sh`). Een migratie weigert als haar rol er niet is. De naam `ketenverzender` staat buiten `docs/` in 87
  bestanden (AUD-105).

## Opties

### 1. Met welke rol werkt de code van Inkomen?

#### Optie 1A: de app-rol, zoals Wmo en Jeugd
- Voor: niets nieuws in te richten. [F]
- Tegen: een vergeten filter in Wmo-code kan inkomensgegevens tonen. [P]

#### Optie 1B: een eigen rol `inkomen_<gemeente>`, en `betaler_<gemeente>` voor het betaalproces
- Voor: de database houdt de domeinen uit elkaar, ook als de code een fout heeft. [P]
- Tegen: twee rollen, wachtwoorden en verbindingen per gemeente erbij. [F]
- Tegen: het is één API-proces met beide wachtwoorden. Wie het proces overneemt, heeft ze allebei. [F]

#### Optie 1C: een eigen database voor Inkomen
- Voor: de sterkste scheiding. [P]
- Tegen: persoon, team, audit en herstel lopen dan over twee databases, en ADR-0003 moet open. [F]

### 2. Wat ziet elke rol van de audit?

#### Optie 2A: een regel in de database per rol (row level security)
De app-rol ziet geen regels met een objecttype van Inkomen, en de rol van Inkomen alleen die. Toevoegen mogen ze allebei.
- Voor: één audit per gemeente blijft. [P]
- Tegen: verandert de tabel waar het herstel het gevoeligst voor is (LES-0014). Daarom eerst beproefd; zie "Beproefd". [F]

#### Optie 2B: een eigen audittabel voor Inkomen
- Voor: geen verandering aan `audit`. [P]
- Tegen: elke controle op de audit, en het herstel, moet dan twee tabellen kennen. [P]

#### Optie 2C: niets doen
- Tegen: elke Wmo-query op de audit kan laten zien dat iemand een inkomenszaak heeft. [F]

### 3. Waar staan de documenten?

#### Optie 3A: een eigen bucket `gemeente-<naam>-inkomen` met een eigen sleutel
- Voor: dezelfde grens als in de database. Het besluit van de Raad kan iets over een rechtszaak zeggen. [P]
- Tegen: een bucket en een geheim per gemeente erbij. [F]

#### Optie 3B: de bestaande bucket
- Voor: niets extra. [F]
- Tegen: de sleutel van de Wmo opent dan ook deze stukken. [F]

### 4. Hoe komt een rol op een gevulde database?

#### Optie 4A: een herhaalbaar beheercommando, met één lijst van rollen
- Voor: geen gegevens weggooien voor een nieuwe rol. Het init-script gebruikt dezelfde lijst. [P]
- Tegen: het commando maakt rollen aan en heeft dus de zwaarste rechten. Het draait alleen met de hand. [P]

#### Optie 4B: zoals nu, het volume weggooien
- Voor: genoeg voor een lokale PoC. [F]
- Tegen: we bewijzen dan nooit dat het platform kan groeien zonder opnieuw te beginnen. [P]

## Besluit

**1B, 2A, 3A en 4A.** Akkoord van Matthijs op 2026-12-24.

### Wat elke rol mag

| Rol | Leest | Voegt toe | Kan niet |
| --- | --- | --- | --- |
| `inkomen_<gemeente>` | de tabellen van Inkomen, `persoon`, `team`, `teamlid`, `medewerker`, `afwezigheid`, `gemeente_instelling`, `instemming_portaal`, `kennisgevingvoorkeur`, de eigen auditregels | de tabellen van Inkomen, `persoon` met herkomst, `audit` | tabellen van de Wmo of Jeugd; iets wijzigen of verwijderen; een betaalpoging schrijven |
| `betaler_<gemeente>` | een view met vrijgegeven opdrachten: kenmerk, bedrag, rekeningnummer en naam, tot de eindstand er is | pogingen, antwoorden, een taak en `audit` | een aanvraag, feit, berekening, besluit of document zien; iets vrijgeven |
| `app_<gemeente>` | wat ze nu leest, en van `audit` alles behalve Inkomen | wat ze nu toevoegt | elke tabel van Inkomen |

Voor gedeeld werk krijgen drie bestaande rollen iets kleins erbij, met een test per kolom:

- `kennisgever_`: wie en wanneer bij een bericht van Inkomen, zonder inhoud. De mail zegt niet waar het over gaat. Gebouwd op 2026-12-26 met de view `inkomensbericht_voor_kennisgeving` (migratie 0091). [F]
- `teambeheer_`: of een medewerker nog werk heeft in een inkomensteam. Het antwoord is ja of nee (ADR-0042, optie 4A). Gebouwd op 2026-12-26 met de view `inkomen_open_werk` (migratie 0092). [F]
  Sinds 2026-12-28 ziet ze van Inkomen ook aantallen; zie de aanvulling van 2026-12-29 onderaan.
- `vernietiger_`: of Inkomen een persoon nog kent. Een inkomenszaak vernietigen is een later besluit (genomen op 2026-12-27, zie onderaan).

### Vrijgeven door een derde persoon

De database weigert een rij in `betaalvrijgave` van iemand die een versie van het concept opsloeg, het aanbood of het besluit vaststelde (R-069, V-I11). Dat is een trigger, want een check kan niet in een
andere tabel kijken.

**Wat dit niet doet:** de naam van de medewerker komt van de API. De trigger vangt dus een vergeten toets in de API, en geen API die een verkeerde naam opgeeft. Tegen een beheerder van de database helpt hij ook niet.

### Rollen toevoegen

- Eén lijst met de rollen per gemeente. Het init-script, het commando en de proefscripts lezen die lijst.
- Het commando maakt aan wat ontbreekt en laat staan wat er is, ook een wachtwoord. Het verwijdert nooit een rol. Tweemaal draaien geeft hetzelfde als eenmaal.
- Volgorde: eerst het commando, dan de migratie met de rechten. De migratie blijft weigeren als de rol ontbreekt.
- Elke nieuwe rol krijgt de bestaande toets dat ze geen verbinding krijgt met de database van een andere gemeente.

Gebouwd op 2026-12-26: de lijst is `infra/compose/init/rollen-per-gemeente.txt` en het commando `rollen` (`apps/api/src/database/rollen-cli.ts`). [F]

- De API heeft de lijst ook in de code, want `infra/` zit niet in haar image. `databaserollen.test.ts` houdt de twee gelijk, en toetst dat compose, het cluster, `.env.example` en `test-omgeving.sh` elke rol een wachtwoord geven.
- Zonder `--voer-uit` is het een proef. Per gemeente is het één transactie: alle ontbrekende rollen, of geen.
- Een rol die er is maar niet mag verbinden, krijgt dat recht terug.
- `scripts/ci/test-rollen.sh` bewijst dit in `pnpm controle` op twee gevulde wegwerpgemeenten.
- In het cluster draait het commando nog niet. [Q] Moet dat, zodra er een cluster is dat blijft staan?

### Audit per domein: gebouwd op 2026-12-26

Migratie 0086 maakt de scheiding in de audit (optie 2A) en geeft `inkomen_<gemeente>` haar eerste rechten. [F]

- Een auditregel is van Inkomen als het objecttype begint met `inkomen`. Een nieuw objecttype dat zo heet, valt er vanzelf onder. **Een objecttype van Inkomen dat anders heet, is wel zichtbaar voor de Wmo.** De eerste code die in de audit schrijft (stap I4), krijgt daarom een test op die naam.
- Elke andere rol dan `inkomen_` ziet deze regels niet, ook de vernietiger en de kennisgever niet. De beheerrol ziet alles, en back-up en herstel dus ook.
- De regel vergelijkt de naam van de rol. Een back-up is daardoor terug te zetten waar de rol nog ontbreekt.
- De rol krijgt nu alleen de audit. Elke andere tabel uit "Wat elke rol mag" volgt met de stap die haar nodig heeft, met een test per tabel.
- `betaler_<gemeente>` komt met het betaalproces (stap I7), en de bucket met het eerste document (stap I4). Een inlog of sleutel die niets gebruikt, is alleen een risico.
- `migratie-0086.integratie.test.ts` toetst wat elke rol ziet en toevoegt. `scripts/ci/test-volume.sh` blijft met twee miljoen rijen binnen de grenzen.

### De eerste tabellen: gebouwd op 2026-12-26

Migratie 0089 maakt de tabellen van een aanvraag, en de module `inkomen` van de API werkt met de eigen rol. [F]

- `inkomen_<gemeente>` leest en voegt toe op haar eigen tabellen, en wijzigt of verwijdert niets. Uit het gedeelde deel leest ze de persoon, van een team alleen het ID en het domein, en van de instelling alleen
  het team van Inkomen. Ze voegt een persoon en een herkomst toe, en neemt een nummer uit de reeks met zaaknummers.
- De vernietiger leest van een aanvraag alleen de kolom met de persoon. Zo blijft een persoon met een inkomenszaak staan als een zaak van de Wmo of Jeugd wordt vernietigd.
- `aanvraagroute.test.ts` toetst dat het objecttype van elke auditregel met `inkomen` begint. De uitzondering is het koppelen van de persoon: dat staat op `persoon` met het doel `persoon koppelen`, zoals bij elk domein.
- De pool van deze rol is drie verbindingen per gemeente, waar de andere er vijf hebben. Met vijf past de som bij twee gemeenten niet meer binnen postgres zodra bij een uitrol twee pods naast elkaar draaien
  (`verbindingen.test.ts`). [Q] Met het betaalproces (stap I7) of een derde gemeente past het opnieuw niet. Dan moet `max_connections` omhoog, of er komt een gedeelde pool voor postgres.
  Beantwoord voor deze PoC in de aanvulling van 2026-12-26, onderaan.

### De eigen bucket: gebouwd op 2026-12-26

Per gemeente is er een bucket `gemeente-<gemeente>-inkomen` met een eigen sleutel `inkomen_<gemeente>` (optie 3A), en migratie 0090 maakt de tabel met de verwijzingen. [F]

- De bucket heeft hetzelfde versiebeheer en dezelfde lock van vijftien jaar als die van de andere documenten (ADR-0030). [Q] Voor een dossier van Inkomen kan de bewaartermijn korter zijn (R-071). Verwijderen vóór het einde
  van de lock kan alleen de sleutel `beheer`; dat hoort bij het vernietigen van een inkomenszaak.
- `objectopslag.integratie.test.ts` toetst tegen de echte SeaweedFS dat de sleutel van de app niet leest, schrijft of een lijst krijgt in deze bucket, en omgekeerd.
- Een gemeente waarvan de gewone bucket zo zou heten als de inkomensbucket van een andere, houdt de API tegen bij de start.
- Een inkomensdocument valt niet onder een klasse van een ander domein: de module gebruikt een eigen type opslag (`InkomensInhoudsopslag`).
- `-volume.max` van SeaweedFS gaat van 40 naar 60. [A] Zeven volumes per bucket; drie buckets per gemeente vragen er bij twee gemeenten 42.

### De rol van het betaalproces: gebouwd op 2026-12-26

Migratie 0103 geeft `betaler_<gemeente>` haar rechten. [F]

- Ze leest geen enkele tabel, alleen twee views. `betaling_voor_betaler` geeft per kenmerk hoe het met het betalen staat, zonder naam, rekeningnummer of bedrag. `betaling_om_aan_te_bieden` geeft
  die drie wel, en alleen zolang de opdracht mag worden aangeboden. Na de poging verdwijnt de rij.
- Ze voegt alleen pogingen, antwoorden en auditregels toe. Een beslissing om nog een keer aan te bieden, kan ze niet vastleggen.
- Ze maakt geen taak. Wat aandacht vraagt, volgt uit de stand in de lijst van de uitkeringsadministrateur (stap I7a). Een taak ernaast zou hetzelfde nog een keer zeggen.
- Het nagebootste financiële systeem heeft een eigen database en een eigen rol op dezelfde postgres. Geen rol van een gemeente komt erin, en die rol komt in geen gemeente.
- `migratie-0103.integratie.test.ts` toetst de rechten en de twee views. `test-omgeving.sh` toetst dat de rollen niet bij elkaars database komen.

### Wat we niet doen

- Wmo en Jeugd blijven samen onder de app-rol. Of dat moet veranderen, is AUD-087.
- Geen apart API-proces voor Inkomen. Dat kan later zonder de rechten te veranderen, en haalt het nadeel van optie 1B weg.

## Beproefd op 2026-12-24

Op een wegwerp-postgres 16, met verzonnen gegevens. Niets daarvan staat in de repository.

- [F] Met row level security op `audit` als extra migratie slaagt `scripts/ci/test-herstel-schema.sh` helemaal, ook met een back-up van vóór die migratie en van vóór migratie 0006.
- [F] De app-rol krijgt "permission denied" op een tabel van Inkomen en ziet in de audit alleen Wmo-regels. De rol van Inkomen ziet alleen de eigen regels. De beheerrol ziet alles.
- [F] De trigger weigert de vrijgave door de voorbereider en door de besluitvormer, en laat een derde toe.
- [F] Een tweede poging zonder vastgelegde beslissing (ADR-0049) wordt door de database geweigerd.
- [F] Rollen toevoegen aan een gevulde database lukt, ook een tweede keer, en de gegevens staan er daarna nog.

De proef gebruikte een klein model van de tabellen, want het echte schema is er nog niet. De proef met het herstel gebruikte wel alle echte migraties.

## Gevolgen

- Positief: "een Wmo-medewerker ziet niets" rust op de database, en niet op een filter dat iemand kan vergeten.
- Positief: het betaalproces kent alleen wat het nodig heeft om te betalen.
- Negatief: `persoon` blijft gedeeld. Wmo-code kan zien dat de gemeente iemand kent, maar niet waarvan. Dat is bij Jeugd ook zo.
- Negatief: "wie zag mijn gegevens" (R-024) kan voor een inwoner met meer domeinen niet meer in één query. Elk domein levert zijn eigen deel, met zijn eigen rol.
- Negatief: de verbindingen per gemeente nemen toe. Bij veel gemeenten telt dat; zie de open vraag in ADR-0012.
- Omkeerbaarheid: hoog. Rechten intrekken of samenvoegen is een migratie zonder gegevens. Alleen de documenten moeten dan verhuizen.

## Open punten

- [Q] P2 en P3, privacyfunctionaris: is een nieuwe DPIA nodig, en mag iemand in twee domeinen dezelfde inwoner behandelen?
- [Q] F1, controller: is een derde persoon nodig bij elk bedrag? Zo nee, dan versoepelt de trigger en niet de rol.

## Aanvulling 2026-12-26: meer verbindingen met postgres

Akkoord van Matthijs op 2026-12-26.

- [F] Elke rol heeft per gemeente een eigen pool. Zonder het betaalproces vroegen de processen bij een uitrol 97 verbindingen, precies wat postgres er met de standaard van honderd vrij heeft. Met het
  betaalproces en het nagebootste financiële systeem zijn het er 127 (`verbindingen.test.ts`).
- **`max_connections` gaat van 100 naar 200**, in het cluster en lokaal. Dat is ruimte voor een derde gemeente, niet voor een vierde.
- [A] Postgres krijgt in het cluster hoogstens 768 MB geheugen in plaats van 512, want elke open verbinding is een eigen proces.
- Wat we niet doen: een gedeelde pool voor postgres, zoals PgBouncer. Dat is een extra onderdeel om te beheren, en bij twee gemeenten is het niet nodig. [Q] Bij meer gemeenten wel; zie de open vraag in ADR-0012.
- Terugdraaien is één regel per bestand, zodra het betaalproces niet meer draait.

## Aanvulling 2026-12-27: vernietigen

Akkoord van Matthijs op 2026-12-27, op het voorstel met zes keuzes (ADR-0041, aanvulling van dezelfde dag).

- `inkomen_<gemeente>` leest de oordelen over vernietigen en voegt ze toe (migratie 0113). Verwijderen mag ze niets, en de API krijgt ook geen sleutel die de lock op een document omzeilt.
- **`vernietiger_<gemeente>` verwijdert ook dossiers van Inkomen** (migratie 0114). Ze leest alleen wat nodig is om een dossier te vinden en opnieuw te toetsen: nummers, dagen, de soort van een besluit, en wie wanneer
  akkoord gaf. Geen naam, bedrag, rekeningnummer of tekst; ook de reden van een uitzondering ziet ze niet. `migratie-0114.integratie.test.ts` legt elke kolom vast.
- Een verbeterde dag van verzending verwijdert ze ook (migratie 0115). Ze leest uit `geldende_inkomensbekendmaking` alleen de laatste dag voor bezwaar, en de reden niet.
- Draagkracht verwijdert ze niet zelf. Dat doet de functie `draagkracht_zonder_dossier`, met de rechten van de beheerrol; alleen de vernietiger mag haar aanroepen, en alleen na een verklaring.
- Afgewezen: een eigen rol per domein. Eén rol kan nu in twee domeinen verwijderen, dat is het nadeel. Een tweede rol geeft per gemeente nog een wachtwoord en nog een commando, terwijl dezelfde beheerder ze start.
- Er komt geen verbinding bij: het commando gebruikt er één, en draait alleen als iemand het start.

## Aanvulling 2026-12-29: het teambeheer ziet van Inkomen ook aantallen (#653)

ADR-0052 liet de gemeente haar inrichting zelf beheren, en de beheerder ziet vooraf wat een wijziging raakt. Daardoor leest `teambeheer_<gemeente>` van Inkomen meer dan "ja of nee". Dit ADR
noemde dat nog niet; aan de rechten verandert niets.

- [F] `aangeboden_ondertekening` (migratie 0117): hoeveel aangeboden besluiten op een antwoord wachten, per functie en mandaatbesluit. De beheerder ziet dat aantal op het scherm met de ondertekening.
- [F] `lopende_termijnen('inkomen-beslissen')` (migratie 0121): hoeveel aanvragen er lopen, per dag van ontvangst en per vraag om stukken. De API geeft de beheerder daarvan drie totalen.
- [F] `parameter`: de bedragen en het beleid lezen (migratie 0111), en beleid toevoegen dat is goedgekeurd (migratie 0124). Daar staat niets van een inwoner in.
- [F] Er staat nergens een zaak, een persoon of een bedrag van een inwoner in. Elke keer kijken geeft een auditregel.
- **We houden de aantallen** [P]. Zonder aantal weet de beheerder niet of een nieuwe ondertekening lopende besluiten raakt. Nadeel: is het er één, dan weet hij dat er op dat moment één inwoner op een
  besluit over bijstand wacht, niet wie. Alleen "wel of geen" tonen lost dat niet op, want ook dan ziet hij dat er iets wacht.
- [Q] P6, privacyfunctionaris: mag een beheerder dit zien, ook als het er één is? Zo nee, dan toont het scherm bij Inkomen bijvoorbeeld pas een aantal vanaf vijf.

## Aanvulling 2026-12-29: de inwoner leest de eigen auditregels van Inkomen

Akkoord van Matthijs op 2026-12-29, op het plan voor "wie zag mijn gegevens" (P7; ADR-0036, aanvulling van die dag).

- [F] `inkomen_<gemeente>` las al alle regels van de audit, en `app_<gemeente>` geen enkele met een objecttype dat met `inkomen` begint (migratie 0086). Er komt geen recht en geen migratie bij.
- Inkomen zoekt de regels zelf op, met de nummers van de eigen aanvragen, documenten, berichten en betalingen van de inwoner. Het gedeelde deel krijgt alleen de rol, de handeling, het doel, het moment en de dag van de aanvraag. [P]
- De auditregel over het kijken heet `inkomensraadplegingen`. Zo ziet de rol van de Wmo ook niet dat iemand zijn regels over bijstand bekeek. [P]
- Nadeel: code van de API die de regels samenvoegt, ziet nu regels van twee domeinen in één verzoek. Dat kan alleen voor de inwoner zelf; er is geen route voor een medewerker. [P]
