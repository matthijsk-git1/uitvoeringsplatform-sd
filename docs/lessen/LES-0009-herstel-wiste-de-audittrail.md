# LES-0009: Herstel wiste auditregels van na de back-up

- Context: lokaal cluster (scripts/cluster), audittrail (ADR-0012, ADR-0021)
- Categorie: audit
- Herhaling van: nee
- Status: goedgekeurd

## Wat ging er mis

`herstel.sh` zette de hele database van een gemeente terug met `pg_restore --clean`, ook de tabel
`audit`. Elke auditregel van na de back-up verdween zonder melding. Dat botst met de harde regel
in `security.md`: "Append-only; geen update of delete op de audittabel". Back-up en herstel
raadplegen of vervangen alle persoonsgegevens van een gemeente, maar kwamen zelf ook niet in de
audittrail. Er is nooit iets verloren gegaan: het cluster heeft alleen synthetische data.

## Hoe ontdekt

In de review van week 4 (punt G), door het gedrag van het script naast de regels te leggen. ADR-0021
noemde het al als [Q]; de hersteloefening controleerde juist dat het aantal auditregels gelijk
was aan dat van de back-up, en bevestigde zo het verlies als goed gedrag.

## Oorzaak

- Append-only werd alleen afgedwongen voor de app-rol (grants, ADR-0012). Het beheerpad (back-up
  en herstel als beheerrol) viel buiten die afdwinging en buiten de regel "elke raadpleging of
  wijziging schrijft een auditregel".
- [F] `pg_restore --clean` verwijdert elk object uit de back-up en maakt het opnieuw, met de
  inhoud uit de back-up. Bron: https://www.postgresql.org/docs/current/app-pgrestore.html
- De oefening toetste "alles is als in de back-up", ook voor de audit, in plaats van "de audit
  is alleen gegroeid".

## Oplossing

- `herstel.sh` zet in één transactie de huidige auditregels apart, zet de back-up terug, en zet
  de bewaarde regels die niet in de back-up staan er weer bij. Regels met hetzelfde ID en een
  andere inhoud krijgen de versie uit de back-up, en het script meldt hoeveel dat er zijn. Het
  herstel schrijft zelf een auditregel. pg_restore schrijft eerst naar een bestand in de pod, zodat
  een kapotte back-up faalt voordat er iets verandert.
- `back-up.sh` schrijft eerst een auditregel (een raadpleging), met de databaserol als actor.
- Aanvullingen op ADR-0012 en ADR-0021. Zie de pull request "fix(cluster): herstel laat de
  audittrail alleen groeien".

## Les

Een harde regel over de audittrail geldt voor elk pad naar de gegevens, ook voor beheerscripts;
toets een herstel op "de audit is alleen gegroeid", niet op "alles is als in de back-up".

## Borging

- Gekozen borging: pipeline-controle.
- Waar: `scripts/cluster/oefen-herstel.sh`, in de CI-job `cluster`. Na de back-up schrijft de
  app-rol een auditregel en verandert de beheerrol een regel. Daarna eerst een kapotte back-up
  (moet falen zonder iets te veranderen) en dan de echte. Gecontroleerd wordt:
  - de regel van na de back-up staat er nog;
  - er is een regel voor de back-up en een voor het herstel;
  - het aantal regels is precies één hoger;
  - de veranderde regel is gemeld;
  - de app-rol kan weer auditregels schrijven;
  - de andere gemeenten zijn ongemoeid.

  Getest op de oude scripts: daar faalde de oefening op "geen auditregel voor de back-up". Met
  het oude herstel en de nieuwe back-up faalde hij op "de auditregel van na de back-up is weg".

- Niet geborgd: andere beheerhandelingen met de beheerrol (bijvoorbeeld met de hand in psql)
  kunnen de audit nog steeds aanpassen; dat is M6, na de PoC.
