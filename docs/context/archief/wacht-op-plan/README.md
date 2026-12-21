# Wacht op plan: concept-cases voor stap 10

Concepten van Claude Code bij de regels R-034 tot en met R-036 in `../regels.md` en stap A3 van
`docs/ontwerp/plan-stap-10.md`. Ze hadden een voorlopig nummer (`V-B<n>` voor bewaren, `V-V<n>` voor vernietigen) en
hebben nu hun GC-nummer: V-B<n> is GC-(171+n), V-V<n> is GC-(179+n). Het formaat is dat van
`docs/context/wmo-melding/golden-cases/README.md`.

- "Opgesteld door / datum" is "voorstel, nog niet beoordeeld". Matthijs beoordeelt ze, zet ze op zijn naam en
  verplaatst ze naar `docs/context/archief/golden-cases/`; die map is alleen-lezen voor een agent en bestaat nog
  niet.
- Alles is gebouwd (stap 10). Elke case heeft een test met het GC-nummer vooraan, met de waarden uit "Verwacht"; dat
  toetst de dekkingstest zodra de case in `golden-cases/` staat. GC-189 heeft die test in
  `scripts/ci/test-herstel-schema.sh` (geval 7). De datums zijn nagerekend in `apps/api/src/datums-cases-archief.test.ts`
  (in `pnpm controle`): de weekdag bij elke datum, en de vroegste dag van vernietigen als dezelfde dag vijftien jaar
  later.
- De ID's zijn synthetisch: `P-1` (Kees de Hoop), `P-2` (Marieke) en `P-3` (Anita) zijn de testinwoners; `C-15` is
  Fatima; Tara en Hanna zijn de teamleiders. Geen BSN.

## Wat Matthijs moet weten voor hij goedkeurt

- **Aangepast bij het nummeren (2026-12-21).** In "Verwacht" staan een paar namen voor de lezer niet meer tussen
  backticks: V-1 in GC-177 (een versie van het verslag toont geen eigen bewaring), en V-1, D-1, A-1, BES-1, TW-1 en
  UB-1 in GC-186 (dat alles weg is, toetst `vernietigen.integratie.test.ts` per tabel, met eigen ID's). GC-177,
  GC-186 en GC-189 kregen daarover een regel in de toelichting. Verder is aan geen case iets veranderd.

- **De peildatums liggen in 2042 en 2043.** Een zaak van nu is pas na vijftien jaar aan de beurt. De tests zetten
  later een zaak met oude datums klaar; de cases rekenen met een peildatum in de toekomst. Dat geeft dezelfde
  uitkomst, en de feestdagentabel is hier niet nodig.
- **Namen die nog een voorstel zijn** en tussen backticks staan: `geen categorie`, `wacht op controle`, de handeling
  `vernietigen`, de weigering `vernietigen geweigerd` en de redenen `geen akkoord` en `niet aan de beurt`. Ze worden
  vast in ADR-0040 en ADR-0041.
- **GC-175** kiest 1 maart voor een laatste wijziging op 29 februari. Dat is een [A] met een vraag aan Matthijs.
- **GC-173 en GC-185** gaan ervan uit dat opnieuw versturen bij een afgeronde melding een vastlegging is die de dag
  opschuift.
- **GC-181**: het doel van de auditregel van de teamleider staat nog open (R-035, ADR-0041).
- **GC-186**: de velden van de verklaring zijn een voorstel tot ADR-0041.
- **GC-188** volgt ST6: de auditregels blijven. Verandert het antwoord van de archiefcollega dat, dan verandert deze
  case.

## De concepten

| Case | Onderwerp | Regel | Bestand |
| --- | --- | --- | --- |
| GC-172 | Een bekendgemaakte toekenning: categorie, grondslag en vroegste dag van vernietigen | R-034 | `GC-172-toekenning-krijgt-categorie-en-vroegste-dag.md` |
| GC-173 | Een latere vastlegging schuift de vroegste dag op | R-034, R-033 | `GC-173-latere-vastlegging-schuift-de-dag-op.md` |
| GC-174 | Een raadpleging, een back-up en een herstel schuiven de dag niet op | R-034, R-024 | `GC-174-raadpleging-backup-en-herstel-schuiven-niet.md` |
| GC-175 | De laatste wijziging valt op 29 februari | R-034 | `GC-175-laatste-wijziging-op-29-februari.md` |
| GC-176 | Een melding die nog loopt, heeft geen categorie | R-034 | `GC-176-lopende-melding-heeft-geen-categorie.md` |
| GC-177 | Een document, het verslag en een bericht nemen de categorie van de zaak over | R-034, R-018 | `GC-177-onderdelen-nemen-de-categorie-van-de-zaak-over.md` |
| GC-178 | Een contactmoment zonder melding heeft geen categorie | R-034, R-019 | `GC-178-contactmoment-zonder-melding-geen-categorie.md` |
| GC-179 | De inwoner ziet hoe lang de gemeente bewaart, zonder datum | R-034 | `GC-179-inwoner-ziet-het-criterium-zonder-datum.md` |
| GC-180 | Een zaak staat op de vernietigingslijst vanaf de dag na de vroegste dag | R-035, R-034 | `GC-180-zaak-op-de-lijst-vanaf-de-dag-erna.md` |
| GC-181 | De teamleider ziet de lijst van de eigen teams, zonder inhoud | R-035, R-005 | `GC-181-teamleider-ziet-de-lijst-zonder-inhoud.md` |
| GC-182 | Uitzonderen zonder reden of zonder einddatum wordt geweigerd | R-035 | `GC-182-uitzonderen-zonder-reden-of-einddatum-geweigerd.md` |
| GC-183 | Een uitgezonderde zaak komt na de einddatum terug op de lijst | R-035 | `GC-183-uitgezonderde-zaak-komt-terug-na-de-einddatum.md` |
| GC-184 | Vernietigen zonder akkoord wordt geweigerd | R-036, R-035 | `GC-184-vernietigen-zonder-akkoord-geweigerd.md` |
| GC-185 | Na het akkoord verandert de zaak: het akkoord vervalt | R-035, R-036, R-034 | `GC-185-akkoord-vervalt-bij-nieuwe-vastlegging.md` |
| GC-186 | Vernietigen: wat weggaat en wat de verklaring noemt | R-036 | `GC-186-vernietigen-en-de-verklaring.md` |
| GC-187 | De persoon gaat mee met zijn laatste zaak | R-036 | `GC-187-persoon-gaat-mee-met-de-laatste-zaak.md` |
| GC-188 | De auditregels van een vernietigde zaak blijven | R-036, R-024 | `GC-188-auditregels-blijven-na-vernietigen.md` |
| GC-189 | Een herstel uit een oudere back-up brengt een vernietigde zaak niet terug | R-036 | `GC-189-herstel-brengt-vernietigde-zaak-niet-terug.md` |
| GC-190 | Vernietigen in de ene gemeente raakt de andere niet | R-036 | `GC-190-andere-gemeente-blijft-ongemoeid.md` |
| GC-191 | Twee keer tegelijk vernietigen geeft één verklaring | R-036 | `GC-191-twee-keer-tegelijk-vernietigen-een-verklaring.md` |
