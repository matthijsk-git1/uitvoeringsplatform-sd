# Dreigingsmodel: de kennisgeving per e-mail

Bouwstap B3b (R-021; ADR-0031). Staat er een bericht voor de inwoner klaar in het portaal, dan stuurt de
kennisgever binnen 48 uur een e-mail naar het adres dat de inwoner opgaf (B-007 art. 2:10 lid 1). De
kennisgever is het enige onderdeel van het platform met een verbinding naar een mailserver, dus naar
buiten. Lokaal, in CI en in kind is dat Mailpit, dat alles opvangt en niets doorstuurt. Alleen synthetische
data.

## Wat er beschermd wordt

- Het e-mailadres van de inwoner: een persoonsgegeven, door de inwoner zelf opgegeven.
- Alles in de gemeentedatabase dat de kennisgever niet nodig heeft: meldingen, hulpvragen, verslagen, BSN's.
- Het bewijs dat en wanneer een kennisgeving is verstuurd (B-007 art. 2:25).

## Dreigingen en maatregelen

| ID | Dreiging | Maatregel | Stand |
| --- | --- | --- | --- |
| KG1 | Gegevens over de zaak in een mail die wordt onderschept of bij de verkeerde aankomt | De mail noemt alleen de gemeente en de link naar de berichten in het portaal; geen naam, melding, datum of hulpvraag. Lezen kan alleen na inloggen | [F] gedekt, getest in de unittests en tegen Mailpit |
| KG2 | Via de kennisgever, de enige weg naar buiten, gegevens uit de database weglekken | Een eigen rol `kennisgever_<gemeente>`: van een bericht alleen ID, persoon en tijdstip (niet de inhoud), de voorkeur, en alleen toevoegen aan de pogingen en de audit. Geen sleutels van de objectopslag. NetworkPolicy: alleen naar postgres en Mailpit | [F] gedekt; de rechten getest in `kennisgeving.integratie.test.ts`, het netwerk in `controleer-afscherming.sh` |
| KG3 | Het e-mailadres in een log, de audit of een foutmelding | Een mislukte poging krijgt de vaste reden `mailserver`, nooit de fout van de mailserver; nodemailer logt niet; de log noemt alleen gemeenten, aantallen en ID's van berichten | [F] gedekt; getest in de unittests, tegen de audit en in de omgevingstest (geen `@` in de log) |
| KG4 | De mail onderweg lezen of veranderen | In het cluster SMTP met TLS vanaf de verbinding, met controle van het certificaat; Mailpit weigert SMTP zonder TLS | [F] gedekt in het cluster; [A] lokaal (compose) zonder TLS op 127.0.0.1; [Q] van de mailprovider naar de inwoner valt buiten het platform |
| KG5 | Iemand anders verstuurt mail die van de gemeente lijkt (phishing) | De mail vraagt niets en bevat geen gegevens; alleen een link naar het portaal | [Q] SPF, DKIM en DMARC horen bij de echte mailprovider van een gemeente; niet in de PoC |
| KG6 | Een tikfout in het adres: de mail gaat naar een ander | Zie KG1: de mail zegt niets over de zaak | [Q] het adres laten bevestigen (een link in een eerste mail) is niet gebouwd |
| KG7 | De mail in Mailpit bekijken zonder recht | In het cluster komt alleen de kennisgever bij Mailpit, alleen op SMTP; de mail in de browser en de HTTP-API (8025) alleen via `kubectl port-forward` | [F] gedekt in het cluster; [A] lokaal op 127.0.0.1 zonder wachtwoord; alleen synthetische mail |
| KG8 | Een kennisgeving gaat verloren of komt dubbel | De wachtrij volgt uit de berichten zonder afgeronde poging; per bericht een slot (`pg_try_advisory_xact_lock`) en hoogstens één afgeronde poging (unieke index); na een mislukte poging opnieuw na 5 minuten | [F] gedekt, getest met twee kennisgevers tegelijk; [A] mislukt de commit na het versturen, of herstelt beheer een back-up van daarvoor, dan komt de mail nog eens: liever dubbel dan geen mail |
| KG9 | Een afmelding wordt niet gerespecteerd | De kennisgever beslist op de laatste voorkeur, op het moment van versturen; afgemeld geeft "niet verstuurd" met de reden. Na een herstel uit een back-up krijgt elke persoon van wie de voorkeur na de back-up veranderde, in dezelfde transactie een bericht in het portaal en een markering (`kennisgeving_opnieuw_instellen`, migratie 0021), met een auditregel per bericht. Zolang de markering bij de laatste voorkeur hoort, mailt de kennisgever niet: "niet verstuurd" met de reden `opnieuw instellen`. `PUT /portaal/kennisgeving` heft de markering op; `GET /portaal/kennisgeving` geeft `opnieuwInstellen`. `herstel.sh` meldt wie het betreft, zonder adres; dat tonen is een raadpleging, met een auditregel `raadplegen` (objecttype `kennisgeving`, het persoons-ID, het doel van het herstel) per getoonde persoon (besluit B8, 2026-12-03; LES-0009) | [F] gedekt (ADR-0031, aanvulling 2026-11-14; besluit van de eigenaar 2026-11-13), getest in de unittests (`kennisgeving.test.ts`, `kennisgever.test.ts`, `berichten.test.ts`, het portaal), in `kennisgeving.integratie.test.ts`, in `scripts/ci/test-herstel-schema.sh` (markering, bericht, audit per bericht en per getoonde persoon, de kennisgever en opnieuw instellen) en in `scripts/cluster/oefen-herstel.sh`; [Q] of niet mailen tot de inwoner kiest past bij B-007 art. 2:10 lid 1, is juridisch niet getoetst; [Q] wie het portaal niet opent, ziet het bericht niet en krijgt geen mail |
| KG10 | Niet kunnen bewijzen dat (en wanneer) een kennisgeving is verstuurd | Elke poging een rij met tijdstip, uitkomst, reden en de voorkeur die het adres gaf, en een auditregel van de systeemactor `kennisgever` | [F] gedekt; [Q] wie in de werkplek ziet dat een kennisgeving na 48 uur nog niet verstuurd is (nu alleen een waarschuwing in de log) |
