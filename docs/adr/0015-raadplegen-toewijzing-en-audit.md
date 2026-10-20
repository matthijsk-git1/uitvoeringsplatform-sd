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
