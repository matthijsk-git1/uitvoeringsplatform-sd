# Woordenlijst: jeugd

Gebruik deze begrippen ook in code. Wijzigingen via een pull request met bron. Een begrip uit de Wmo geldt hier niet
vanzelf: een aanvraag jeugdhulp is geen melding, en een ouder is geen cliënt.

Stand 2026-12-22: voorstel bij de regels R-037 tot en met R-047; gebouwd tot en met R-043 en R-047. De namen in de kolom Code zijn een
voorstel [P] tot ze in de code staan; ADR-0042 en ADR-0043 zijn besloten.

| Begrip | Code | Betekenis | Bron |
| --- | --- | --- | --- |
| Jeugdige | `jeugdige` | Het kind voor wie hulp wordt gevraagd. Bij het aanvragen jonger dan twaalf. | B-024 art. 1.1 [F]; JB6 |
| Ouder | `ouder` | Een ouder volgens de Jeugdwet. Dat kan ook een stiefouder of andere verzorger zijn. Zegt niets over gezag. | B-024 art. 1.1 [F] |
| Gezag | `gezag` | Ouderlijk gezag of voogdij over een minderjarige. | B-057 art. 1:245 [F] |
| Gezagsdrager | `gezagsdrager` | Wie op dit moment gezag heeft. | B-057 [F]; B-061 OP002 |
| Aanvrager | `aanvrager` | De gezagsdrager die de aanvraag deed. | B-007 art. 1:3 lid 3 [F]; R-037 |
| Andere ouder | `andereOuder` | Bij gezamenlijk gezag de gezagsdrager die niet aanvroeg. | B-057 art. 1:253i [F]; R-040 |
| Gezagsbron | `Gezagsbron` | De bron die zegt wie gezag heeft. In de PoC nagebootst, met de zes antwoorden van de BRP API. | B-067 [F]; R-039 |
| Gezag in onderzoek | `inOnderzoek` | De bron noemt het gezag, maar zegt erbij dat het wordt onderzocht. Telt als twijfel: niet bevoegd. | B-071 [F]; R-039 |
| Bevoegdheid | `bevoegdheid` | Of deze ouder deze handeling nu voor dit kind mag doen. Geldt alleen voor die handeling. | R-039 [P] |
| Vaststelling | `Bevoegdheidsvaststelling` | De vastgelegde uitkomst van één toets. Bewijs, geen toegang. | R-039 [P] |
| Blokkade | `blokkade` | Een vastlegging van een medewerker dat een ouder voor dit kind niet mag handelen, wat de bron ook zegt. | R-039 [P] |
| Uitkomst over de andere ouder | `AndereOuderUitkomst` | Wat de consulent vastlegde na contact: geen bezwaar gebleken, bezwaar of niet bereikt. De laatste telt. | B-057 art. 1:253i [F]; R-040 |
| Woonplaats | `Woonplaats` | De gemeente die voor het kind verantwoordelijk is. Meestal het woonadres; bij verblijf het adres daarvóór. Vastgelegd door de consulent, met de grond. | B-024 art. 1.1 [F]; R-047 |
| Aanvraag jeugdhulp | `Jeugdaanvraag` | Het verzoek om een besluit over één individuele voorziening. De zaak van dit domein. | B-007 art. 1:3 lid 3 [F]; R-037 |
| Datum van ontvangst | `ontvangenOp` | De dag waarop de aanvraag binnenkwam, in Nederlandse tijd. Dag 0 van de beslistermijn. | B-007 art. 4:13 [F]; R-038 |
| Uiterste beslisdatum | `uitersteBeslisdatum` | Acht weken na de datum van ontvangst, zo nodig verschoven naar een werkdag. | R-038 |
| Beoordeling | `Beoordeling` | Het vastgelegde onderzoek in zes onderdelen. Geen verslag zoals in de Wmo. | B-063 [F]; R-042 |
| Aanbieden | `biedAan` | De consulent legt een volledig concept voor om vast te stellen. Een nieuwe versie trekt dat in. | R-043 [P] |
| Beschikking | `Jeugdbesluit` | Het bekendgemaakte besluit op de aanvraag. | B-007 art. 1:3 lid 2 [F]; R-043 |
| Toewijzing | `Jeugdtoewijzing` | De opdracht aan de aanbieder om de voorziening te leveren. Niet verwarren met een zaak toewijzen aan een consulent. | B-061 [F]; R-044 |
| Toewijzingsbericht | `JW301` | Het iJw-bericht met de toewijzing. | B-061, B-062 [F] |
| Gezagsdrager in het bericht | `Relatie` | De ouder die aanvroeg, zoals hij in de JW301 staat: naam, soort `ouder` en één contactgegeven. | B-061 OP001, OP002 en OP130 [F]; R-044 |
| Retourbericht | `JW302` | Het antwoord van de aanbieder op het toewijzingsbericht. | B-061 IV028 [F]; R-045 |
| Geaccepteerd | `geaccepteerd` | Er is een retourbericht zonder retourcodes. Zegt niet dat de hulp is begonnen. | B-061 IV028 [F]; R-045 |
| Aanvraag intrekken | `trekIn` | De ouder die aanvroeg, laat weten dat hij niet verder wil; de consulent legt de dag en de manier vast. Er komt dan geen besluit, en het dossier gaat dicht. | B-007 art. 1:3 lid 3 [F]; R-049 [P] |
| Afwijzen, laten reageren, uitstel, aanvulling vragen, niet behandelen, doorsturen | zie wmo-aanvraag | Dezelfde begrippen als in `docs/context/wmo-aanvraag/woordenlijst.md`, met de ouder die aanvroeg in plaats van de cliënt. | R-093 tot en met R-095 |
| Artikel uit de verordening | `artikelVerordening` | De verwijzing die de gemeente invult naar waar haar verordening eigen mogelijkheden uitwerkt. Zonder die verwijzing is die grond niet te kiezen. | B-024 art. 2.9; B-065 [F]; R-093 |
| Sluiten zonder besluit | `jeugdzaaksluiting` | De consulent legt vast dat een aanvraag dubbel is of dat het kind is overleden. Kan terug, anders dan het sluiten van een dossier na een besluit. | R-096 [P] |
| Heropenen | `heropend` | Het terugdraaien van sluiten zonder besluit; de beslistermijn schuift niet op. | R-096 [P] |
| Dossier | `Jeugddossier` | De aanvraag met alles wat erbij is vastgelegd. De eenheid van bewaren. | R-046 [P] |
| Sluiten | `sluit` | De handeling waarmee een consulent vastlegt dat er niets meer openstaat. Kan niet terug. | R-046 [P] |
| Gesloten | `gesloten` | De stand van een dossier na het sluiten. Pas dan heeft het een bewaarcategorie, behalve als er niets is verstrekt: na een afwijzing, een intrekking, doorsturen of sluiten zonder besluit. | R-046 [P] |
