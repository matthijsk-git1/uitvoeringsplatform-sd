# Woordenlijst: Wmo-aanvraag, besluit en beschikking

Gebruik deze begrippen ook in code. Wijzigingen via een pull request met bron. De begrippen van de melding (cliënt,
toewijzing van een melding aan een consulent, peildatum, bericht, kennisgeving, taak, doel) staan in
`docs/context/wmo-melding/woordenlijst.md` en gelden hier ook.

Stand 2026-12-10: voorstel bij de regels R-025 tot en met R-033; nog niets gebouwd. De namen in de kolom Code zijn een
voorstel [P] tot ADR-0037 en ADR-0038 besloten zijn.

| Begrip | Code | Betekenis | Bron |
| --- | --- | --- | --- |
| Aanvraag | `Aanvraag` | Het verzoek van de cliënt aan het college om een beschikking over één voorziening, na het onderzoek. Hoort bij één melding en verandert niet meer. Een melding is geen aanvraag. | B-007 art. 1:3 lid 3, 4:2; B-001 art. 2.3.5 lid 1 [F]; R-025 |
| Aanvragen | `aanvragen` | De handeling waarmee de cliënt in het portaal een aanvraag doet. De reactie "wil aanvragen" op het verslag is dat niet. | R-025 [P] |
| Aanvraag registreren | `registreerAanvraag` | De consulent legt een aanvraag vast die per post, per mail of aan de balie binnenkwam, met de dag van ontvangst. | R-025 [P] |
| Aanvraag intrekken | `trekIn` | De cliënt laat weten dat hij niet verder wil; de consulent legt de dag en de manier vast. Er komt dan geen besluit. | B-007 art. 1:3 lid 3 [F]; R-048 [P] |
| Uitkomst | `uitkomst` | Wat het besluit zegt: `toekenning`, `afwijzing` of `niet behandelen`. De laatste is nog niet gebouwd. | B-007 art. 1:3 lid 2 en 4:5 [F]; R-088, R-090 [P] |
| Afwijzen | `afwijzing` | Besluiten dat de gevraagde voorziening er niet komt, op een of meer gronden, met een motivering. | B-001 art. 2.3.5 [F]; R-088 |
| Grond | `Afwijzingsgrond` | De reden uit een vaste lijst waarop een afwijzing rust, met haar wetsartikel. | R-088 [P] |
| Laten reageren | `reactieverzoek` | De aanvrager kan zijn zienswijze geven voordat de gemeente afwijst op gegevens die afwijken van wat hij gaf. Niet de reactie op het verslag (R-015). | B-007 art. 4:7 [F]; R-089 |
| Uitstel met instemming | `uitstel` | Dagen waarin de beslistermijn stilstaat omdat de aanvrager daar schriftelijk mee instemde. | B-007 art. 4:15 lid 2 onder a [F]; R-089 |
| Aanvulling vragen | `aanvulverzoek` | Eén keer vragen om wat er ontbreekt, met een laatste dag. De beslistermijn staat dan stil. | B-007 art. 4:5 en 4:15 [F]; R-090 |
| Niet behandelen | `niet behandelen` | Het besluit om niet inhoudelijk op de aanvraag te beslissen, omdat gevraagde gegevens uitbleven. Geen afwijzing. | B-007 art. 4:5 [F]; R-090 |
| Doorsturen | `doorzending` | De melding of aanvraag gaat naar het bestuursorgaan dat er duidelijk over gaat, met bericht aan de cliënt. Niet het overdragen van een zaak aan een collega. | B-007 art. 2:3 [F]; R-091 |
| Sluiten zonder besluit | `sluiting` | De consulent legt met een vaste reden vast dat er niets meer is om over te beslissen. Kan terug. Niet hetzelfde als `afgerond`. | R-092 [P] |
| Heropenen | `heropening` | Het terugdraaien van een sluiting; de termijnen schuiven niet op. | R-092 [P] |
| Aanvraagdatum | `aanvraagdatum` | De dag waarop de aanvraag de gemeente bereikt, in Nederlandse tijd; niet de dag van registratie. Start van de beslistermijn. | B-001 art. 2.3.5 lid 2; B-007 art. 2:20 [F]; R-025 |
| Voorziening | `Voorziening` | Een maatwerkvoorziening uit de korte synthetische lijst van de gemeente, zoals hulp bij het huishouden. De inwoner vraagt er één aan; de lijst levert ook het product voor de toewijzing. | B-001 art. 2.3.5 [F]; R-025, R-028 [P] |
| Beslistermijn | `Beslistermijn` | Twee weken na ontvangst van de aanvraag: de aanvraagdatum is dag 0, het einde dag 14, verschoven volgens de Algemene termijnenwet. | B-001 art. 2.3.5 lid 2; B-006 art. 1 [F]; R-026 |
| Lopende termijn | `lopendeTermijn` | De termijn die nu voor een melding telt: de onderzoekstermijn, of de beslistermijn zodra er een aanvraag is. | R-027 [P] |
| Besluit | `Besluit` | De beslissing van het college op de aanvraag. Toekennen of afwijzen (R-088). | B-007 art. 1:3 lid 1; B-001 art. 2.3.5 lid 1 [F] |
| Beschikking | `Beschikking` | Het besluit op de aanvraag zoals het aan de cliënt wordt bekendgemaakt, met motivering, rechtsmiddelen en namens wie. Verandert na bekendmaken niet meer. | B-007 art. 1:3 lid 2, 3:45, 3:47 [F]; R-030 |
| Conceptbeschikking | `Conceptbeschikking` | De beschikking zoals de consulent haar voorbereidt uit het vaste sjabloon, nog niet vastgesteld. Mag onvolledig zijn tot het aanbieden. | R-028 [P] |
| Aanbieden | `biedAan` | De consulent geeft een volledige conceptbeschikking door aan de toets, of zonder toets aan de besluitvormer. | R-028 [P] |
| Motivering | `motivering` | De redenen waarop het besluit rust; vrije tekst van de consulent die niet leeg mag zijn. | B-007 art. 3:46, 3:47 [F]; R-028 |
| Toetser | `toetser` | Medewerker met de rol `toetser` die een conceptbeschikking goedkeurt of met een reden terugstuurt; nooit wie haar voorbereidde. | R-029 [P]; I-004 |
| Toetsen | `toets` | Het goedkeuren van een aangeboden conceptbeschikking door de toetser. Per gemeente `altijd` of `nooit`. | R-029 [P] |
| Terugsturen | `stuurTerug` | De toetser geeft een conceptbeschikking met een reden terug aan de consulent. | R-029 [P] |
| Besluitvormer | `besluitvormer` | Medewerker met de rol `besluitvormer` die namens het college een beschikking vaststelt en bekendmaakt. | B-007 art. 10:3, 10:10 [F]; R-030 [P] |
| Mandaat | `mandaat` | De bevoegdheid om namens het college te besluiten. In het systeem: de rol `besluitvormer` en de verwijzing naar het mandaatbesluit van de gemeente. | B-007 art. 10:1, 10:5 [F]; R-030 |
| Vaststellen en bekendmaken | `stelVastEnMaakBekend` | Eén handeling van de besluitvormer: de beschikking ligt vast en is voor de cliënt toegankelijk in het portaal. Daarna is de melding `afgerond`. | B-007 art. 3:40, 3:41, 2:19 onder b [F]; R-030 |
| Dagtekening | `dagtekening` | De datum op de beschikking: de dag van vaststellen, in Nederlandse tijd. Via het portaal is dat ook de dag van bekendmaken. | R-030 [P] |
| Verzending | `verzending` | De dag waarop de brief met de beschikking op de post ging, vastgelegd door de consulent. Per post is dat de dag van bekendmaken. | B-007 art. 3:41 lid 1 [F]; R-030 [P] |
| Toewijzing (aan een aanbieder) | `Toewijzing` in `wmo-aanvraag` | De opdracht aan een aanbieder om een toegekende voorziening in natura te leveren. Niet de toewijzing van een melding aan een consulent. | B-002 (WMO301); B-045 [F]; R-031 |
| Toewijzingsnummer | `toewijzingsnummer` | Het nummer van één toewijzing, uniek binnen de gemeente; blijft gelijk bij opnieuw versturen. | B-002 TR332, IV066 [F]; R-031 |
| Toewijzingsbericht | `Toewijzingsbericht` | Het bericht WMO301 waarmee de gemeente een toewijzing aan de aanbieder stuurt. | B-002 [F]; R-031 |
| Retourbericht | `Retourbericht` | Het bericht WMO302 waarmee de ontvanger een toewijzingsbericht goedkeurt of afkeurt, binnen drie werkdagen. | B-002 OP090, IV028 [F]; R-032 |
| Retourtermijn | `Retourtermijn` | Tot het einde van de derde werkdag na de dag van verzenden. | B-002 OP090 [F]; de telwijze R-032 [P] |
| Werkdag | `isWerkdag` | Maandag tot en met vrijdag, behalve de feestdagen uit de feestdagentabel. | R-032 [P]; geen definitie in B-002 |
| Berichtidentificatie | `berichtidentificatie` | De naam of het nummer waarmee een bericht zich identificeert, uniek per berichtsoort voor de verzender. | B-002 TR056 [F]; R-033 |
| Uitgaande wachtrij | `UitgaandBericht` | De berichten van een gemeente die nog verstuurd moeten worden of op een retourbericht wachten. | R-033 [P]; ADR-0038 |
| Ketenverzender | `Ketenverzender` | De systeemactor en het proces dat berichten uit de uitgaande wachtrij aan de keten aanbiedt en retourberichten verwerkt. Maakt zelf geen bericht. | R-033 [P]; ADR-0038, optie 4A |
| Verzendpoging | `Verzendpoging` | Eén poging om een bericht aan de keten aan te bieden, met de uitkomst `aangenomen` of `transportfout`. Ze staat vast voordat het bericht weggaat; tot de uitkomst er is, en als ze nooit meer kwam, is die `onbekend`. Alleen `aangenomen` telt als verstrekking. | R-033 [P]; ADR-0038 |
| Opnieuw versturen | `ToewijzingOpnieuwVersturen` | De handeling waarmee de consulent van de melding, vanuit een taak `retourbericht`, een nieuw bericht voor dezelfde toewijzing in de wachtrij zet: een nieuwe identificatie, hetzelfde toewijzingsnummer. | R-033 [P]; B-002 TR056, IV066 [F]; ADR-0038, optie 7A |
| Transportfout | `transportfout` | Het bericht kwam niet bij de keten aan, of de keten gaf een technische fout. De verzender biedt hetzelfde bericht later opnieuw aan. | R-033 [P] |
| Nagebootste keten | `NagebootsteKeten` | De nabootsing van het berichtenverkeer in de PoC, in het proces van de ketenverzender. Er gaat niets naar buiten. | ADR-0038, optie 5A [P] |
| Aanbieder | `Aanbieder` | De organisatie die zich tegenover het college heeft verbonden een maatwerkvoorziening te leveren. In de PoC één nagebootste aanbieder per gemeente. | B-001 art. 5.2.1 lid 2 onder a [F]; R-031 |
| Niet via het berichtenverkeer | `nietViaBerichtenverkeer` | De keuze om voor een zaak geen toewijzingsbericht te sturen omdat de overdracht de veiligheid van de cliënt in gevaar brengt, met een reden. | B-002 OP003 [F]; R-031 |
