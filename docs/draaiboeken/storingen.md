# Draaiboek: er is een storing, wat nu?

Voor de beheerder, per storing één blok. Alleen voor het lokale cluster (`kind-uitvoeringsplatform`) en synthetische data. Is er iets
weg in plaats van stuk, lees dan [herstel-na-verlies.md](herstel-na-verlies.md).

Er is nog geen alarm: een storing staat in de log en niemand krijgt bericht (AUD-009). Kijk dus zelf.

## Eerst kijken

- Wat draait er: `kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform get pods`. Let op `READY` en `RESTARTS`.
- De log van een onderdeel: `kubectl --context kind-uitvoeringsplatform -n uitvoeringsplatform logs deployment/api --timestamps --since=1h`.
  In plaats van `api` ook `bff`, `bff-portaal`, `kennisgever` of `ketenverzender`. Na een herstart staat de reden in de vorige log:
  voeg `--previous` toe.
- Elke regel is JSON, met `tijd` (UTC), `niveau`, `gemeente` en `tekst`. Bij `gemeente` betekent een `-`: hoort niet bij één gemeente. Van een
  fout staan er alleen de soort, de code en de plek in de code, want de melding zelf kan persoonsgegevens bevatten. Zet die ook niet in een
  ticket of een chat.
- Alleen de fouten van één gemeente: zet achter het commando hierboven `| grep '"niveau":"fout","gemeente":"vlietdorp"'`.

## Een medewerker geeft een verzoeknummer door

- **Wat de gebruiker ziet:** boven het scherm staat een nummer, zoals `7K2M-Q9XD-4TWH`. Dat nummer hoort bij één verzoek en zegt niets over de zaak
  of de cliënt; je mag het dus in een ticket zetten.
- **Doen:** zoek het nummer in de log van `bff` en van `api`: zet `| grep 7K2M-Q9XD-4TWH` achter het commando hierboven. De regel zegt bij welke route het
  misging, welke soort fout het was en waar in de code (`plek`).
- **Staat het alleen in de log van de BFF**, met `geen antwoord bij`, `niet op tijd antwoord bij` of `TimeoutError`, dan antwoordde de API niet
  of niet binnen tien seconden. Kijk of de API draait, en in haar log wat er op dat moment gebeurde.
- **Staat het nergens**, dan is de log al weg, bijvoorbeeld na een herstart. Vraag de medewerker om het nummer van een nieuwe poging.

## Eén gemeente krijgt een storing, de andere werkt

- **In de log van de API:** `gereedheid: de database antwoordt niet` of `database onbereikbaar bij`.
- **Wat de gebruiker ziet:** het scherm zegt dat het even bezet is. De andere gemeenten merken niets.
- **Doen:** kijk of postgres draait en of de database van die gemeente verbindingen aanneemt. Start de API niet opnieuw: die komt vanzelf
  terug zodra de database antwoordt, en een herstart raakt ook de andere gemeenten.
- **Voorbij als:** `gereedheid: weer beschikbaar` in de log staat.

## Het schema van een gemeente loopt achter

- **In de log van de API:** `loopt achter op de code`.
- **Oorzaak:** de nieuwe versie draait en de migratie van deze gemeente is niet klaar of mislukt.
- **Doen:** lees de log van de migratie (`logs job/migratie`). Wachtte die te lang op een lock (`55P03`), dan is er niets veranderd en
  kan de migratie opnieuw. Bij een andere fout: laat het schema staan zoals het is en zoek eerst de oorzaak. Pas het schema niet met de
  hand aan.
- **Andersom:** `is nieuwer dan de code` is een waarschuwing. De gemeente werkt, maar er draait een oude versie.

## Eén gemeente is traag

- **In de log van de API:** `query duurde te lang en is gestopt bij`, met de route. Een query van de API stopt na dertig seconden, zodat ze geen
  verbinding bezet houdt.
- **Wat de gebruiker ziet:** het scherm zegt na tien seconden dat er geen antwoord kwam. Wat iemand wilde opslaan, is dan niet opgeslagen.
- **Doen:** kijk als beheerrol wat er loopt: `select pid, usename, state, now() - query_start as duur from pg_stat_activity order by duur desc`.
  Komt dezelfde route telkens terug, geef die dan door aan wie het platform bouwt.
- **Verhoog de grens niet zomaar** (`DB_STATEMENT_TIMEOUT_MS`): dan houdt dezelfde query een verbinding langer vast.

## Geen enkele gemeente werkt

- **In de log van de API:** `gereedheid: geen enkele gemeente is te bedienen`.
- **Doen:** kijk eerst naar postgres: draait de pod, en is de schijf vol? Bij een volle schijf neemt postgres geen schrijfopdrachten meer
  aan. Maak dan het volume groter; gooi nooit zelf bestanden uit de datamap weg.
- Draait postgres en komt er toch geen verbinding, dan zijn de verbindingen misschien op. Tel ze als beheerrol:
  `select datname, usename, count(*) from pg_stat_activity group by 1, 2 order by 3 desc`.

## Niemand kan inloggen

- **Wat de gebruiker ziet:** inloggen lukt niet. Wie al is ingelogd, werkt door tot de sessie verloopt.
- **Doen:** kijk of `keycloak` draait. Een nieuwe pod leest de realm opnieuw uit de repository, zonder de wachtwoorden die daarna zijn
  gezet.
- **Is alleen de BFF opnieuw gestart**, dan is iedereen uitgelogd: de sessies staan in het geheugen (AUD-010). Opnieuw inloggen is
  genoeg.

## Inwoners krijgen geen mail

- **In de log van de kennisgever:** `na de termijn van 48 uur nog niet verstuurd`, of een ronde met een aantal achter `mislukt`.
- **In de werkplek:** de teamleider ziet boven de teamwerkvoorraad bij welke zaken de e-mail na 48 uur nog niet weg is. Het signaal verdwijnt
  vanzelf als de mail alsnog lukt.
- **Wat er doorgaat:** het bericht zelf staat in het portaal. Alleen het seintje per mail ontbreekt. De kennisgever probeert het om de vijf
  minuten opnieuw, zonder einde.
- **Doen:** kijk of de mailserver bereikbaar is. Is die terug, dan gaat alles wat nog open staat vanzelf weg.
- **Staat er in de database bij de verzending `geen adres` of `afgemeld`**, dan is dat geen storing: de inwoner krijgt dan geen mail.

## Berichten gaan niet naar aanbieders

- **In de log van de ketenverzender:** een ronde met een aantal achter `transportfout`, `retour uitgebleven`, `niet verzonden` of
  `tegengehouden`.
- **Wat er doorgaat:** de wachtrij staat in de database; er raakt niets kwijt. Na een transportfout volgt na vijf minuten een nieuwe poging.
  Na de termijn krijgt de consulent een taak.
- **Doen:** bij `transportfout` ligt het aan de verbinding met de keten; wacht of meld het daar. `tegengehouden` komt alleen voor bij Jeugd:
  de bron voor het gezag was niet bereikbaar of het gezag is veranderd. Verstuur zo'n bericht nooit buiten het platform om.
- **Viel de database weg terwijl een bericht werd verstuurd**, dan staat de poging er met de uitkomst `onbekend`: de aanbieder kan het bericht al
  hebben. De verzender biedt het vanzelf opnieuw aan, en de consulent ziet het bij het bericht. Herstel hier niets met de hand.
- **Bij** `ongeldig of niet bij dit bericht`: er kwam een antwoord dat niet klopt. Het is geweigerd en het bericht wacht nog op het goede.

## Eén bericht of één verdeling lukt niet

- **In de log:** `verwerken mislukt` of `verdelen van melding`, met het interne nummer.
- **Wat er doorgaat:** de andere berichten gaan gewoon door.
- **Wat er vanzelf gebeurt:** een melding die niet is verdeeld, probeert de API elke vijf minuten opnieuw. Lukt het, dan staat er `alsnog verdeeld
  na een mislukte poging` met een aantal.
- **Doen:** blijft hetzelfde nummer terugkomen, dan kan de teamleider de melding intussen zelf toewijzen; ze staat in de werkvoorraad van het
  team. Geef het nummer en de soort fout door aan wie het platform bouwt, ook bij een bericht.

## De kennisgever of de ketenverzender staat stil

- **In de log:** `hartslag schrijven mislukt`, `ronde mislukt`, of helemaal niets meer.
- **Wat er vanzelf gebeurt:** Kubernetes start een proces dat hangt na een paar minuten opnieuw. `ronde mislukt` is meestal de database;
  de volgende ronde probeert het weer.
- **Doen:** blijft `RESTARTS` oplopen, lees dan de vorige log. Je mag de pod opnieuw starten: de wachtrij staat in de database.

## Losse fouten in de schermen

- **In de log van de API of een BFF:** `onverwachte fout bij`, met de route en de soort fout.
- **Doen:** staat er vaak dezelfde route, geef dan de hele regel door aan wie het platform bouwt. Er staan geen persoonsgegevens in, en
  `plek` zegt waar in de code het misging. Met `verzoek` vind je de andere regels van hetzelfde verzoek.
- `melding bezet (lock_timeout) bij` is geen fout: twee mensen werkten tegelijk aan dezelfde melding. Komt het telkens terug bij dezelfde
  gemeente, zoek dan naar een transactie die blijft hangen in `pg_stat_activity`.

## Wanneer het geen storing maar een incident is

Ziet iemand gegevens van een andere gemeente of van een zaak waar die niet bij hoort: stop, haal niets weg en meld het meteen bij de
privacy officer. Bewaar de audittrail en de log. Wie dat precies is en binnen welke termijn, moet de gemeente nog vastleggen. [Q]
