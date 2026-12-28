# ADR-0052: De gemeente beheert zelf haar inrichting, met een ingangsdag

- Status: besloten
- Datum: 2026-12-28
- Beslisser: Matthijs (akkoord 2026-12-28 op het voorstel "de gemeente beheert zelf haar inrichting": eerst dit ADR en de ondertekening; AUD-014,
  AUD-072 en AUD-106)

## Context

- [F] De beheerder ziet de inrichting van de gemeente (R-050), maar wijzigt zelf alleen teams en welk team nieuwe zaken krijgt (R-023). Al het andere
  doet de leverancier, met de beheerrol van de database: met SQL of met het commando `inrichten` (ADR-0051).
- [F] Een wijziging werkt direct door. Een ingangsdag is er alleen voor de bedragen van Inkomen (ADR-0048) en voor het stoppen van een product of
  aanbieder (ADR-0051, aanvulling 2026-12-25).
- [F] Een aangeboden besluit legt vast welke ondertekening er toen gold, en vervalt als die verandert (ADR-0037, aanvulling 2026-12-24; ADR-0042 en
  ADR-0047).
- [F] De BIO2, de norm voor informatiebeveiliging bij de overheid, vraagt conflicterende taken te scheiden (B-107, 5.03) en wijzigingen gecontroleerd door te voeren (8.32). Ze
  zegt niet voor welke wijziging een tweede persoon nodig is. Welke dat bij ons zijn, is een eigen keuze [P].

## Opties

### Wie keurt een wijziging goed

1. Altijd een tweede persoon. Dat remt ook gewoon werk, zoals een andere functienaam onder een besluit.
2. Nooit. Dan zet één persoon een controle uit die een inwoner beschermt.
3. Alleen bij wat een controle uitzet of het geld van een inwoner raakt. Al het andere wijzigt de beheerder direct.

### Hoe een ingangsdag werkt

A. De kolommen laten staan en 's nachts omzetten wat er ingaat. De lezers veranderen niet, maar het is een taak die kan uitvallen, en dan tekent de
   verkeerde persoon zonder dat iemand het merkt.
B. Een eigen tabel die alleen groeit, met per rij een ingangsdag. Wat er geldt, volgt uit de rijen. Geen taak, en wat er stond blijft staan. Elke lezer
   moet wel mee.
C. Zoals B, met in de database een view van wat er vandaag geldt. Dan beslist de klok van de database, en die van de toepassing niet; een test kan geen
   andere dag kiezen (ADR-0015).

## Besluit

Optie 3 en optie B [P].

### Wat de gemeente zelf beheert

- **Direct, door de beheerder:** de ondertekening per domein; de voorzieningen, producten en aanbieders, met een laatste dag; en de signaalgrenzen, binnen
  vaste grenzen. De teamleider beheert de verdeelregel van het eigen team.
- **Met goedkeuring van een tweede persoon:** de toets van de Wmo uitzetten, toestaan dat een voorbereider vaststelt, toestaan dat een inwoner voor een
  ander meldt, en het beleid voor bijzondere bijstand. Een controle weer aanzetten kan direct. De tweede persoon krijgt een eigen rol, `goedkeurder`, en is nooit wie de
  wijziging voorstelde.
- **Alleen om te lezen:** de naam en de code van de gemeente, of een domein aan staat, wettelijke termijnen, landelijke bedragen, bewaartermijnen, en
  rollen en doelen.
- Deze indeling verandert met de ervaring. Of een onderdeel goedkeuring vraagt, komt daarom op één plek in de code te staan.

De volgorde is: de ondertekening (nu), het aanbod, de verdeelregels en signaalgrenzen, en dan het goedkeuren. Elk krijgt een eigen aanvulling bij dit ADR.

### Wat voor elk onderdeel geldt

- Een wijziging heeft een ingangsdag: vandaag of later, nooit eerder.
- Wat nog moet ingaan, is in te trekken. Wat al geldt, zet de beheerder terug met een nieuwe wijziging met de vorige waarden.
- Vooraf staat erbij wat de wijziging raakt, in aantallen en zonder zaken.
- De beheerder ziet de laatste wijzigingen, met wie en wanneer. De geschiedenis zelf blijft dicht (ADR-0051).
- Het commando `inrichten` laat staan wat de gemeente zelf beheert, en meldt het verschil met het bestand. Het vult alleen wat er nog niet is. In een
  noodgeval zet `--ook-wat-de-gemeente-beheert` het wel goed. Dat staat dan op naam van de beheerrol in de geschiedenis en de audit.

### De ondertekening (stap 1, migratie 0117)

- De tabel `ondertekening` vervangt zes kolommen van `gemeente_instelling`. Eén rij per vastlegging, per domein. Ze groeit alleen, ook voor de
  beheerrol. Per ingangsdag telt de laatst vastgelegde rij; een rij `ingetrokken` haalt weg wat er op die dag zou ingaan.
- De regel staat op één plek, `ondertekening/domain/ondertekening.ts`. Alle domeinen lezen haar daar, met de dag van de toepassing. De database bewaakt
  zelf dat een ingangsdag niet vóór de dag van vastleggen ligt.
- De functie en het mandaatbesluit zijn allebei verplicht: zonder een van beide stelt niemand een besluit vast (R-030 van wmo-aanvraag).
- `teambeheer_<gemeente>` leest en voegt toe. De rollen van de domeinen lezen alleen.
- Op de ingangsdag vervalt een aangeboden besluit met de vorige ondertekening vanzelf, en biedt de consulent het opnieuw aan. Dat werkte al zo.

## Gevolgen

- Positief: een gemeente regelt een andere manager of een nieuw mandaatbesluit zelf, op tijd, en ziet wie wat deed.
- Positief: er is geen taak die op de ingangsdag moet draaien.
- Negatief: de ondertekening heeft geen tweede persoon. Een vergissing van één beheerder staat onder elk besluit, tot iemand het ziet. Een vastgesteld
  besluit verandert daarna niet meer.
- Negatief: op de ingangsdag komt er werk bij voor de consulenten die een besluit aanboden. Het scherm zegt hoeveel het er nu zijn; op de ingangsdag kan
  dat aantal anders zijn.
- Negatief: het aantal telt ook een aanbieding mee die al om een andere reden verviel, zoals een nieuwe versie van het verslag. Het is dus hoogstens te hoog.
- Na een herstel staat de ondertekening zoals in de back-up, zoals elke inrichting (ADR-0051). Een wijziging van daarna legt de beheerder opnieuw vast.
- De naam van een team en het team voor nieuwe zaken zet het commando `inrichten` nog wel terug (ADR-0051, aanvulling AUD-050). Opgelost in stap 2, tweede
  deel (hieronder).
- Van een ondertekening die er al stond, is niet bekend wie haar vastlegde en wanneer. Ze staat er als `beginstand`.
- [A] Voor een besluit telt het mandaat van de dag van vaststellen. Jurist.
- [Q] Is deze verdeling tussen direct en met een tweede persoon genoeg voor de BIO2? CISO van de gemeente.
- [Q] Hoelang de geschiedenis bewaard blijft (archivaris), en de grondslag voor de namen van beheerders erin (privacyfunctionaris). Beide staan al open bij
  ADR-0051.
- Omkeerbaarheid: redelijk. Down zet de waarden van vandaag terug in de kolommen, en weigert zolang er iets gepland staat. De geschiedenis blijft.

## Aanvulling 2026-12-28: een besluit houdt zijn aanbieder en product (stap 2, eerste deel; migratie 0118)

Akkoord van Matthijs op 2026-12-28 op het plan voor stap 2: eerst dit herstel, daarna de schermen waarmee de gemeente haar aanbod beheert.

### Context

- [F] Bij de Wmo hoort bij elke voorziening één product van één aanbieder. Dat stond nergens bij een aanbieding. Het systeem las het pas bij het maken
  van de toewijzing.
- [F] Nagespeeld op `main` (a7b84f23): de gemeente wijzigt de aanbieder na de goedkeuring, en vaststellen slaagt. De toewijzing gaat naar de nieuwe
  aanbieder, zonder dat iemand het ziet. De aanbieder stond pas na het bekendmaken op een scherm.
- [F] Per post zit er tijd tussen vaststellen en versturen. Een wijziging daartussen kwam ook in de toewijzing van een besluit dat al vaststond.
- [F] Bij Jeugd kiest de consulent de aanbieder in het concept en noemt het besluit hem. Alleen de productcode kon ongemerkt veranderen.
- Nu wijzigt alleen de leverancier het aanbod. Beheert de gemeente het straks zelf, dan komt dit vaker voor.

### Opties

1. Alles laten volgen: de toewijzing krijgt het aanbod van het moment van versturen. Zo was het. Niemand die het besluit nam, zag het.
2. Het aanbod vastleggen bij het aanbieden en daar altijd aan vasthouden, ook als de gemeente het daarna wijzigt. Dan gaat er nieuwe hulp naar een
   aanbieder waar de gemeente net van af wilde.
3. Het aanbod vastleggen bij het aanbieden, en de aanbieding laten vervallen als het verandert. Zoals bij de toets en de ondertekening (ADR-0037, aanvulling
   2026-12-24). Na het vaststellen ligt het vast.

### Besluit

Optie 3 [P].

- `aanbieding` krijgt de kolommen `aanbieder`, `categorie` en `code`; `jeugdaanbieding` krijgt `categorie` en `code`. De rechten veranderen niet.
- De vergelijking staat op één plek voor beide domeinen: `berichtenverkeer/domain/aanbod.ts`. Er komt een vierde reden bij waarom een aanbieding vervalt,
  `aanbod veranderd`. De volgorde is: verslag, gestopt product, aanbod, inrichting.
- De consulent, de toetser en de besluitvormer zien de aanbieder en het product voordat ze iets doen. De consulent stuurt mee wat er op het scherm stond;
  is dat niet meer zo, dan weigert aanbieden.
- De toewijzing van een vastgesteld besluit neemt over wat er bij de aanbieding staat. De AGB-code komt van de aanbieder zelf.
- Bij een aanbieding van vóór de migratie is niet bekend wat er gold. Er wordt niets ingevuld, en ze volgt het aanbod van nu, zoals bij migratie 0066.

### Gevolgen

- Positief: hulp gaat naar de aanbieder die de besluitvormer zag.
- Negatief: wijzigt de gemeente het aanbod, dan ligt er werk bij de consulent van elk besluit dat nog wacht. Bij een toets begint die opnieuw. Ook een andere
  productcode bij dezelfde aanbieder doet dat.
- Negatief: gaat een aanbieder failliet tussen het vaststellen en het versturen van de brief, dan gaat de toewijzing toch naar hem. [Q]
- [Q] Jurist: mag een toekenning naar een andere aanbieder gaan dan de cliënt verwachtte, en moet de beschikking de aanbieder noemen? In de Wmo
  noemt ze hem niet, bij Jeugd wel.
- Omkeerbaarheid: goed. Down haalt de kolommen weg; aanbiedingen volgen dan weer het aanbod van nu.

## Aanvulling 2026-12-28: de gemeente beheert zelf haar aanbod (stap 2, tweede deel; migratie 0119)

Akkoord van Matthijs op 2026-12-28 op het plan voor stap 2, met de vier geadviseerde keuzes hieronder.

### Context

- [F] Welke aanbieder welke hulp levert, met welk product, legt nu alleen de leverancier vast. Een wijziging werkt direct en overschrijft wat er stond.
- [F] Een contract gaat op een dag in. Hulp die daarna begint, hoort bij de nieuwe aanbieder, ook als het besluit eerder valt.
- [F] Een aanbieding vervalt al als het aanbod verandert (het eerste deel van deze stap), en een product kan al een laatste dag hebben (ADR-0051, aanvulling
  2026-12-25).

### Opties voor het datamodel

A. Eén nieuwe tabel voor de producten van de Wmo en Jeugd samen. Eén vorm, maar de verwijzing naar de voorziening vervalt, want die van Jeugd staan niet in
   de database. De geschiedenis van de oude tabellen hoort dan bij een naam die niet meer bestaat.
B. De twee tabellen houden en elk laten groeien, met een ingangsdag per rij. Dezelfde kolommen, en één regel in de code voor allebei.
C. De ingangsdag in een aparte tabel met alleen geplande wijzigingen, die een taak op de dag zelf verwerkt. Dat wees dit ADR al af.

### Besluit

Optie B [P].

- `voorziening_product` en `jeugdproduct` groeien voortaan alleen, ook voor de beheerrol. Elke rij is een vastlegging: de aanbieder, het product, de dag
  waarop ze ingaat en een laatste dag. Per ingangsdag telt de laatste rij; een rij `ingetrokken` haalt weg wat er op die dag zou ingaan.
- Een rij zonder ingangsdag geldt vanaf het begin. Zo komt mee wat er al stond, en zo vult het commando `inrichten` een nieuwe gemeente. De gemeente zelf
  geeft altijd een ingangsdag, vandaag of later. Dat bewaakt de database ook.
- Een laatste dag geven is een nieuwe rij vanaf vandaag, met hetzelfde product.
- De regel wat er op een dag geldt, staat op één plek voor beide domeinen: `berichtenverkeer/domain/aanbod.ts`. De database rekent hem niet na; een lijst
  krijgt de uitgerekende perioden mee.
- **De ingangsdag telt voor de dag waarop de hulp ingaat** (keuze 1), net als de laatste dag. Zonder ingangsdatum in het concept telt vandaag.
- **Een inwoner ziet een nieuwe voorziening meteen** (keuze 2), ook als het product later ingaat. Gaat de hulp eerder in dan het product, dan kan de
  consulent niet aanbieden (`product nog niet ingegaan`).
- **Een voorziening zonder lopend product is nog aan te vragen** (keuze 3), zoals het al was.
- **Er kijkt geen tweede persoon mee** (keuze 4), zoals hierboven besloten.
- `teambeheer_<gemeente>` voegt aan de vier tabellen toe, en wijzigt alleen de naam van een voorziening en de naam en de laatste dag van een aanbieder. De
  AGB-code staat vast. Verwijderen kan niemand. In de toepassing mag alleen de rol `beheerder` dit, met het doel `inrichting beheren`.
- Drie views geven het beheer wat het nodig heeft zonder zaken: aantallen aangeboden besluiten per product en ingangsdatum, aantallen aanvragen per
  voorziening, en de laatste wijzigingen met wie en wanneer. De beheerder krijgt alleen het totaal te zien.
- `inrichten` laat de aanbieders, voorzieningen en producten staan die er al zijn, en ook de naam van een team en het team voor nieuwe zaken (R-023). Het
  meldt het verschil. `--ook-wat-de-gemeente-beheert` zet ze wel goed, vanaf vandaag.

### Gevolgen

- Positief: de gemeente regelt een nieuw contract op tijd, en besluiten van vóór de ingangsdag gaan al naar de goede aanbieder.
- Negatief: een geplande wijziging laat een aangeboden besluit meteen vervallen als de hulp op of na de ingangsdag ingaat, en niet pas op die dag. De
  beheerder ziet vooraf hoeveel het er zijn.
- Negatief: dat aantal telt ook een aanbieding mee die al om een andere reden verviel, zoals een nieuwe versie van het verslag, net als bij de
  ondertekening. Het scherm zegt daarom "hoogstens". De database zou anders de regels van de besluiten moeten narekenen.
- Negatief: een tikfout in de naam van een voorziening staat meteen in het portaal. De naam is te verbeteren tot iemand haar aanvraagt.
- Negatief: vraagt iemand een voorziening aan waarvan het product stopte, dan loopt de consulent vast tot de beheerder een product vastlegt.
- Negatief: een verkeerde aanbieder valt pas op bij de consulent, die hem ziet voordat hij aanbiedt.
- Negatief: een product dat de gemeente per ongeluk toevoegde, gaat niet weg. Het krijgt een laatste dag, of het wordt vóór de ingangsdag ingetrokken.
- Na een herstel staat het aanbod zoals in de back-up, zoals elke inrichting (ADR-0051).
- [Q] Een aanbieder die failliet gaat, stopt hier op zijn vroegst vandaag. Wat er dan met lopende hulp gebeurt, valt buiten deze stap.
- [Q] De vraag voor de jurist uit het eerste deel blijft staan: mag hulp naar een andere aanbieder gaan dan de cliënt verwachtte?
- Omkeerbaarheid: redelijk. Down houdt per product de vastlegging van vandaag over, en weigert zolang er iets gepland staat.
