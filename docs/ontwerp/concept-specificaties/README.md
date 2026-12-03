# Concept-specificaties voor de kernhandelingen

Concepten van Claude Code (2026-10-27) voor de drie kernhandelingen uit ADR-0006 (aanvulling
2026-10-27), gemaakt van de voorbeelden in `../flows-walking-skeleton.md`. Concepten staan hier en niet in
`tests/specificaties/`: die map is alleen-lezen voor Claude Code, zodat de agent de lat niet kan
verlagen (ADR-0006). Cucumber leest deze map niet.

**Stand 2026-10-28:** alle drie goedgekeurd door Matthijs en door hem verplaatst naar `tests/specificaties/`
(herstelplan 3.2). De keuzes staan in het herstelplan. In `tests/scenarios.ts` zijn ze uitgesteld tot ze in 3.3
gebouwd zijn. Deze map is nu leeg op deze README na; die blijft staan voor de afspraken hieronder en voor de
volgende concepten.

| Bestand (nu in `tests/specificaties/`) | Kernhandeling | Regels | Eerst via |
| --- | --- | --- | --- |
| `melden-in-het-portaal.feature` | Melden in het portaal (stap 1), en het verdelen daarna (stap 3) | R-001, R-007, R-008, R-009, R-021 | API en browser (portaal); het verdelen eerst alleen via de API |
| `verslag-en-correctie.feature` | Het verslag verstrekken en een correctie (stap 5) | R-012, R-014, R-017 | API |
| `herverdelen.feature` | Herverdelen met een reden (stap 3) | R-010, R-022 | API |

**Stand 2026-11-14:** drie nieuwe concepten in deze map. Documenten en contactmoment zijn goedgekeurd door Matthijs
(2026-11-14, "Alles akkoord en doen"), met het voorstel om scenario 5 tot en met 7 van het contactmoment alleen via
de API te draaien; ze wachten op het verplaatsen naar `tests/specificaties/`, dat doet Matthijs (het pad is
alleen-lezen voor Claude Code). Overdragen is een concept ter goedkeuring.

**Stand 2026-11-23:** documenten en contactmoment door Matthijs verplaatst naar `tests/specificaties/`. In
`tests/scenarios.ts` zijn ze uitgesteld tot D2 en C2 ze bouwen. Overdragen staat nog hier.

**Stand 2026-12-03:** D2 en C2 zijn gebouwd. De scenario's van documenten staan sinds #292 (D2) in `UITGEVOERD`,
die van het contactmoment sinds #303 (C2); `UITGESTELD` in `tests/scenarios.ts` is leeg. Wat niet via de browser
kan, staat met een reden in `ALLEEN_VIA_DE_API`. Overdragen staat nog hier, als concept.

| Bestand | Handeling | Regels | Stand |
| --- | --- | --- | --- |
| `documenten.feature` | Documenten bij een melding (D1, stap 6) | R-005, R-018, R-020 | Goedgekeurd 2026-11-14; in `tests/specificaties/` sinds 2026-11-23; uitgevoerd sinds #292 (D2) |
| `contactmoment.feature` | Contactmoment vastleggen en registreren als melding (C1) | R-005, R-019 | Goedgekeurd 2026-11-14; in `tests/specificaties/` sinds 2026-11-23; uitgevoerd sinds #303 (C2) |
| `overdragen.feature` (in deze map) | Werk overdragen (T3) | R-001, R-005, R-010, R-022, C-R06 | Concept, ter goedkeuring |

## Overnemen

1. Matthijs leest elk scenario na: klopt het gedrag, ontbreekt er iets, staat er iets dat niet hoort?
   Een scenario mag eruit of erbij; dit is een voorstel.
2. Hij verplaatst het bestand naar `tests/specificaties/` en vervangt de kopregel "CONCEPT ..." door
   "Goedgekeurd door Matthijs, <datum>".
3. Claude Code zet de scenario's in `tests/scenarios.ts` (uitgevoerd of uitgesteld, met reden) en bouwt
   de DSL, de drivers en de stappen. Wat nog niet via de browser kan, komt in `ALLEEN_VIA_DE_API`.

## Gebruikte testgebruikers

Alleen gebruikers die al in de realms staan (`infra/keycloak/realms/`): Sam, Noor en Lotte (inwoners),
Fatima, Daan en Iris (consulenten), Tara (teamleider). Noor stemt nooit in met berichten via het portaal;
andere tests rekenen daarop (LES-0011). Het scenario zonder instemming gebruikt daarom Noor.

## Open voor de bouw

- **Een vaste datum bij het melden: besloten, B (Matthijs, 2026-10-28).** Het scenario hieronder staat nu in het
  concept; A komt pas terug als een scenario echt een vaste dag nodig heeft.
  Wat er speelde: het eerste scenario van `melden-in-het-portaal.feature` meldde eerst
  op zaterdag 7 november 2026 (voorbeeld 11). De API leest bij het melden de echte klok (`klok.ts`,
  ADR-0015); een test kan het tijdstip niet kiezen. Twee wegen:
  - A. Een testklok in de API, alleen aan in de testomgeving. Raakt ADR-0015 en het dreigingsmodel:
    in productie mag het tijdstip van een melding nooit van buiten te zetten zijn. Vraagt een ADR.
  - B. Het scenario zonder vaste datum: de bevestiging noemt als meldingsdatum de dag van vandaag,
    en een uiterste datum van het onderzoek en van het plan die bij die meldingsdatum horen. De vaste
    datums blijven getoetst in de golden cases (GC-001 t/m GC-003, GC-027 t/m GC-032), in de unittests.
  Advies: B nu, A pas als een scenario echt een vaste dag nodig heeft. Dan wordt het eerste scenario:

  ```gherkin
  Scenario: De bevestiging noemt de uiterste datums en de cliëntondersteuning
    Als "Sam" zich meldt voor zichzelf
    Dan noemt de ontvangstbevestiging vandaag als meldingsdatum
    En noemt de bevestiging de uiterste datum van het onderzoek bij die meldingsdatum
    En noemt de bevestiging tot wanneer een persoonlijk plan in elk geval kan
    En noemt de bevestiging de gratis cliëntondersteuning, ook voor de mantelzorger
  ```

- **Een browserdriver voor het portaal.** `tests/drivers/browser/` werkt nu alleen door de werkplek.
  Melden is de eerste kernhandeling via het portaal; de driver logt in als inwoner via de BFF van het
  portaal en zoekt op rol en toegankelijke naam. Playwright staat er al (ADR-0006); geen nieuwe
  dependency.
- **Twee rollen in één scenario.** In `verslag-en-correctie.feature` handelen een consulent (werkplek)
  en een inwoner (portaal). Zolang de werkplek geen scherm voor het verslag heeft, draait het hele
  bestand via de API.
