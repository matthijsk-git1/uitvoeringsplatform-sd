# Design system

Het thema en de bouwstenen van de werkplek en het portaal, op basis van NL Design System (ADR-0007). Dit pakket is
de bron: een ontwerptool gebruikt wat hier staat, maar is nooit de enige plek. Een latere huisstijl is een andere
waarde voor dezelfde tokens.

Alle bouwstenen op één pagina, elk met een voorbeeld: `docs/ontwerp/schermen/bouwstenen/`, gemaakt met
`pnpm schermenboek bouwstenen` uit `overzicht/`.

## Wat je waar vindt

| Wat | Waar | Waarvoor |
| --- | --- | --- |
| Het thema | `src/thema.css`, als `@uitvoeringsplatform/design-system/thema.css` | De tokens (`--uitvoeringsplatform-*`, en de `--nl-*` van de kandidaten), plus een paar patronen zonder eigen bouwsteen. De app zet de klasse `uitvoeringsplatform-thema` op `body` |
| De bouwstenen | `src/<Naam>.tsx` met `src/<naam>.css` ernaast, als `@uitvoeringsplatform/design-system/<naam>` | React-componenten op semantische HTML en de tokens; elk met een test in `src/<Naam>.test.tsx` |
| Het overzicht | `overzicht/` | Een pagina met elke bouwsteen, alleen voor het schermenboek; geen deel van een app |

## Eerst NL Design System, dan een eigen bouwsteen

1. Heeft NL Design System een kandidaat (`@nl-design-system-candidate/*`), dan gebruikt de app die. Dat mag zonder
   eigen ADR (ADR-0007, aanvulling 2026-10-17). De apps gebruiken nu `heading`, `paragraph`, `link`, `button` en
   `data-badge`, elk met de CSS van het pakket zelf.
2. Heeft NL Design System er nog geen, dan maken we een bouwsteen hier: semantische HTML op de tokens. Een ander
   UI-pakket komt er niet bij.

## De bouwstenen

| Bouwsteen | Import | Kies hem voor | Let op |
| --- | --- | --- | --- |
| Kop | `kop` | De balk boven elk scherm: titel, navigatie tussen de schermen en handelingen die overal gelden, zoals uitloggen | Een `header` met een `nav` met een eigen naam. De titel is geen kop: de kop van niveau 1 hoort bij het scherm. `huidig` zet `aria-current="page"` |
| Mededeling | `mededeling` | Tekst die opvalt: uitleg bij het hele scherm (`neutraal`), een bevestiging (`info`) of een fout (`fout`) | De soort bepaalt alleen de opmaak; de tekst zegt zelf wat er is (WCAG 1.4.1). Geef `rol` alleen als de mededeling verschijnt na een handeling of bij het laden: `alert` voor een fout, `status` voor een bevestiging |
| Kaart | `kaart` | Een afgebakend blok met een eigen kop, zoals de hulpvraag of de termijnen op een zaak | Een `section` met de kop als naam. Kies het kopniveau onder de kop waarin de kaart staat (standaard 2). Met `id` een anker, voor een link als `#kennisgeving` |
| Tabel | `tabel` | Rijen met dezelfde kolommen, zoals een werkvoorraad | Het bijschrift is de naam van de tabel; zet het alleen verborgen als een kop erboven al zegt wat de tabel is. Een kolom met knoppen krijgt een verborgen kop. Iets onder een rij (`onder`) staat in een eigen rij over alle kolommen |
| Veld | `veld` | Een invoerveld met label, uitleg en fout | Het invoerelement maakt de app zelf en krijgt de koppeling mee (`<textarea {...koppeling} />`): het ID, `aria-describedby` naar uitleg en fout, en `aria-invalid` bij een fout. De opmaak geldt voor `textarea` en `input[type='text']`; `uitvoeringsplatform-veld__kort` voor een korte waarde |
| Keuzegroep | `keuzegroep` | Eén keuze uit een paar vaste waarden, als keuzerondjes | Een `fieldset` met een legenda; uitleg en fout beschrijven de groep. Een lange of wisselende lijst is een keuzelijst |
| Keuzelijst | `keuzelijst` | Eén keuze uit een langere of wisselende lijst, zoals de consulenten van een team | Binnen een Veld, dat label, uitleg en fout geeft. De eerste regel heeft geen waarde en zegt wat je kiest |
| Bevestiging | `bevestiging` | De vraag of je het zeker weet, voor een handeling die niet terug kan, zoals vrijgeven of delen met de inwoner | De focus gaat bij het openen naar de vraag. Geen dialoog: de rest van het scherm blijft te gebruiken. Waar de focus daarna heen gaat, beslist de app |

## Een bouwsteen erbij of anders

- Een nieuw bestand per bouwsteen in `src/`, met zijn CSS en een test, en een regel in `exports` van `package.json`.
- De CSS gebruikt alleen tokens uit `thema.css`. Een nieuw token komt onderaan in `thema.css`.
- Toegankelijk vanaf het begin: rol en naam die een schermlezer vindt, een zichtbare focus, contrast volgens WCAG 2.2 AA.
  De apps toetsen dat met axe op elk scherm.
- Zet de bouwsteen in `overzicht/overzicht.tsx` en leg het overzicht opnieuw vast met
  `pnpm schermenboek bouwstenen`. Verandert een gedeelde bouwsteen hoe schermen eruitzien, leg dan ook de schermen
  van de apps opnieuw vast (zie `docs/ontwerp/schermen/README.md`).
- Geen nieuwe dependency zonder ADR; een kandidaat van NL Design System valt onder ADR-0007.
