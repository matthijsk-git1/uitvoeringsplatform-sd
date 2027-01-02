# Schermen

Gemaakt door `pnpm schermenboek` (`tests/schermenboek/`); niet met de hand aanpassen. Elk scherm in elke
toestand, met een nagebootste BFF en alleen synthetische gegevens. De werkplek op laptopformaat (1280 breed,
peildatum 2026-11-16), het portaal en de bouwstenen uit `packages/design-system/` op een telefoon (390 breed)
en een laptop (1280 breed). Een laptop op schaal 1; een telefoon op schaal 2, want anders is de tekst te klein.
Een nieuw scherm is een nieuw bestand in `tests/schermenboek/<app>/`; een nieuwe toestand een regel in dat
bestand.

Een pull request legt alleen de eigen schermen vast, met `pnpm schermenboek <app>/<scherm>`: het lettertype
verschilt per machine, en een volledige run maakt dan elke afbeelding opnieuw. Alle schermen alleen als de kop
of een gedeelde bouwsteen verandert. De afbeeldingen hier komen van Linux met de Chromium van Playwright, zoals
in de cloudomgeving; een volledige run hoort daar ook, anders wisselt een scherm bij elke PR van lettertype.
Is de Chromium van Playwright daar een andere versie dan het pakket vraagt, kies dan de volledige Chromium met
`SCHERMENBOEK_CHROMIUM`, niet de headless shell: die negeert de taal, en dan staat er "Choose File".

## Werkplek

### Startscherm

#### Uitgelogd: kies je gemeente

![Startscherm, Uitgelogd: kies je gemeente](werkplek/startscherm--uitgelogd.png)

#### Zonder sessie een lijst geopend: eerst inloggen

![Startscherm, Zonder sessie een lijst geopend: eerst inloggen](werkplek/startscherm--op-een-adres.png)

#### Zonder sessie het adres van een zaak geopend: na het inloggen kom je daar terug

![Startscherm, Zonder sessie het adres van een zaak geopend: na het inloggen kom je daar terug](werkplek/startscherm--op-een-zaak.png)

#### Na een mislukte inlog

![Startscherm, Na een mislukte inlog](werkplek/startscherm--inloggen-mislukt.png)

#### Na een inlog met een account dat geen medewerker is

![Startscherm, Na een inlog met een account dat geen medewerker is](werkplek/startscherm--inloggen-geweigerd.png)

### Werkvoorraad

#### Vijf meldingen, elk met een andere termijnstatus

![Werkvoorraad, Vijf meldingen, elk met een andere termijnstatus](werkplek/werkvoorraad--vol.png)

#### Op wie elke melding wacht en welke taken er openstaan, met een teruggestuurd besluit (R-004)

![Werkvoorraad, Op wie elke melding wacht en welke taken er openstaan, met een teruggestuurd besluit (R-004)](werkplek/werkvoorraad--wacht-op.png)

#### De inwoner geeft nog een aanvulling: de beslistermijn staat stil, zonder uiterste datum (R-090)

![Werkvoorraad, De inwoner geeft nog een aanvulling: de beslistermijn staat stil, zonder uiterste datum (R-090)](werkplek/werkvoorraad--staat-stil.png)

#### Alleen de meldingen die op de toetser wachten

![Werkvoorraad, Alleen de meldingen die op de toetser wachten](werkplek/werkvoorraad--wacht-op-toetser.png)

#### De uitleg bij alle termijnen, met één knop aangezet

![Werkvoorraad, De uitleg bij alle termijnen, met één knop aangezet](werkplek/werkvoorraad--met-uitleg.png)

#### Vierenzestig meldingen: vijftien per pagina, hier de tweede

![Werkvoorraad, Vierenzestig meldingen: vijftien per pagina, hier de tweede](werkplek/werkvoorraad--lange-lijst.png)

#### Alleen meldingen in behandeling met een beslistermijn

![Werkvoorraad, Alleen meldingen in behandeling met een beslistermijn](werkplek/werkvoorraad--in-behandeling-beslistermijn.png)

#### Vandaag geselecteerd, alleen 2026-000004

![Werkvoorraad, Vandaag geselecteerd, alleen 2026-000004](werkplek/werkvoorraad--vandaag.png)

#### 2026-000550 valt buiten Vandaag. De consulent kan de zoekopdracht uitbreiden

![Werkvoorraad, 2026-000550 valt buiten Vandaag. De consulent kan de zoekopdracht uitbreiden](werkplek/werkvoorraad--zoeken-in-selectie.png)

#### 2026-000550 gevonden in de eigen werkvoorraad, met de mogelijkheid om Vandaag te hervatten

![Werkvoorraad, 2026-000550 gevonden in de eigen werkvoorraad, met de mogelijkheid om Vandaag te hervatten](werkplek/werkvoorraad--zoeken-in-alle.png)

#### Wel meldingen toegewezen, geen met de gekozen termijnstatus

![Werkvoorraad, Wel meldingen toegewezen, geen met de gekozen termijnstatus](werkplek/werkvoorraad--lege-selectie.png)

#### De einddatum is onbekend, de uitleg blijft zichtbaar

![Werkvoorraad, De einddatum is onbekend, de uitleg blijft zichtbaar](werkplek/werkvoorraad--zonder-einddatum.png)

#### Een melding met een aanvraag: de beslistermijn loopt en de badge noemt haar (R-027)

![Werkvoorraad, Een melding met een aanvraag: de beslistermijn loopt en de badge noemt haar (R-027)](werkplek/werkvoorraad--met-beslistermijn.png)

#### Niets aan jou toegewezen

![Werkvoorraad, Niets aan jou toegewezen](werkplek/werkvoorraad--leeg.png)

#### De werkvoorraad kon niet worden opgehaald, met het verzoeknummer om door te geven

![Werkvoorraad, De werkvoorraad kon niet worden opgehaald, met het verzoeknummer om door te geven](werkplek/werkvoorraad--fout.png)

#### Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen

![Werkvoorraad, Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen](werkplek/werkvoorraad--oppakken-even-bezet.png)

#### Oppakken gelukt, opnieuw ophalen mislukt. De oude lijst is weg

![Werkvoorraad, Oppakken gelukt, opnieuw ophalen mislukt. De oude lijst is weg](werkplek/werkvoorraad--herladen-mislukt.png)

### Werkvoorraad, afgerond

#### De vier manieren waarop een zaak klaar is: besluit, ingetrokken, doorgestuurd en gesloten

![Werkvoorraad, afgerond, De vier manieren waarop een zaak klaar is: besluit, ingetrokken, doorgestuurd en gesloten](werkplek/afgerond--vol.png)

#### Achttien afgeronde meldingen, vijftien per pagina

![Werkvoorraad, afgerond, Achttien afgeronde meldingen, vijftien per pagina](werkplek/afgerond--lange-lijst.png)

#### De afgelopen zes weken is er niets afgerond

![Werkvoorraad, afgerond, De afgelopen zes weken is er niets afgerond](werkplek/afgerond--leeg.png)

#### De lijst kon niet worden opgehaald; de tabbladen blijven staan

![Werkvoorraad, afgerond, De lijst kon niet worden opgehaald; de tabbladen blijven staan](werkplek/afgerond--fout.png)

### Mijn taken

#### Overdracht en correctieverzoek bij dezelfde melding, en een mogelijke dubbele persoon

![Mijn taken, Overdracht en correctieverzoek bij dezelfde melding, en een mogelijke dubbele persoon](werkplek/taken--vol.png)

#### Een mogelijke dubbele persoon beoordelen: alleen wat gelijk is en wat verschilt, geen gegevens (R-006)

![Mijn taken, Een mogelijke dubbele persoon beoordelen: alleen wat gelijk is en wat verschilt, geen gegevens (R-006)](werkplek/taken--dubbele-persoon-beoordelen.png)

#### Na het afhandelen van de overdracht: de bevestiging en de lijst zonder die taak

![Mijn taken, Na het afhandelen van de overdracht: de bevestiging en de lijst zonder die taak](werkplek/taken--overdracht-afgehandeld.png)

#### Taken retourbericht: de aanbieder keurde af, en de aanbieder reageerde niet (R-032)

![Mijn taken, Taken retourbericht: de aanbieder keurde af, en de aanbieder reageerde niet (R-032)](werkplek/taken--retourbericht.png)

#### Een taak retourbericht omdat het versturen steeds mislukt: geen Opnieuw versturen, wel afhandelen (R-032)

![Mijn taken, Een taak retourbericht omdat het versturen steeds mislukt: geen Opnieuw versturen, wel afhandelen (R-032)](werkplek/taken--niet-verzonden.png)

#### De taak afhandelen met een reden terwijl het systeem blijft proberen te versturen (R-032)

![Mijn taken, De taak afhandelen met een reden terwijl het systeem blijft proberen te versturen (R-032)](werkplek/taken--niet-verzonden-afhandelen.png)

#### Na opnieuw versturen: de bevestiging en de lijst zonder die taak (R-033)

![Mijn taken, Na opnieuw versturen: de bevestiging en de lijst zonder die taak (R-033)](werkplek/taken--opnieuw-verstuurd.png)

#### Het formulier om een taak retourbericht af te handelen zonder opnieuw te versturen, met de reden (R-033)

![Mijn taken, Het formulier om een taak retourbericht af te handelen zonder opnieuw te versturen, met de reden (R-033)](werkplek/taken--niet-opnieuw-versturen.png)

#### Afhandelen zonder reden: de fout bij het veld (R-033)

![Mijn taken, Afhandelen zonder reden: de fout bij het veld (R-033)](werkplek/taken--niet-opnieuw-versturen-zonder-reden.png)

#### Na afhandelen zonder opnieuw te versturen: de bevestiging en de lijst zonder die taak (R-033)

![Mijn taken, Na afhandelen zonder opnieuw te versturen: de bevestiging en de lijst zonder die taak (R-033)](werkplek/taken--niet-opnieuw-verstuurd.png)

#### Geen open taken

![Mijn taken, Geen open taken](werkplek/taken--leeg.png)

#### De taken konden niet worden opgehaald

![Mijn taken, De taken konden niet worden opgehaald](werkplek/taken--fout.png)

### Zaak

#### Vanuit de gevonden zaak 2026-000550 terug naar de eerdere termijnkeuze Vandaag

![Zaak, Vanuit de gevonden zaak 2026-000550 terug naar de eerdere termijnkeuze Vandaag](werkplek/zaak--terug-naar-vandaag.png)

#### In behandeling met documentmomenten, reacties op het verslag en een afgehandeld en een open correctieverzoek

![Zaak, In behandeling met documentmomenten, reacties op het verslag en een afgehandeld en een open correctieverzoek](werkplek/zaak--hulpvraag-taken-onderzoek-uitgevoerd.png)

#### De zaak is gesloten zonder besluit: dat staat bovenaan, en er loopt geen termijn (R-092 van wmo-aanvraag)

![Zaak, De zaak is gesloten zonder besluit: dat staat bovenaan, en er loopt geen termijn (R-092 van wmo-aanvraag)](werkplek/zaak--gesloten.png)

#### De zaak is doorgestuurd naar wie erover gaat (R-091 van wmo-aanvraag)

![Zaak, De zaak is doorgestuurd naar wie erover gaat (R-091 van wmo-aanvraag)](werkplek/zaak--doorgestuurd.png)

#### De aanvraag kwam meer dan een half jaar na het verslag: ga na of het nog klopt (R-092 van wmo-aanvraag)

![Zaak, De aanvraag kwam meer dan een half jaar na het verslag: ga na of het nog klopt (R-092 van wmo-aanvraag)](werkplek/zaak--oud-verslag.png)

#### Ook het eerdere correctieverzoek blijft te openen bij de afgehandelde taken

![Zaak, Ook het eerdere correctieverzoek blijft te openen bij de afgehandelde taken](werkplek/zaak--afgehandelde-taken.png)

#### Een nieuwe melding, met de knop Oppakken

![Zaak, Een nieuwe melding, met de knop Oppakken](werkplek/zaak--nieuw.png)

#### Na het oppakken: in behandeling, met een bevestiging

![Zaak, Na het oppakken: in behandeling, met een bevestiging](werkplek/zaak--opgepakt.png)

#### Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen

![Zaak, Oppakken terwijl de melding even bezet is (503): niet gelukt, opnieuw proberen](werkplek/zaak--oppakken-even-bezet.png)

#### De melding kon niet worden opgehaald

![Zaak, De melding kon niet worden opgehaald](werkplek/zaak--fout.png)

#### Zonder hulpvraag, onderzoek of taken

![Zaak, Zonder hulpvraag, onderzoek of taken](werkplek/zaak--zonder-hulpvraag.png)

#### Het onderzoek is uitgevoerd na het einde van de termijn

![Zaak, Het onderzoek is uitgevoerd na het einde van de termijn](werkplek/zaak--na-de-termijn.png)

#### De onderzoekstermijn is verstreken en er is nog geen verslag verstrekt

![Zaak, De onderzoekstermijn is verstreken en er is nog geen verslag verstrekt](werkplek/zaak--onderzoek-nog-open.png)

#### De einddatum is nog niet te bepalen

![Zaak, De einddatum is nog niet te bepalen](werkplek/zaak--zonder-einddatum.png)

#### Aanvraag ontvangen in het zaakverloop en beide termijnen (R-025, R-027)

![Zaak, Aanvraag ontvangen in het zaakverloop en beide termijnen (R-025, R-027)](werkplek/zaak--met-aanvraag.png)

#### Na afronding blijft de retourtaak bereikbaar. De eerdere termijnen zijn op verzoek te bekijken.

![Zaak, Na afronding blijft de retourtaak bereikbaar. De eerdere termijnen zijn op verzoek te bekijken.](werkplek/zaak--afgerond-met-retourtaak.png)

#### Afgehandeld met een toekenning: de categorie, de grondslag, de laatste wijziging en de vroegste dag van vernietigen (R-034)

![Zaak, Afgehandeld met een toekenning: de categorie, de grondslag, de laatste wijziging en de vroegste dag van vernietigen (R-034)](werkplek/zaak--afgerond-met-bewaring.png)

#### Na afzonderlijke raadpleging staan beide aanbiedingen, de toetsmomenten en de bekendmaking in het zaakverloop

![Zaak, Na afzonderlijke raadpleging staan beide aanbiedingen, de toetsmomenten en de bekendmaking in het zaakverloop](werkplek/zaak--besluitmomenten.png)

#### Niet gevonden of niet aan jou toegewezen

![Zaak, Niet gevonden of niet aan jou toegewezen](werkplek/zaak--niet-gevonden.png)

### Documenten

#### Een offerte, een vrijgegeven medisch advies en het persoonlijk plan van de inwoner

![Documenten, Een offerte, een vrijgegeven medisch advies en het persoonlijk plan van de inwoner](werkplek/documenten--drie-documenten.png)

#### Bij een afgehandelde zaak: de documenten volgen de zaak, met de categorie, de grondslag en de vroegste dag van vernietigen (R-034)

![Documenten, Bij een afgehandelde zaak: de documenten volgen de zaak, met de categorie, de grondslag en de vroegste dag van vernietigen (R-034)](werkplek/documenten--met-bewaring.png)

#### Nog geen documenten, met het formulier

![Documenten, Nog geen documenten, met het formulier](werkplek/documenten--leeg.png)

#### Vrijgeven aan de inwoner: eerst een bevestiging, omdat het niet terug kan

![Documenten, Vrijgeven aan de inwoner: eerst een bevestiging, omdat het niet terug kan](werkplek/documenten--vrijgeven-bevestigen.png)

#### Na het vrijgeven ziet de inwoner de offerte

![Documenten, Na het vrijgeven ziet de inwoner de offerte](werkplek/documenten--vrijgegeven.png)

#### Na het toevoegen van een foto: in de lijst, nog niet zichtbaar voor de inwoner

![Documenten, Na het toevoegen van een foto: in de lijst, nog niet zichtbaar voor de inwoner](werkplek/documenten--toegevoegd.png)

#### Toevoegen zonder iets in te vullen: per veld wat er ontbreekt

![Documenten, Toevoegen zonder iets in te vullen: per veld wat er ontbreekt](werkplek/documenten--formulier-onvolledig.png)

#### De API herkent het bestand niet als PDF, JPEG of PNG

![Documenten, De API herkent het bestand niet als PDF, JPEG of PNG](werkplek/documenten--geweigerd-type.png)

#### Toevoegen terwijl de melding even bezet is (503): niet toegevoegd, met wanneer opnieuw

![Documenten, Toevoegen terwijl de melding even bezet is (503): niet toegevoegd, met wanneer opnieuw](werkplek/documenten--toevoegen-even-bezet.png)

#### De eerste poging kwam aan, en daarna veranderde de consulent nog iets (409, ADR-0046)

![Documenten, De eerste poging kwam aan, en daarna veranderde de consulent nog iets (409, ADR-0046)](werkplek/documenten--toevoegen-al-ontvangen.png)

#### Vrijgeven terwijl de melding even bezet is (503): niet vrijgegeven, met wanneer opnieuw

![Documenten, Vrijgeven terwijl de melding even bezet is (503): niet vrijgegeven, met wanneer opnieuw](werkplek/documenten--vrijgeven-even-bezet.png)

#### De documenten konden niet worden opgehaald

![Documenten, De documenten konden niet worden opgehaald](werkplek/documenten--fout.png)

#### Niet gevonden of niet aan jou toegewezen

![Documenten, Niet gevonden of niet aan jou toegewezen](werkplek/documenten--niet-gevonden.png)

### Verslag

#### Nog geen verslag: de zeven lege onderwerpen met de wettekst

![Verslag, Nog geen verslag: de zeven lege onderwerpen met de wettekst](werkplek/verslag--nog-geen-verslag.png)

#### Een concept: ingevuld, niet van toepassing met een reden, en leeg

![Verslag, Een concept: ingevuld, niet van toepassing met een reden, en leeg](werkplek/verslag--concept.png)

#### Na het opslaan, met een bevestiging

![Verslag, Na het opslaan, met een bevestiging](werkplek/verslag--opgeslagen.png)

#### Niet van toepassing zonder reden: de API weigert, de invoer blijft staan

![Verslag, Niet van toepassing zonder reden: de API weigert, de invoer blijft staan](werkplek/verslag--niet-opgeslagen.png)

#### Even bezet (503, ADR-0033): opnieuw proberen

![Verslag, Even bezet (503, ADR-0033): opnieuw proberen](werkplek/verslag--even-bezet.png)

#### De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met hoe je verder kunt

![Verslag, De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met hoe je verder kunt](werkplek/verslag--sessie-verlopen.png)

#### Zonder toegang bij opslaan (404) sluit het formulier en verdwijnt de dossierinhoud

![Verslag, Zonder toegang bij opslaan (404) sluit het formulier en verdwijnt de dossierinhoud](werkplek/verslag--toegang-vervallen.png)

#### Een volledig verslag delen: eerst de vraag, want het kan niet terug

![Verslag, Een volledig verslag delen: eerst de vraag, want het kan niet terug](werkplek/verslag--delen-bevestigen.png)

#### Na het delen: de versie en het tijdstip, en het formulier op slot

![Verslag, Na het delen: de versie en het tijdstip, en het formulier op slot](werkplek/verslag--na-het-delen.png)

#### Delen met wijzigingen die nog niet zijn opgeslagen: eerst opslaan, er gaat niets weg

![Verslag, Delen met wijzigingen die nog niet zijn opgeslagen: eerst opslaan, er gaat niets weg](werkplek/verslag--eerst-opslaan.png)

#### Niet gedeeld: twee onderwerpen leeg, met de fout aan elk leeg veld

![Verslag, Niet gedeeld: twee onderwerpen leeg, met de fout aan elk leeg veld](werkplek/verslag--niet-gedeeld-leeg.png)

#### Niet gedeeld: de inwoner stemde niet in met berichten via het portaal

![Verslag, Niet gedeeld: de inwoner stemde niet in met berichten via het portaal](werkplek/verslag--niet-gedeeld-geen-instemming.png)

#### Delen terwijl de melding even bezet is (503 met Retry-After, ADR-0033)

![Verslag, Delen terwijl de melding even bezet is (503 met Retry-After, ADR-0033)](werkplek/verslag--delen-even-bezet.png)

#### Al gedeeld, bijvoorbeeld in een ander tabblad (409): opnieuw opgehaald, op slot

![Verslag, Al gedeeld, bijvoorbeeld in een ander tabblad (409): opnieuw opgehaald, op slot](werkplek/verslag--al-gedeeld.png)

#### Niet gedeeld: intussen opgeslagen in een ander tabblad (409, B5); opnieuw opgehaald

![Verslag, Niet gedeeld: intussen opgeslagen in een ander tabblad (409, B5); opnieuw opgehaald](werkplek/verslag--delen-concept-veranderd.png)

#### Al gedeeld met de inwoner: te lezen, op slot

![Verslag, Al gedeeld met de inwoner: te lezen, op slot](werkplek/verslag--gedeeld.png)

#### Gedeeld, met de reactie en een open correctieverzoek: het formulier weer open, verwerken of niet overnemen

![Verslag, Gedeeld, met de reactie en een open correctieverzoek: het formulier weer open, verwerken of niet overnemen](werkplek/verslag--met-open-correctie.png)

#### Onderwerp a aangepast, verwerken: eerst de vraag, want de nieuwe versie gaat naar de inwoner

![Verslag, Onderwerp a aangepast, verwerken: eerst de vraag, want de nieuwe versie gaat naar de inwoner](werkplek/verslag--verwerken-bevestigen.png)

#### Verwerkt: versie 2 gedeeld, het verzoek verwerkt, het formulier weer op slot

![Verslag, Verwerkt: versie 2 gedeeld, het verzoek verwerkt, het formulier weer op slot](werkplek/verslag--correctie-verwerkt.png)

#### Niet verwerkt: het verslag is niet veranderd sinds de laatste versie (reden uit de API)

![Verslag, Niet verwerkt: het verslag is niet veranderd sinds de laatste versie (reden uit de API)](werkplek/verslag--niet-verwerkt-geen-wijziging.png)

#### Niet verwerkt: intussen opgeslagen in een ander tabblad (409, B5); eerst vergelijken (AUD-021)

![Verslag, Niet verwerkt: intussen opgeslagen in een ander tabblad (409, B5); eerst vergelijken (AUD-021)](werkplek/verslag--niet-verwerkt-concept-veranderd.png)

#### Niet verwerkt: onderwerp d klopt niet, met de fout aan dat veld en de focus erop (#256)

![Verslag, Niet verwerkt: onderwerp d klopt niet, met de fout aan dat veld en de focus erop (#256)](werkplek/verslag--niet-verwerkt-ongeldig-onderwerp.png)

#### Niet overnemen zonder uitleg: de fout aan het veld

![Verslag, Niet overnemen zonder uitleg: de fout aan het veld](werkplek/verslag--niet-overnemen-uitleg-ontbreekt.png)

#### Niet overgenomen, met de uitleg die de inwoner leest; het formulier weer op slot

![Verslag, Niet overgenomen, met de uitleg die de inwoner leest; het formulier weer op slot](werkplek/verslag--niet-overgenomen.png)

#### Twee versies met de reactie, een verzoek verwerkt in versie 2 en een niet overgenomen

![Verslag, Twee versies met de reactie, een verzoek verwerkt in versie 2 en een niet overgenomen](werkplek/verslag--na-correcties.png)

#### Wat veranderde in versie 2: het blok open, onderwerp a was en werd, de rest ongewijzigd (#273)

![Verslag, Wat veranderde in versie 2: het blok open, onderwerp a was en werd, de rest ongewijzigd (#273)](werkplek/verslag--na-correcties-verschillen.png)

#### Wat veranderde in versie 2, maar de verschillen konden niet worden opgehaald: sluiten en opnieuw

![Verslag, Wat veranderde in versie 2, maar de verschillen konden niet worden opgehaald: sluiten en opnieuw](werkplek/verslag--na-correcties-verschillen-fout.png)

#### Niet gevonden of niet aan jou toegewezen

![Verslag, Niet gevonden of niet aan jou toegewezen](werkplek/verslag--niet-gevonden.png)

### Besluit voorbereiden

#### Nog geen aanvraag: het formulier om een aanvraag per post, e-mail of balie te registreren

![Besluit voorbereiden, Nog geen aanvraag: het formulier om een aanvraag per post, e-mail of balie te registreren](werkplek/besluit-voorbereiden--zonder-aanvraag.png)

#### Registreren zonder invoer: een fout per veld

![Besluit voorbereiden, Registreren zonder invoer: een fout per veld](werkplek/besluit-voorbereiden--registreren-zonder-invoer.png)

#### Na het registreren: de aanvraag met de uiterste beslisdatum, en een leeg concept

![Besluit voorbereiden, Na het registreren: de aanvraag met de uiterste beslisdatum, en een leeg concept](werkplek/besluit-voorbereiden--geregistreerd.png)

#### De API weigert (422): de dag van ontvangst ligt in de toekomst

![Besluit voorbereiden, De API weigert (422): de dag van ontvangst ligt in de toekomst](werkplek/besluit-voorbereiden--registreren-in-de-toekomst.png)

#### De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016)

![Besluit voorbereiden, De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016)](werkplek/besluit-voorbereiden--registreren-nog-niet-mogelijk.png)

#### De melding is even bezet (503): niet geregistreerd

![Besluit voorbereiden, De melding is even bezet (503): niet geregistreerd](werkplek/besluit-voorbereiden--registreren-bezet.png)

#### Een aanvraag via het portaal, nog geen concept: de vaste delen, en eerst de keuze (R-088)

![Besluit voorbereiden, Een aanvraag via het portaal, nog geen concept: de vaste delen, en eerst de keuze (R-088)](werkplek/besluit-voorbereiden--zonder-concept.png)

#### Een opgeslagen concept waarin nog iets ontbreekt

![Besluit voorbereiden, Een opgeslagen concept waarin nog iets ontbreekt](werkplek/besluit-voorbereiden--concept-onvolledig.png)

#### Na het opslaan: een bevestiging en de nieuwe versie

![Besluit voorbereiden, Na het opslaan: een bevestiging en de nieuwe versie](werkplek/besluit-voorbereiden--opgeslagen.png)

#### De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met bovenaan hoe je verder kunt

![Besluit voorbereiden, De sessie verliep tijdens het schrijven (401): de tekst blijft staan, met bovenaan hoe je verder kunt](werkplek/besluit-voorbereiden--sessie-verlopen.png)

#### De API weigert het opslaan (422): de einddatum ligt vóór de ingangsdatum

![Besluit voorbereiden, De API weigert het opslaan (422): de einddatum ligt vóór de ingangsdatum](werkplek/besluit-voorbereiden--opslaan-geweigerd.png)

#### Een typefout in het jaartal (422): de uitleg staat bij het veld

![Besluit voorbereiden, Een typefout in het jaartal (422): de uitleg staat bij het veld](werkplek/besluit-voorbereiden--ingangsdatum-voor-2015.png)

#### Aanbieden terwijl een verplicht deel ontbreekt (422): wat ontbreekt

![Besluit voorbereiden, Aanbieden terwijl een verplicht deel ontbreekt (422): wat ontbreekt](werkplek/besluit-voorbereiden--aanbieden-onvolledig.png)

#### Aanbieden terwijl het concept intussen is veranderd (409)

![Besluit voorbereiden, Aanbieden terwijl het concept intussen is veranderd (409)](werkplek/besluit-voorbereiden--aanbieden-concept-veranderd.png)

#### Na het aanbieden: de conceptbeschikking wacht op de toets

![Besluit voorbereiden, Na het aanbieden: de conceptbeschikking wacht op de toets](werkplek/besluit-voorbereiden--aangeboden.png)

#### De toetser stuurde terug: de reden bij de stand

![Besluit voorbereiden, De toetser stuurde terug: de reden bij de stand](werkplek/besluit-voorbereiden--teruggestuurd.png)

#### Na het aanbieden kwam er een nieuwe versie van het verslag: opnieuw aanbieden (R-028)

![Besluit voorbereiden, Na het aanbieden kwam er een nieuwe versie van het verslag: opnieuw aanbieden (R-028)](werkplek/besluit-voorbereiden--aanbieding-vervallen.png)

#### Na het aanbieden wijzigde de gemeente de toets of de ondertekening: opnieuw aanbieden (R-028)

![Besluit voorbereiden, Na het aanbieden wijzigde de gemeente de toets of de ondertekening: opnieuw aanbieden (R-028)](werkplek/besluit-voorbereiden--aanbieding-vervallen-inrichting.png)

#### Na het aanbieden koos de gemeente een andere aanbieder: opnieuw aanbieden (R-028)

![Besluit voorbereiden, Na het aanbieden koos de gemeente een andere aanbieder: opnieuw aanbieden (R-028)](werkplek/besluit-voorbereiden--aanbieding-vervallen-aanbod.png)

#### Na het aanbieden legde de gemeente een laatste dag vast, vóór de ingangsdatum: opnieuw aanbieden (R-028)

![Besluit voorbereiden, Na het aanbieden legde de gemeente een laatste dag vast, vóór de ingangsdatum: opnieuw aanbieden (R-028)](werkplek/besluit-voorbereiden--aanbieding-vervallen-product.png)

#### Aanbieden terwijl de gemeente intussen een andere aanbieder of een ander product koos (409)

![Besluit voorbereiden, Aanbieden terwijl de gemeente intussen een andere aanbieder of een ander product koos (409)](werkplek/besluit-voorbereiden--aanbieden-aanbod-veranderd.png)

#### Aanbieden terwijl er intussen een nieuwe versie van het verslag is (409)

![Besluit voorbereiden, Aanbieden terwijl er intussen een nieuwe versie van het verslag is (409)](werkplek/besluit-voorbereiden--aanbieden-verslag-veranderd.png)

#### Aanbieden geweigerd (422): met de gegevens uit de BRP is geen geldig bericht aan de aanbieder te maken

![Besluit voorbereiden, Aanbieden geweigerd (422): met de gegevens uit de BRP is geen geldig bericht aan de aanbieder te maken](werkplek/besluit-voorbereiden--aanbieden-bericht-past-niet.png)

#### Goedgekeurd bij de toets: wacht op vaststellen

![Besluit voorbereiden, Goedgekeurd bij de toets: wacht op vaststellen](werkplek/besluit-voorbereiden--wacht-op-vaststellen.png)

#### Een gemeente die niet vooraf toetst: aanbieden om vast te stellen

![Besluit voorbereiden, Een gemeente die niet vooraf toetst: aanbieden om vast te stellen](werkplek/besluit-voorbereiden--zonder-toets.png)

#### De functie en het mandaatbesluit zijn voor de gemeente niet ingesteld

![Besluit voorbereiden, De functie en het mandaatbesluit zijn voor de gemeente niet ingesteld](werkplek/besluit-voorbereiden--zonder-mandaat.png)

#### De uiterste beslisdatum is niet te bepalen: "onbekend", met de reden (#505)

![Besluit voorbereiden, De uiterste beslisdatum is niet te bepalen: "onbekend", met de reden (#505)](werkplek/besluit-voorbereiden--zonder-einddatum.png)

#### Vastgesteld en bekendgemaakt: alleen lezen

![Besluit voorbereiden, Vastgesteld en bekendgemaakt: alleen lezen](werkplek/besluit-voorbereiden--bekendgemaakt.png)

#### Vastgesteld voor een inwoner zonder instemming met het portaal: de brief moet nog op de post (R-030)

![Besluit voorbereiden, Vastgesteld voor een inwoner zonder instemming met het portaal: de brief moet nog op de post (R-030)](werkplek/besluit-voorbereiden--nog-te-versturen.png)

#### De brief om af te drukken, zonder adres; op papier staat alleen de brief

![Besluit voorbereiden, De brief om af te drukken, zonder adres; op papier staat alleen de brief](werkplek/besluit-voorbereiden--brief.png)

#### De vraag of de brief echt is verstuurd: vastleggen kan niet terug

![Besluit voorbereiden, De vraag of de brief echt is verstuurd: vastleggen kan niet terug](werkplek/besluit-voorbereiden--verzending-bevestigen.png)

#### Per post verstuurd: de dag, en tot wanneer bezwaar kan

![Besluit voorbereiden, Per post verstuurd: de dag, en tot wanneer bezwaar kan](werkplek/besluit-voorbereiden--per-post-bekendgemaakt.png)

#### De aanbieder keurde het eerste bericht af; opnieuw verstuurd en goedgekeurd (R-032, R-033)

![Besluit voorbereiden, De aanbieder keurde het eerste bericht af; opnieuw verstuurd en goedgekeurd (R-032, R-033)](werkplek/besluit-voorbereiden--bekendgemaakt-na-afkeur.png)

#### Van een poging is niet bekend of het bericht bij de aanbieder aankwam (R-033)

![Besluit voorbereiden, Van een poging is niet bekend of het bericht bij de aanbieder aankwam (R-033)](werkplek/besluit-voorbereiden--bekendgemaakt-uitkomst-onbekend.png)

#### Een toewijzing die niet via het berichtenverkeer gaat, met de reden (R-031, OP003)

![Besluit voorbereiden, Een toewijzing die niet via het berichtenverkeer gaat, met de reden (R-031, OP003)](werkplek/besluit-voorbereiden--bekendgemaakt-niet-via-berichtenverkeer.png)

#### Opslaan zonder te kiezen of de gemeente toekent of afwijst: een fout bij de vraag (R-088)

![Besluit voorbereiden, Opslaan zonder te kiezen of de gemeente toekent of afwijst: een fout bij de vraag (R-088)](werkplek/besluit-voorbereiden--zonder-keuze.png)

#### Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-088)

![Besluit voorbereiden, Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-088)](werkplek/besluit-voorbereiden--afwijzen.png)

#### De afwijzing steunt op gegevens die afwijken: de inwoner mag eerst reageren (R-089)

![Besluit voorbereiden, De afwijzing steunt op gegevens die afwijken: de inwoner mag eerst reageren (R-089)](werkplek/besluit-voorbereiden--eerst-laten-reageren.png)

#### De inwoner kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-089)

![Besluit voorbereiden, De inwoner kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-089)](werkplek/besluit-voorbereiden--reactie-afwachten.png)

#### Zonder instemming met het portaal: de vraag om een reactie om af te drukken (R-089)

![Besluit voorbereiden, Zonder instemming met het portaal: de vraag om een reactie om af te drukken (R-089)](werkplek/besluit-voorbereiden--reactie-brief.png)

#### De inwoner stemde in met uitstel: de dagen, en de vraag met het gevolg (R-089)

![Besluit voorbereiden, De inwoner stemde in met uitstel: de dagen, en de vraag met het gevolg (R-089)](werkplek/besluit-voorbereiden--uitstel-bevestigen.png)

#### Een bekendgemaakte afwijzing: de gronden, de reactie van de inwoner en het uitstel om te lezen

![Besluit voorbereiden, Een bekendgemaakte afwijzing: de gronden, de reactie van de inwoner en het uitstel om te lezen](werkplek/besluit-voorbereiden--afwijzing-bekendgemaakt.png)

#### De brief met een afwijzing om af te drukken (R-088)

![Besluit voorbereiden, De brief met een afwijzing om af te drukken (R-088)](werkplek/besluit-voorbereiden--afwijzing-brief.png)

#### De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-092)

![Besluit voorbereiden, De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-092)](werkplek/besluit-voorbereiden--zaak-gesloten.png)

#### Er ontbreekt iets bij de aanvraag: wat, tot wanneer, en de vraag met het gevolg (R-090)

![Besluit voorbereiden, Er ontbreekt iets bij de aanvraag: wat, tot wanneer, en de vraag met het gevolg (R-090)](werkplek/besluit-voorbereiden--aanvulling-vragen.png)

#### De gemeente wacht: de beslistermijn staat stil, en vastleggen wat er binnenkomt (R-090)

![Besluit voorbereiden, De gemeente wacht: de beslistermijn staat stil, en vastleggen wat er binnenkomt (R-090)](werkplek/besluit-voorbereiden--aanvulling-afwachten.png)

#### Zonder instemming met het portaal: de vraag om een aanvulling om af te drukken (R-090)

![Besluit voorbereiden, Zonder instemming met het portaal: de vraag om een aanvulling om af te drukken (R-090)](werkplek/besluit-voorbereiden--aanvulling-brief.png)

#### De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-090)

![Besluit voorbereiden, De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-090)](werkplek/besluit-voorbereiden--niet-behandelen.png)

#### Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak, om te lezen

![Besluit voorbereiden, Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak, om te lezen](werkplek/besluit-voorbereiden--niet-behandelen-bekendgemaakt.png)

#### De brief met het besluit om de aanvraag niet te behandelen, om af te drukken (R-090)

![Besluit voorbereiden, De brief met het besluit om de aanvraag niet te behandelen, om af te drukken (R-090)](werkplek/besluit-voorbereiden--niet-behandelen-brief.png)

#### De inwoner trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-048)

![Besluit voorbereiden, De inwoner trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-048)](werkplek/besluit-voorbereiden--intrekken-bevestigen.png)

#### De aanvraag is ingetrokken: alleen lezen, zonder beslisdatum (R-048)

![Besluit voorbereiden, De aanvraag is ingetrokken: alleen lezen, zonder beslisdatum (R-048)](werkplek/besluit-voorbereiden--ingetrokken.png)

#### Zonder instemming met het portaal: de bevestiging van het intrekken om af te drukken (R-048)

![Besluit voorbereiden, Zonder instemming met het portaal: de bevestiging van het intrekken om af te drukken (R-048)](werkplek/besluit-voorbereiden--intrekking-brief.png)

#### Niet gevonden of niet aan jou toegewezen (404)

![Besluit voorbereiden, Niet gevonden of niet aan jou toegewezen (404)](werkplek/besluit-voorbereiden--niet-gevonden.png)

#### De aanvraag en het besluit konden niet worden opgehaald

![Besluit voorbereiden, De aanvraag en het besluit konden niet worden opgehaald](werkplek/besluit-voorbereiden--fout.png)

### Doorsturen of sluiten

#### Nog geen aanvraag: de melding doorsturen, of de zaak sluiten om een van vier redenen

![Doorsturen of sluiten, Nog geen aanvraag: de melding doorsturen, of de zaak sluiten om een van vier redenen](werkplek/doorsturen-sluiten--zonder-aanvraag.png)

#### Naar wie, wanneer en waarom, met de vraag en het gevolg (R-091)

![Doorsturen of sluiten, Naar wie, wanneer en waarom, met de vraag en het gevolg (R-091)](werkplek/doorsturen-sluiten--doorsturen-bevestigen.png)

#### Het besluit ligt bij de toetser: doorsturen kan dan niet, sluiten wel

![Doorsturen of sluiten, Het besluit ligt bij de toetser: doorsturen kan dan niet, sluiten wel](werkplek/doorsturen-sluiten--besluit-bij-een-ander.png)

#### Dubbel, zonder het nummer van de andere zaak: een fout bij het veld

![Doorsturen of sluiten, Dubbel, zonder het nummer van de andere zaak: een fout bij het veld](werkplek/doorsturen-sluiten--sluiten-zonder-invoer.png)

#### Het nummer klopt niet (422): wat er mis is bij het veld

![Doorsturen of sluiten, Het nummer klopt niet (422): wat er mis is bij het veld](werkplek/doorsturen-sluiten--andere-zaak-niet-gevonden.png)

#### De inwoner is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-092)

![Doorsturen of sluiten, De inwoner is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-092)](werkplek/doorsturen-sluiten--sluiten-bevestigen.png)

#### Gesloten, met waarom, wat er eerder gebeurde en de weg om de zaak weer te openen

![Doorsturen of sluiten, Gesloten, met waarom, wat er eerder gebeurde en de weg om de zaak weer te openen](werkplek/doorsturen-sluiten--gesloten.png)

#### Zonder instemming met het portaal: de bevestiging van het sluiten om af te drukken

![Doorsturen of sluiten, Zonder instemming met het portaal: de bevestiging van het sluiten om af te drukken](werkplek/doorsturen-sluiten--gesloten-brief.png)

#### Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer

![Doorsturen of sluiten, Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer](werkplek/doorsturen-sluiten--doorgestuurd.png)

#### Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken

![Doorsturen of sluiten, Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken](werkplek/doorsturen-sluiten--doorgestuurd-brief.png)

#### Het besluit is al vastgesteld: doorsturen of sluiten kan niet

![Doorsturen of sluiten, Het besluit is al vastgesteld: doorsturen of sluiten kan niet](werkplek/doorsturen-sluiten--al-vastgesteld.png)

#### De melding is er niet, of is van een ander (404)

![Doorsturen of sluiten, De melding is er niet, of is van een ander (404)](werkplek/doorsturen-sluiten--niet-gevonden.png)

### Teamleider en zonder rol

#### Een teamleider opent een melding: de API geeft 404

![Teamleider en zonder rol, Een teamleider opent een melding: de API geeft 404](werkplek/teamleider--zaak-niet-gevonden.png)

#### Ingelogd zonder rol voor de werkplek

![Teamleider en zonder rol, Ingelogd zonder rol voor de werkplek](werkplek/teamleider--zonder-rol.png)

#### Een consulent opent de teamwerkvoorraad: een zin, geen verzoek naar de API

![Teamleider en zonder rol, Een consulent opent de teamwerkvoorraad: een zin, geen verzoek naar de API](werkplek/teamleider--consulent-op-teamwerkvoorraad.png)

### Teamwerkvoorraad

#### Startscherm van een teamleider: vier meldingen van twee teams, twee toegewezen en twee niet, met de namen uit de eigen teams en per regel toewijzen of herverdelen

![Teamwerkvoorraad, Startscherm van een teamleider: vier meldingen van twee teams, twee toegewezen en twee niet, met de namen uit de eigen teams en per regel toewijzen of herverdelen](werkplek/teamwerkvoorraad--vol.png)

#### Een nummer en een teamnaam van echte lengte, en bladeren: Vorige kan nog niet en oogt lichter dan Volgende

![Teamwerkvoorraad, Een nummer en een teamnaam van echte lengte, en bladeren: Vorige kan nog niet en oogt lichter dan Volgende](werkplek/teamwerkvoorraad--echte-lengte.png)

#### De datum van de melding en de uitleg bij alle termijnen, met één knop aangezet

![Teamwerkvoorraad, De datum van de melding en de uitleg bij alle termijnen, met één knop aangezet](werkplek/teamwerkvoorraad--met-uitleg.png)

#### Bij twee meldingen is de e-mail na 48 uur nog niet weg: het signaal boven de lijst, met alleen de nummers

![Teamwerkvoorraad, Bij twee meldingen is de e-mail na 48 uur nog niet weg: het signaal boven de lijst, met alleen de nummers](werkplek/teamwerkvoorraad--email-niet-verstuurd.png)

#### Een storing bij het versturen: twaalf meldingen, de nummers uitgeklapt

![Teamwerkvoorraad, Een storing bij het versturen: twaalf meldingen, de nummers uitgeklapt](werkplek/teamwerkvoorraad--veel-email-niet-verstuurd.png)

#### De nog niet toegewezen melding van Team Zuid waarvan de termijn vandaag afloopt

![Teamwerkvoorraad, De nog niet toegewezen melding van Team Zuid waarvan de termijn vandaag afloopt](werkplek/teamwerkvoorraad--vandaag-te-verdelen.png)

#### Afgeronde melding met een open taak zonder lopende termijn

![Teamwerkvoorraad, Afgeronde melding met een open taak zonder lopende termijn](werkplek/teamwerkvoorraad--open-taak.png)

#### Herverdelen: onder de regel de consulenten van het team van die melding op naam, de reden en de toelichting

![Teamwerkvoorraad, Herverdelen: onder de regel de consulenten van het team van die melding op naam, de reden en de toelichting](werkplek/teamwerkvoorraad--herverdelen-formulier.png)

#### Toewijzen: de melding heeft nog geen consulent, dus er is geen reden te kiezen

![Teamwerkvoorraad, Toewijzen: de melding heeft nog geen consulent, dus er is geen reden te kiezen](werkplek/teamwerkvoorraad--toewijzen-formulier.png)

#### De melding naar een ander team: de teams met een teamleider, en de redenen die daarbij horen

![Teamwerkvoorraad, De melding naar een ander team: de teams met een teamleider, en de redenen die daarbij horen](werkplek/teamwerkvoorraad--ander-team-formulier.png)

#### De melding ligt bij Team Oost: de bevestiging, en de melding staat niet meer in de lijst

![Teamwerkvoorraad, De melding ligt bij Team Oost: de bevestiging, en de melding staat niet meer in de lijst](werkplek/teamwerkvoorraad--naar-ander-team.png)

#### Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld

![Teamwerkvoorraad, Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld](werkplek/teamwerkvoorraad--herverdelen-zonder-reden.png)

#### De reden Anders zonder toelichting: de fout van de API bij de toelichting

![Teamwerkvoorraad, De reden Anders zonder toelichting: de fout van de API bij de toelichting](werkplek/teamwerkvoorraad--herverdelen-anders-zonder-toelichting.png)

#### Herverdeeld: de lijst opnieuw opgehaald, en het scherm zegt naar wie de melding ging

![Teamwerkvoorraad, Herverdeeld: de lijst opnieuw opgehaald, en het scherm zegt naar wie de melding ging](werkplek/teamwerkvoorraad--herverdeeld.png)

#### Na een gelijktijdige toewijzing valt de melding buiten de selectie. De teamleider kan naar de actuele regel springen.

![Teamwerkvoorraad, Na een gelijktijdige toewijzing valt de melding buiten de selectie. De teamleider kan naar de actuele regel springen.](werkplek/teamwerkvoorraad--collega-eerder.png)

#### Geweigerd op toegang (404): de melding ligt niet meer bij jouw team, of de consulent niet

![Teamwerkvoorraad, Geweigerd op toegang (404): de melding ligt niet meer bij jouw team, of de consulent niet](werkplek/teamwerkvoorraad--herverdelen-geweigerd.png)

#### Herverdelen terwijl de melding even bezet is (503): niet herverdeeld, met wanneer opnieuw

![Teamwerkvoorraad, Herverdelen terwijl de melding even bezet is (503): niet herverdeeld, met wanneer opnieuw](werkplek/teamwerkvoorraad--herverdelen-even-bezet.png)

#### De eigen teams zijn niet op te halen: de lijst zonder namen, en zonder toewijzen of herverdelen

![Teamwerkvoorraad, De eigen teams zijn niet op te halen: de lijst zonder namen, en zonder toewijzen of herverdelen](werkplek/teamwerkvoorraad--teams-niet-opgehaald.png)

#### Geen meldingen bij jouw teams, of geen team (T6)

![Teamwerkvoorraad, Geen meldingen bij jouw teams, of geen team (T6)](werkplek/teamwerkvoorraad--leeg.png)

#### De API is niet bereikbaar

![Teamwerkvoorraad, De API is niet bereikbaar](werkplek/teamwerkvoorraad--fout.png)

#### Consulent en teamleider op de teamwerkvoorraad: beide lijsten in de kop

![Teamwerkvoorraad, Consulent en teamleider op de teamwerkvoorraad: beide lijsten in de kop](werkplek/teamwerkvoorraad--beide-rollen.png)

#### Consulent en teamleider op het startscherm: de eigen werkvoorraad

![Teamwerkvoorraad, Consulent en teamleider op het startscherm: de eigen werkvoorraad](werkplek/teamwerkvoorraad--beide-rollen-startscherm.png)

### Afwezigheid

#### Wie in het team afwezig is of dat nog wordt, met daaronder het formulier; de laatste dag mag nog onbekend zijn

![Afwezigheid, Wie in het team afwezig is of dat nog wordt, met daaronder het formulier; de laatste dag mag nog onbekend zijn](werkplek/afwezigheid--lijst.png)

#### Teamleider van twee teams, Team Noord gekozen: er is niemand afwezig

![Afwezigheid, Teamleider van twee teams, Team Noord gekozen: er is niemand afwezig](werkplek/afwezigheid--niemand.png)

#### Vastgelegd: wie er afwezig is en wanneer; het formulier leeg

![Afwezigheid, Vastgelegd: wie er afwezig is en wanneer; het formulier leeg](werkplek/afwezigheid--vastgelegd.png)

#### Er staat al een afwezigheid in deze periode: de API weigert (422) en dat staat bij het veld

![Afwezigheid, Er staat al een afwezigheid in deze periode: de API weigert (422) en dat staat bij het veld](werkplek/afwezigheid--valt-samen.png)

#### De laatste dag van Fatima wijzigen, onder de rij

![Afwezigheid, De laatste dag van Fatima wijzigen, onder de rij](werkplek/afwezigheid--laatste-dag-wijzigen.png)

#### De vraag voordat een afwezigheid wordt verwijderd

![Afwezigheid, De vraag voordat een afwezigheid wordt verwijderd](werkplek/afwezigheid--verwijderen.png)

### Werk overdragen

#### Een teamleider van twee teams: eerst het team kiezen, dan van wie en naar wie, de reden en de toelichting

![Werk overdragen, Een teamleider van twee teams: eerst het team kiezen, dan van wie en naar wie, de reden en de toelichting](werkplek/overdragen--leeg.png)

#### Team Noord, van Fatima naar Daan, met de reden Afwezig: de consulenten van dat team op naam

![Werk overdragen, Team Noord, van Fatima naar Daan, met de reden Afwezig: de consulenten van dat team op naam](werkplek/overdragen--ingevuld.png)

#### Teamleider van één team: geen keuze voor het team, het staat erbij

![Werk overdragen, Teamleider van één team: geen keuze voor het team, het staat erbij](werkplek/overdragen--een-team.png)

#### Overgedragen: hoeveel meldingen, van wie, naar wie en hun nummers; het formulier leeg

![Werk overdragen, Overgedragen: hoeveel meldingen, van wie, naar wie en hun nummers; het formulier leeg](werkplek/overdragen--overgedragen.png)

#### De consulent had in het team niets wat niet is afgerond: er is niets overgedragen

![Werk overdragen, De consulent had in het team niets wat niet is afgerond: er is niets overgedragen](werkplek/overdragen--niets-overgedragen.png)

#### Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld

![Werk overdragen, Bevestigd zonder reden: het scherm toetst niets zelf, de API weigert (422) en dat staat bij het veld](werkplek/overdragen--zonder-reden.png)

#### Van en naar dezelfde consulent: de API weigert (422), de fout bij Naar consulent

![Werk overdragen, Van en naar dezelfde consulent: de API weigert (422), de fout bij Naar consulent](werkplek/overdragen--naar-dezelfde-consulent.png)

#### Bevestigd zonder team: zonder team is er geen adres om de API te vragen; de fout bij het team

![Werk overdragen, Bevestigd zonder team: zonder team is er geen adres om de API te vragen; de fout bij het team](werkplek/overdragen--zonder-team.png)

#### Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in

![Werk overdragen, Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in](werkplek/overdragen--geweigerd.png)

#### Het team is even bezet (503): niets overgedragen, met wanneer opnieuw

![Werk overdragen, Het team is even bezet (503): niets overgedragen, met wanneer opnieuw](werkplek/overdragen--even-bezet.png)

#### Geen duidelijk antwoord (502): niet zeker; eerst in de teamwerkvoorraad kijken

![Werk overdragen, Geen duidelijk antwoord (502): niet zeker; eerst in de teamwerkvoorraad kijken](werkplek/overdragen--niet-zeker.png)

#### Van geen team teamleider: geen formulier

![Werk overdragen, Van geen team teamleider: geen formulier](werkplek/overdragen--geen-team.png)

#### De eigen teams zijn niet op te halen: geen formulier

![Werk overdragen, De eigen teams zijn niet op te halen: geen formulier](werkplek/overdragen--teams-niet-opgehaald.png)

### Besluiten

#### Toetser en besluitvormer: wat wacht op de toets en op vaststellen, zonder inhoud

![Besluiten, Toetser en besluitvormer: wat wacht op de toets en op vaststellen, zonder inhoud](werkplek/besluiten--lijst.png)

#### Een uiterste beslisdatum die niet te bepalen is: "onbekend", onderaan (#505)

![Besluiten, Een uiterste beslisdatum die niet te bepalen is: "onbekend", onderaan (#505)](werkplek/besluiten--lijst-met-onbekende-datum.png)

#### Er wacht niets; een besluitvormer zonder de rol toetser ziet het doel besluit nemen

![Besluiten, Er wacht niets; een besluitvormer zonder de rol toetser ziet het doel besluit nemen](werkplek/besluiten--lijst-leeg.png)

#### De besluiten konden niet worden opgehaald

![Besluiten, De besluiten konden niet worden opgehaald](werkplek/besluiten--lijst-fout.png)

#### Eén zaak die op de toets wacht: de aanvraag, het verslag, de vaste delen en het concept

![Besluiten, Eén zaak die op de toets wacht: de aanvraag, het verslag, de vaste delen en het concept](werkplek/besluiten--toetsen.png)

#### De inwoner vroeg om een correctie van het verslag en die is nog niet afgehandeld (R-029, AUD-022)

![Besluiten, De inwoner vroeg om een correctie van het verslag en die is nog niet afgehandeld (R-029, AUD-022)](werkplek/besluiten--open-correctieverzoek.png)

#### Na het goedkeuren: de zaak wacht op vaststellen

![Besluiten, Na het goedkeuren: de zaak wacht op vaststellen](werkplek/besluiten--goedgekeurd.png)

#### Goedkeuren van een beschikking die je zelf voorbereidde (422): een ander toetst haar

![Besluiten, Goedkeuren van een beschikking die je zelf voorbereidde (422): een ander toetst haar](werkplek/besluiten--eigen-zaak.png)

#### Terugsturen: het veld voor de reden

![Besluiten, Terugsturen: het veld voor de reden](werkplek/besluiten--terugsturen.png)

#### Terugsturen zonder reden: een fout bij het veld

![Besluiten, Terugsturen zonder reden: een fout bij het veld](werkplek/besluiten--terugsturen-zonder-reden.png)

#### Na het terugsturen: een bevestiging; de beslistermijn loopt door

![Besluiten, Na het terugsturen: een bevestiging; de beslistermijn loopt door](werkplek/besluiten--teruggestuurd.png)

#### Eén zaak die op vaststellen wacht, voor de besluitvormer

![Besluiten, Eén zaak die op vaststellen wacht, voor de besluitvormer](werkplek/besluiten--vaststellen.png)

#### Een afwijzing die op vaststellen wacht: de gronden, en wat de inwoner antwoordde (R-088, R-089)

![Besluiten, Een afwijzing die op vaststellen wacht: de gronden, en wat de inwoner antwoordde (R-088, R-089)](werkplek/besluiten--afwijzing.png)

#### Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-090)

![Besluiten, Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-090)](werkplek/besluiten--niet-behandelen.png)

#### De vraag of je het zeker weet: vaststellen en bekendmaken kan niet terug

![Besluiten, De vraag of je het zeker weet: vaststellen en bekendmaken kan niet terug](werkplek/besluiten--vaststellen-bevestigen.png)

#### De vraag vóór het vaststellen noemt ook een open correctieverzoek; vaststellen kan wel (R-030)

![Besluiten, De vraag vóór het vaststellen noemt ook een open correctieverzoek; vaststellen kan wel (R-030)](werkplek/besluiten--vaststellen-met-correctieverzoek.png)

#### Na het vaststellen: de dagtekening en of het binnen de beslistermijn was

![Besluiten, Na het vaststellen: de dagtekening en of het binnen de beslistermijn was](werkplek/besluiten--bekendgemaakt.png)

#### Vaststellen geweigerd (409): er is intussen een nieuwe versie van het verslag (R-030)

![Besluiten, Vaststellen geweigerd (409): er is intussen een nieuwe versie van het verslag (R-030)](werkplek/besluiten--verslag-veranderd.png)

#### De inwoner stemde niet in met het portaal: vaststellen, en daarna verstuurt de consulent per post

![Besluiten, De inwoner stemde niet in met het portaal: vaststellen, en daarna verstuurt de consulent per post](werkplek/besluiten--zonder-instemming.png)

#### Vastgesteld, en nog niet bekendgemaakt: de brief moet nog op de post (R-030)

![Besluiten, Vastgesteld, en nog niet bekendgemaakt: de brief moet nog op de post (R-030)](werkplek/besluiten--vastgesteld-voor-de-post.png)

#### Vaststellen geweigerd (409): de gemeente koos intussen een andere aanbieder of een ander product (R-030)

![Besluiten, Vaststellen geweigerd (409): de gemeente koos intussen een andere aanbieder of een ander product (R-030)](werkplek/besluiten--aanbod-veranderd.png)

#### De gemeente koos nog geen aanbieder en product voor deze voorziening (R-031)

![Besluiten, De gemeente koos nog geen aanbieder en product voor deze voorziening (R-031)](werkplek/besluiten--zonder-aanbieder.png)

#### Een zaak zonder verstrekt verslag

![Besluiten, Een zaak zonder verstrekt verslag](werkplek/besluiten--zonder-verslag.png)

#### De zaak is niet gevonden, of wacht niet (meer) op jouw rol (404)

![Besluiten, De zaak is niet gevonden, of wacht niet (meer) op jouw rol (404)](werkplek/besluiten--niet-gevonden.png)

### Vernietigingslijst

#### Twee zaken voorbij de bewaartermijn, de vroegste eerst: één wacht op controle, één heeft akkoord. Eronder de zaken die zijn uitgezonderd, met tot wanneer, waarom en wie

![Vernietigingslijst, Twee zaken voorbij de bewaartermijn, de vroegste eerst: één wacht op controle, één heeft akkoord. Eronder de zaken die zijn uitgezonderd, met tot wanneer, waarom en wie](werkplek/vernietigingslijst--vol.png)

#### Na een akkoord: de bevestiging, en de zaak heeft akkoord; vernietigen doet beheer

![Vernietigingslijst, Na een akkoord: de bevestiging, en de zaak heeft akkoord; vernietigen doet beheer](werkplek/vernietigingslijst--akkoord.png)

#### Het formulier om een zaak uit te zonderen, met de reden en de einddatum

![Vernietigingslijst, Het formulier om een zaak uit te zonderen, met de reden en de einddatum](werkplek/vernietigingslijst--uitzonderen.png)

#### Uitzonderen zonder reden en zonder einddatum: de fout bij elk veld

![Vernietigingslijst, Uitzonderen zonder reden en zonder einddatum: de fout bij elk veld](werkplek/vernietigingslijst--uitzonderen-leeg.png)

#### Na het uitzonderen: de bevestiging met de einddatum, en de zaak staat niet meer op de lijst maar in het overzicht eronder

![Vernietigingslijst, Na het uitzonderen: de bevestiging met de einddatum, en de zaak staat niet meer op de lijst maar in het overzicht eronder](werkplek/vernietigingslijst--uitgezonderd.png)

#### Een andere einddatum voor een uitgezonderde zaak, zonder reden: de fout bij het veld

![Vernietigingslijst, Een andere einddatum voor een uitgezonderde zaak, zonder reden: de fout bij het veld](werkplek/vernietigingslijst--andere-einddatum.png)

#### Met een peildatum in het adres: de lijst en het overzicht van die dag, zonder knoppen

![Vernietigingslijst, Met een peildatum in het adres: de lijst en het overzicht van die dag, zonder knoppen](werkplek/vernietigingslijst--peildatum.png)

#### Geen zaak voorbij de bewaartermijn, en geen uitgezonderd

![Vernietigingslijst, Geen zaak voorbij de bewaartermijn, en geen uitgezonderd](werkplek/vernietigingslijst--leeg.png)

#### De lijst en het overzicht konden niet worden opgehaald

![Vernietigingslijst, De lijst en het overzicht konden niet worden opgehaald](werkplek/vernietigingslijst--fout.png)

### Onbekend adres

#### Pagina niet gevonden, met de kop

![Onbekend adres, Pagina niet gevonden, met de kop](werkplek/onbekend-adres--pagina-niet-gevonden.png)

### Werkvoorraad Jeugd

#### Drie aanvragen: in behandeling, nog op te pakken, en één zonder te berekenen beslisdatum

![Werkvoorraad Jeugd, Drie aanvragen: in behandeling, nog op te pakken, en één zonder te berekenen beslisdatum](werkplek/jeugd-werkvoorraad--vol.png)

#### De ouder geeft nog een aanvulling: de termijn staat stil, zonder uiterste datum (R-094)

![Werkvoorraad Jeugd, De ouder geeft nog een aanvulling: de termijn staat stil, zonder uiterste datum (R-094)](werkplek/jeugd-werkvoorraad--staat-stil.png)

#### Een zaak die met een verwijzing van de huisarts begon: dat staat bij de ontvangst (R-111)

![Werkvoorraad Jeugd, Een zaak die met een verwijzing van de huisarts begon: dat staat bij de ontvangst (R-111)](werkplek/jeugd-werkvoorraad--na-verwijzing.png)

#### 2026-000041 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop

![Werkvoorraad Jeugd, 2026-000041 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop](werkplek/jeugd-werkvoorraad--opgepakt.png)

#### Een aanvraag waarover al is besloten staat onderaan, met de taken die nog open zijn

![Werkvoorraad Jeugd, Een aanvraag waarover al is besloten staat onderaan, met de taken die nog open zijn](werkplek/jeugd-werkvoorraad--besloten.png)

#### Twintig aanvragen met elke termijnstatus: de aantallen bij de filters, en vijftien per pagina

![Werkvoorraad Jeugd, Twintig aanvragen met elke termijnstatus: de aantallen bij de filters, en vijftien per pagina](werkplek/jeugd-werkvoorraad--lange-lijst.png)

#### De datum van ontvangst en de uitleg bij alle termijnen, met één knop aangezet

![Werkvoorraad Jeugd, De datum van ontvangst en de uitleg bij alle termijnen, met één knop aangezet](werkplek/jeugd-werkvoorraad--met-uitleg.png)

#### Alleen de aanvragen waar binnen veertien dagen een besluit nodig is

![Werkvoorraad Jeugd, Alleen de aanvragen waar binnen veertien dagen een besluit nodig is](werkplek/jeugd-werkvoorraad--let-op.png)

#### Zaken die je zonder besluit sloot, met de weg om ze weer te openen (R-096)

![Werkvoorraad Jeugd, Zaken die je zonder besluit sloot, met de weg om ze weer te openen (R-096)](werkplek/jeugd-werkvoorraad--gesloten-zaken.png)

#### Er is geen aanvraag aan jou toegewezen

![Werkvoorraad Jeugd, Er is geen aanvraag aan jou toegewezen](werkplek/jeugd-werkvoorraad--leeg.png)

#### De lijst is niet op te halen: een fout, geen lege lijst

![Werkvoorraad Jeugd, De lijst is niet op te halen: een fout, geen lege lijst](werkplek/jeugd-werkvoorraad--niet-opgehaald.png)

#### Een consulent die ook voor de Wmo werkt: in de kop de weg naar de Wmo, nooit één gezamenlijke lijst

![Werkvoorraad Jeugd, Een consulent die ook voor de Wmo werkt: in de kop de weg naar de Wmo, nooit één gezamenlijke lijst](werkplek/jeugd-werkvoorraad--twee-domeinen.png)

### Aanvraag jeugdhulp

#### Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop

![Aanvraag jeugdhulp, Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop](werkplek/jeugd-aanvraag--toegewezen.png)

#### Opgepakt: in behandeling, zonder knop

![Aanvraag jeugdhulp, Opgepakt: in behandeling, zonder knop](werkplek/jeugd-aanvraag--in-behandeling.png)

#### De bron zegt dat het gezag in onderzoek is: de ouder kan in het portaal niets, en de consulent ziet waarom

![Aanvraag jeugdhulp, De bron zegt dat het gezag in onderzoek is: de ouder kan in het portaal niets, en de consulent ziet waarom](werkplek/jeugd-aanvraag--gezag-in-onderzoek.png)

#### Twee ouders hebben samen het gezag, en er is nog niets over de andere ouder vastgelegd

![Aanvraag jeugdhulp, Twee ouders hebben samen het gezag, en er is nog niets over de andere ouder vastgelegd](werkplek/jeugd-aanvraag--andere-ouder-nodig.png)

#### Vastleggen zonder dag: de API weigert (422) en dat staat bij het veld

![Aanvraag jeugdhulp, Vastleggen zonder dag: de API weigert (422) en dat staat bij het veld](werkplek/jeugd-aanvraag--andere-ouder-fout.png)

#### Vastgelegd dat er geen bezwaar is gebleken: niets houdt het besluit nog tegen

![Aanvraag jeugdhulp, Vastgelegd dat er geen bezwaar is gebleken: niets houdt het besluit nog tegen](werkplek/jeugd-aanvraag--andere-ouder-vastgelegd.png)

#### De andere ouder heeft bezwaar: een taak, en elke eerdere uitkomst blijft staan

![Aanvraag jeugdhulp, De andere ouder heeft bezwaar: een taak, en elke eerdere uitkomst blijft staan](werkplek/jeugd-aanvraag--bezwaar.png)

#### De ouder blokkeren: een reden uit een vaste lijst, geen vrije tekst

![Aanvraag jeugdhulp, De ouder blokkeren: een reden uit een vaste lijst, geen vrije tekst](werkplek/jeugd-aanvraag--blokkeren.png)

#### Wat het besluit straks tegenhoudt: geen berichten via het portaal, en een kind van elf

![Aanvraag jeugdhulp, Wat het besluit straks tegenhoudt: geen berichten via het portaal, en een kind van elf](werkplek/jeugd-aanvraag--bijna-twaalf-zonder-portaal.png)

#### De ouder is geblokkeerd, en het kind is intussen twaalf

![Aanvraag jeugdhulp, De ouder is geblokkeerd, en het kind is intussen twaalf](werkplek/jeugd-aanvraag--geblokkeerd.png)

#### De woonplaats van het kind vastleggen: waar, en waarop dat rust (R-047)

![Aanvraag jeugdhulp, De woonplaats van het kind vastleggen: waar, en waarop dat rust (R-047)](werkplek/jeugd-aanvraag--woonplaats-vastleggen.png)

#### De woonplaats vastgelegd in deze gemeente: niets houdt het aanbieden daarop nog tegen

![Aanvraag jeugdhulp, De woonplaats vastgelegd in deze gemeente: niets houdt het aanbieden daarop nog tegen](werkplek/jeugd-aanvraag--woonplaats-vastgelegd.png)

#### Het kind heeft zijn woonplaats in een andere gemeente: deze gemeente kan niet besluiten

![Aanvraag jeugdhulp, Het kind heeft zijn woonplaats in een andere gemeente: deze gemeente kan niet besluiten](werkplek/jeugd-aanvraag--andere-gemeente.png)

#### De jeugdbesluitvormer stuurde het besluit terug: een taak met een link naar het besluit

![Aanvraag jeugdhulp, De jeugdbesluitvormer stuurde het besluit terug: een taak met een link naar het besluit](werkplek/jeugd-aanvraag--besluit-teruggestuurd.png)

#### Vastgesteld voor een ouder zonder berichten via het portaal: de taak om het besluit te versturen

![Aanvraag jeugdhulp, Vastgesteld voor een ouder zonder berichten via het portaal: de taak om het besluit te versturen](werkplek/jeugd-aanvraag--besluit-versturen.png)

#### Het besluit is bekendgemaakt en de toewijzing geaccepteerd: twee taken die de consulent zelf afsluit

![Aanvraag jeugdhulp, Het besluit is bekendgemaakt en de toewijzing geaccepteerd: twee taken die de consulent zelf afsluit](werkplek/jeugd-aanvraag--na-het-besluit.png)

#### Eén taak afgehandeld: de bevestiging, en de andere blijft staan

![Aanvraag jeugdhulp, Eén taak afgehandeld: de bevestiging, en de andere blijft staan](werkplek/jeugd-aanvraag--taak-afgehandeld.png)

#### De aanbieder keurde de toewijzing af: de taak zegt waarom, en opnieuw versturen kan

![Aanvraag jeugdhulp, De aanbieder keurde de toewijzing af: de taak zegt waarom, en opnieuw versturen kan](werkplek/jeugd-aanvraag--toewijzing-afgekeurd.png)

#### Opnieuw versturen geweigerd (422): de ouder deelt geen adres met het kind

![Aanvraag jeugdhulp, Opnieuw versturen geweigerd (422): de ouder deelt geen adres met het kind](werkplek/jeugd-aanvraag--toewijzing-geen-contactgegeven.png)

#### Opnieuw verstuurd: een nieuw bericht staat klaar, met hetzelfde toewijzingsnummer

![Aanvraag jeugdhulp, Opnieuw verstuurd: een nieuw bericht staat klaar, met hetzelfde toewijzingsnummer](werkplek/jeugd-aanvraag--toewijzing-opnieuw.png)

#### Vlak voor het versturen klopte het gezag niet meer: het bericht blijft liggen, met een taak

![Aanvraag jeugdhulp, Vlak voor het versturen klopte het gezag niet meer: het bericht blijft liggen, met een taak](werkplek/jeugd-aanvraag--toewijzing-wacht-op-gezag.png)

#### Het bericht wacht en de consulent rondt de toewijzing zelf af: wat er niet meer kan, de uitkomst en de toelichting

![Aanvraag jeugdhulp, Het bericht wacht en de consulent rondt de toewijzing zelf af: wat er niet meer kan, de uitkomst en de toelichting](werkplek/jeugd-aanvraag--toewijzing-zelf-afronden.png)

#### Van een eerdere poging is niet bekend of het bericht aankwam: dat staat bij het bericht en in het formulier

![Aanvraag jeugdhulp, Van een eerdere poging is niet bekend of het bericht aankwam: dat staat bij het bericht en in het formulier](werkplek/jeugd-aanvraag--toewijzing-zelf-afronden-uitkomst-onbekend.png)

#### Zonder uitkomst (422): de melding bovenaan en de fout bij het veld

![Aanvraag jeugdhulp, Zonder uitkomst (422): de melding bovenaan en de fout bij het veld](werkplek/jeugd-aanvraag--toewijzing-zelf-afronden-fout.png)

#### Zelf afgerond: het bericht is ingetrokken, met hoe het verder ging; het dossier kan dicht

![Aanvraag jeugdhulp, Zelf afgerond: het bericht is ingetrokken, met hoe het verder ging; het dossier kan dicht](werkplek/jeugd-aanvraag--toewijzing-ingetrokken.png)

#### Geen bericht naar de aanbieder, met de reden: de consulent laat het zelf weten

![Aanvraag jeugdhulp, Geen bericht naar de aanbieder, met de reden: de consulent laat het zelf weten](werkplek/jeugd-aanvraag--toewijzing-zonder-bericht.png)

#### Niets meer open: de vraag voor het sluiten, dat niet terug kan (R-046)

![Aanvraag jeugdhulp, Niets meer open: de vraag voor het sluiten, dat niet terug kan (R-046)](werkplek/jeugd-aanvraag--dossier-sluiten.png)

#### Gesloten: de categorie, de grondslag en de vroegste dag van vernietigen

![Aanvraag jeugdhulp, Gesloten: de categorie, de grondslag en de vroegste dag van vernietigen](werkplek/jeugd-aanvraag--dossier-gesloten.png)

#### Gesloten, maar de gemeente heeft voor Jeugd geen categorie: geen termijn

![Aanvraag jeugdhulp, Gesloten, maar de gemeente heeft voor Jeugd geen categorie: geen termijn](werkplek/jeugd-aanvraag--dossier-zonder-categorie.png)

#### De aanbieder antwoordde pas na het sluiten: één taak, en het dossier blijft dicht

![Aanvraag jeugdhulp, De aanbieder antwoordde pas na het sluiten: één taak, en het dossier blijft dicht](werkplek/jeugd-aanvraag--dossier-laat-antwoord.png)

#### De ouder trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-049)

![Aanvraag jeugdhulp, De ouder trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-049)](werkplek/jeugd-aanvraag--intrekken-bevestigen.png)

#### De andere ouder heeft ook het gezag (422): er is niets vastgelegd, en het systeem zegt waarom

![Aanvraag jeugdhulp, De andere ouder heeft ook het gezag (422): er is niets vastgelegd, en het systeem zegt waarom](werkplek/jeugd-aanvraag--intrekken-geweigerd.png)

#### Ingetrokken: de dag, de manier en de bevestiging, en het dossier is dicht zonder categorie

![Aanvraag jeugdhulp, Ingetrokken: de dag, de manier en de bevestiging, en het dossier is dicht zonder categorie](werkplek/jeugd-aanvraag--ingetrokken.png)

#### Zonder instemming met het portaal: de bevestiging om af te drukken, zonder adres

![Aanvraag jeugdhulp, Zonder instemming met het portaal: de bevestiging om af te drukken, zonder adres](werkplek/jeugd-aanvraag--intrekking-brief.png)

#### De zaak is gesloten zonder besluit: dat staat bovenaan, met de weg om haar weer te openen (R-096)

![Aanvraag jeugdhulp, De zaak is gesloten zonder besluit: dat staat bovenaan, met de weg om haar weer te openen (R-096)](werkplek/jeugd-aanvraag--gesloten.png)

#### De aanvraag is doorgestuurd naar wie erover gaat (R-095)

![Aanvraag jeugdhulp, De aanvraag is doorgestuurd naar wie erover gaat (R-095)](werkplek/jeugd-aanvraag--doorgestuurd.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin

![Aanvraag jeugdhulp, Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin](werkplek/jeugd-aanvraag--niet-gevonden.png)

#### Begonnen met een verwijzing van de huisarts: wat de aanbieder vroeg, en eerst de toets en het gezag

![Aanvraag jeugdhulp, Begonnen met een verwijzing van de huisarts: wat de aanbieder vroeg, en eerst de toets en het gezag](werkplek/jeugd-aanvraag--na-verwijzing.png)

#### Het gezag is opgevraagd: twee ouders, die elk een brief krijgen

![Aanvraag jeugdhulp, Het gezag is opgevraagd: twee ouders, die elk een brief krijgen](werkplek/jeugd-aanvraag--na-verwijzing-gezag-opgevraagd.png)

#### De toets en het gezag houden toekennen tegen, elk met waarom

![Aanvraag jeugdhulp, De toets en het gezag houden toekennen tegen, elk met waarom](werkplek/jeugd-aanvraag--na-verwijzing-tegengehouden.png)

#### Voor een van de ouders geldt een blokkade: er gaat geen brief, ook niet naar de ander

![Aanvraag jeugdhulp, Voor een van de ouders geldt een blokkade: er gaat geen brief, ook niet naar de ander](werkplek/jeugd-aanvraag--na-verwijzing-blokkade.png)

#### Een verwijzer die het systeem nog niet verwerkt: de consulent handelt de zaak erbuiten af

![Aanvraag jeugdhulp, Een verwijzer die het systeem nog niet verwerkt: de consulent handelt de zaak erbuiten af](werkplek/jeugd-aanvraag--buiten-het-platform.png)

#### De aanvraag is niet op te halen

![Aanvraag jeugdhulp, De aanvraag is niet op te halen](werkplek/jeugd-aanvraag--niet-opgehaald.png)

### Teamwerkvoorraad Jeugd

#### Eén team: 2026-000042 in behandeling bij Jasmijn, 2026-000041 nog niet toegewezen

![Teamwerkvoorraad Jeugd, Eén team: 2026-000042 in behandeling bij Jasmijn, 2026-000041 nog niet toegewezen](werkplek/jeugd-team--vol.png)

#### Twee teams in één lijst, met zoeken, filters en vijftien regels per pagina

![Teamwerkvoorraad Jeugd, Twee teams in één lijst, met zoeken, filters en vijftien regels per pagina](werkplek/jeugd-team--lange-lijst.png)

#### Een zaak die met een verwijzing begon, en onder de lijst de verzoeken van aanbieders waar geen zaak van kwam (R-110)

![Teamwerkvoorraad Jeugd, Een zaak die met een verwijzing begon, en onder de lijst de verzoeken van aanbieders waar geen zaak van kwam (R-110)](werkplek/jeugd-team--na-verwijzing.png)

#### Toegewezen vanuit het filter Niet toegewezen: de aanvraag valt buiten de selectie, met de weg erheen

![Teamwerkvoorraad Jeugd, Toegewezen vanuit het filter Niet toegewezen: de aanvraag valt buiten de selectie, met de weg erheen](werkplek/jeugd-team--niet-toegewezen-buiten-selectie.png)

#### Bij één aanvraag is de e-mail na 48 uur nog niet weg: het signaal boven de teams

![Teamwerkvoorraad Jeugd, Bij één aanvraag is de e-mail na 48 uur nog niet weg: het signaal boven de teams](werkplek/jeugd-team--email-niet-verstuurd.png)

#### Het formulier onder 2026-000041: alleen de consulent, geen reden

![Teamwerkvoorraad Jeugd, Het formulier onder 2026-000041: alleen de consulent, geen reden](werkplek/jeugd-team--toewijzen.png)

#### 2026-000041 toegewezen aan Jelle: de bevestiging, en de lijst opnieuw opgehaald

![Teamwerkvoorraad Jeugd, 2026-000041 toegewezen aan Jelle: de bevestiging, en de lijst opnieuw opgehaald](werkplek/jeugd-team--toegewezen.png)

#### Het formulier onder 2026-000042: met een reden, uit dezelfde lijst als bij de Wmo

![Teamwerkvoorraad Jeugd, Het formulier onder 2026-000042: met een reden, uit dezelfde lijst als bij de Wmo](werkplek/jeugd-team--herverdelen.png)

#### De aanvraag naar een ander Jeugdteam: altijd met een reden, ook als nog niemand haar heeft

![Teamwerkvoorraad Jeugd, De aanvraag naar een ander Jeugdteam: altijd met een reden, ook als nog niemand haar heeft](werkplek/jeugd-team--ander-team.png)

#### Herverdelen zonder reden: de API weigert (422) en dat staat bij het veld

![Teamwerkvoorraad Jeugd, Herverdelen zonder reden: de API weigert (422) en dat staat bij het veld](werkplek/jeugd-team--zonder-reden.png)

#### Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in

![Teamwerkvoorraad Jeugd, Geweigerd op toegang (404): geen teamleider meer van het team, of de consulent zit er niet meer in](werkplek/jeugd-team--geweigerd.png)

#### Er liggen geen aanvragen bij het team

![Teamwerkvoorraad Jeugd, Er liggen geen aanvragen bij het team](werkplek/jeugd-team--zonder-werk.png)

#### Van geen Jeugdteam teamleider

![Teamwerkvoorraad Jeugd, Van geen Jeugdteam teamleider](werkplek/jeugd-team--geen-team.png)

#### De lijst is niet op te halen

![Teamwerkvoorraad Jeugd, De lijst is niet op te halen](werkplek/jeugd-team--niet-opgehaald.png)

### Teamwerkvoorraad Jeugd, waar ligt het werk

#### Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende

![Teamwerkvoorraad Jeugd, waar ligt het werk, Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende](werkplek/jeugd-waar-ligt-het-werk--vol.png)

#### Twee aanvragen waarvan het besluit wordt voorbereid; van de tweede is de einddatum niet te berekenen

![Teamwerkvoorraad Jeugd, waar ligt het werk, Twee aanvragen waarvan het besluit wordt voorbereid; van de tweede is de einddatum niet te berekenen](werkplek/jeugd-waar-ligt-het-werk--zaken-in-een-stap.png)

### Jeugd: werk overdragen

#### Van Jasmijn naar Jelle, met de reden Afwezig, en wat er daarna met de aanvragen gebeurt

![Jeugd: werk overdragen, Van Jasmijn naar Jelle, met de reden Afwezig, en wat er daarna met de aanvragen gebeurt](werkplek/jeugd-overdragen--ingevuld.png)

#### Overgedragen: hoeveel aanvragen, van wie, naar wie en hun nummers; het formulier leeg

![Jeugd: werk overdragen, Overgedragen: hoeveel aanvragen, van wie, naar wie en hun nummers; het formulier leeg](werkplek/jeugd-overdragen--overgedragen.png)

### Beoordeling jeugdhulp

#### Nog niets opgeslagen: alle onderdelen, en wat er ontbreekt

![Beoordeling jeugdhulp, Nog niets opgeslagen: alle onderdelen, en wat er ontbreekt](werkplek/jeugd-beoordeling--leeg.png)

#### Onvolledig opgeslagen als versie 1, met wat er nog ontbreekt

![Beoordeling jeugdhulp, Onvolledig opgeslagen als versie 1, met wat er nog ontbreekt](werkplek/jeugd-beoordeling--opgeslagen.png)

#### Alle onderdelen ingevuld

![Beoordeling jeugdhulp, Alle onderdelen ingevuld](werkplek/jeugd-beoordeling--volledig.png)

#### Een registratienummer bij de verantwoordelijke: de API weigert (422)

![Beoordeling jeugdhulp, Een registratienummer bij de verantwoordelijke: de API weigert (422)](werkplek/jeugd-beoordeling--met-nummer.png)

#### Een ander scherm sloeg intussen op (409): niets gaat verloren

![Beoordeling jeugdhulp, Een ander scherm sloeg intussen op (409): niets gaat verloren](werkplek/jeugd-beoordeling--veranderd.png)

#### De sessie verliep tijdens het schrijven (401): bovenaan, zoals op elk scherm, hoe je verder kunt

![Beoordeling jeugdhulp, De sessie verliep tijdens het schrijven (401): bovenaan, zoals op elk scherm, hoe je verder kunt](werkplek/jeugd-beoordeling--sessie-verlopen.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet

![Beoordeling jeugdhulp, Niet aan jou toegewezen, of het nummer bestaat niet](werkplek/jeugd-beoordeling--niet-gevonden.png)

### Toets van de verwijzing

#### Nog niets beantwoord: de drie vragen, het verzoek en wat het systeem weet

![Toets van de verwijzing, Nog niets beantwoord: de drie vragen, het verzoek en wat het systeem weet](werkplek/jeugd-verwijzing--leeg.png)

#### Drie keer beantwoord, en niets houdt toekennen tegen

![Toets van de verwijzing, Drie keer beantwoord, en niets houdt toekennen tegen](werkplek/jeugd-verwijzing--volledig.png)

#### Opgeslagen dat het verzoek niet past: toekennen kan niet

![Toets van de verwijzing, Opgeslagen dat het verzoek niet past: toekennen kan niet](werkplek/jeugd-verwijzing--houdt-tegen.png)

#### De woonplaats zonder grond: de API weigert (422) en dat staat bij de vraag

![Toets van de verwijzing, De woonplaats zonder grond: de API weigert (422) en dat staat bij de vraag](werkplek/jeugd-verwijzing--fout-bij-veld.png)

#### Een ander scherm sloeg intussen op (409): niets gaat verloren

![Toets van de verwijzing, Een ander scherm sloeg intussen op (409): niets gaat verloren](werkplek/jeugd-verwijzing--veranderd.png)

#### Een andere verwijzer dan een arts: er valt hier niets te toetsen

![Toets van de verwijzing, Een andere verwijzer dan een arts: er valt hier niets te toetsen](werkplek/jeugd-verwijzing--buiten-het-platform.png)

#### Niet aan jou toegewezen, het nummer bestaat niet, of een ouder deed de aanvraag: dezelfde zin

![Toets van de verwijzing, Niet aan jou toegewezen, het nummer bestaat niet, of een ouder deed de aanvraag: dezelfde zin](werkplek/jeugd-verwijzing--niet-gevonden.png)

### Documenten jeugdhulp

#### Eén document gedeeld met de ouder, één nog niet

![Documenten jeugdhulp, Eén document gedeeld met de ouder, één nog niet](werkplek/jeugd-documenten--vol.png)

#### Nog geen documenten

![Documenten jeugdhulp, Nog geen documenten](werkplek/jeugd-documenten--leeg.png)

#### Vrijgeven kan niet terug: eerst de vraag

![Documenten jeugdhulp, Vrijgeven kan niet terug: eerst de vraag](werkplek/jeugd-documenten--bevestigen.png)

#### Vrijgegeven aan de ouder die aanvroeg

![Documenten jeugdhulp, Vrijgegeven aan de ouder die aanvroeg](werkplek/jeugd-documenten--vrijgegeven.png)

#### Toevoegen zonder bestand en soort: de fouten bij de velden

![Documenten jeugdhulp, Toevoegen zonder bestand en soort: de fouten bij de velden](werkplek/jeugd-documenten--zonder-invoer.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet

![Documenten jeugdhulp, Niet aan jou toegewezen, of het nummer bestaat niet](werkplek/jeugd-documenten--niet-gevonden.png)

### Besluit voorbereiden (jeugd)

#### Nog niets opgeslagen: wat er nog moet, ook in de beoordeling en bij de woonplaats

![Besluit voorbereiden (jeugd), Nog niets opgeslagen: wat er nog moet, ook in de beoordeling en bij de woonplaats](werkplek/jeugd-besluit--leeg.png)

#### Alles ingevuld en opgeslagen: aanbieden kan

![Besluit voorbereiden (jeugd), Alles ingevuld en opgeslagen: aanbieden kan](werkplek/jeugd-besluit--concept.png)

#### De einddatum ligt voor de ingangsdatum: de API weigert (422) en dat staat bij het veld

![Besluit voorbereiden (jeugd), De einddatum ligt voor de ingangsdatum: de API weigert (422) en dat staat bij het veld](werkplek/jeugd-besluit--fout-bij-veld.png)

#### Aanbieden geweigerd (422): zonder contactgegeven van de ouder is er geen bericht voor de aanbieder

![Besluit voorbereiden (jeugd), Aanbieden geweigerd (422): zonder contactgegeven van de ouder is er geen bericht voor de aanbieder](werkplek/jeugd-besluit--geen-bericht-mogelijk.png)

#### Aangeboden: een ander stelt het vast

![Besluit voorbereiden (jeugd), Aangeboden: een ander stelt het vast](werkplek/jeugd-besluit--aangeboden.png)

#### Na het aanbieden wijzigde de gemeente wie er ondertekent: opnieuw aanbieden (R-043)

![Besluit voorbereiden (jeugd), Na het aanbieden wijzigde de gemeente wie er ondertekent: opnieuw aanbieden (R-043)](werkplek/jeugd-besluit--opnieuw-aanbieden.png)

#### Na het aanbieden wijzigde de gemeente de productcode van de aanbieder: opnieuw aanbieden (R-043)

![Besluit voorbereiden (jeugd), Na het aanbieden wijzigde de gemeente de productcode van de aanbieder: opnieuw aanbieden (R-043)](werkplek/jeugd-besluit--andere-productcode.png)

#### Na het aanbieden legde de gemeente een laatste dag vast voor de aanbieder, vóór de ingangsdatum (R-043)

![Besluit voorbereiden (jeugd), Na het aanbieden legde de gemeente een laatste dag vast voor de aanbieder, vóór de ingangsdatum (R-043)](werkplek/jeugd-besluit--aanbieder-stopt.png)

#### De jeugdbesluitvormer stuurde het terug: de reden, en aanpassen of opnieuw aanbieden (R-043)

![Besluit voorbereiden (jeugd), De jeugdbesluitvormer stuurde het terug: de reden, en aanpassen of opnieuw aanbieden (R-043)](werkplek/jeugd-besluit--teruggestuurd.png)

#### Aanbieden geweigerd: het kind heeft zijn woonplaats in een andere gemeente

![Besluit voorbereiden (jeugd), Aanbieden geweigerd: het kind heeft zijn woonplaats in een andere gemeente](werkplek/jeugd-besluit--niet-aangeboden.png)

#### De gemeente stelde voor Jeugd geen functie en mandaatbesluit in: aanbieden kan niet (R-043)

![Besluit voorbereiden (jeugd), De gemeente stelde voor Jeugd geen functie en mandaatbesluit in: aanbieden kan niet (R-043)](werkplek/jeugd-besluit--zonder-ondertekening.png)

#### Een ingangsdatum ver na de aanvraag: het scherm noemt dat, en opslaan kan gewoon

![Besluit voorbereiden (jeugd), Een ingangsdatum ver na de aanvraag: het scherm noemt dat, en opslaan kan gewoon](werkplek/jeugd-besluit--datum-valt-op.png)

#### Intussen in een ander scherm opgeslagen (409): wat hier is geschreven blijft staan

![Besluit voorbereiden (jeugd), Intussen in een ander scherm opgeslagen (409): wat hier is geschreven blijft staan](werkplek/jeugd-besluit--veranderd.png)

#### Het besluit zoals de ouder het kreeg, om te lezen

![Besluit voorbereiden (jeugd), Het besluit zoals de ouder het kreeg, om te lezen](werkplek/jeugd-besluit--bekendgemaakt.png)

#### Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-093)

![Besluit voorbereiden (jeugd), Een afwijzing: de gronden met hun artikel, wat er is gevraagd en wanneer (R-093)](werkplek/jeugd-besluit--afwijzen.png)

#### De gemeente vulde het artikel uit haar verordening niet in: eigen mogelijkheden is geen grond (R-093)

![Besluit voorbereiden (jeugd), De gemeente vulde het artikel uit haar verordening niet in: eigen mogelijkheden is geen grond (R-093)](werkplek/jeugd-besluit--afwijzen-zonder-artikel.png)

#### De gronden passen niet bij de vastgelegde woonplaats: dat houdt het besluit tegen (R-093)

![Besluit voorbereiden (jeugd), De gronden passen niet bij de vastgelegde woonplaats: dat houdt het besluit tegen (R-093)](werkplek/jeugd-besluit--gronden-en-woonplaats.png)

#### De afwijzing steunt op gegevens die afwijken: de ouder mag eerst reageren (R-094)

![Besluit voorbereiden (jeugd), De afwijzing steunt op gegevens die afwijken: de ouder mag eerst reageren (R-094)](werkplek/jeugd-besluit--eerst-laten-reageren.png)

#### De ouder kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-094)

![Besluit voorbereiden (jeugd), De ouder kan nog reageren: de vraag, en het formulier om de reactie vast te leggen (R-094)](werkplek/jeugd-besluit--reactie-afwachten.png)

#### Per post: de vraag om een reactie om af te drukken; pas daarna telt ze (R-094)

![Besluit voorbereiden (jeugd), Per post: de vraag om een reactie om af te drukken; pas daarna telt ze (R-094)](werkplek/jeugd-besluit--reactie-brief.png)

#### De brief met een afwijzing om af te drukken (R-093)

![Besluit voorbereiden (jeugd), De brief met een afwijzing om af te drukken (R-093)](werkplek/jeugd-besluit--afwijzing-brief.png)

#### Een bekendgemaakte afwijzing: de gronden om te lezen, zonder aanbieder (R-093)

![Besluit voorbereiden (jeugd), Een bekendgemaakte afwijzing: de gronden om te lezen, zonder aanbieder (R-093)](werkplek/jeugd-besluit--afwijzing-bekendgemaakt.png)

#### De gemeente wacht op de ouder: de termijn staat stil, en vastleggen wat er binnenkomt (R-094)

![Besluit voorbereiden (jeugd), De gemeente wacht op de ouder: de termijn staat stil, en vastleggen wat er binnenkomt (R-094)](werkplek/jeugd-besluit--aanvulling-afwachten.png)

#### Per post: de vraag om een aanvulling om af te drukken; pas daarna telt ze (R-094)

![Besluit voorbereiden (jeugd), Per post: de vraag om een aanvulling om af te drukken; pas daarna telt ze (R-094)](werkplek/jeugd-besluit--aanvulling-brief.png)

#### De brief ging niet op tijd open: de ouder kreeg de vraag niet, en vragen kan opnieuw (R-094)

![Besluit voorbereiden (jeugd), De brief ging niet op tijd open: de ouder kreeg de vraag niet, en vragen kan opnieuw (R-094)](werkplek/jeugd-besluit--aanvulling-opnieuw-vragen.png)

#### De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-094)

![Besluit voorbereiden (jeugd), De aanvulling kwam niet op tijd: nu kan de consulent ook kiezen voor niet behandelen (R-094)](werkplek/jeugd-besluit--niet-behandelen.png)

#### Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak (R-094)

![Besluit voorbereiden (jeugd), Het besluit om de aanvraag niet te behandelen is bekendgemaakt: wat er ontbrak (R-094)](werkplek/jeugd-besluit--niet-behandelen-bekendgemaakt.png)

#### Vastgesteld voor een ouder zonder berichten via het portaal: het besluit moet nog op de post

![Besluit voorbereiden (jeugd), Vastgesteld voor een ouder zonder berichten via het portaal: het besluit moet nog op de post](werkplek/jeugd-besluit--nog-te-versturen.png)

#### De brief om af te drukken, zonder adres; op papier staat alleen de brief

![Besluit voorbereiden (jeugd), De brief om af te drukken, zonder adres; op papier staat alleen de brief](werkplek/jeugd-besluit--brief.png)

#### De ouder heeft nu geen gezag meer (422): geen brief

![Besluit voorbereiden (jeugd), De ouder heeft nu geen gezag meer (422): geen brief](werkplek/jeugd-besluit--brief-geweigerd.png)

#### De vraag vooraf: de verzending vastleggen kan niet worden teruggedraaid

![Besluit voorbereiden (jeugd), De vraag vooraf: de verzending vastleggen kan niet worden teruggedraaid](werkplek/jeugd-besluit--verzending-bevestigen.png)

#### Op die dag was de brief nog niet geopend (422): bij het veld

![Besluit voorbereiden (jeugd), Op die dag was de brief nog niet geopend (422): bij het veld](werkplek/jeugd-besluit--verzenddag-geweigerd.png)

#### Per post verstuurd: de dag, en vanaf wanneer bezwaar kan

![Besluit voorbereiden (jeugd), Per post verstuurd: de dag, en vanaf wanneer bezwaar kan](werkplek/jeugd-besluit--per-post-verstuurd.png)

#### De ouder trok de aanvraag in: alleen lezen, en er komt geen besluit (R-049)

![Besluit voorbereiden (jeugd), De ouder trok de aanvraag in: alleen lezen, en er komt geen besluit (R-049)](werkplek/jeugd-besluit--ingetrokken.png)

#### De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-096)

![Besluit voorbereiden (jeugd), De zaak is gesloten: er komt geen besluit, tenzij ze weer opengaat (R-096)](werkplek/jeugd-besluit--zaak-gesloten.png)

#### Na een verwijzing (R-114): het concept begint met wat de aanbieder vroeg, en eerst de toets en het gezag

![Besluit voorbereiden (jeugd), Na een verwijzing (R-114): het concept begint met wat de aanbieder vroeg, en eerst de toets en het gezag](werkplek/jeugd-besluit--na-verwijzing-leeg.png)

#### Alles ingevuld: aanbieden kan, met de keuze welke ouder meegaat naar de aanbieder

![Besluit voorbereiden (jeugd), Alles ingevuld: aanbieden kan, met de keuze welke ouder meegaat naar de aanbieder](werkplek/jeugd-besluit--na-verwijzing-concept.png)

#### Vastgesteld: een brief per ouder met gezag, hier die aan Olga. Er staat niet in dat er nog een ouder is

![Besluit voorbereiden (jeugd), Vastgesteld: een brief per ouder met gezag, hier die aan Olga. Er staat niet in dat er nog een ouder is](werkplek/jeugd-besluit--na-verwijzing-brief.png)

#### Toegekend is minder dan gevraagd: in het besluit staat wat de aanbieder vroeg

![Besluit voorbereiden (jeugd), Toegekend is minder dan gevraagd: in het besluit staat wat de aanbieder vroeg](werkplek/jeugd-besluit--na-verwijzing-bekendgemaakt.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin

![Besluit voorbereiden (jeugd), Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin](werkplek/jeugd-besluit--niet-gevonden.png)

### Doorsturen of sluiten, jeugdhulp

#### Doorsturen of sluiten; naar een andere gemeente kan pas als het kind volgens de vastlegging daar woont

![Doorsturen of sluiten, jeugdhulp, Doorsturen of sluiten; naar een andere gemeente kan pas als het kind volgens de vastlegging daar woont](werkplek/jeugd-doorsturen-sluiten--mogelijk.png)

#### Naar wie, wanneer en waarom, met de vraag en het gevolg (R-095)

![Doorsturen of sluiten, jeugdhulp, Naar wie, wanneer en waarom, met de vraag en het gevolg (R-095)](werkplek/jeugd-doorsturen-sluiten--doorsturen-bevestigen.png)

#### Het besluit ligt bij de besluitvormer: doorsturen kan dan niet, sluiten wel

![Doorsturen of sluiten, jeugdhulp, Het besluit ligt bij de besluitvormer: doorsturen kan dan niet, sluiten wel](werkplek/jeugd-doorsturen-sluiten--besluit-bij-een-ander.png)

#### Het nummer is niet van een zaak over dit kind (422): wat er mis is bij het veld (R-096)

![Doorsturen of sluiten, jeugdhulp, Het nummer is niet van een zaak over dit kind (422): wat er mis is bij het veld (R-096)](werkplek/jeugd-doorsturen-sluiten--andere-zaak-niet-gevonden.png)

#### Het kind is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-096)

![Doorsturen of sluiten, jeugdhulp, Het kind is overleden: er gaat niets meer uit, en dat staat bij de vraag (R-096)](werkplek/jeugd-doorsturen-sluiten--sluiten-bevestigen.png)

#### De gezagsbron antwoordt niet (422): er is niets gesloten, en de consulent probeert het later weer

![Doorsturen of sluiten, jeugdhulp, De gezagsbron antwoordt niet (422): er is niets gesloten, en de consulent probeert het later weer](werkplek/jeugd-doorsturen-sluiten--gezagsbron-zwijgt.png)

#### Na een overlijden gesloten: er gaat niets uit, en de zaak kan weer open

![Doorsturen of sluiten, jeugdhulp, Na een overlijden gesloten: er gaat niets uit, en de zaak kan weer open](werkplek/jeugd-doorsturen-sluiten--gesloten.png)

#### Als dubbel gesloten, met wat er eerder gebeurde en de bevestiging om af te drukken

![Doorsturen of sluiten, jeugdhulp, Als dubbel gesloten, met wat er eerder gebeurde en de bevestiging om af te drukken](werkplek/jeugd-doorsturen-sluiten--gesloten-brief.png)

#### Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer

![Doorsturen of sluiten, jeugdhulp, Doorgestuurd: naar wie, wanneer en waarom; er kan niets meer](werkplek/jeugd-doorsturen-sluiten--doorgestuurd.png)

#### Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken

![Doorsturen of sluiten, jeugdhulp, Zonder instemming met het portaal: de bevestiging van het doorsturen om af te drukken](werkplek/jeugd-doorsturen-sluiten--doorgestuurd-brief.png)

#### De aanvraag is er niet, of is van een ander (404)

![Doorsturen of sluiten, jeugdhulp, De aanvraag is er niet, of is van een ander (404)](werkplek/jeugd-doorsturen-sluiten--niet-gevonden.png)

### Besluiten Jeugd

#### Twee besluiten, wat het eerst besloten moet zijn bovenaan

![Besluiten Jeugd, Twee besluiten, wat het eerst besloten moet zijn bovenaan](werkplek/jeugd-besluiten--vol.png)

#### Er wacht niets

![Besluiten Jeugd, Er wacht niets](werkplek/jeugd-besluiten--leeg.png)

#### De lijst is niet op te halen: een fout, geen lege lijst

![Besluiten Jeugd, De lijst is niet op te halen: een fout, geen lege lijst](werkplek/jeugd-besluiten--niet-opgehaald.png)

### Besluit vaststellen (jeugd)

#### Wat de consulent voorstelt, de beoordeling, het gezag en de woonplaats

![Besluit vaststellen (jeugd), Wat de consulent voorstelt, de beoordeling, het gezag en de woonplaats](werkplek/jeugd-vaststellen--te-lezen.png)

#### De vraag vooraf: vaststellen kan niet worden teruggedraaid

![Besluit vaststellen (jeugd), De vraag vooraf: vaststellen kan niet worden teruggedraaid](werkplek/jeugd-vaststellen--bevestigen.png)

#### Vastgesteld en bekendgemaakt, met de dagtekening en de laatste dag voor bezwaar

![Besluit vaststellen (jeugd), Vastgesteld en bekendgemaakt, met de dagtekening en de laatste dag voor bezwaar](werkplek/jeugd-vaststellen--bekendgemaakt.png)

#### Een afwijzing: de gronden, en wat de ouder op de afwijkende gegevens zei (R-093, R-094)

![Besluit vaststellen (jeugd), Een afwijzing: de gronden, en wat de ouder op de afwijkende gegevens zei (R-093, R-094)](werkplek/jeugd-vaststellen--afwijzing.png)

#### Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-094)

![Besluit vaststellen (jeugd), Niet behandelen wacht op vaststellen: wat er ontbreekt, en tot wanneer het nog kan (R-094)](werkplek/jeugd-vaststellen--niet-behandelen.png)

#### De ouder stemde niet in met het portaal: vaststellen maakt het besluit nog niet bekend

![Besluit vaststellen (jeugd), De ouder stemde niet in met het portaal: vaststellen maakt het besluit nog niet bekend](werkplek/jeugd-vaststellen--per-post.png)

#### De ouder stemde in, maar het kind is intussen twaalf: het besluit gaat toch per post

![Besluit vaststellen (jeugd), De ouder stemde in, maar het kind is intussen twaalf: het besluit gaat toch per post](werkplek/jeugd-vaststellen--per-post-na-twaalf.png)

#### Vastgesteld; de consulent verstuurt het besluit per post

![Besluit vaststellen (jeugd), Vastgesteld; de consulent verstuurt het besluit per post](werkplek/jeugd-vaststellen--vastgesteld-per-post.png)

#### De consulent koos voor geen bericht naar de aanbieder: de besluitvormer leest de reden

![Besluit vaststellen (jeugd), De consulent koos voor geen bericht naar de aanbieder: de besluitvormer leest de reden](werkplek/jeugd-vaststellen--zonder-bericht.png)

#### Na het aanbieden kwam er bezwaar van de andere ouder: vaststellen kan niet, terugsturen wel

![Besluit vaststellen (jeugd), Na het aanbieden kwam er bezwaar van de andere ouder: vaststellen kan niet, terugsturen wel](werkplek/jeugd-vaststellen--bezwaar.png)

#### Terug naar de consulent, met een reden: zonder reden gaat er niets weg

![Besluit vaststellen (jeugd), Terug naar de consulent, met een reden: zonder reden gaat er niets weg](werkplek/jeugd-vaststellen--terugsturen.png)

#### Teruggestuurd: de consulent is aan zet, en de beslistermijn loopt door

![Besluit vaststellen (jeugd), Teruggestuurd: de consulent is aan zet, en de beslistermijn loopt door](werkplek/jeugd-vaststellen--teruggestuurd.png)

#### Na een verwijzing (R-113, R-114): de toets in de plaats van de beoordeling, en wie een brief krijgt

![Besluit vaststellen (jeugd), Na een verwijzing (R-113, R-114): de toets in de plaats van de beoordeling, en wie een brief krijgt](werkplek/jeugd-vaststellen--na-verwijzing.png)

#### De gezagsbron zegt nu dat de ouder geen gezag heeft (422): niets vastgesteld

![Besluit vaststellen (jeugd), De gezagsbron zegt nu dat de ouder geen gezag heeft (422): niets vastgesteld](werkplek/jeugd-vaststellen--geen-gezag-meer.png)

#### Intussen bekendgemaakt, of weer bij de consulent (409)

![Besluit vaststellen (jeugd), Intussen bekendgemaakt, of weer bij de consulent (409)](werkplek/jeugd-vaststellen--wacht-niet-meer.png)

#### Niet aangeboden, of het nummer bestaat niet: dezelfde zin

![Besluit vaststellen (jeugd), Niet aangeboden, of het nummer bestaat niet: dezelfde zin](werkplek/jeugd-vaststellen--niet-gevonden.png)

### Werkvoorraad bijzondere bijstand

#### Drie aanvragen: in behandeling, nog op te pakken en buiten de route, en één waarvan de termijn stilstaat

![Werkvoorraad bijzondere bijstand, Drie aanvragen: in behandeling, nog op te pakken en buiten de route, en één waarvan de termijn stilstaat](werkplek/bijstand-werkvoorraad--vol.png)

#### 2027-000007 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop

![Werkvoorraad bijzondere bijstand, 2027-000007 opgepakt: het bericht erboven, en de aanvraag is in behandeling, zonder knop](werkplek/bijstand-werkvoorraad--opgepakt.png)

#### De stand van het besluit: teruggestuurd, wacht op vaststellen, en bekendgemaakt onderaan, met op wie elke aanvraag wacht

![Werkvoorraad bijzondere bijstand, De stand van het besluit: teruggestuurd, wacht op vaststellen, en bekendgemaakt onderaan, met op wie elke aanvraag wacht](werkplek/bijstand-werkvoorraad--besluiten.png)

#### Een gesloten dossier gevonden op zaaknummer, onder de lijst

![Werkvoorraad bijzondere bijstand, Een gesloten dossier gevonden op zaaknummer, onder de lijst](werkplek/bijstand-werkvoorraad--gesloten-dossier.png)

#### Er is geen aanvraag aan jou toegewezen

![Werkvoorraad bijzondere bijstand, Er is geen aanvraag aan jou toegewezen](werkplek/bijstand-werkvoorraad--leeg.png)

#### De lijst is niet op te halen: een fout, geen lege lijst

![Werkvoorraad bijzondere bijstand, De lijst is niet op te halen: een fout, geen lege lijst](werkplek/bijstand-werkvoorraad--niet-opgehaald.png)

#### Een consulent die ook voor de Wmo en Jeugd werkt: in de kop één link per domein

![Werkvoorraad bijzondere bijstand, Een consulent die ook voor de Wmo en Jeugd werkt: in de kop één link per domein](werkplek/bijstand-werkvoorraad--drie-domeinen.png)

### Aanvraag bijzondere bijstand

#### Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop

![Aanvraag bijzondere bijstand, Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop](werkplek/bijstand-aanvraag--toegewezen.png)

#### Opgepakt, met het besluit van de Raad als document om op te halen

![Aanvraag bijzondere bijstand, Opgepakt, met het besluit van de Raad als document om op te halen](werkplek/bijstand-aanvraag--in-behandeling.png)

#### Om stukken vragen: welke, en tot wanneer; zonder dag verstuurd

![Aanvraag bijzondere bijstand, Om stukken vragen: welke, en tot wanneer; zonder dag verstuurd](werkplek/bijstand-aanvraag--om-stukken-vragen.png)

#### Om stukken gevraagd via het portaal: de termijn staat stil

![Aanvraag bijzondere bijstand, Om stukken gevraagd via het portaal: de termijn staat stil](werkplek/bijstand-aanvraag--wacht-op-stukken.png)

#### Dezelfde vraag voor wie geen berichten via het portaal wil: de brief om af te drukken

![Aanvraag bijzondere bijstand, Dezelfde vraag voor wie geen berichten via het portaal wil: de brief om af te drukken](werkplek/bijstand-aanvraag--stukken-per-post.png)

#### Past niet in de route: waarom, en dat het geen reden is om af te wijzen

![Aanvraag bijzondere bijstand, Past niet in de route: waarom, en dat het geen reden is om af te wijzen](werkplek/bijstand-aanvraag--buiten-de-route.png)

#### Een aanvraag op papier van het kantoor van de advocaat: hoe ze binnenkwam, wat de brief niet zei en de vraag erom

![Aanvraag bijzondere bijstand, Een aanvraag op papier van het kantoor van de advocaat: hoe ze binnenkwam, wat de brief niet zei en de vraag erom](werkplek/bijstand-aanvraag--op-papier.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin

![Aanvraag bijzondere bijstand, Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin](werkplek/bijstand-aanvraag--niet-gevonden.png)

#### De aanvraag is niet op te halen

![Aanvraag bijzondere bijstand, De aanvraag is niet op te halen](werkplek/bijstand-aanvraag--niet-opgehaald.png)

### Betaling bij een aanvraag

#### Een aanvraag op papier noemde geen rekeningnummer: de consulent legt het eerste vast (R-097)

![Betaling bij een aanvraag, Een aanvraag op papier noemde geen rekeningnummer: de consulent legt het eerste vast (R-097)](werkplek/bijstand-betaling--eerste-rekeningnummer.png)

#### De betaling is vrijgegeven; een ander rekeningnummer laat dat vervallen

![Betaling bij een aanvraag, De betaling is vrijgegeven; een ander rekeningnummer laat dat vervallen](werkplek/bijstand-betaling--vrijgegeven.png)

#### Het geld kwam terug, en het ingevulde rekeningnummer klopt niet

![Betaling bij een aanvraag, Het geld kwam terug, en het ingevulde rekeningnummer klopt niet](werkplek/bijstand-betaling--teruggeboekt.png)

#### Er staat een nieuwe betaling klaar

![Betaling bij een aanvraag, Er staat een nieuwe betaling klaar](werkplek/bijstand-betaling--vervangen.png)

#### De gemeente betaalde op een andere manier: wanneer en hoe

![Betaling bij een aanvraag, De gemeente betaalde op een andere manier: wanneer en hoe](werkplek/bijstand-betaling--buiten-het-systeem.png)

### Aanvraag op papier aannemen

#### De eerste stap: het BSN uit de brief overtypen

![Aanvraag op papier aannemen, De eerste stap: het BSN uit de brief overtypen](werkplek/bijstand-papieren-aanvraag--leeg.png)

#### Hetzelfde scherm voor de teamleider, met het doel dat bij die rol hoort

![Aanvraag op papier aannemen, Hetzelfde scherm voor de teamleider, met het doel dat bij die rol hoort](werkplek/bijstand-papieren-aanvraag--teamleider.png)

#### De gemeente kent dit BSN niet, of de inwoner woont ergens anders

![Aanvraag op papier aannemen, De gemeente kent dit BSN niet, of de inwoner woont ergens anders](werkplek/bijstand-papieren-aanvraag--niet-gevonden.png)

#### Wat de BRP zegt, om met de brief te vergelijken; het BSN staat er niet meer

![Aanvraag op papier aannemen, Wat de BRP zegt, om met de brief te vergelijken; het BSN staat er niet meer](werkplek/bijstand-papieren-aanvraag--vergelijken.png)

#### De brief overnemen: eerst de scan, hoe ze binnenkwam en de dag; zonder die drie verstuurd

![Aanvraag op papier aannemen, De brief overnemen: eerst de scan, hoe ze binnenkwam en de dag; zonder die drie verstuurd](werkplek/bijstand-papieren-aanvraag--zonder-dag.png)

#### Met de dag komen de vragen; er is niets vooraf gekozen, en bij elke vraag kan "niet in de brief"

![Aanvraag op papier aannemen, Met de dag komen de vragen; er is niets vooraf gekozen, en bij elke vraag kan "niet in de brief"](werkplek/bijstand-papieren-aanvraag--vragen.png)

#### Een brief van het kantoor van de advocaat, met het inkomen en zonder vermogen en rekeningnummer

![Aanvraag op papier aannemen, Een brief van het kantoor van de advocaat, met het inkomen en zonder vermogen en rekeningnummer](werkplek/bijstand-papieren-aanvraag--ingevuld.png)

#### Aangenomen, met het zaaknummer; het scherm staat klaar voor de volgende brief

![Aanvraag op papier aannemen, Aangenomen, met het zaaknummer; het scherm staat klaar voor de volgende brief](werkplek/bijstand-papieren-aanvraag--aangenomen.png)

#### Er kwam geen duidelijk antwoord: nog een keer aannemen geeft geen tweede aanvraag

![Aanvraag op papier aannemen, Er kwam geen duidelijk antwoord: nog een keer aannemen geeft geen tweede aanvraag](werkplek/bijstand-papieren-aanvraag--onzeker.png)

### Teamwerkvoorraad bijzondere bijstand

#### Eén team: 2027-000012 in behandeling bij Ivo, 2027-000007 nog niet toegewezen

![Teamwerkvoorraad bijzondere bijstand, Eén team: 2027-000012 in behandeling bij Ivo, 2027-000007 nog niet toegewezen](werkplek/bijstand-team--vol.png)

#### Elke termijn: twee die lopen, één die stilstaat omdat de inwoner aan zet is, en onderaan één die besloten is en wacht op de betaling

![Teamwerkvoorraad bijzondere bijstand, Elke termijn: twee die lopen, één die stilstaat omdat de inwoner aan zet is, en onderaan één die besloten is en wacht op de betaling](werkplek/bijstand-team--termijnen.png)

#### 2027-000007 toegewezen aan Ilona: de bevestiging, en de lijst opnieuw opgehaald

![Teamwerkvoorraad bijzondere bijstand, 2027-000007 toegewezen aan Ilona: de bevestiging, en de lijst opnieuw opgehaald](werkplek/bijstand-team--toegewezen.png)

#### Het formulier onder 2027-000012: met een reden, zonder de keuze voor een ander team

![Teamwerkvoorraad bijzondere bijstand, Het formulier onder 2027-000012: met een reden, zonder de keuze voor een ander team](werkplek/bijstand-team--herverdelen.png)

#### Een gesloten dossier gevonden op zaaknummer, en aan een andere consulent geven

![Teamwerkvoorraad bijzondere bijstand, Een gesloten dossier gevonden op zaaknummer, en aan een andere consulent geven](werkplek/bijstand-team--gesloten-dossier.png)

#### Er liggen geen aanvragen bij het team

![Teamwerkvoorraad bijzondere bijstand, Er liggen geen aanvragen bij het team](werkplek/bijstand-team--zonder-werk.png)

#### Van geen team van Inkomen teamleider

![Teamwerkvoorraad bijzondere bijstand, Van geen team van Inkomen teamleider](werkplek/bijstand-team--geen-team.png)

### Teamwerkvoorraad bijzondere bijstand, waar ligt het werk

#### Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende

![Teamwerkvoorraad bijzondere bijstand, waar ligt het werk, Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende](werkplek/bijstand-waar-ligt-het-werk--vol.png)

#### De inwoner levert nog stukken aan: de termijn staat stil en de laatste dag is nog niet bekend

![Teamwerkvoorraad bijzondere bijstand, waar ligt het werk, De inwoner levert nog stukken aan: de termijn staat stil en de laatste dag is nog niet bekend](werkplek/bijstand-waar-ligt-het-werk--wacht-op-stukken.png)

### Aansluiting bijzondere bijstand

#### Per dag en over de maand, waar het verschil zit, en wat er buiten het systeem is betaald

![Aansluiting bijzondere bijstand, Per dag en over de maand, waar het verschil zit, en wat er buiten het systeem is betaald](werkplek/bijstand-aansluiting--gevuld.png)

#### Een maand waarin niets is betaald

![Aansluiting bijzondere bijstand, Een maand waarin niets is betaald](werkplek/bijstand-aansluiting--leeg.png)

### Bijzondere bijstand beoordelen

#### Nog niets beoordeeld: eerst het besluit van de Raad, en één vraag zonder antwoord

![Bijzondere bijstand beoordelen, Nog niets beoordeeld: eerst het besluit van de Raad, en één vraag zonder antwoord](werkplek/bijstand-beoordeling--leeg.png)

#### Het formulier voor het besluit van de Raad, zonder invoer verstuurd: bij elk veld wat er mist

![Bijzondere bijstand beoordelen, Het formulier voor het besluit van de Raad, zonder invoer verstuurd: bij elk veld wat er mist](werkplek/bijstand-beoordeling--besluit-overnemen.png)

#### Het besluit van de Raad is overgenomen, en er was op tijd aangevraagd

![Bijzondere bijstand beoordelen, Het besluit van de Raad is overgenomen, en er was op tijd aangevraagd](werkplek/bijstand-beoordeling--met-raadsbesluit.png)

#### Na een aanvraag op papier die alleen het inkomen noemt: wat nog onbekend is, en vastleggen

![Bijzondere bijstand beoordelen, Na een aanvraag op papier die alleen het inkomen noemt: wat nog onbekend is, en vastleggen](werkplek/bijstand-beoordeling--na-papier.png)

#### Elke vraag is ja: door naar de berekening

![Bijzondere bijstand beoordelen, Elke vraag is ja: door naar de berekening](werkplek/bijstand-beoordeling--klaar.png)

#### Het besluit is vastgesteld: de antwoorden zijn alleen nog te lezen

![Bijzondere bijstand beoordelen, Het besluit is vastgesteld: de antwoorden zijn alleen nog te lezen](werkplek/bijstand-beoordeling--vastgesteld.png)

#### Een nee bij de tweede vraag: een voorstel om af te wijzen, en de vraag erna staat er niet

![Bijzondere bijstand beoordelen, Een nee bij de tweede vraag: een voorstel om af te wijzen, en de vraag erna staat er niet](werkplek/bijstand-beoordeling--afwijzen.png)

#### Een nee zonder toelichting: de fout staat bij die vraag, en er is niets opgeslagen

![Bijzondere bijstand beoordelen, Een nee zonder toelichting: de fout staat bij die vraag, en er is niets opgeslagen](werkplek/bijstand-beoordeling--nee-zonder-toelichting.png)

#### Een ander scherm sloeg intussen iets op: niets overschreven, en de invoer blijft staan

![Bijzondere bijstand beoordelen, Een ander scherm sloeg intussen iets op: niets overschreven, en de invoer blijft staan](werkplek/bijstand-beoordeling--ander-scherm.png)

#### Te laat aangevraagd: een vraag erbij over een uitzondering, en twee signalen bij het besluit

![Bijzondere bijstand beoordelen, Te laat aangevraagd: een vraag erbij over een uitzondering, en twee signalen bij het besluit](werkplek/bijstand-beoordeling--te-laat.png)

#### De inwoner meldde zich vóór de aanvraag, en was daarmee op tijd

![Bijzondere bijstand beoordelen, De inwoner meldde zich vóór de aanvraag, en was daarmee op tijd](werkplek/bijstand-beoordeling--eerder-gemeld.png)

#### Het inkomen verbeteren: één maand of het gemiddelde van drie

![Bijzondere bijstand beoordelen, Het inkomen verbeteren: één maand of het gemiddelde van drie](werkplek/bijstand-beoordeling--inkomen-verbeteren.png)

#### Het gemiddelde telt, en wat er eerder stond is nog te lezen

![Bijzondere bijstand beoordelen, Het gemiddelde telt, en wat er eerder stond is nog te lezen](werkplek/bijstand-beoordeling--inkomen-verbeterd.png)

#### De inwoner bleek niet alleen te wonen: geen vragen meer, wel de gegevens

![Bijzondere bijstand beoordelen, De inwoner bleek niet alleen te wonen: geen vragen meer, wel de gegevens](werkplek/bijstand-beoordeling--buiten-de-route.png)

#### Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin

![Bijzondere bijstand beoordelen, Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin](werkplek/bijstand-beoordeling--niet-gevonden.png)

### Bijzondere bijstand berekenen

#### Er is nog niets vastgelegd

![Bijzondere bijstand berekenen, Er is nog niets vastgelegd](werkplek/bijstand-berekening--leeg.png)

#### Op proef gerekend: elke stap, het voorstel, en de knop om precies dit vast te leggen

![Bijzondere bijstand berekenen, Op proef gerekend: elke stap, het voorstel, en de knop om precies dit vast te leggen](werkplek/bijstand-berekening--proef.png)

#### De inwoner kan de kosten zelf dragen: een voorstel om af te wijzen

![Bijzondere bijstand berekenen, De inwoner kan de kosten zelf dragen: een voorstel om af te wijzen](werkplek/bijstand-berekening--geen-bijstand.png)

#### De gemeente past de drempel toe en de kosten komen er niet boven: eerst de eerdere kosten

![Bijzondere bijstand berekenen, De gemeente past de drempel toe en de kosten komen er niet boven: eerst de eerdere kosten](werkplek/bijstand-berekening--eerdere-kosten-nodig.png)

#### Ook met de eerdere kosten onder de drempel: de gemeente kan weigeren, en hoeft dat niet

![Bijzondere bijstand berekenen, Ook met de eerdere kosten onder de drempel: de gemeente kan weigeren, en hoeft dat niet](werkplek/bijstand-berekening--onder-de-drempel.png)

#### Er loopt al een draagkrachtperiode: wat ervan over is telt, en op verzoek kan de draagkracht omlaag

![Bijzondere bijstand berekenen, Er loopt al een draagkrachtperiode: wat ervan over is telt, en op verzoek kan de draagkracht omlaag](werkplek/bijstand-berekening--lopende-periode.png)

#### Andere kosten toegevoegd zonder bedrag: de fout bij het veld, en er is niet gerekend

![Bijzondere bijstand berekenen, Andere kosten toegevoegd zonder bedrag: de fout bij het veld, en er is niet gerekend](werkplek/bijstand-berekening--andere-kosten-fout.png)

#### Het beleid van de gemeente ontbreekt: geen bedrag, wel wat er mist

![Bijzondere bijstand berekenen, Het beleid van de gemeente ontbreekt: geen bedrag, wel wat er mist](werkplek/bijstand-berekening--niet-gerekend.png)

#### De berekening is vastgelegd, met de gebruikte regels en bedragen open

![Bijzondere bijstand berekenen, De berekening is vastgelegd, met de gebruikte regels en bedragen open](werkplek/bijstand-berekening--vastgelegd.png)

#### Het besluit is vastgesteld: de berekening is er alleen nog om na te kijken

![Bijzondere bijstand berekenen, Het besluit is vastgesteld: de berekening is er alleen nog om na te kijken](werkplek/bijstand-berekening--vastgesteld.png)

#### Na het vastleggen veranderde er iets: dat staat erbij, en de berekening blijft staan

![Bijzondere bijstand berekenen, Na het vastleggen veranderde er iets: dat staat erbij, en de berekening blijft staan](werkplek/bijstand-berekening--verouderd.png)

#### Een ander besluit verbruikte daarna draagkracht: hoeveel er nog over is, en waar het bleef

![Bijzondere bijstand berekenen, Een ander besluit verbruikte daarna draagkracht: hoeveel er nog over is, en waar het bleef](werkplek/bijstand-berekening--draagkracht-veranderd.png)

### Besluit over bijzondere bijstand voorbereiden

#### Het voorstel uit de berekening; de motivering is nog leeg en er is nog geen brief

![Besluit over bijzondere bijstand voorbereiden, Het voorstel uit de berekening; de motivering is nog leeg en er is nog geen brief](werkplek/bijstand-besluit--voorstel.png)

#### Een opgeslagen concept, met de brief zoals ze wordt

![Besluit over bijzondere bijstand voorbereiden, Een opgeslagen concept, met de brief zoals ze wordt](werkplek/bijstand-besluit--concept.png)

#### Een aanvraag op papier noemde niet alles: toekennen kan pas als dat bekend is (R-097)

![Besluit over bijzondere bijstand voorbereiden, Een aanvraag op papier noemde niet alles: toekennen kan pas als dat bekend is (R-097)](werkplek/bijstand-besluit--nog-onbekend.png)

#### De kosten komen niet boven het drempelbedrag uit: aanbieden zonder keuze en motivering kan niet

![Besluit over bijzondere bijstand voorbereiden, De kosten komen niet boven het drempelbedrag uit: aanbieden zonder keuze en motivering kan niet](werkplek/bijstand-besluit--drempelkeuze.png)

#### De gemeente wijkt af van haar beleid en kent meer toe dan berekend, met de reden

![Besluit over bijzondere bijstand voorbereiden, De gemeente wijkt af van haar beleid en kent meer toe dan berekend, met de reden](werkplek/bijstand-besluit--afwijking.png)

#### Een voorstel om af te wijzen op een gegeven van de gemeente: laat de inwoner misschien eerst reageren

![Besluit over bijzondere bijstand voorbereiden, Een voorstel om af te wijzen op een gegeven van de gemeente: laat de inwoner misschien eerst reageren](werkplek/bijstand-besluit--afwijzen.png)

#### Aangeboden: een ander stelt het vast

![Besluit over bijzondere bijstand voorbereiden, Aangeboden: een ander stelt het vast](werkplek/bijstand-besluit--aangeboden.png)

#### Teruggestuurd door de besluitvormer, met de reden

![Besluit over bijzondere bijstand voorbereiden, Teruggestuurd door de besluitvormer, met de reden](werkplek/bijstand-besluit--teruggestuurd.png)

#### Een ander besluit verbruikte draagkracht: eerst opnieuw rekenen

![Besluit over bijzondere bijstand voorbereiden, Een ander besluit verbruikte draagkracht: eerst opnieuw rekenen](werkplek/bijstand-besluit--verouderd.png)

#### Vastgesteld, en de inwoner koos niet voor het portaal: de brief afdrukken en de verzending vastleggen

![Besluit over bijzondere bijstand voorbereiden, Vastgesteld, en de inwoner koos niet voor het portaal: de brief afdrukken en de verzending vastleggen](werkplek/bijstand-besluit--versturen.png)

#### Een gevraagd stuk kwam niet: zonder beoordeling is niet behandelen het enige dat kan, en niemand vulde het in

![Besluit over bijzondere bijstand voorbereiden, Een gevraagd stuk kwam niet: zonder beoordeling is niet behandelen het enige dat kan, en niemand vulde het in](werkplek/bijstand-besluit--stukken-uitgebleven.png)

#### Voorgesteld om de aanvraag niet te behandelen, met de brief

![Besluit over bijzondere bijstand voorbereiden, Voorgesteld om de aanvraag niet te behandelen, met de brief](werkplek/bijstand-besluit--niet-behandelen.png)

#### Bekendgemaakt in het portaal, met de laatste dag voor bezwaar

![Besluit over bijzondere bijstand voorbereiden, Bekendgemaakt in het portaal, met de laatste dag voor bezwaar](werkplek/bijstand-besluit--bekendgemaakt.png)

#### De dag van verzending klopte niet: vóór het opslaan staat er wat het voor de termijn voor bezwaar betekent

![Besluit over bijzondere bijstand voorbereiden, De dag van verzending klopte niet: vóór het opslaan staat er wat het voor de termijn voor bezwaar betekent](werkplek/bijstand-besluit--verzenddag-verbeteren.png)

#### De verbeterde dag geldt, en de eerste blijft zichtbaar met waaruit het bleek

![Besluit over bijzondere bijstand voorbereiden, De verbeterde dag geldt, en de eerste blijft zichtbaar met waaruit het bleek](werkplek/bijstand-besluit--verzenddag-verbeterd.png)

### Besluiten bijzondere bijstand

#### Wat op vaststellen wacht, met de uiterste datum van het besluit; geen naam en geen bedrag

![Besluiten bijzondere bijstand, Wat op vaststellen wacht, met de uiterste datum van het besluit; geen naam en geen bedrag](werkplek/bijstand-besluiten--gevuld.png)

#### Ook een besluit over terugvorderen, zonder beslistermijn; dat staat onderaan

![Besluiten bijzondere bijstand, Ook een besluit over terugvorderen, zonder beslistermijn; dat staat onderaan](werkplek/bijstand-besluiten--terugvorderen.png)

#### Er wacht niets

![Besluiten bijzondere bijstand, Er wacht niets](werkplek/bijstand-besluiten--leeg.png)

### Betalen na een herstel

#### Een betaling waarvan het besluit er niet meer is, met de vraag of ze is uitgezocht

![Betalen na een herstel, Een betaling waarvan het besluit er niet meer is, met de vraag of ze is uitgezocht](werkplek/bijstand-betaalstop--nagaan.png)

#### De hele database was weg: bij welke aanvraag hoort een gevonden betaling

![Betalen na een herstel, De hele database was weg: bij welke aanvraag hoort een gevonden betaling](werkplek/bijstand-betaalstop--koppelen.png)

#### Alles is nagegaan; het betalen kan weer aan

![Betalen na een herstel, Alles is nagegaan; het betalen kan weer aan](werkplek/bijstand-betaalstop--hervatten.png)

#### Het systeem heeft het financiële systeem nog niet uitgelezen

![Betalen na een herstel, Het systeem heeft het financiële systeem nog niet uitgelezen](werkplek/bijstand-betaalstop--nog-niet-bekend.png)

#### Het betalen loopt gewoon

![Betalen na een herstel, Het betalen loopt gewoon](werkplek/bijstand-betaalstop--loopt.png)

### Betalingen bijzondere bijstand

#### Elke stand: vrij te geven, zonder antwoord, geweigerd, teruggeboekt, en een zaak waar deze administrateur zelf aan werkte

![Betalingen bijzondere bijstand, Elke stand: vrij te geven, zonder antwoord, geweigerd, teruggeboekt, en een zaak waar deze administrateur zelf aan werkte](werkplek/bijstand-betalingen--gevuld.png)

#### De bevestiging bij een betaling naar een rekeningnummer waar al iets zonder besluit naartoe ging

![Betalingen bijzondere bijstand, De bevestiging bij een betaling naar een rekeningnummer waar al iets zonder besluit naartoe ging](werkplek/bijstand-betalingen--vrijgeven.png)

#### Meer betalingen tegelijk, met het totaal en de namen

![Betalingen bijzondere bijstand, Meer betalingen tegelijk, met het totaal en de namen](werkplek/bijstand-betalingen--samen-vrijgeven.png)

#### Twee betalingen zijn vrijgegeven en wachten op het financiële systeem

![Betalingen bijzondere bijstand, Twee betalingen zijn vrijgegeven en wachten op het financiële systeem](werkplek/bijstand-betalingen--vrijgegeven.png)

#### Vastleggen dat een geweigerde betaling buiten het systeem is gedaan, zonder toelichting

![Betalingen bijzondere bijstand, Vastleggen dat een geweigerde betaling buiten het systeem is gedaan, zonder toelichting](werkplek/bijstand-betalingen--buiten-het-systeem.png)

#### Na een herstel uit een back-up: het betalen staat stil

![Betalingen bijzondere bijstand, Na een herstel uit een back-up: het betalen staat stil](werkplek/bijstand-betalingen--staat-stil.png)

#### Er staat niets open

![Betalingen bijzondere bijstand, Er staat niets open](werkplek/bijstand-betalingen--leeg.png)

### Dossier bijzondere bijstand

#### Alles wat het sluiten kan tegenhouden, met de weg ernaartoe

![Dossier bijzondere bijstand, Alles wat het sluiten kan tegenhouden, met de weg ernaartoe](werkplek/bijstand-dossier--nog-open.png)

#### Er staat niets meer open: de vraag voor het sluiten

![Dossier bijzondere bijstand, Er staat niets meer open: de vraag voor het sluiten](werkplek/bijstand-dossier--sluiten.png)

#### Net gesloten: de bevestiging, en hoe lang de gemeente het dossier bewaart

![Dossier bijzondere bijstand, Net gesloten: de bevestiging, en hoe lang de gemeente het dossier bewaart](werkplek/bijstand-dossier--gesloten.png)

#### Er is teruggevorderd: het dossier blijft staan, ook na de bewaartermijn

![Dossier bijzondere bijstand, Er is teruggevorderd: het dossier blijft staan, ook na de bewaartermijn](werkplek/bijstand-dossier--vordering.png)

#### De gemeente heeft voor dit besluit geen bewaartermijn ingericht

![Dossier bijzondere bijstand, De gemeente heeft voor dit besluit geen bewaartermijn ingericht](werkplek/bijstand-dossier--geen-categorie.png)

### Bijzondere bijstand terugvorderen

#### Terugvorderen gekozen, en aangeboden zonder bedrag en motivering

![Bijzondere bijstand terugvorderen, Terugvorderen gekozen, en aangeboden zonder bedrag en motivering](werkplek/bijstand-terugvorderen--leeg.png)

#### Het besluit wacht op vaststellen, met de brief zoals ze wordt

![Bijzondere bijstand terugvorderen, Het besluit wacht op vaststellen, met de brief zoals ze wordt](werkplek/bijstand-terugvorderen--aangeboden.png)

#### De besluitvormer stuurde het terug, met de reden

![Bijzondere bijstand terugvorderen, De besluitvormer stuurde het terug, met de reden](werkplek/bijstand-terugvorderen--teruggestuurd.png)

#### Vastgesteld: de brief afdrukken en de verzenddag vastleggen

![Bijzondere bijstand terugvorderen, Vastgesteld: de brief afdrukken en de verzenddag vastleggen](werkplek/bijstand-terugvorderen--versturen.png)

#### Het besluit is bekend, en er is niets meer terug te vorderen; de brief is open te klappen

![Bijzondere bijstand terugvorderen, Het besluit is bekend, en er is niets meer terug te vorderen; de brief is open te klappen](werkplek/bijstand-terugvorderen--bekendgemaakt.png)

#### De inwoner heeft het geld van de toekenning nog niet

![Bijzondere bijstand terugvorderen, De inwoner heeft het geld van de toekenning nog niet](werkplek/bijstand-terugvorderen--niet-betaald.png)

### Besluit over bijzondere bijstand vaststellen

#### Een toekenning voor een inwoner die voor het portaal koos: vaststellen maakt haar meteen bekend

![Besluit over bijzondere bijstand vaststellen, Een toekenning voor een inwoner die voor het portaal koos: vaststellen maakt haar meteen bekend](werkplek/bijstand-vaststellen--toekenning.png)

#### De vraag vóór het vaststellen: dit is niet terug te draaien

![Besluit over bijzondere bijstand vaststellen, De vraag vóór het vaststellen: dit is niet terug te draaien](werkplek/bijstand-vaststellen--bevestiging.png)

#### Een afwijzing zonder berekening en zonder documenten; de consulent verstuurt haar per post

![Besluit over bijzondere bijstand vaststellen, Een afwijzing zonder berekening en zonder documenten; de consulent verstuurt haar per post](werkplek/bijstand-vaststellen--afwijzing-per-post.png)

#### Een voorstel om de aanvraag niet te behandelen, met de laatste dag om dat bekend te maken

![Besluit over bijzondere bijstand vaststellen, Een voorstel om de aanvraag niet te behandelen, met de laatste dag om dat bekend te maken](werkplek/bijstand-vaststellen--niet-behandelen.png)

#### Een besluit na de toekenning: wat er bekend werd, wat er hoogstens terug te vorderen is, en de brief

![Besluit over bijzondere bijstand vaststellen, Een besluit na de toekenning: wat er bekend werd, wat er hoogstens terug te vorderen is, en de brief](werkplek/bijstand-vaststellen--terugvorderen.png)

#### Terugsturen zonder te schrijven wat er mankeert, kan niet

![Besluit over bijzondere bijstand vaststellen, Terugsturen zonder te schrijven wat er mankeert, kan niet](werkplek/bijstand-vaststellen--terugsturen.png)

#### De afwijzing rust op een gegeven van de gemeente: laat de inwoner misschien eerst reageren

![Besluit over bijzondere bijstand vaststellen, De afwijzing rust op een gegeven van de gemeente: laat de inwoner misschien eerst reageren](werkplek/bijstand-vaststellen--eerst-reageren.png)

#### De besluitvormer werkte zelf aan de aanvraag: een ander stelt vast

![Besluit over bijzondere bijstand vaststellen, De besluitvormer werkte zelf aan de aanvraag: een ander stelt vast](werkplek/bijstand-vaststellen--eigen-zaak.png)

### Vernietigingslijst bijzondere bijstand

#### Drie dossiers voorbij de bewaartermijn, de vroegste eerst: één heeft akkoord, twee wachten op controle. Eronder de dossiers die zijn uitgezonderd, met tot wanneer, waarom en wie

![Vernietigingslijst bijzondere bijstand, Drie dossiers voorbij de bewaartermijn, de vroegste eerst: één heeft akkoord, twee wachten op controle. Eronder de dossiers die zijn uitgezonderd, met tot wanneer, waarom en wie](werkplek/bijstand-vernietigingslijst--vol.png)

#### Het formulier onder het dossier, met de verklaring dat er geen bezwaar of beroep loopt

![Vernietigingslijst bijzondere bijstand, Het formulier onder het dossier, met de verklaring dat er geen bezwaar of beroep loopt](werkplek/bijstand-vernietigingslijst--akkoord.png)

#### Akkoord zonder de verklaring: de fout bij het vakje, en er is niets vastgelegd

![Vernietigingslijst bijzondere bijstand, Akkoord zonder de verklaring: de fout bij het vakje, en er is niets vastgelegd](werkplek/bijstand-vernietigingslijst--akkoord-zonder-verklaring.png)

#### Na het akkoord: de bevestiging, en het dossier heeft akkoord; vernietigen doet beheer

![Vernietigingslijst bijzondere bijstand, Na het akkoord: de bevestiging, en het dossier heeft akkoord; vernietigen doet beheer](werkplek/bijstand-vernietigingslijst--akkoord-vastgelegd.png)

#### Uitzonderen zonder reden en zonder laatste dag: de fout bij elk veld

![Vernietigingslijst bijzondere bijstand, Uitzonderen zonder reden en zonder laatste dag: de fout bij elk veld](werkplek/bijstand-vernietigingslijst--uitzonderen-leeg.png)

#### Na het uitzonderen: tot wanneer het dossier blijft, en het staat niet meer op de lijst

![Vernietigingslijst bijzondere bijstand, Na het uitzonderen: tot wanneer het dossier blijft, en het staat niet meer op de lijst](werkplek/bijstand-vernietigingslijst--uitgezonderd.png)

#### Een andere laatste dag voor een uitgezonderd dossier, zonder reden: de fout bij het veld (V-I35)

![Vernietigingslijst bijzondere bijstand, Een andere laatste dag voor een uitgezonderd dossier, zonder reden: de fout bij het veld (V-I35)](werkplek/bijstand-vernietigingslijst--andere-laatste-dag.png)

#### Geen dossier voorbij de bewaartermijn, en geen uitgezonderd

![Vernietigingslijst bijzondere bijstand, Geen dossier voorbij de bewaartermijn, en geen uitgezonderd](werkplek/bijstand-vernietigingslijst--leeg.png)

#### De lijst en het overzicht konden niet worden opgehaald

![Vernietigingslijst bijzondere bijstand, De lijst en het overzicht konden niet worden opgehaald](werkplek/bijstand-vernietigingslijst--fout.png)

### Bijzondere bijstand na het besluit

#### Er is na de toekenning niets bekend geworden

![Bijzondere bijstand na het besluit, Er is na de toekenning niets bekend geworden](werkplek/bijstand-vervolg--niets-veranderd.png)

#### De teamleider gaf het dossier aan een ander, en die pakte het nog niet op

![Bijzondere bijstand na het besluit, De teamleider gaf het dossier aan een ander, en die pakte het nog niet op](werkplek/bijstand-vervolg--eerst-oppakken.png)

#### De inwoner stuurde na de toekenning een stuk: de consulent legt vast wat erin staat (V-I34)

![Bijzondere bijstand na het besluit, De inwoner stuurde na de toekenning een stuk: de consulent legt vast wat erin staat (V-I34)](werkplek/bijstand-vervolg--stuk-beoordelen.png)

#### Eerst het stuk, dan pas een besluit over terugvorderen; de consulent schrijft waarom het niets verandert

![Bijzondere bijstand na het besluit, Eerst het stuk, dan pas een besluit over terugvorderen; de consulent schrijft waarom het niets verandert](werkplek/bijstand-vervolg--stuk-zonder-gevolg.png)

#### Beoordeelde stukken, en een stuk van de post toevoegen zonder bestand of soort

![Bijzondere bijstand na het besluit, Beoordeelde stukken, en een stuk van de post toevoegen zonder bestand of soort](werkplek/bijstand-vervolg--stuk-toevoegen.png)

#### Een nieuw besluit van de Raad vastleggen: wat er ontbreekt staat bij de velden

![Bijzondere bijstand na het besluit, Een nieuw besluit van de Raad vastleggen: wat er ontbreekt staat bij de velden](werkplek/bijstand-vervolg--raadsbesluit.png)

#### De eigen bijdrage is lager, en de consulent schrijft op wat hij naging

![Bijzondere bijstand na het besluit, De eigen bijdrage is lager, en de consulent schrijft op wat hij naging](werkplek/bijstand-vervolg--afhandelen.png)

#### De inwoner kreeg geld terug en de toevoeging is ingetrokken: eerst een besluit

![Bijzondere bijstand na het besluit, De inwoner kreeg geld terug en de toevoeging is ingetrokken: eerst een besluit](werkplek/bijstand-vervolg--terugvorderen.png)

#### Een teruggave die niet klopte verbeteren

![Bijzondere bijstand na het besluit, Een teruggave die niet klopte verbeteren](werkplek/bijstand-vervolg--teruggave-verbeteren.png)

#### Het besluit over terugvorderen moet nog op de post

![Bijzondere bijstand na het besluit, Het besluit over terugvorderen moet nog op de post](werkplek/bijstand-vervolg--nog-te-versturen.png)

### Contactmoment

#### Het lege formulier, met de uitleg en de doelbalk

![Contactmoment, Het lege formulier, met de uitleg en de doelbalk](werkplek/contactmoment--leeg.png)

#### Vastleggen zonder kanaal: een fout bij het kanaal, geen verzoek

![Contactmoment, Vastleggen zonder kanaal: een fout bij het kanaal, geen verzoek](werkplek/contactmoment--zonder-kanaal.png)

#### Anoniem vastgelegd: geen knop, met de uitleg dat de inwoner zelf meldt

![Contactmoment, Anoniem vastgelegd: geen knop, met de uitleg dat de inwoner zelf meldt](werkplek/contactmoment--anoniem-vastgelegd.png)

#### Vastgelegd bij een inwoner die de gemeente kent: niet wie, met de knop registreren als melding

![Contactmoment, Vastgelegd bij een inwoner die de gemeente kent: niet wie, met de knop registreren als melding](werkplek/contactmoment--aan-inwoner-vastgelegd.png)

#### Een BSN dat de gemeente niet kent: de vaste zin, het veld leeg, het kanaal blijft

![Contactmoment, Een BSN dat de gemeente niet kent: de vaste zin, het veld leeg, het kanaal blijft](werkplek/contactmoment--bsn-geweigerd.png)

#### Negen cijfers die geen BSN zijn (de elfproef): de API weigert de invoer, het veld is leeg

![Contactmoment, Negen cijfers die geen BSN zijn (de elfproef): de API weigert de invoer, het veld is leeg](werkplek/contactmoment--bsn-ongeldig.png)

#### Geregistreerd als melding: nummer, meldingsdatum en dat de melding wordt verdeeld

![Contactmoment, Geregistreerd als melding: nummer, meldingsdatum en dat de melding wordt verdeeld](werkplek/contactmoment--geregistreerd.png)

#### Vastleggen terwijl het even bezet is (503): niet vastgelegd, met wanneer opnieuw; het veld leeg

![Contactmoment, Vastleggen terwijl het even bezet is (503): niet vastgelegd, met wanneer opnieuw; het veld leeg](werkplek/contactmoment--vastleggen-even-bezet.png)

#### Registreren als melding terwijl het even bezet is (503): de knop blijft, met wanneer opnieuw

![Contactmoment, Registreren als melding terwijl het even bezet is (503): de knop blijft, met wanneer opnieuw](werkplek/contactmoment--registreren-even-bezet.png)

#### Registreren als melding, maar het contactmoment is al een melding: geen knop meer

![Contactmoment, Registreren als melding, maar het contactmoment is al een melding: geen knop meer](werkplek/contactmoment--al-een-melding.png)

### Teams en medewerkers

#### De teams met teamleider, aantal leden en of ze nieuwe zaken krijgen, en de medewerkers met het ID

![Teams en medewerkers, De teams met teamleider, aantal leden en of ze nieuwe zaken krijgen, en de medewerkers met het ID](werkplek/beheer--lijsten.png)

#### Een team van Jeugd en een team van de Wmo (ADR-0042)

![Teams en medewerkers, Een team van Jeugd en een team van de Wmo (ADR-0042)](werkplek/beheer--twee-domeinen.png)

#### Een team gezocht op de naam van een lid: hoeveel er over zijn, en alleen dat team (AUD-075)

![Teams en medewerkers, Een team gezocht op de naam van een lid: hoeveel er over zijn, en alleen dat team (AUD-075)](werkplek/beheer--gezocht.png)

#### Geen team met deze tekst: dat staat er, zonder lege tabel

![Teams en medewerkers, Geen team met deze tekst: dat staat er, zonder lege tabel](werkplek/beheer--niets-gevonden.png)

#### Nog geen teams: alleen team aanmaken

![Teams en medewerkers, Nog geen teams: alleen team aanmaken](werkplek/beheer--geen-teams.png)

#### Een team aangemaakt: de bevestiging bovenaan, de lijsten opnieuw opgehaald

![Teams en medewerkers, Een team aangemaakt: de bevestiging bovenaan, de lijsten opnieuw opgehaald](werkplek/beheer--team-aangemaakt.png)

#### Een team zonder naam: de API weigert (422), de reden in woorden bij het veld

![Teams en medewerkers, Een team zonder naam: de API weigert (422), de reden in woorden bij het veld](werkplek/beheer--naam-ongeldig.png)

#### Een medewerker met een ID dat geen account-ID is: de API weigert (400), de vorm in woorden

![Teams en medewerkers, Een medewerker met een ID dat geen account-ID is: de API weigert (400), de vorm in woorden](werkplek/beheer--id-geen-account.png)

#### Het team is even bezet (503): niets veranderd, met wanneer opnieuw

![Teams en medewerkers, Het team is even bezet (503): niets veranderd, met wanneer opnieuw](werkplek/beheer--even-bezet.png)

#### De lijsten zijn niet op te halen: geen formulieren

![Teams en medewerkers, De lijsten zijn niet op te halen: geen formulieren](werkplek/beheer--niet-opgehaald.png)

### Eén team beheren

#### De leden met naam, ID en rol, waar nieuwe meldingen binnenkomen, de naam en de laatste wijzigingen

![Eén team beheren, De leden met naam, ID en rol, waar nieuwe meldingen binnenkomen, de naam en de laatste wijzigingen](werkplek/beheer-team--team.png)

#### Een team zonder leden, waar geen nieuwe meldingen meer binnenkomen

![Eén team beheren, Een team zonder leden, waar geen nieuwe meldingen meer binnenkomen](werkplek/beheer-team--nog-geen-leden.png)

#### Een team van Jeugd (ADR-0042), waar nog niets aan veranderde

![Eén team beheren, Een team van Jeugd (ADR-0042), waar nog niets aan veranderde](werkplek/beheer-team--jeugd-zonder-wijzigingen.png)

#### De vraag voordat nieuwe meldingen bij een ander team binnenkomen (AUD-017)

![Eén team beheren, De vraag voordat nieuwe meldingen bij een ander team binnenkomen (AUD-017)](werkplek/beheer-team--nieuwe-zaken-vraag.png)

#### Een team zonder teamleider krijgt geen nieuwe meldingen: geweigerd (422), met wat er eerst moet

![Eén team beheren, Een team zonder teamleider krijgt geen nieuwe meldingen: geweigerd (422), met wat er eerst moet](werkplek/beheer-team--nieuwe-zaken-geweigerd.png)

#### De vraag voor het beëindigen van een lidmaatschap

![Eén team beheren, De vraag voor het beëindigen van een lidmaatschap](werkplek/beheer-team--lid-beeindigen.png)

#### Een consulent met open meldingen in het team: beëindigen geweigerd (422, BH8)

![Eén team beheren, Een consulent met open meldingen in het team: beëindigen geweigerd (422, BH8)](werkplek/beheer-team--nog-werk.png)

#### Een lidmaatschap beëindigd: de bevestiging bovenaan

![Eén team beheren, Een lidmaatschap beëindigd: de bevestiging bovenaan](werkplek/beheer-team--lid-beeindigd.png)

#### Een team dat er niet is: alleen de weg terug

![Eén team beheren, Een team dat er niet is: alleen de weg terug](werkplek/beheer-team--niet-gevonden.png)

### De inrichting van de gemeente

#### Elk onderdeel van de inrichting, met de datum van de laatste wijziging

![De inrichting van de gemeente, Elk onderdeel van de inrichting, met de datum van de laatste wijziging](werkplek/beheer-inrichting--ingericht.png)

#### Een gemeente zonder mandaat voor Jeugd, producten, bewaartermijnen en verdeelregels

![De inrichting van de gemeente, Een gemeente zonder mandaat voor Jeugd, producten, bewaartermijnen en verdeelregels](werkplek/beheer-inrichting--deels-ingericht.png)

#### Een nieuwe gemeente, waar nog bijna niets is ingesteld

![De inrichting van de gemeente, Een nieuwe gemeente, waar nog bijna niets is ingesteld](werkplek/beheer-inrichting--nog-niet-ingericht.png)

#### De inrichting kon niet worden opgehaald

![De inrichting van de gemeente, De inrichting kon niet worden opgehaald](werkplek/beheer-inrichting--niet-opgehaald.png)

### Wie een besluit ondertekent

#### Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen

![Wie een besluit ondertekent, Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen](werkplek/beheer-ondertekening--wmo.png)

#### Een domein waar de gemeente nog niets voor instelde, met het gevolg

![Wie een besluit ondertekent, Een domein waar de gemeente nog niets voor instelde, met het gevolg](werkplek/beheer-ondertekening--nog-niets.png)

#### De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten nog wachten

![Wie een besluit ondertekent, De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten nog wachten](werkplek/beheer-ondertekening--wijzigen-vraag.png)

#### Geweigerd (422): een wijziging gaat op zijn vroegst vandaag in

![Wie een besluit ondertekent, Geweigerd (422): een wijziging gaat op zijn vroegst vandaag in](werkplek/beheer-ondertekening--dag-in-het-verleden.png)

#### De vraag voor het intrekken van een geplande wijziging

![Wie een besluit ondertekent, De vraag voor het intrekken van een geplande wijziging](werkplek/beheer-ondertekening--intrekken-vraag.png)

### Welke aanbieder welke hulp levert

#### De voorzieningen, de aanbieders voor Jeugd, de aanbieders zelf en de laatste wijzigingen

![Welke aanbieder welke hulp levert, De voorzieningen, de aanbieders voor Jeugd, de aanbieders zelf en de laatste wijzigingen](werkplek/beheer-aanbod--aanbod.png)

#### Een gemeente die nog niets instelde: eerst een aanbieder

![Welke aanbieder welke hulp levert, Een gemeente die nog niets instelde: eerst een aanbieder](werkplek/beheer-aanbod--nog-niets.png)

#### De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten er vervallen

![Welke aanbieder welke hulp levert, De vraag vooraf: wat er verandert, en hoeveel aangeboden besluiten er vervallen](werkplek/beheer-aanbod--wijzigen-vraag.png)

#### Een nieuwe voorziening, met een fout per leeg veld

![Welke aanbieder welke hulp levert, Een nieuwe voorziening, met een fout per leeg veld](werkplek/beheer-aanbod--voorziening-toevoegen.png)

#### Geweigerd bij het nakijken (422): een AGB-code komt één keer voor

![Welke aanbieder welke hulp levert, Geweigerd bij het nakijken (422): een AGB-code komt één keer voor](werkplek/beheer-aanbod--agb-code-bestaat-al.png)

### Hoe een team nieuwe meldingen verdeelt

#### Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen

![Hoe een team nieuwe meldingen verdeelt, Wat er nu geldt, wat er gepland staat, het formulier en de laatste wijzigingen](werkplek/beheer-verdeelregel--team.png)

#### De vraag vooraf: wie er meedoet, en wat er met de nieuwe meldingen gebeurt

![Hoe een team nieuwe meldingen verdeelt, De vraag vooraf: wie er meedoet, en wat er met de nieuwe meldingen gebeurt](werkplek/beheer-verdeelregel--wijzigen-vraag.png)

#### Geweigerd (409): een collega wijzigde het team terwijl dit scherm openstond

![Hoe een team nieuwe meldingen verdeelt, Geweigerd (409): een collega wijzigde het team terwijl dit scherm openstond](werkplek/beheer-verdeelregel--intussen-gewijzigd.png)

### De signaalgrenzen van de gemeente

#### Per termijn wat er nu geldt, wat er gepland staat en het formulier; onderaan de laatste wijzigingen

![De signaalgrenzen van de gemeente, Per termijn wat er nu geldt, wat er gepland staat en het formulier; onderaan de laatste wijzigingen](werkplek/beheer-signaalgrenzen--grenzen.png)

#### Een gemeente met alleen de Wmo, die nog niets koos: dan gelden de vaste aantallen

![De signaalgrenzen van de gemeente, Een gemeente met alleen de Wmo, die nog niets koos: dan gelden de vaste aantallen](werkplek/beheer-signaalgrenzen--nog-niets-gekozen.png)

#### De vraag vooraf: hoeveel zaken er nu en met de nieuwe grens op "Let op" staan

![De signaalgrenzen van de gemeente, De vraag vooraf: hoeveel zaken er nu en met de nieuwe grens op "Let op" staan](werkplek/beheer-signaalgrenzen--wijzigen-vraag.png)

#### Geweigerd (409): een collega wijzigde de grens terwijl dit scherm openstond

![De signaalgrenzen van de gemeente, Geweigerd (409): een collega wijzigde de grens terwijl dit scherm openstond](werkplek/beheer-signaalgrenzen--intussen-gewijzigd.png)

### De controles van de gemeente

#### Per controle of ze aan staat, wat er gepland staat en, als ze uit staat, het formulier; onderaan de laatste wijzigingen

![De controles van de gemeente, Per controle of ze aan staat, wat er gepland staat en, als ze uit staat, het formulier; onderaan de laatste wijzigingen](werkplek/beheer-controles--controles.png)

#### Een gemeente waar elke controle aan staat: uitzetten kan alleen met een voorstel

![De controles van de gemeente, Een gemeente waar elke controle aan staat: uitzetten kan alleen met een voorstel](werkplek/beheer-controles--alles-aan.png)

#### De vraag vooraf: hoeveel aangeboden besluiten er vervallen als de toets aangaat

![De controles van de gemeente, De vraag vooraf: hoeveel aangeboden besluiten er vervallen als de toets aangaat](werkplek/beheer-controles--aanzetten-vraag.png)

#### Een voorstel dat op goedkeuring wacht, een dat is goedgekeurd en straks ingaat, en een dat is afgewezen

![De controles van de gemeente, Een voorstel dat op goedkeuring wacht, een dat is goedgekeurd en straks ingaat, en een dat is afgewezen](werkplek/beheer-controles--voorstellen.png)

#### De vraag vóór een voorstel: wat er geldt als een goedkeurder het goedkeurt

![De controles van de gemeente, De vraag vóór een voorstel: wat er geldt als een goedkeurder het goedkeurt](werkplek/beheer-controles--uitzetten-vraag.png)

#### Geweigerd (409): een collega wijzigde de controle terwijl dit scherm openstond

![De controles van de gemeente, Geweigerd (409): een collega wijzigde de controle terwijl dit scherm openstond](werkplek/beheer-controles--intussen-gewijzigd.png)

### Voorstellen goedkeuren

#### Een voorstel van een collega, een eigen voorstel zonder knoppen, en wat er met eerdere voorstellen gebeurde

![Voorstellen goedkeuren, Een voorstel van een collega, een eigen voorstel zonder knoppen, en wat er met eerdere voorstellen gebeurde](werkplek/beheer-goedkeuren--voorstellen.png)

#### Er wacht niets op een oordeel

![Voorstellen goedkeuren, Er wacht niets op een oordeel](werkplek/beheer-goedkeuren--geen-voorstellen.png)

#### De vraag vóór het goedkeuren: vanaf wanneer het geldt

![Voorstellen goedkeuren, De vraag vóór het goedkeuren: vanaf wanneer het geldt](werkplek/beheer-goedkeuren--goedkeuren-vraag.png)

#### Afwijzen vraagt een reden

![Voorstellen goedkeuren, Afwijzen vraagt een reden](werkplek/beheer-goedkeuren--afwijzen-zonder-reden.png)

### Beleid voor bijzondere bijstand

#### Wat er geldt en tot wanneer, met de bron; onderaan de laatste wijzigingen

![Beleid voor bijzondere bijstand, Wat er geldt en tot wanneer, met de bron; onderaan de laatste wijzigingen](werkplek/beheer-beleid--beleid.png)

#### Het formulier met wat er nu geldt, zonder ingangsdag en zonder reden

![Beleid voor bijzondere bijstand, Het formulier met wat er nu geldt, zonder ingangsdag en zonder reden](werkplek/beheer-beleid--voorstellen-onvolledig.png)

#### De vraag vóór een voorstel: oud naast nieuw, en wat er na de laatste dag geldt

![Beleid voor bijzondere bijstand, De vraag vóór een voorstel: oud naast nieuw, en wat er na de laatste dag geldt](werkplek/beheer-beleid--voorstellen-vraag.png)

#### Een voorstel dat op goedkeuring wacht: er kan er maar een open staan

![Beleid voor bijzondere bijstand, Een voorstel dat op goedkeuring wacht: er kan er maar een open staan](werkplek/beheer-beleid--voorstel-open.png)

#### Nieuw beleid dat is goedgekeurd en volgende maand ingaat, naast wat er nu nog geldt

![Beleid voor bijzondere bijstand, Nieuw beleid dat is goedgekeurd en volgende maand ingaat, naast wat er nu nog geldt](werkplek/beheer-beleid--goedgekeurd.png)

#### Een gemeente die op dit platform nog geen bijzondere bijstand behandelt

![Beleid voor bijzondere bijstand, Een gemeente die op dit platform nog geen bijzondere bijstand behandelt](werkplek/beheer-beleid--zonder-bijzondere-bijstand.png)

### De wijken en hun team

#### Per wijk het team en wat er gepland staat: ook een wijk zonder team, en een die niet meer in de tabel staat; onderaan de laatste wijzigingen

![De wijken en hun team, Per wijk het team en wat er gepland staat: ook een wijk zonder team, en een die niet meer in de tabel staat; onderaan de laatste wijzigingen](werkplek/beheer-wijken--wijken.png)

#### De leverancier las de tabel van het CBS nog niet in: alle nieuwe meldingen gaan naar één team

![De wijken en hun team, De leverancier las de tabel van het CBS nog niet in: alle nieuwe meldingen gaan naar één team](werkplek/beheer-wijken--nog-geen-tabel.png)

#### De tabel is meer dan vijftien maanden oud, met wat de beheerder dan doet

![De wijken en hun team, De tabel is meer dan vijftien maanden oud, met wat de beheerder dan doet](werkplek/beheer-wijken--oude-tabel.png)

#### Het formulier onder een wijk waar al iets gepland staat, met intrekken

![De wijken en hun team, Het formulier onder een wijk waar al iets gepland staat, met intrekken](werkplek/beheer-wijken--wijk-met-geplande-wijziging.png)

#### De vraag vooraf: waar nieuwe meldingen heen gaan, dat de rest blijft liggen, en dat dit team niet automatisch verdeelt

![De wijken en hun team, De vraag vooraf: waar nieuwe meldingen heen gaan, dat de rest blijft liggen, en dat dit team niet automatisch verdeelt](werkplek/beheer-wijken--wijzigen-vraag.png)

#### Geweigerd (409): een collega wijzigde de wijk terwijl dit scherm openstond

![De wijken en hun team, Geweigerd (409): een collega wijzigde de wijk terwijl dit scherm openstond](werkplek/beheer-wijken--intussen-gewijzigd.png)

### Teamwerkvoorraad, waar ligt het werk

#### Eén team: per stap wie aan zet is, hoeveel zaken er liggen en hoelang de langst wachtende

![Teamwerkvoorraad, waar ligt het werk, Eén team: per stap wie aan zet is, hoeveel zaken er liggen en hoelang de langst wachtende](werkplek/waar-ligt-het-werk--vol.png)

#### Twee teams bij een gemeente die niet toetst: een tabel per team, zonder de stap Toetsen

![Teamwerkvoorraad, waar ligt het werk, Twee teams bij een gemeente die niet toetst: een tabel per team, zonder de stap Toetsen](werkplek/waar-ligt-het-werk--twee-teams.png)

#### Teamleider van geen enkel team

![Teamwerkvoorraad, waar ligt het werk, Teamleider van geen enkel team](werkplek/waar-ligt-het-werk--zonder-team.png)

#### De API is niet bereikbaar

![Teamwerkvoorraad, waar ligt het werk, De API is niet bereikbaar](werkplek/waar-ligt-het-werk--fout.png)

#### Drie zaken in onderzoek, de langst wachtende bovenaan: nummer, dagen en termijn, geen naam

![Teamwerkvoorraad, waar ligt het werk, Drie zaken in onderzoek, de langst wachtende bovenaan: nummer, dagen en termijn, geen naam](werkplek/waar-ligt-het-werk--zaken-in-een-stap.png)

#### Een afgeronde zaak waar nog geen antwoord van de aanbieder is: er loopt geen termijn

![Teamwerkvoorraad, waar ligt het werk, Een afgeronde zaak waar nog geen antwoord van de aanbieder is: er loopt geen termijn](werkplek/waar-ligt-het-werk--wacht-op-de-aanbieder.png)

#### Achttien zaken die op een aanvraag van de inwoner wachten, vijftien per pagina

![Teamwerkvoorraad, waar ligt het werk, Achttien zaken die op een aanvraag van de inwoner wachten, vijftien per pagina](werkplek/waar-ligt-het-werk--lange-lijst.png)

#### Sinds de teamleider de aantallen zag, is de laatste zaak verder gegaan

![Teamwerkvoorraad, waar ligt het werk, Sinds de teamleider de aantallen zag, is de laatste zaak verder gegaan](werkplek/waar-ligt-het-werk--stap-leeg.png)

#### Een team waar je geen teamleider van bent

![Teamwerkvoorraad, waar ligt het werk, Een team waar je geen teamleider van bent](werkplek/waar-ligt-het-werk--niet-gevonden.png)

### Het gebruik van de schermen

#### Per rol hoe vaak een scherm is geopend en waar een formulier stopt, ook wat niemand gebruikte; een rol met te weinig medewerkers telt niet mee

![Het gebruik van de schermen, Per rol hoe vaak een scherm is geopend en waar een formulier stopt, ook wat niemand gebruikte; een rol met te weinig medewerkers telt niet mee](werkplek/beheer-gebruik--gebruik.png)

#### De gemeente telt niet; zo begint elke gemeente

![Het gebruik van de schermen, De gemeente telt niet; zo begint elke gemeente](werkplek/beheer-gebruik--staat-uit.png)

#### De vraag vooraf: vertel het de medewerkers, en vraag de ondernemingsraad of instemming nodig is

![Het gebruik van de schermen, De vraag vooraf: vertel het de medewerkers, en vraag de ondernemingsraad of instemming nodig is](werkplek/beheer-gebruik--aanzetten-vraag.png)

#### Het tellen staat net aan

![Het gebruik van de schermen, Het tellen staat net aan](werkplek/beheer-gebruik--nog-niets-geteld.png)

#### De vraag vooraf: alle aantallen gaan weg

![Het gebruik van de schermen, De vraag vooraf: alle aantallen gaan weg](werkplek/beheer-gebruik--uitzetten-vraag.png)

## Portaal

### Startscherm

#### Uitgelogd: kies uw gemeente

Telefoon:

![Startscherm, Uitgelogd: kies uw gemeente (telefoon)](portaal/startscherm--uitgelogd--telefoon.png)

Laptop:

![Startscherm, Uitgelogd: kies uw gemeente (laptop)](portaal/startscherm--uitgelogd--laptop.png)

#### Zonder sessie een andere pagina dan een bericht geopend: eerst inloggen

Telefoon:

![Startscherm, Zonder sessie een andere pagina dan een bericht geopend: eerst inloggen (telefoon)](portaal/startscherm--op-een-adres--telefoon.png)

Laptop:

![Startscherm, Zonder sessie een andere pagina dan een bericht geopend: eerst inloggen (laptop)](portaal/startscherm--op-een-adres--laptop.png)

#### Terug na een inlog die niet lukte

Telefoon:

![Startscherm, Terug na een inlog die niet lukte (telefoon)](portaal/startscherm--inloggen-mislukt--telefoon.png)

Laptop:

![Startscherm, Terug na een inlog die niet lukte (laptop)](portaal/startscherm--inloggen-mislukt--laptop.png)

#### Terug na een inlog met een account dat geen inwoner is

Telefoon:

![Startscherm, Terug na een inlog met een account dat geen inwoner is (telefoon)](portaal/startscherm--inloggen-geweigerd--telefoon.png)

Laptop:

![Startscherm, Terug na een inlog met een account dat geen inwoner is (laptop)](portaal/startscherm--inloggen-geweigerd--laptop.png)

#### De gemeenten konden niet worden opgehaald

Telefoon:

![Startscherm, De gemeenten konden niet worden opgehaald (telefoon)](portaal/startscherm--gemeenten-fout--telefoon.png)

Laptop:

![Startscherm, De gemeenten konden niet worden opgehaald (laptop)](portaal/startscherm--gemeenten-fout--laptop.png)

#### Het portaal is niet bereikbaar: de BFF weet niet of er een sessie is

Telefoon:

![Startscherm, Het portaal is niet bereikbaar: de BFF weet niet of er een sessie is (telefoon)](portaal/startscherm--niet-bereikbaar--telefoon.png)

Laptop:

![Startscherm, Het portaal is niet bereikbaar: de BFF weet niet of er een sessie is (laptop)](portaal/startscherm--niet-bereikbaar--laptop.png)

### Mijn zaken

#### Twee eigen meldingen

Telefoon:

![Mijn zaken, Twee eigen meldingen (telefoon)](portaal/mijn-zaken--twee-meldingen--telefoon.png)

Laptop:

![Mijn zaken, Twee eigen meldingen (laptop)](portaal/mijn-zaken--twee-meldingen--laptop.png)

#### Een oude melding waarvan de uiterste datum niet te bepalen is: "onbekend" (#505)

Telefoon:

![Mijn zaken, Een oude melding waarvan de uiterste datum niet te bepalen is: "onbekend" (#505) (telefoon)](portaal/mijn-zaken--met-oude-melding--telefoon.png)

Laptop:

![Mijn zaken, Een oude melding waarvan de uiterste datum niet te bepalen is: "onbekend" (#505) (laptop)](portaal/mijn-zaken--met-oude-melding--laptop.png)

#### Een Wmo-melding van de ouder zelf en een aanvraag voor jeugdhulp voor een kind

Telefoon:

![Mijn zaken, Een Wmo-melding van de ouder zelf en een aanvraag voor jeugdhulp voor een kind (telefoon)](portaal/mijn-zaken--met-jeugdhulp--telefoon.png)

Laptop:

![Mijn zaken, Een Wmo-melding van de ouder zelf en een aanvraag voor jeugdhulp voor een kind (laptop)](portaal/mijn-zaken--met-jeugdhulp--laptop.png)

#### De aanvragen voor jeugdhulp konden niet worden opgehaald; de meldingen staan er wel

Telefoon:

![Mijn zaken, De aanvragen voor jeugdhulp konden niet worden opgehaald; de meldingen staan er wel (telefoon)](portaal/mijn-zaken--jeugdhulp-niet-bereikbaar--telefoon.png)

Laptop:

![Mijn zaken, De aanvragen voor jeugdhulp konden niet worden opgehaald; de meldingen staan er wel (laptop)](portaal/mijn-zaken--jeugdhulp-niet-bereikbaar--laptop.png)

#### De ene zaak over jeugdhulp is gesloten, de andere aanvraag doorgestuurd (R-095 en R-096 van jeugd)

Telefoon:

![Mijn zaken, De ene zaak over jeugdhulp is gesloten, de andere aanvraag doorgestuurd (R-095 en R-096 van jeugd) (telefoon)](portaal/mijn-zaken--jeugdzaken-geeindigd--telefoon.png)

Laptop:

![Mijn zaken, De ene zaak over jeugdhulp is gesloten, de andere aanvraag doorgestuurd (R-095 en R-096 van jeugd) (laptop)](portaal/mijn-zaken--jeugdzaken-geeindigd--laptop.png)

#### Een aanvraag voor bijzondere bijstand, en een link om er een te doen (R-060)

Telefoon:

![Mijn zaken, Een aanvraag voor bijzondere bijstand, en een link om er een te doen (R-060) (telefoon)](portaal/mijn-zaken--met-bijzondere-bijstand--telefoon.png)

Laptop:

![Mijn zaken, Een aanvraag voor bijzondere bijstand, en een link om er een te doen (R-060) (laptop)](portaal/mijn-zaken--met-bijzondere-bijstand--laptop.png)

#### De gemeente wacht op stukken: de laatste dag om te beslissen is nog niet bekend (R-061)

Telefoon:

![Mijn zaken, De gemeente wacht op stukken: de laatste dag om te beslissen is nog niet bekend (R-061) (telefoon)](portaal/mijn-zaken--bijzondere-bijstand-wacht-op-stukken--telefoon.png)

Laptop:

![Mijn zaken, De gemeente wacht op stukken: de laatste dag om te beslissen is nog niet bekend (R-061) (laptop)](portaal/mijn-zaken--bijzondere-bijstand-wacht-op-stukken--laptop.png)

#### De aanvragen voor bijzondere bijstand konden niet worden opgehaald; de meldingen staan er wel

Telefoon:

![Mijn zaken, De aanvragen voor bijzondere bijstand konden niet worden opgehaald; de meldingen staan er wel (telefoon)](portaal/mijn-zaken--bijzondere-bijstand-niet-bereikbaar--telefoon.png)

Laptop:

![Mijn zaken, De aanvragen voor bijzondere bijstand konden niet worden opgehaald; de meldingen staan er wel (laptop)](portaal/mijn-zaken--bijzondere-bijstand-niet-bereikbaar--laptop.png)

#### Nog geen meldingen

Telefoon:

![Mijn zaken, Nog geen meldingen (telefoon)](portaal/mijn-zaken--geen-meldingen--telefoon.png)

Laptop:

![Mijn zaken, Nog geen meldingen (laptop)](portaal/mijn-zaken--geen-meldingen--laptop.png)

#### De zaken konden niet worden opgehaald

Telefoon:

![Mijn zaken, De zaken konden niet worden opgehaald (telefoon)](portaal/mijn-zaken--fout--telefoon.png)

Laptop:

![Mijn zaken, De zaken konden niet worden opgehaald (laptop)](portaal/mijn-zaken--fout--laptop.png)

### Melden

#### Stap 1: uw gegevens

Telefoon:

![Melden, Stap 1: uw gegevens (telefoon)](portaal/melden--stap-1--telefoon.png)

Laptop:

![Melden, Stap 1: uw gegevens (laptop)](portaal/melden--stap-1--laptop.png)

#### Stap 1: de BRP kent de inwoner niet; melden via het portaal kan dan niet

Telefoon:

![Melden, Stap 1: de BRP kent de inwoner niet; melden via het portaal kan dan niet (telefoon)](portaal/melden--niet-in-de-brp--telefoon.png)

Laptop:

![Melden, Stap 1: de BRP kent de inwoner niet; melden via het portaal kan dan niet (laptop)](portaal/melden--niet-in-de-brp--laptop.png)

#### Stap 1: de gegevens konden niet worden opgehaald

Telefoon:

![Melden, Stap 1: de gegevens konden niet worden opgehaald (telefoon)](portaal/melden--gegevens-fout--telefoon.png)

Laptop:

![Melden, Stap 1: de gegevens konden niet worden opgehaald (laptop)](portaal/melden--gegevens-fout--laptop.png)

#### Stap 2: verder zonder hulpvraag geeft een fout bij het veld

Telefoon:

![Melden, Stap 2: verder zonder hulpvraag geeft een fout bij het veld (telefoon)](portaal/melden--hulpvraag-leeg--telefoon.png)

Laptop:

![Melden, Stap 2: verder zonder hulpvraag geeft een fout bij het veld (laptop)](portaal/melden--hulpvraag-leeg--laptop.png)

#### Stap 3: nakijken, met de keuze voor berichten via het portaal

Telefoon:

![Melden, Stap 3: nakijken, met de keuze voor berichten via het portaal (telefoon)](portaal/melden--nakijken--telefoon.png)

Laptop:

![Melden, Stap 3: nakijken, met de keuze voor berichten via het portaal (laptop)](portaal/melden--nakijken--laptop.png)

#### Stap 3: wie nog niets koos voor de mail, krijgt bij het vakje de vraag naar een e-mailadres (R-021)

Telefoon:

![Melden, Stap 3: wie nog niets koos voor de mail, krijgt bij het vakje de vraag naar een e-mailadres (R-021) (telefoon)](portaal/melden--emailadres--telefoon.png)

Laptop:

![Melden, Stap 3: wie nog niets koos voor de mail, krijgt bij het vakje de vraag naar een e-mailadres (R-021) (laptop)](portaal/melden--emailadres--laptop.png)

#### Stap 3: geen geldig e-mailadres (422); de fout staat bij het veld en er is niets verstuurd

Telefoon:

![Melden, Stap 3: geen geldig e-mailadres (422); de fout staat bij het veld en er is niets verstuurd (telefoon)](portaal/melden--emailadres-ongeldig--telefoon.png)

Laptop:

![Melden, Stap 3: geen geldig e-mailadres (422); de fout staat bij het veld en er is niets verstuurd (laptop)](portaal/melden--emailadres-ongeldig--laptop.png)

#### Stap 3: de melding kon niet worden verstuurd

Telefoon:

![Melden, Stap 3: de melding kon niet worden verstuurd (telefoon)](portaal/melden--versturen-fout--telefoon.png)

Laptop:

![Melden, Stap 3: de melding kon niet worden verstuurd (laptop)](portaal/melden--versturen-fout--laptop.png)

#### De sessie verliep tijdens het invullen (401): bovenaan, zoals op elke pagina, hoe u verder kunt

Telefoon:

![Melden, De sessie verliep tijdens het invullen (401): bovenaan, zoals op elke pagina, hoe u verder kunt (telefoon)](portaal/melden--sessie-verlopen--telefoon.png)

Laptop:

![Melden, De sessie verliep tijdens het invullen (401): bovenaan, zoals op elke pagina, hoe u verder kunt (laptop)](portaal/melden--sessie-verlopen--laptop.png)

#### Stap 3: even bezet (503); niets verstuurd, de invoer blijft staan (ADR-0033)

Telefoon:

![Melden, Stap 3: even bezet (503); niets verstuurd, de invoer blijft staan (ADR-0033) (telefoon)](portaal/melden--versturen-bezet--telefoon.png)

Laptop:

![Melden, Stap 3: even bezet (503); niets verstuurd, de invoer blijft staan (ADR-0033) (laptop)](portaal/melden--versturen-bezet--laptop.png)

#### Stap 3: de eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046)

Telefoon:

![Melden, Stap 3: de eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046) (telefoon)](portaal/melden--al-ontvangen--telefoon.png)

Laptop:

![Melden, Stap 3: de eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046) (laptop)](portaal/melden--al-ontvangen--laptop.png)

### Ontvangstbevestiging

#### Na het versturen van een melding

Telefoon:

![Ontvangstbevestiging, Na het versturen van een melding (telefoon)](portaal/ontvangstbevestiging--ontvangen--telefoon.png)

Laptop:

![Ontvangstbevestiging, Na het versturen van een melding (laptop)](portaal/ontvangstbevestiging--ontvangen--laptop.png)

### Eén eigen melding

#### Met een verstrekt verslag en een gedeeld document

Telefoon:

![Eén eigen melding, Met een verstrekt verslag en een gedeeld document (telefoon)](portaal/zaak--met-verslag-en-document--telefoon.png)

Laptop:

![Eén eigen melding, Met een verstrekt verslag en een gedeeld document (laptop)](portaal/zaak--met-verslag-en-document--laptop.png)

#### Afgehandeld met een besluit: hoe lang de gemeente de gegevens bewaart en op grond waarvan, zonder datum (R-034)

Telefoon:

![Eén eigen melding, Afgehandeld met een besluit: hoe lang de gemeente de gegevens bewaart en op grond waarvan, zonder datum (R-034) (telefoon)](portaal/zaak--afgerond-met-bewaartermijn--telefoon.png)

Laptop:

![Eén eigen melding, Afgehandeld met een besluit: hoe lang de gemeente de gegevens bewaart en op grond waarvan, zonder datum (R-034) (laptop)](portaal/zaak--afgerond-met-bewaartermijn--laptop.png)

#### Een oude zaak waarvan de termijnen niet te bepalen zijn: "onbekend" met uitleg (#505)

Telefoon:

![Eén eigen melding, Een oude zaak waarvan de termijnen niet te bepalen zijn: "onbekend" met uitleg (#505) (telefoon)](portaal/zaak--termijn-onbekend--telefoon.png)

Laptop:

![Eén eigen melding, Een oude zaak waarvan de termijnen niet te bepalen zijn: "onbekend" met uitleg (#505) (laptop)](portaal/zaak--termijn-onbekend--laptop.png)

#### Nog geen verslag en nog geen gedeelde documenten; een aanvraag kan pas later

Telefoon:

![Eén eigen melding, Nog geen verslag en nog geen gedeelde documenten; een aanvraag kan pas later (telefoon)](portaal/zaak--zonder-verslag-en-documenten--telefoon.png)

Laptop:

![Eén eigen melding, Nog geen verslag en nog geen gedeelde documenten; een aanvraag kan pas later (laptop)](portaal/zaak--zonder-verslag-en-documenten--laptop.png)

#### De aanvraag is gedaan: wat is aangevraagd en de uiterste beslisdatum (R-025)

Telefoon:

![Eén eigen melding, De aanvraag is gedaan: wat is aangevraagd en de uiterste beslisdatum (R-025) (telefoon)](portaal/zaak--aanvraag-gedaan--telefoon.png)

Laptop:

![Eén eigen melding, De aanvraag is gedaan: wat is aangevraagd en de uiterste beslisdatum (R-025) (laptop)](portaal/zaak--aanvraag-gedaan--laptop.png)

#### Aangevraagd zonder instemming: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-025)

Telefoon:

![Eén eigen melding, Aangevraagd zonder instemming: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-025) (telefoon)](portaal/zaak--alsnog-instemmen--telefoon.png)

Laptop:

![Eén eigen melding, Aangevraagd zonder instemming: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-025) (laptop)](portaal/zaak--alsnog-instemmen--laptop.png)

#### Het besluit is bekendgemaakt en de melding is afgerond: de link naar de berichten (R-030)

Telefoon:

![Eén eigen melding, Het besluit is bekendgemaakt en de melding is afgerond: de link naar de berichten (R-030) (telefoon)](portaal/zaak--besluit-bekendgemaakt--telefoon.png)

Laptop:

![Eén eigen melding, Het besluit is bekendgemaakt en de melding is afgerond: de link naar de berichten (R-030) (laptop)](portaal/zaak--besluit-bekendgemaakt--laptop.png)

#### Zonder instemming met het portaal: wanneer het besluit per post is verstuurd (R-030)

Telefoon:

![Eén eigen melding, Zonder instemming met het portaal: wanneer het besluit per post is verstuurd (R-030) (telefoon)](portaal/zaak--besluit-per-post--telefoon.png)

Laptop:

![Eén eigen melding, Zonder instemming met het portaal: wanneer het besluit per post is verstuurd (R-030) (laptop)](portaal/zaak--besluit-per-post--laptop.png)

#### De inwoner trok de aanvraag in: er komt geen besluit, met de link naar de bevestiging (R-048)

Telefoon:

![Eén eigen melding, De inwoner trok de aanvraag in: er komt geen besluit, met de link naar de bevestiging (R-048) (telefoon)](portaal/zaak--aanvraag-ingetrokken--telefoon.png)

Laptop:

![Eén eigen melding, De inwoner trok de aanvraag in: er komt geen besluit, met de link naar de bevestiging (R-048) (laptop)](portaal/zaak--aanvraag-ingetrokken--laptop.png)

#### Een persoonlijk plan is al ontvangen, na de wettelijke plangelegenheid (R-VB3)

Telefoon:

![Eén eigen melding, Een persoonlijk plan is al ontvangen, na de wettelijke plangelegenheid (R-VB3) (telefoon)](portaal/zaak--plan-al-ontvangen--telefoon.png)

Laptop:

![Eén eigen melding, Een persoonlijk plan is al ontvangen, na de wettelijke plangelegenheid (R-VB3) (laptop)](portaal/zaak--plan-al-ontvangen--laptop.png)

#### Het persoonlijk plan is verstuurd

Telefoon:

![Eén eigen melding, Het persoonlijk plan is verstuurd (telefoon)](portaal/zaak--plan-verstuurd--telefoon.png)

Laptop:

![Eén eigen melding, Het persoonlijk plan is verstuurd (laptop)](portaal/zaak--plan-verstuurd--laptop.png)

#### Plan versturen zonder bestand: een fout bij het veld

Telefoon:

![Eén eigen melding, Plan versturen zonder bestand: een fout bij het veld (telefoon)](portaal/zaak--plan-zonder-bestand--telefoon.png)

Laptop:

![Eén eigen melding, Plan versturen zonder bestand: een fout bij het veld (laptop)](portaal/zaak--plan-zonder-bestand--laptop.png)

#### De API weigert het bestand (422): alleen PDF, JPEG of PNG tot 5 MB

Telefoon:

![Eén eigen melding, De API weigert het bestand (422): alleen PDF, JPEG of PNG tot 5 MB (telefoon)](portaal/zaak--plan-geweigerd--telefoon.png)

Laptop:

![Eén eigen melding, De API weigert het bestand (422): alleen PDF, JPEG of PNG tot 5 MB (laptop)](portaal/zaak--plan-geweigerd--laptop.png)

#### De melding is even bezet (503 met Retry-After): het plan is niet verstuurd

Telefoon:

![Eén eigen melding, De melding is even bezet (503 met Retry-After): het plan is niet verstuurd (telefoon)](portaal/zaak--plan-bezet--telefoon.png)

Laptop:

![Eén eigen melding, De melding is even bezet (503 met Retry-After): het plan is niet verstuurd (laptop)](portaal/zaak--plan-bezet--laptop.png)

#### Na een verloren antwoord een ander bestand (409): het vorige plan is ontvangen, dit nog niet (ADR-0046)

Telefoon:

![Eén eigen melding, Na een verloren antwoord een ander bestand (409): het vorige plan is ontvangen, dit nog niet (ADR-0046) (telefoon)](portaal/zaak--plan-vorige-al-ontvangen--telefoon.png)

Laptop:

![Eén eigen melding, Na een verloren antwoord een ander bestand (409): het vorige plan is ontvangen, dit nog niet (ADR-0046) (laptop)](portaal/zaak--plan-vorige-al-ontvangen--laptop.png)

#### Het plan kon niet worden verstuurd

Telefoon:

![Eén eigen melding, Het plan kon niet worden verstuurd (telefoon)](portaal/zaak--plan-fout--telefoon.png)

Laptop:

![Eén eigen melding, Het plan kon niet worden verstuurd (laptop)](portaal/zaak--plan-fout--laptop.png)

#### De gemeente sloot de zaak; een aanvraag kan nog, en dan gaat ze weer open (R-092 van wmo-aanvraag)

Telefoon:

![Eén eigen melding, De gemeente sloot de zaak; een aanvraag kan nog, en dan gaat ze weer open (R-092 van wmo-aanvraag) (telefoon)](portaal/zaak--gesloten--telefoon.png)

Laptop:

![Eén eigen melding, De gemeente sloot de zaak; een aanvraag kan nog, en dan gaat ze weer open (R-092 van wmo-aanvraag) (laptop)](portaal/zaak--gesloten--laptop.png)

#### De gemeente stuurde de aanvraag door: geen beslisdatum meer (R-091 van wmo-aanvraag)

Telefoon:

![Eén eigen melding, De gemeente stuurde de aanvraag door: geen beslisdatum meer (R-091 van wmo-aanvraag) (telefoon)](portaal/zaak--doorgestuurd--telefoon.png)

Laptop:

![Eén eigen melding, De gemeente stuurde de aanvraag door: geen beslisdatum meer (R-091 van wmo-aanvraag) (laptop)](portaal/zaak--doorgestuurd--laptop.png)

#### De melding wel, de documenten niet opgehaald

Telefoon:

![Eén eigen melding, De melding wel, de documenten niet opgehaald (telefoon)](portaal/zaak--documenten-fout--telefoon.png)

Laptop:

![Eén eigen melding, De melding wel, de documenten niet opgehaald (laptop)](portaal/zaak--documenten-fout--laptop.png)

#### De melding wel, de aanvraag niet opgehaald: niets over of aanvragen kan

Telefoon:

![Eén eigen melding, De melding wel, de aanvraag niet opgehaald: niets over of aanvragen kan (telefoon)](portaal/zaak--aanvraag-fout--telefoon.png)

Laptop:

![Eén eigen melding, De melding wel, de aanvraag niet opgehaald: niets over of aanvragen kan (laptop)](portaal/zaak--aanvraag-fout--laptop.png)

#### Niet gevonden, of niet van u (404)

Telefoon:

![Eén eigen melding, Niet gevonden, of niet van u (404) (telefoon)](portaal/zaak--niet-gevonden--telefoon.png)

Laptop:

![Eén eigen melding, Niet gevonden, of niet van u (404) (laptop)](portaal/zaak--niet-gevonden--laptop.png)

#### De melding kon niet worden opgehaald

Telefoon:

![Eén eigen melding, De melding kon niet worden opgehaald (telefoon)](portaal/zaak--fout--telefoon.png)

Laptop:

![Eén eigen melding, De melding kon niet worden opgehaald (laptop)](portaal/zaak--fout--laptop.png)

### Aanvraag doen

#### De voorziening kiezen, met de gegevens uit de BRP en de instemming met het portaal

Telefoon:

![Aanvraag doen, De voorziening kiezen, met de gegevens uit de BRP en de instemming met het portaal (telefoon)](portaal/aanvragen--formulier--telefoon.png)

Laptop:

![Aanvraag doen, De voorziening kiezen, met de gegevens uit de BRP en de instemming met het portaal (laptop)](portaal/aanvragen--formulier--laptop.png)

#### De inwoner stemde nog niet in met berichten via het portaal: hij kan dat hier alsnog doen

Telefoon:

![Aanvraag doen, De inwoner stemde nog niet in met berichten via het portaal: hij kan dat hier alsnog doen (telefoon)](portaal/aanvragen--zonder-instemming--telefoon.png)

Laptop:

![Aanvraag doen, De inwoner stemde nog niet in met berichten via het portaal: hij kan dat hier alsnog doen (laptop)](portaal/aanvragen--zonder-instemming--laptop.png)

#### De inwoner kruist aan dat hij berichten via Mijn Wmo wil ontvangen

Telefoon:

![Aanvraag doen, De inwoner kruist aan dat hij berichten via Mijn Wmo wil ontvangen (telefoon)](portaal/aanvragen--alsnog-instemmen--telefoon.png)

Laptop:

![Aanvraag doen, De inwoner kruist aan dat hij berichten via Mijn Wmo wil ontvangen (laptop)](portaal/aanvragen--alsnog-instemmen--laptop.png)

#### Bevestigen zonder keuze: een fout bij de groep

Telefoon:

![Aanvraag doen, Bevestigen zonder keuze: een fout bij de groep (telefoon)](portaal/aanvragen--zonder-keuze--telefoon.png)

Laptop:

![Aanvraag doen, Bevestigen zonder keuze: een fout bij de groep (laptop)](portaal/aanvragen--zonder-keuze--laptop.png)

#### De ontvangstbevestiging: wat is aangevraagd, wanneer, en de uiterste beslisdatum

Telefoon:

![Aanvraag doen, De ontvangstbevestiging: wat is aangevraagd, wanneer, en de uiterste beslisdatum (telefoon)](portaal/aanvragen--ontvangen--telefoon.png)

Laptop:

![Aanvraag doen, De ontvangstbevestiging: wat is aangevraagd, wanneer, en de uiterste beslisdatum (laptop)](portaal/aanvragen--ontvangen--laptop.png)

#### De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016)

Telefoon:

![Aanvraag doen, De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016) (telefoon)](portaal/aanvragen--nog-niet-mogelijk--telefoon.png)

Laptop:

![Aanvraag doen, De API weigert (422): aanvragen kan pas na het onderzoek of na zes weken (R-016) (laptop)](portaal/aanvragen--nog-niet-mogelijk--laptop.png)

#### De melding is even bezet (503 met Retry-After): de aanvraag is niet verstuurd

Telefoon:

![Aanvraag doen, De melding is even bezet (503 met Retry-After): de aanvraag is niet verstuurd (telefoon)](portaal/aanvragen--bezet--telefoon.png)

Laptop:

![Aanvraag doen, De melding is even bezet (503 met Retry-After): de aanvraag is niet verstuurd (laptop)](portaal/aanvragen--bezet--laptop.png)

#### De aanvraag kon niet worden verstuurd

Telefoon:

![Aanvraag doen, De aanvraag kon niet worden verstuurd (telefoon)](portaal/aanvragen--fout-bij-versturen--telefoon.png)

Laptop:

![Aanvraag doen, De aanvraag kon niet worden verstuurd (laptop)](portaal/aanvragen--fout-bij-versturen--laptop.png)

#### Er is al een aanvraag bij deze melding: geen formulier

Telefoon:

![Aanvraag doen, Er is al een aanvraag bij deze melding: geen formulier (telefoon)](portaal/aanvragen--al-aangevraagd--telefoon.png)

Laptop:

![Aanvraag doen, Er is al een aanvraag bij deze melding: geen formulier (laptop)](portaal/aanvragen--al-aangevraagd--laptop.png)

#### De gemeente stuurde de melding door: hier kan geen aanvraag meer (R-091)

Telefoon:

![Aanvraag doen, De gemeente stuurde de melding door: hier kan geen aanvraag meer (R-091) (telefoon)](portaal/aanvragen--doorgestuurd--telefoon.png)

Laptop:

![Aanvraag doen, De gemeente stuurde de melding door: hier kan geen aanvraag meer (R-091) (laptop)](portaal/aanvragen--doorgestuurd--laptop.png)

#### Niet gevonden, of niet van u (404)

Telefoon:

![Aanvraag doen, Niet gevonden, of niet van u (404) (telefoon)](portaal/aanvragen--niet-gevonden--telefoon.png)

Laptop:

![Aanvraag doen, Niet gevonden, of niet van u (404) (laptop)](portaal/aanvragen--niet-gevonden--laptop.png)

#### De aanvraag kon niet worden opgehaald

Telefoon:

![Aanvraag doen, De aanvraag kon niet worden opgehaald (telefoon)](portaal/aanvragen--fout--telefoon.png)

Laptop:

![Aanvraag doen, De aanvraag kon niet worden opgehaald (laptop)](portaal/aanvragen--fout--laptop.png)

### Verslag

#### Het verstrekte verslag, met een correctieverzoek

Telefoon:

![Verslag, Het verstrekte verslag, met een correctieverzoek (telefoon)](portaal/verslag--verstrekt--telefoon.png)

Laptop:

![Verslag, Het verstrekte verslag, met een correctieverzoek (laptop)](portaal/verslag--verstrekt--laptop.png)

#### De inwoner reageerde al: de laatste reactie staat erboven

Telefoon:

![Verslag, De inwoner reageerde al: de laatste reactie staat erboven (telefoon)](portaal/verslag--met-reactie--telefoon.png)

Laptop:

![Verslag, De inwoner reageerde al: de laatste reactie staat erboven (laptop)](portaal/verslag--met-reactie--laptop.png)

#### Gereageerd op de drie vragen

Telefoon:

![Verslag, Gereageerd op de drie vragen (telefoon)](portaal/verslag--reactie-opgeslagen--telefoon.png)

Laptop:

![Verslag, Gereageerd op de drie vragen (laptop)](portaal/verslag--reactie-opgeslagen--laptop.png)

#### Reageren zonder te zeggen of het verslag klopt

Telefoon:

![Verslag, Reageren zonder te zeggen of het verslag klopt (telefoon)](portaal/verslag--reactie-zonder-keuze--telefoon.png)

Laptop:

![Verslag, Reageren zonder te zeggen of het verslag klopt (laptop)](portaal/verslag--reactie-zonder-keuze--laptop.png)

#### Reageren terwijl de melding even bezet is (503 met Retry-After): niet opgeslagen

Telefoon:

![Verslag, Reageren terwijl de melding even bezet is (503 met Retry-After): niet opgeslagen (telefoon)](portaal/verslag--reactie-bezet--telefoon.png)

Laptop:

![Verslag, Reageren terwijl de melding even bezet is (503 met Retry-After): niet opgeslagen (laptop)](portaal/verslag--reactie-bezet--laptop.png)

#### De reactie kon niet worden opgeslagen

Telefoon:

![Verslag, De reactie kon niet worden opgeslagen (telefoon)](portaal/verslag--reactie-fout--telefoon.png)

Laptop:

![Verslag, De reactie kon niet worden opgeslagen (laptop)](portaal/verslag--reactie-fout--laptop.png)

#### Een correctie gevraagd: het nieuwe verzoek staat open in de lijst

Telefoon:

![Verslag, Een correctie gevraagd: het nieuwe verzoek staat open in de lijst (telefoon)](portaal/verslag--correctie-gevraagd--telefoon.png)

Laptop:

![Verslag, Een correctie gevraagd: het nieuwe verzoek staat open in de lijst (laptop)](portaal/verslag--correctie-gevraagd--laptop.png)

#### Een correctie vragen zonder tekst: een fout bij het veld

Telefoon:

![Verslag, Een correctie vragen zonder tekst: een fout bij het veld (telefoon)](portaal/verslag--correctie-leeg--telefoon.png)

Laptop:

![Verslag, Een correctie vragen zonder tekst: een fout bij het veld (laptop)](portaal/verslag--correctie-leeg--laptop.png)

#### Een correctie vragen terwijl de melding even bezet is (503 met Retry-After): niet verstuurd

Telefoon:

![Verslag, Een correctie vragen terwijl de melding even bezet is (503 met Retry-After): niet verstuurd (telefoon)](portaal/verslag--correctie-bezet--telefoon.png)

Laptop:

![Verslag, Een correctie vragen terwijl de melding even bezet is (503 met Retry-After): niet verstuurd (laptop)](portaal/verslag--correctie-bezet--laptop.png)

#### De gemeente deelde intussen versie 2 (409, GC-209): die staat er nu, en de tekst is er nog

Telefoon:

![Verslag, De gemeente deelde intussen versie 2 (409, GC-209): die staat er nu, en de tekst is er nog (telefoon)](portaal/verslag--correctie-verslag-veranderd--telefoon.png)

Laptop:

![Verslag, De gemeente deelde intussen versie 2 (409, GC-209): die staat er nu, en de tekst is er nog (laptop)](portaal/verslag--correctie-verslag-veranderd--laptop.png)

#### De eerste poging kwam aan, en daarna veranderde de inwoner de tekst (409, ADR-0046)

Telefoon:

![Verslag, De eerste poging kwam aan, en daarna veranderde de inwoner de tekst (409, ADR-0046) (telefoon)](portaal/verslag--correctie-al-ontvangen--telefoon.png)

Laptop:

![Verslag, De eerste poging kwam aan, en daarna veranderde de inwoner de tekst (409, ADR-0046) (laptop)](portaal/verslag--correctie-al-ontvangen--laptop.png)

#### Het correctieverzoek kon niet worden verstuurd

Telefoon:

![Verslag, Het correctieverzoek kon niet worden verstuurd (telefoon)](portaal/verslag--correctie-fout--telefoon.png)

Laptop:

![Verslag, Het correctieverzoek kon niet worden verstuurd (laptop)](portaal/verslag--correctie-fout--laptop.png)

#### Nog geen verstrekt verslag, of niet van u (404)

Telefoon:

![Verslag, Nog geen verstrekt verslag, of niet van u (404) (telefoon)](portaal/verslag--niet-gevonden--telefoon.png)

Laptop:

![Verslag, Nog geen verstrekt verslag, of niet van u (404) (laptop)](portaal/verslag--niet-gevonden--laptop.png)

#### Het verslag kon niet worden opgehaald

Telefoon:

![Verslag, Het verslag kon niet worden opgehaald (telefoon)](portaal/verslag--fout--telefoon.png)

Laptop:

![Verslag, Het verslag kon niet worden opgehaald (laptop)](portaal/verslag--fout--laptop.png)

### Correctieverzoek

#### Nog open: de consulent bekijkt het verzoek

Telefoon:

![Correctieverzoek, Nog open: de consulent bekijkt het verzoek (telefoon)](portaal/correctie--open--telefoon.png)

Laptop:

![Correctieverzoek, Nog open: de consulent bekijkt het verzoek (laptop)](portaal/correctie--open--laptop.png)

#### Verwerkt: het verslag is aangepast, in versie 2

Telefoon:

![Correctieverzoek, Verwerkt: het verslag is aangepast, in versie 2 (telefoon)](portaal/correctie--verwerkt--telefoon.png)

Laptop:

![Correctieverzoek, Verwerkt: het verslag is aangepast, in versie 2 (laptop)](portaal/correctie--verwerkt--laptop.png)

#### Niet overgenomen, met de uitleg van de consulent

Telefoon:

![Correctieverzoek, Niet overgenomen, met de uitleg van de consulent (telefoon)](portaal/correctie--niet-overgenomen--telefoon.png)

Laptop:

![Correctieverzoek, Niet overgenomen, met de uitleg van de consulent (laptop)](portaal/correctie--niet-overgenomen--laptop.png)

#### Niet gevonden, of niet van u (404)

Telefoon:

![Correctieverzoek, Niet gevonden, of niet van u (404) (telefoon)](portaal/correctie--niet-gevonden--telefoon.png)

Laptop:

![Correctieverzoek, Niet gevonden, of niet van u (404) (laptop)](portaal/correctie--niet-gevonden--laptop.png)

#### Het correctieverzoek kon niet worden opgehaald

Telefoon:

![Correctieverzoek, Het correctieverzoek kon niet worden opgehaald (telefoon)](portaal/correctie--fout--telefoon.png)

Laptop:

![Correctieverzoek, Het correctieverzoek kon niet worden opgehaald (laptop)](portaal/correctie--fout--laptop.png)

### Berichten

#### Eén bericht, met een e-mailadres voor de kennisgeving

Telefoon:

![Berichten, Eén bericht, met een e-mailadres voor de kennisgeving (telefoon)](portaal/berichten--een-bericht--telefoon.png)

Laptop:

![Berichten, Eén bericht, met een e-mailadres voor de kennisgeving (laptop)](portaal/berichten--een-bericht--laptop.png)

#### Met een bericht bij elke verstrekte versie van het verslag (R-014)

Telefoon:

![Berichten, Met een bericht bij elke verstrekte versie van het verslag (R-014) (telefoon)](portaal/berichten--met-verslag--telefoon.png)

Laptop:

![Berichten, Met een bericht bij elke verstrekte versie van het verslag (R-014) (laptop)](portaal/berichten--met-verslag--laptop.png)

#### De gemeente stuurde een melding door en sloot een zaak: van beide een bericht (R-091 en R-092 van wmo-aanvraag)

Telefoon:

![Berichten, De gemeente stuurde een melding door en sloot een zaak: van beide een bericht (R-091 en R-092 van wmo-aanvraag) (telefoon)](portaal/berichten--met-einde--telefoon.png)

Laptop:

![Berichten, De gemeente stuurde een melding door en sloot een zaak: van beide een bericht (R-091 en R-092 van wmo-aanvraag) (laptop)](portaal/berichten--met-einde--laptop.png)

#### Hetzelfde bij jeugdhulp, zonder naam van het kind (R-095 en R-096 van jeugd)

Telefoon:

![Berichten, Hetzelfde bij jeugdhulp, zonder naam van het kind (R-095 en R-096 van jeugd) (telefoon)](portaal/berichten--met-jeugdeinde--telefoon.png)

Laptop:

![Berichten, Hetzelfde bij jeugdhulp, zonder naam van het kind (R-095 en R-096 van jeugd) (laptop)](portaal/berichten--met-jeugdeinde--laptop.png)

#### Berichten van de Wmo en van Jeugd in één lijst, zonder naam van het kind

Telefoon:

![Berichten, Berichten van de Wmo en van Jeugd in één lijst, zonder naam van het kind (telefoon)](portaal/berichten--twee-domeinen--telefoon.png)

Laptop:

![Berichten, Berichten van de Wmo en van Jeugd in één lijst, zonder naam van het kind (laptop)](portaal/berichten--twee-domeinen--laptop.png)

#### Ook berichten over bijzondere bijstand (R-060, R-063 en R-068 van inkomen)

Telefoon:

![Berichten, Ook berichten over bijzondere bijstand (R-060, R-063 en R-068 van inkomen) (telefoon)](portaal/berichten--drie-domeinen--telefoon.png)

Laptop:

![Berichten, Ook berichten over bijzondere bijstand (R-060, R-063 en R-068 van inkomen) (laptop)](portaal/berichten--drie-domeinen--laptop.png)

#### Nog geen berichten

Telefoon:

![Berichten, Nog geen berichten (telefoon)](portaal/berichten--geen-berichten--telefoon.png)

Laptop:

![Berichten, Nog geen berichten (laptop)](portaal/berichten--geen-berichten--laptop.png)

#### Nog geen melding of aanvraag: waar en wanneer het e-mailadres gevraagd wordt

Telefoon:

![Berichten, Nog geen melding of aanvraag: waar en wanneer het e-mailadres gevraagd wordt (telefoon)](portaal/berichten--nog-geen-zaak--telefoon.png)

Laptop:

![Berichten, Nog geen melding of aanvraag: waar en wanneer het e-mailadres gevraagd wordt (laptop)](portaal/berichten--nog-geen-zaak--laptop.png)

#### Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (KG9)

Telefoon:

![Berichten, Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (KG9) (telefoon)](portaal/berichten--na-herstel--telefoon.png)

Laptop:

![Berichten, Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (KG9) (laptop)](portaal/berichten--na-herstel--laptop.png)

#### De keuze voor e-mail opgeslagen

Telefoon:

![Berichten, De keuze voor e-mail opgeslagen (telefoon)](portaal/berichten--voorkeur-opgeslagen--telefoon.png)

Laptop:

![Berichten, De keuze voor e-mail opgeslagen (laptop)](portaal/berichten--voorkeur-opgeslagen--laptop.png)

#### De API weigert het e-mailadres (422): een fout bij het veld

Telefoon:

![Berichten, De API weigert het e-mailadres (422): een fout bij het veld (telefoon)](portaal/berichten--adres-geweigerd--telefoon.png)

Laptop:

![Berichten, De API weigert het e-mailadres (422): een fout bij het veld (laptop)](portaal/berichten--adres-geweigerd--laptop.png)

#### De keuze voor e-mail kon niet worden opgeslagen

Telefoon:

![Berichten, De keuze voor e-mail kon niet worden opgeslagen (telefoon)](portaal/berichten--opslaan-fout--telefoon.png)

Laptop:

![Berichten, De keuze voor e-mail kon niet worden opgeslagen (laptop)](portaal/berichten--opslaan-fout--laptop.png)

#### De berichten wel, de keuze voor e-mail niet opgehaald

Telefoon:

![Berichten, De berichten wel, de keuze voor e-mail niet opgehaald (telefoon)](portaal/berichten--voorkeur-fout--telefoon.png)

Laptop:

![Berichten, De berichten wel, de keuze voor e-mail niet opgehaald (laptop)](portaal/berichten--voorkeur-fout--laptop.png)

#### De berichten konden niet worden opgehaald

Telefoon:

![Berichten, De berichten konden niet worden opgehaald (telefoon)](portaal/berichten--berichten-fout--telefoon.png)

Laptop:

![Berichten, De berichten konden niet worden opgehaald (laptop)](portaal/berichten--berichten-fout--laptop.png)

### Bericht

#### De ontvangstbevestiging als bericht

Telefoon:

![Bericht, De ontvangstbevestiging als bericht (telefoon)](portaal/bericht--ontvangstbevestiging--telefoon.png)

Laptop:

![Bericht, De ontvangstbevestiging als bericht (laptop)](portaal/bericht--ontvangstbevestiging--laptop.png)

#### Het verslag van het onderzoek staat klaar (versie 1)

Telefoon:

![Bericht, Het verslag van het onderzoek staat klaar (versie 1) (telefoon)](portaal/bericht--verslag--telefoon.png)

Laptop:

![Bericht, Het verslag van het onderzoek staat klaar (versie 1) (laptop)](portaal/bericht--verslag--laptop.png)

#### Het bericht bij versie 1, terwijl er intussen een nieuwere versie is

Telefoon:

![Bericht, Het bericht bij versie 1, terwijl er intussen een nieuwere versie is (telefoon)](portaal/bericht--verslag-nieuwere-versie--telefoon.png)

Laptop:

![Bericht, Het bericht bij versie 1, terwijl er intussen een nieuwere versie is (laptop)](portaal/bericht--verslag-nieuwere-versie--laptop.png)

#### Er is een nieuwe versie van het verslag, na een verzoek om correctie (versie 2)

Telefoon:

![Bericht, Er is een nieuwe versie van het verslag, na een verzoek om correctie (versie 2) (telefoon)](portaal/bericht--verslag-nieuwe-versie--telefoon.png)

Laptop:

![Bericht, Er is een nieuwe versie van het verslag, na een verzoek om correctie (versie 2) (laptop)](portaal/bericht--verslag-nieuwe-versie--laptop.png)

#### De ontvangstbevestiging van de aanvraag, met de uiterste beslisdatum (R-025)

Telefoon:

![Bericht, De ontvangstbevestiging van de aanvraag, met de uiterste beslisdatum (R-025) (telefoon)](portaal/bericht--ontvangstbevestiging-aanvraag--telefoon.png)

Laptop:

![Bericht, De ontvangstbevestiging van de aanvraag, met de uiterste beslisdatum (R-025) (laptop)](portaal/bericht--ontvangstbevestiging-aanvraag--laptop.png)

#### De beschikking: het besluit, de motivering, bezwaar en namens wie (R-030)

Telefoon:

![Bericht, De beschikking: het besluit, de motivering, bezwaar en namens wie (R-030) (telefoon)](portaal/bericht--beschikking--telefoon.png)

Laptop:

![Bericht, De beschikking: het besluit, de motivering, bezwaar en namens wie (R-030) (laptop)](portaal/bericht--beschikking--laptop.png)

#### De beschikking bij een afwijzing: de gronden met hun artikel en wat de gemeente vroeg (R-088)

Telefoon:

![Bericht, De beschikking bij een afwijzing: de gronden met hun artikel en wat de gemeente vroeg (R-088) (telefoon)](portaal/bericht--afwijzing--telefoon.png)

Laptop:

![Bericht, De beschikking bij een afwijzing: de gronden met hun artikel en wat de gemeente vroeg (R-088) (laptop)](portaal/bericht--afwijzing--laptop.png)

#### De inwoner kan reageren voordat de gemeente afwijst (R-089)

Telefoon:

![Bericht, De inwoner kan reageren voordat de gemeente afwijst (R-089) (telefoon)](portaal/bericht--reactie-gevraagd--telefoon.png)

Laptop:

![Bericht, De inwoner kan reageren voordat de gemeente afwijst (R-089) (laptop)](portaal/bericht--reactie-gevraagd--laptop.png)

#### De gemeente vraagt om wat er bij de aanvraag ontbreekt; zolang staat de termijn stil (R-090)

Telefoon:

![Bericht, De gemeente vraagt om wat er bij de aanvraag ontbreekt; zolang staat de termijn stil (R-090) (telefoon)](portaal/bericht--aanvulling-gevraagd--telefoon.png)

Laptop:

![Bericht, De gemeente vraagt om wat er bij de aanvraag ontbreekt; zolang staat de termijn stil (R-090) (laptop)](portaal/bericht--aanvulling-gevraagd--laptop.png)

#### De gemeente behandelt de aanvraag niet: wat er ontbreekt, en waar een nieuwe begint (R-090)

Telefoon:

![Bericht, De gemeente behandelt de aanvraag niet: wat er ontbreekt, en waar een nieuwe begint (R-090) (telefoon)](portaal/bericht--niet-behandeld--telefoon.png)

Laptop:

![Bericht, De gemeente behandelt de aanvraag niet: wat er ontbreekt, en waar een nieuwe begint (R-090) (laptop)](portaal/bericht--niet-behandeld--laptop.png)

#### De gemeente stuurde de melding door: naar wie en waarom (R-091)

Telefoon:

![Bericht, De gemeente stuurde de melding door: naar wie en waarom (R-091) (telefoon)](portaal/bericht--doorgestuurd--telefoon.png)

Laptop:

![Bericht, De gemeente stuurde de melding door: naar wie en waarom (R-091) (laptop)](portaal/bericht--doorgestuurd--laptop.png)

#### De gemeente sloot de zaak zonder besluit: waarom, en wat er nog kan (R-092)

Telefoon:

![Bericht, De gemeente sloot de zaak zonder besluit: waarom, en wat er nog kan (R-092) (telefoon)](portaal/bericht--zaak-gesloten--telefoon.png)

Laptop:

![Bericht, De gemeente sloot de zaak zonder besluit: waarom, en wat er nog kan (R-092) (laptop)](portaal/bericht--zaak-gesloten--laptop.png)

#### De bevestiging dat de aanvraag is ingetrokken (R-048)

Telefoon:

![Bericht, De bevestiging dat de aanvraag is ingetrokken (R-048) (telefoon)](portaal/bericht--aanvraag-ingetrokken--telefoon.png)

Laptop:

![Bericht, De bevestiging dat de aanvraag is ingetrokken (R-048) (laptop)](portaal/bericht--aanvraag-ingetrokken--laptop.png)

#### De ontvangstbevestiging van een aanvraag voor jeugdhulp (R-037 van jeugd)

Telefoon:

![Bericht, De ontvangstbevestiging van een aanvraag voor jeugdhulp (R-037 van jeugd) (telefoon)](portaal/bericht--jeugd-ontvangstbevestiging--telefoon.png)

Laptop:

![Bericht, De ontvangstbevestiging van een aanvraag voor jeugdhulp (R-037 van jeugd) (laptop)](portaal/bericht--jeugd-ontvangstbevestiging--laptop.png)

#### Het besluit op een aanvraag voor jeugdhulp, met voor wie, de aanbieder en bezwaar (R-043 van jeugd)

Telefoon:

![Bericht, Het besluit op een aanvraag voor jeugdhulp, met voor wie, de aanbieder en bezwaar (R-043 van jeugd) (telefoon)](portaal/bericht--jeugd-besluit--telefoon.png)

Laptop:

![Bericht, Het besluit op een aanvraag voor jeugdhulp, met voor wie, de aanbieder en bezwaar (R-043 van jeugd) (laptop)](portaal/bericht--jeugd-besluit--laptop.png)

#### Een afwijzing: de gronden, ook met het artikel uit de verordening (R-093 van jeugd)

Telefoon:

![Bericht, Een afwijzing: de gronden, ook met het artikel uit de verordening (R-093 van jeugd) (telefoon)](portaal/bericht--jeugd-afwijzing--telefoon.png)

Laptop:

![Bericht, Een afwijzing: de gronden, ook met het artikel uit de verordening (R-093 van jeugd) (laptop)](portaal/bericht--jeugd-afwijzing--laptop.png)

#### De ouder kan reageren voordat de gemeente afwijst (R-094 van jeugd)

Telefoon:

![Bericht, De ouder kan reageren voordat de gemeente afwijst (R-094 van jeugd) (telefoon)](portaal/bericht--jeugd-reactie-gevraagd--telefoon.png)

Laptop:

![Bericht, De ouder kan reageren voordat de gemeente afwijst (R-094 van jeugd) (laptop)](portaal/bericht--jeugd-reactie-gevraagd--laptop.png)

#### De gemeente vraagt de ouder om wat er bij de aanvraag ontbreekt (R-094 van jeugd)

Telefoon:

![Bericht, De gemeente vraagt de ouder om wat er bij de aanvraag ontbreekt (R-094 van jeugd) (telefoon)](portaal/bericht--jeugd-aanvulling-gevraagd--telefoon.png)

Laptop:

![Bericht, De gemeente vraagt de ouder om wat er bij de aanvraag ontbreekt (R-094 van jeugd) (laptop)](portaal/bericht--jeugd-aanvulling-gevraagd--laptop.png)

#### De gemeente behandelt de aanvraag voor jeugdhulp niet (R-094 van jeugd)

Telefoon:

![Bericht, De gemeente behandelt de aanvraag voor jeugdhulp niet (R-094 van jeugd) (telefoon)](portaal/bericht--jeugd-niet-behandeld--telefoon.png)

Laptop:

![Bericht, De gemeente behandelt de aanvraag voor jeugdhulp niet (R-094 van jeugd) (laptop)](portaal/bericht--jeugd-niet-behandeld--laptop.png)

#### De bevestiging dat de aanvraag voor jeugdhulp is ingetrokken (R-049 van jeugd)

Telefoon:

![Bericht, De bevestiging dat de aanvraag voor jeugdhulp is ingetrokken (R-049 van jeugd) (telefoon)](portaal/bericht--jeugd-aanvraag-ingetrokken--telefoon.png)

Laptop:

![Bericht, De bevestiging dat de aanvraag voor jeugdhulp is ingetrokken (R-049 van jeugd) (laptop)](portaal/bericht--jeugd-aanvraag-ingetrokken--laptop.png)

#### De gemeente stuurde de aanvraag voor jeugdhulp door: naar wie en waarom (R-095 van jeugd)

Telefoon:

![Bericht, De gemeente stuurde de aanvraag voor jeugdhulp door: naar wie en waarom (R-095 van jeugd) (telefoon)](portaal/bericht--jeugd-doorgestuurd--telefoon.png)

Laptop:

![Bericht, De gemeente stuurde de aanvraag voor jeugdhulp door: naar wie en waarom (R-095 van jeugd) (laptop)](portaal/bericht--jeugd-doorgestuurd--laptop.png)

#### De gemeente sloot de zaak als dubbel, met het nummer van de andere zaak (R-096 van jeugd)

Telefoon:

![Bericht, De gemeente sloot de zaak als dubbel, met het nummer van de andere zaak (R-096 van jeugd) (telefoon)](portaal/bericht--jeugd-zaak-gesloten--telefoon.png)

Laptop:

![Bericht, De gemeente sloot de zaak als dubbel, met het nummer van de andere zaak (R-096 van jeugd) (laptop)](portaal/bericht--jeugd-zaak-gesloten--laptop.png)

#### Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in

Telefoon:

![Bericht, Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (telefoon)](portaal/bericht--voorkeur-opnieuw-instellen--telefoon.png)

Laptop:

![Bericht, Na een herstel uit een back-up: stel uw keuze voor e-mail opnieuw in (laptop)](portaal/bericht--voorkeur-opnieuw-instellen--laptop.png)

#### De ontvangstbevestiging van een aanvraag voor bijzondere bijstand (R-060 van inkomen)

Telefoon:

![Bericht, De ontvangstbevestiging van een aanvraag voor bijzondere bijstand (R-060 van inkomen) (telefoon)](portaal/bericht--bijstand-ontvangstbevestiging--telefoon.png)

Laptop:

![Bericht, De ontvangstbevestiging van een aanvraag voor bijzondere bijstand (R-060 van inkomen) (laptop)](portaal/bericht--bijstand-ontvangstbevestiging--laptop.png)

#### De gemeente vraagt om stukken voor een aanvraag voor bijzondere bijstand (R-063 van inkomen)

Telefoon:

![Bericht, De gemeente vraagt om stukken voor een aanvraag voor bijzondere bijstand (R-063 van inkomen) (telefoon)](portaal/bericht--bijstand-aanvulling-gevraagd--telefoon.png)

Laptop:

![Bericht, De gemeente vraagt om stukken voor een aanvraag voor bijzondere bijstand (R-063 van inkomen) (laptop)](portaal/bericht--bijstand-aanvulling-gevraagd--laptop.png)

#### Het besluit over bijzondere bijstand, met de berekening (R-068 van inkomen)

Telefoon:

![Bericht, Het besluit over bijzondere bijstand, met de berekening (R-068 van inkomen) (telefoon)](portaal/bericht--bijstand-besluit--telefoon.png)

Laptop:

![Bericht, Het besluit over bijzondere bijstand, met de berekening (R-068 van inkomen) (laptop)](portaal/bericht--bijstand-besluit--laptop.png)

#### Niet gevonden, of niet van u (404)

Telefoon:

![Bericht, Niet gevonden, of niet van u (404) (telefoon)](portaal/bericht--niet-gevonden--telefoon.png)

Laptop:

![Bericht, Niet gevonden, of niet van u (404) (laptop)](portaal/bericht--niet-gevonden--laptop.png)

#### Het bericht kon niet worden opgehaald

Telefoon:

![Bericht, Het bericht kon niet worden opgehaald (telefoon)](portaal/bericht--fout--telefoon.png)

Laptop:

![Bericht, Het bericht kon niet worden opgehaald (laptop)](portaal/bericht--fout--laptop.png)

### Bijzondere bijstand aanvragen

#### Met wie de inwoner woont, het inkomen van vorige maand, het vermogen en het rekeningnummer

Telefoon:

![Bijzondere bijstand aanvragen, Met wie de inwoner woont, het inkomen van vorige maand, het vermogen en het rekeningnummer (telefoon)](portaal/bijstand-aanvragen--formulier--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Met wie de inwoner woont, het inkomen van vorige maand, het vermogen en het rekeningnummer (laptop)](portaal/bijstand-aanvragen--formulier--laptop.png)

#### Alleen als het vermogen boven de grens ligt, vraagt het formulier hoe hoog het is; en het e-mailadres

Telefoon:

![Bijzondere bijstand aanvragen, Alleen als het vermogen boven de grens ligt, vraagt het formulier hoe hoog het is; en het e-mailadres (telefoon)](portaal/bijstand-aanvragen--meer-vermogen--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Alleen als het vermogen boven de grens ligt, vraagt het formulier hoe hoog het is; en het e-mailadres (laptop)](portaal/bijstand-aanvragen--meer-vermogen--laptop.png)

#### Versturen zonder antwoorden: een fout bij elk veld

Telefoon:

![Bijzondere bijstand aanvragen, Versturen zonder antwoorden: een fout bij elk veld (telefoon)](portaal/bijstand-aanvragen--niet-ingevuld--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Versturen zonder antwoorden: een fout bij elk veld (laptop)](portaal/bijstand-aanvragen--niet-ingevuld--laptop.png)

#### De ontvangstbevestiging met de uiterste beslisdatum, en het besluit van de Raad toevoegen

Telefoon:

![Bijzondere bijstand aanvragen, De ontvangstbevestiging met de uiterste beslisdatum, en het besluit van de Raad toevoegen (telefoon)](portaal/bijstand-aanvragen--ontvangen--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De ontvangstbevestiging met de uiterste beslisdatum, en het besluit van de Raad toevoegen (laptop)](portaal/bijstand-aanvragen--ontvangen--laptop.png)

#### Past de aanvraag niet in de route: een medewerker behandelt haar, zonder de reden (R-062)

Telefoon:

![Bijzondere bijstand aanvragen, Past de aanvraag niet in de route: een medewerker behandelt haar, zonder de reden (R-062) (telefoon)](portaal/bijstand-aanvragen--ontvangen-bij-medewerker--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Past de aanvraag niet in de route: een medewerker behandelt haar, zonder de reden (R-062) (laptop)](portaal/bijstand-aanvragen--ontvangen-bij-medewerker--laptop.png)

#### De aanvraag is ontvangen, maar het e-mailadres kon niet worden opgeslagen

Telefoon:

![Bijzondere bijstand aanvragen, De aanvraag is ontvangen, maar het e-mailadres kon niet worden opgeslagen (telefoon)](portaal/bijstand-aanvragen--emailadres-niet-opgeslagen--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De aanvraag is ontvangen, maar het e-mailadres kon niet worden opgeslagen (laptop)](portaal/bijstand-aanvragen--emailadres-niet-opgeslagen--laptop.png)

#### Er begon een nieuwe maand terwijl het scherm openstond: de vraag over het inkomen opnieuw

Telefoon:

![Bijzondere bijstand aanvragen, Er begon een nieuwe maand terwijl het scherm openstond: de vraag over het inkomen opnieuw (telefoon)](portaal/bijstand-aanvragen--vraag-veranderd--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Er begon een nieuwe maand terwijl het scherm openstond: de vraag over het inkomen opnieuw (laptop)](portaal/bijstand-aanvragen--vraag-veranderd--laptop.png)

#### De API weigert het rekeningnummer (422): een fout bij het veld

Telefoon:

![Bijzondere bijstand aanvragen, De API weigert het rekeningnummer (422): een fout bij het veld (telefoon)](portaal/bijstand-aanvragen--rekeningnummer-geweigerd--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De API weigert het rekeningnummer (422): een fout bij het veld (laptop)](portaal/bijstand-aanvragen--rekeningnummer-geweigerd--laptop.png)

#### De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan

Telefoon:

![Bijzondere bijstand aanvragen, De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan (telefoon)](portaal/bijstand-aanvragen--fout-bij-versturen--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan (laptop)](portaal/bijstand-aanvragen--fout-bij-versturen--laptop.png)

#### De eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046)

Telefoon:

![Bijzondere bijstand aanvragen, De eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046) (telefoon)](portaal/bijstand-aanvragen--al-ontvangen--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409, ADR-0046) (laptop)](portaal/bijstand-aanvragen--al-ontvangen--laptop.png)

#### De gemeente neemt nu geen aanvragen via het portaal aan: geen formulier

Telefoon:

![Bijzondere bijstand aanvragen, De gemeente neemt nu geen aanvragen via het portaal aan: geen formulier (telefoon)](portaal/bijstand-aanvragen--niet-mogelijk--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, De gemeente neemt nu geen aanvragen via het portaal aan: geen formulier (laptop)](portaal/bijstand-aanvragen--niet-mogelijk--laptop.png)

#### Het formulier kon niet worden opgehaald

Telefoon:

![Bijzondere bijstand aanvragen, Het formulier kon niet worden opgehaald (telefoon)](portaal/bijstand-aanvragen--fout--telefoon.png)

Laptop:

![Bijzondere bijstand aanvragen, Het formulier kon niet worden opgehaald (laptop)](portaal/bijstand-aanvragen--fout--laptop.png)

### Aanvraag voor bijzondere bijstand

#### De datums, wat er nu gebeurt en wat de inwoner invulde; het besluit van de Raad is er nog niet

Telefoon:

![Aanvraag voor bijzondere bijstand, De datums, wat er nu gebeurt en wat de inwoner invulde; het besluit van de Raad is er nog niet (telefoon)](portaal/bijstandsaanvraag--aanvraag--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De datums, wat er nu gebeurt en wat de inwoner invulde; het besluit van de Raad is er nog niet (laptop)](portaal/bijstandsaanvraag--aanvraag--laptop.png)

#### Het besluit van de Raad is ontvangen; een ander bestand kan nog

Telefoon:

![Aanvraag voor bijzondere bijstand, Het besluit van de Raad is ontvangen; een ander bestand kan nog (telefoon)](portaal/bijstandsaanvraag--met-besluit-van-de-raad--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Het besluit van de Raad is ontvangen; een ander bestand kan nog (laptop)](portaal/bijstandsaanvraag--met-besluit-van-de-raad--laptop.png)

#### Buiten de route en zonder berichten via het portaal: een medewerker behandelt haar (R-062)

Telefoon:

![Aanvraag voor bijzondere bijstand, Buiten de route en zonder berichten via het portaal: een medewerker behandelt haar (R-062) (telefoon)](portaal/bijstandsaanvraag--bij-medewerker--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Buiten de route en zonder berichten via het portaal: een medewerker behandelt haar (R-062) (laptop)](portaal/bijstandsaanvraag--bij-medewerker--laptop.png)

#### De gemeente vroeg om twee stukken en wacht: de laatste dag om te beslissen is nog niet bekend (R-063)

Telefoon:

![Aanvraag voor bijzondere bijstand, De gemeente vroeg om twee stukken en wacht: de laatste dag om te beslissen is nog niet bekend (R-063) (telefoon)](portaal/bijstandsaanvraag--stukken-gevraagd--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De gemeente vroeg om twee stukken en wacht: de laatste dag om te beslissen is nog niet bekend (R-063) (laptop)](portaal/bijstandsaanvraag--stukken-gevraagd--laptop.png)

#### Alles waar de gemeente om vroeg is binnen, en de dagen van het wachten zitten in de termijn (R-061)

Telefoon:

![Aanvraag voor bijzondere bijstand, Alles waar de gemeente om vroeg is binnen, en de dagen van het wachten zitten in de termijn (R-061) (telefoon)](portaal/bijstandsaanvraag--stukken-ontvangen--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Alles waar de gemeente om vroeg is binnen, en de dagen van het wachten zitten in de termijn (R-061) (laptop)](portaal/bijstandsaanvraag--stukken-ontvangen--laptop.png)

#### De inwoner heeft het besluit van de Raad net verstuurd

Telefoon:

![Aanvraag voor bijzondere bijstand, De inwoner heeft het besluit van de Raad net verstuurd (telefoon)](portaal/bijstandsaanvraag--besluit-verstuurd--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De inwoner heeft het besluit van de Raad net verstuurd (laptop)](portaal/bijstandsaanvraag--besluit-verstuurd--laptop.png)

#### Versturen zonder bestand: een fout bij het veld

Telefoon:

![Aanvraag voor bijzondere bijstand, Versturen zonder bestand: een fout bij het veld (telefoon)](portaal/bijstandsaanvraag--geen-bestand-gekozen--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Versturen zonder bestand: een fout bij het veld (laptop)](portaal/bijstandsaanvraag--geen-bestand-gekozen--laptop.png)

#### Het bestand kon niet worden verstuurd

Telefoon:

![Aanvraag voor bijzondere bijstand, Het bestand kon niet worden verstuurd (telefoon)](portaal/bijstandsaanvraag--besluit-niet-verstuurd--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Het bestand kon niet worden verstuurd (laptop)](portaal/bijstandsaanvraag--besluit-niet-verstuurd--laptop.png)

#### De inwoner koos niet voor het portaal, en kan dat nog doen tot het besluit is vastgesteld (R-060)

Telefoon:

![Aanvraag voor bijzondere bijstand, De inwoner koos niet voor het portaal, en kan dat nog doen tot het besluit is vastgesteld (R-060) (telefoon)](portaal/bijstandsaanvraag--zonder-portaal--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De inwoner koos niet voor het portaal, en kan dat nog doen tot het besluit is vastgesteld (R-060) (laptop)](portaal/bijstandsaanvraag--zonder-portaal--laptop.png)

#### Een aanvraag op papier die bijna niets zei: wat er niet in stond, en wat de gemeente nog moet weten (R-097, V-I39)

Telefoon:

![Aanvraag voor bijzondere bijstand, Een aanvraag op papier die bijna niets zei: wat er niet in stond, en wat de gemeente nog moet weten (R-097, V-I39) (telefoon)](portaal/bijstandsaanvraag--op-papier--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Een aanvraag op papier die bijna niets zei: wat er niet in stond, en wat de gemeente nog moet weten (R-097, V-I39) (laptop)](portaal/bijstandsaanvraag--op-papier--laptop.png)

#### Het besluit is bekendgemaakt: het bedrag, de berekening en hoe bezwaar kan (R-068)

Telefoon:

![Aanvraag voor bijzondere bijstand, Het besluit is bekendgemaakt: het bedrag, de berekening en hoe bezwaar kan (R-068) (telefoon)](portaal/bijstandsaanvraag--toegekend--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Het besluit is bekendgemaakt: het bedrag, de berekening en hoe bezwaar kan (R-068) (laptop)](portaal/bijstandsaanvraag--toegekend--laptop.png)

#### Na de toekenning kwam er een bewijs dat de inwoner geld terugkreeg; een volgend stuk kan ook (V-I34)

Telefoon:

![Aanvraag voor bijzondere bijstand, Na de toekenning kwam er een bewijs dat de inwoner geld terugkreeg; een volgend stuk kan ook (V-I34) (telefoon)](portaal/bijstandsaanvraag--stuk-na-het-besluit--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Na de toekenning kwam er een bewijs dat de inwoner geld terugkreeg; een volgend stuk kan ook (V-I34) (laptop)](portaal/bijstandsaanvraag--stuk-na-het-besluit--laptop.png)

#### Een afwijzing die per post kwam, ook hier te lezen (R-068)

Telefoon:

![Aanvraag voor bijzondere bijstand, Een afwijzing die per post kwam, ook hier te lezen (R-068) (telefoon)](portaal/bijstandsaanvraag--afgewezen-per-post--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Een afwijzing die per post kwam, ook hier te lezen (R-068) (laptop)](portaal/bijstandsaanvraag--afgewezen-per-post--laptop.png)

#### De dag van verzending klopte niet: de nieuwe laatste dag voor bezwaar, en wat er eerst stond (V-I33)

Telefoon:

![Aanvraag voor bijzondere bijstand, De dag van verzending klopte niet: de nieuwe laatste dag voor bezwaar, en wat er eerst stond (V-I33) (telefoon)](portaal/bijstandsaanvraag--verzenddag-verbeterd--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De dag van verzending klopte niet: de nieuwe laatste dag voor bezwaar, en wat er eerst stond (V-I33) (laptop)](portaal/bijstandsaanvraag--verzenddag-verbeterd--laptop.png)

#### Geen eigen aanvraag, of een die niet bestaat: geen onderscheid (R-072)

Telefoon:

![Aanvraag voor bijzondere bijstand, Geen eigen aanvraag, of een die niet bestaat: geen onderscheid (R-072) (telefoon)](portaal/bijstandsaanvraag--niet-gevonden--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, Geen eigen aanvraag, of een die niet bestaat: geen onderscheid (R-072) (laptop)](portaal/bijstandsaanvraag--niet-gevonden--laptop.png)

#### De aanvraag kon niet worden opgehaald

Telefoon:

![Aanvraag voor bijzondere bijstand, De aanvraag kon niet worden opgehaald (telefoon)](portaal/bijstandsaanvraag--fout--telefoon.png)

Laptop:

![Aanvraag voor bijzondere bijstand, De aanvraag kon niet worden opgehaald (laptop)](portaal/bijstandsaanvraag--fout--laptop.png)

### Wie zag mijn gegevens

#### Per dag: consulent, teamleider en automatisch, bij een melding en zonder

Telefoon:

![Wie zag mijn gegevens, Per dag: consulent, teamleider en automatisch, bij een melding en zonder (telefoon)](portaal/raadplegingen--gevuld--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Per dag: consulent, teamleider en automatisch, bij een melding en zonder (laptop)](portaal/raadplegingen--gevuld--laptop.png)

#### Na een besluit: wie het voorbereidde, controleerde en nam, zonder naam (R-029, R-030)

Telefoon:

![Wie zag mijn gegevens, Na een besluit: wie het voorbereidde, controleerde en nam, zonder naam (R-029, R-030) (telefoon)](portaal/raadplegingen--met-besluit--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Na een besluit: wie het voorbereidde, controleerde en nam, zonder naam (R-029, R-030) (laptop)](portaal/raadplegingen--met-besluit--laptop.png)

#### Na het bekendmaken: de gegevens gingen automatisch naar de aanbieder, met diens naam (R-031)

Telefoon:

![Wie zag mijn gegevens, Na het bekendmaken: de gegevens gingen automatisch naar de aanbieder, met diens naam (R-031) (telefoon)](portaal/raadplegingen--met-verstrekking--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Na het bekendmaken: de gegevens gingen automatisch naar de aanbieder, met diens naam (R-031) (laptop)](portaal/raadplegingen--met-verstrekking--laptop.png)

#### Bij meer dan één melding kan de inwoner er een kiezen

Telefoon:

![Wie zag mijn gegevens, Bij meer dan één melding kan de inwoner er een kiezen (telefoon)](portaal/raadplegingen--twee-meldingen--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Bij meer dan één melding kan de inwoner er een kiezen (laptop)](portaal/raadplegingen--twee-meldingen--laptop.png)

#### Een aanvraag voor bijzondere bijstand naast een melding (R-072 van inkomen, V-I36)

Telefoon:

![Wie zag mijn gegevens, Een aanvraag voor bijzondere bijstand naast een melding (R-072 van inkomen, V-I36) (telefoon)](portaal/raadplegingen--met-bijstand--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Een aanvraag voor bijzondere bijstand naast een melding (R-072 van inkomen, V-I36) (laptop)](portaal/raadplegingen--met-bijstand--laptop.png)

#### Een aanvraag voor jeugdhulp die de ouder zelf deed, naast een melding (R-037 en R-039 van jeugd, V-J26)

Telefoon:

![Wie zag mijn gegevens, Een aanvraag voor jeugdhulp die de ouder zelf deed, naast een melding (R-037 en R-039 van jeugd, V-J26) (telefoon)](portaal/raadplegingen--met-jeugdhulp--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Een aanvraag voor jeugdhulp die de ouder zelf deed, naast een melding (R-037 en R-039 van jeugd, V-J26) (laptop)](portaal/raadplegingen--met-jeugdhulp--laptop.png)

#### Nog niets in de lijst

Telefoon:

![Wie zag mijn gegevens, Nog niets in de lijst (telefoon)](portaal/raadplegingen--leeg--telefoon.png)

Laptop:

![Wie zag mijn gegevens, Nog niets in de lijst (laptop)](portaal/raadplegingen--leeg--laptop.png)

#### De lijst kon niet worden opgehaald

Telefoon:

![Wie zag mijn gegevens, De lijst kon niet worden opgehaald (telefoon)](portaal/raadplegingen--fout--telefoon.png)

Laptop:

![Wie zag mijn gegevens, De lijst kon niet worden opgehaald (laptop)](portaal/raadplegingen--fout--laptop.png)

### Jeugdhulp aanvragen

#### Een ouder met gezag kiest het kind en beschrijft wat er speelt

Telefoon:

![Jeugdhulp aanvragen, Een ouder met gezag kiest het kind en beschrijft wat er speelt (telefoon)](portaal/jeugdhulp-aanvragen--formulier--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, Een ouder met gezag kiest het kind en beschrijft wat er speelt (laptop)](portaal/jeugdhulp-aanvragen--formulier--laptop.png)

#### Koos de ouder nog niets voor de mail, dan staat bij het vakje de vraag naar een e-mailadres

Telefoon:

![Jeugdhulp aanvragen, Koos de ouder nog niets voor de mail, dan staat bij het vakje de vraag naar een e-mailadres (telefoon)](portaal/jeugdhulp-aanvragen--emailadres--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, Koos de ouder nog niets voor de mail, dan staat bij het vakje de vraag naar een e-mailadres (laptop)](portaal/jeugdhulp-aanvragen--emailadres--laptop.png)

#### Versturen zonder keuze en zonder hulpvraag: een fout bij elk veld

Telefoon:

![Jeugdhulp aanvragen, Versturen zonder keuze en zonder hulpvraag: een fout bij elk veld (telefoon)](portaal/jeugdhulp-aanvragen--niet-ingevuld--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, Versturen zonder keuze en zonder hulpvraag: een fout bij elk veld (laptop)](portaal/jeugdhulp-aanvragen--niet-ingevuld--laptop.png)

#### De ontvangstbevestiging, met de uiterste beslisdatum en de vertrouwenspersoon

Telefoon:

![Jeugdhulp aanvragen, De ontvangstbevestiging, met de uiterste beslisdatum en de vertrouwenspersoon (telefoon)](portaal/jeugdhulp-aanvragen--ontvangen--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De ontvangstbevestiging, met de uiterste beslisdatum en de vertrouwenspersoon (laptop)](portaal/jeugdhulp-aanvragen--ontvangen--laptop.png)

#### Geen kind voor wie deze ouder nu mag aanvragen: geen formulier en geen reden

Telefoon:

![Jeugdhulp aanvragen, Geen kind voor wie deze ouder nu mag aanvragen: geen formulier en geen reden (telefoon)](portaal/jeugdhulp-aanvragen--geen-kind--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, Geen kind voor wie deze ouder nu mag aanvragen: geen formulier en geen reden (laptop)](portaal/jeugdhulp-aanvragen--geen-kind--laptop.png)

#### De API weigert bij het versturen (404): hetzelfde als zonder kind

Telefoon:

![Jeugdhulp aanvragen, De API weigert bij het versturen (404): hetzelfde als zonder kind (telefoon)](portaal/jeugdhulp-aanvragen--geweigerd--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De API weigert bij het versturen (404): hetzelfde als zonder kind (laptop)](portaal/jeugdhulp-aanvragen--geweigerd--laptop.png)

#### De gemeente heeft nog geen Jeugdteam ingesteld (422)

Telefoon:

![Jeugdhulp aanvragen, De gemeente heeft nog geen Jeugdteam ingesteld (422) (telefoon)](portaal/jeugdhulp-aanvragen--niet-ingesteld--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De gemeente heeft nog geen Jeugdteam ingesteld (422) (laptop)](portaal/jeugdhulp-aanvragen--niet-ingesteld--laptop.png)

#### De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan

Telefoon:

![Jeugdhulp aanvragen, De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan (telefoon)](portaal/jeugdhulp-aanvragen--fout-bij-versturen--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De aanvraag kon niet worden verstuurd; wat is ingevuld blijft staan (laptop)](portaal/jeugdhulp-aanvragen--fout-bij-versturen--laptop.png)

#### De eerste poging kwam aan, en daarna veranderde de ouder nog iets (409, ADR-0046)

Telefoon:

![Jeugdhulp aanvragen, De eerste poging kwam aan, en daarna veranderde de ouder nog iets (409, ADR-0046) (telefoon)](portaal/jeugdhulp-aanvragen--al-ontvangen--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De eerste poging kwam aan, en daarna veranderde de ouder nog iets (409, ADR-0046) (laptop)](portaal/jeugdhulp-aanvragen--al-ontvangen--laptop.png)

#### De kinderen konden niet worden opgehaald

Telefoon:

![Jeugdhulp aanvragen, De kinderen konden niet worden opgehaald (telefoon)](portaal/jeugdhulp-aanvragen--fout--telefoon.png)

Laptop:

![Jeugdhulp aanvragen, De kinderen konden niet worden opgehaald (laptop)](portaal/jeugdhulp-aanvragen--fout--laptop.png)

### Aanvraag voor jeugdhulp

#### Voor wie, wat, de hulpvraag en de uiterste beslisdatum

Telefoon:

![Aanvraag voor jeugdhulp, Voor wie, wat, de hulpvraag en de uiterste beslisdatum (telefoon)](portaal/jeugdaanvraag--aanvraag--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Voor wie, wat, de hulpvraag en de uiterste beslisdatum (laptop)](portaal/jeugdaanvraag--aanvraag--laptop.png)

#### De ouder stemde niet in: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-037)

Telefoon:

![Aanvraag voor jeugdhulp, De ouder stemde niet in: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-037) (telefoon)](portaal/jeugdaanvraag--alsnog-instemmen--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De ouder stemde niet in: alsnog kiezen voor het portaal, tot het besluit is vastgesteld (R-037) (laptop)](portaal/jeugdaanvraag--alsnog-instemmen--laptop.png)

#### De ouder stemde niet in en het besluit is vastgesteld: het komt per post

Telefoon:

![Aanvraag voor jeugdhulp, De ouder stemde niet in en het besluit is vastgesteld: het komt per post (telefoon)](portaal/jeugdaanvraag--zonder-instemming--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De ouder stemde niet in en het besluit is vastgesteld: het komt per post (laptop)](portaal/jeugdaanvraag--zonder-instemming--laptop.png)

#### De gemeente deelde een document (R-042)

Telefoon:

![Aanvraag voor jeugdhulp, De gemeente deelde een document (R-042) (telefoon)](portaal/jeugdaanvraag--met-document--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De gemeente deelde een document (R-042) (laptop)](portaal/jeugdaanvraag--met-document--laptop.png)

#### De gemeente wacht op een aanvulling: de laatste dag is nog niet bekend, met waarom (R-094)

Telefoon:

![Aanvraag voor jeugdhulp, De gemeente wacht op een aanvulling: de laatste dag is nog niet bekend, met waarom (R-094) (telefoon)](portaal/jeugdaanvraag--wacht-op-aanvulling--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De gemeente wacht op een aanvulling: de laatste dag is nog niet bekend, met waarom (R-094) (laptop)](portaal/jeugdaanvraag--wacht-op-aanvulling--laptop.png)

#### Het besluit is bekendgemaakt: de dag en een link naar het bericht (R-043)

Telefoon:

![Aanvraag voor jeugdhulp, Het besluit is bekendgemaakt: de dag en een link naar het bericht (R-043) (telefoon)](portaal/jeugdaanvraag--met-besluit--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Het besluit is bekendgemaakt: de dag en een link naar het bericht (R-043) (laptop)](portaal/jeugdaanvraag--met-besluit--laptop.png)

#### Het besluit ging per post: de dag van versturen, en geen link naar een bericht (R-043)

Telefoon:

![Aanvraag voor jeugdhulp, Het besluit ging per post: de dag van versturen, en geen link naar een bericht (R-043) (telefoon)](portaal/jeugdaanvraag--besluit-per-post--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Het besluit ging per post: de dag van versturen, en geen link naar een bericht (R-043) (laptop)](portaal/jeugdaanvraag--besluit-per-post--laptop.png)

#### De ouder trok de aanvraag in: de dag, en een link naar de bevestiging (R-049)

Telefoon:

![Aanvraag voor jeugdhulp, De ouder trok de aanvraag in: de dag, en een link naar de bevestiging (R-049) (telefoon)](portaal/jeugdaanvraag--ingetrokken--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De ouder trok de aanvraag in: de dag, en een link naar de bevestiging (R-049) (laptop)](portaal/jeugdaanvraag--ingetrokken--laptop.png)

#### Ingetrokken zonder instemming met het portaal: de bevestiging komt per post (R-049)

Telefoon:

![Aanvraag voor jeugdhulp, Ingetrokken zonder instemming met het portaal: de bevestiging komt per post (R-049) (telefoon)](portaal/jeugdaanvraag--ingetrokken-per-post--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Ingetrokken zonder instemming met het portaal: de bevestiging komt per post (R-049) (laptop)](portaal/jeugdaanvraag--ingetrokken-per-post--laptop.png)

#### Doorgestuurd: geen beslisdatum meer, met de link naar de bevestiging (R-095)

Telefoon:

![Aanvraag voor jeugdhulp, Doorgestuurd: geen beslisdatum meer, met de link naar de bevestiging (R-095) (telefoon)](portaal/jeugdaanvraag--doorgestuurd--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Doorgestuurd: geen beslisdatum meer, met de link naar de bevestiging (R-095) (laptop)](portaal/jeugdaanvraag--doorgestuurd--laptop.png)

#### Gesloten zonder bericht: geen reden, en niets over acute nood (R-096)

Telefoon:

![Aanvraag voor jeugdhulp, Gesloten zonder bericht: geen reden, en niets over acute nood (R-096) (telefoon)](portaal/jeugdaanvraag--gesloten-zonder-bericht--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Gesloten zonder bericht: geen reden, en niets over acute nood (R-096) (laptop)](portaal/jeugdaanvraag--gesloten-zonder-bericht--laptop.png)

#### Bestaat niet, of deze ouder mag nu niet meekijken (404)

Telefoon:

![Aanvraag voor jeugdhulp, Bestaat niet, of deze ouder mag nu niet meekijken (404) (telefoon)](portaal/jeugdaanvraag--niet-gevonden--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, Bestaat niet, of deze ouder mag nu niet meekijken (404) (laptop)](portaal/jeugdaanvraag--niet-gevonden--laptop.png)

#### De aanvraag kon niet worden opgehaald

Telefoon:

![Aanvraag voor jeugdhulp, De aanvraag kon niet worden opgehaald (telefoon)](portaal/jeugdaanvraag--fout--telefoon.png)

Laptop:

![Aanvraag voor jeugdhulp, De aanvraag kon niet worden opgehaald (laptop)](portaal/jeugdaanvraag--fout--laptop.png)

### Onbekend adres

#### Pagina niet gevonden, met een weg terug

Telefoon:

![Onbekend adres, Pagina niet gevonden, met een weg terug (telefoon)](portaal/onbekend-adres--pagina-niet-gevonden--telefoon.png)

Laptop:

![Onbekend adres, Pagina niet gevonden, met een weg terug (laptop)](portaal/onbekend-adres--pagina-niet-gevonden--laptop.png)

## Bouwstenen

### Overzicht

#### Alle bouwstenen, met een voorbeeld

Telefoon:

![Overzicht, Alle bouwstenen, met een voorbeeld (telefoon)](bouwstenen/overzicht--alle--telefoon.png)

Laptop:

![Overzicht, Alle bouwstenen, met een voorbeeld (laptop)](bouwstenen/overzicht--alle--laptop.png)

### Mijn werkvoorraad als voorbeeld

#### Vijf fictieve meldingen in het huidige thema

Telefoon:

![Mijn werkvoorraad als voorbeeld, Vijf fictieve meldingen in het huidige thema (telefoon)](bouwstenen/werkvoorraad--huidig--telefoon.png)

Laptop:

![Mijn werkvoorraad als voorbeeld, Vijf fictieve meldingen in het huidige thema (laptop)](bouwstenen/werkvoorraad--huidig--laptop.png)

#### Dezelfde meldingen in variant A met vier zichtbare termijnkeuzes

Telefoon:

![Mijn werkvoorraad als voorbeeld, Dezelfde meldingen in variant A met vier zichtbare termijnkeuzes (telefoon)](bouwstenen/werkvoorraad--variant-a--telefoon.png)

Laptop:

![Mijn werkvoorraad als voorbeeld, Dezelfde meldingen in variant A met vier zichtbare termijnkeuzes (laptop)](bouwstenen/werkvoorraad--variant-a--laptop.png)

#### Een nummer zoeken binnen Vandaag en de keuze om breder te zoeken

Telefoon:

![Mijn werkvoorraad als voorbeeld, Een nummer zoeken binnen Vandaag en de keuze om breder te zoeken (telefoon)](bouwstenen/werkvoorraad--geen-treffer--telefoon.png)

Laptop:

![Mijn werkvoorraad als voorbeeld, Een nummer zoeken binnen Vandaag en de keuze om breder te zoeken (laptop)](bouwstenen/werkvoorraad--geen-treffer--laptop.png)
