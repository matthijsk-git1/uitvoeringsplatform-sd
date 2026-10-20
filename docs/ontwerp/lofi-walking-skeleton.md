# Lo-fi ontwerpen voor de walking skeleton

Status: voorstel, 2026-10-20. Stap C van het plan voor de flows en lo-fi ontwerpen. De bron blijft
`flows-walking-skeleton.md`: het ontwerp volgt de flows, niet andersom. Ontwerpen veranderen nog;
dit legt vast wat we ervan leerden.

## Waar

Het canvas staat in Claude Design: <https://claude.ai/artifact/Szd6PRiAZtj3VEs4JCm1Ki>. Het is
privé; wie meekijkt, krijgt het gedeeld via claude.ai. Drie pagina's: inwoner, consulent en
teamleider.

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

| Code | Scherm | Notitie |
| --- | --- | --- |
| P1 | Melden (nakijken) | Vooringevulde gegevens met herkomst; per antwoord wijzigen. Telefoonformaat. |
| P2 | Ontvangstbevestiging | Persoonlijk plan uiterlijk zeven dagen na de melding (Wmo art. 2.3.2 lid 2, B-001). [Q] Hoe tellen we die dagen? [Q] Welk kanaal is de officiële bevestiging: portaal, post of e-mail? |
| P3 | Mijn zaak | Status, volgende stap en termijn. [Q] Ziet de inwoner de naam van de consulent of alleen rol en team (P8)? |
| P4 | Verslag nakijken | Per onderwerp "klopt" of "correctie vragen"; los daarvan "aanvragen" en "eens met de oplossing". |
| P5 | Wie zag mijn gegevens | Wanneer, welke rol, met welk doel; rol en team, geen naam. [Q] Is dat de goede keuze (P8)? |
| W1 | Werkvoorraad | Nieuw ten opzichte van de API: de kolommen Cliënt en Beslissen uiterlijk. [Q] Een naam in de lijst is een raadpleging per regel; is dat nodig voor het doel? |
| W1 groot | Werkvoorraad bij 64 meldingen | Tellers, dan alleen wat aandacht vraagt; "Overige" pas op verzoek, per 25. [Q] Is 25 een goede maat? |
| W2 | Zaak | Hulpvraag, termijnen, persoonlijk plan, status van het ketenbericht; het signaal over andere domeinen alleen met toestemming. |
| W3 | Koppeling beoordelen | Doel `persoon koppelen`. Koppelen alleen op het BSN; het systeem stelt voor, de consulent bevestigt of kiest een nieuwe persoon (P4). |
| W4 | Verslag | Zeven onderwerpen met herkomst; correcties met afhandeling. [Q] Accordeert de consulent zelf, of een tweede persoon? |
| W5 | Documenten | Soort, herkomst, doel en onderwerp per document. Bewaren "met de zaak": vijftien jaar na de laatste wijziging (Wmo art. 5.3.4, B-001). [Q] Hoe verhoudt dat zich tot de selectielijst? |
| W6 | Besluit voorbereiden | Aanvraagdatum en beslistermijn; conceptbeschikking. [Q] Wanneer moet een zaak langs een toetser? |
| W7 | Taken | Overdracht, correctie, uitgebleven retourbericht en afstemverzoek, elk met aanleiding. |
| W8 | Contactmoment | Vastleggen zonder melding, omzetten in een melding. [Q] Wat mogen we bewaren, met welk doel en hoe lang? |
| T1 | Teamwerkvoorraad | Termijn, status, team en consulent als intern ID; geen inhoud (T4). [Q] Wordt dat een naam? [Q] Welke stuurinformatie gebruikt een teamleider echt? |
| T1 groot | Teamwerkvoorraad bij 312 meldingen | Tellers en belasting per consulent; selecteren en toewijzen gaat naar T2. [Q] Gebruiken teamleiders belasting per consulent echt? [Q] Is een teller een raadpleging? |
| T2 | Toewijzen en herverdelen | In drie stappen: geselecteerd, voorstel nakijken, bevestigen. Reden bij zelf kiezen of herverdelen; de consulent moet lid zijn van het team (T3). [Q] Is de werkverdeler een eigen rol? [Q] Mag de teamleider meer zien dan de termijn? |
| T3 | Werk van een afwezige collega | Nieuw ten opzichte van de flows (was een deel van T2). Reden verplicht; verdelen volgens de regel, naar één collega, of alleen wat nu aandacht vraagt. [Q] Gaat het werk na de afwezigheid automatisch terug, of is dat een nieuwe keuze? |

## Nieuwe open vragen

Bij de vragen in `flows-walking-skeleton.md` komen er drie bij:

1. Is een teller zonder melding te tonen een raadpleging, met een auditregel?
2. Gebruiken teamleiders belasting per consulent bij het verdelen?
3. Gaat werk na een afwezigheid automatisch terug naar de consulent?
