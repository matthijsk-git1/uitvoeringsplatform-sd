# Ketentest melden → verdelen → werkvoorraad: bewijs

- **Datum:** 2026-10-28
- **Plan:** stap 2.1 van het herstel- en bewijsplan (bevinding T-02)
- **Test:** `apps/api/src/wmo-melding/keten-melden-verdelen.integratie.test.ts`
- **Onderzochte commit:** `61271ae3972e32c3fee79a85f964a545fa20932e`, de commit met de test, op `main` = `51bf6e3`.
  Latere commits in deze PR veranderen alleen documentatie.
- **Uitgevoerd:** door Claude Code in een cloudcontainer, met `pnpm controle:omgeving` (Node 24.22.1, Docker 29.9.2
  met de mirror `mirror.gcr.io`; zie `2026-10-28-uitvoerronde.md`). De oorspronkelijke exitcode is bewaard; de
  logs staan buiten de repository.

## Wat de test toetst

Hij draait tegen de echte `AppModule`, Keycloak en de databases van beide gemeenten. De koppeling tussen melden en
verdelen (`verdeelNaOntvangst` in `wmo-melding.module.ts`) wordt niet vervangen.

| Test | Gemeente en regel | Wat hij toetst |
| --- | --- | --- |
| Zonder verdeelregel | Heuvelstad, het standaardteam zonder regel | Lotte meldt: geen toewijzing, geen geschiedenis, geen auditregel van `verdelen`, geen signaal (ADR-0027) |
| Op caseload | Heuvelstad, tijdelijke regel op caseload | Lotte meldt via `POST /portaal/meldingen`: toegewezen aan Iris; een rij in `toewijzing` met regel en versie; de auditregel `toewijzen` van de systeemactor; de melding in `GET /werkvoorraad` van Iris (C-R02) |
| Op wijk | Vlietdorp, tijdelijke regel op wijk | Sam meldt: geen toewijzing; `toewijzen zonder consulent` met reden `wijk onbekend`; een signaal voor het standaardteam; Tara, als teamleider van het team, ziet de melding aan niemand toegewezen in `GET /teamwerkvoorraad` (C-R01, GC-041, T4) |

**Bij de test op wijk:** het signaal wordt in de database gecontroleerd. Lezen via de applicatie is niet gebouwd
(ADR-0027).

## Testisolatie

- **Wat de test tijdelijk toevoegt:** een verdeelregel op het standaardteam, per gemeente, met een versie boven de
  hoogste die er al is. Daarnaast lidmaatschappen van het standaardteam: in Heuvelstad Iris en een synthetische
  tweede consulent, in Vlietdorp Tara als teamleider.
- **Wat er niet onder valt:** een lidmaatschap dat er al was, haalt de test niet weg.
- **Opruimen:** `afterAll` ruimt alles op, ook na een fout, en controleert daarna dat er geen regel of lidmaatschap
  van de run over is. Is er toch iets achtergebleven, dan faalt de test met "Niet opgeruimd". Dat gebeurde niet,
  in geen van beide runs.
- **Voorwaarden, als controle en niet als aanname:**
  - het standaardteam heeft vooraf geen regel;
  - in Heuvelstad is er geen andere consulent in het team;
  - Iris is vandaag niet afwezig.
- **Caseload:** de test geeft de synthetische consulent eerst één open melding meer dan Iris heeft. Dat zijn
  hulpmeldingen, die `afterAll` weer weghaalt. Zo wint Iris volgens C-R02, ook als eerdere runs meldingen voor haar
  achterlieten.
- **Wat blijft staan:** alleen de eigen meldingen van de test, met hun toewijzing en audit. Ze zitten in het
  standaardteam. Na het opruimen heeft dat team geen regel, dus er rekent niemand meer met de caseload van dat team.
  Andere tests verdelen in eigen teams met een achtervoegsel per run (`verdelen.integratie.test.ts`,
  `herverdelen.integratie.test.ts`), of filteren op hun eigen achtervoegsel. De integratiebestanden draaien na
  elkaar (`fileParallelism: false`).

## Uitvoer

| Run | SHA | Exitcode | Duur | Integratietests API | Omgevingsrun als geheel |
| --- | --- | --- | --- | --- | --- |
| Groen | `61271ae` | 0 | 272 s | 17 bestanden en 187 tests geslaagd (op `main`: 16 en 184) | 80 regels "ok", 0 "FOUT" |
| Rood | `61271ae` plus een tijdelijke mutatie (hieronder) | 1 | 187 s | 1 bestand en 2 tests gefaald, 185 geslaagd | 79 "ok", 1 "FOUT": "integratietests API" |

**De mutatie** (niet gecommit, na de run teruggezet; `git status` daarna schoon):

```diff
-          verdeelNaOntvangst(verdelen),
+          async () => {}, // TIJDELIJKE MUTATIE: koppeling melden-verdelen los
```

Alleen in de factory van `MeldingIndienen`; de koppeling van `ContactmomentRegistreren` bleef staan.

**Rood, de twee gefaalde tests:**

- **Heuvelstad, op caseload:** "Lotte meldt: toegewezen aan Iris, …". Verwacht was `toegewezen_aan` gelijk aan het
  ID van Iris; ontvangen werd `null`.
- **Vlietdorp, op wijk:** "Sam meldt: geen toewijzing, toewijzen zonder consulent en een signaal …". Verwacht was
  één rij in `toewijzing` met `wijk onbekend`; ontvangen werd `[]`.
- **Zonder verdeelregel:** bleef groen, zoals verwacht. Zonder regel gebeurt er niets, met of zonder koppeling.
  Deze test legt vast dat dat stil gebeurt; hij kan een losse koppeling niet vangen.

## Wat bewezen is en wat niet

- **Bewezen, op deze SHA:** de koppeling melden → verdelen werkt voor beide gemeenten met hun eigen soort regel.
  De test faalt als die koppeling verdwijnt.
- **Niet bewezen, want het is niet gebouwd of niet besloten:**
  - Een portaalmelding in Vlietdorp automatisch toewijzen. Dat blijft open tot besloten en gebouwd is waar de
    wijkcode vandaan komt (plan 2.2).
  - Het signaal lezen via de applicatie (ADR-0027).
  - Dat een portaalmelding in de demo of het cluster bij iemand terechtkomt (T-26, plan 2.3). Zie hieronder voor de
    demo; het cluster valt er bewust buiten.

## Aanvulling: de demo (plan 2.3, T-26)

Matthijs besloot op 2026-10-28 dat de demo van `pnpm lokaal` een teamleider en een verdeelregel op het standaardteam
krijgt (`besluiten-briefing-c.md`, punt 14). De uitvoering staat in `scripts/lokaal.sh`, commit `91687e4`.

- **De ketentest met demogegevens:** de tests op caseload en op wijk zetten hun eigen regel met een hogere versie.
  Daardoor werken ze ook als er al een demoregel staat. Alleen de test zonder regel vraagt een omgeving zonder
  demogegevens, en die zegt dat in zijn foutmelding.
- **`pnpm controle:omgeving` op `91687e4`** (zonder demogegevens, zoals in CI): exitcode 0, 241 s, 80 regels "ok",
  0 "FOUT"; integratietests van de API 17 bestanden en 187 tests geslaagd.
- **`pnpm lokaal`, twee keer gestart op `91687e4`.** Na beide starts staat op het standaardteam precies dit, uitgelezen
  als databasebeheerder in de postgres-container:

  | Gemeente | Regel | Leden |
  | --- | --- | --- |
  | Vlietdorp | `demo-standaard`, versie 1, op wijk | één teamleider (Tara) |
  | Heuvelstad | `demo-standaard`, versie 1, op caseload | een teamleider (Hanna) en een consulent (Iris) |

  De tweede start gaf exact dezelfde rijen; er is niets dubbel neergezet. Na de tweede start kwamen API, beide BFF's,
  werkplek, portaal en kennisgever op. Daarna zijn de processen gestopt en is de infra weggegooid
  (`pnpm infra:down`).
- **Niet uitgevoerd:** een melding via het portaal in de draaiende demo. Daarvoor is een inlog nodig met de
  wachtwoorden uit de terminal. Dat het gedrag met deze inrichting werkt, toont de ketentest; de demo levert alleen
  dezelfde inrichting.
