# Onopgeslagen invoer in de Wmo-werkplek (AUD-021)

## Vertrekken tijdens het bewerken

De werkplek laadt bij navigatie een nieuw document. Zolang er wijzigingen zijn vraagt de browser bij
vertrek om bevestiging via `beforeunload`. Annuleren houdt de bestaande pagina met de invoer in beeld.
De browser bepaalt de tekst van de vraag en vereist eerdere interactie. Een mobiel besturingssysteem
kan de browser afsluiten zonder waarschuwing. Er wordt geen kopie van dossiertekst in de URL of
browseropslag gemaakt.

| Invoer | Dekking bij vertrek |
| --- | --- |
| Verslag, inhoud en reden per onderwerp | Bestaande vergelijking met de opgeslagen onderwerpen. |
| Verslag, uitleg bij niet overnemen van een correctie | Beschermd zolang de uitleg is ingevuld. Annuleren van de afhandeling wist de uitleg bewust. |
| Conceptbeschikking, inclusief motivering, omvang en reden buiten berichtenverkeer | Alle velden, met dezelfde vergelijking als bij aanbieden. Witruimte aan de randen telt niet mee. |
| Besluiten, reden van terugsturen | Nog te beschermen, na AUD-003 (dat werk wijzigt hetzelfde scherm). |
| Taken, reden van afhandeling | Beschermd zolang de reden is ingevuld. Annuleren wist haar bewust. |
| Herverdelen en overdragen, toelichting (Wmo en Jeugd) | Beschermd zolang de toelichting is ingevuld. Zolang die er staat, opent of sluit een knop bij een regel geen formulier; annuleren wist haar bewust. |
| Documenten, omschrijving en bestandskeuze (Wmo en Jeugd) | Beschermd zolang er een bestand is gekozen of een omschrijving staat. |

Keuzes uit een lijst (consulent, reden, soort, herkomst) tellen niet mee: die zijn met één klik te herstellen.

## Na een fout

Een fout wist geen getypte tekst zolang de gebruiker het opnieuw kan proberen. Bij een taak blijft de reden staan
als de taak na het vernieuwen nog in de lijst staat, en ook als het vernieuwen door een storing mislukt. Vervalt de
sessie of de toegang, dan verdwijnt de reden met de lijst.

Drie uitkomsten sluiten het formulier voor herverdelen wel, en daarmee vervalt de toelichting: niet gevonden, intussen
bij een ander, en niet zeker of het gelukt is. De keuze waar de toelichting bij hoorde, klopt dan niet meer.

Een BSN bij een contactmoment, zoekfilters en beheerinstellingen vallen buiten deze inventarisatie van
vrije dossiertekst. De Jeugdbeoordeling en het Jeugdbesluit gebruiken al een browserwaarschuwing.

## Tegenproef

Open een concept in twee tabbladen. Wijzig de motivering in beide met verschillende synthetische tekst.
Probeer een link, teruggaan en herladen. Annuleer steeds en controleer de eigen invoer en toetsenbordfocus.
Laat opslaan mislukken. Controleer dat de waarschuwing blijft werken. Zet de velden terug naar de
opgeslagen waarden of sla succesvol op. Vertrekken moet nu zonder waarschuwing lukken.
Herhaal bij een open correctieverzoek met de uitleg bij ‘Niet overnemen’.

## Gelijktijdig bewerken

De server controleert bij opslaan de **conceptversie** die de gebruiker bewerkte, ook bij twee eerste schrijvers
(ADR-0028 en ADR-0037, sinds migratie 0057). Bij een conflict vergelijkt de gebruiker de eigen invoer met wat er is
opgeslagen, en kiest daarna: verder met de eigen invoer of die verwerpen. Er wordt niets vanzelf overschreven.

Dat geldt ook na het verwerken of niet overnemen van een correctieverzoek. Haalt het scherm het verslag daarna opnieuw
op en is het concept intussen elders opgeslagen, dan volgt dezelfde vergelijking. Opslaan en verwerken kunnen pas na
de keuze.

De **verslagversie** bij het aanbieden en vaststellen van een besluit beschermt een andere handeling (ADR-0037).
