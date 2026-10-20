# Statusmodel Wmo-melding: voorstel en besluiten

Voorstel voor het statusmodel van een melding, nodig voor het scenario "Een consulent pakt een
taak op" (`tests/specificaties/werkvoorraad.feature`). Stand 2026-10-16: S1 t/m S5 besloten
door Matthijs zoals voorgesteld. Verwerkt als R-004 in `regels.md` en in `woordenlijst.md`.
De golden cases GC-012 t/m GC-015 zijn op 2026-10-17 toegevoegd.

## Wat de bronnen zeggen

- De Wmo regelt geen statussen van een melding. Ze regelt wat er na een melding moet
  gebeuren: een ontvangstbevestiging en een onderzoek binnen zes weken (B-001, art. 2.3.2
  lid 1) [F]. Na het onderzoek kan een aanvraag volgen (B-001, art. 2.3.2 lid 9) [F]; die valt
  buiten deze context.
- Een statusmodel is daarom een productkeuze [P], geen wettelijke regel. Een `I-`bron is hier
  genoeg (ADR-0013), maar geen van de interne bronnen beschrijft een statusmodel voor de
  melding:
  - I-002 noemt fasen in het meldingsproces, waaronder "Hersteltermijn". Welke fasen er zijn
    en hoe ze in elkaar overgaan, staat niet in de samenvatting [Q].
  - I-004: een medewerker beslist na binnenkomst of er een melding wordt geregistreerd. Dat
    ligt vóór de registratie en dus vóór dit statusmodel.
- Vaste grenzen uit de context (`README.md`, R-001):
  - Een status of procesfase zet de wettelijke onderzoekstermijn niet stil (B-001; I-002,
    I-003).
  - De werkvoorraad bevat de meldingen die nog niet zijn afgerond (woordenlijst).
  - Toegang hangt af van de rol `consulent` en de toewijzing; weigeren geeft 404 en komt in
    de audit van de eigen gemeente (ADR-0015).

## Voorstel

### S1 Status staat los van toewijzing [P]

- De status zegt hoe ver de behandeling is. De toewijzing zegt wie de melding behandelt en is
  de grondslag voor toegang (woordenlijst, ADR-0015). Die twee houden we gescheiden.
- Alternatief: één veld met "niet toegewezen", "toegewezen" en "in behandeling". Dat mengt
  toegang en voortgang; bij herverdelen (later, teamleider) moet de status dan ook wijzigen.
- Gevolg: een melding kan `nieuw` zijn en al toegewezen. Dat is precies de begintoestand in
  het scenario.

### S2 Drie statussen [P]

| Status | Code | Betekenis | In de werkvoorraad |
| --- | --- | --- | --- |
| Nieuw | `nieuw` | Geregistreerd, nog door niemand opgepakt. Begintoestand. | Ja |
| In behandeling | `in behandeling` | Een consulent heeft de melding opgepakt en werkt aan het onderzoek. | Ja |
| Afgerond | `afgerond` | Het onderzoek is afgerond. Eindtoestand. | Nee |

- `in behandeling` is letterlijk de tekst uit het scenario.
- `afgerond` nemen we op omdat de woordenlijst de werkvoorraad al zo afbakent. De overgang
  ernaartoe bouwen we nu niet: wat "afgerond" inhoudt (verslag, aanvraag, intrekking) valt
  grotendeels buiten deze context en buiten de eerste vier weken [Q].
- Bewust niet nu: een fase "Hersteltermijn" (I-002), "ingetrokken" of "wacht op inwoner".
  Daar is nog geen bron of scenario voor. Komt er een, dan via een nieuw voorstel.

### S3 Overgangen [P]

| Van | Naar | Handeling | Wie | Nu bouwen |
| --- | --- | --- | --- | --- |
| (registratie) | `nieuw` | Melding registreren | Buiten deze PoC-stap; testdata | Ja, als standaardwaarde |
| `nieuw` | `in behandeling` | Oppakken | De consulent aan wie de melding is toegewezen | Ja |
| `in behandeling` | `afgerond` | Afronden | De toegewezen consulent | Nee [Q] |
| `in behandeling` | `nieuw` | Teruggeven | Nog te bepalen | Nee [Q], samen met de teamleider |

- Elke andere overgang is niet toegestaan. `afgerond` is definitief.
- Oppakken mag alleen met de rol `consulent` en als de melding aan jou is toegewezen. Anders
  404, met een auditregel `oppakken geweigerd` in de eigen gemeente, net als bij inzien
  (ADR-0015).
- Een teamleider kan niet oppakken; die rol heeft nu geen toegang tot meldingen (ADR-0015).

### S4 Opnieuw oppakken is idempotent [P]

- Pakt de toegewezen consulent een melding op die al `in behandeling` is, dan blijft de status
  staan en is het antwoord gewoon succesvol. Er wijzigt niets, dus er komt geen tweede
  auditregel `oppakken`.
- Oppakken van een `afgerond`e melding wordt geweigerd: een conflict, geen 404, want de
  consulent heeft wel toegang [P]. Ook die poging krijgt een auditregel `oppakken geweigerd`,
  net als een weigering omdat de melding niet is toegewezen.
- Wijzigt de melding tussen lezen en schrijven (status of toewijzing), dan ook een conflict;
  de statuswijziging en haar auditregel gaan in één transactie.
- Alternatief: ook bij `in behandeling` weigeren. Dat geeft fouten bij dubbelklikken en
  opnieuw proberen na een netwerkfout, zonder dat het iets beschermt.

### S5 Audit bij oppakken [P]

- Een geslaagde overgang schrijft één auditregel: handeling `oppakken`, objecttype `melding`,
  het ID van de melding, de consulent als actor, doel `melding behandelen` (sinds ADR-0024 `onderzoek`, R-005). Het
  tijdstip zet de database. Daarmee is de laatste stap van het scenario gedekt ("met doel en tijdstip").
- Het antwoord op oppakken bevat alleen ID en nieuwe status, geen gegevens van de inwoner.
  Daarom is er geen aparte regel `raadplegen` nodig.
- Een tijdstip "opgepakt op" in de meldingtabel is niet nodig; de audit legt het vast. Moet
  de werkplek het tonen, dan komt het er later bij [A].

### S6 Status en termijn [F]/[P]

- De status verandert niets aan de onderzoekstermijn, de termijnstatus of de sortering
  (R-001, R-002, R-003). De termijn loopt vanaf de meldingsdatum, ongeacht wanneer iemand de
  melding oppakt [F] (B-001, art. 2.3.2 lid 1; R-001 besluit B4).
- De werkvoorraad toont de status als extra gegeven bij elke melding [P].

## Gevolgen voor de code

- Migratie 0003: kolom `status` in `melding`, tekst, verplicht, standaard `nieuw`, met een
  check op de drie waarden. Bestaande meldingen worden `nieuw`.
- Domein: een pure functie die bij een status en een handeling de nieuwe status of een
  weigering geeft, in `apps/api/src/wmo-melding/domain/`.
- Use case en route voor oppakken, met autorisatie en audit zoals hierboven. Of het een
  `POST` of `PUT` wordt, regelt de API-driver; het scenario noemt geen HTTP.
- Werkvoorraad en melding inzien geven de status mee.
- Het scenario gaat van `UITGESTELD` naar `UITGEVOERD` in `tests/scenarios.ts`.

## Golden cases

Oorspronkelijk als concept voorgesteld; op 2026-10-17 door Matthijs toegevoegd in
`golden-cases/`. Daar staat de geldende tekst; dit is de samenvatting van het voorstel.

- GC-012 Oppakken van een nieuwe melding: `nieuw` + oppakken door de toegewezen consulent →
  `in behandeling`, één auditregel `oppakken` met doel `melding behandelen`.
- GC-013 Opnieuw oppakken: `in behandeling` + oppakken door dezelfde consulent →
  `in behandeling`, geen nieuwe auditregel (S4).
- GC-014 Afgerond is definitief: `afgerond` + oppakken → geweigerd, status blijft
  `afgerond` (S3, S4).
- GC-015 Oppakken verandert de termijn niet: melding van 2026-10-12, opgepakt op 2026-11-16 →
  einde onderzoekstermijn blijft 2026-11-23, termijnstatus op 2026-11-16 blijft `let op`
  (S6; dezelfde data als het sorteerscenario).

## Besluiten

Genomen op 2026-10-16: 1 t/m 4 zoals voorgesteld. 5 op 2026-10-17: toegevoegd.

1. S1: status los van toewijzing (voorstel) of één gecombineerd veld.
2. S2: de drie statussen en hun namen; `afgerond` wel definiëren maar de overgang nog niet
   bouwen.
3. S4: opnieuw oppakken idempotent (voorstel) of weigeren.
4. S5: het doel `melding behandelen` in de audit.
5. GC-012 tot en met GC-015: toevoegen, aanpassen of laten.

## Open vragen

- [Q] Welke fasen kent het meldingsproces in de praktijk (I-002), en welke daarvan moeten
  zichtbaar zijn in de werkvoorraad?
- [Q] Wanneer is een melding afgerond: na het verslag, na een aanvraag, na intrekking? Nodig
  voor de overgang naar `afgerond`.
- [Q] Teruggeven en herverdelen: wie mag dat, en wat gebeurt er met de status? Hoort bij het
  besluit over de teamleider.
