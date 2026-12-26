# Design system

Het thema en de bouwstenen van de werkplek en het portaal, op basis van NL Design System (ADR-0007). Dit pakket is
de bron: een ontwerptool gebruikt wat hier staat, maar is nooit de enige plek. Een latere huisstijl is een andere
waarde voor dezelfde tokens.

Alle bouwstenen op één pagina, elk met een voorbeeld: `docs/ontwerp/schermen/bouwstenen/`, gemaakt met
`pnpm schermenboek bouwstenen` uit `overzicht/`.

## Mijn werkvoorraad als voorbeeld

Start vanuit de hoofdmap met `pnpm --filter @uitvoeringsplatform/werkplek exec vite --config ../../packages/design-system/overzicht/vite.config.mjs`.
Open op het getoonde adres `/?voorbeeld=werkvoorraad`. Op `/` staat het bestaande overzicht.

Kies **Vandaag** en volg **M-4** naar de termijnuitleg. Ga terug naar de lijst en wissel tussen **Huidig thema**
en **Variant A**. De selectie blijft staan. Zoek nu naar **M-8** en kies **Zoek in alle meldingen**. Met
**Terug naar Vandaag** herstel je in één keer je termijnkeuze en maak je het zoekveld leeg. **Alles wissen**
herstelt de oorspronkelijke lijst. Beide acties brengen de focus terug naar het zoekveld.

De zoekfunctie vergelijkt delen van het meldingnummer en negeert hoofdletters, spaties en koppeltekens.
De zoektekst blijft in het geheugen van deze pagina. **Oppakken** en **Herstel** veranderen alleen dit voorbeeld
tot je de pagina herlaadt. De vijf fictieve meldingen gebruiken de [voorbeelden van de werkplek](../../apps/werkplek/src/voorbeelden/werkvoorraadregel.ts).
Er zijn geen API-verzoeken, termijnberekeningen, tellers of opgeslagen wijzigingen.

- Variant A is voorlopig de standaard van de werkplek (ADR-0007, aanvulling 2026-12-26). De app zet `uitvoeringsplatform-werkplek`
  één keer, op `body` naast `uitvoeringsplatform-thema`; een scherm zet zelf geen thema aan. Op hetzelfde element, omdat de
  afhankelijke NL Design System-tokens dan meteen de juiste waarden gebruiken. Het portaal volgt later.
- Houd de vier keuzes zichtbaar, de datums volledig en de knoppen minimaal 2,75 rem hoog. De beschikbare ruimte
  van de tabel bepaalt wanneer de cellen per melding onder elkaar komen.
- Houd gemeente, peildatum, doel en dat de raadpleging in de audittrail komt zichtbaar; de uitleg erbij mag één klik verder staan. Uitloggen blijft bij de sessie in
  de werkplek. In het voorbeeld zonder sessie staan op die plek de twee themaknoppen.
- Gebruik de bestaande bouwstenen en de kandidaat-Button. De voorbeeldlinks en termijnteksten gebruiken
  de tokens van Link en DataBadge. De werkplek gebruikt bij integratie de kandidaten die daar al beschikbaar zijn.

De [afbeeldingen voor telefoon en laptop](../../docs/ontwerp/schermen/README.md#mijn-werkvoorraad-als-voorbeeld)
maak je opnieuw met `pnpm schermenboek bouwstenen/werkvoorraad`.

### Lange lijst en compacte tabel

Open `/?voorbeeld=werkvoorraad&lijst=groot` voor een langere proef met 64 fictieve meldingen. Kies **Vandaag**,
zoek naar **M-550** en probeer dezelfde terugweg. Het voorbeeld gebruikt extra nummers met de bestaande
termijnteksten van M-3 en M-1. Ook hier blijft M-8 onderaan staan.

De optionele `variant="overzicht"` op Kaart en Tabel past bij een lijst met acties. In een smalle tabel krijgt
een cel standaard een eigen regel met de kolomkop als label. Met `labelSmal` kun je die tekst inkorten.
Gebruik `smal: 'vrij'` voor herkenbare inhoud zoals een nummer, `'accent'` voor één signaal rechtsboven en
`'acties'` voor de laatste kolom met knoppen. De volgorde in de HTML en de oorspronkelijke kolomkoppen
blijven behouden. Een formulier in `rij.onder` houdt de volle breedte. Zonder de variant blijven de standaardkaart
en de gewone tabel gelijk.

## Wat je waar vindt

| Wat | Waar | Waarvoor |
| --- | --- | --- |
| Het thema | `src/thema.css`, als `@uitvoeringsplatform/design-system/thema.css` | De tokens (`--uitvoeringsplatform-*`, en de `--nl-*` van de kandidaten), plus een paar patronen zonder eigen bouwsteen. De app zet de klasse `uitvoeringsplatform-thema` op `body`, de werkplek ook `uitvoeringsplatform-werkplek` voor de nieuwe stijl |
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
| Kop | `kop` | De balk boven elk scherm: titel, de domeinen waarin je werkt, handelingen die overal gelden, zoals uitloggen, en de navigatie tussen de schermen | Een `header` met per soort links een `nav` met een eigen naam. De titel is geen kop: de kop van niveau 1 hoort bij het scherm. `huidig` zet `aria-current`: `page` bij een scherm, `true` bij een domein. De domeinen staan er vanaf twee |
| Mededeling | `mededeling` | Tekst die opvalt: uitleg bij het hele scherm (`neutraal`), een bevestiging (`info`) of een fout (`fout`) | De soort bepaalt alleen de opmaak; de tekst zegt zelf wat er is (WCAG 1.4.1). Geef `rol` alleen als de mededeling verschijnt na een handeling of bij het laden: `alert` voor een fout, `status` voor een bevestiging |
| Kaart | `kaart` | Een afgebakend blok met een eigen kop, zoals de hulpvraag of de termijnen op een zaak | Een `section` met de kop als naam. Kies het kopniveau onder de kop waarin de kaart staat (standaard 2). Met `id` een anker, voor een link als `#kennisgeving` |
| Tabel | `tabel` | Rijen met dezelfde kolommen, zoals een werkvoorraad | Het bijschrift is de naam van de tabel; zet het alleen verborgen als een kop erboven al zegt wat de tabel is. Een kolom met knoppen krijgt een verborgen kop. Iets onder een rij (`onder`) staat in een eigen rij over alle kolommen |
| Veld | `veld` | Een invoerveld met label, uitleg en fout | Het invoerelement maakt de app zelf en krijgt de koppeling mee (`<textarea {...koppeling} />`): het ID, `aria-describedby` naar uitleg en fout, en `aria-invalid` bij een fout. De opmaak geldt voor `textarea` en voor een `input` van het type `text`, `tel`, `search`, `email`, `date` of `file`; `uitvoeringsplatform-veld__kort` voor een korte waarde |
| Keuzegroep | `keuzegroep` | Eén keuze uit een paar vaste waarden, als keuzerondjes | Een `fieldset` met een legenda; uitleg en fout beschrijven de groep. Standaard verticaal. Met `indeling="horizontaal"` lopen de opties door op een nieuwe regel. Met `uitgeschakeld` zet je de hele groep uit. Een lange of wisselende lijst is een keuzelijst |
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
