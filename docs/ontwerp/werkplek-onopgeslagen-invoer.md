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
| Besluiten, reden van terugsturen | Nog te beschermen. |
| Taken, reden van afhandeling | Nog te beschermen. |
| Herverdelen en overdragen, toelichting | Nog te beschermen. |
| Documenten, omschrijving en bestandskeuze | Nog te beschermen. Een bestand vraagt apart aandacht bij opnieuw kiezen. |

Een BSN bij een contactmoment, zoekfilters en beheerinstellingen vallen buiten deze inventarisatie van
vrije dossiertekst. De Jeugdbeoordeling en het Jeugdbesluit gebruiken al een browserwaarschuwing.

## Tegenproef

Open een concept in twee tabbladen. Wijzig de motivering in beide met verschillende synthetische tekst.
Probeer een link, teruggaan en herladen. Annuleer steeds en controleer de eigen invoer en toetsenbordfocus.
Laat opslaan mislukken. Controleer dat de waarschuwing blijft werken. Zet de velden terug naar de
opgeslagen waarden of sla succesvol op. Vertrekken moet nu zonder waarschuwing lukken.
Herhaal bij een open correctieverzoek met de uitleg bij ‘Niet overnemen’.

## Nog open

Twee bewerkers kunnen nog elkaars tekst overschrijven. De server moet bij opslaan de **bewerkte
conceptversie** controleren, ook bij twee eerste schrijvers. De **verslagversie** bij het aanbieden en
vaststellen van een besluit beschermt een andere handeling (ADR-0037). Bij een conflict moet een
bevoegde medewerker kunnen vergelijken en hervatten zonder automatisch te overschrijven.
