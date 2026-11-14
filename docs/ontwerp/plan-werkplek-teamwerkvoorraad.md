# Plan: de teamwerkvoorraad (T1) in de werkplek

- Datum: 2026-11-14
- **Status: voorstel.** Hoort bij `plan-van-aanpak-werkplek-acht-schermen.md` (spoor T).
- Onderzochte commit: `c4eb32d` (`main`)

## Wat er al ligt

Alles [F], nagelezen in de genoemde bestanden.

- `GET /teamwerkvoorraad` (`werkvoorraad.controller.ts`, `teamwerkvoorraad-bekijken.ts`): de niet-afgeronde
  meldingen van de teams waarvan je teamleider bent, toegewezen of niet, gesorteerd volgens R-003, optioneel met
  `?peildatum=`. Zonder rol teamleider 403; zonder team een lege lijst zonder auditregel (T6).
- Negen vaste velden per regel (`TEAMWERKVOORRAAD_VELDEN`, T4): `id`, `meldingsdatum`, `status`, `einddatum`,
  `termijnstatus`, `resterendeDagen`, `uitleg`, `team`, `toegewezenAan` (intern ID of leeg). Een test faalt als
  er een veld bij komt.
- Audit: één regel `raadplegen` per getoonde melding, doel `termijnen bewaken` (ADR-0024, R-005).
- Een teamleider kan een melding niet inzien en niet oppakken: 404 met een auditregel (T4, ADR-0020).
- De werkplek toont een teamleider nu één zin: er is nog geen werkvoorraad. `GET /auth/ik` geeft de rollen.
- `teamwerkvoorraad.feature` heeft 18 scenario's; 12 staan in `ALLEEN_VIA_DE_API` met `TEAMLEIDER_ZONDER_SCHERM`,
  net als het Vlietdorp-scenario uit `melden-in-het-portaal.feature`. De browserdriver gooit een fout in
  `teamwerkvoorraad()`.

## Wat we bouwen

**Het scherm, op `/team`.** Eén verzoek, `GET /teamwerkvoorraad`. Een tabel met de negen velden:

| Kolom | Uit |
| --- | --- |
| Melding | `id`, als tekst. Geen link: de teamleider opent geen melding (T4) |
| Meldingsdatum, Status, Einde onderzoek | `meldingsdatum`, `status`, `einddatum` |
| Termijn | `termijnstatus`, `resterendeDagen` en `uitleg`, met dezelfde bouwsteen als de werkvoorraad |
| Team | `team` |
| Toegewezen | "toegewezen" of "niet toegewezen", uit `toegewezenAan` |

- **Doelbalk:** "Doel: termijnen bewaken", met de zin dat de teamleider de termijn en de status ziet, niet de
  inhoud (T4). Vaste tekst [A], zoals besloten voor de andere schermen.
- **Leeg:** "Er liggen geen meldingen bij jouw teams."
- **Wisselen tussen de lijsten (T5).** De kop toont "Mijn werkvoorraad" bij de rol consulent en
  "Teamwerkvoorraad" bij de rol teamleider. Wie beide heeft, ziet beide links. De rollen bepalen alleen wat de
  kop toont; de server beslist per route.
- **Het startscherm (`/`):** met de rol consulent de eigen werkvoorraad, met alleen de rol teamleider de
  teamwerkvoorraad [P]. Zie de [Q] in het plan van aanpak.
- **Een melding openen via het adres.** `/meldingen/:id` vraagt de zaak op voor elke ingelogde medewerker. De API
  weigert een teamleider met 404 en een auditregel; het scherm toont "niet gevonden", zoals bij een collega.

Het scherm rekent niets uit en sorteert niet: de volgorde komt uit de API.

## Wat erbuiten blijft

| Op de lo-fi (T1) | Waarom nu niet |
| --- | --- |
| De tellers bovenaan (open, niet toegewezen, let op, verstreken) | Geen veld in de API; tellen in de frontend is rekenwerk in de frontend. [Q] in de lo-fi of een teller een raadpleging is |
| "Toegewezen aan" als ID of naam | Een intern ID zegt de teamleider niets; een naam is een [Q] in de lo-fi en komt terug bij de route met de leden van een team (T2). Tot dan alleen toegewezen of niet [P] |
| De kolom "Actie" (toewijzen, herverdelen) | T2, eigen plan |
| "Toewijzen en herverdelen" in de kop | T2 |
| T1 groot (belasting per consulent, selecteren) | Geen route |

## De scenario's naar de browser

Twaalf van de dertien gaan naar de browser.

| Scenario | Driver |
| --- | --- |
| De acht scenario's die de lijst bekijken (eigen team, ander team, lid van een ander team, volgorde, signaal, audit, zonder team, andere gemeente) | `teamwerkvoorraad` |
| Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten | `teamwerkvoorraad` |
| In Vlietdorp komt een melding zonder bekende wijk bij het team, niet bij een consulent | `teamwerkvoorraad` |
| Een teamleider van een andere gemeente kan een melding niet bekijken; een teamleider kan een melding van het eigen team niet inzien | `bekijkMelding`, via het adres van de zaak [P] |
| Een teamleider kan een melding niet oppakken | **blijft alleen via de API** |

- **Oppakken blijft achter.** De teamwerkvoorraad biedt geen knop "Oppakken", en de stap eist de auditregel van
  de geweigerde poging. Nieuwe reden: "de teamwerkvoorraad biedt de teamleider geen oppakken; de weigering van de
  API toetst alleen de API-run".
- **Bekijken via het adres [P].** De lijst biedt geen link, maar het adres van een zaak is een echte weg de
  werkplek in, en de scenario's van de consulent ("kan een melding van een teamgenoot niet inzien") lopen nu al
  zo door de browser. Vind je dat dit onder "het scherm biedt het niet aan" valt, dan blijven deze twee ook
  achter, met dezelfde reden.

## Stappen

Eén PR (T1), tests eerst: componenttests met de nep-BFF (lijst, leeg, beide rollen, alleen teamleider), het
scherm in de axe-run, de afbeeldingen in het schermenboek, de driver, en de twaalf scenario's uit
`ALLEEN_VIA_DE_API`. `TEAMLEIDER_ZONDER_SCHERM` blijft bestaan voor de zes scenario's van
`herverdelen.feature`. De rij T1 in `lofi-walking-skeleton.md` krijgt de afwijkingen.

## Open punten

- [Q] Welke lijst is het startscherm bij beide rollen (plan van aanpak)?
- [P] Bekijken via het adres telt als handeling van de werkplek (hierboven).
