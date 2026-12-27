# ADR-0029: Taken, reacties en correcties: afleiden in plaats van bijwerken

- Status: besloten
- Datum: 2026-10-22
- Beslisser: Matthijs (bouwplan D2 met de keuzes hieronder akkoord op 2026-10-22; besluiten in
  `docs/context/wmo-melding/besluiten-briefing-d.md`, punt 4, 8, 11, 12, 16 en 20)

## Context

Bouwstap D2 brengt reageren op het verslag en correctie (golden cases GC-057 t/m GC-062). Daarvoor moet
een taak kunnen worden afgehandeld, een correctieverzoek een uitkomst krijgen, en moet een open taak
meegaan als de teamleider de melding herverdeelt of overdraagt (punt 16). [F]

Nu mag de app-rol een taak alleen toevoegen (migratie 0005, 0009). De taak `overdracht` heeft een
opgeslagen eigenaar en altijd de status `open`. Er is geen tabel voor reacties of correctieverzoeken. [F]

Elders in het systeem verandert wat is vastgelegd niet: de audit, de geschiedenis van toewijzingen
(ADR-0027) en de verstrekte versies van het verslag (ADR-0028) groeien alleen. [F]

## Opties

### Optie A: afleiden; afhandelen is een eigen rij
- Een open taak hoort bij de melding; de eigenaar is de consulent aan wie de melding nu is toegewezen.
  Daarmee gaan open taken vanzelf mee bij herverdelen en overdragen. [P]
- Afhandelen van een taak is een rij in `taakafhandeling`; de status (`open`, `afgehandeld`) wordt
  afgeleid. Een correctieverzoek blijft zoals de inwoner het indiende; de uitkomst (`verwerkt` met de
  nieuwe versie, of `niet overgenomen` met uitleg) is een rij in `correctieafhandeling`. [P]
- Voor: de database dwingt af dat niets ongemerkt verandert, zoals bij de audit en de versies; elke
  stap is uit te leggen; geen code die bij herverdelen taken moet verplaatsen. [P]
- Tegen: statussen worden bij elke opvraging afgeleid; de opgeslagen eigenaar van `overdracht` wordt
  overbodig. [P]

### Optie B: bijwerken
- De app-rol krijgt `UPDATE` op eigenaar en status van een taak en op de status van een
  correctieverzoek; herverdelen en overdragen verplaatsen elke open taak. [P]
- Voor: eenvoudiger te lezen. [P]
- Tegen: de geschiedenis gaat verloren; elke nieuwe handeling die taken raakt, moet eraan denken ze
  bij te werken. [P]

## Besluit

- **Optie A.** Een open taak hoort bij de melding; de eigenaar wordt afgeleid uit de toewijzing van
  dat moment. Afhandelen is een rij in `taakafhandeling`, waaraan alleen wordt toegevoegd.
- **De kolommen `taak.eigenaar` en `taak.status`**: de afgeleide eigenaar en status gelden. Voor
  `overdracht` is de eigenaar na herverdelen of overdragen de nieuwe consulent (GC-044, GC-047, GC-048).
  Aanvulling (2026-11-12, besluit van Matthijs, #166): de kolommen zijn weg, met de index `taak_eigenaar`
  (migratie 0018). Waarom: niets las ze nog, en alleen de taak `overdracht` schreef ze nog. [F] Een kolom
  die wel wordt geschreven maar niet gelezen, wekt de indruk dat hij telt, en wijkt stil af van wat de
  werkplek toont. [P] De migratie toetst vooraf dat voor elke taak met een opgeslagen eigenaar de
  eigenaar af te leiden is: de melding heeft een toewijzing, of de taak is afgehandeld, zoals `taakVan`
  dat afleidt. Zo niet, dan faalt de migratie met de interne ID's van taak en melding en verandert er
  niets. Een opgeslagen eigenaar die afwijkt van de afgeleide is verwacht (na een tweede herverdeling);
  de migratie telt en meldt die alleen. [F]
- **Correctie:** `correctieverzoek` (bij een verstrekte versie, met de tekst van de inwoner; die tekst
  wordt nooit gelogd) en `correctieafhandeling` (uitkomst, uitleg of de nieuwe versie, wie, wanneer).
  Een nieuwe versie van het verslag ontstaat alleen door een correctieverzoek te verwerken (punt 20).
- **Reactie:** een tabel `reactie` per versie, met drie losse antwoorden (punt 4 en 12). Een tweede
  reactie op dezelfde versie is een nieuwe rij; de laatste telt (punt 20).
- De app-rol voegt aan al deze tabellen alleen toe.

## Gevolgen

- Positief: herverdelen en overdragen hoeven niets aan taken te doen; een correctie is altijd terug te
  volgen tot het verzoek en de versie.
- Negatief: wie de taken van een consulent wil zien, moet ze via de toewijzing van de meldingen
  zoeken; een takenlijst bestaat nog niet. [P]
- Opgeruimd (2026-11-12, #166): de kolommen `taak.eigenaar` en `taak.status` zijn weg in migratie 0018;
  zie het besluit hierboven. [F]
- Omkeerbaarheid: hoog. Naar optie B kan door de afgeleide waarden één keer op te slaan; de rijen
  blijven bestaan.

## Aanvulling (2026-12-05): Mijn taken (W7)

Spoor 3 van `docs/ontwerp/plan-vervolg-in-sporen.md`, met akkoord van Matthijs op 2026-12-05 (besluit 4 en 5).

- [F] Sinds stap 1 van dat spoor kent `TAAKSOORTEN` ook `mogelijke dubbele persoon` (R-006). Ze staat bij de taken
  van de zaak met dezelfde velden als elke taak. Van de persoon en de kandidaat komt niets mee (besluit 4).
- [F] `GET /taken` (consulent): de open taken van de meldingen die nu aan jou zijn toegewezen. Een open taak heeft
  geen rij in `taakafhandeling`. De takenlijst uit "Gevolgen" bestaat nu. Ze volgt dezelfde afleiding: welke taken
  van jou zijn, volgt uit de toewijzing van de melding. Er is geen opgeslagen eigenaar en er komt geen kolom bij.
- [F] Per taak de velden `id`, `soort`, `melding`, `correctieverzoek` en `sinds` (`MIJN_TAAK_VELDEN`; een test
  bewaakt dat er geen veld bij komt). Er is geen veld `eigenaar`: dat ben jij. [P] De aanleiding is de soort (R-006,
  R-010, R-017) met `sinds`, het tijdstip waarop de taak ontstond. De werkplek zegt die aanleiding in woorden. De reden
  van een overdracht (C-R05) staat in de geschiedenis van toewijzingen (ADR-0027) en komt niet mee. Dat zou een
  tweede bron in de lijst zijn, en de toelichting is vrije tekst. [P] De oudste taak eerst.
- [F] Audit (besluit 5): per getoonde melding één regel `raadplegen` met het doel `onderzoek`, zoals de werkvoorraad
  (ADR-0015). Een melding met twee taken geeft dus één regel. Zonder rol consulent, of als het doel `onderzoek` niet
  bij je rollen past, volgt 403 zonder auditregel, zoals de werkvoorraad (B1). Er is dan nog geen melding om een
  regel over te schrijven.
- [F] Getest in `taken.controller.test.ts` (over HTTP met de echte guards: 401, 403, andere gemeente, de vaste
  velden, de audit) en `taken.integratie.test.ts` (echte database en Keycloak: zonder toewijzing, afgehandeld, andere
  gemeente, een mogelijke dubbele persoon zonder naam).
- [F] Een taak `overdracht` afhandelen (besluit 6, akkoord van Matthijs op 2026-12-05; R-010):
  `POST /meldingen/:id/taken/:taak/afhandelen`. Alleen de consulent aan wie de melding nu is toegewezen, met het
  doel `onderzoek`. Het is een meldingroute, dus elke weigering geeft 404 met een auditregel, ook zonder rol consulent
  (`@ToegangInUseCase`, ADR-0020). Afhandelen is een rij in `taakafhandeling`, zoals bij de correctie; er wordt niets
  bijgewerkt. Een taak van een andere soort geeft ook 404: een correctieverzoek handel je af op het verslag (R-017),
  een mogelijke dubbele persoon nog niet (V7 in R-006). Al afgehandeld geeft 409. Eerst de lock op de melding, dan
  toetsen (ADR-0033, LES-0015): na de lock ziet een tweede afhandeling de eerste (409), en na herverdelen naar een
  ander ziet de vorige consulent dat de melding niet meer van haar is (404). Even bezet geeft 503 met een auditregel
  `taak afhandelen bezet`.
- [P] Namen, ter beoordeling: in de audit `taak afhandelen` op objecttype `taak` (het ID van de taak), en bij een
  weigering `taak afhandelen geweigerd` op de melding, of op de taak bij 409. In de werkplek een knop "Afhandelen"
  bij elke open overdracht op Mijn taken, zonder vraag vooraf, met de toegankelijke naam "Overdracht van melding
  M-1 van <sinds> afhandelen". Daarna komt de lijst opnieuw en verschijnt er een zin in de statusregio. Waarom
  `taak afhandelen` en niet `overdracht afhandelen`: de route en de tabel zijn algemeen voor taken, en de audit noemt
  de taak, waarvan de soort vastligt. Een tweede soort die je zo afhandelt, krijgt dan dezelfde regel.
- [F] Getest in `overdracht-afhandelen.test.ts` (met een geheugenopslag die schrijven zonder lock weigert),
  `taken.controller.test.ts` (over HTTP), `taken.integratie.test.ts` (echte database en Keycloak: zonder toewijzing,
  een teamleider, een andere gemeente, zonder token) en `taken-gelijktijdig.integratie.test.ts` (twee echte
  transacties met `pg_blocking_pids`).

## Aanvulling (2026-12-12): de taak `retourbericht` en een open taak bij een afgeronde melding

- [F] Een vierde taaksoort, `retourbericht` (R-032 van wmo-aanvraag; ADR-0038, optie 4A en 6A; migratie 0034): de
  taak verwijst naar het uitgaande bericht en noemt de aanleiding. De systeemactor `ketenverzender` maakt haar; de
  eigenaar is afgeleid uit de toewijzing van de melding, zoals bij elke taak.
- [F] Ze wordt afgehandeld door de handeling `opnieuw versturen` (R-033), als een rij in `taakafhandeling`, in
  dezelfde transactie als het nieuwe bericht. `POST /meldingen/:id/taken/:taak/afhandelen` blijft alleen voor
  `overdracht`.
- [F] Een open taak telt ook bij een afgeronde melding: `GET /taken` toont haar, en de melding blijft in de
  teamwerkvoorraad en herverdeelbaar zolang de taak open is (`inTeamwerkvoorraad`, `teOverdragen`).

## Aanvulling (2026-12-25): alleen de laatste overdracht is een taak (AUD-067)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel.
- Aanleiding [F]: elke herverdeling zet een taak `overdracht` klaar, en alleen de consulent van dat moment kan haar afhandelen. Ging een melding
  door naar een volgende consulent, dan had die twee open taken voor dezelfde zaak, en geen daarvan zei van wie de zaak kwam.
- **Afleiden, niet bijwerken** [P]: een taak `overdracht` telt alleen als er bij dezelfde melding geen nieuwere is. Er wordt niets afgesloten: een rij
  in `taakafhandeling` zou zeggen dat iemand haar afhandelde. De regel staat in het domein (`zonderVervallenOverdracht`) en in één SQL-voorwaarde
  (`nietVervallen` in `open-taak.ts`), die elke vraag naar een open taak gebruikt.
- Een vervallen taak afhandelen geeft 409, zoals een taak die al is afgehandeld: het scherm was van vóór de overdracht.
- **De vorige consulent** [P] volgt uit `toewijzing`: de laatste consulent vóór die van nu. De taak en de zaak noemen de naam uit
  `medewerker` (ADR-0034), of zeggen dat er nog geen consulent was of dat de naam niet bekend is. Een ID gaat niet naar buiten.
- Bij Jeugd verandert niets: daar pakt de consulent de zaak op, en is er geen taak voor een overdracht (R-041).
- Niet gekozen: de reden in de taak, of een notitie voor de opvolger. De toelichting is vrije tekst voor de geschiedenis (R-010); een
  notitie vraagt eigen regels over inhoud en bewaren (GC-069).
- Gevolg [F]: teambeheer mag `taak.aangemaakt` lezen (migratie 0081), want de teamwerkvoorraad telt open taken met dezelfde voorwaarde.
- **Omkeerbaarheid**: hoog. De oude taken staan er nog; zonder de voorwaarde zijn ze weer open. [F]

## Aanvulling (2026-12-25): een mogelijke dubbele persoon beoordelen (AUD-076)

- Status: besloten. Akkoord van Matthijs op 2026-12-25 op het vierde voorstel.
- Aanleiding [F]: de taak `mogelijke dubbele persoon` was te zien en niet af te handelen. Ze bleef dus altijd open, en hield een afgeronde melding in de
  werkvoorraad van het team (ADR-0038, optie 6A).
- **Afhandelen** [P] zoals een overdracht: een rij in `taakafhandeling`, door de consulent van de melding, met één auditregel `taak afhandelen`. Er is
  altijd een reden, uit een vaste lijst van twee. Een trigger bewaakt de lijst (migratie 0082), want de soort staat in een andere tabel.
- **Wat de consulent ziet** [P]: of drie gegevens gelijk zijn. De API vergelijkt, en geeft de gegevens van de andere persoon niet (B-020, art. 5 lid 1
  onder c). Ook dat zegt iets over die persoon. Daarom is het een eigen vraag aan de API, en geen veld bij elke taak in de lijst: het gebeurt alleen als
  iemand beoordeelt, en het staat dan in de audit van beide personen. Afhandelen met de reden dat de gegevens verschillen, vergelijkt opnieuw en staat
  daarom ook bij de andere persoon in de audit, ook als de reden wordt geweigerd.
- **Samenvoegen** hoort hier niet bij: dan veranderen zaken van eigenaar, en dat vraagt een eigen ADR (ADR-0024 P4). Tot dan blijft de taak open.
- Niet gekozen: een toelichting in vrije tekst. Die zou over iemand gaan van wie de consulent niets hoort te weten.
- **Omkeerbaarheid**: hoog. De routes en de trigger kunnen weg; de afhandelingen blijven kloppen. [F]
