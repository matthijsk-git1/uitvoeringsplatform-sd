# Teamleider en team: voorstel en besluiten

Voorstel voor wat een team is en wat een teamleider ziet, nodig voor week 3 van het PoC-plan
("autorisatie op toewijzing: alleen eigen meldingen, teamleider ziet het team"). Stand
2026-10-17: voorstel, nog niets besloten en nog niets gebouwd.

## Wat de bronnen zeggen

- De Wmo legt de plicht tot onderzoek bij het college (B-001, art. 2.3.2 lid 1) [F]. Hoe een
  gemeente dat werk organiseert, in teams of anders, regelt de wet niet. Een teammodel is
  daarom een productkeuze [P]; een `I-`bron zou hier genoeg zijn (ADR-0013).
- Geen van de bronnen in het register beschrijft teams, teamleiders of werkverdeling. I-001
  t/m I-005 gaan over termijnen, fasen en binnenkomst van een melding [F].
- Wat al vastligt in de repository:
  - Woordenlijst: een teamleider is een medewerker "met zicht op de werkvoorraad van een
    team"; de werkvoorraad bevat de meldingen die "aan een consulent of team zijn toegewezen"
    en nog niet zijn afgerond [P].
  - Keycloak kent per gemeente de rollen `consulent` en `teamleider` (ADR-0014). Vlietdorp
    heeft een teamleider (`tara`) en twee consulenten (`fatima`, `daan`); Heuvelstad alleen
    een consulent (`iris`).
  - Toegang tot een melding vereist nu de rol `consulent` én de toewijzing; weigeren geeft
    404 en een auditregel in de eigen gemeente (ADR-0015). Een teamleider krijgt nu 403 op
    alle meldingroutes.
  - `security.md`: autorisatie op rol, toewijzing en doel, nooit op rol alleen.
  - Teruggeven en herverdelen zijn uitgesteld "samen met de teamleider" (statusmodel, S3).
- [Q] Is er interne documentatie over teamindeling of werkverdeling die hier als `I-`bron kan
  dienen? Zonder bron blijft alles hieronder een eigen productregel.

## Voorstel

### T1 Een team is een groep medewerkers binnen één gemeente [P]

- Een team heeft een ID en een naam, en leden. Een lid is `consulent` of `teamleider` van dat
  team. Een medewerker kan lid zijn van meer teams.
- Teams horen bij één gemeente en staan in de database van die gemeente. Er is geen team over
  gemeenten heen.

### T2 Teamlidmaatschap staat in de gemeentedatabase, niet in het token [P]

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Tabellen `team` en `teamlid` in de gemeentedatabase (voorstel) | Domeingegevens bij het domein; per gemeente gescheiden zoals de meldingen (ADR-0003); wijziging werkt direct; geen koppeling aan Keycloak-groepen (ADR-0004) | Teams beheren vraagt later een eigen beheerfunctie |
| B. Keycloak-groepen, als claim in het token | Geen tabellen; beheer in Keycloak | Toegang hangt aan een claim die pas met een nieuw token wijzigt; IdP-specifiek; de Centric-IdP of een andere IdP moet het ook leveren |

- De rol `teamleider` in het token blijft nodig: hij zegt wát je mag. Het lidmaatschap in de
  database zegt voor wélk team. Beide moeten kloppen (rol én relatie, `security.md`).
- Teams beheren bouwen we nu niet. In de PoC komen teams uit de testgegevens, zoals de
  meldingen [P].

### T3 Een melding ligt bij een team, en optioneel bij een consulent [P]

| Optie | Voor | Tegen |
| --- | --- | --- |
| A. Melding krijgt een kolom `team`; `toegewezen_aan` blijft de consulent (voorstel) | Past bij de woordenlijst ("aan een consulent of team toegewezen"); een nog niet verdeelde melding is zichtbaar voor de teamleider; basis voor herverdelen | Een extra regel: een toegewezen consulent moet lid zijn van het team van de melding |
| B. Teamwerkvoorraad afgeleid: alle meldingen toegewezen aan leden van het team | Geen schemawijziging aan `melding` | Een niet-toegewezen melding is voor niemand zichtbaar; bij een consulent in twee teams valt een melding in beide |

- Bij A: de toegang van de consulent verandert niet. Die blijft alleen op toewijzing
  (ADR-0015); lid zijn van het team geeft een consulent geen toegang tot de meldingen van
  collega's.
- [Q] Moet elke melding een team hebben? Voorstel: verplicht voor nieuwe meldingen, maar
  bestaande testgegevens krijgen er via de migratie één [A].

### T4 Wat een teamleider ziet: de werkvoorraad van zijn of haar teams [P]

- Eén nieuwe route, de teamwerkvoorraad: alle niet-afgeronde meldingen van de teams waarvan
  je teamleider bent, toegewezen of niet.
- Per melding dezelfde gegevens als in de werkvoorraad van de consulent (ID, meldingsdatum,
  status, einddatum, termijnstatus, uitleg; R-001 t/m R-004), plus het team en de
  toegewezen consulent als intern ID. Dezelfde sortering (R-003) en dezelfde peildatum
  (ADR-0015).
- Audit zoals bij de consulent: een regel `raadplegen` per getoonde melding, met het doel
  `teamwerkvoorraad bekijken`, in de eigen gemeente.
- Bewust niet nu: één melding inzien en oppakken. Een teamleider behandelt niet en heeft dus
  geen behandelrelatie met de melding; die routes geven een teamleider zonder toewijzing
  daarom nog steeds 404 of 403. Komen er later persoonsgegevens in de melding, dan is
  doelbinding voor de teamleider een nieuwe vraag [Q].

### T5 Rollen tellen op [P]

- Wie `consulent` en `teamleider` is, ziet de eigen werkvoorraad via de bestaande route en de
  teamwerkvoorraad via de nieuwe. De twee lijsten blijven gescheiden.
- Teamleider van meer teams: één lijst over al die teams, met het team per melding. Geen
  team-ID in de URL; welke teams je ziet, volgt alleen uit het token (gebruiker) en de
  database [P].

### T6 Weigeren en randgevallen [P]

| Situatie | Uitkomst |
| --- | --- |
| Zonder token | 401 |
| Zonder rol `teamleider` | 403 |
| Rol `teamleider`, maar van geen enkel team leider | 200 met een lege lijst |
| Teamleider van team X | Ziet niets van team Y |
| Teamleider uit een andere gemeente | Ziet niets; er is geen pad naar die database (ADR-0012) |

- Een lege lijst is geen weigering en geeft dus geen auditregel `raadplegen geweigerd`. Er is
  niets geraadpleegd [P].

### T7 Herverdelen en teruggeven: nog niet [P]

- Het PoC-plan vraagt voor week 3 dat de teamleider het team "ziet", niet dat hij of zij
  verdeelt. Toewijzen, herverdelen en teruggeven (statusmodel S3) blijven [Q] voor na week 4,
  op de lijst van nieuwe ideeën.

## Gevolgen voor de code

- ADR-0020 over autorisatie voor de teamleider (rol plus teamleiderschap uit de database),
  na de besluiten hieronder.
- Migratie 0004: tabellen `team` (id, naam) en `teamlid` (team, gebruiker, rol in het team),
  kolom `team` in `melding` met een verwijzing naar `team`.
- Domein: een pure functie die bepaalt of iemand teamleider is van een team, en de bestaande
  sortering voor de lijst.
- Use case en route voor de teamwerkvoorraad, met de negatieve tests uit `security.md` en T6.
- Keycloak: een teamleider in Heuvelstad erbij, zodat beide gemeenten dezelfde testsituatie
  hebben. In Vlietdorp `tara` als leider van een team met `fatima` en `daan`.
- Werkplek: een teamleider ziet de teamwerkvoorraad in plaats van de melding "nog geen
  werkvoorraad".

## Specificaties en golden cases

Die schrijft alleen een mens. Voorstel voor scenario's in `tests/specificaties/`, ter
inspiratie:

- Een teamleider ziet de meldingen van het team, ook die nog niet zijn toegewezen.
- Een teamleider ziet geen meldingen van een ander team.
- Een teamleider van een andere gemeente ziet niets.
- Een consulent ziet niet de meldingen van een teamgenoot (bestaat al in de kern, nu met
  teams in de testgegevens).

Golden cases lijken hier minder nodig: er zit geen rekenregel in, alleen toegang. Een
voorbeeld met meldingen in twee teams en een teamleider van één ervan kan wel helpen [P].

## Te besluiten

1. T2: lidmaatschap in de gemeentedatabase (voorstel) of in Keycloak-groepen.
2. T3: melding bij een team (voorstel) of de teamwerkvoorraad afleiden uit de toewijzing.
3. T4: de teamleider ziet alleen de lijst, niet één melding inzien of oppakken.
4. T4: het doel `teamwerkvoorraad bekijken` in de audit.
5. T7: herverdelen en teruggeven niet in week 3.

## Open vragen

- [Q] Is er een `I-`bron over teams en werkverdeling?
- [Q] Moet elke melding een team hebben (T3)?
- [Q] Doelbinding voor de teamleider zodra een melding persoonsgegevens bevat (T4).
- [Q] Wie verdeelt, herverdeelt en geeft terug, en wat doet dat met de status (T7,
  statusmodel S3).
