# Draaiboek: iets is weg, wat nu?

Eén pagina voor de beheerder. Alleen voor het lokale cluster (`kind-uitvoeringsplatform`) en synthetische data. Geplande back-ups
en een back-up buiten het cluster zijn er nog niet: dat wacht op de keuze voor de hosting (AUD-008).

## De database van één gemeente is weg

1. Laat de andere gemeenten met rust: elke gemeente heeft een eigen database.
2. Stop met `pnpm cluster:vernietig` voor deze gemeente tot het herstel klaar is. Het commando weigert zelf ook, zolang het
   vernietigingsregister meer weet dan de nieuwe database.
3. Zoek de laatste back-up, en zet een kopie buiten de map van het cluster voordat je iets opnieuw opbouwt.
4. Maak de database opnieuw, als de beheerrol: `create database gemeente_<gemeente>`. Zet daarna dezelfde rechten als
   `infra/compose/init/01-gemeenten.sh`: eerst `revoke all on database gemeente_<gemeente> from public`, dan `grant connect` aan
   elke rol van deze gemeente (`infra/compose/init/rollen-per-gemeente.txt`). Sla dat niet over: zonder de `revoke` kan de rol van een andere gemeente verbinden. Draai dan de
   migraties. Een script hiervoor is er niet.
5. Zet de back-up terug: `pnpm cluster:herstel <gemeente> <bestand>`. De nieuwe database kent de back-up niet, dus het herstel
   weigert eerst. Lees de melding en geef dan `--toegang-uit-back-up`.
6. Het herstel leest zelf het vernietigingsregister. Wat na de back-up is vernietigd, gaat in dezelfde transactie opnieuw weg.
7. Weigert het herstel vanwege het register? Zoek eerst uit waarom:
   - **ontbreekt**: er is nooit iets vernietigd, of de objectopslag is ook weg;
   - **onvolledig**: een run is begonnen en niet afgerond, of het register is ouder dan de back-up;
   - **niet te lezen**: de objectopslag draait niet, of het bestand is beschadigd. Een vorige versie staat er nog, want de bucket
     heeft versiebeheer;
   - **van een andere gemeente**: stop, en zoek uit hoe dat kan.
8. Alleen als je weet dat er na de back-up niets is vernietigd, of als je het risico neemt: `--zonder-volledig-register`. De
   auditregel van het herstel noemt dat. Laat zaken die terugkwamen opnieuw vernietigen.
9. Loop daarna de teams, welk team nieuwe zaken krijgt, de toewijzingen en de blokkades van ouders na. Wat na de back-up is ingetrokken, weet niemand meer.
10. Draai `pnpm cluster:vernietig <gemeente> --voer-uit`. Dat ruimt op wat in de objectopslag nog weg moest en werkt het register bij.

## De objectopslag is weg

De inhoud van de documenten is dan weg; daar is geen back-up van (ADR-0030). De database heeft de gegevens over elk document nog,
maar openen geeft een fout. Het vernietigingsregister is ook weg. Is de database er nog, dan schrijft de volgende
`pnpm cluster:vernietig <gemeente> --voer-uit` het opnieuw. Doe dat meteen, ook als er niets te vernietigen is: tot die tijd
weigert een herstel in een lege database.

## Keycloak is weg

Keycloak bewaart in het lokale cluster niets op een volume: een nieuwe pod leest de realm uit de repository opnieuw, zonder de
wachtwoorden die daarna zijn gezet. Teams en lidmaatschappen staan in de database van de gemeente en blijven. Voor een echte
omgeving is er nog geen back-up van Keycloak (AUD-008).

## Wat vandaag niet te herstellen is

- Alles van na de laatste back-up als de hele database weg is: meldingen, besluiten, auditregels en ingetrokken toegang. Dat vraagt
  een herstel naar een tijdstip.
- De nummers van toewijzingen en berichten die na de back-up naar een aanbieder gingen. De nieuwe database kan ze opnieuw uitgeven.
  Zet de reeksen eerst verder als je weet tot welk nummer er verstuurd is (ADR-0038).
- De database en de objectopslag tegelijk. Het register staat op een ander volume, maar in hetzelfde cluster.
