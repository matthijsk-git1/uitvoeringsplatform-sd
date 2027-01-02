---
paths:
  - "apps/portaal/**"
---

# Portaal van de inwoner

- `pnpm --filter @uitvoeringsplatform/portaal dev`: portaal van de inwoner (ADR-0026) in de
  Vite-devserver op `localhost:5174` (de redirect-URI van de client `portaal`); zet `/auth` en `/api`
  door naar de BFF van het portaal op `127.0.0.1:3002` (`BFF_PORT`, met `BFF_APP=portaal`).
  Schermen: start, mijn zaken (`/`), melden in drie stappen met de ontvangstbevestiging (`/melden`),
  één eigen melding (`/meldingen/:id`, met het persoonlijk plan, de gedeelde documenten en de aanvraag of het besluit),
  een aanvraag doen (`/meldingen/:id/aanvragen`, R-025), de berichten met
  de e-mail als er een bericht klaarstaat (`/berichten`, `/berichten/:id`), het verslag met reageren en correctie vragen
  (`/meldingen/:id/verslag`), één correctieverzoek (`/meldingen/:id/correcties/:correctie`) en wie zag mijn gegevens
  (`/raadplegingen`, R-024), jeugdhulp aanvragen voor een kind (`/jeugd/aanvragen`, R-037 van jeugd) en één aanvraag
  (`/jeugd/aanvragen/:id`, na het bekendmaken met een link naar het besluit bij de berichten), met de lijst onder de meldingen op mijn zaken; bijzondere bijstand aanvragen
  (`/bijstand/aanvragen`, R-060 van inkomen; ook het besluit van de Raad toevoegen) en één aanvraag (`/bijstand/aanvragen/:id`, ook een aanvraag die op papier binnenkwam, R-097): op mijn zaken alleen als
  de gemeente een team van Inkomen heeft en er voor vandaag een vermogensgrens is; de Wmo alleen
  voor zichzelf melden. De nieuwe stijl staat op `body` (`index.html`), zoals in de werkplek (ADR-0007): gegevens staan
  op een kaart, met de telefoon als uitgangspunt. In het cluster op
  `https://localhost:5174`, met een eigen image en een eigen BFF-Deployment (`bff-portaal`)
