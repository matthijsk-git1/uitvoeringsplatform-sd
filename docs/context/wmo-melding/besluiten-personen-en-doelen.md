# Personen en doelen: voorstel en besluiten

Besluiten over wie er in een zaak voorkomt en met welk doel iemand gegevens ziet. Nodig vóór de
bouw van stap 1 en 2 van de walking skeleton (melden en koppelen); afspraak van 2026-10-20: dit is
de keuze die later het duurst is, en we toetsen haar nu al aan Jeugd en Inkomen/Werk.

- v1 (2026-10-20): voorstel P1 t/m P10. Uitgewerkt in ADR-0024.
- v2 (2026-10-20, dit document): ADR-0024 besloten door Matthijs. Gebouwd: P5, het doel als gesloten
  lijst (R-005). De rest van P10 volgt bij de bouw van stap 1 en 2, met een eigen plan.

Bronnen: `docs/ontwerp/scan-walking-skeleton.md` (stap 2 en 4), `docs/ontwerp/flows-walking-skeleton.md`
(open vragen voor het ADR), en de artikelen hieronder.

## Wat de bronnen zeggen

- [F] Een cliënt is ook degene door of namens wie een melding is gedaan (B-001, art. 1.1.1). Het
  college onderzoekt in samenspraak met degene door of namens wie de melding is gedaan (art. 2.3.2
  lid 1). Melden namens een ander staat dus in de wet.
- [F] Het college mag gegevens verwerken van de cliënt, en van echtgenoot, ouders, inwonende kinderen
  en andere huisgenoten voor zover nodig om vast te stellen welke hulp zij bieden (B-001, art. 5.1.1
  lid 1); ook van de mantelzorger (lid 2) en van anderen in het netwerk (lid 3). Steeds alleen voor
  de genoemde taken, waaronder het onderzoek en de beschikking.
- [F] **Gegevens die het college voor de Jeugdwet, de Participatiewet of de schuldhulpverlening
  heeft, mag het voor het Wmo-onderzoek en het besluit alleen gebruiken met uitdrukkelijke
  toestemming van de betrokkene** (B-001, art. 5.1.1 lid 4; ook art. 5.2.1 lid 1 onder b voor het
  verstrekken aan een aanbieder).
- [F] De Jeugdwet: het college verwerkt gegevens van een jeugdige of zijn ouders, met het BSN van de
  jeugdige, voor zover nodig voor onder meer de toeleiding naar en de inzet van jeugdhulp (B-024,
  art. 7.4.0 lid 1). Een ouder is onder meer de gezaghebbende ouder, maar geen pleegouder (art. 1.1).
  Een bepaling zoals art. 5.1.1 lid 4 Wmo, de andere kant op, is niet gevonden: de wet bevat de
  woorden "uitdrukkelijke toestemming" niet (gezocht op 2026-10-20).
- [F] Het college stelt het BSN vast bij het eerste contact; een BSN uit de BRP volstaat. Zonder BSN
  legt het in ieder geval achternaam, voornamen, geboortedatum, postcode en huisnummer vast (B-001,
  art. 5.2.9 lid 3, 5 en 6). Overheidsorganen mogen het BSN gebruiken voor hun taak (B-028, art. 10).
- [F] Een betrokkene heeft recht op inzage en afschrift, met leeftijdsgrenzen, en kan om correctie
  vragen (B-001, art. 5.3.2). Geen inlichtingen aan anderen zonder toestemming; collega's die
  beroepshalve meewerken aan de taak tellen niet als "anderen" (art. 5.3.3). Bewaren: vijftien jaar
  vanaf de laatste wijziging, of langer als dat nodig is (art. 5.3.4 lid 1); vernietigen op verzoek
  binnen drie maanden, met uitzonderingen (art. 5.3.5).
- [F] Doelbinding, minimale gegevensverwerking en privacy by default; het verwerkingsregister noemt
  de doelen (B-020, art. 5, 25 en 30; gelezen 2026-12-05).
- [F] GEMMA: gegevens over een klant niet zomaar samenvoegen; inzage vereist een doel; een
  medewerker in het sociaal domein ziet alleen wat de taak vraagt (B-003).
- [F] Bij één gemeente wordt eerst een bestaande cliënt gezocht en pas daarna een nieuwe gemaakt;
  registreren zonder BRP kan, met vastlegging van de verificatie (I-008).
- [F] Wat al vastligt: toegang tot een melding vereist de rol én de toewijzing, en elke weigering is
  404 met een auditregel (ADR-0015, ADR-0020); elke gemeente heeft een eigen database (ADR-0003). In
  `audit.doel` staat nu de naam van de handeling, niet een doel (flows, leeswijzer).
- [A] De Wmo definieert geen huishouden als eenheid; art. 5.1.1 noemt personen (huisgenoten), geen
  huishouden. Voor Inkomen is het huishouden wel een eenheid; niet onderzocht.

## Voorstel

### P1 Eén persoon, met een rol in een zaak [P]

- Een **persoon** is een natuurlijk persoon, één keer per gemeentedatabase. Nooit een persoon over
  gemeenten heen (ADR-0003).
- Een persoon heeft geen domein. Wat een persoon in een domein is, zegt de **betrokkenheid**: de rol
  van een persoon in één zaak.
- Rollen in een Wmo-zaak: `cliënt`, `melder namens` (wie namens de cliënt meldt), `wettelijk
  vertegenwoordiger`, `mantelzorger`, `huisgenoot` en `netwerk`. Elke rol volgt een artikel: art.
  1.1.1 en 2.3.2 lid 1 voor cliënt en melder, art. 5.1.1 lid 1 tot en met 3 voor de anderen.
- Voor Jeugd komen er later rollen bij, zoals `jeugdige` en `ouder` (B-024, art. 1.1). Nu niet
  gebouwd; het model moet ze alleen kunnen opnemen.
- Een **cliënt per domein** is dus geen eigen registratie: het is een persoon met de rol `cliënt` in
  een zaak van dat domein.
- Een zaak hoort bij precies één domein. Nu is de melding de zaak, en het domein is `wmo`.

### P2 Wat een persoon is, staat los van wat een zaak weet [P]

- Bij de persoon staan alleen de gegevens die elk domein nodig heeft om te weten om wie het gaat:
  het BSN (of de gegevens van art. 5.2.9 lid 6), naam, geboortedatum en adres, uit de gesimuleerde
  BRP, elk met herkomst.
- Alles over de hulpvraag, gezondheid, het netwerk en het verslag hoort bij de zaak, niet bij de
  persoon. Zo neemt een tweede domein niets mee door alleen de persoon te delen.
- Een contactmoment zonder melding (flows, stap 1) heeft geen persoon nodig. [P] Liefst zonder
  persoonsgegevens; als er toch een persoon aan hangt, een korte bewaartermijn.

### P3 Melden namens een ander [P]

- Wie in het portaal inlogt, is de melder. Meldt die voor zichzelf, dan is de melder de cliënt.
  Meldt die namens een ander, dan zijn het twee personen met elk een eigen rol.
- De melder namens ziet de status van de zaak (doel: eigen melding volgen), niet het verslag. Het
  verslag ziet alleen de cliënt, of een wettelijk vertegenwoordiger.
- [Q] Hoe toont een melder aan dat die namens een ander mag melden? DigiD Machtigen staat niet in het
  bronregister. In de PoC alleen als ontwerp.

### P4 Koppelen alleen op het BSN, nooit stil samenvoegen [P]

- Het BSN komt uit de gesimuleerde DigiD of BRP (art. 5.2.9 lid 5). Het systeem zoekt een bestaande
  persoon met dat BSN. Vindt het er een, dan koppelt het, en legt het vast waarop de koppeling rust.
- Zonder BSN legt het de vier gegevens van art. 5.2.9 lid 6 vast. Lijkt de persoon dan op een
  bestaande persoon (dezelfde naam en geboortedatum), dan stelt het systeem een koppeling voor, als
  taak voor een medewerker. Het koppelt nooit zelf op naam.
- Samenvoegen en ontkoppelen zijn handelingen met een reden en een auditregel.
- Het BSN staat alleen in de gemeentedatabase, nooit in een URL, een log of een auditregel. De audit
  gebruikt het interne ID van de persoon, zoals nu bij de melding.
- In tests alleen officiële test-BSN's (harde regel).

### P5 Een doel is een gesloten lijst, met een grondslag [P]

- Een **doel** zegt waarvoor iemand gegevens ziet of wijzigt, niet wat die doet. De handeling staat
  al in de auditkolom `handeling`.
- Elk doel heeft een code, een omschrijving, een domein en een grondslag: een artikel, of
  uitdrukkelijk "eigen productregel" met een [Q] als er nog geen grondslag is.
- Eerste lijst:

| Doel | Domein | Grondslag |
| --- | --- | --- |
| `onderzoek` | wmo | B-001, art. 5.1.1 lid 1, voor art. 2.3.2 |
| `besluit voorbereiden` | wmo | B-001, art. 5.1.1 lid 1, voor art. 2.3.5 |
| `termijnen bewaken` | wmo | B-001, art. 2.3.2 lid 1 en 2.3.5 lid 2; geen inhoud |
| `werk verdelen` | wmo | Eigen productregel (T4, T7); [Q] grondslag in de AVG (B-020, art. 6, niet gelezen) |
| `persoon koppelen` | – | B-001, art. 5.2.9 lid 3; B-028, art. 10 |
| `levering door aanbieder` | wmo | B-001, art. 5.2.1 lid 1 en 2 |
| `eigen zaak volgen` | – | B-001, art. 5.3.2 (inzage door de betrokkene) |
| `afstemmen met ander domein` | wmo | B-001, art. 5.1.1 lid 4: alleen met uitdrukkelijke toestemming (P7) |

- De huidige waarden worden een doel uit de lijst: `werkvoorraad bekijken` en `melding behandelen`
  worden `onderzoek`; `melding inzien` ook; `teamwerkvoorraad bekijken` wordt `termijnen bewaken`.
- Dat raakt GC-012 en GC-014: die noemen het doel `melding behandelen`. Golden cases zijn
  alleen-lezen voor Claude Code; een mens past ze aan, of besluit dat de oude waarde blijft (P10).

### P6 Rol, relatie en doel, server-side [P]

- Elke use case noemt één doel uit de lijst. De server toetst drie dingen: de rol uit het token, de
  relatie (toewijzing, of lidmaatschap van een team), en of het doel bij die rol past.
- Per doel liggen de velden vast die je te zien krijgt, zoals nu bij de teamwerkvoorraad (T4). Een
  test faalt als er een veld bij komt.
- Weigeren blijft 404 met een auditregel (ADR-0020).
- Rollen per domein (`consulent` voor Wmo, later voor Jeugd) komen pas met een tweede domein. [P] Nu
  geldt `consulent` alleen voor `wmo`, en zegt de code dat ook.

### P7 Over de grens van een domein: alleen met uitdrukkelijke toestemming [P]

- [F] Dat er in het huishouden iets bij Jeugd loopt, en bij wie, is een gegeven dat het college voor
  de Jeugdwet heeft. Voor het Wmo-onderzoek mag het dat alleen gebruiken met uitdrukkelijke
  toestemming van de betrokkene (B-001, art. 5.1.1 lid 4).
- [A] Ook het signaal "er loopt iets" valt daaronder, niet alleen de inhoud. Niet juridisch getoetst.
- Dus: **standaard geen signaal.** De flow uit stap 4 wordt:
  1. In het gesprek vraagt de consulent naar andere hulp; dat hoort bij het onderzoek (art. 2.3.2
     lid 4).
  2. Noemt de inwoner hulp bij Jeugd, en geeft de betrokkene uitdrukkelijk toestemming, dan legt de
     consulent die toestemming vast: van wie, voor welk doel, wanneer, en tot wanneer. Intrekken kan.
  3. Pas dan ziet de consulent de contactpersoon bij Jeugd, en kan die een afstemverzoek sturen
     (doel `afstemmen met ander domein`). De contactpersoon bij Jeugd beslist wat er gedeeld wordt.
- [Q] Van wie is de toestemming nodig als het om gegevens van een jeugdige gaat: de jeugdige, de
  ouder met gezag, of beiden? Art. 5.3.3 lid 2 regelt dit voor het verstrekken aan anderen, niet
  voor art. 5.1.1 lid 4.
- [Q] De andere kant op, Wmo-gegevens voor de Jeugdwet: geen bepaling gevonden in de Jeugdwet.
- Alleen ontwerp; niet gebouwd in de walking skeleton.

### P8 Wat de inwoner ziet van de raadplegingen [P]

- De inwoner ziet per raadpleging de datum, de rol en het doel (flows, scherm P5). Grond: inzage
  (art. 5.3.2) en B-019 (dictum 1 en 2; gelezen 2026-12-05).
- [Q] De naam van de medewerker: B-019 zegt volgens de beoordeling van 2026-10-17 dat die er niet
  automatisch bij hoort. Voorstel: rol en team, geen naam.
- Onder de twaalf geen inzage; onder de zestien via de wettelijk vertegenwoordiger (art. 5.3.2 lid
  2 en 3). Bij Wmo zelden, bij Jeugd vaak: het model houdt er rekening mee.

### P9 Bewaren hoort bij de zaak, de persoon volgt [P]

- De bewaartermijn hoort bij de zaak, met de grondslag (flows, stap 10). Een persoon zonder zaken
  meer en zonder bewaarplicht wordt vernietigd.
- [F] De Wmo zegt vijftien jaar vanaf de laatste wijziging (B-001, art. 5.3.4 lid 1); de
  Archiefwet zegt vernietigen volgens selectielijsten (B-021, art. 5).
- [Q] Hoe die twee zich tot elkaar verhouden, is niet uitgezocht; de selectielijst is nog geen
  `B-`bron. Nu alleen de metadata: soort zaak, grondslag, datum van de laatste wijziging.
- Vernietigen op verzoek (art. 5.3.5) wordt een handeling met een auditregel; nu niet gebouwd.

### P10 Wat we nu bouwen, en wat we openhouden [P]

- Bouwen bij stap 1 en 2: `persoon`, `betrokkenheid` met de rollen `cliënt` en `melder namens`, het
  doel als gesloten lijst, en de audit met doel uit die lijst.
- Alleen openhouden, niet bouwen: de overige rollen, het huishouden als eenheid, rollen per domein,
  toestemming en het afstemverzoek, en vernietigen op verzoek.
- De nieuwe doelen gelden voor nieuwe auditregels. Bestaande regels blijven zoals ze zijn, want de
  audit is append-only (ADR-0012). [Q] Of GC-012 en GC-014 het nieuwe doel krijgen: aan een mens.

## Golden cases (voorstel)

Voorstellen; een mens schrijft de echte golden cases in `golden-cases/`. GC-012 en GC-014 blijven
over R-004 gaan; het doel staat erin omdat oppakken een auditregel schrijft (S5), maar ze zijn niet
de golden cases voor de doelbinding.

Bij R-005 (doel), zodra de bouw van P5 en P6 dat vraagt:

1. Oppakken door de toegewezen consulent: een auditregel met doel `onderzoek`, met als grondslag
   B-001, art. 5.1.1 lid 1.
2. De teamwerkvoorraad: doel `termijnen bewaken`, en alleen de vaste velden; geen naam en geen BSN,
   ook als de melding een persoon heeft (P6).
3. Een teamleider die één melding wil inzien: 404 en een auditregel. [Q] Welk doel krijgt een
   geweigerde poging: het gevraagde doel, of een vast doel? Eerst besluiten in R-005.
4. Een doel dat niet bij de rol past, zoals een consulent met `werk verdelen`: 404 en een
   auditregel (P6).
5. De inwoner bekijkt de raadplegingen: per regel datum, rol en doel, geen naam (P8).
6. Over de grens van een domein (P7): zonder vastgelegde toestemming geen contactpersoon bij Jeugd;
   met toestemming wel; na intrekken weer niet. Alleen ontwerp, dus nu als `@concept`.

Bij een eigen regel voor koppelen (P4):

7. Gelijk BSN: koppelen aan de bestaande persoon, met de grondslag van de koppeling.
8. Geen BSN, wel dezelfde naam en geboortedatum: een taak voor een medewerker, geen koppeling.

## Toets Jeugd en Inkomen/Werk

| Vraag | Jeugd | Inkomen/Werk |
| --- | --- | --- |
| Past een persoon met een rol in een zaak? | [F] Jeugdige en ouders zijn verschillende personen in één zaak (B-024, art. 1.1, 7.4.0) | [A] Een aanvrager en de partner; niet onderzocht |
| Past het doel als gesloten lijst? | [F] Art. 7.4.0 lid 1 noemt doelen per onderdeel (toeleiding, raad voor de kinderbescherming, bekostiging, controle) | [A] Ja; niet onderzocht |
| Gaat het huishouden mis? | [A] Nee: ouders en jeugdige zijn rollen | [A] Mogelijk: het huishouden is daar een eenheid. Dan komt er een eigen begrip bij, naast de persoon. Dat kan later zonder de persoon te wijzigen |
| Grens tussen domeinen | [F] Wmo art. 5.1.1 lid 4 noemt de Jeugdwet | [F] Wmo art. 5.1.1 lid 4 noemt ook de Participatiewet en de schuldhulpverlening |

## Besluitenlog

Genomen op 2026-10-20 door Matthijs: ADR-0024 besloten, met P1 t/m P10 als voorstel.

1. Personen: één persoon per gemeentedatabase, met een rol per zaak (P1, P2).
2. Koppelen alleen op het BSN, nooit stil samenvoegen (P4).
3. Het doel als gesloten lijst met grondslag (P5); gebouwd als R-005.
4. Over de grens van een domein standaard niets; alleen met uitdrukkelijke toestemming (P7).
5. GC-012 en GC-014: het doel bij oppakken is `onderzoek` (aangepast door Matthijs, PR #87).
6. Doelbinding krijgt eigen golden cases (zie "Golden cases (voorstel)").

## Open vragen

- [Q] Hoe toont iemand aan dat die namens een ander mag melden (P3)?
- [Q] Van wie is de toestemming nodig bij gegevens van een jeugdige (P7)?
- [Q] Valt het signaal "er loopt iets bij Jeugd" zelf onder art. 5.1.1 lid 4 (P7)? Juridisch
  toetsen.
- [Q] De grondslag voor `werk verdelen` (P5).
- [Q] Wmo art. 5.3.4 tegenover de selectielijst (P9).
- [F] Wijzigt art. 5.1.1 per 2027-01-01? Ja, alleen lid 5 onder b, niet lid 1–4 (gelezen 2026-12-05,
  `wetswijzigingen-2027-01-01.md`, par. 3). Was een [Q].
- [F] De AVG zelf nalezen: EUR-Lex weigerde op 2026-10-20 het geautomatiseerd ophalen (B-020). Op 2026-12-05
  gelezen: art. 5 lid 1, 12, 15, 17 lid 3, 23 lid 1, 25, 29, 30 lid 1, 35 lid 3 en 89 lid 1 (bronregister). Was een
  [Q]. Art. 6 (de grondslag voor `werk verdelen`, P5) is nog niet gelezen.
