# LES-0017: Op macOS verbergt de @ van `ls` de + van een ACL

- Context: beheer (`scripts/cluster/gedeeld.sh`, de back-up van een gemeente; dreigingsmodel `verslag.md`, I7 en VS3)
- Categorie: aanname-zonder-bron
- Herhaling van: nee (verwant aan LES-0007: test een veiligheidscontrole vooral op wat hij moet weigeren)
- Status: goedgekeurd

## Wat ging er mis

`controleer_back_upmap` herkent een ACL aan de `+` achter de modus in `ls -ldn` en staat alleen een `.` (SELinux)
toe. Op de Mac van de eigenaar faalde `scripts/ci/test-back-upmap.sh` daardoor op een gewone map van 700: die toonde
`drwx------@`, omdat macOS er vanzelf het extended attribute `com.apple.provenance` op zet. Zo zou `pnpm
cluster:back-up` op een Mac ook elke eigen map weigeren. De voor de hand liggende fix, ook `@` toestaan, had een
ACL doorgelaten.

## Hoe ontdekt

`pnpm controle` op de Mac (2026-11-23): "nieuwe map is drwx------@, verwacht 700". Dat er een ACL achter een `@` kan
schuilen, bleek bij een proef vóór de fix: een map met een extended attribute én een ACL toont `drwx------@`, en
pas `ls -lde` laat de ACL-regel zien.

## Oorzaak

De aanname "een ACL is te zien aan de `+`" had geen bron, en klopt niet op macOS. `man ls` (macOS): "If the file or
directory has extended attributes, the permissions field printed by the -l option is followed by a '@' character.
Otherwise, if the file or directory has extended security information (such as an access control list), the
permissions field is followed by a '+' character." Met allebei staat er dus alleen de `@`. De controle was getoetst
op Linux (CI), waar `ls` nooit een `@` toont.

## Oplossing

Op de branch `fix/back-upmap-macos`: een `@` achter de modus mag, maar dan leest de controle de ACL apart met
`ls -lde`; elke regel na de eerste is een ACL-regel, en dan weigert hij. Een extended attribute zelf geeft niemand
rechten.

## Les

Toets een veiligheidscontrole op het platform waar hij draait, en lees een uitvoer die je ontleedt na in de
documentatie: een teken dat ontbreekt, bewijst niet dat het ding ontbreekt.

## Borging

- Gekozen borging: test. Op macOS drie nieuwe gevallen: een map met een extended attribute (toegelaten), met een ACL
  (geweigerd) en met allebei (geweigerd, alleen de `@` te zien). Op Linux een map met een ACL via `setfacl`
  (geweigerd), als `setfacl` er is. Zonder de nieuwe ACL-toets falen op de Mac beide ACL-gevallen (nagegaan met een
  tijdelijke mutatie).
- Waar: `scripts/ci/test-back-upmap.sh`, in `pnpm controle`.
