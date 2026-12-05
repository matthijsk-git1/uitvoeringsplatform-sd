# Teamleider en team: voorstel en besluiten

Besluiten over wat een team is en wat een teamleider ziet, nodig voor week 3 van het PoC-plan
("autorisatie op toewijzing: alleen eigen meldingen, teamleider ziet het team").

- v1 (2026-10-17): voorstel T1 t/m T7.
- Beoordeling (2026-10-17): Matthijs liet v1 beoordelen door Claude chat. Die stelde vier
  aanscherpingen voor: een rol per team (T1), een verplicht team en de term "ligt bij" (T3),
  de regel bij vertrek uit een team (T3), en elke weigering op een melding als 404 met een
  auditregel (T4). Daarbij kwamen de scenario's in `tests/specificaties/teamwerkvoorraad.feature`.
- v2 (2026-10-17, dit document): T1 t/m T7 besloten door Matthijs, met de aanscherpingen.
  Uitgewerkt in ADR-0020 (voorgesteld) en in `woordenlijst.md`. Nog niets gebouwd.

## Wat de bronnen zeggen

- De Wmo legt de plicht tot onderzoek bij het college (B-001, art. 2.3.2 lid 1) [F]. Hoe een
  gemeente dat werk organiseert, in teams of anders, regelt de wet niet [A]: geen bron in het
  register zegt er iets over, en de beoordeling vond er ook geen. Het teammodel is daarom een
  eigen productregel [P] (ADR-0013).
- I-001 t/m I-005 gaan over termijnen, fasen en binnenkomst van een melding, niet over teams
  of werkverdeling [F].
- Wel relevant voor de grenzen van wat een teamleider ziet (alle uit de beoordeling; nog niet
  zelf nagelezen, zie het bronregister):
  - Het college mag persoonsgegevens van de cliënt verwerken voor zover dat nodig is voor
    onder meer het onderzoek (B-001, art. 5.1.1 lid 1) [Q: nalezen, ook of de tekst per
    2027 wijzigt].
  - Minimale gegevensverwerking en privacy by default: standaard alleen wat per doel nodig is
    (B-020, AVG art. 5 lid 1 onder c, art. 25 lid 2) [Q: nalezen].
  - Een betrokkene heeft recht op de data en de doelen van raadplegingen van zijn gegevens
    (B-019, HvJ EU C-579/21) [Q: nalezen]. Een auditregel per melding met doel en tijdstip
    maakt dat antwoord mogelijk.
  - Mandaat, de bevoegdheid om namens het college te besluiten, is iets anders dan
    toewijzing (B-007, Awb art. 10:1) [Q: nalezen].
  - Stand 2026-12-05: alle vier nagelezen (bronregister). Art. 5.1.1 lid 1 op 2026-10-20; per 2027 verandert alleen
    lid 5 onder b (`wetswijzigingen-2027-01-01.md`). B-020 art. 5 lid 1 onder c en 25 lid 2, B-019 dictum 1 en 2 en
    Awb art. 10:1 op 2026-12-05. De omschrijvingen hierboven kloppen.
- Wat al vastligt: toegang tot een melding vereist de rol `consulent` én de toewijzing,
  weigeren geeft 404 met een auditregel in de eigen gemeente (ADR-0015); autorisatie op rol,
  relatie en doel, nooit op rol alleen (`security.md`).

## Besluiten

### T1 Een team hoort bij één gemeente; lidmaatschap heeft een rol in het team [P]

- Een team heeft een ID en een naam. Een lidmaatschap koppelt een medewerker aan een team, met
  een rol in dat team: `consulent` of `teamleider`.
- Iemand kan in hetzelfde team beide rollen hebben, en lid zijn van meer teams. Zo kan een
  teamleider die ook consulent is, een melding van het eigen team behandelen.
- Een team hoort bij precies één gemeente en staat in de database van die gemeente. Werkt een
  medewerker voor meer gemeenten (bijvoorbeeld bij regionale uitvoering), dan heeft die per
  gemeente een eigen account en eigen lidmaatschappen. Er komt nooit een team over gemeenten
  heen [P].
- De rol in het team staat los van de rol in het token. De rol in het token zegt wat je in
  deze gemeente mag doen; de rol in het team zegt voor welk team (T5).

### T2 Lidmaatschap staat in de gemeentedatabase [P]

- Tabellen voor team en lidmaatschap in de database van de gemeente, niet in Keycloak-groepen.
  Een wijziging of intrekking werkt direct, en de gegevens zijn per gemeente gescheiden zoals
  de meldingen (ADR-0003).
- De medewerker wordt aangeduid met het interne ID uit het token (`sub` van de realm van de
  gemeente), net als bij `toegewezen_aan`. Nooit de gebruikersnaam [P].
- Teams beheren bouwen we nu niet; in de PoC komen teams uit de testgegevens. Komt er beheer,
  dan is een wijziging van een lidmaatschap een wijziging van toegangsrechten en komt die in de
  audittrail [P].

### T3 Een melding ligt bij precies één team [P]

- Elke melding ligt bij een team. Dat is verplicht en wordt in de database afgedwongen. Een
  melding zonder team zou niemand zien, terwijl de onderzoekstermijn doorloopt (B-001,
  art. 2.3.2 lid 1) [F].
- De term is "ligt bij", niet "toegewezen aan". Toewijzing blijft de koppeling aan één
  consulent en de grondslag voor toegang (woordenlijst, ADR-0015). Dat een melding bij een team
  ligt, geeft de leden van dat team geen toegang.
- De toewijzing aan een consulent blijft optioneel. Een toegewezen consulent moet lid zijn van
  het team waar de melding ligt. Dat geldt op het moment van toewijzen. Verlaat de consulent
  later het team, dan blijft de toewijzing staan, en ziet de teamleider van dat team de melding
  nog steeds; zo loopt het onderzoek door. Een toewijzing intrekken is een aparte handeling
  (T7).
- Zo volgt het zicht van de teamleider het werk, niet de persoon. Komt een consulent in een
  ander team, dan neemt hij zijn oude meldingen niet mee naar het zicht van de nieuwe
  teamleider.
- Toewijzen bouwen we nu niet (T7). De regel geldt in de PoC daarom voor de testgegevens en de
  migratie.
- Bestaande meldingen gaan bij de migratie naar een standaardteam per gemeente. De bestaande
  stappen in `werkvoorraad.feature`, die geen team noemen, zetten een melding in dat
  standaardteam; de goedgekeurde specificatie hoeft niet te veranderen.

### T4 Een teamleider ziet de lijst, niet één melding [P]

- Eén nieuwe route, de teamwerkvoorraad: alle niet-afgeronde meldingen die liggen bij een team
  waarvan je teamleider bent, toegewezen of niet.
- Per melding dezelfde gegevens als in de werkvoorraad van de consulent (ID, meldingsdatum,
  status, einddatum, termijnstatus, uitleg; R-001 t/m R-004), plus het team en de toegewezen
  consulent als intern ID. Dezelfde sortering (R-003) en peildatum (ADR-0015).
- De velden van de teamlijst liggen vast als lijst. Een test faalt zodra er een veld bij komt,
  zodat er niet ongemerkt persoonsgegevens in komen [P].
- Audit: een regel `raadplegen` per getoonde melding, met doel `teamwerkvoorraad bekijken`, in
  de eigen gemeente. (Sinds ADR-0024 `termijnen bewaken`, R-005.)
- Een teamleider kan een melding niet inzien en niet oppakken. Een teamleider behandelt niet
  en heeft geen behandelrelatie met de melding. Termijnbewaking vraagt de termijn, niet de
  inhoud.
- **Elke weigering op een melding is 404 met een auditregel**, wat de reden ook is: onbekend,
  andere gemeente, niet toegewezen, of een verkeerde rol. Nu geeft een verkeerde rol op die
  routes 403 zonder auditregel. Dat wijzigt ADR-0015 en wordt vastgelegd in ADR-0020. Zo kan
  een latere extra controle het verschil tussen "bestaat niet" en "mag niet" niet alsnog
  laten uitlekken.
- Zonder geldig token blijft het 401; dan is er geen actor om vast te leggen.

### T5 Rollen tellen op; teamleiderschap geldt per team [P]

- Wie `consulent` en `teamleider` is, ziet de eigen werkvoorraad via de bestaande route en de
  teamwerkvoorraad via de nieuwe. De twee lijsten blijven gescheiden. Via de consulentroute zie
  je alleen je eigen toewijzingen, ook als je een melding net in de teamlijst zag.
- De teamwerkvoorraad vereist de rol `teamleider` in het token én een lidmaatschap met de rol
  `teamleider` in dát team. Lid zijn van een team met een andere rol is niet genoeg.
- Teamleider van meer teams: één lijst over al die teams, met het team per melding. Geen
  team-ID in de URL. Komt er later een filter per team, dan neemt de server altijd de
  doorsnede met je eigen teams.

### T6 Weigeren en randgevallen [P]

| Situatie | Uitkomst |
| --- | --- |
| Zonder token, verlopen token, of een token dat niet klopt (ook een gemanipuleerde gemeente) | 401 |
| Teamwerkvoorraad zonder rol `teamleider` | 403 |
| Rol `teamleider`, maar van geen enkel team teamleider | 200 met een lege lijst, geen auditregel |
| Teamleider van team X | Ziet niets van team Y |
| Teamleider uit een andere gemeente, in de teamwerkvoorraad | Ziet niets; er is geen pad naar die database (ADR-0012) |
| Teamleider die één melding probeert in te zien of op te pakken | 404, auditregel `raadplegen geweigerd` of `oppakken geweigerd` in de eigen gemeente |
| Poging op een melding van een andere gemeente | 404, auditregel in de eigen gemeente, niets in de andere |

- Een lege lijst is geen weigering: er is niets geraadpleegd, dus geen auditregel.
- 403 op de teamwerkvoorraad verraadt niets over een melding; daar blijft het bij 403 [P].

### T7 Toewijzen, herverdelen en teruggeven: later [P]

- Het PoC-plan vraagt voor week 3 dat de teamleider het team ziet, niet dat die verdeelt.
  Toewijzen, herverdelen en teruggeven (statusmodel S3) staan op de lijst voor na week 4.
- Houd werkverdeling en mandaat later uit elkaar: wie onderzoekt (toewijzing) en wie mag
  besluiten (mandaat, B-007 art. 10:1) zijn twee verschillende relaties. Een team regelt geen
  van beide.
- In week 3 komt er geen scherm voor de teamleider in de werkplek; het bewijs zit in de API en
  de tests.

## Gevolgen voor de code

- ADR-0020 (voorgesteld): teams in de gemeentedatabase, melding ligt bij een team,
  teamwerkvoorraad, en elke weigering op een melding 404 met auditregel.
- Migratie 0004: tabellen `team` en `teamlid` (team, medewerker, rol in het team), een
  standaardteam per gemeente, en kolom `team` in `melding`, verplicht, met een verwijzing naar
  `team`. Bestaande meldingen gaan naar het standaardteam.
- Domein: een pure functie die bepaalt of iemand teamleider is van een team; de bestaande
  termijnregels en sortering voor de lijst.
- Use case en route voor de teamwerkvoorraad, met audit per melding en een vaste veldenlijst.
- Meldingroutes: de rolcontrole verhuist van de rollenguard naar de use case, zodat een
  verkeerde rol 404 met auditregel geeft. De drie integratietests "verkeerde rol: 403" worden
  404 met auditregel.
- Keycloak: teamleider `hanna` in Heuvelstad. Tara, Fatima, Daan en Iris blijven.
- Testgegevens en stappen: teams, lidmaatschappen en "ligt bij" volgens
  `teamwerkvoorraad.feature`; de bestaande stappen gebruiken het standaardteam.
- Negatieve tests op de nieuwe route volgens T6, ook verlopen token en gemanipuleerde gemeente.
- Dreigingsmodel: deze route en het teammodel erin opnemen.

## Specificaties

- `tests/specificaties/teamwerkvoorraad.feature`: 18 scenario's, toegevoegd door Matthijs.
  Alle 18 staan uitgesteld in `tests/scenarios.ts` tot teams gebouwd zijn.
- De twee scenario's met de tag `@alleen-als-toewijzing-blijft-na-vertrek` passen bij het
  besluit in T3.
- De kop van het bestand zegt nog "CONCEPT" en de tag `@concept` staat er nog. Alleen een mens
  past dat aan, bij goedkeuring.

## Besluitenlog

Genomen op 2026-10-17 door Matthijs: v1 met de aanscherpingen uit de beoordeling.

1. T1: rol per team; beide rollen in één team mag.
2. T2: lidmaatschap in de gemeentedatabase, gekoppeld aan het interne ID uit het token.
3. T3: verplicht team per melding, de term "ligt bij", en de lidmaatschapsregel alleen bij
   toewijzen; een toewijzing blijft staan na vertrek uit het team.
4. T4: de teamleider ziet alleen de lijst; elke weigering op een melding is 404 met een
   auditregel, ook bij een verkeerde rol.
5. T4: het doel `teamwerkvoorraad bekijken` in de audit.
6. T7: toewijzen, herverdelen en teruggeven later; in week 3 geen scherm in de werkplek.

## Open vragen

- [Q] Is er een `I-`bron over teams en werkverdeling?
- [Q] Hoe krijgt een nieuwe melding bij binnenkomst een team? Na de PoC.
- [Q] Doelbinding als een teamleider toch één melding wil inzien, zodra een melding
  persoonsgegevens bevat. Het basisdocument noemt fiattering bij afwijken; of dat genoeg is,
  is open. De rol teamleider hoort dan in een DPIA (B-020, art. 35 lid 3 onder b; nalezen).
- [F] De tekst van art. 5.1.1 Wmo 2015 na 2026 nalezen voordat er een regel op rust. Gedaan 2026-12-05: alleen lid 5
  onder b verandert (`wetswijzigingen-2027-01-01.md`). Was een [Q].
- [Q] Wordt de toegewezen consulent in de teamlijst later een naam? Dat is een persoonsgegeven
  van de medewerker.
- [Q] Een doel per route nu; later doelen uit één lijst die aansluit op het
  verwerkingsregister (B-020, art. 30 lid 1 onder b; nalezen).
- [Q] Hoe een echte melding bij registratie een ID krijgt (voorstel: UUID). In de tests zijn
  ID's al uniek per scenario en bestaat een melding maar in één gemeente.
