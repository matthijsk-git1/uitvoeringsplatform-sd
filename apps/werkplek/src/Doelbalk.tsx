import { useId, useState } from 'react';
import './doelbalk.css';

// De doelbalk (lo-fi W2; lofi-walking-skeleton.md, "Wat we leerden"): bovenaan elk scherm dat persoonsgegevens
// raadpleegt staat met welk doel (R-005, ADR-0024), en dat de raadpleging in de audittrail komt. Eén regel, zodat het
// werk in beeld komt; de uitleg met de grondslag staat één klik verder (AUD-059).
//
// [A] Een vaste tekst per scherm (besluit 4 in docs/ontwerp/plan-werkplek-zaak-en-verslag.md), met het doel dat de
// route van dat scherm in de audit schrijft. Nagekeken in de API op 2026-11-14:
// - de werkvoorraad, `GET /werkvoorraad`: `onderzoek` (apps/api/src/wmo-melding/application/werkvoorraad-bekijken.ts);
// - de zaak, `GET /meldingen/:id`: `onderzoek` (melding-inzien.ts), en oppakken, `POST /meldingen/:id/oppakken`,
//   ook `onderzoek` (melding-oppakken.ts);
// - het verslag, `GET` en `PUT /meldingen/:id/verslag`: `onderzoek` (verslag-opstellen.ts), en delen,
//   `POST /meldingen/:id/verslag/verstrekken`, ook `onderzoek` (verslag-verstrekken.ts);
// - de documenten, `GET`, `POST /meldingen/:id/documenten`, het ophalen en het vrijgeven: `onderzoek`
//   (documenten-consulent.ts), met een auditregel per document in de lijst, of één op de melding als ze leeg is.
// De omschrijving volgt het doel `onderzoek` in apps/api/src/wmo-melding/domain/wmo-doelen.ts: het onderzoek na een
// melding uitvoeren, grondslag Wmo 2015 art. 5.1.1 lid 1 (B-001). Kent een scherm meer dan één doel, dan komt het
// doel eerst als veld in de API; dan is deze tabel weg.

export interface Doel {
  /** De code van het doel zoals de audit hem schrijft (R-005). */
  code: string;
  /** Wat de medewerker met dit doel ziet, met de grondslag. */
  uitleg: string;
  /** Wanneer er een regel in de audittrail komt, als dat niet bij elke raadpleging is. */
  audit?: string;
  /** De zin over de audittrail die altijd in beeld staat, als de gewone zin niet klopt voor dit scherm. */
  auditKort?: string;
}

/** Een aanvraag op papier aannemen (R-097 van inkomen): hetzelfde werk voor twee rollen, elk met een eigen doel. */
const AANNEMEN = {
  uitleg:
    'Je neemt een aanvraag voor bijzondere bijstand aan die op papier binnenkwam (Participatiewet, art. 41 lid 2). Je ziet alleen de naam, de geboortedatum en het adres van de aanvrager.',
  audit:
    'Opzoeken en aannemen komen met dit doel in de audittrail, ook als er niemand is gevonden. Het BSN en wat de brief zegt staan er niet in.',
} as const;

export const DOELEN = {
  werkvoorraad: {
    code: 'onderzoek',
    uitleg:
      'Je ziet de meldingen die aan jou zijn toegewezen, voor het onderzoek na de melding (Wmo 2015, art. 5.1.1 lid 1).',
  },
  // De lijst Afgerond (R-004, AUD-065), `GET /werkvoorraad/afgerond`: `raadplegen` met `onderzoek` per getoonde melding
  // (afgerond-bekijken.ts; nagekeken op 2026-12-26).
  afgerond: {
    code: 'onderzoek',
    uitleg:
      'Je ziet van de meldingen die aan jou zijn toegewezen welke de afgelopen zes weken zijn afgerond, voor het onderzoek na de ' +
      'melding (Wmo 2015, art. 5.1.1 lid 1). Elke melding in de lijst telt als een raadpleging.',
  },
  // Mijn taken (W7), `GET /taken`: `raadplegen` met `onderzoek` per getoonde melding (taken-bekijken.ts; besluit 5 in
  // plan-vervolg-in-sporen.md, nagekeken op 2026-12-05). Een overdracht afhandelen,
  // `POST /meldingen/:id/taken/:taak/afhandelen`, schrijft `taak afhandelen` met hetzelfde doel, ook bij een weigering
  // (overdracht-afhandelen.ts, besluit 6). Een toewijzing opnieuw versturen of een taak retourbericht afhandelen
  // schrijft het doel `besluit voorbereiden` (opnieuw-versturen.ts, R-033): de balk noemt dat doel erbij, zodat ze
  // klopt met de audit (#254).
  taken: {
    code: 'onderzoek',
    uitleg:
      'Je ziet de open taken bij de meldingen die aan jou zijn toegewezen, voor het onderzoek na de melding ' +
      '(Wmo 2015, art. 5.1.1 lid 1). Elke melding in de lijst telt als een raadpleging.',
    audit:
      'Deze raadpleging komt met dit doel in de audittrail; een overdracht afhandelen of een mogelijke dubbele persoon beoordelen ook. ' +
      'Een toewijzing opnieuw versturen of een taak retourbericht afhandelen komt erin met het doel besluit voorbereiden.',
  },
  // GET /meldingen/:id/beschikking/momenten is een afzonderlijke raadpleging op verzoek (ADR-0037).
  zaak: {
    audit:
      'Deze raadpleging komt met dit doel in de audittrail. Besluitmomenten bekijken wordt apart vastgelegd met het doel besluit voorbereiden.',
    code: 'onderzoek',
    uitleg: 'Je ziet wat je nodig hebt voor het onderzoek na deze melding (Wmo 2015, art. 5.1.1 lid 1).',
  },
  documenten: {
    code: 'onderzoek',
    uitleg:
      'Je ziet de documenten bij deze melding, voor het onderzoek na de melding (Wmo 2015, art. 5.1.1 lid 1). Elk document in de lijst telt als een raadpleging, en het openen ook als er geen documenten zijn.',
  },
  // De teamwerkvoorraad, `GET /teamwerkvoorraad`: `termijnen bewaken` (teamwerkvoorraad-bekijken.ts, nagekeken op
  // 2026-11-14). De omschrijving en de grondslag volgen dat doel in doel.ts: bewaken dat de wettelijke termijnen
  // worden gehaald, zonder de inhoud; B-001, art. 2.3.2 lid 1 en art. 2.3.5 lid 2. Zonder inhoud: T4.
  // Sinds T2 (2026-11-14) vraagt het scherm ook `GET /mijn-teams` voor de namen en herverdeelt het
  // (`POST /meldingen/:id/herverdelen`): beide met het doel `werk verdelen` (mijn-teams-bekijken.ts,
  // melding-herverdelen.ts). Naar een ander team ook (melding-aan-ander-team.ts, AUD-017). [A] Een scherm met twee doelen, zonder het doel als veld in de API: de tweede staat in
  // de zin over de audit, als vaste tekst.
  teamwerkvoorraad: {
    code: 'termijnen bewaken',
    uitleg:
      'Je ziet van de meldingen van jouw teams de termijn, de status en aan wie ze zijn toegewezen, niet de inhoud ' +
      '(Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2).',
    audit:
      'Deze raadpleging komt met dit doel in de audittrail. De namen van de consulenten van jouw teams komen er per ' +
      'team in met het doel werk verdelen, en elke toewijzing, herverdeling en overdracht aan een ander team ook.',
  },
  // Waar ligt het werk (R-083, ADR-0053), `/team/waar-ligt-het-werk`: `GET /teamwerkvoorraad/stappen` schrijft per team `stappen raadplegen`,
  // en `GET /teams/:team/stappen/:stap` per zaak `raadplegen`, beide met `termijnen bewaken` (stappen-bekijken.ts; nagekeken op 2026-12-30).
  stappen: {
    code: 'termijnen bewaken',
    uitleg:
      'Je ziet per stap hoeveel zaken van jouw teams er liggen en hoelang de langst wachtende, niet welke zaken en niet ' +
      'van welke consulent (Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2).',
    audit: 'Deze raadpleging komt per team met dit doel in de audittrail.',
  },
  zakenInStap: {
    code: 'termijnen bewaken',
    uitleg:
      'Je ziet van de zaken in deze stap het nummer, hoelang ze er liggen en de termijn, niet de inhoud en niet van ' +
      'welke consulent ze zijn (Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2).',
    audit: 'Elke zaak in de lijst komt met dit doel in de audittrail.',
  },
  // [A] Werk overdragen (T3), `/team/overdragen`: `GET /mijn-teams` en `POST /teams/:team/overdragen` schrijven beide
  // `werk verdelen` (mijn-teams-bekijken.ts, werk-overdragen.ts; nagekeken op 2026-11-14): per team in het antwoord
  // `raadplegen`, per overgedragen melding `overdragen`, en bij een 404 of 422 `overdragen geweigerd` op het team: de
  // weigeringen om de inhoud van het verzoek. Niets schrijven een 403 (zonder de rol teamleider), een 400 (een
  // toelichting van meer dan 2000 tekens, of een team-ID dat de API niet in het pad leest) en een poging zonder team,
  // die de API niet ziet (dreigingsmodel `verdelen.md`, R3 en S6). De balk zegt daarom "inhoudelijk" (review #250, 4).
  // De grondslag van `werk verdelen` is een open vraag (domain/doel.ts, besluiten-briefing-c.md punt 8); de balk noemt
  // daarom geen grondslag, zoals bij het contactmoment.
  overdragen: {
    code: 'werk verdelen',
    uitleg:
      'Je draagt het werk van een consulent over aan een andere consulent in hetzelfde team, met een reden (R-010). ' +
      'Je ziet de namen van de consulenten van jouw teams, niet de inhoud van de meldingen.',
    audit:
      'De namen komen per team met dit doel in de audittrail, elke overgedragen melding ook, en een poging die de API ' +
      'inhoudelijk weigert.',
  },
  // Afwezigheid (R-009, AUD-069), `/team/afwezigheid`: `GET /mijn-teams` (`raadplegen` per team) en de routes onder
  // `/teams/:team/afwezigheid` (afwezigheid-bijhouden.ts; nagekeken op 2026-12-25): de lijst en een weigering om de inhoud op het team,
  // vastleggen, wijzigen en verwijderen op de medewerker.
  afwezigheid: {
    code: 'werk verdelen',
    uitleg:
      'Je ziet en wijzigt wanneer de consulenten van jouw teams afwezig zijn, zodat ze in die periode geen nieuwe ' +
      'meldingen krijgen (R-009).',
    audit:
      'De lijst komt per team met dit doel in de audittrail, elke wijziging bij de consulent ook, en een poging die de ' +
      'API inhoudelijk weigert.',
  },
  // De vernietigingslijst (R-035, ADR-0041), `/vernietigingslijst`: `GET /vernietigingslijst` en `.../uitgezonderd` schrijven per getoonde
  // zaak `raadplegen` met het doel `bewaartermijn bewaken`, een akkoord `akkoord op vernietigen` en een uitzondering
  // `uitzonderen van vernietigen`, en een weigering om de inhoud ook (apps/api/src/archief/application/
  // vernietigingslijst.ts; nagekeken op 2026-12-28). De grondslag van het doel is een eigen lezing (doel.ts, [A]).
  vernietigingslijst: {
    code: 'bewaartermijn bewaken',
    uitleg:
      'Je ziet van de afgeronde zaken van jouw teams de categorie, de laatste wijziging, vanaf wanneer ze vernietigd ' +
      'mogen worden en tot en met wanneer de voorziening was toegekend, en van uitgezonderde zaken waarom ze langer ' +
      'blijven; niet de inhoud (Archiefwet 2026, art. 5.3; Wmo 2015, art. 5.3.4).',
    audit:
      'Elke zaak in de lijst komt met dit doel in de audittrail; een akkoord, een uitzondering en een poging die de ' +
      'API inhoudelijk weigert ook.',
  },
  // Het verslag: openen schrijft altijd een auditregel, ook zonder verslag, want er staat van wie de zaak is (R-052); een weigering,
  // elke keer opslaan en elke poging om te delen ook (R-012, R-014; verslag-opstellen.ts, verslag-verstrekken.ts). Een
  // correctie afhandelen (verwerken of niet overnemen) ook, met hetzelfde doel (R-017; correctie-afhandelen.ts, V4).
  verslag: {
    code: 'onderzoek',
    uitleg: 'Je ziet en schrijft het verslag van het onderzoek na deze melding (Wmo 2015, art. 5.1.1 lid 1).',
    audit:
      'Openen komt met dit doel in de audittrail; elke keer opslaan, delen en een correctie afhandelen ook, net als ' +
      'een poging die wordt geweigerd.',
  },
  // [A] Het contactmoment (W8): `POST /contactmomenten` schrijft `contact vastleggen`, maar alleen met een BSN, ook
  // bij een weigering; anoniem geen regel (R-019, GC-033). Registreren (`POST /contactmomenten/:id/melding`) schrijft
  // `melding ontvangen` (application/contactmoment.ts). De grondslag van `contact vastleggen` is een open vraag
  // (domain/doel.ts, B1.2); de balk noemt daarom geen grondslag.
  contactmoment: {
    code: 'contact vastleggen',
    uitleg: 'Je legt een vraag vast die geen melding is (R-019).',
    auditKort: 'Vastleggen met een BSN komt in de audittrail.',
    audit:
      'Met een BSN komt het vastleggen met dit doel in de audittrail, ook als het wordt geweigerd; een anoniem ' +
      'contactmoment niet. Registreren als melding komt erin met het doel melding ontvangen.',
  },
  // Beheer van teams en medewerkers (R-023, ADR-0035), `/beheer`: elke route onder `/beheer/` schrijft
  // `toegang inrichten` (teams-beheren.ts): `raadplegen` per team en per medewerker in de lijsten, `<handeling>
  // geweigerd` of `bezet` bij een weigering, en de trigger van migratie 0026 bij elke wijziging (`toevoegen`,
  // `wijzigen`, `verwijderen`). De grondslag van `toegang inrichten` is een open vraag (domain/doel.ts, BH7); de balk
  // noemt daarom geen grondslag, zoals bij `werk verdelen`.
  beheer: {
    code: 'toegang inrichten',
    uitleg:
      'Je richt de teams in: wie er in welk team zit, met welke rol (R-023). Je ziet de namen van de medewerkers, ' +
      'niet de meldingen.',
    audit:
      'Elk team en elke medewerker in de lijsten komt met dit doel in de audittrail, elke wijziging ook, en een poging ' +
      'die de API weigert.',
  },
  // Eén team (`/beheer/teams/:team`, AUD-075): `raadplegen` en `geschiedenis raadplegen` op het team, en `raadplegen` per medewerker voor de
  // keuzelijst. Kiezen welk team nieuwe zaken krijgt (AUD-017), schrijft `inrichting beheren`, ook bij een weigering; dat staat in de zin
  // over de audit, zoals bij de teamwerkvoorraad.
  beheerTeam: {
    code: 'toegang inrichten',
    uitleg:
      'Je richt dit team in: wie erin zit, met welke rol (R-023). Je ziet ook wat collega’s het laatst aan dit team ' +
      'veranderden, niet de meldingen.',
    audit:
      'Dat je dit team en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke medewerker in de keuzelijst ook, ' +
      'elke wijziging, en een poging die de API weigert. Kies je dat nieuwe meldingen of aanvragen hier binnenkomen, dan is het ' +
      'doel inrichting beheren.',
  },
  // De inrichting van de gemeente (`/beheer/inrichting`, R-050, AUD-014): `raadplegen` op de inrichting.
  // De grondslag van `inrichting beheren` is een open vraag, zoals die van `toegang inrichten`.
  beheerInrichting: {
    code: 'inrichting beheren',
    uitleg: 'Je bekijkt hoe de gemeente is ingericht (R-050), geen meldingen.',
    audit: 'Dat je dit bekijkt, komt met dit doel in de audittrail.',
  },
  // Wie een besluit ondertekent (`/beheer/inrichting/ondertekening/:domein`, R-074, ADR-0052): `raadplegen` en `geschiedenis raadplegen` op de
  // ondertekening van dit domein, `toevoegen` bij elke wijziging, en `<handeling> geweigerd` of `bezet` bij een weigering.
  beheerOndertekening: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert wie de besluiten van dit domein ondertekent (R-074). Je ziet ook welke collega dat het laatst wijzigde, en ' +
      'geen meldingen of aanvragen.',
    audit:
      'Dat je de ondertekening en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging ook, en een poging ' +
      'die de API weigert.',
  },
  // Welke aanbieder welke hulp levert (`/beheer/inrichting/aanbod`, R-075, ADR-0052): `raadplegen` en `geschiedenis raadplegen` op het aanbod, een
  // auditregel per wijziging van een aanbieder, voorziening of product, `raadplegen` bij het nakijken, en `<handeling> geweigerd` of `bezet`.
  beheerAanbod: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert welke aanbieder welke hulp levert (R-075). Je ziet ook welke collega dat het laatst wijzigde, en geen ' +
      'meldingen of aanvragen, alleen hoeveel er zijn.',
    audit:
      'Dat je het aanbod en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging ook, en een poging ' +
      'die de API weigert.',
  },
  // Hoe een team verdeelt (`/beheer/inrichting/verdeelregel/:team`, R-076, ADR-0052): `raadplegen` en `geschiedenis raadplegen` op de verdeelregel
  // van dit team, `raadplegen` bij het nakijken, `toevoegen` bij elke wijziging, en `<handeling> geweigerd` of `bezet`.
  beheerVerdeelregel: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert hoe dit team nieuwe meldingen verdeelt (R-076). Je ziet ook welke collega dat het laatst wijzigde, en geen ' +
      'meldingen, alleen hoeveel er zijn.',
    audit:
      'Dat je de verdeelregel en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging ook, en een poging ' +
      'die de API weigert.',
  },
  // Welk team een wijk heeft (`/beheer/inrichting/wijken`, R-082, ADR-0027): `raadplegen` en `geschiedenis raadplegen` op de wijken van de gemeente,
  // `toevoegen` bij elke wijziging, en `<handeling> geweigerd` of `bezet`.
  beheerWijken: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert welk team de nieuwe meldingen uit een wijk krijgt (R-082). Je ziet ook welke collega dat het laatst wijzigde, en ' +
      'geen meldingen, namen of adressen van inwoners.',
    audit:
      'Dat je de wijken en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging ook, en een poging die de ' +
      'API weigert.',
  },
  // Het gebruik van de schermen (`/beheer/inrichting/gebruik`, R-087, ADR-0054): `raadplegen` op het gebruik van de gemeente, `wijzigen` bij aan- en uitzetten,
  // `gebruikstellers weggooien` bij uitzetten, en `<handeling> geweigerd` of `bezet`.
  beheerGebruik: {
    code: 'inrichting beheren',
    uitleg:
      'Je ziet hoe vaak de schermen en formulieren van de werkplek worden gebruikt (R-087). Je ziet niet wie dat deed, bij welk team ' +
      'of bij welke zaak.',
    audit:
      'Dat je dit bekijkt, komt met dit doel in de audittrail, aanzetten en uitzetten ook, en een poging die de API weigert.',
  },
  // Welke controles er aan staan (`/beheer/inrichting/controles`, R-078 en R-079, ADR-0052): `raadplegen` en `geschiedenis raadplegen` per controle,
  // `raadplegen` bij het nakijken, `toevoegen` bij aanzetten en intrekken, `voorstellen` en `voorstel intrekken`, en `<handeling> geweigerd` of `bezet`.
  beheerControles: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert welke controles er aan staan (R-078 en R-079). Je ziet ook welke collega dat het laatst wijzigde, en geen meldingen of ' +
      'besluiten, alleen hoeveel er vervallen.',
    audit:
      'Dat je de controles en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging en elk voorstel ook, en ' +
      'een poging die de API weigert.',
  },
  // Het beleid voor bijzondere bijstand (`/beheer/inrichting/beleid`, R-080, ADR-0052): `raadplegen` en `geschiedenis raadplegen` op het beleid,
  // `raadplegen` bij het nakijken, `voorstellen` en `voorstel intrekken`, en `<handeling> geweigerd` of `bezet` bij een weigering.
  beheerBeleid: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert het beleid voor bijzondere bijstand (R-080). Je ziet ook welke collega dat het laatst wijzigde, en geen aanvragen.',
    audit:
      'Dat je het beleid en de wijzigingen bekijkt, komt met dit doel in de audittrail, elk voorstel ook, en een poging die de ' +
      'API weigert.',
  },
  // Voorstellen beoordelen (`/beheer/goedkeuren`, R-079 en R-080, ADR-0052): `raadplegen` op de lijst en op elk open voorstel, `goedkeuren` of `afwijzen`, en
  // `<handeling> geweigerd` of `bezet`. De grondslag is een open vraag, zoals die van `inrichting beheren`.
  beheerGoedkeuren: {
    code: 'inrichting goedkeuren',
    uitleg:
      'Je beoordeelt wat een beheerder voorstelt (R-079 en R-080). Je ziet wie het voorstelt en waarom, en geen meldingen of besluiten, ' +
      'alleen hoeveel er vervallen.',
    audit:
      'Dat je de voorstellen bekijkt, komt met dit doel in de audittrail, elk oordeel ook, en een poging die de API weigert.',
  },
  // Vanaf hoeveel dagen een termijn op `let op` staat (`/beheer/inrichting/signaalgrenzen`, R-077, ADR-0052): `raadplegen` en `geschiedenis raadplegen`
  // per grens, `raadplegen` bij het nakijken, `toevoegen` bij elke wijziging, en `<handeling> geweigerd` of `bezet`.
  beheerSignaalgrenzen: {
    code: 'inrichting beheren',
    uitleg:
      'Je beheert vanaf hoeveel dagen een termijn op “Let op” staat (R-077). Je ziet ook welke collega dat het laatst ' +
      'wijzigde, en geen meldingen of aanvragen, alleen hoeveel er zijn.',
    audit:
      'Dat je de signaalgrenzen en de wijzigingen bekijkt, komt met dit doel in de audittrail, elke wijziging ook, en een poging ' +
      'die de API weigert.',
  },
  // Besluit voorbereiden (W6), `/meldingen/:id/besluit`: `GET /meldingen/:id/beschikking`, het concept opslaan en
  // aanbieden schrijven `besluit voorbereiden` (beschikking-voorbereiden.ts), een aanvraag registreren ook
  // (aanvraag-registreren.ts); elk ook bij een weigering. Nagekeken op 2026-12-10. De grondslag volgt doel.ts: B-001
  // art. 5.1.1 lid 1, voor art. 2.3.5.
  besluitVoorbereiden: {
    code: 'besluit voorbereiden',
    uitleg:
      'Je ziet de aanvraag bij deze melding en bereidt het besluit erop voor (Wmo 2015, art. 5.1.1 lid 1, voor ' +
      'art. 2.3.5).',
    audit:
      'Deze raadpleging komt met dit doel in de audittrail; een aanvraag registreren, het concept opslaan en ' +
      'aanbieden ook.',
  },
  // `GET /meldingen/:id/einde` en wat daaronder valt (zaakeinde.controller.ts). Nagekeken op 2027-01-01.
  zaakeinde: {
    code: 'besluit voorbereiden',
    uitleg:
      'Je ziet hoe deze zaak eindigde en legt vast dat je haar doorstuurt, sluit of weer opent (Wmo 2015, art. 5.1.1 lid 1, voor ' +
      'art. 2.3.5).',
    audit:
      'Openen, doorsturen, sluiten, weer openen en een brief openen komen met dit doel in de audittrail, zonder de reden of de ontvanger.',
  },
  // Besluiten (PL6), `/besluiten` en `/besluiten/:aanvraag`: `GET /besluiten` schrijft per getoonde zaak `raadplegen`
  // met het doel van de rol waarmee ze getoond wordt: `besluit toetsen` voor wat op de toets wacht, `besluit nemen`
  // voor wat op vaststellen wacht (besluiten.ts, vaststellen.ts; nagekeken op 2026-12-10). [A] Een scherm met twee
  // doelen, zonder het doel als veld in de API: het tweede staat in de zin over de audit, zoals bij de
  // teamwerkvoorraad. De grondslag van beide doelen is een eigen lezing (doel.ts, ADR-0037 optie 6A).
  besluitToetsen: {
    code: 'besluit toetsen',
    uitleg:
      'Je ziet de conceptbeschikkingen die op de toets wachten, met de aanvraag, het verstrekte verslag en het ' +
      'concept (Wmo 2015, art. 5.1.1 lid 1, voor art. 2.3.5; R-029).',
    audit:
      'Elke zaak die je ziet komt met dit doel in de audittrail, goedkeuren en terugsturen ook. Heb je ook de rol ' +
      'besluitvormer, dan komt wat op vaststellen wacht erin met het doel besluit nemen.',
  },
  besluitNemen: {
    code: 'besluit nemen',
    uitleg:
      'Je ziet de conceptbeschikkingen die op vaststellen wachten, met de aanvraag, het verstrekte verslag en het ' +
      'concept (Wmo 2015, art. 5.1.1 lid 1, voor art. 2.3.5; R-030).',
    audit: 'Elke zaak die je ziet komt met dit doel in de audittrail, vaststellen en bekendmaken ook.',
  },
  // Bijzondere bijstand (R-072 van inkomen): `GET /inkomen/werkvoorraad`, `GET /inkomen/aanvragen/:id`, een document ophalen en oppakken schrijven
  // `bijstand beoordelen` (bijstand-behandelen.ts); `GET /inkomen/teams` en toewijzen `inkomen werk verdelen` (inkomenswerk-verdelen.ts).
  // Nagekeken op 2026-12-26. De grondslag volgt inkomen-doelen.ts: B-073 art. 35 lid 1. Die van het verdelen is een open vraag, zoals bij de Wmo.
  bijstandswerkvoorraad: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je ziet de aanvragen voor bijzondere bijstand die aan jou zijn toegewezen (Participatiewet, art. 35 lid 1). ' +
      'Elke aanvraag in de lijst telt als een raadpleging.',
  },
  bijstandszaak: {
    code: 'bijstand beoordelen',
    uitleg: 'Je ziet wat je nodig hebt om deze aanvraag te beoordelen (Participatiewet, art. 35 lid 1).',
    audit:
      'Deze raadpleging komt met dit doel in de audittrail; een document ophalen, oppakken en om stukken vragen ook.',
  },
  // `GET .../beoordeling` en alles wat dat scherm vastlegt (bijstand-beoordelen.ts), en `GET .../berekening`, op proef en vastleggen
  // (bijstand-berekenen.ts). Nagekeken op 2026-12-26.
  bijstandsbeoordeling: {
    code: 'bijstand beoordelen',
    uitleg: 'Je beoordeelt of de inwoner recht heeft op bijzondere bijstand (Participatiewet, art. 35 lid 1).',
    audit: 'Openen en vastleggen komen met dit doel in de audittrail, zonder bedragen of toelichting.',
  },
  bijstandsberekening: {
    code: 'bijstand beoordelen',
    uitleg: 'Je rekent uit welk deel van de kosten de inwoner zelf draagt (Participatiewet, art. 35 lid 1).',
    audit: 'Openen, rekenen en vastleggen komen met dit doel in de audittrail, zonder bedragen.',
  },
  // `GET .../besluit`, opslaan en aanbieden (bijstandsbesluit-voorbereiden.ts), en de verzending per post (bijstandsbesluit-versturen.ts). Nagekeken op
  // 2026-12-26.
  bijstandsbesluitVoorbereiden: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je bereidt het besluit over bijzondere bijstand voor (Participatiewet, art. 35 lid 1). Een ander stelt het vast.',
    audit: 'Openen, opslaan, aanbieden en versturen komen met dit doel in de audittrail, zonder bedrag of motivering.',
  },
  // `GET /inkomen/aanvragen/:id/betaling`, het rekeningnummer en de vervangende betaling (rekeningnummer-wijzigen.ts). Nagekeken op 2026-12-27.
  bijstandsrekening: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je ziet hoe het met de betaling van bijzondere bijstand staat, en legt een ander rekeningnummer vast (Algemene wet bestuursrecht, art. 4:87 en 4:89).',
    audit: 'Openen en vastleggen komen met dit doel in de audittrail, zonder rekeningnummer.',
  },
  // `GET .../vervolg`, een gegeven vastleggen en een taak afhandelen (bijstand-vervolgen.ts), en `GET .../vervolgbesluit`, opslaan en aanbieden
  // (vervolgbesluit-voorbereiden.ts) en de verzending (bijstandsbesluit-versturen.ts). Nagekeken op 2026-12-27.
  bijstandsvervolg: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je ziet wat er na de toekenning van bijzondere bijstand bekend werd, en of er iets terug te vorderen is (Participatiewet, art. 35 lid 1 en art. 58).',
    audit: 'Openen, vastleggen en afhandelen komen met dit doel in de audittrail, zonder bedragen of toelichting.',
  },
  bijstandsvervolgbesluit: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je bereidt een besluit over het terugvorderen van bijzondere bijstand voor (Participatiewet, art. 58). Een ander stelt het vast.',
    audit: 'Openen, opslaan, aanbieden en versturen komen met dit doel in de audittrail, zonder bedrag of motivering.',
  },
  // `GET .../dossier` en sluiten (dossier-sluiten.ts). Nagekeken op 2026-12-27.
  bijstandsdossier: {
    code: 'bijstand beoordelen',
    uitleg:
      'Je ziet of het dossier dicht kan, en hoe lang de gemeente het bewaart (Participatiewet, art. 35 lid 1; Archiefwet).',
    audit: 'Openen en sluiten komen met dit doel in de audittrail.',
  },
  // `GET /inkomen/besluiten` en alles onder `/inkomen/besluiten/:id` (bijstandsbesluiten.ts). Nagekeken op 2026-12-26.
  bijstandsbesluitNemen: {
    code: 'inkomensbesluit nemen',
    uitleg:
      'Je stelt besluiten over bijzondere bijstand vast die een consulent voorbereidde (Participatiewet, art. 35 lid 1).',
    audit:
      'Elk besluit dat je ziet komt met dit doel in de audittrail; een document ophalen, vaststellen en terugsturen ook.',
  },
  // `GET /inkomen/betalingen`, de aansluiting, vrijgeven, opnieuw laten aanbieden en buiten het systeem betaald (bijstand-betalen.ts), en alles onder
  // `/inkomen/betaalstop` (betalen-hervatten.ts). Nagekeken op 2026-12-27. De grondslag volgt inkomen-doelen.ts: B-007 art. 4:87 en 4:89.
  bijstandBetalen: {
    code: 'bijstand betalen',
    uitleg:
      'Je geeft betalingen van bijzondere bijstand vrij (Algemene wet bestuursrecht, art. 4:87 en 4:89). Je ziet aan wie, niet waarvoor.',
    audit:
      'Elke betaling die je ziet komt met dit doel in de audittrail, zonder bedrag of rekeningnummer; alles wat je ermee doet ook. Van de aansluiting staat er alleen welke maand je bekeek.',
  },
  bijstandteam: {
    code: 'inkomen werk verdelen',
    uitleg:
      'Je ziet van de aanvragen van jouw teams de termijn, de stand en aan wie ze zijn toegewezen, niet van wie ze zijn ' +
      'of wat erin staat (R-072 van inkomen).',
    audit: 'Elk team en elke aanvraag in de lijst komt met dit doel in de audittrail; elke toewijzing ook.',
  },
  // Waar ligt het werk (ADR-0053): `GET /inkomen/teams/stappen` schrijft per team `stappen raadplegen`, en `GET /inkomen/teams/:team/stappen/:stap` per
  // aanvraag `raadplegen` (inkomensstappen-bekijken.ts; nagekeken op 2026-12-30).
  bijstandsstappen: {
    code: 'inkomen werk verdelen',
    uitleg:
      'Je ziet per stap hoeveel aanvragen van jouw teams er liggen en hoelang de langst wachtende, niet welke aanvragen ' +
      'en niet van welke consulent (R-085 van inkomen).',
    audit: 'Deze raadpleging komt per team met dit doel in de audittrail.',
  },
  bijstandszakenInStap: {
    code: 'inkomen werk verdelen',
    uitleg:
      'Je ziet van de aanvragen in deze stap het nummer, hoelang ze er liggen en de termijn, niet de inhoud en niet ' +
      'van welke consulent ze zijn (R-085 van inkomen).',
    audit: 'Elke aanvraag in de lijst komt met dit doel in de audittrail.',
  },
  // `POST /inkomen/aanvragers/opzoeken` en `POST /inkomen/papieren-aanvragen` (papieren-aanvraag-aannemen.ts, R-097). Nagekeken op 2027-01-02.
  papierenAanvraag: { code: 'bijstandsaanvraag aannemen', ...AANNEMEN },
  papierenAanvraagAlsTeamleider: { code: 'bijstandsaanvraag aannemen als teamleider', ...AANNEMEN },
  // `GET /inkomen/vernietigingslijst`, akkoord geven en uitzonderen (vernietigingslijst.ts van inkomen, R-073). Nagekeken op 2026-12-27.
  bijstandsvernietigingslijst: {
    code: 'bewaartermijn inkomen bewaken',
    uitleg:
      'Je ziet van de gesloten dossiers van jouw team de categorie, wanneer ze gesloten zijn en vanaf wanneer ze vernietigd mogen worden, niet van wie ze ' +
      'zijn of wat erin staat (Archiefwet 2026, art. 5.3; R-073 van inkomen).',
    audit:
      'Elk dossier in de lijst komt met dit doel in de audittrail; een akkoord, een uitzondering en een weigering ook.',
  },
  // Jeugd (R-041 van jeugd): `GET /jeugd/werkvoorraad`, `GET /jeugd/aanvragen/:id` en oppakken schrijven `jeugdhulp
  // beoordelen` (jeugdzaken-behandelen.ts); `GET /jeugd/teams` en toewijzen `jeugd werk verdelen` (jeugdwerk-verdelen.ts).
  // Nagekeken op 2026-12-22. De grondslag volgt jeugd-doelen.ts: B-024 art. 7.4.0 lid 1, voor art. 2.3. Die van `jeugd
  // werk verdelen` is een open vraag; de balk noemt daarom geen grondslag, zoals bij `werk verdelen`.
  jeugdwerkvoorraad: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet de aanvragen voor jeugdhulp die aan jou zijn toegewezen (Jeugdwet, art. 7.4.0 lid 1, voor art. 2.3). ' +
      'Elke aanvraag in de lijst telt als een raadpleging.',
  },
  jeugdzaak: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet wat je nodig hebt om deze aanvraag voor jeugdhulp te beoordelen (Jeugdwet, art. 7.4.0 lid 1, voor ' +
      'art. 2.3).',
    audit: 'Deze raadpleging komt met dit doel in de audittrail; wat je over het gezag vastlegt en een blokkade ook.',
  },
  // R-042 van jeugd: `GET` en `PUT /jeugd/aanvragen/:id/beoordeling` (beoordelen.ts) en de routes onder
  // `/jeugd/aanvragen/:id/documenten` (jeugddocumenten-consulent.ts), ook bij een weigering. Nagekeken op 2026-12-22.
  jeugdbeoordeling: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet en schrijft de beoordeling van deze aanvraag voor jeugdhulp (Jeugdwet, art. 7.4.0 lid 1, voor art. 2.3).',
    audit: 'Openen en elke keer opslaan komen met dit doel in de audittrail, zonder wat je schreef.',
  },
  // R-113 van jeugd: `GET` en `PUT /jeugd/aanvragen/:id/verwijzing` (verwijzing-toetsen.ts), ook bij een weigering. Nagekeken op 2027-01-02.
  jeugdverwijzing: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet het verzoek van de aanbieder na een verwijzing en schrijft de toets (Jeugdwet, art. 7.4.0 lid 1, voor art. 2.3).',
    audit: 'Openen en elke keer opslaan komen met dit doel in de audittrail, zonder wat je schreef.',
  },
  jeugddocumenten: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet de documenten bij deze aanvraag voor jeugdhulp (Jeugdwet, art. 7.4.0 lid 1, voor art. 2.3). Elk document ' +
      'in de lijst telt als een raadpleging.',
    audit: 'Deze raadpleging komt met dit doel in de audittrail; toevoegen, ophalen en vrijgeven ook.',
  },
  // R-043 van jeugd: `GET` en `PUT /jeugd/aanvragen/:id/besluit` en aanbieden (besluit-voorbereiden.ts); de routes onder
  // `/jeugd/besluiten` (jeugdbesluiten.ts), ook bij een weigering. Nagekeken op 2026-12-22.
  jeugdbesluitVoorbereiden: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet en schrijft het concept van het besluit op deze aanvraag voor jeugdhulp (Jeugdwet, art. 7.4.0 lid 1, voor ' +
      'art. 2.3).',
    audit:
      'Openen, elke keer opslaan, aanbieden en per post versturen komen met dit doel in de audittrail, zonder wat je schreef.',
  },
  // `GET /jeugd/aanvragen/:id/einde` en wat daaronder valt (jeugdzaakeinde.controller.ts). Nagekeken op 2027-01-01.
  jeugdzaakeinde: {
    code: 'jeugdhulp beoordelen',
    uitleg:
      'Je ziet hoe deze zaak eindigde en legt vast dat je haar doorstuurt, sluit of weer opent (Jeugdwet, art. 7.4.0 lid 1, voor ' +
      'art. 2.3).',
    audit:
      'Openen, doorsturen, sluiten, weer openen en een brief openen komen met dit doel in de audittrail, zonder de reden of de ontvanger.',
  },
  jeugdbesluitNemen: {
    code: 'jeugdbesluit nemen',
    uitleg:
      'Je ziet wat je nodig hebt om op een aanvraag voor jeugdhulp te besluiten (Jeugdwet, art. 2.3; Awb, art. 3:41, ' +
      '3:46 en 10:3).',
    audit: 'Elk besluit dat je ziet komt met dit doel in de audittrail, vaststellen en bekendmaken ook.',
  },
  jeugdteam: {
    code: 'jeugd werk verdelen',
    uitleg:
      'Je ziet van de aanvragen van jouw Jeugdteams de datums, de stand en bij wie ze liggen, niet de inhoud, en je ' +
      'verdeelt het werk (R-041 van jeugd).',
    audit:
      'Elk team en elke aanvraag in de lijst komt met dit doel in de audittrail, elke toewijzing en overdracht aan ' +
      'een ander team ook, een verzoek van een aanbieder zonder zaak, en een poging die de API inhoudelijk weigert.',
  },
  // Waar ligt het werk (ADR-0053): `GET /jeugd/teams/stappen` schrijft per team `stappen raadplegen`, en `GET /jeugd/teams/:team/stappen/:stap` per
  // aanvraag `raadplegen` (jeugdstappen-bekijken.ts; nagekeken op 2026-12-30).
  jeugdstappen: {
    code: 'jeugd werk verdelen',
    uitleg:
      'Je ziet per stap hoeveel aanvragen van jouw teams er liggen en hoelang de langst wachtende, niet welke aanvragen ' +
      'en niet van welke consulent (R-084 van jeugd).',
    audit: 'Deze raadpleging komt per team met dit doel in de audittrail.',
  },
  jeugdzakenInStap: {
    code: 'jeugd werk verdelen',
    uitleg:
      'Je ziet van de aanvragen in deze stap het nummer, hoelang ze er liggen en de termijn, niet de inhoud en niet ' +
      'van welke consulent ze zijn (R-084 van jeugd).',
    audit: 'Elke aanvraag in de lijst komt met dit doel in de audittrail.',
  },
  // Werk overdragen bij Jeugd (AUD-069), `/jeugd/team/overdragen`: `GET /jeugd/mijn-teams` en `POST /jeugd/teams/:team/overdragen`
  // (jeugdwerk-verdelen.ts; nagekeken op 2026-12-25), met dezelfde regels als bij de Wmo hierboven.
  jeugdOverdragen: {
    code: 'jeugd werk verdelen',
    uitleg:
      'Je draagt het werk van een consulent over aan een andere consulent in hetzelfde Jeugdteam, met een reden (R-041 ' +
      'van jeugd). Je ziet de namen van de consulenten van jouw teams, niet de inhoud van de aanvragen.',
    audit:
      'De namen komen per team met dit doel in de audittrail, elke overgedragen aanvraag ook, en een poging die de API ' +
      'inhoudelijk weigert.',
  },
} as const satisfies Record<string, Doel>;

/** Wat er in de uitleg bij komt als de gemeente telt welke schermen gebruikt worden (R-087, ADR-0054). */
export const WAT_WE_TELLEN =
  'Je gemeente telt per week hoe vaak dit scherm wordt geopend en bij welk veld iemand stopt met een formulier. ' +
  'Er staat niet bij wie dat was, bij welke zaak of hoe laat. De beheerder van je gemeente ziet de aantallen.';

export function Doelbalk({ doel, telt = false }: { doel: Doel; telt?: boolean }) {
  const uitlegId = useId();
  const [open, zetOpen] = useState(false);
  return (
    <div className="doelbalk">
      <p>
        <strong>Doel: {doel.code}.</strong> {doel.auditKort ?? 'Elke raadpleging komt in de audittrail.'}{' '}
        <button type="button" aria-expanded={open} aria-controls={uitlegId} onClick={() => zetOpen(!open)}>
          Meer over dit doel
        </button>
      </p>
      <p id={uitlegId} hidden={!open}>
        {doel.uitleg} {doel.audit ?? 'Deze raadpleging komt met dit doel in de audittrail.'}
        {telt && ` ${WAT_WE_TELLEN}`}
      </p>
    </div>
  );
}
