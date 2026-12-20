# Wacht op plan: concept-cases voor stap 10

Concepten van Claude Code met een voorlopig nummer: `V-B<n>` voor bewaren en `V-V<n>` voor vernietigen. Ze horen bij
de regels R-034 tot en met R-036 in `../regels.md` en bij stap A3 van `docs/ontwerp/plan-stap-10.md`. Het formaat is
dat van `docs/context/wmo-melding/golden-cases/README.md`.

- "Opgesteld door / datum" is "voorstel, nog niet beoordeeld". Matthijs beoordeelt ze, zet ze op zijn naam en
  verplaatst ze naar `docs/context/archief/golden-cases/`; die map is alleen-lezen voor een agent en bestaat nog
  niet. Ze krijgen dan het eerstvolgende vrije GC-nummer.
- Ze verhuizen in de pull request van hun bouwstap, samen met hun tests.
- Er is nog niets gebouwd. De datums zijn nagerekend in `apps/api/src/concept-cases-archief.test.ts` (in
  `pnpm controle`): de weekdag bij elke datum, en de vroegste dag van vernietigen als dezelfde dag vijftien jaar later.
- De ID's zijn synthetisch: `P-1` (Kees de Hoop), `P-2` (Marieke) en `P-3` (Anita) zijn de testinwoners; `C-15` is
  Fatima; Tara en Hanna zijn de teamleiders. Geen BSN.

## Wat Matthijs moet weten voor hij goedkeurt

- **De peildatums liggen in 2042 en 2043.** Een zaak van nu is pas na vijftien jaar aan de beurt. De tests zetten
  later een zaak met oude datums klaar; de cases rekenen met een peildatum in de toekomst. Dat geeft dezelfde
  uitkomst, en de feestdagentabel is hier niet nodig.
- **Namen die nog een voorstel zijn** en tussen backticks staan: `geen categorie`, `wacht op controle`, de handeling
  `vernietigen`, de weigering `vernietigen geweigerd` en de redenen `geen akkoord` en `niet aan de beurt`. Ze worden
  vast in ADR-0040 en ADR-0041.
- **V-B4** kiest 1 maart voor een laatste wijziging op 29 februari. Dat is een [A] met een vraag aan Matthijs.
- **V-B2 en V-V6** gaan ervan uit dat opnieuw versturen bij een afgeronde melding een vastlegging is die de dag
  opschuift.
- **V-V2**: het doel van de auditregel van de teamleider staat nog open (R-035, ADR-0041).
- **V-V7**: de velden van de verklaring zijn een voorstel tot ADR-0041.
- **V-V9** volgt ST6: de auditregels blijven. Verandert het antwoord van de archiefcollega dat, dan verandert deze
  case.

## De concepten

| Concept | Onderwerp | Regel | Bestand |
| --- | --- | --- | --- |
| V-B1 | Een bekendgemaakte toekenning: categorie, grondslag en vroegste dag van vernietigen | R-034 | `V-B1-toekenning-krijgt-categorie-en-vroegste-dag.md` |
| V-B2 | Een latere vastlegging schuift de vroegste dag op | R-034, R-033 | `V-B2-latere-vastlegging-schuift-de-dag-op.md` |
| V-B3 | Een raadpleging, een back-up en een herstel schuiven de dag niet op | R-034, R-024 | `V-B3-raadpleging-backup-en-herstel-schuiven-niet.md` |
| V-B4 | De laatste wijziging valt op 29 februari | R-034 | `V-B4-laatste-wijziging-op-29-februari.md` |
| V-B5 | Een melding die nog loopt, heeft geen categorie | R-034 | `V-B5-lopende-melding-heeft-geen-categorie.md` |
| V-B6 | Een document, het verslag en een bericht nemen de categorie van de zaak over | R-034, R-018 | `V-B6-onderdelen-nemen-de-categorie-van-de-zaak-over.md` |
| V-B7 | Een contactmoment zonder melding heeft geen categorie | R-034, R-019 | `V-B7-contactmoment-zonder-melding-geen-categorie.md` |
| V-B8 | De inwoner ziet hoe lang de gemeente bewaart, zonder datum | R-034 | `V-B8-inwoner-ziet-het-criterium-zonder-datum.md` |
| V-V1 | Een zaak staat op de vernietigingslijst vanaf de dag na de vroegste dag | R-035, R-034 | `V-V1-zaak-op-de-lijst-vanaf-de-dag-erna.md` |
| V-V2 | De teamleider ziet de lijst van de eigen teams, zonder inhoud | R-035, R-005 | `V-V2-teamleider-ziet-de-lijst-zonder-inhoud.md` |
| V-V3 | Uitzonderen zonder reden of zonder einddatum wordt geweigerd | R-035 | `V-V3-uitzonderen-zonder-reden-of-einddatum-geweigerd.md` |
| V-V4 | Een uitgezonderde zaak komt na de einddatum terug op de lijst | R-035 | `V-V4-uitgezonderde-zaak-komt-terug-na-de-einddatum.md` |
| V-V5 | Vernietigen zonder akkoord wordt geweigerd | R-036, R-035 | `V-V5-vernietigen-zonder-akkoord-geweigerd.md` |
| V-V6 | Na het akkoord verandert de zaak: het akkoord vervalt | R-035, R-036, R-034 | `V-V6-akkoord-vervalt-bij-nieuwe-vastlegging.md` |
| V-V7 | Vernietigen: wat weggaat en wat de verklaring noemt | R-036 | `V-V7-vernietigen-en-de-verklaring.md` |
| V-V8 | De persoon gaat mee met zijn laatste zaak | R-036 | `V-V8-persoon-gaat-mee-met-de-laatste-zaak.md` |
| V-V9 | De auditregels van een vernietigde zaak blijven | R-036, R-024 | `V-V9-auditregels-blijven-na-vernietigen.md` |
| V-V10 | Een herstel uit een oudere back-up brengt een vernietigde zaak niet terug | R-036 | `V-V10-herstel-brengt-vernietigde-zaak-niet-terug.md` |
| V-V11 | Vernietigen in de ene gemeente raakt de andere niet | R-036 | `V-V11-andere-gemeente-blijft-ongemoeid.md` |
| V-V12 | Twee keer tegelijk vernietigen geeft één verklaring | R-036 | `V-V12-twee-keer-tegelijk-vernietigen-een-verklaring.md` |
