# ADR-0006: Testarchitectuur: drie lagen en screenplay

- Status: besloten
- Datum: 2026-10-15
- Beslisser: Matthijs

## Context

Acceptatietests die knoppen en velden noemen breken bij elke UI-wijziging en laten bedrijfslogica ongemerkt in de frontend sluipen. Bron: Farley en Humble, Continuous Delivery; Kerkvliet, Why Your DSL Needs Two Drivers (2026). [F]

## Besluit

Drie lagen: specificaties in domeintaal (tests/specificaties/), een DSL volgens het screenplay pattern (tests/dsl/) en protocol drivers (tests/drivers/). Geselecteerde kernhandelingen moeten via een browser- en een API-driver werken; dat is een architectuurtest, geen verplichting voor elk scenario. Per niveau een eigen doel: domein- en unittests voor regels en invarianten, API-acceptatietests voor use cases, autorisatie en audit, browser-golden-paths voor gebruikersinteractie, contracttests voor ketenberichten, en securitytests voor tenantgrenzen. Specificaties en golden cases zijn alleen-lezen voor de agent.

## Aanvulling (2026-10-17, Matthijs)

Tools voor de browserdriver en de toegankelijkheidscheck vallen onder dit besluit: `playwright` (de library, niet de testrunner; ADR-0002 noemt Playwright al) en `axe-core` met `@axe-core/playwright`.

Uitwerking browserdriver:

- `tests/drivers/browser/` implementeert dezelfde DSL-poort als de API-driver; de scenario's en stappen blijven gelijk. `DRIVER=browser` kiest de browser, zonder `DRIVER` de API.
- De driver werkt door de werkplek en de BFF heen (ADR-0018), zoekt op rol en toegankelijke naam, en logt in via het echte Keycloak-formulier.
- De omgevingstest draait alle uitgevoerde scenario's twee keer: via de API en via de browser, met de gebouwde werkplek in `vite preview` op `localhost:5173`.
- Aanvulling (2026-10-17, bouwplan teamleider, beslispunt 3): een uitgevoerd scenario waarvoor de werkplek nog geen scherm heeft, staat in `ALLEEN_VIA_DE_API` in `tests/scenarios.ts`, met een reden. De browserrun slaat het over; de API-run voert het uit. `controleer-scenarios.ts` bewaakt dat zo'n scenario uitgevoerd is en een reden heeft. Eerste gebruik: de scenario's waarin een teamleider handelt (besluiten-teamleider T7). Komt het scherm er, dan gaat het scenario uit de lijst.
- Toegankelijkheid: `tests/toegankelijkheid/werkplek.ts` draait axe op elke pagina en toestand van de werkplek (startscherm, ook na een mislukte inlog; werkvoorraad met alle termijnstatussen; een melding, ook na oppakken en als hij niet gevonden wordt), met de regels voor WCAG 2.0, 2.1 en 2.2 op niveau A en AA. Elke overtreding laat de omgevingstest falen. Een automatische check vindt maar een deel van de problemen; handmatig toetsen blijft nodig (PoC-plan). Een tijdelijk te laag contrast op de knop Oppakken liet de check falen terwijl alle functionele tests groen bleven (2026-10-17).
- Aanvulling (2026-10-19): dezelfde browserrun en axe draaien ook tegen het lokale cluster (`scripts/cluster/specificaties.sh`, ADR-0021), achter nginx in plaats van `vite preview`. De scenario's in `ALLEEN_VIA_DE_API` draaien daar niet: de API is van buiten het cluster niet bereikbaar. Ze draaien wel in de omgevingstest.
- Aanvulling (2026-12-05, drift): axe draait ook op het portaal (ADR-0026): `tests/toegankelijkheid/portaal.ts`, op elk scherm en elke toestand, op het formaat van een telefoon en van een laptop, met dezelfde regels voor WCAG A en AA en zonder horizontaal scrollen; elke schending van de CSP faalt ook (LES-0006). De toestanden van de werkplek staan inmiddels per scherm in `tests/toegankelijkheid/werkplek/`. Beide draaien in de omgevingstest en in `pnpm cluster:specificaties`.
- Bewijs dat de tweede driver iets toevoegt: een fout die alleen in de frontend zat (een verkeerd getoonde termijnstatus) liet de browserrun falen terwijl de API-run groen bleef (2026-10-17).

## Aanvulling (2026-12-12, Matthijs): in het cluster een selectie van de scenario's

Akkoord van Matthijs op het voorstel, 2026-12-12. Vervangt de aanvulling van 2026-10-19 hierboven op één punt.

- [F] De omgevingstest blijft elk uitgevoerd scenario twee keer draaien: via de API en via de browser.
- [F] Tegen het cluster draait op een pull request en op `main` niet meer dezelfde browserrun, maar de selectie
  `IN_HET_CLUSTER` uit `tests/scenarios.ts`. Alle scenario's draaien er wekelijks, handmatig, met het label
  `cluster` en als de pull request de uitrol zelf raakt (ADR-0021, aanvulling 2026-12-12). Axe draait er nog
  steeds op elk scherm. Sinds 2026-12-25 op de werkplek alleen op laptopformaat; de omgevingstest doet ook 320 pixels
  (ADR-0021, aanvulling van die datum).
- [P] De keuze: per specificatie het scenario dat door de meeste lagen schrijft die alleen het cluster echt heeft
  (nginx met zijn grens op de body, de BFF achter de proxy, TLS naar postgres, https naar de objectopslag), liefst
  door werkplek en portaal allebei. Een tweede alleen voor een duidelijk ander pad.
- [F] `controleer-scenarios.ts` bewaakt de selectie: elk scenario erin bestaat, is uitgevoerd en loopt via de
  browser (niet in `ALLEEN_VIA_DE_API`), geen scenario staat er dubbel in, en elke specificatie met een scenario
  via de browser heeft er minstens één en hoogstens twee. Een nieuwe specificatie blijft zo niet stil buiten het
  cluster, en de selectie groeit niet ongemerkt terug naar alles. Elke regel heeft een geval in
  `scripts/ci/test-controles.sh`.

## Aanvulling (2026-12-22, Matthijs): de agent schrijft ook specificaties en golden cases

Keuze van Matthijs op 2026-12-22: "Loslaten, met één grens". Vervangt de laatste zin van het besluit hierboven
("Specificaties en golden cases zijn alleen-lezen voor de agent") en de werkwijze in de aanvulling van 2026-10-27.

- [F] Claude Code schrijft en wijzigt specificaties en golden cases zelf, in `tests/specificaties/` en
  `docs/context/*/golden-cases/`. De merge door Matthijs is de goedkeuring; een apart script om goed te keuren is
  niet meer nodig.
- [F] De grens: wijzigt of vervalt een bestaand scenario of een bestaande golden case, dan staat dat met de reden
  bovenaan de pull request. Het gebeurt nooit alleen om een test groen te krijgen.
- [F] `.claude/settings.json` en `.claude/hooks/` blijven alleen-lezen voor de agent.
- [P] Waarom een grens: de specificaties zijn de maatstaf voor code die dezelfde agent schrijft. Past hij een
  scenario stil aan, dan wordt een rode test groen terwijl de fout er nog zit.
- [F] Niets dwingt de grens af: geen hook en geen controle in de pipeline. Ze rust op `CLAUDE.md` en op wie de pull
  request leest. De wijziging zelf staat altijd in de diff.
- Omkeerbaarheid: hoog; de regel en de hook kunnen terug.

## Aanvulling (2026-12-25, een proef met veel gegevens en een storing)

- Status: besloten. Akkoord van Matthijs op 2026-12-24 ("Akkoord op alle voorstellen"; AUD-051).
- [F] De tests draaien met weinig gegevens en een gezonde omgeving. Drie zware bevindingen uit de platformaudit bleven daardoor onopgemerkt
  terwijl alles groen was: AUD-006, AUD-007 en AUD-048.
- Besluit: elke week een proef (`scripts/ci/test-volume.sh`) met twee gemeenten. De ene heeft zestien jaar aan afgeronde zaken en veel open
  werk in één team, de andere bijna niets. De proef toetst wat een gebruiker merkt:
  1. de lijsten komen terug binnen de helft van de tijd waarna de BFF een verzoek afbreekt, met elke zaak die erop hoort en een
     auditregel per zaak;
  2. de vernietigingslijst kiest precies de zaken die voorbij hun bewaartermijn zijn;
  3. valt de database van de ene gemeente weg, dan blijft de API in dienst en werkt de andere door;
  4. een herstel past in het geheugen van de herstelpod en brengt elke tabel terug, en de andere gemeente werkt intussen door.
- [A] De aantallen (16.000 afgeronde zaken per domein, 600 open zaken in één team) zijn een eigen keuze en geen gemeten gemeente. Met een
  ander aantal als argument zoekt het script verder.
- [F] De zaken ontstaan uit de proefzaken van `test-herstel-zaken.sh`, vermenigvuldigd in elke tabel waar ze een rij hebben. Een tabel
  die er met een migratie bij komt, doet dus vanzelf mee, want die test eist er een rij in.
- [F] De eerste keer vond de proef twee lijsten die met de jaren trager worden (AUD-089, LES-0035). Allebei hersteld.
- Niet getoetst: het scherm met zoveel regels (AUD-063), veel gebruikers tegelijk, en een netwerk tussen de API en de database.
- Wanneer hij draait en wat dat kost, staat in ADR-0021.
- Omkeerbaarheid: hoog.

## Aanvulling (2026-12-30, Matthijs): welke scenario's van Jeugd via de browser lopen

- Status: besloten. Keuze van Matthijs op 2026-12-30: "Eén per handeling met een scherm" (#580, punt 2).
- [F] Bij Jeugd liepen vijf scenario's via de browser. Veertien andere sloegen de browserrun over met één reden: de voorgeschiedenis zou de
  job te veel tijd kosten. Nagemeten klopt dat niet: een scenario van Jeugd duurt in CI 1 tot 4 seconden, van een run van ongeveer 12 minuten.
- Besluit: elke handeling met een scherm waar een scenario van Jeugd over gaat, loopt in minstens één scenario over dat scherm. Een tweede
  scenario met dezelfde handeling mag alleen via de API.
- Een scenario slaat de browserrun over om een van drie redenen, en die staat erbij in `ALLEEN_VIA_DE_API`: dezelfde handeling loopt al via de
  browser (met het scenario waarin), het scherm biedt de handeling niet aan, of er is geen scherm.
- [F] Er kwamen acht scenario's bij: de andere ouder heeft bezwaar, een besluit terugsturen, een besluit per post, alsnog kiezen voor het portaal, een
  aanvraag intrekken, een afgekeurde toewijzing opnieuw versturen, een toewijzing zelf afronden, en herverdelen. Lokaal duurt elk ongeveer
  6 seconden.
- Wat een scenario alleen klaarzet (oppakken, de beoordeling, het concept, aanbieden), gaat nog met verzoeken door de BFF. Die schermen toetsen
  axe, de componenttests en het schermenboek.
- [P] Voor een nieuw domein is dit ook de maat. De Wmo en Inkomen zijn er niet op nagelopen.
- [F] Geen controle in de pipeline dwingt dit af: die ziet niet welke handeling een scenario doet. Ze eist wel een reden per scenario.
- Omkeerbaarheid: hoog.

## Aanvulling (2026-10-27, Matthijs): de geselecteerde kernhandelingen

Aanleiding: de drift-check van 2026-10-27 (#134, punt 3) en beslispunt 1 uit `docs/voortgang/review-week-5.md`. Het besluit noemt "geselecteerde kernhandelingen", maar niet welke. Vanaf het melden (R-007 t/m R-021) toetsten alleen integratietests het gedrag, en die schrijft de agent zelf; de waarborg dat de agent de lat niet kan verlagen, gold dus niet voor de walking skeleton.

- [P] De integratietests zijn niet de API-acceptatielaag. Een kernhandeling heeft specificaties in domeintaal, door een mens goedgekeurd.
- [P] De kernhandelingen, in deze volgorde:
  1. Melden in het portaal (stap 1; R-001, R-007, R-008, R-021). Via de API en via het portaal in de browser; daarvoor komt een browserdriver voor het portaal.
  2. Het verslag verstrekken en een correctie (stap 5; R-012, R-014, R-017). Eerst alleen via de API (`ALLEEN_VIA_DE_API`): de werkplek heeft nog geen scherm voor het verslag.
  3. Herverdelen met een reden (stap 3; R-010, R-022). Eerst alleen via de API: de werkplek heeft nog geen scherm voor de teamleider.
- [P] De werkvoorraad en de teamwerkvoorraad (`werkvoorraad.feature`, `teamwerkvoorraad.feature`) blijven kernhandelingen.
- [P] Werkwijze: Claude Code stelt de scenario's voor in `docs/ontwerp/concept-specificaties/`, uit de voorbeelden in `docs/ontwerp/flows-walking-skeleton.md`. Matthijs leest ze na, past ze aan en verplaatst ze naar `tests/specificaties/`; pas dan zijn ze goedgekeurd. De agent schrijft nooit zelf in `tests/specificaties/`.
- [F] Een vaste datum bij het melden vroeg een testklok in de API (raakt ADR-0015). Besloten op 2026-10-28 (optie B, Matthijs): het scenario meldt zonder vaste datum; de vaste datums blijven getoetst in de golden cases, in de unittests. Zie `docs/ontwerp/concept-specificaties/README.md`, "Open voor de bouw". _Aanvulling (2026-11-12, #157): was een [Q]._

## Gevolgen

- Positief: tests overleven UI-wijzigingen; frontendlogica wordt zichtbaar; de agent kan de lat niet verlagen (sinds 2026-12-22 niet meer afgedwongen, zie de aanvulling).
- Negatief: meer opzetwerk aan het begin.
- Omkeerbaarheid: hoog.
