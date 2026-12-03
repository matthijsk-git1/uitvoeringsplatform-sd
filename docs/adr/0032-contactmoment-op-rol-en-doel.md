# ADR-0032: Contactmoment: autorisatie op rol en doel, zonder toewijzing

- Status: besloten
- Datum: 2026-11-12
- Beslisser: Matthijs (richting gekozen op 2026-11-12: optie A, het orakel als bewust risico; issue #133
  punt 2)

## Context

`.claude/rules/security.md` zegt: "Autorisatie op rol en toewijzing en doel, nooit op rol alleen." [F]
Bij het contactmoment (R-019) beslist de rol. Dat is besluit B1.1 in
`docs/context/wmo-melding/besluiten-briefing-b.md` (2026-10-23): elke consulent van de gemeente legt een
contactmoment vast; een contactmoment heeft geen toewijzing, dus de rol beslist [P]. Er was geen ADR voor
die afwijking, en het dreigingsmodel noemde het contactmoment niet [F]. Dit ADR legt de afwijking vast als
bewuste uitzondering, met wat er tegenover staat.

Wat er nu in de code staat (`apps/api/src/wmo-melding/application/contactmoment.ts`):

- [F] Twee use cases: vastleggen (`POST /contactmomenten`, doel `contact vastleggen`) en registreren als
  melding (`POST /contactmomenten/:id/melding`, doel `melding ontvangen`). Beide toetsen alleen of het doel
  bij de rol past (`toetsDoel`); de route eist de rol `consulent` (403 anders).
- [F] Het doel ligt vast per use case (ADR-0024). `toetsDoel` toetst dus een vaste waarde: in de praktijk
  beslist de rol. Het doel geeft vooral de auditregel betekenis.
- [F] Een contactmoment is geen melding: geen termijn, geen team, niet in de werkvoorraad (R-019). Een
  toewijzing bestaat alleen voor een melding, en ontstaat pas bij het verdelen (R-009, ADR-0027). Er is bij
  het vastleggen dus niets om op toe te wijzen.
- [F] De gemeente komt uit het token; het contactmoment staat in de database van die gemeente. Een
  consulent van een andere gemeente krijgt 404 bij registreren (`contactmoment.integratie.test.ts`).
- [F] Registreren kan ook voor het contactmoment van een collega. GC-034 gaat daar zelf van uit: consulent
  C-20 registreert melding M-1 bij K-1, dat Fatima (C-15) vastlegde. De integratietest doet hetzelfde
  (daan registreert dat van fatima).
- [F] Het antwoord op registreren noemt alleen het ID van het contactmoment en van de melding, de
  meldingsdatum en de bevestiging; geen persoonsgegevens. Wie registreert, krijgt de melding niet
  toegewezen: die gaat via de verdeelregel van het team (R-009), en inzien vraagt een toewijzing
  (ADR-0015).
- [F] Er is een orakel. Met een BSN dat de gemeente kent, geeft vastleggen 201 (`aanPersoon: true`, zonder
  naam). Met een BSN dat ze niet kent, 422 "de gemeente kent deze persoon niet". Een consulent kan zo per BSN
  nagaan of de gemeente die persoon kent.
- [F] Elke weigering met een BSN schrijft een auditregel `contactmoment vastleggen geweigerd`, met doel
  `contact vastleggen`, in de eigen gemeente. Het BSN staat niet in die regel (ADR-0024); de regel noemt een
  ID dat geen contactmoment werd. Geborgd in `contactmoment.test.ts` en in `contactmoment.integratie.test.ts`
  (eigen gemeente en andere gemeente).
- [F] "Kent" betekent: er staat een persoon met dat BSN in de gemeentedatabase. Die tabel deelt de gemeente
  over de domeinen (ADR-0024). Een persoon ontstaat daar nu bij een melding (koppelen, R-006).
- [A] Het antwoord "bekend" zegt dus dat de persoon eerder iets met de gemeente in het sociaal domein had.
  Dat is gevoelig.
- [Q] De grondslag van het doel `contact vastleggen` is open (besluit B1.2); de privacy officer toetst.

## Opties

### Optie A: rol en doel, zonder toewijzing; het orakel bewust geaccepteerd

Elke consulent van de gemeente mag een contactmoment vastleggen, en elk contactmoment van de gemeente als
melding registreren. Het orakel blijft, en blijft traceerbaar via de audit.

- Voor: zo is het besloten (B1.1) en gebouwd; geen domeingedrag verandert. [F]
- Voor: GC-034 werkt zoals beschreven: de inwoner belt maandag opnieuw en treft een andere consulent, die
  het contactmoment van vrijdag registreert. [F]
- Voor: de consulent moet weten of het koppelen lukte. Anders denkt hij dat het contactmoment aan een
  persoon hangt, terwijl het anoniem is, en kan het later geen melding worden (GC-034). [P]
- Voor: wie registreert, krijgt geen persoonsgegevens terug en geen toegang tot de melding. [F]
- Tegen: een uitzondering op de regel uit `security.md`; de rol is de enige echte toets. [F]
- Tegen: een consulent kan BSN's proberen. De audit laat zien dat en hoe vaak, maar niet welk BSN. [F]

### Optie B: alleen wie het contactmoment vastlegde, mag het registreren

Registreren alleen als `vastgelegd_door` gelijk is aan de medewerker; vastleggen blijft op rol.

- Voor: registreren rust dan op een relatie met het contactmoment, dichter bij de regel. [P]
- Tegen: GC-034 kan niet meer: C-20 registreert daar het contactmoment van C-15. Golden cases wijzigt
  alleen een mens. [F]
- Tegen: bij ziekte of vakantie van wie het vastlegde, blijft de melding liggen terwijl de termijn al loopt
  vanaf het contactmoment (besluit B4). Dan is er een omweg nodig, bijvoorbeeld via de teamleider. [A]
- Tegen: het orakel zit bij vastleggen, en dat verandert niet. [F]

### Optie C: optie A, en het orakel dichten

Bijvoorbeeld: bij een onbekend BSN hetzelfde antwoord als bij een bekend, en het contactmoment anoniem
vastleggen; of een snelheidslimiet per consulent.

- Voor: een consulent hoort niet meer of de gemeente een BSN kent. [P]
- Tegen: hetzelfde antwoord verandert domeingedrag: R-019 zegt 422, en de consulent zou denken dat het
  contactmoment aan een persoon hangt. Dan kan het later geen melding worden (GC-034). [F]
- Tegen: een nieuwe persoon aanmaken om het verschil te verbergen gaat tegen de uitwerking van B1 in (geen
  nieuwe persoon voor een informatievraag; minimale gegevensverwerking, B-020 art. 5 lid 1 onder c). [F]
- Tegen: een snelheidslimiet maakt het orakel trager, niet dicht; de API heeft nog geen snelheidslimiet
  (dreigingsmodel werkvoorraad, D2). Het vraagt een eigen ontwerp en een besluit. [P]

## Besluit

Optie A. "De rol beslist" is bij het contactmoment een bewuste uitzondering op de regel uit `security.md`,
omdat een contactmoment per definitie nog geen toewijzing heeft. Het orakel is een bewust geaccepteerd
risico, traceerbaar via de audit. `security.md` blijft zoals hij is; dit ADR is de uitzondering.

De uitzondering geldt alleen voor deze twee use cases, en alleen met wat er nu tegenover staat:

- de rol `consulent` in het token, en de gemeente uit het token: alleen de eigen gemeentedatabase [F];
- een vast doel uit de gesloten lijst per use case (ADR-0024) [F];
- een auditregel bij elke vastlegging aan een persoon, bij elke weigering met een BSN, bij elke registratie
  en bij elke geweigerde registratie [F];
- geen persoonsgegevens in een antwoord: geen naam, geen BSN, alleen `aanPersoon` [F];
- registreren als melding geeft geen toegang tot de melding; die volgt de verdeelregel en de toewijzing
  (R-009, ADR-0015) [F].

Registreren van het contactmoment van een collega valt onder dezelfde uitzondering: elke consulent van de
gemeente mag het (GC-034). Het gedrag verandert niet.

[P] Een nieuwe handeling op contactmomenten (inzien, zoeken per persoon, wijzigen) valt hier niet onder en
vraagt een eigen besluit. Zoeken per persoon (een [Q] in B1.5) zou het orakel groter maken.

## Gevolgen

- Positief: de afwijking van `security.md` staat op papier, met de reden en de grenzen; het dreigingsmodel
  noemt het orakel (`docs/dreigingsmodel/contactmoment.md`). [F]
- Positief: geen code- of gedragswijziging; een integratietest borgt nu ook de auditregel bij een onbekend
  BSN in de eigen gemeente. [F]
- Negatief: een consulent kan nagaan of de gemeente een BSN kent. De audit toont wie het probeerde, wanneer
  en hoe vaak, niet welk BSN. [F]
- Negatief: de auditregel `contactmoment vastleggen geweigerd` maakt geen onderscheid tussen een onbekend
  BSN en een onbekend kanaal of onderwerp met een BSN erbij. [F]
- [Q] Wie de audit op patronen naloopt (veel weigeringen door één consulent); er is geen signaal of alarm.
- [Q] De grondslag van `contact vastleggen` (besluit B1.2), en de bewaartermijn (B1.4).
- [Q] Of `security.md` naar deze uitzondering moet verwijzen; dat beslist de eigenaar.
- Omkeerbaarheid: hoog. Optie B of C later is een wijziging in de use case en de tests; de audit blijft
  zoals hij is (append-only). Optie B vraagt wel eerst een besluit over GC-034. [P]

## Aanvulling (2026-12-03): de weigering met een BSN bij een vormfout (#261)

- [F] Tot nu toe gold "elke weigering met een BSN schrijft een auditregel" alleen in de use case. Weigerde de
  Zod-controle in de controller de body (400), bijvoorbeeld een geldig BSN met een te lang kanaal of een veld dat
  niet bestaat, dan kwam er geen regel. Vanuit het scherm niet te bereiken, met een directe aanroep van de API wel.
- [F] Nu schrijft de controller bij die 400 eerst één auditregel `contactmoment vastleggen geweigerd` via de use
  case (`weigerVormMetBsn`), met doel `contact vastleggen` en een ID dat geen contactmoment werd; het BSN staat niet
  in de regel en niet in het antwoord. Getest in `contactmoment.test.ts` en `contactmoment.integratie.test.ts`.
- [F] Besluit van de eigenaar (Matthijs, 2026-12-03): dat geldt alleen voor een geldig BSN (negen cijfers die de
  elfproef halen). Een nummer dat de elfproef niet haalt, is geen BSN (R-006); die 400 blijft zonder auditregel,
  zodat een tikfout geen regel in de audit geeft.
