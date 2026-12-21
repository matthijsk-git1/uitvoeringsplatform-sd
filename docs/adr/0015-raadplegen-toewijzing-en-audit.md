# ADR-0015: Raadplegen: toewijzing, 404 bij weigeren, audit per melding, peildatum als parameter

- Status: besloten
- Datum: 2026-10-16
- Beslisser: Matthijs (akkoord via het plan voor de werkvoorraad)

## Context

De eerste routes met gegevens komen eraan: de werkvoorraad van een consulent en het inzien van
één melding (`tests/specificaties/werkvoorraad.feature`). `.claude/rules/security.md` eist:
- autorisatie op rol, toewijzing en doel, nooit op rol alleen, en bij twijfel weigeren;
- een auditregel bij elke raadpleging (wie, wat, wanneer, gemeente, doel), append-only.

Scenario 5 eist dat een geweigerde poging uit een andere gemeente in de audit van de eigen
gemeente staat, en niet in die van de andere. De woordenlijst zegt over de peildatum: "altijd
expliciet meegegeven".

## Opties

### Weigeren: 403 of 404
- 403 voor "bestaat, maar niet van jou": verraadt dat de melding bestaat.
- 404 voor zowel "bestaat niet in jouw gemeente" als "niet aan jou toegewezen": verraadt niets.

### Audit: per lijst of per melding
- Eén regel per opgevraagde werkvoorraad: weinig regels, maar onduidelijk welke meldingen
  iemand zag.
- Eén regel per getoonde melding: precies wie welke melding zag.

### Peildatum
- Altijd verplicht, alleen de serverklok, of een optionele parameter met vandaag als standaard.

## Besluit

- Toegang tot een melding alleen met de rol `consulent` en als die melding aan jou is
  toegewezen (`toegewezen_aan` = intern ID uit het token).
- Weigeren geeft **404**, zowel bij een onbekende melding (ook die van een andere gemeente) als
  bij een melding die niet aan jou is toegewezen.
- Audit: een regel per getoonde melding (`raadplegen`) en een regel per geweigerde poging
  (`raadplegen geweigerd`), altijd in de audit van de **eigen** gemeente. Het doel ligt vast per
  route: `werkvoorraad bekijken` en `melding inzien`. (Sinds ADR-0024 beide `onderzoek`, R-005.)
- Peildatum: een optionele parameter `peildatum=JJJJ-MM-DD`; zonder parameter vandaag in
  Nederlandse tijd. De klok wordt alleen gelezen in `apps/api/src/klok.ts`.
- Kan de einddatum niet bepaald worden (een jaar buiten de feestdagentabel), dan blijft de
  melding zichtbaar, zonder einddatum en status maar met een uitleg, onderaan in de lijst [P].

## Gevolgen

- Positief: de toegang hangt af van de toewijzing, niet alleen van de rol; elke raadpleging en
  elke geweigerde poging is per melding terug te vinden.
- Negatief: een 404 maakt het voor een consulent niet zichtbaar dat een melding wel bestaat
  maar bij een collega ligt.
- Negatief: een audit per melding geeft veel regels bij grote werkvoorraden [A].
- De werkvoorraad van een team en 404 met auditregel ook bij een verkeerde rol: voorgesteld in
  ADR-0020.
- Omkeerbaarheid: hoog; de keuzes zitten in de use cases en de controller.

## Aanvulling (2026-12-22): lezen buiten de feestdagentabel, en de tabel op tijd aanvullen (#505)

Akkoord van Matthijs op 2026-12-21, op het voorstel bij #505.

- [F] Alleen de werkvoorraad en de zaak in de werkplek toonden een onbekende termijn. "Mijn zaken", één zaak en de
  aanvraag in het portaal, Besluit voorbereiden, Besluiten en vaststellen gaven een fout bij een datum buiten de
  tabel (2026 tot en met 2028); één oude zaak liet een hele lijst mislukken.
- **Lezen:** is een termijn niet te bepalen, dan is haar einddatum `null` en toont het scherm "onbekend" met een
  uitleg, op elke plek (`binnenDeTabel` in `domain/feestdagen.ts`). De lijst Besluiten zet zo'n zaak onderaan, zoals
  de werkvoorraad. Na het vaststellen is dan ook onbekend of het binnen de beslistermijn was. De inwoner leest niet
  waarom; de medewerker wel [P].
- **Schrijven:** melden, een contactmoment als melding registreren, aanvragen en bekendmaken geven de inwoner een
  datum. Daar blijft het een fout en verandert er niets: er wordt geen datum gegokt. Zonder 2029 in de tabel lukt
  melden en bekendmaken niet vanaf 2028-11-18, en aanvragen niet vanaf 2028-12-16. Ook de ketenverzender houdt de fout.
- R-016 zonder te bepalen einde van de onderzoekstermijn: aanvragen kan als het onderzoek is uitgevoerd, en anders niet
  [P]. Dat raakt alleen een lopende zaak van vóór 2025-11-20 zonder verslag; die bestaan nu niet.
- **Een jaar gaat nooit uit de tabel.** Een zaak blijft langer dan haar termijn (R-034 van archief). Zo blijft elke zaak
  vanaf 2026 te openen met haar eigen termijnen.
- **Waarschuwen:** `scripts/ci/controleer-feestdagentabel.mjs` faalt in `pnpm controle` vanaf acht weken voor het einde
  van de tabel (nu 2028-11-06), en als er een jaar ontbreekt. De workflow `feestdagentabel` kijkt elke maandag en maakt
  vanaf 26 weken voor het einde (nu 2028-07-03) één issue met wat er moet gebeuren. Dit is stap 4.9 uit
  `docs/reviews/2026-10-28-herstel-en-bewijsplan.md` (T-23).
- **Aanvullen:** Claude bereidt de pull request voor met de bronnen, Matthijs keurt hem goed. Eén tabel voor alle
  gemeenten: de feestdagen staan in de Algemene termijnenwet (B-006).
- [Q] Verschijnt het besluit tot gelijkstelling voor 2029 (de opvolger van B-009) te laat, vullen we 2029 dan aan zonder
  die dagen? Een termijn kan dan een dag te vroeg eindigen.
- Afgewogen: geen termijn tonen bij een afgeronde zaak. Dat helpt een lopende zaak en de lijst Besluiten niet, en
  verbergt een termijn die wel te bepalen is.
