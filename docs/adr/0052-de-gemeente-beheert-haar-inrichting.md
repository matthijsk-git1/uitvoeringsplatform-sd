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
  vaste grenzen. De teamleider beheert de verdeelregel van het eigen team. (Gewijzigd: dat doet de beheerder; zie de aanvulling van 2026-12-29.)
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

## Aanvulling 2026-12-29: de beheerder kiest hoe een team verdeelt (stap 3, eerste deel; migratie 0120)

Akkoord van Matthijs op 2026-12-28 op het plan voor stap 3, met de drie geadviseerde keuzes. Daarna wijzigde hij één punt: de beheerder beheert de verdeelregel,
niet de teamleider.

### Context

- [F] Een team van de Wmo kan nieuwe meldingen zelf verdelen: op wijk of op aantal zaken (R-009, ADR-0027). Welke regel er geldt, legt alleen de leverancier vast. Een
  nieuwe versie werkt direct.
- [F] Een melding uit het portaal heeft geen wijkcode. Bij een regel op wijk krijgt zo'n melding dus nooit een consulent.
- [F] Gaat een regel in, dan verdeelt het systeem binnen vijf minuten ook wat er nog zonder consulent lag (ADR-0027, aanvulling AUD-045).
- [F] De beheerder ziet niet wie er afwezig is (BE-I1). Dat is een gegeven over een collega, en de teamleider houdt het bij.

### Opties: wie kiest

1. De teamleider, voor het eigen team. Die kent het werk, maar elke teamleider kan dan een ander beleid voeren, en de rechten op de inrichting gaan naar een tweede rol.
2. De beheerder, voor elk team. Eén plek en één rol voor de hele inrichting. De teamleider vraagt een wijziging aan de beheerder.

### Opties: het datamodel

A. Een ingangsdag bij elke versie van `verdeelregel`. De regel verandert niet van plek, en een toewijzing blijft verwijzen naar regel en versie.
B. Een nieuwe tabel die alleen groeit, zoals `ondertekening`. Dan verwijzen de toewijzingen van vroeger naar een andere tabel dan die van nu.

### Besluit

Optie 2 en optie A [P].

- `verdeelregel` krijgt een ingangsdag, `ingetrokken` en het tijdstip van vastleggen. Per ingangsdag telt de hoogste versie; een versie `ingetrokken` haalt weg wat er
  op die dag zou ingaan. Een versie zonder ingangsdag geldt vanaf het begin.
- De regel wat er op een dag geldt, staat op één plek: `wmo-melding/domain/verdeelregel.ts`. Het verdelen, de lijst met wat nog te verdelen is, de inrichting en het commando
  gebruiken hem, met de dag van de toepassing.
- De beheerder kiest tussen `caseload` en `geen`. De database weigert `wijk` voor `teambeheer_<gemeente>`, en een versie zonder ingangsdag ook.
- `teambeheer_<gemeente>` voegt versies toe en wijzigt niets. De app-rol leest alleen. In de toepassing mag alleen de rol `beheerder` dit, met het doel `inrichting beheren`.
  Geen nieuwe rol en geen nieuw doel.
- **De gevolgen vooraf** komen uit een functie in de database die alleen aantallen geeft: hoeveel consulenten meedoen, afwezig zijn of nooit inlogden. `teambeheer_<gemeente>`
  krijgt geen rechten op `afwezigheid`.
- **Twee beheerders tegelijk**: het scherm stuurt mee welke versie het laatst zag. Is er intussen een nieuwere, dan weigert het systeem. Bij de ondertekening en het aanbod
  gebeurt dat nog niet.
- De teamleider ziet op de teamwerkvoorraad welke regel er geldt.
- `inrichten` laat staan wat de gemeente koos. Een team dat nog nooit een regel had, krijgt die uit het bestand. De wijken van een regel op wijk neemt het commando wel over:
  die kan de gemeente niet zelf wijzigen.

### Gevolgen

- Positief: een gemeente zet het verdelen zelf aan of uit, op een dag die zij kiest, en ziet vooraf hoeveel werk er dan verdeeld wordt.
- Negatief: de teamleider, die de drukte ziet, moet een wijziging aan de beheerder vragen.
- Negatief: gaat een regel in, dan krijgen consulenten in één ronde alles wat er nog lag. Het scherm zegt vooraf hoeveel dat er nu zijn; op de ingangsdag kan dat aantal
  anders zijn.
- Negatief: wie van op wijk overstapt, kan zonder de leverancier niet terug naar op wijk. Het scherm zegt dat erbij.
- Negatief: bij een team met weinig consulenten is uit een aantal soms af te leiden wie er afwezig is. De beheerder ziet geen reden, want die bewaart het systeem niet.
- Na een herstel staat de verdeelregel zoals in de back-up, zoals elke inrichting (ADR-0051).
- [Q] Een wijk aan een team koppelen in plaats van aan één consulent (Matthijs, 2026-12-28). Eerst moet de wijkcode uit het adres komen (R-009).
  Beantwoord op 2026-12-29: de wijkcode komt uit het adres (R-081), en een wijk hoort bij een team (R-082). De verdeelregel op wijk bestaat niet meer, dus wat hierboven over
  op wijk staat, is vervallen (ADR-0027, derde aanvulling van 2026-12-29).
- Omkeerbaarheid: redelijk. Down laat gelden wat er vandaag geldt, en weigert zolang er iets gepland staat.

## Aanvulling 2026-12-29, deel 2: de signaalgrenzen (stap 3, tweede deel; migratie 0121)

Akkoord van Matthijs op 2026-12-28 op het plan voor stap 3, met de laagste en hoogste aantallen die daarin stonden.

### Context

- [F] Vier termijnen tonen `let op` als er nog een vast aantal dagen over is: 14, en bij het beslissen van de Wmo 5 (R-002, R-027, R-038 van jeugd, R-061 van inkomen). Die
  getallen staan in de code en zijn een eigen productregel; er is geen bron voor.
- [F] De domeinen delen geen code (ADR-0042). Een gedeelde module mag wel, zoals bij de ondertekening.
- [F] Wanneer een termijn eindigt, rekent de toepassing uit: met feestdagen, en bij bijzondere bijstand met de dagen waarop ze stilstond. De database kent die regels niet.

### Opties: de aantallen vooraf

A. De database telt zelf. Dan staan de regels voor de einddatum ook in SQL, en kunnen ze uit elkaar gaan lopen.
B. De database geeft per termijn alleen de begindagen van wat er loopt, met een aantal erbij, en de toepassing rekent met de regel van het domein.
C. De beheerder leest de lopende zaken zelf. Dat geeft meer inzage dan nodig (AVG art. 5 lid 1 onder c, B-020).

### Besluit

Optie B [P].

- Een nieuwe tabel `signaalgrens` die alleen groeit, zoals `ondertekening`: welke termijn, hoeveel dagen en vanaf welke dag. Per ingangsdag telt de laatst vastgelegde rij; een
  rij zonder aantal haalt weg wat er op die dag zou ingaan. Zonder rij gelden de getallen van nu.
- De regel, de getallen zonder instelling en de laagste en hoogste aantallen staan op één plek: `signaalgrens/domain/signaalgrens.ts`. Elk domein rekent zelf zijn status uit en
  krijgt de grens daarvandaan. De database bewaakt de laagste en hoogste aantallen ook.
- `teambeheer_<gemeente>` leest en voegt toe. De rol van de toepassing en die van Inkomen lezen alleen. In de toepassing mag alleen de rol `beheerder` dit, met het doel
  `inrichting beheren`. Geen nieuwe rol en geen nieuw doel.
- De functie `lopende_termijnen` geeft `teambeheer_<gemeente>` per termijn en begindag een aantal, zonder nummers van zaken of namen.
- `inrichten` laat staan wat de gemeente koos, en vult alleen wat ze nooit instelde.

### Gevolgen

- Positief: een gemeente die eerder of later een seintje wil, regelt dat zelf, op een dag die zij kiest.
- Negatief: twee gemeenten kunnen dezelfde stand verschillend tonen. Een `let op` is dus niet te vergelijken tussen gemeenten.
- Negatief: de beheerder ziet in de aantallen hoeveel zaken er lopen. Bij heel weinig zaken zegt dat iets.
- Negatief: de laagste en hoogste aantallen staan in de code en in de database. Een test houdt ze gelijk.
- Na een herstel staan de signaalgrenzen zoals in de back-up, zoals elke inrichting (ADR-0051).
- Omkeerbaarheid: goed. Down gooit de tabel weg, en dan gelden overal de getallen van nu. Het weigert als er bij een gemeente iets anders geldt of gepland staat.

## Aanvulling 2026-12-29, deel 3: de controles krijgen een ingangsdag (stap 4, eerste deel; migratie 0122)

Akkoord van Matthijs op 2026-12-29 op het plan voor stap 4, met de vier adviezen daarin. Stap 4 komt in drie delen: de controles met een ingangsdag (dit deel), voorstellen en
goedkeuren door een tweede persoon, en het beleid voor bijzondere bijstand.

### Context

- [F] Drie keuzes maken een controle losser of strenger: de toets van de Wmo (R-029 van wmo-aanvraag), of een voorbereider mag vaststellen (R-030 van wmo-aanvraag), en of een
  inwoner voor een ander mag melden (R-007). Ze stonden in drie kolommen van `gemeente_instelling`, zonder ingangsdag. Alleen de leverancier wijzigde ze.
- [F] Losser maken vraagt een tweede persoon; strenger maken niet (het besluit hierboven).
- [F] Een aangeboden besluit van de Wmo vervalt als de toets verandert (ADR-0037, aanvulling 2026-12-24).

### Opties: hoe het systeem weet wat losser is

A. Per kolom een ingangsdag, en per kolom een eigen regel voor wat losser is. De drie kolommen lopen niet gelijk: `nooit` is losser bij de ene, `ja` bij de andere twee.
B. Eén tabel met per rij een controle, een ingangsdag en of ze aan staat. Aan is altijd de strenge kant, dus er is één regel voor alle drie.
C. Een wijziging van wat er in de bestaande tabel staat, met een aparte lijst van wat er gepland is. Dan zijn er twee plekken die samen moeten zeggen wat er geldt.

### Besluit

Optie B [P].

- Een nieuwe tabel `controle` die alleen groeit, zoals `signaalgrens`. Per ingangsdag telt de laatst vastgelegde rij; een rij zonder aan of uit haalt weg wat er op die dag zou
  ingaan. **Zonder rij staat een controle aan**: ontbreekt er iets, dan is de gemeente te streng en nooit te los.
- Migratie 0122 neemt over wat elke gemeente had, en haalt de drie kolommen weg. Wat een gemeente al toestond, blijft zo.
- De regel voor wat er op een dag geldt, staat op één plek: `controle/domain/controle.ts`. De domeinen lezen haar daar.
- De beheerder zet een controle zelf aan. Uitzetten en intrekken wat gepland staat, kan nog niet in de werkplek: dat komt met het goedkeuren. `teambeheer_<gemeente>` mag alleen
  rijen toevoegen die een controle aanzetten; een trigger weigert de rest. Zo hangt de grens niet alleen aan de toepassing.
- Het scherm zegt vooraf hoeveel aangeboden besluiten er vervallen als de toets aangaat. Een functie in de database geeft dat aantal, zonder nummers van zaken.
- `inrichten` vult de controles van een nieuwe gemeente en laat ze daarna staan (R-078). Het bestand en `GET /beheer/inrichting` houden hun vorm.

### Gevolgen

- Positief: een gemeente maakt zichzelf strenger wanneer zij wil, zonder de leverancier.
- Negatief: **wie een controle per ongeluk aanzet, draait dat niet zelf terug**, ook niet voordat ze ingaat. Tot het goedkeuren er is, moet de leverancier dat doen. Het scherm
  zegt dat vooraf.
- Negatief: een beheerder kan met één handeling alle aangeboden besluiten zonder toets laten vervallen. Dat kost werk, en geen rechten van een inwoner: de besluiten worden opnieuw
  aangeboden. Het aantal staat er vooraf.
- Negatief: de stand van een controle is niet meer één kolom. Wie rechtstreeks in de database kijkt, moet rekenen met de ingangsdag.
- Na een herstel staan de controles zoals in de back-up, zoals elke inrichting (ADR-0051). Wat na de back-up is aangezet, staat dan weer uit. [Q] Of een herstel dat moet melden:
  voor de CISO.
- Omkeerbaarheid: goed. Down zet de drie kolommen terug met wat er vandaag geldt, en weigert als er iets gepland staat.

## Aanvulling 2026-12-29, deel 4: een tweede persoon keurt goed dat een controle uitgaat (stap 4, tweede deel; migratie 0123)

Akkoord van Matthijs op 2026-12-29 op het plan voor stap 4, met de vier adviezen daarin.

### Context

- [F] Een controle uitzetten vraagt een tweede persoon (het besluit hierboven). Tot nu deed de leverancier dat, en draaide een beheerder een vergissing niet terug (deel 3).
- [F] B-107 (5.03.01 en 8.32.01) noemt het scheiden van taken die elkaar tegenwerken, en het gecontroleerd doorvoeren van wijzigingen. Of dat hier een tweede persoon vraagt, is
  een [Q] voor de CISO.
- [F] Een beheerder heeft geen andere rol (ADR-0035, BH2): wie beheert, ziet geen zaken.

### Opties: wie de tweede persoon is

A. Een andere beheerder. Geen nieuwe rol. Een kleine gemeente heeft dan twee beheerders nodig, die ook alle andere inrichting mogen wijzigen.
B. Een eigen rol `goedkeurder`, nooit samen met een andere rol. De strengste scheiding. Twee beheerders kunnen elkaar dan niet controleren.
C. Een eigen rol `goedkeurder`, die samen mag met `beheerder` en met geen andere. Een gemeente kiest zelf: iemand die alleen goedkeurt, of twee beheerders die elkaars voorstel
   beoordelen.

### Besluit

Optie C [P].

- De rol `goedkeurder` krijgt één doel, `inrichting goedkeuren`, en geen toegang tot zaken. Een token met `goedkeurder` en een rol van een medewerker of `inwoner` is ongeldig. Dit
  wijzigt BH2 van ADR-0035 op één punt: `beheerder` mag samen met `goedkeurder`.
- Wanneer het nodig is, volgt uit wat er per dag geldt, niet uit het woord "uit": één functie vergelijkt de stand zonder en met de wijziging. Zo is er geen omweg, zoals een
  geplande "aan" intrekken.
- Twee tabellen die alleen groeien: `voorstel` en `voorstel_afhandeling`. Verlopen en achterhaald staan er niet in; dat volgt uit de ingangsdag en uit wat er intussen is
  vastgelegd.
- Goedkeuren legt de wijziging meteen vast in `controle`, met de ingangsdag en het nummer van het voorstel. Er is geen proces dat later iets moet doen.
- **De database bewaakt het ook.** `teambeheer_<gemeente>` zet een controle alleen uit met een goedgekeurd voorstel van precies die inhoud, dat nog klopt en nog niet is gebruikt.
  Wie het voorstel deed, keurt het niet goed. De beheerrol heeft geen voorstel nodig: `inrichten` met de vlag voor een noodgeval, en het herstel.
- Geen eigen databaserol voor de goedkeurder: hij komt via `teambeheer_<gemeente>`. Wie wat mag, toetst de API met de rol en het doel.
- Een geplande "uit" trekt de beheerder zelf in. Een open voorstel trekt elke beheerder in, ook dat van een collega.
- Een voorstel gaat over één controle, en per controle staat er hoogstens één open.

### Gevolgen

- Positief: een gemeente zet een controle uit zonder de leverancier, en een vergissing bij het aanzetten is terug te draaien.
- Positief: bij elke controle die uitging, staat wie het voorstelde, waarom en wie het goedkeurde.
- Negatief: **wie nu besluiten vaststelt of een team leidt, heeft voor het goedkeuren een tweede account nodig.** Dat is de prijs van een token dat of zaken geeft, of beheer.
- Negatief: één persoon met twee accounts keurt zijn eigen voorstel goed. Het systeem ziet dat niet (BE-T1i). [Q] CISO.
- Negatief: er gaat geen bericht naar de goedkeurder. De beheerder ziet dat het voorstel wacht, en vraagt het zelf.
- Negatief: na goedkeuren mag één persoon een besluit van de Wmo voorbereiden en vaststellen, als ook de andere controle uit staat. Het systeem waarschuwt beiden en houdt het niet
  tegen [P].
- Het aantal besluiten dat vervalt, is dat van het moment van kijken. Op de ingangsdag kan het anders zijn.
- Na een herstel staan voorstellen en controles zoals in de back-up (ADR-0051).
- Omkeerbaarheid: down gooit de voorstellen weg en laat de controles staan zoals ze zijn. Daarna zet alleen de leverancier een controle uit. Wat in de audit staat, blijft.

## Aanvulling 2026-12-29, deel 5: nieuw beleid voor bijzondere bijstand (stap 4, derde deel; migratie 0124)

Zelfde akkoord als deel 4: het plan voor stap 4, met de vier adviezen daarin.

### Context

- [F] De gemeente kiest wat als draagkracht telt en of het drempelbedrag geldt (B-073 art. 35 lid 1 en 2). Tot nu zette de leverancier dat beleid met het inrichtingsbestand in de
  database (ADR-0048, aanvulling 2026-12-26).
- [F] Het beleid bestaat uit zes gegevens met elk een periode en een bron, in `parameter`. Een rij verandert nooit; de laatst vastgelegde telt (ADR-0048).
- [F] De berekening leest wat geldt op de eerste dag van de maand van aanvraag (R-065 van inkomen).

### Opties: wat een voorstel bevat

A. Eén gegeven per voorstel. Kleine voorstellen, maar beleid dat bij elkaar hoort kan dan half ingaan, en de goedkeurder ziet het geheel niet.
B. Het hele beleid als één geheel, met één periode en één bron. Meer invullen, ook als er één percentage verandert.

### Besluit

Optie B [P].

- **Eén voorstel is het hele beleid**, van de eerste dag van een maand tot en met de laatste dag van een maand, hoogstens vijf jaar. Het scherm vult in wat er het laatst geldt.
- **Elke wijziging vraagt een goedkeurder**, met dezelfde rol, tabellen en stappen als in deel 4. Of beleid ruimer of strenger is, beoordeelt het systeem niet.
- `voorstel` krijgt kolommen voor het beleid, en `controle` is daar leeg. Een voorstel gaat over één controle of over het beleid, en over het beleid staat er hoogstens één open.
- Goedkeuren voegt zes rijen toe aan `parameter`, met het nummer van het voorstel. Er verandert geen bestaande rij.
- **Een gemeente kan een eigen drempelbedrag of een aanvraagtermijn weer kwijt.** Dat kon niet: zonder rij blijft een oudere gelden. Een nieuwe kolom `vervalt` zegt dat er in deze
  periode geen waarde is. Alleen bij deze twee, want zonder de andere vier rekent het systeem niet.
- **De database bewaakt het ook.** `teambeheer_<gemeente>` voegt alleen een rij toe die precies in een goedgekeurd voorstel staat, dat nog klopt, en elke naam één keer. De landelijke
  bedragen kan die rol niet toevoegen.
- **Afwijking van de regel dat de beheerder een geplande wijziging zelf intrekt:** goedgekeurd beleid dat nog moet ingaan, trekt niemand in. Terug naar het oude is ook een voorstel,
  want het gaat over geld van inwoners.
- `inrichten` vult het beleid van een nieuwe gemeente. Staat er al beleid, dan blijft dat staan en noemt het verslag het verschil. De vlag voor een noodgeval zet het beleid uit het
  bestand er weer bij, zonder voorstel.

### Gevolgen

- Positief: een gemeente wijzigt haar beleid zonder de leverancier, en bij elk beleid staat wie het voorstelde, waarom, wie het goedkeurde en op welke bron het rust.
- Positief: een bewaarde berekening blijft na te rekenen, want de rijen waar ze op rust veranderen niet.
- Negatief: **een fout in beleid dat al geldt, herstelt de gemeente niet met terugwerkende kracht.** Dat doet de leverancier, en besluiten die al zijn genomen veranderen daar niet door.
- Negatief: het hele formulier komt langs, ook voor één percentage. Een vergissing in een ander veld valt op doordat oud en nieuw naast elkaar staan, met per regel of er iets anders
  wordt.
- Negatief: loopt het beleid af zonder nieuw voorstel, dan kan niemand een berekening maken. Het scherm waarschuwt bij het voorstel; er komt geen bericht als de datum nadert [P].
- Een eigen drempelbedrag vergelijkt het systeem met de landelijke bedragen die er al staan, bij het voorstel en nog eens bij goedkeuren. Komt er daarna een lager landelijk bedrag, dan
  houdt dat het rekenen tegen (ADR-0048).
- [Q] Voor de jurist: moet het college of de gemeenteraad het beleid eerst vaststellen? Het systeem vraagt naar de bron en controleert die niet.
- Omkeerbaarheid: down kan zolang er geen eigen drempelbedrag of aanvraagtermijn is vervallen; daarna weigert ze, want zonder de kolom zou het oude weer gelden. Het beleid zelf blijft.
