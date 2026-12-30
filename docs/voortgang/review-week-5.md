# Review week 5: wat is bewezen en wat niet

Voorbereiding voor de review van week 5. Stand 2026-10-24, na PR #81 t/m #130. De stand zelf staat
in [week-5.md](week-5.md); hier staat per bewering het bewijs, hoe sterk dat is en hoe je het zelf
nagaat. Daarna wat niet bewezen is en de beslispunten. De sterkte heeft dezelfde betekenis als in
[review-week-4.md](review-week-4.md): **CI**, **eenmalig** of **ingesteld**.

## Wat bewezen is

| #   | Bewering                                                                                       | Bewijs                                                                                                                                                                           | Sterkte               |
| --- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 1   | Elke golden case wordt op zijn verwachte uitkomst getoetst                                     | `voorbeeldcasussen-dekking.test.ts` eist voor elke case in `golden-cases/` een test (#82); 67 cases                                                                              | CI                    |
| 2   | Een inwoner kan melden, krijgt een ontvangstbevestiging en ziet alleen de eigen zaken          | Integratietests (`portaal.integratie.test.ts`); de rooktest van `cluster:op` logt in als `sam` en meldt                                                                          | CI                    |
| 3   | Het portaal is toegankelijk op telefoon en laptop                                              | axe (WCAG A en AA) op elk scherm, zonder horizontaal scrollen, in de jobs `omgeving` en `cluster` (achter nginx)                                                                 | CI (automatisch deel) |
| 4   | Verdelen, herverdelen en overdragen volgen de regels                                           | GC-038 t/m GC-049 als unittests; `verdelen` en `herverdelen` als integratietests                                                                                                 | CI                    |
| 5   | Het verslag gaat pas naar de inwoner als het volledig is en de inwoner instemt met het portaal | GC-054 t/m GC-066; `verstrekken.integratie.test.ts` (422 zonder instemming of zonder volledig verslag)                                                                           | CI                    |
| 6   | Een melder namens ziet het verslag niet                                                        | GC-026 en GC-066                                                                                                                                                                 | CI                    |
| 7   | Documenten blijven bewaard en zijn per gemeente gescheiden                                     | `objectopslag.integratie.test.ts`: Heuvelstad leest en schrijft niet bij Vlietdorp; de app verwijdert geen versie, ook niet met omzeilrecht; standaardtermijn 15 jaar GOVERNANCE | CI                    |
| 8   | Alleen de API komt bij de objectopslag, en alleen met https en een sleutel                     | `controleer-afscherming.sh` in de job `cluster`                                                                                                                                  | CI                    |
| 9   | Na een herstel is een document terug en op te halen                                            | `oefen-herstel.sh` in de job `cluster`                                                                                                                                           | CI                    |
| 10  | De kennisgever ziet alleen wat hij nodig heeft                                                 | Integratietests: als `kennisgever_<gemeente>` leest hij van een bericht alleen wie en wanneer, geen melding, persoon, verslag of audit, en wijzigt hij niets                     | CI                    |
| 11  | De mail zegt niets over de zaak en het adres komt niet in de audit of de log                   | Integratietests (Mailpit) en de omgevingstest ("geen adres in de log")                                                                                                           | CI                    |
| 12  | Mail gaat alleen met TLS, en alleen de kennisgever komt bij Mailpit                            | `controleer-afscherming.sh`                                                                                                                                                      | CI                    |
| 13  | Het cluster komt met alle nieuwe onderdelen op binnen de doeltijd                              | `cluster:op` in 5m37s tot 5m58s in CI (doeltijd 15 minuten)                                                                                                                      | CI                    |
| 14  | Een kwetsbare dependency houdt de merge tegen                                                  | Op 2026-10-24 hielden `pnpm audit` en Trivy multer en undici tegen, op `main` en op elke PR (#130)                                                                               | CI                    |

## Wat niet bewezen is

| #   | Wat                                                                                                    | Waarom het ertoe doet                                                                                                                                                                                                                      | Voorstel                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| A   | Er zijn geen specificaties voor de walking skeleton; de 23 scenario's gaan alleen over de werkvoorraad | ADR-0016 legt het gedrag vast in specificaties die ik niet mag wijzigen. Voor het portaal, het verslag en de documenten toetst nu alleen wat ik zelf schreef (golden cases en tests)                                                       | [P] Specificaties schrijven voor de kern van stap 1, 5 en 6                                                                      |
| B   | De werkplek is niet meegegroeid: alleen W1 en een deel van W2                                          | De consulent kan het verslag, documenten, taken en het contactmoment alleen via de API gebruiken. De lo-fi ontwerpen W3 t/m W8 zijn niet getoetst in een echt scherm                                                                       | [P] Eerst het verslag (W4) en de zaak (W2), met een plan                                                                         |
| C   | Toegankelijkheid is alleen automatisch getoetst                                                        | axe vindt maar een deel van de problemen (ADR-0006)                                                                                                                                                                                        | Handmatig toetsen, of met gebruikers                                                                                             |
| D   | Domeinkeuzes rusten vooral op één gemeente (I-004) en op samenvattingen door Copilot                   | Wat de PoC "laat zien" kan praktijk van één gemeente zijn                                                                                                                                                                                  | Toetsen met het klantpanel (open vragen in de flows)                                                                             |
| E   | GC-025 (melder namens ziet de status) en GC-069 (werkaantekening blijft)                               | Allebei een [Q] over privacy of archief                                                                                                                                                                                                    | Toets door de privacy officer of de archiefcollega                                                                               |
| F   | Geen virusscan op documenten (DOC5, DOC9)                                                              | Een kwaadaardig bestand van of naar de inwoner                                                                                                                                                                                             | [A] Voldoende voor synthetische data; vóór echte gegevens oplossen                                                               |
| G   | Het volume van de objectopslag zit niet in de back-up (DOC8)                                           | Herstel zet alleen de database terug                                                                                                                                                                                                       | Na de PoC, bij echte hosting                                                                                                     |
| H   | Bewaartermijnen buiten de documenten [Q]                                                               | Contactmomenten en meldingen worden nooit verwijderd; de termijn is niet bekend                                                                                                                                                            | Samen met E                                                                                                                      |
| I   | Waarom de verbinding van de kennisgever in kind wegviel [Q]                                            | LES-0012 lost het gevolg op, niet de oorzaak                                                                                                                                                                                               | Kijken als het nog eens gebeurt; de breuk staat nu in de log                                                                     |
| J   | Waarom Fulcio soms het eerste token weigert                                                            | Twee keer faalde `cluster:op` bij het ondertekenen van het eerste image (na #113 en op #131): Fulcio was gezond, maar weigerde het token ("error processing the identity token"). [A] Keycloak was via `keycloak-door` nog niet bereikbaar | #132: begrensd opnieuw proberen en een langere log van Fulcio. Bewezen is het pas als "poging 1 mislukt" in een groene run staat |

Notitie (2026-11-12, #157) bij A: er zijn nu specificaties voor stap 1, 3 en 5:
`tests/specificaties/melden-in-het-portaal.feature` (stap 1), `herverdelen.feature` (stap 3) en
`verslag-en-correctie.feature` (stap 5). Stap 6 (documenten) heeft nog geen specificatie.

Nog open uit week 4: D (TLS tussen BFF en API), E (GitOps vanaf een gedeelde Git-server), F
(Keycloak in productiemodus), H (Node-runtime in distroless), I (andere machines), J (Haven) en K
(het cluster met STRIDE). K weegt zwaarder nu de objectopslag, Mailpit en de kennisgever erbij zijn.

Notitie (2026-12-30, #392 punt 4): H is gebouwd in #364 (`scripts/ci/controleer-node-versie.mjs`; ADR-0022, aanvulling
2026-12-05) en K is gedaan in #368 (`docs/dreigingsmodel/cluster.md`). De stappen onder "Zelf nagaan" zijn van toen: de
testinwoner `sam` bestaat niet meer. Wie nu inlogt, gebruikt `kees`.

## Zelf nagaan (ongeveer 30 minuten)

Vooraf: Docker draait en `pnpm cluster:op` draait niet (poorten 3000 t/m 3002, 5173 en 5174).

1. `pnpm lokaal`. Noteer de wachtwoorden van de testgebruikers.
2. Open `http://localhost:5174` en log in bij Vlietdorp als `sam`. Zet onder Berichten een
   e-mailadres voor de kennisgeving. Meld daarna, en kijk naar de ontvangstbevestiging en "mijn
   zaken".
3. Wacht ongeveer 10 seconden en open Mailpit op `http://127.0.0.1:8025`. De mail zegt niets over
   de zaak; alleen een link naar het portaal.
4. Open `http://localhost:5173` en log in als `fatima`. Je ziet de werkvoorraad en de melding,
   maar geen verslag of documenten: die zijn er alleen via de API (B).
5. Lees één golden case naast de test die hem toetst, bijvoorbeeld GC-054 (verstrekken).
6. Stop met Ctrl+C en ruim op met `pnpm infra:down`.

## Over de werkwijze

- 44 PR's in vijf dagen, waarvan 8 ADR's. Elke ADR is als voorstel gemerged en daarna besloten.
  Ook nu blijft de reviewtijd het grootste risico.
- Op `main` waren sinds 2026-10-20 4 van de 48 runs rood, telkens in een job die op de PR groen
  was:
  - na #124 en #125 de job `cluster` (de kennisgever stopte, LES-0012);
  - na #113 de job `cluster`: Fulcio weigerde het eerste token (J, #132);
  - na #127 vier jobs, door nieuwe adviezen voor multer en undici (#130).
- De omgevingstest faalde in B3a drie keer terwijl de code klopte: integratietests en de axe-run
  deelden de testinwoner Sam (LES-0011). De regel staat nu in `.claude/rules/testen.md`.

## Beslispunten

1. Specificaties voor de walking skeleton (A): wie schrijft ze, en voor welke stappen eerst?
   _Notitie (2026-11-12, #157): voor stap 1, 3 en 5 staan ze er nu (zie de notitie bij A); stap 6
   (documenten) is nog open._
2. Wat is de volgende stap: de werkplek bijbouwen (B), of eerst briefing E voor stap 8 en 9?
3. Wie toetst GC-025, GC-069 en de bewaartermijnen (E, H), en wanneer?
4. K uit week 4 (het cluster met STRIDE, nu met de objectopslag en Mailpit): nu of na de PoC?
5. Het tempo: minder PR's per dag, of een andere manier van reviewen?
