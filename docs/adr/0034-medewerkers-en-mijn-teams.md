# ADR-0034: Medewerkers met een weergavenaam, en de eigen teams met hun consulenten

- Status: besloten
- Datum: 2026-11-14
- Beslisser: Matthijs (richting gekozen op 2026-11-14: beslispunten A tot en met E in
  `docs/ontwerp/plan-werkplek-herverdelen-en-overdragen.md`, PR #231; de ADR besloten op 2026-11-14, akkoord in de
  sessie met Claude Code)

## Context

Herverdelen en overdragen bestaan als routes (R-010, ADR-0027), maar een scherm kan er niets mee: de teamleider
moet een collega kiezen, en geen route geeft de leden van een team. [F]

Een medewerker heet in de gemeentedatabase alleen met het interne ID uit het token (`teamlid.medewerker`;
besluiten-teamleider T2: "nooit de gebruikersnaam"). Namen staan alleen in Keycloak, als `firstName` en
`lastName` in de realms. Een keuzelijst met interne ID's is voor een teamleider onbruikbaar. [F]

De teamwerkvoorraad toont de toegewezen consulent als intern ID (T4); de lo-fi heeft daar de [Q] of dat een naam
wordt. Een naam is een persoonsgegeven van de medewerker. [F]

De Wmo regelt niet hoe een gemeente werk verdeelt (B-001 art. 2.3.2 lid 1; ADR-0027). Dit is dus een
productkeuze. [F]

## Opties

### Waar de naam staat

#### Optie A: een tabel `medewerker` (ID, weergavenaam) in de gemeentedatabase, alleen te lezen door de app

- Voor: zoals teams en lidmaatschappen (T2, ADR-0020): per gemeente gescheiden (ADR-0003), geen nieuwe koppeling
  of sleutel. [P]
- Voor: alleen de weergavenaam, geen gebruikersnaam of e-mail (B-020 art. 5 lid 1 onder c). [P]
- Tegen: een kopie van wat in Keycloak staat; zonder beheerfunctie alleen via testgegevens, `lokaal.sh` en de
  beheerrol bij te werken, net als teams. [P]

#### Optie B: de API schrijft de naam uit het token bij elk verzoek van een medewerker

- Voor: altijd de naam uit de identiteitsbron, zonder beheer. [P]
- Tegen: een schrijfactie bij elk verzoek; de app-rol krijgt INSERT en UPDATE op een tabel met gegevens van
  medewerkers; wie nog nooit inlogde, heeft geen naam en is dus niet te kiezen. [P]

#### Optie C: de API vraagt de namen op bij Keycloak (admin-API)

- Voor: geen kopie. [P]
- Tegen: een sleutel met beheerrechten in de API, en een nieuwe verbinding over een vertrouwensgrens, voor een
  keuzelijst. [P]

### Hoe het scherm de leden opvraagt

#### Optie A: `GET /mijn-teams`, de teams waarvan je teamleider bent, met per team de consulenten

- Voor: geen team-ID in de URL, zoals de teamwerkvoorraad (T5); geen pad om naar een ander team te vragen, dus
  geen weigering die verraadt of een team bestaat. [P]
- Tegen: één antwoord met alle eigen teams; bij veel teams groter. [P]

#### Optie B: `GET /teams/:team/consulenten`

- Voor: een klein antwoord per team. [P]
- Tegen: een team-ID in de URL; een weigering moet dan 404 met een auditregel zijn, en een team-ID raden wordt
  een orakel. [P]

## Besluit

- **De naam** staat in een nieuwe tabel `medewerker` (`id` uit het token, `weergavenaam`) in de database van de
  gemeente (optie A). De app-rol mag alleen lezen. Gevuld door de testgegevens, `lokaal.sh` en de beheerrol;
  beheer komt later, samen met teams.
- **De route** `GET /mijn-teams` (optie A):
  - Wie: de rol `teamleider` in het token en het doel `werk verdelen` (R-005), en alleen de teams met een
    lidmaatschap als `teamleider` (R-022). Zonder de rol: 403 zonder auditregel, zoals de teamwerkvoorraad (T6).
    Geen team: 200 met een lege lijst, zonder auditregel.
  - Geeft: per team `id` en `naam`, en de leden met de rol `consulent` in dat team, elk met `id` en `naam` (de
    weergavenaam, of `null` als er geen is). Geen teamleiders, geen afwezigheid, geen aantallen. De velden liggen
    vast; een test faalt als er een bij komt (zoals T4).
  - Audit: één regel `raadplegen` per team in het antwoord, objecttype `team`, doel `werk verdelen`.
  - De BFF van het portaal zet de route niet door; die van de werkplek wel.
- **De teamwerkvoorraad** blijft bij de negen vaste velden. Het scherm toont bij een toegewezen melding de naam
  uit `GET /mijn-teams` (beslispunt C). [P]

## Gevolgen

- Positief: de teamleider kiest een collega op naam; herverdelen en overdragen krijgen een scherm, en de demo
  werkt ook in Vlietdorp.
- Positief: geen nieuwe dependency, geen nieuwe koppeling met Keycloak; de bestaande scheiding per gemeente geldt
  ook voor de namen.
- Negatief: een tweede plek voor de naam van een medewerker. Verandert een naam in Keycloak, dan niet vanzelf
  in de tabel. [A] acceptabel zolang er alleen synthetische testgebruikers zijn.
- Negatief: de nieuwe tabel moet in de hersteloefening (`oefen-herstel.sh`) en in de herstelscripts kloppen
  (LES-0010, LES-0014); hij heeft geen foreign key naar `melding`. [F]
- Negatief: de dreigingsmodellen `verdelen.md` (de route, de tabel) en `werkvoorraad.md` (namen van medewerkers
  op het scherm) krijgen er regels bij.
- Omkeerbaarheid: goed. De tabel en de route zijn nieuw en worden alleen door de werkplek gelezen; weghalen kost
  een migratie en het scherm valt terug op ID's.

## Aanvulling (2026-12-25): de andere teams (AUD-017)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 op het voorstel "zelf beheren".
- `GET /mijn-teams` geeft per team één veld meer: `andereTeams`, de andere teams van de Wmo met een teamleider, elk met `id` en `naam`. Daar kan een
  melding heen (ADR-0027, aanvulling 2026-12-25). `GET /jeugd/teams` geeft hetzelfde voor Jeugd.
- Hun leden en hun werk staan er niet bij. De naam van een team is geen persoonsgegeven, dus er komt geen auditregel bij voor die teams.
