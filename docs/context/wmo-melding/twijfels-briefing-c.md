# Twijfels en open vragen (Briefing C)

## Bronnen en besluiten

- [Q] **ADR-0015, ADR-0020, ADR-0024, T3, T4, R-001 (B1, B2, B4), R-005** heb ik niet
  zelf gezien. Ik gebruik ze zoals ze in de briefing staan.
- [Q] **Lidnummer in R-005.** R-005 noemt "art. 5.1.1 lid 1" als grondslag voor
  `onderzoek`. Op een secundaire weergave van art. 5.1.1 (geldend vanaf 2025-01-01)
  staat de bevoegdheid voor gegevens van de cliënt, waaronder gezondheid, in een lid dat
  begint met "Het college is voorts bevoegd"; dat lijkt niet het eerste lid. De
  officiële tekst van hoofdstuk 5 kreeg ik niet in beeld. Even nalopen.
- [Q] **Wijzigingen in behandeling.** Het wijzigingenoverzicht van art. 2.3.2 toont
  sinds 2020-01-01 geen wijziging, wel drie aanhangige voorstellen (dossiers 36713,
  36295 en 36288). Er ligt ook een gewijzigd voorstel bij de Eerste Kamer dat art.
  5.1.1 lid 5 aanpast. Controleer of iets daarvan vóór 2026-11-16 in werking treedt.
- [Q] **B-003** (GEMMA) en **B-028** heb ik niet gevonden of niet kunnen
  identificeren. Ze onderbouwen in deze set niets.
- [Q] **B-020 (AVG)**: EUR-Lex gaf de artikeltekst niet vrij. Wat ik over art. 5, 6
  en 25 zeg, is niet zelf nagelezen.

## Productregels

- [Q] **Eindstatussen.** De caseload telt "niet `afgerond`". Kent het statusmodel meer
  eindstatussen (bijvoorbeeld ingetrokken of niet in behandeling genomen), dan moet de
  regel "niet in een eindstatus" worden.
- [Q] **Afwezigheid.** Wie legt het vast, telt een halve dag, en wat als de vaste
  wijkconsulent afwezig is? In GC-041 en GC-042 staat afwezigheid vast in de testdata.
  Vervolgcase: wijk bekend, consulent afwezig → `niemand beschikbaar`.
- [Q] **Wijkcode uit het adres.** Bepaalt het systeem de wijk uit het woonadres, dan is
  dat een raadpleging van een persoonsgegeven met doel `werk verdelen`. Eigen case.
- [Q] **Gelijktijdig verdelen.** Twee meldingen die tegelijk binnenkomen kunnen allebei
  bij dezelfde "laagste" consulent landen. De telling moet per beslissing consistent
  zijn. Nog geen case.
- [Q] **Signaal.** Wat als een team meer teamleiders heeft of geen? ~~En wat als de regel
  opnieuw draait: een tweede signaal of niet?~~ Nee: wat de regel al besloot, verdeelt het systeem niet opnieuw
  (R-009, "Alsnog verdelen", 2026-12-25).
- [Q] **Historische toegang.** In GC-047 blijft afgeronde melding `M-3` bij de afwezige
  `C-15`, en dus heeft `C-15` er nog toegang toe (T3). Is dat gewenst, of vervalt
  toegang na afronding? Dat is een besluit over T3, niet over verdelen.
- [Q] **Open taken bij overdracht.** Heeft `C-15` al open taken op een melding, gaan
  die dan mee naar `C-20`? In GC-047 zijn er bewust geen.
- [Q] **Eerder getoonde schermen.** GC-049 toetst een nieuwe opvraging. Wat `C-15` al op
  het scherm had of had geëxporteerd, valt erbuiten.
- [A] **Statussen** `nieuw`, `in behandeling` en `afgerond` neem ik over uit het
  voorbeeld GC-012 en de briefing. Andere statussen gebruik ik niet.
- [A] **De systeemactor** wijst automatisch toe, zoals hij ook koppelt (K1). De
  verdeelregel zelf staat niet als actor in de audit, maar bij de toewijzing (C-R04).
- [Q] **Handelingsnaam bij geen consulent.** `toewijzen zonder consulent` is mijn
  voorstel. Liever een andere naam, dan verandert alleen GC-041 en GC-042.

## Interne bronnen

- [Q] De Copilot-ronde vond vier interne stukken die nog niet in het register staan
  (in die oplevering I-N01 t/m I-N04). Die gaan over de wens om op workload, caseload
  of postcode te verdelen en over werkvoorraad. Ze veranderen niets aan deze cases,
  maar horen wel in het register als je ze wilt houden.
