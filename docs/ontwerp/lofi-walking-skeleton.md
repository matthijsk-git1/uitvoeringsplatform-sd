# Lo-fi ontwerpen voor de walking skeleton

Status: voorstel, 2026-10-20. De plek van de schermen is besloten op 2026-10-28 (Matthijs): in de
repository. Stap C van het plan voor de flows en lo-fi ontwerpen. De bron blijft
`flows-walking-skeleton.md`: het ontwerp volgt de flows, niet andersom. Ontwerpen veranderen nog;
dit legt vast wat we ervan leerden.

## Waar

De schermen staan in [`lofi/`](lofi/), per scherm een HTML-bestand en een PNG van de hele pagina.
De repository is de bron (basisdocument, werkdocument van 14 oktober 2026, hoofdstuk Ontwerp,
design system; audit T-25). Besloten door Matthijs op 2026-10-28.

- **Herkomst.** De bestanden komen uit het canvas in Claude Design
  (<https://claude.ai/artifact/Szd6PRiAZtj3VEs4JCm1Ki>, privé, drie pagina's: inwoner, consulent en
  teamleider), versie van 2026-10-20, overgenomen op 2026-10-28. Tekst en opmaak zijn ongewijzigd. Wel
  anders: de runtime van het canvas is eruit (geen scripts), de stijl staat in de pagina zelf, er
  staat een regel commentaar met de herkomst bovenaan, en de links tussen de schermen wijzen naar de
  bestanden ernaast. P1 heette in het canvas `Main`.
- **De PNG's** zijn met Chromium gemaakt van de HTML, op telefoonbreedte (390 px) voor het portaal en
  op 1280 px voor de werkplek.
- **Wijzigen [P].** Het canvas mag een werkkopie blijven. Een wijziging telt pas als ze in `lofi/` staat,
  met de PNG opnieuw gemaakt en een regel in de tabel hieronder als de les verandert.

Alles is synthetisch: gemeente Vlietdorp, inwoner Sam Jansen, consulenten als intern ID (`C-15`),
peildatum vrijdag 20 november 2026. Er staat geen BSN op de schermen. Lo-fi: grijstinten, geen
huisstijl, wel de maten van NL Design System (ADR-0007) voor tekst en klikvlakken.

## Wat we leerden

- **Een balk met het doel op elk werkplekscherm.** Het doel uit R-005 (ADR-0024) staat bovenaan:
  `onderzoek`, `termijnen bewaken`, `werk verdelen`, `persoon koppelen`, `besluit voorbereiden`.
  Zo ziet de medewerker waarvoor de raadpleging in de audittrail komt.
- **Een kleine standaardweergave is ook doelbinding.** Elke getoonde melding schrijft een
  auditregel (ADR-0015). Een lijst van 64 of 312 meldingen toont daarom eerst wat aandacht vraagt;
  de rest pas op verzoek. Tellers per termijnstatus raadplegen geen melding. [Q] Klopt dat, of is
  een teller ook een raadpleging?
- **Grote aantallen zijn vooral een signaal voor de teamleider.** De consulent hoort een
  overzichtelijke voorraad te hebben; bij de teamleider is een grote lijst normaal, en daar helpt
  belasting per consulent bij het verdelen.
- **Toewijzen werkt als een voorstel dat je nakijkt.** De verdeelregel doet per melding een
  voorstel; zelf kiezen of herverdelen vraagt een reden. Naast de lijst staat de belasting erna.
  Werk van een afwezige collega overdragen is een eigen scherm geworden (T3), los van toewijzen.
- **Over de grens van een domein alleen met toestemming (P7).** W2 toont zonder uitdrukkelijke
  toestemming niets over Jeugd, Participatie of schuldhulp, en zegt waarom (Wmo art. 5.1.1 lid 4,
  B-001). Met toestemming: de contactpersoon en een afstemverzoek als taak (W7), nooit het dossier.
  Alleen ontwerp.

## Per scherm

| Code | Scherm | Bestand | Notitie |
| --- | --- | --- | --- |
| P1 | Melden (nakijken) | [PNG](lofi/P1-melden.png) · [HTML](lofi/P1-melden.html) | Vooringevulde gegevens met herkomst; per antwoord wijzigen. Telefoonformaat. |
| P2 | Ontvangstbevestiging | [PNG](lofi/P2-ontvangstbevestiging.png) · [HTML](lofi/P2-ontvangstbevestiging.html) | Persoonlijk plan uiterlijk zeven dagen na de melding (Wmo art. 2.3.2 lid 2, B-001). [Q] Hoe tellen we die dagen? [Q] Welk kanaal is de officiële bevestiging: portaal, post of e-mail? |
| P3 | Mijn zaak | [PNG](lofi/P3-mijn-zaak.png) · [HTML](lofi/P3-mijn-zaak.html) | Status, volgende stap en termijn. [Q] Ziet de inwoner de naam van de consulent of alleen rol en team (P8)? |
| P4 | Verslag nakijken | [PNG](lofi/P4-verslag-nakijken.png) · [HTML](lofi/P4-verslag-nakijken.html) | Per onderwerp "klopt" of "correctie vragen"; los daarvan "aanvragen" en "eens met de oplossing". |
| P5 | Wie zag mijn gegevens | [PNG](lofi/P5-wie-zag-mijn-gegevens.png) · [HTML](lofi/P5-wie-zag-mijn-gegevens.html) | Wanneer, welke rol, met welk doel; rol en team, geen naam. [Q] Is dat de goede keuze (P8)? |
| W1 | Werkvoorraad | [PNG](lofi/W1-werkvoorraad.png) · [HTML](lofi/W1-werkvoorraad.html) | Nieuw ten opzichte van de API: de kolommen Cliënt en Beslissen uiterlijk. [Q] Een naam in de lijst is een raadpleging per regel; is dat nodig voor het doel? |
| W1 groot | Werkvoorraad bij 64 meldingen | [PNG](lofi/W1-groot.png) · [HTML](lofi/W1-groot.html) | Tellers, dan alleen wat aandacht vraagt; "Overige" pas op verzoek, per 25. [Q] Is 25 een goede maat? |
| W2 | Zaak | [PNG](lofi/W2-zaak.png) · [HTML](lofi/W2-zaak.html) | Hulpvraag, termijnen, persoonlijk plan, status van het ketenbericht; het signaal over andere domeinen alleen met toestemming. **Gebouwd** (F2, 2026-11-14; [schermen](schermen/werkplek/)): status, hulpvraag, termijnen met of het onderzoek is uitgevoerd (R-013), taken met soort en status, en de doelbalk als vaste tekst per scherm [A]; uit één verzoek, dus één auditregel. [Q] Naast "Onderzoek uitgevoerd" kan "verstreken" staan bij een onderzoek dat binnen de termijn is uitgevoerd: de termijnstatus (R-002) houdt nog geen rekening met een uitgevoerd onderzoek (R-013, `besluiten-briefing-d.md` punt 19); de werkplek lost dat niet zelf op. Een open taak correctieverzoek wordt pas met V4 een link naar het verzoek. **Afwijkingen** (plan-werkplek-zaak-en-verslag.md, "Wat erbuiten blijft"): geen naam van de cliënt in de kop (de API geeft geen naam; [Q] is een naam nodig voor het doel?); geen persoonlijk plan (W5, een eigen scherm); geen eerdere en lopende Wmo-zaken (R-011); geen betrokkenen, andere domeinen of ketenbericht (niet gebouwd; andere domeinen is alleen ontwerp, P7); geen Taken (W7) en Contactmoment in de kop (W7 heeft geen route; het contactmoment komt met W8); de links naar het verslag en de documenten komen met hun schermen (V2, D1), het besluit (W6) hoort niet bij deze ronde. |
| W3 | Koppeling beoordelen | [PNG](lofi/W3-koppeling-beoordelen.png) · [HTML](lofi/W3-koppeling-beoordelen.html) | Doel `persoon koppelen`. Koppelen alleen op het BSN; het systeem stelt voor, de consulent bevestigt of kiest een nieuwe persoon (P4). |
| W4 | Verslag | [PNG](lofi/W4-verslag.png) · [HTML](lofi/W4-verslag.html) | Zeven onderwerpen met herkomst; correcties met afhandeling. Wie accordeert, is besloten: de consulent zelf, verstrekken is accorderen (`besluiten-briefing-d.md` punt 3; R-014). **Gebouwd, deels** (V2 en V3, 2026-11-14; [schermen](schermen/werkplek/)): het concept lezen en opslaan op `/meldingen/:id/verslag`, met "Onderwerp a" tot en met "g" en de wettekst uit de API als uitleg (besluit 2), per onderwerp de inhoud, niet van toepassing met een reden, en de herkomst; opslaan is een knop, één auditregel per keer (R-012); het scherm toetst zelf niets en toont bij een weigering de zin van de API, en bij een verlopen sessie, een te groot verslag of een bezette melding wat je dan doet; tijdens het opslaan alleen-lezen; na het delen op slot, te lezen maar niet te wijzigen ([P] in het plan); de doelbalk als vaste tekst [A], met wanneer er een auditregel komt; een link vanuit de zaak. Delen met de inwoner (V3): een eigen blok dat verstrekt wat is opgeslagen (R-014), na een vraag of je het zeker weet, want het kan niet terug [P]; staat er iets op het scherm dat nog niet is opgeslagen, dan zegt het scherm eerst opslaan en stuurt het niets (één klik, één aanroep); na het delen de versie en het tijdstip bovenaan en het formulier op slot, zonder het verslag opnieuw op te halen; een weigering uit het veld `reden`, niet uit de zin (besluit 1): bij lege onderwerpen de fout aan het veld van elk leeg onderwerp, bij geen instemming en geen verslag een vaste zin; al gedeeld (409) en geen duidelijk antwoord (502, 504) halen het verslag opnieuw op; even bezet noemt na hoeveel seconden opnieuw. Het portaal noemt de versie naast de dag van delen. Nog niet: het blok "Met de inwoner" met alle versies en de reactie, en de correcties met afhandeling; bij een open correctieverzoek gaat het formulier weer open (V4). **Afwijkingen** (plan-werkplek-zaak-en-verslag.md, "Wat erbuiten blijft"): geen naam van de cliënt en geen datum van het gesprek in de kop (de API geeft ze niet; de kop is "Verslag van melding M-1"); geen korte titels bij de onderwerpen zoals op de lo-fi (besluit 2: korte titels komen later, van Matthijs); geen "vooringevuld uit de hulpvraag" of "betrokkenen uit de zaak" bij een onderwerp (de herkomst is vrije tekst, R-012); geen voorgestelde oplossing (het concept heeft alleen de zeven onderwerpen, R-012); geen blok Accorderen (besloten, zie hierboven); geen Taken en Contactmoment in de kop (zie W2). |
| W5 | Documenten | [PNG](lofi/W5-documenten.png) · [HTML](lofi/W5-documenten.html) | Soort, herkomst, doel en onderwerp per document. Bewaren "met de zaak": vijftien jaar na de laatste wijziging (Wmo art. 5.3.4, B-001). [Q] Hoe verhoudt dat zich tot de selectielijst? **Gebouwd** (D1, 2026-11-14; [schermen](schermen/werkplek/)): een eigen scherm op `/meldingen/:id/documenten`, met een link vanuit de zaak, want de lijst schrijft een auditregel per document. Per document de omschrijving (het veld `onderwerp`, op het scherm "Omschrijving van het document" [P], omdat het verslag "onderwerp" al gebruikt voor de zeven onderwerpen), soort, herkomst, dag van toevoegen, type en grootte, en of de inwoner het ziet; de omschrijving is een link naar het bestand, altijd als bijlage (DOC5). Toevoegen met bestand, soort, herkomst en omschrijving; het scherm toetst type en grootte vooraf als hulp, de API beslist. Vrijgeven na een bevestiging in het scherm [P]. De doelbalk met `onderzoek` als vaste tekst [A]. **Afwijkingen** (plan-werkplek-documenten.md, "Wat erbuiten blijft"): geen werkaantekeningen (GC-069 wacht op een toets); geen kolom Bewaren (geen veld; de [Q] hierboven staat open); geen "Bij onderwerp" (geen koppeling met de zeven onderwerpen); het verslag staat niet in de lijst (eigen scherm); geen document in de pagina bekijken (DOC5); geen intrekken of verwijderen (geen route); geen Taken in de kop (W7). Het doel staat niet per document: de API schrijft voor elke handeling `onderzoek`. [Q] Het persoonlijk plan van de inwoner (R-020) staat met een knop Vrijgeven in de lijst; de API laat dat toe, maar heeft het zin? |
| W6 | Besluit voorbereiden | [PNG](lofi/W6-besluit-voorbereiden.png) · [HTML](lofi/W6-besluit-voorbereiden.html) | Aanvraagdatum en beslistermijn; conceptbeschikking. [Q] Wanneer moet een zaak langs een toetser? |
| W7 | Taken | [PNG](lofi/W7-taken.png) · [HTML](lofi/W7-taken.html) | Overdracht, correctie, uitgebleven retourbericht en afstemverzoek, elk met aanleiding. |
| W8 | Contactmoment | [PNG](lofi/W8-contactmoment.png) · [HTML](lofi/W8-contactmoment.html) | Vastleggen zonder melding, omzetten in een melding. [Q] Wat mogen we bewaren, met welk doel en hoe lang? **Gebouwd** (C1, 2026-11-14; [schermen](schermen/werkplek/)): op `/contactmoment`, met "Contactmoment vastleggen" in de kop bij de rol consulent en de doelbalk "Doel: contact vastleggen" [A]; de uitleg, kanaal (telefoon, balie, e-mail), onderwerp (alleen algemene voorziening, R-VB2) en optioneel een BSN, alleen in de body en leeg zodra het antwoord er is (dreigingsmodel `contactmoment.md`, CM10 tot en met CM12). Daarna kanaal, onderwerp, tijdstip en of het aan een inwoner hangt, niet wie; bij een inwoner registreren als melding, met nummer, meldingsdatum en de zin dat de melding wordt verdeeld, zonder link naar de zaak [P]. **Afwijkingen** (plan-werkplek-contactmoment.md, "Wat erbuiten blijft"): geen korte omschrijving (geen vrije tekst, CM6); geen "doorverwezen naar" (geen veld in de API); één onderwerp (R-VB2; meer vraagt een eigen besluit); geen knop "Dit is een melding" zonder eerst vast te leggen (registreren gaat via het contactmoment); geen lijst van contactmomenten en geen zoeken per persoon (geen route; zoeken maakt het orakel groter, CA4); geen Taken in de kop (W7). "Twijfelt u? Dan is het een melding" staat er niet: die twijfelregel is nog niet besloten (R-019, `twijfels-briefing-b.md` punt 2); het scherm zegt alleen wat de bron zegt: een vraag over meer dan een algemene voorziening is geen contactmoment, en of het een melding is, beslist de inhoud van de vraag, niet het kanaal (R-019, B-008 par. 3.4). [Q] Alleen in dit scherm: het ID van het contactmoment leeft alleen in het scherm, want er is geen route die het teruggeeft (CM2); wie het scherm verlaat, kan het niet meer vanuit de werkplek als melding registreren. Later registreren vraagt een eigen plan. |
| T1 | Teamwerkvoorraad | [PNG](lofi/T1-teamwerkvoorraad.png) · [HTML](lofi/T1-teamwerkvoorraad.html) | Termijn, status, team en consulent als intern ID; geen inhoud (T4). [Q] Wordt dat een naam? [Q] Welke stuurinformatie gebruikt een teamleider echt? **Gebouwd** (T1, 2026-11-14; [schermen](schermen/werkplek/)): op `/team`, en het startscherm van een teamleider zonder rol consulent (keuze 5); uit één verzoek, met een auditregel per getoonde melding. Melding, meldingsdatum, einde onderzoek, termijn met uitleg, status, team en toegewezen of niet [P], in de volgorde van de API; geen link naar een melding en geen oppakken (T4). De doelbalk `termijnen bewaken` als vaste tekst [A]. De kop toont "Mijn werkvoorraad" bij de rol consulent en "Teamwerkvoorraad" bij de rol teamleider; wie beide heeft, ziet beide (T5). **Afwijkingen** (plan-werkplek-teamwerkvoorraad.md, "Wat erbuiten blijft"): geen tellers bovenaan (geen veld in de API; tellen in de werkplek is rekenwerk; [Q] is een teller een raadpleging?); geen "Toegewezen aan" als ID of naam, alleen toegewezen of niet (een naam komt met de route voor de leden van een team, T2); geen kolom Actie en geen "Toewijzen en herverdelen" in de kop (T2); geen "Teamleider · team Noord" in de kop en geen teamnaam in de kop van de lijst: een teamleider kan van meer teams teamleider zijn, en de API geeft het team als intern ID, zonder naam, in een eigen kolom die de lo-fi niet heeft. |
| T1 groot | Teamwerkvoorraad bij 312 meldingen | [PNG](lofi/T1-groot.png) · [HTML](lofi/T1-groot.html) | Tellers en belasting per consulent; selecteren en toewijzen gaat naar T2. [Q] Gebruiken teamleiders belasting per consulent echt? [Q] Is een teller een raadpleging? |
| T2 | Toewijzen en herverdelen | [PNG](lofi/T2-toewijzen-en-herverdelen.png) · [HTML](lofi/T2-toewijzen-en-herverdelen.html) | In drie stappen: geselecteerd, voorstel nakijken, bevestigen. Reden bij zelf kiezen of herverdelen; de consulent moet lid zijn van het team (T3). [Q] Is de werkverdeler een eigen rol? [Q] Mag de teamleider meer zien dan de termijn? |
| T3 | Werk van een afwezige collega | [PNG](lofi/T3-werk-overdragen.png) · [HTML](lofi/T3-werk-overdragen.html) | Nieuw ten opzichte van de flows (was een deel van T2). Reden verplicht; verdelen volgens de regel, naar één collega, of alleen wat nu aandacht vraagt. [Q] Gaat het werk na de afwezigheid automatisch terug, of is dat een nieuwe keuze? |

## Nieuwe open vragen

Bij de vragen in `flows-walking-skeleton.md` komen er drie bij:

1. Is een teller zonder melding te tonen een raadpleging, met een auditregel?
2. Gebruiken teamleiders belasting per consulent bij het verdelen?
3. Gaat werk na een afwezigheid automatisch terug naar de consulent?
