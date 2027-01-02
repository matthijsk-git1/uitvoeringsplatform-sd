---
paths:
  - "apps/werkplek/**"
---

# Werkplek

- `pnpm --filter @uitvoeringsplatform/werkplek dev`: werkplek in de Vite-devserver op
  `localhost:5173` (de redirect-URI in Keycloak); zet `/auth` en `/api` door naar de BFF op
  `127.0.0.1:3001` (`BFF_PORT`). Lokaal draaien: `pnpm infra:up`, migreren, API en BFF starten
  (secrets van de client `werkplek` in `.env`), dan de devserver.
  Schermen (een tabel in `App.tsx`, zonder router; de plannen in `docs/ontwerp/plan-van-aanpak-werkplek-acht-schermen.md`):
  start met de keuze van de gemeente; de eigen werkvoorraad (`/`, rol `consulent`), met de afgeronde zaken van de laatste zes weken op een eigen tabblad (`/afgerond`, R-004); mijn taken met een overdracht afhandelen, een toewijzing opnieuw versturen en een taak retourbericht afhandelen zonder opnieuw te versturen (`/taken`, rol `consulent`, W7, R-033); de zaak met de taken en van wie
  ze zijn (`/meldingen/:id`), het verslag met delen, versies en correcties (`/meldingen/:id/verslag`) en de documenten
  (`/meldingen/:id/documenten`), waar de API beslist wie ze ziet (404 is "niet gevonden"); de teamwerkvoorraad met
  toewijzen en herverdelen (`/team`, rol `teamleider`; met alleen die rol ook op `/`), met op een eigen tabblad waar het werk ligt (`/team/waar-ligt-het-werk`, en per stap de zaken `/team/waar-ligt-het-werk/:team/:stap`, zonder naam van een consulent, R-083, ADR-0053), werk overdragen
  (`/team/overdragen`, en voor Jeugd `/jeugd/team/overdragen`), afwezigheid vastleggen (`/team/afwezigheid`, rol `teamleider`, R-009; zonder reden), de vernietigingslijst met akkoord geven en uitzonderen (`/vernietigingslijst`, rol `teamleider`, R-035; eronder de uitgezonderde zaken met een andere einddatum; vernietigt niets), het contactmoment (`/contactmoment`, rol `consulent`), teams en medewerkers beheren (`/beheer`, en per team met de laatste wijzigingen `/beheer/teams/:team`,
  rol `beheerder`; de inrichting van de gemeente, om te lezen, `/beheer/inrichting`, R-050, en per domein wijzigen wie een besluit ondertekent, met een ingangsdag, `/beheer/inrichting/ondertekening/:domein`, R-074, ADR-0052, en welke aanbieder welke hulp levert, `/beheer/inrichting/aanbod`, R-075, en per Wmo-team hoe het nieuwe meldingen verdeelt, `/beheer/inrichting/verdeelregel/:team`, R-076, en vanaf hoeveel dagen een termijn op "let op" staat, `/beheer/inrichting/signaalgrenzen`, R-077, en welke controles er aan staan, `/beheer/inrichting/controles`, R-078, met een voorstel om er een uit te zetten, R-079, en hoe vaak de schermen gebruikt worden, met aan- en uitzetten van het tellen, `/beheer/inrichting/gebruik`, R-087, en het beleid voor bijzondere bijstand, met een voorstel voor nieuw beleid, `/beheer/inrichting/beleid`, R-080; met die rol ook op `/`; R-023, ADR-0035), voorstellen goedkeuren of afwijzen (`/beheer/goedkeuren`, rol `goedkeurder`; met alleen die rol ook op `/`; R-079 en R-080), Jeugd met de eigen werkvoorraad (`/jeugd`, rol `jeugdconsulent`), één aanvraag
  (`/jeugd/aanvragen/:id`, met de andere ouder, de blokkade, de woonplaats, de toewijzing en het dossier sluiten, R-046 van jeugd; `.../verwijzing`, de toets na een verwijzing door een arts, R-113 van jeugd, in plaats van `.../beoordeling`, `.../documenten`, `.../besluit` en `.../einde`, doorsturen, sluiten zonder besluit of weer openen, R-095 en R-096 van jeugd; de gesloten zaken staan onder de werkvoorraad), het team (`/jeugd/team`, rol `jeugdteamleider`; R-041 van jeugd; met de verzoeken van aanbieders waar geen zaak van kwam, R-110, en hetzelfde tabblad op `/jeugd/team/waar-ligt-het-werk`, R-084 van jeugd; wie ook voor de Wmo werkt, kiest het domein in de kop) en de besluiten die op vaststellen wachten
  (`/jeugd/besluiten` en `/jeugd/besluiten/:id`, rol `jeugdbesluitvormer`, R-043 van jeugd), bijzondere bijstand met de eigen werkvoorraad (`/bijstand`, rol `inkomensconsulent`), één aanvraag met de documenten en de vraag om stukken (`/bijstand/aanvragen/:id`), het beoordelen (`/bijstand/aanvragen/:id/beoordeling`, R-063 tot en met R-065 van inkomen), de berekening (`/bijstand/aanvragen/:id/berekening`, R-065 tot en met R-067), een aanvraag op papier aannemen (`/bijstand/papieren-aanvraag`, rol `inkomensconsulent` of `inkomensteamleider`, R-097 van inkomen) en het team (`/bijstand/team`, rol `inkomensteamleider`; R-062 en R-072 van inkomen; met hetzelfde tabblad op `/bijstand/team/waar-ligt-het-werk`, R-085 van inkomen; de werkvoorraad en het teamscherm zijn met Jeugd gedeeld, `AanvraagwerkvoorraadScherm.tsx` en `AanvraagteamScherm.tsx`), de vernietigingslijst van bijzondere bijstand (`/bijstand/vernietigingslijst`, rol `inkomensteamleider`, R-073 van inkomen; akkoord vraagt de verklaring dat er geen bezwaar of beroep loopt, eronder staan de uitgezonderde dossiers met een andere laatste dag, en het scherm vernietigt niets), besluit voorbereiden met een aanvraag registreren, het
  concept opslaan (toekennen, afwijzen, R-088, of niet behandelen, R-090) en aanbieden, zo nodig eerst een reactie vragen of uitstel vastleggen (R-089) of om een aanvulling vragen (R-090), en na het bekendmaken de toewijzing aan de aanbieder (`/meldingen/:id/besluit`, W6, R-025, R-028 en R-031), de zaak doorsturen, sluiten zonder besluit of weer openen (`/meldingen/:id/einde`, R-091 en R-092) en Besluiten met toetsen en vaststellen
  (`/besluiten` en `/besluiten/:aanvraag`, rol `toetser` of `besluitvormer`, R-029 en R-030, ADR-0037). De kop toont per
  rol de links (Mijn werkvoorraad, Mijn taken en Contactmoment vastleggen; Teamwerkvoorraad, Werk overdragen, Afwezigheid en Vernietigingslijst; bij Inkomen ook Vernietigingslijst en, voor consulent en teamleider, Aanvraag op papier aannemen;
  Besluiten; Teams en medewerkers en Inrichting; Goedkeuren); de
  API beslist per route. Onder de
  kop de doelbalk: het doel dat de route in de audit schrijft, als vaste tekst per scherm (`Doelbalk.tsx`), in één regel met
  de uitleg één klik verder. De nieuwe stijl staat op `body` (`index.html`): een scherm zet zelf geen thema aan (ADR-0007). Elke werkvoorraad heeft hetzelfde
  lijstpatroon: zoeken, filters met aantallen, de uitleg bij de termijnen achter één knop en vijftien regels per pagina
  (`Lijstdelen.tsx` en `lijst.ts`; voor een teamleider ook `teamlijst.ts` en `Teamfilters.tsx`). Zoeken en filteren gaan
  over de lijst die er al is, dus zonder nieuwe raadpleging. Elke werkvoorraad zegt ook op wie een zaak wacht (`WachtOp` in
  `Lijstdelen.tsx`); de API leidt dat af (R-004, en R-041 van jeugd). Tabbladen zijn links (`Tabbladen.tsx`). Elk scherm van een zaak begint met de zaakkop
  (`Zaakkop.tsx`: nummer, van wie, stand, termijn en de onderdelen als tabbladen; het antwoord van elke `GET` onder een zaak
  geeft daarvoor `zaakkop`). Wat een volgende stap tegenhoudt of aandacht vraagt, staat op het overzicht in het blok
  "Eerst nodig" (`EerstNodig.tsx`), met de knop erbij; wat zelden nodig is en niet terug kan, staat dicht onder "Minder
  vaak nodig". Op een scherm waar je iets invult of beoordeelt (`Schrijfscherm.tsx`) staat het werk eerst en ernaast wat vastligt
  (`Schrijfindeling`); de knoppen, de uitkomst en wanneer je het laatst opsloeg staan in de balk onder het formulier
  (`Opslagbalk`). Wat het besluit tegenhoudt, staat daar ook in "Eerst nodig". Elk
  scherm in elke toestand: `docs/ontwerp/schermen/` (`pnpm schermenboek`). Een nieuw scherm of formulier hoort ook op de lijst van `gebruik.ts` en
  `apps/api/src/gebruik/domain/gebruik.ts`, met `{...telt('<naam>')}` op het `<form>` (R-087, ADR-0054); de tests falen zonder
