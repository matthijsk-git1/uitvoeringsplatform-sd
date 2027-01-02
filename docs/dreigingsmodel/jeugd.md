# Dreigingsmodel: jeugd

Stand 2026-12-22, bij ADR-0042, ADR-0043 en ADR-0044 (besloten) en de regels R-037 tot en met R-047 en R-049
(`docs/context/jeugd/regels.md`). Een maatregel met
"gebouwd" bij de stap staat in de code met een test; elke andere is een voorstel [P], met de stap erbij uit
`docs/ontwerp/plan-jeugd-als-tweede-domein.md`.

Aangevuld op 2027-01-02 bij ADR-0058, ADR-0059 en ADR-0060 en de regels R-110 tot en met R-124: de grenzen G7, G8 en G9, en JG-S7 tot en met S9, T10 tot en met T12, R7, I23 tot
en met I27, D4 en E4. Waar geen "gebouwd" staat, is het nog een voorstel. Het nummer bij de stap is daar de bouwstap uit die drie ADR's.

Methode: STRIDE per vertrouwensgrens. Wat al in `portaal.md`, `documenten.md`, `kennisgeving.md`, `besluit.md`, `ketenbericht.md`,
`beheer.md` en `vernietigen.md` staat, geldt hier ook en wordt niet herhaald. Alleen synthetische data. Labels: [F] feit, [P]
voorstel, [A] aanname, [Q] open vraag.

## Wat er beschermd wordt

- Het kind: gegevens over gezondheid, gedrag en het gezin, en waar het woont.
- Elke ouder tegen de andere: wat iemand zei, waar iemand woont, en dat er een aanvraag is.
- Het bestaan van een Jeugdzaak, ook tegenover collega's van de Wmo.
- De juistheid van het besluit: geen toekenning op naam van wie niet mocht vragen.
- Het bewijs van wie namens wie handelde.

## Route en vertrouwensgrenzen

| Grens | Wat erover gaat | Wie aan de andere kant staat |
| --- | --- | --- |
| G1 ouder → portaal | Kinderen, aanvraag, berichten, documenten | Elke inwoner die kan inloggen, ook een ex-partner |
| G2 API → gezagsbron | BSN van ouder of kind; het antwoord over gezag | In de PoC een nagebootste bron in het proces zelf |
| G3 medewerker → API | Werkvoorraad, beoordeling, blokkade, besluit | Elke medewerker van de gemeente, ook van de Wmo |
| G4 kennisgever → mailbox | Dat er een bericht klaarstaat | Wie de mailbox kan lezen |
| G5 verzender → aanbieder | Kind, gezagsdrager, product | Nagebootst; in het echt VECOZO en de aanbieder |
| G6 gedeelde modules → Jeugd | "Is er nog werk?", "wijst er nog iets naar deze persoon?" | Beheer en vernietigen, die ook voor de Wmo werken |
| G7 aanbieder → ontvanger | Het verzoek met kind, verwijzer en product; het antwoord terug | Nagebootst; in het echt VECOZO en elke aanbieder die daarop is aangesloten |
| G8 beller → consulent | Een verhaal over een kind, aan de telefoon | Iedereen die kan bellen, ook een ouder zonder gezag |
| G9 verzender → SVB | Kind, vertegenwoordiger, bedrag en periode | Nagebootst; in het echt de SVB |

## Dreigingen en maatregelen

| # | Grens | Dreiging | Maatregel [P] | Stap | Test |
| --- | --- | --- | --- | --- | --- |
| JG-S1 | G1 | Iemand doet zich voor als vertegenwoordiger | De gezagsbron beslist, niet wat de ouder invult; geen veld voor een BSN | J3, gebouwd | V-J3, V-J5; een extra veld geeft 400 |
| JG-S2 | G1 | Een sleutel van een kind wordt door een ander gebruikt of nagerekend | HMAC met een geheim, gebonden aan ouder en gemeente; altijd een verse toets | J3, gebouwd | sleutel van O bij Z; zelfde kind in een andere gemeente |
| JG-S3 | G5 | Een vals of verwisseld retourbericht | Alleen verwerken als het de identificatie en de dagtekening van een eigen bericht noemt dat op antwoord wacht, en hoogstens één keer; anders niets doen en melden in de log. In de PoC komt het antwoord uit het eigen proces; wie het echt stuurde, is een vraag bij een echte aansluiting (KB-S2) | J7, J8, gebouwd | V-J19; `verzendproces.test.ts` |
| JG-T1 | G3 | Een medewerker blokkeert een ouder of legt "geen bezwaar" vast zonder contact | Reden, dag en manier verplicht; rij blijft; besluitvormer ziet ze | J5, J6, gebouwd | V-J6, V-J10 |
| JG-T2 | G3 | Voorbereider stelt zelf vast | Weigeren op de versies van de beoordeling en het concept, niet op de rol | J6, gebouwd; de beoordeling sinds AUD-032 | V-J13, GC-224; `besluitroute.test.ts` |
| JG-T3 | G3 | Een besluit op naam van een gemeente die niet verantwoordelijk is | De woonplaats met de grond vastleggen; zonder, of met een andere gemeente, geen aanbieding en geen besluit | J6, gebouwd | R-047; `woonplaats.test.ts` |
| JG-T4 | G2 | Gezag dat ter discussie staat, telt als gewoon gezag | In onderzoek is dicht, ook in de database (een check); de consulent ziet waarom | J6, gebouwd | V-J25; `migratie-0051.integratie.test.ts` |
| JG-T5 | G5 | De aanbieder krijgt twee toewijzingen voor één besluit | Eén toewijzing per aanvraag (uniek), een slot per bericht, en opnieuw versturen alleen vanuit een open taak | J8, gebouwd | V-J18, met twee verzoeken tegelijk |
| JG-T9 | G3 | Een besluit wordt vastgesteld terwijl een ander het net terugstuurde, of andersom; of wie zelf voorbereidde, stuurt terug om een nieuwe versie uit te lokken | Beide handelingen nemen hetzelfde slot op de aanvraag en toetsen daarna of het nog ligt; de voorbereider kan allebei niet. Een terugsturing hoort bij de versies die zijn gelezen, is alleen toe te voegen, en geeft een auditregel | AUD-066, gebouwd | GC-232; `jeugdverzending.integratie.test.ts` (tegelijk), `migratie-0073.integratie.test.ts` |
| JG-I17 | G3 | De reden van het terugsturen noemt het gezin en komt in een log, de audit of bij de ouder | Alleen de consulent van de zaak leest haar, bij het besluit; niet in de audit, de log, het besluit of het portaal; dezelfde bewaartermijn als het dossier | AUD-066, gebouwd | `besluitroute.test.ts`, met een merkwoord |
| JG-R1 | G1, G3 | Achteraf is niet te zien wie namens wie handelde | `namens` in de audit; vaststelling met bron en antwoord | J2, J3, gebouwd | V-J1, V-J5 |
| JG-R2 | G2 | De audit zegt dat iemand bevoegd was, maar de bron had het mis | Het antwoord en het tijdstip van de bron bewaren, en zo noemen | J3, gebouwd | V-J3 |
| JG-R3 | G2 | De gezagsbron is over een gezin bevraagd zonder dat de audit het zegt | Elke toets een auditregel, ook als de verzender een bericht opnieuw tegenhoudt | issue 545, gebouwd | V-J17; `toewijzingroute.test.ts` telt de bevragingen |
| JG-I1 | G1 | Een ouder zonder gezag ziet dat er een zaak is | Eén antwoord voor "bestaat niet" en "mag niet"; reden alleen in de audit | J3, gebouwd | V-J5 op elke route |
| JG-I2 | G1 | Toegang blijft na het einde van het gezag: sessie, link, terugknop, download | Bij elke handeling opnieuw; `no-store`; geen downloadadres dat los werkt | J3, J5, gebouwd | V-J7, V-J24; Terug na uitloggen |
| JG-I13 | G2 | Een herstel uit een oudere back-up heft de blokkade van een ouder op, terwijl de bron nog achterloopt | Elke blokkade en opheffing van na de back-up komt terug; kan dat niet, dan weigert het herstel tot de beheerder per aanvraag bevestigt | AUD-005, gebouwd | GC-196; `scripts/ci/test-herstel-toegang.sh` |
| JG-I3 | G1 | De aanvrager ziet iets van de andere ouder | Portaal kent alleen "in behandeling"; geen naam, adres of uitkomst in een antwoord | J5, gebouwd | V-J9, V-J10; lijst van velden per antwoord |
| JG-I4 | G4 | Een huisgenoot of ex leest de mail | Geen kind, zaak of "Jeugd" in onderwerp of tekst; toets vóór elke poging. De kennisgever leest de BSN's alleen van berichten die nog open staan, via een view | J6, gebouwd | V-J14, V-J15; lijst van woorden die niet mogen; `jeugdkennisgeving.test.ts` |
| JG-I5 | G5 | Een geheim adres gaat naar de aanbieder en via die naar de andere ouder | Adres van de gezagsdrager alleen als het gelijk is aan dat van het kind; anders vult een mens een telefoonnummer in; bij gevaar geen bericht (OP003). De consulent leest alleen dat de adressen verschillen, niet welke | J8, gebouwd | V-J16; `aanbiedertoewijzing.test.ts` |
| JG-I14 | G2, G5 | Een brief met het besluit gaat naar een ouder die geen gezag meer heeft, of naar een adres dat geheim moet blijven | Het openen toetst het gezag opnieuw; daarvoor kan er geen verzenddag zijn. Geen adres in de brief of op het scherm; de consulent zoekt het op in de BRP | AUD-004, gebouwd | GC-198; `besluitroute.test.ts` |
| JG-R4 | G3 | Achteraf is niet te zien of en wanneer een besluit is verstuurd | De verzenddag met wie en wanneer, één keer en niet te wijzigen; elke keer openen een auditregel | AUD-004, gebouwd; bewijs van de post zelf: [Q] jurist | GC-198; `migratie-0058.integratie.test.ts` |
| JG-S4 | G1 | Een ander dan de aanvrager, of een ouder zonder gezag, laat het besluit in het portaal komen | Alleen de ouder die aanvroeg, na een verse toets; anders hetzelfde antwoord als bij een aanvraag die niet bestaat. Eén rij per aanvraag, niet te wijzigen, met een auditregel | AUD-004, gebouwd | GC-202; `ouderroute.test.ts`, `migratie-0060.integratie.test.ts` |
| JG-S5 | G3 | De aanvraag wordt beëindigd zonder dat wie het kind vertegenwoordigt dat wil: door een ouder zonder gezag, door één van twee, of door de consulent zelf | Een verse toets van het gezag; bij gezamenlijk gezag altijd weigeren; de dag, de manier en wie het vastlegde staan vast, alleen toevoegen, met een auditregel; de ouder krijgt een bevestiging met wat hij kan doen als het niet klopt. Niet na het vaststellen | AUD-003, gebouwd. [A] Dat de ouder het vroeg, rust op het woord van de consulent. [Q] Schriftelijk of niet: jurist | GC-204; `jeugdaanvraag-intrekken.test.ts`, `migratie-0062.integratie.test.ts` |
| JG-S6 | G3 | Een aanvraag voor een kind wordt afgewezen op een grond die de gemeente niet mag gebruiken, of gesloten zonder besluit terwijl er een hoort te komen | `eigen mogelijkheden` alleen met een ingevuld artikel uit de verordening; `andere gemeente` alleen bij die woonplaats; een ander stelt vast; sluiten alleen als dubbel of overleden (R-093, R-096) | [F] het afwijzen: GC-310, GC-311 en GC-312, en de checks van migratie 0131. Het sluiten: GC-323 met `jeugdzaakeinde.test.ts` en de integratietest, en migratie 0136 (vaste redenen, alleen toevoegen). [A] Bij `overleden` gaat er geen bericht uit, dus daar ziet alleen een collega of de audit de fout. [A] Of de verordening genoeg uitwerkt, ziet het systeem niet |
| JG-I22 | G3 | De brief over een dubbele aanvraag vertelt de ene ouder dat de andere ouder ook aanvroeg | Het nummer staat alleen in de brief als dezelfde ouder beide aanvroeg (R-096, R-040) | [F] GC-323 met `jeugdzaakeinde.test.ts`; het scherm zegt de consulent wanneer de ouder het nummer leest. [A] De brief zegt nog wel dat de gemeente de hulpvraag al in een andere zaak behandelt |
| JG-I10 | G5 | Het bericht zegt meer dan de aanbieder nodig heeft | Alleen kind, product en één ouder; geen BSN van de ouder, geen hulpvraag, beoordeling of motivering, niets over de andere ouder | J8, gebouwd | V-J16; `ijw-berichten.test.ts`, `jeugdverzending.integratie.test.ts` |
| JG-I11 | G5 | Via de verzender lekt het gezin uit de database | De rol leest over het gezin alleen twee views, een voor de toets van het gezag en een voor de JW301; allebei leeg zodra het bericht is aangenomen; geen BSN in log, taak of audit | J8, gebouwd; de JW301 sinds issue 545 | `migratie-0052.integratie.test.ts`, `migratie-0055.integratie.test.ts`, `jeugdverzending.integratie.test.ts` |
| JG-I12 | G5 | Het bericht noemt een ouder die geen gezag meer heeft | Vlak voor elke poging een verse toets; anders blijft het liggen, met een taak | J8, gebouwd | V-J17 |
| JG-R5 | G3, G5 | Toegekende hulp bereikt de aanbieder niet, en achteraf is niet te zien wie dat bepaalde en hoe het is geregeld | Intrekken kan alleen de consulent van de zaak, vanuit een open taak, zolang het bericht wacht. Een uitkomst en een toelichting zijn verplicht, ook in de database, en blijven bij het dossier staan; met een auditregel en niet terug te draaien | AUD-027 en 028, gebouwd. [A] Dat de hulp echt anders is geregeld, rust op het woord van de consulent | GC-229, GC-230; `toewijzingroute.test.ts`, `migratie-0071.integratie.test.ts` |
| JG-T8 | G5 | Een bericht gaat toch weg nadat de consulent het introk, of verdwijnt terwijl de aanbieder het al heeft | Intrekken neemt het slot van de verzender en kijkt pas daarna of het bericht is aangenomen; de verzender leest een ingetrokken bericht niet meer | AUD-027, gebouwd. [A] Na een herstel van een back-up van vóór het intrekken staat het weer klaar | `jeugdverzending.integratie.test.ts`, met een verzender die bezig is |
| JG-I16 | G3 | De toelichting bij het afronden noemt het gezin en komt in een log, de audit of een lijst met werk | Alleen de consulent van de zaak leest haar, bij de toewijzing; niet in de audit, de log of het bericht; dezelfde bewaartermijn als het dossier | AUD-028, gebouwd | `toewijzingroute.test.ts`, met een merkwoord |
| JG-T6 | G3 | Een dossier gaat dicht terwijl er nog iets moet gebeuren, of verandert daarna nog | Sluiten alleen zonder open punten, onder een slot op de aanvraag; daarna weigert elke handeling behalve blokkeren en een laat antwoord lezen | J9, gebouwd | V-J20; `toewijzingroute.test.ts`, `jeugdverzending.integratie.test.ts` |
| JG-T7 | G6 | Een dossier van Jeugd krijgt de kortere termijn van de Wmo | Elke bewaarcategorie hoort bij één domein; zonder rij voor Jeugd is er geen termijn | J9, gebouwd | V-J20; `migratie-0053.integratie.test.ts` |
| JG-I6 | G3 | Een Wmo-collega ziet een Jeugdzaak via zoeken, teller, taak of `/besluiten` | Eigen rollen, tabellen en routes; geen telling over domeinen heen. De database scheidt de domeinen niet: `app_<gemeente>` heeft rechten op de tabellen van beide (AUD-087), dus een fout in een query houdt alleen de code tegen | J4, gebouwd | V-J21, elke route met elke rol; `jeugd-werkplek.integratie.test.ts`; `domeingrenzen.test.ts` |
| JG-I7 | G6 | Beheer of vernietigen verraadt een Jeugdzaak | Antwoord alleen ja of nee, zonder domein; geen reden in de uitvoer | J2, gebouwd | V-J22; tekst van de weigering bij beheer |
| JG-I8 | G1, G3 | Een aanvraag voor een al bekende persoon gaat merkbaar anders | Zelfde antwoord en zelfde stappen | J3, gebouwd | met en zonder bestaande Wmo-persoon |
| JG-I15 | G1 | Met de sleutel van een inzending ziet een ouder het antwoord op een aanvraag van een ander, of zonder gezag dat op de eigen aanvraag | Eerst de verse toets, daarna de vergelijking met de aanvrager en de inhoud; anders dezelfde 409 zonder gegevens, en de audit noemt de aanvraag van een ander niet (ADR-0046) | gebouwd | GC-206 |
| JG-I9 | alle | De hulpvraag of het antwoord over gezag staat in een log of foutmelding | Vaste foutteksten; geen invoer in excepties | J3, gebouwd | een merkwoord in elk vrij veld, daarna zoeken in log, audit, mail en XML |
| JG-I18 | G1 | Via "wie zag mijn gegevens" ziet een ouder zonder gezag, de andere ouder of het kind zelf dat er een aanvraag is, of dat een ouder keek | Alleen aanvragen die de ouder zelf deed, na een verse toets per kind; anders ontbreken de regels zonder reden, met een vaste zin voor iedereen. Een regel van een ouder over jeugdhulp staat in niemands lijst | gebouwd (2026-12-30) | V-J26; `ouderroute.test.ts`, `raadplegingen.integratie.test.ts`, `wie-zag-mijn-gegevens.feature` |
| JG-I19 | G1 | De lijst verraadt de aanvrager iets over de andere ouder: een gesprek, een bezwaar of een blokkade | Alleen het doel en een aantal; nooit de handeling, het tijdstip of de inhoud | gebouwd (2026-12-30) | V-J26; `raadpleging.test.ts` |
| JG-I20 | G1 | De ouder ziet hoe vaak en wanneer de gemeente in de zaak keek, terwijl er een zorg is over de veiligheid van het kind | De consulent kan een blokkade zetten; die sluit de hele zaak voor de ouder, ook deze lijst. Alleen de lijst dichtzetten kan niet | [Q] Privacy officer, vóór echte gegevens (vraag 7 in het plan) | `jeugd-gezamenlijk-gezag.integratie.test.ts` (de blokkade) |
| JG-I21 | G3 | De cijfers over waar het werk ligt worden een lijst van wie traag is, of tonen een teamleider een zaak van een ander team | Alleen aantallen en dagen per stap en per eigen team. In een stap het zaaknummer, de dagen en de termijn; geen consulent, kind of ouder, geen filter en geen export. Hoelang stappen duurden, staat er pas vanaf vijf zaken, zonder zaaknummer en zonder het aantal als het er minder zijn (R-086). Vaste velden, met een test die faalt bij een extra veld. Een ander team of een andere gemeente geeft 404 met een auditregel | gebouwd (R-084, ADR-0053). [Q] ondernemingsraad (B-111) | `jeugdwerk.integratie.test.ts`, `jeugdhulp-aanvragen.feature`; GC-296, GC-297, GC-300 |
| JG-R6 | G2 | Een nieuw soort auditregel van Jeugd ontbreekt in de lijst zonder dat iemand het merkt | Een test eist dat elk objecttype van Jeugd in de lijst staat, of met een reden erbuiten; de integratietests vergelijken daarnaast elke auditregel die ze maken | gebouwd (2026-12-30) | `raadplegingen-opslag.test.ts`, `jeugdwerk.integratie.test.ts`, `jeugdverzending.integratie.test.ts` |
| JG-D1 | G2 | De bron ligt stil en niemand kan meer iets | Portaal dicht, werkplek open; mail en verzending blijven klaarstaan | J3, gebouwd | V-J4 |
| JG-D2 | G1 | Veel verzoeken om kinderen of nummers te raden | De bestaande inloglimiet; geen verschil tussen antwoorden | J3, gebouwd | V-J5 |
| JG-D3 | G5 | Een fout in de verzending van Jeugd houdt de Wmo tegen, of andersom | Elk domein een eigen ronde; een fout stopt alleen die | J7, gebouwd | `verzendproces.test.ts`: een domein dat faalt |
| JG-E1 | G3 | Een dubbelrol geeft samen meer dan elk apart | Het doel bepaalt het domein; elke query blijft binnen één domein | J4, gebouwd | V-J21; wie in beide werkt, ziet per lijst één domein |
| JG-E3 | G3 | Een rol van een nieuw domein telt vanzelf als een rol van de Wmo en krijgt zo toegang tot Wmo-zaken | Elke rol staat met haar domein in de code en in de trigger op `teamlid`; een onbekende rol kan in geen enkel team (ADR-0042, aanvulling 2026-12-25) | AUD-054, gebouwd | `migratie-0079.integratie.test.ts`, `domeingrenzen.test.ts` |
| JG-E2 | G2 | Iemand zet de toets uit bij een storing of voor een demo | Geen instelling om hem uit te zetten; de nagebootste bron start niet zonder expliciete keuze | J3, gebouwd | configuratie zonder bron: API start niet |
| JG-S7 | G7 | Iemand die geen aanbieder van de gemeente is, vraagt hulp aan voor een kind, of een aanbieder noemt een verwijzer die er niet was | Alleen een afzender uit de inrichting van deze gemeente; de consulent beantwoordt of er een geldige verwijzing is; twee mensen beslissen, en elke ouder met gezag krijgt het besluit. Wie het bericht echt stuurde, bewijst de PoC niet [Q] | 2, gebouwd | GC-351, GC-352; `jeugdontvanger.test.ts`, `verwijzingroute.test.ts` |
| JG-S8 | G8 | Iemand zonder gezag belt en laat hulp beginnen voor een kind | De consulent ziet of de beller volgens de bron gezag heeft, en legt vast wie belde; zonder vastgesteld gezag een reden en een taak; het besluit wacht op het gezag; de hulp stopt op de einddatum | 4 | V-J39, V-J40 |
| JG-S9 | G1, G3 | Een pgb voor hulp die er niet is, of voor iemand die het budget niet kan beheren | Drie voorwaarden met een motivering; twee mensen; hoogstens een jaar; de SVB betaalt pas na een overeenkomst. Het heronderzoek ontbreekt: niet voor echt gebruik | 5 | V-J41, V-J42 |
| JG-T10 | G7 | Hetzelfde verzoek geeft twee zaken of twee toewijzingen | Uniek op afzender, identificatie en dagtekening; één zaak per gevraagd product; het scherm toont een lopende toewijzing van hetzelfde product | 2, gebouwd | GC-351; `jeugdontvanger.test.ts`, `verzoeken-verwerken.test.ts`, `migratie-0137.integratie.test.ts` |
| JG-T11 | G3 | Spoedhulp loopt door zonder dat iemand een besluit neemt | Verplichte einddatum van hoogstens twaalf weken; een uiterste beslisdag in de werkvoorraad; een taak twee weken voor het einde; verlengen kan niet | 4 | V-J39, V-J40 |
| JG-T12 | G3 | Het bedrag van een pgb klopt niet, of het tarief wijzigt tussen voorstel en besluit | Het systeem rekent, in centen; tarieven hebben een ingangsdag en een geschiedenis; wijzigt het bedrag, dan vervalt de aanbieding | 5 | V-J41 |
| JG-R7 | G3 | Een verzoek verdwijnt: het is `buiten het platform` afgehandeld en niemand weet hoe | Uitkomst, toelichting en bevestiging zijn verplicht en niet te wijzigen; de teamleider ziet de aantallen per reden; een bericht zonder zaak staat in een lijst | 2, gebouwd: de lijst; 3: afhandelen buiten het platform | GC-351, V-J38 |
| JG-I23 | G7 | Het antwoord aan de aanbieder zegt te veel over het gezin | Alleen de code van de standaard, en bij woonplaats de gemeente; geen toelichting, gezag of oordeel | 2, gebouwd: het retourbericht; 3: het antwoord | V-J36, V-J37 |
| JG-I24 | G3 | De brief aan de ene ouder verraadt waar de andere woont of dat die er is | Elke ouder een eigen brief die alleen hemzelf noemt; geen adres in de brief of op het scherm; het besluit noemt niet wie er nog meer een brief kreeg | 2, gebouwd | GC-352; `verwijzingroute.test.ts`, `jeugdhulp-na-verwijzing.feature` |
| JG-I25 | G2, G7 | De gezagsbron wordt over een gezin bevraagd na een verzoek van een derde | Pas als de consulent de zaak behandelt, met een vaststelling en een auditregel | 2, gebouwd | GC-350; `verzoeken-verwerken.test.ts`, `verwijzingroute.test.ts` |
| JG-I26 | G8 | Een consulent zoekt via spoed een kind op zonder dat er spoed is | Een apart recht; alleen op BSN; alleen naam, geboortedatum en inschrijving; elke zoekvraag een auditregel; de teamleider ziet het aantal zoekvragen zonder start | 4 | V-J39 |
| JG-I27 | G9 | De melding aan de SVB zegt meer dan nodig, of gaat uit met een ouder die geen gezag meer heeft | Alleen het kind, de ouder die aanvroeg, het bedrag en de periode; geen budgetplan, hulpverlener of motivering; een verse toets vlak voor elke poging | 5 | V-J43 |
| JG-D4 | G7 | Een aanbieder stuurt heel veel of heel grote berichten | Een grens aan de grootte en aan het aantal per ronde; ontvangen gaat los van verwerken; een domein dat faalt, houdt de andere niet tegen | 2, gebouwd | `verzendproces.test.ts`, `jeugdontvanger.test.ts` |
| JG-E4 | G8 | Wie het recht op spoed heeft, gebruikt het om de tweede persoon te omzeilen | Alleen tijdelijke hulp; vervolghulp vraagt een volledige beoordeling en een ander die vaststelt; de teamleider ziet elke start van het team | 4 | V-J39, V-J40 |

## Wat blijft over

- [A] Timing: een geweigerd verzoek kan iets sneller of langzamer zijn dan een onbekend nummer. Gemeten in
  J3 op een lokale database: 2,3 ms tegen 1,4 ms (mediaan). Met een echte gezagsbron wordt het verschil groter, want een onbekend
  nummer vraagt de bron niets. We beloven geen gelijke tijd. Raden helpt weinig: het nummer is een willekeurige UUID, en het
  antwoord zelf is gelijk.
- [A] Wie met een ouder meekijkt op diens scherm, ziet wat die ouder ziet.
- [A] Verandert het gezag, dan merkt het systeem dat pas bij de volgende handeling. Het krijgt geen bericht uit de BRP.
- [Q] Een gezagsbron die achterloopt op een uitspraak van de rechter. De blokkade helpt alleen als de gemeente het hoort.
- [A] Een brief die is afgedrukt, is buiten het systeem: wie hem ziet of kwijtraakt, blijft onbekend.
- [Q] Wordt het kind tijdens de behandeling twaalf, dan gaat het besluit per post naar de ouder met gezag (ADR-0043, aanvulling
  2026-12-23, GC-200). Het kind heeft dan ook eigen rechten; of het zelf bericht moet krijgen, is een vraag voor de jurist.
- [Q] Is een bericht eenmaal weg, dan haalt het systeem het niet terug, ook niet als het gezag daarna verandert.
- [Q] Een DPIA is nodig voor echt gebruik (B-020 art. 35 lid 3). Voor de PoC met verzonnen gegevens niet.
- [Q] Of een verzoek echt van de genoemde aanbieder komt, hangt in het echt af van de aansluiting (G7). De nagebootste keten bewijst daar niets over.
- [A] Bij spoed vertrouwt de gemeente op wat iemand aan de telefoon zegt. De consulent belt zo nodig terug; het systeem dwingt dat niet af.
- [A] Het overzicht van spoedstarts helpt alleen als de teamleider ernaar kijkt.
