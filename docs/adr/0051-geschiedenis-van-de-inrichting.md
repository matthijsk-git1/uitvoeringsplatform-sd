# ADR-0051: De inrichting van een gemeente heeft een geschiedenis

- Status: besloten
- Datum: 2026-12-24
- Beslisser: Matthijs (akkoord 2026-12-24 op het voorstel "inrichting met geschiedenis", AUD-015 en AUD-016)

## Context

- [F] De inrichting van een gemeente staat in haar database: toets en ondertekening (`gemeente_instelling`), voorzieningen, producten,
  aanbieders, bewaartermijnen en verdeelregels. Alleen de beheerrol van de database kan die wijzigen.
- [F] Een wijziging werkt direct door in lopende zaken en liet geen spoor na. Nagespeeld bij de audit: vijf wijzigingen, nul auditregels.
- [F] Teams, lidmaatschappen en medewerkers hebben al een geschiedenis, geschreven door een trigger (ADR-0035).
- De verwerkingsverantwoordelijke moet kunnen aantonen dat hij de beginselen naleeft (B-020 art. 5 lid 2 en art. 24 lid 1) [F]. Hoe dat in een
  systeem moet, zegt de AVG niet. Dat elke wijziging een spoor nalaat, is een eigen productregel [P].

## Opties

### Optie A: een trigger en één tabel, met de rij ervoor en erna

- Voor: elk pad laat een spoor na, ook een script. Een nieuwe tabel met inrichting vraagt alleen drie triggers.
- Tegen: de waarden staan als jsonb, dus zonder types.

### Optie B: per tabel een eigen geschiedenis, zoals bij teams

- Voor: getypte kolommen.
- Tegen: acht tabellen erbij, en elke kolom staat voortaan op twee plekken.

### Optie C: vastleggen in een use case

- Tegen: er is nog geen beheerscherm, en de beheerrol gaat buiten de toepassing om (LES-0009).

## Besluit

Optie A, met migratie 0065.

- `inrichting_geschiedenis` groeit alleen. Per wijziging: wie, wanneer, welke tabel, welke rij, en de waarden ervoor en erna.
- Elke wijziging geeft ook een auditregel, met alleen de tabel en de sleutel, en het nieuwe doel `inrichting beheren` (R-005). Dat doel hoort nu
  alleen bij de beheerrol van de database. Een rol voor een beheerscherm hoort bij AUD-014.
- De functies werken zoals die van ADR-0035: de trigger toetst wie wijzigt, een aparte functie van de beheerrol schrijft. Geen andere rol heeft
  rechten op de geschiedenis of op die functie.
- Rijen van vóór de migratie krijgen één regel `beginstand`, zonder tijdstip of naam, en zonder auditregel.
- Een herstel schrijft zelf niets in de geschiedenis: die staat er daarna zoals in de back-up. De auditregels van na de back-up blijven (R-050).
- Een nieuwe tabel met inrichting krijgt in haar eigen migratie dezelfde drie triggers, en een regel in `GEEN_ZAAK`
  (`apps/api/src/archief/adapters/database/bewaring-opslag.ts`).

## Gevolgen

- Positief: achteraf is te zien wie een instelling wijzigde, wanneer, en wat er eerst stond.
- Negatief: `scripts/lokaal.sh` en de testdrivers zetten bij elke start verdeelregels neer. Die geven nu ook regels in de geschiedenis en de audit.
- Negatief: na een herstel zijn de waarden van een wijziging van na de back-up weg. Alleen de auditregel zegt nog dat ze er was.
- Dit houdt niets tegen: een wijziging werkt nog steeds direct door. Een aangeboden besluit is bewaakt in ADR-0037, aanvulling
  2026-12-24 (AUD-016).
- Geen ingangsdatum en geen goedkeuring door een tweede persoon; die horen bij het beheerscherm (AUD-014). Een andere bewaartermijn verschuift
  nog steeds de vroegste dag van bestaande zaken (ADR-0040).
- [A] De beheerrol is eigenaar van de tabellen en kan een trigger uitzetten (M6 in `docs/dreigingsmodel/werkvoorraad.md`).
- [Q] Hoelang de geschiedenis bewaard blijft: archivaris, samen met die van teams (BE-A5 in `docs/dreigingsmodel/beheer.md`).
- [Q] De grondslag van het doel `inrichting beheren`: privacy officer, met BE-A2.
- Omkeerbaarheid: hoog. Down haalt de triggers en de geschiedenis weg; de stand en de auditregels blijven.

## Aanvulling (2026-12-25): de beheerder wijzigt één onderdeel zelf (AUD-017)

- De beheerder kiest welk team nieuwe zaken krijgt (ADR-0035, aanvulling van dezelfde dag; akkoord van Matthijs op 2026-12-24). Daarmee hoort het
  doel `inrichting beheren` ook bij de rol `beheerder`, en alleen voor die keuze.
- `teambeheer_<gemeente>` mag de schrijffunctie van de geschiedenis uitvoeren. Die werkt alleen binnen een trigger, dus los aanroepen geeft een
  fout. Lezen of wijzigen mag de rol de geschiedenis niet (`migratie-0065.integratie.test.ts`).
- Sinds AUD-075 ziet de beheerder per team wanneer nieuwe zaken er wel of niet meer binnenkwamen. Dat loopt via een view met alleen die twee
  velden (migratie 0077; ADR-0035, aanvulling van dezelfde dag). De geschiedenis zelf blijft dicht.

## Aanvulling (2026-12-25): de beheerder ziet wanneer iets veranderde (AUD-014)

- De beheerder bekijkt de inrichting op één pagina (ADR-0035, aanvulling van dezelfde dag; akkoord van Matthijs op 2026-12-24). Het doel `inrichting
  beheren` hoort daarmee bij twee handelingen van de rol `beheerder`: kiezen welk team nieuwe zaken krijgt, en de inrichting bekijken.
- De datum van de laatste wijziging komt uit deze geschiedenis, via de view `inrichting_laatst_gewijzigd` (migratie 0078). De view geeft per tabel
  alleen het tijdstip, en bij de instelling per veld. Wie iets wijzigde en welke waarden er stonden, geeft ze niet. De geschiedenis zelf blijft
  dicht voor `teambeheer_<gemeente>`.
- Een regel `beginstand` telt niet als wijziging. Het scherm zegt dan "Niet gewijzigd sinds het platform dat bijhoudt."
- De ingangsdatum en de goedkeuring door een tweede persoon horen nu bij het scherm waarin de gemeente zelf wijzigt. Dat is er nog niet.

## Aanvulling (2026-12-25): een product of aanbieder stopt op een dag (AUD-071, migratie 0083)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel van het verbeterprogramma.

Aanleiding:

- [F] Een gemeente kon een product of aanbieder alleen weghalen. Deed ze dat terwijl een besluit over jeugdhulp op vaststellen wachtte, dan gaf
  vaststellen een systeemfout en liep het besluit vast. Nagespeeld bij de audit (AUD-071).
- [F] Een product draagt sinds migratie 0032 en 0051 de code die in het bericht aan de aanbieder gaat. Weg is dus ook weg voor een toewijzing die
  opnieuw verstuurd moet worden.

Opties:

1. Alleen weigeren dat een gebruikt product weggaat. Dan loopt niets meer vast, maar een consulent kan een product van een afgelopen contract blijven
   toekennen.
2. Een laatste dag op het product en op de aanbieder, die telt voor nieuwe besluiten.
3. Een aparte tabel met contracten en periodes. Dat past bij een echte contractadministratie, maar daar ligt geen bron en geen vraag voor.

Besluit: optie 2, samen met de weigering van optie 1 [P].

- `voorziening_product`, `jeugdproduct` en `aanbieder` krijgen `laatste_dag`. Leeg is: geen einde. De vroegste van product en aanbieder telt. Een
  aanbieder kan met alles stoppen of met één product, dus staat de dag op allebei.
- De dag wordt vergeleken met de ingangsdatum van het besluit, niet met de dag van vandaag: een besluit van vandaag kan over hulp gaan die pas na het
  contract ingaat. Alleen de keuzelijst van Jeugd kijkt naar vandaag.
- Het vervallen van een aanbieding is afgeleid, zoals bij AUD-016 (ADR-0037). Er is geen taak die de gemeente hoeft te starten op de laatste dag.
- Vaststellen, goedkeuren en terugsturen geven `409` met `product beëindigd`. Aanbieden geeft `422` met dezelfde reden.
- Een vastgesteld besluit blijft staan, ook als het nog op de post moet: de inwoner krijgt wat de gemeente besloot.
- Een trigger houdt een product tegen dat in gebruik is, ook voor de beheerrol. Een aanbieder in gebruik hield de verwijzende sleutel al tegen.

Gevolgen:

- Positief: een besluit loopt niet meer vast, en de consulent leest waarom hij opnieuw moet kiezen.
- Negatief: bij de Wmo heeft een voorziening één product (B-056 en K8 in R-031 van wmo-aanvraag). Stopt dat, dan kan de consulent niet zelf een ander
  kiezen; de gemeente wijzigt het product van de voorziening. Tot dan wachten besluiten met een latere ingangsdatum.
- Negatief: een product dat per ongeluk is toegevoegd en al is gebruikt, blijft voor altijd staan, met een laatste dag.
- De beheerder ziet de laatste dag, en legt haar niet zelf vast. Dat hoort bij het scherm waarin de gemeente zelf wijzigt.
- [Q] Wat een gemeente doet met hulp die doorloopt na het einde van een contract (overgangsrecht, overdracht aan een andere aanbieder), staat in geen
  gelezen bron. Het systeem laat die hulp ongemoeid.
- Omkeerbaarheid: redelijk. Down haalt de kolommen en de triggers weg, en weigert zolang er een laatste dag staat: anders is een gestopt product
  ongemerkt weer te kiezen.

## Aanvulling (2026-12-25): een gemeente inrichten uit een bestand (AUD-050)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel van het verbeterprogramma.

Aanleiding:

- [F] Zeven migraties vullen de inrichting, alleen voor `vlietdorp` en `heuvelstad`. Een derde gemeente begon leeg: niets om aan te vragen, geen
  ondertekening, en een vernietigingslijst die zonder melding leeg blijft. Er was geen manier om dat te vullen zonder code te wijzigen.

Opties:

1. Een migratie per gemeente, zoals nu. Dan is elke nieuwe gemeente een codewijziging, en staat haar inrichting in elke andere omgeving.
2. SQL met de hand, als beheerrol. De geschiedenis legt het vast, maar niemand ziet vooraf wat er verandert of wat ontbreekt.
3. Een bestand per gemeente en een beheercommando.
4. Een scherm waarin de gemeente zelf wijzigt. Dat vraagt eerst een besluit over wie een wijziging goedkeurt (R-050).

Besluit: optie 3 [P].

- `inrichten <gemeente> <bestand.json>` toont wat er zou veranderen. Alleen met `--voer-uit` gebeurt het. De proef leest in een transactie waarin de
  database elke wijziging weigert.
- Het bestand wordt eerst helemaal gecontroleerd, en alle fouten komen tegelijk in beeld. Elk onderdeel is verplicht. Het moet compleet zijn om een
  gemeente te laten werken: elke voorziening een product, en per domein precies één bewaarcategorie en een ondertekening.
- Het commando voegt toe en wijzigt, en haalt nooit iets weg. Wat niet in het bestand staat, blijft staan en komt in het verslag. Stoppen met een
  product of aanbieder gaat met een laatste dag (AUD-071), stoppen met een verdeelregel met de soort `geen` (AUD-097).
- Alles gaat in één transactie: het slaagt helemaal of er verandert niets. Tegelijk wijzigt niemand anders de inrichting of de teams.
- Het werkt met de beheerrol van de database, zoals de migraties. Er komt geen rol bij. De triggers van dit ADR en van ADR-0035 leggen elke wijziging
  vast, met die rol als actor.
- JSON, want dat leest Node zelf; YAML zou een nieuwe dependency vragen.
- Een nieuwe migratie noemt geen gemeente bij naam (`migraties.test.ts`). `scripts/ci/test-inrichten.sh` richt in `pnpm controle` een verzonnen derde
  gemeente in, en faalt als een tabel met deze geschiedenis of een kolom daarvan leeg blijft. Een nieuwe tabel komt dus vanzelf ook in het bestand.

Gevolgen:

- Positief: een nieuwe gemeente krijgt haar inrichting zonder codewijziging, en hetzelfde bestand kan later een wijziging doorvoeren.
- Negatief: het bestand kan achterlopen. Kiest de beheerder in de werkplek een ander team voor nieuwe zaken (AUD-017) of een andere naam voor een
  team, dan zet het commando dat terug. De proef laat dat zien.
- Negatief: een wijziging werkt nog steeds direct door, zoals bij elke wijziging in de inrichting. Een andere bewaartermijn verschuift ook de
  vroegste dag van bestaande zaken.
- Het commando is er alleen op de opdrachtregel naast de database. In het lokale cluster is er nog geen script voor.
- De derde gemeente doorloopt in CI geen melding tot en met beschikking. Dat kost elke volle run extra minuten, en is weggelaten in het voorstel.
- [A] De proef geeft geen auditregel. Ze toont de inrichting en van een consulent alleen het ID, geen naam en niets van een inwoner.
- Omkeerbaarheid: hoog. Er is geen migratie; zonder het commando blijft de inrichting zoals ze is.

## Aanvulling (2026-12-28): de gemeente wijzigt zelf (ADR-0052)

- Wie wat wijzigt, met een ingangsdag en waar een tweede persoon voor nodig is, staat sindsdien in ADR-0052. De ondertekening is het eerste onderdeel.
  Haar tabel heeft dezelfde drie triggers, en staat in dezelfde geschiedenis.
- Het commando `inrichten` laat staan wat de gemeente zelf beheert, en meldt het verschil.
