# ADR-0062: Werk als eigen context, met eigen rollen en een eigen databaserol

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02). Dit ADR werkt WB4 en WB5 uit `docs/ontwerp/plan-hulp-bij-werk.md` uit. Het is geen besluit om te bouwen.

## Context

Hulp bij werk wordt het vierde domein. Het rust op dezelfde wet als bijzondere bijstand, maar op andere taken en andere gegevens: wat iemand wil en kan, tegenover inkomen en schulden.

- [F] Wie de Participatiewet uitvoert, houdt gegevens over een ander geheim, behalve voor zover de taak of de wet het vraagt (B-073 art. 65). Gegevens worden beperkt tot wat nodig is (B-020 art. 5 lid 1 onder c).
- [F] Jeugd en Inkomen zijn eigen contexten met eigen rollen en teams (ADR-0042). Inkomen heeft ook een eigen databaserol en eigen regels in de audit (ADR-0050).
- [F] De audit toont regels waarvan het objecttype met `inkomen` begint alleen aan `inkomen_<gemeente>`, en alle andere aan alle andere rollen (migratie 0086). Een regel van Werk zou nu dus zichtbaar zijn voor de app-rol.
- [F] Een rol komt op een gevulde database met het commando `rollen` (ADR-0050).
- [F] Bij een uitrol vragen de processen nu 127 van de 197 verbindingen die postgres vrij heeft, bij twee gemeenten (`verbindingen.test.ts`).

## Opties

### 1. Waar staat Werk?

#### Optie 1A: in de context Inkomen
- Voor: één wet, minder code en minder rollen. [P]
- Tegen: wie iemand aan werk helpt, kan dan bij inkomen en schulden, en andersom. [P]

#### Optie 1B: een eigen context `werk`, met eigen rollen en teams
- Voor: dezelfde grens als tussen de andere domeinen, en de bestaande tests op die grens gelden vanzelf. [P]
- Tegen: een vierde domein om te onderhouden. Wie beide taken doet, heeft twee rollen en twee werkvoorraden. [P]

### 2. Met welke databaserol?

#### Optie 2A: de app-rol, zoals Wmo en Jeugd
- Voor: niets nieuws in te richten. [F]
- Tegen: een vergeten filter in Wmo-code kan tonen wat iemand bij Werk vertelde. [P]

#### Optie 2B: de rol van Inkomen
- Voor: geen nieuwe rol of verbinding. [F]
- Tegen: de grens tussen Werk en Inkomen rust dan alleen op de code. [P]

#### Optie 2C: een eigen rol `werk_<gemeente>`
- Voor: de database houdt alle drie uit elkaar. [P]
- Tegen: een rol, wachtwoord en pool per gemeente erbij. [F]

### 3. Hoe herkent de audit een regel van Werk?

#### Optie 3A: aan het begin van het objecttype, zoals bij Inkomen
- Voor: geen nieuwe kolom, en een nieuw objecttype valt er vanzelf onder. [P]
- Tegen: `werk` is ook een gewoon woord. Een gedeeld objecttype zoals `werkvoorraad` zou voor de Wmo ongemerkt verdwijnen. [P]

#### Optie 3B: een kolom `domein` in de audit
- Voor: ondubbelzinnig. [P]
- Tegen: verandert de tabel waar herstel het gevoeligst voor is (LES-0014), en oude regels hebben die kolom niet. [P]

## Besluit

**1B, 2C en 3A.** Akkoord van Matthijs op 2027-01-02.

### Context en rollen

- Een eigen module `apps/api/src/werk/`, tabellen met het voorvoegsel `werk`, en routes onder `/werk` en `/portaal/werk`. `domeingrenzen.test.ts` deelt de module en de tabellen in.
- `team.domein` krijgt de waarde `werk`, en `gemeente_instelling` het team waar een aanvraag binnenkomt. Is dat leeg, dan gebruikt de gemeente het domein niet.

| Rol | Waar | Doel |
| --- | --- | --- |
| `werkconsulent` | in een team | `hulp bij werk beoordelen` |
| `werkteamleider` | in een team | `werk verdelen naar consulenten` |
| `werkbesluitvormer` | hele gemeente | `besluit hulp bij werk nemen` |

- Wat elke rol ziet en doet, staat in R-138. Iemand kan in meer dan één domein werken, met per domein een eigen rol. De schermen blijven gescheiden.

### Wat elke databaserol mag

| Rol | Leest | Voegt toe | Kan niet |
| --- | --- | --- | --- |
| `werk_<gemeente>` | de tabellen van Werk, de eigen auditregels, en van het gedeelde deel alleen wat een stap nodig heeft | de tabellen van Werk, `persoon` met herkomst, `audit` | tabellen van Wmo, Jeugd of Inkomen; iets wijzigen of verwijderen |
| `app_<gemeente>` en `inkomen_<gemeente>` | wat ze nu lezen | wat ze nu toevoegen | elke tabel en elke auditregel van Werk |
| `teambeheer_<gemeente>` | of een medewerker nog werk heeft in een team van Werk: ja of nee | niets extra | een aanvraag of een naam van een inwoner |
| `kennisgever_<gemeente>` | wie en wanneer bij een bericht, zonder inhoud | niets extra | een plan, besluit of reactie |
| `vernietiger_<gemeente>` | of Werk een persoon nog kent | niets extra | de inhoud van een dossier |

- De mail aan de inwoner zegt niet dat het over werk gaat.
- Een dossier van Werk vernietigen komt met een eigen stap (S8) en eigen rechten, zoals bij Inkomen.
- De regel in de audit krijgt drie groepen: `inkomen`, `werk` en de rest. Elke rol ziet één groep, de beheerrol alles.
- **Een test weigert een objecttype dat met `werk` begint buiten de module `werk`.** [F] Op `a9988851` is er geen zo'n objecttype.
- Er is geen documentopslag in de eerste versie. Komt die er, dan krijgt Werk een eigen bucket (ADR-0050, optie 3A).

### Verbindingen

- De pool van `werk_<gemeente>` is drie, zoals die van Inkomen. Bij twee gemeenten stijgt de som van 127 naar 139, en dat past.
- Bij drie gemeenten zou de som 201 zijn, en dat past niet binnen 197. Zonder Werk past een derde gemeente wel (183). Komt er een derde gemeente, dan moet `max_connections` eerst omhoog, of komt er een gedeelde pool.
  `verbindingen.test.ts` laat dat vanzelf zien.

## Kleinste proef

V-W12 en V-W16, rechtstreeks tegen de database: de app-rol en de rol van Inkomen krijgen geen rij uit een tabel of auditregel van Werk, en de rol van Werk geen rij van de andere domeinen. Daarna `scripts/ci/test-herstel-schema.sh` met de nieuwe regel op de
audit, ook met een back-up van vóór die regel.

## Gevolgen

- Positief: dat een ander domein niets van een werkzaak ziet, rust op de database en niet op een filter.
- Positief: de vorm is twee keer eerder gebouwd. Het commando `rollen` en de tests op de grenzen bestaan al.
- Negatief: in een kleine gemeente waar één persoon Werk en Inkomen doet, schakelt die tussen twee werkvoorraden. Dat de zaken bij dezelfde inwoner horen, toont het systeem niet.
- Negatief: eindigt bijstand, dan merkt Werk dat niet vanzelf. De consulent legt het vast (R-137).
- Negatief: nog een wachtwoord per gemeente, en minder ruimte voor een derde gemeente.
- Negatief: het is één API-proces met de wachtwoorden van alle domeinen. Wie het proces overneemt, heeft ze allemaal. Dat is bij Inkomen ook zo.
- Omkeerbaarheid: hoog. Rechten of rollen samenvoegen is een migratie zonder gegevens.

## Open punten

- [Q] W9, privacyfunctionaris: een eigen DPIA voor dit domein.
- [Q] P3 van Inkomen, privacyfunctionaris: mag iemand in twee domeinen dezelfde inwoner behandelen? Bij Werk en Inkomen komt dat eerder voor dan bij de andere.
