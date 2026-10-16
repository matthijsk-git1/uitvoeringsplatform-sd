# Woordenlijst: Wmo-melding

Gebruik deze begrippen ook in code. Wijzigingen via een pull request met bron.

| Begrip | Code | Betekenis | Bron |
| --- | --- | --- | --- |
| Melding | `Melding` | Het kenbaar maken van een behoefte aan maatschappelijke ondersteuning bij het college. Start van het onderzoek. | B-001, art. 2.3.2 [F] |
| Ontvangstbevestiging | `Ontvangstbevestiging` | Bevestiging door het college dat een melding is ontvangen. | B-001, art. 2.3.2 lid 1 [F] |
| Onderzoek | `Onderzoek` | Het onderzoek dat het college na een melding uitvoert. | B-001, art. 2.3.2 [F] |
| Meldingsdatum | `meldingsdatum` | De dag waarop de melding de gemeente bereikt, in Nederlandse tijd, ongeacht het kanaal; niet de dag van registratie. Start van de onderzoekstermijn. | B-001, art. 2.3.2 lid 1 [F]; B-007, art. 2:20; invulling besluit B4 (R-001) [P] |
| Onderzoekstermijn | `Onderzoekstermijn` | Uiterlijk zes weken na de melding; zie R-001 voor de telwijze en de Algemene termijnenwet. | B-001, art. 2.3.2 lid 1 [F]; B-006 |
| Aanvraag | `Aanvraag` | Verzoek om een beschikking, na het onderzoek. Valt buiten deze context. | B-001, art. 2.3.5 [F] |
| Beslistermijn | `Beslistermijn` | Twee weken na ontvangst van de aanvraag. Valt buiten deze context. | B-001, art. 2.3.5 lid 2 [F] |
| Gemeente | `Gemeente` | De tenant. Elke gemeente heeft eigen gegevens, eigen configuratie en een eigen database. | ADR-0003 [P] |
| Consulent | `Consulent` | Medewerker die meldingen behandelt. | Eigen definitie [P] |
| Teamleider | `Teamleider` | Medewerker met zicht op de werkvoorraad van een team. | Eigen definitie [P] |
| Werkvoorraad | `Werkvoorraad` | De meldingen die aan een consulent of team zijn toegewezen en nog niet zijn afgerond. | Eigen definitie [P] |
| Toewijzing | `Toewijzing` | De koppeling tussen een melding en de consulent die hem behandelt. Grondslag voor toegang. | Eigen definitie [P] |
| Status | `Status` | Hoe ver de behandeling van een melding is: `nieuw`, `in behandeling` of `afgerond`. Staat los van de toewijzing. | Eigen definitie, R-004 [P] |
| Oppakken | `pakOp` | Een consulent begint aan een aan hem of haar toegewezen melding: de status gaat van `nieuw` naar `in behandeling`. | Eigen definitie, R-004 [P] |
| Peildatum | `peildatum` | De datum waarop een regel wordt toegepast. Altijd expliciet meegegeven. | Eigen definitie [P] |
