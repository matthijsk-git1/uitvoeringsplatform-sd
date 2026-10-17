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
| Teamleider | `Teamleider` | Medewerker met zicht op de teamwerkvoorraad van de teams waarvan hij of zij teamleider is. Behandelt niet en ziet geen afzonderlijke melding. | Eigen definitie, besluiten-teamleider T4 [P] |
| Team | `Team` | Groep medewerkers binnen één gemeente. Elke melding ligt bij precies één team. | Eigen definitie, besluiten-teamleider T1, T3 [P] |
| Lidmaatschap | `Teamlid` | De koppeling tussen een medewerker en een team, met een rol in dat team: `consulent` of `teamleider`. Iemand kan beide rollen in één team hebben. | Eigen definitie, besluiten-teamleider T1 [P] |
| Ligt bij | `team` | Het team waar een melding ligt. Geeft de leden van het team geen toegang; dat doet alleen de toewijzing. | Eigen definitie, besluiten-teamleider T3 [P] |
| Werkvoorraad | `Werkvoorraad` | De meldingen die aan een consulent zijn toegewezen en nog niet zijn afgerond. | Eigen definitie [P] |
| Teamwerkvoorraad | `Teamwerkvoorraad` | De meldingen die bij een team liggen en nog niet zijn afgerond, toegewezen of niet. Alleen voor de teamleider van dat team. | Eigen definitie, besluiten-teamleider T4 [P] |
| Toewijzing | `Toewijzing` | De koppeling tussen een melding en de consulent die hem behandelt. Grondslag voor toegang. De consulent is lid van het team waar de melding ligt, op het moment van toewijzen. | Eigen definitie [P] |
| Status | `Status` | Hoe ver de behandeling van een melding is: `nieuw`, `in behandeling` of `afgerond`. Staat los van de toewijzing. | Eigen definitie, R-004 [P] |
| Oppakken | `pakOp` | Een consulent begint aan een aan hem of haar toegewezen melding: de status gaat van `nieuw` naar `in behandeling`. | Eigen definitie, R-004 [P] |
| Peildatum | `peildatum` | De datum waarop een regel wordt toegepast. Altijd expliciet meegegeven. | Eigen definitie [P] |
