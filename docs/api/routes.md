# Routes van de API

Elke route van `apps/api`, met de rol, de weigeringen en de regel of het ADR erachter. Voeg een nieuwe of gewijzigde
route hier toe, niet in `CLAUDE.md`. De routes van de BFF staan in `.claude/rules/bff.md`.

## Starten

`pnpm --filter @uitvoeringsplatform/api start`: API na `pnpm build`, op `127.0.0.1:3000` (`HOST`, `PORT`); elke
databaseverbinding krijgt `lock_timeout` (`DB_LOCK_TIMEOUT_MS`, standaard 5000, ook voor `migreer`); wacht een verzoek
te lang op een lock, dan 503 met `Retry-After: 2` en een auditregel `<handeling> bezet` (ADR-0033, aanvulling
2026-11-14); een query van de API stopt na dertig seconden (`DB_STATEMENT_TIMEOUT_MS`, standaard 30000, niet voor `migreer`,
`vernietig` en de verzenders), dan 503 met `Retry-After: 30`, zonder auditregel (ADR-0033, aanvulling 2026-12-25); `GET /health` geeft 200 zonder token (liveness, zonder database), `GET /gereed` zonder token 200 zolang
minstens één gemeente te bedienen is en anders 503, met alleen de status (readiness, ADR-0014, aanvulling 2026-12-23);
geeft de database van een gemeente geen verbinding, of loopt haar schema achter op de code, dan krijgt elke route met een
token van die gemeente 503 met `Retry-After: 30`; de log noemt de gemeente en de reden, het antwoord niet;
elke andere route vereist een token uit de realm van een gemeente (ADR-0014); vereist de databasevariabelen
(`DB_HOST`, `DB_PORT`, `GEMEENTEN` en per gemeente `APP_`, `TEAMBEHEER_` en `INKOMEN_<NAAM>_PASSWORD`), `KEYCLOAK_URL` en `API_AUDIENCE` in `.env`.

Elk antwoord van API en BFF heeft `Cache-Control: no-store`, op één plek in `pasInstellingenToe` (VS1). nginx zet ook
`no-store` op de HTML van werkplek en portaal (niet op `/assets/`), zodat geen scherm in de back/forward-cache komt
(VS8).

Elk antwoord dat een zaak noemt, heeft naast het ID ook `zaaknummer` (zoals `2026-000123`; R-051). Dat nummer is alleen om te tonen: elke route
wijst een zaak aan met het ID, en er is geen route die op nummer zoekt.

## Algemeen

- `GET /ik`: voor elke rol uit de realms: elke medewerker, ook met alleen `toetser` of `besluitvormer` (ADR-0037) of een rol van
  Jeugd of Inkomen, een inwoner, zonder BSN (ADR-0026), de beheerder (ADR-0035) en de goedkeurder (ADR-0052). De eerste keer dat een
  medewerker hier komt, legt de API vast dat er met het account is ingelogd (AUD-018)
- `GET /gebruik`: elke medewerkersrol; of de gemeente telt welke schermen gebruikt worden, voor een rol van deze gebruiker met minstens vijf medewerkers:
  `{ tellen }` (R-087, ADR-0054). Geen auditregel
- `POST /gebruik`: elke medewerkersrol; telt één gebeurtenis (`geopend` met `scherm`; `begonnen` of `opgeslagen` met `formulier`; `gestopt` of `tegengehouden` ook met
  `bij`). 400 bij elk ander veld, anders altijd 204, ook als het tellen uit staat of de naam niet op de lijst staat. Geen auditregel, en niets over de gebruiker in de opslag

## Wmo: meldingen en verslag

- `GET /werkvoorraad` en `GET /meldingen/:id` (consulent, alleen toegewezen meldingen, audit per melding; na de eerste
  verstrekking van het verslag de termijnstatus `onderzoek uitgevoerd`, in de werkvoorraad onderaan, besluit 9; met
  een aanvraag loopt de beslistermijn: het veld `termijn` noemt welke termijn `einddatum` en `termijnstatus`
  beschrijven, R-027; de detailroute geeft ook `cliënt`, naam en geboortedatum van de cliënt (R-052), `vorigeConsulent` (van wie de melding kwam: een naam, een onbekende
  naam of null, R-010), de hulpvraag, of het onderzoek is uitgevoerd en de taken met hun
  afgeleide eigenaar, R-011, R-013, ADR-0029, en `bewaring`: de categorie uit het selectiebesluit, de grondslag, de
  laatste wijziging en de vroegste dag van vernietigen, afgeleid uit de audit, of null bij "geen categorie" (R-034,
  ADR-0040; migratie 0037); optioneel `?peildatum=JJJJ-MM-DD`, ADR-0015). De werkvoorraad geeft per melding ook `wachtOp`, wie nu aan zet is
  (`consulent`, `inwoner`, `toetser`, `besluitvormer`; R-004), en `taken`, de soorten van de open taken
- `GET /werkvoorraad/afgerond` (consulent: de eigen meldingen die in de laatste zes weken zijn afgerond of gesloten, R-004; per melding `id`, `zaaknummer`,
  `meldingsdatum`, `afgerondOp` en `wijze`: `besluit bekendgemaakt`, `aanvraag ingetrokken`, `doorgestuurd` of `zaak gesloten`, met een auditregel; optioneel `?peildatum=JJJJ-MM-DD`)
- `POST /meldingen/:id/oppakken` (consulent, R-004; 409 als de melding niet meer kan worden opgepakt)
- `GET` en `PUT /meldingen/:id/verslag` (het concept van het verslag, consulent met toewijzing, R-012, ADR-0028; `cliënt`,
  R-052; zonder verslag één auditregel op de melding). De `GET` geeft ook `zaakkop`: de status en de termijn zoals in de werkvoorraad, met
  een optionele `?peildatum=JJJJ-MM-DD`; zo ook bij de documenten en de beschikking (R-052, AUD-060).
  PUT vereist de gelezen `conceptversie` of null bij eerste opslag. Ontbrekend geeft 400, verouderd 409
  met reden `concept veranderd`.
- `POST /meldingen/:id/verslag/verstrekken` (R-014; met `bijgewerkt` van het concept zoals opgehaald; 422 zonder
  volledig verslag of zonder instemming van de cliënt met het portaal, 409 als het al verstrekt is, of met de reden
  `concept veranderd` als het concept intussen is opgeslagen, B5)
- `POST /meldingen/:id/verslag/correcties/:correctie/verwerken` (met de onderwerpen en `bijgewerkt`: een nieuwe
  versie) en `.../niet-overnemen` (met uitleg) (R-017; 422 bij een invoerfout of zonder wijziging, 409 als het verzoek
  al is afgehandeld of met de reden `concept veranderd`)
- `GET /meldingen/:id/verslag/versies/:versie/verschillen` (wat er veranderde ten opzichte van de vorige versie, per
  onderwerp, met een auditregel per opvraging; versie 1 of een onbekende versie 404, R-017, #273)

## Wmo: documenten

- `POST /meldingen/:id/documenten` (soort, herkomst, onderwerp en de inhoud als base64; PDF, JPEG of PNG tot 5 MB; met
  het persoonlijk plan de routes met een body tot 7 MB, één per app, R-018, ADR-0030; het concept van het verslag en
  verwerken tot 1 MB, `VERSLAG_JSON_LIMIET` in API en BFF; elke andere route de standaard; optioneel `inzending`, een
  uuid: dezelfde nog een keer geeft hetzelfde document, of 409 `al ontvangen` als er iets anders in staat, ADR-0046)
- `GET /meldingen/:id/documenten` (`{ zaaknummer, cliënt, zaakkop, documenten }`; audit per document, of één op de melding als de lijst leeg is; elk document met `bewaring`: de categorie, de grondslag en de
  vroegste dag van vernietigen van de zaak, R-034)
- `GET /meldingen/:id/documenten/:doc` (de inhoud als bijlage)
- `POST /meldingen/:id/documenten/:doc/vrijgeven` (409 als het al vrijgegeven is)

## Contactmomenten

- `POST /contactmomenten` (consulent; anoniem of aan een bekende persoon, R-019; 400 als een opgegeven BSN geen negen
  cijfers heeft of de elfproef niet haalt, R-006)
- `POST /contactmomenten/:id/melding` (registreren als melding met het tijdstip van het contactmoment, en de
  ontvangstbevestiging als bericht als de cliënt al instemde met het portaal, besluit 10; 404, 409 of 422)

Op de meldingroutes is elke weigering 404 met een auditregel, ook zonder rol consulent (`@ToegangInUseCase`,
ADR-0020), behalve voor een inwoner: 403.

## Teams, verdelen en overdragen

- `GET /teamwerkvoorraad` (teamleider, alleen de teams waarvan je teamleider bent, audit per melding; optioneel
  `?peildatum=JJJJ-MM-DD`, ADR-0020); per melding ook `wachtOp`, wie nu aan zet is (R-004), ook de `teamleider` zelf, en `waaromBijTeam`
  (`wijk`, `geen team bij de wijk`, `wijk onbekend`, `ander team` of `null`; R-082); in `emailNietVerstuurd` het ID en het zaaknummer van de meldingen waarbij de e-mail na 48 uur nog niet weg is, met
  een eigen auditregel als de melding niet in de lijst staat (R-021)
- `GET /teamwerkvoorraad/stappen` (teamleider; per eigen team en per stap het aantal zaken en de dagen van de langst wachtende, met één auditregel
  `stappen raadplegen` per team; optioneel `?peildatum=JJJJ-MM-DD`; R-083, ADR-0053). Per stap ook `duurde` en per team `terugblik` met `geheel`, `gemeente` en `inwoner`: over wat
  klaar kwam sinds `terugblikVanaf` het `aantal` zaken, en in dagen `meestal` en `negenVanTien`, of null bij minder dan vijf zaken (R-086)
- `GET /teams/:team/stappen/:stap` (teamleider van dat team; de zaken in de stap, de langst wachtende eerst, met `zaaknummer`, `dagen` en de termijn, nooit
  wie de zaak heeft; audit per zaak; optioneel `?peildatum`; 404 met een auditregel op het team als je er geen teamleider van bent; R-083)
- `POST /meldingen/:id/herverdelen` (teamleider van het team, met `van` (verplicht: bij wie de melding lag in de
  lijst, of null), `naar`, `reden`, `toelichting`; 404 of 422 met een auditregel, ook 422 als `naar` de huidige
  consulent is of als er een reden meekomt bij een melding zonder consulent, R-010; 409 met de reden `toewijzing veranderd` en een auditregel als de melding niet meer bij `van`
  ligt, besluit 11)
- `POST /meldingen/:id/ander-team` (teamleider van het team, met `van` (verplicht, zoals hierboven), `naar` (het ID van het andere team), `reden`,
  `toelichting`; 200 met `melding` en `team`; 404, 409 en 422 met een auditregel, zoals bij herverdelen; R-010, AUD-017)
- `POST /teams/:team/overdragen` (`van`, `naar`, `reden`; 200 met `team`, `consulent` en van elke melding het ID en het zaaknummer; zonder rol teamleider 403, 422 als `van` gelijk is aan
  `naar`, ADR-0027)
- `GET /mijn-teams` (teamleider): de eigen teams met hun consulenten op naam, in `andereTeams` waar een melding heen kan, en in `verdeling` hoe het team vandaag
  nieuwe meldingen verdeelt (`caseload` of `geen`; R-076); een auditregel per eigen team (ADR-0034)
- `GET /teams/:team/afwezigheid` (teamleider van het team): de consulenten van het team en hun afwezigheid die nu loopt of nog komt; één auditregel
  op het team (R-009, AUD-069)
- `POST /teams/:team/afwezigheid` (`medewerker`, `van`, optioneel `totEnMet`; 201), `POST .../:id/einddatum` (`totEnMet`, `null` als de laatste dag
  weer onbekend is) en `POST .../:id/verwijderen` (zonder inhoud; geeft `id`). Een ander veld, zoals een reden, is een 400; een datum die niet kan of
  een periode die samenvalt met een andere is een 422 met `reden`; geen teamleider, geen consulent van het team of een periode die voorbij is, is een
  404; 503 als een ander net hetzelfde doet. Elke weigering behalve de 400 geeft een auditregel op het team

## Beheer van teams en medewerkers

Beheer (rol `beheerder`, R-023, ADR-0035; als `teambeheer_<gemeente>`, `TEAMBEHEER_<NAAM>_PASSWORD`):

- `GET /beheer/teams` (alle teams met de leden op naam en rol, of elk ooit inlogde, en in `ontvangtNieuweZaken` of nieuwe zaken er binnenkomen; een
  auditregel per team)
- `GET /beheer/teams/:team` (`team`, zoals in de lijst; `wijzigingen`: hoogstens twintig, de laatste eerst, met `soort`, `tijdstip`, `door`, `lid`,
  `rol`, `naam` en `naamOud`; `meer`: of er oudere zijn; `door` is leeg bij de beheerrol en heeft anders `id` en `naam`, uit de inlog (GC-291); auditregels `raadplegen` en `geschiedenis raadplegen` op
  het team; AUD-075)
- `GET /beheer/medewerkers` (ook of elk ooit inlogde; een auditregel per medewerker)
- `POST /beheer/teams` (`naam`, optioneel `domein`: `wmo`, `jeugd` of `inkomen`; het ID maakt het systeem)
- `PUT /beheer/teams/:team/naam`
- `POST /beheer/teams/:team/nieuwe-zaken` (zonder body: nieuwe zaken van het domein komen voortaan hier binnen; 422 `team zonder teamleider` of
  `domein staat uit`; doel `inrichting beheren`, AUD-017)
- `POST /beheer/teams/:team/leden` en `.../leden/beeindigen` (`medewerker`, `rol`; 422 `nog werk in dit team` of
  `laatste teamleider`, BH8; een afgeronde melding met een open taak telt als werk, migratie 0036)
- `POST /beheer/medewerkers` (`id` in de vorm van een UUID, `naam`)
- `PUT /beheer/medewerkers/:medewerker/naam`
- `GET /beheer/inrichting` (alleen lezen: `instelling`, leeg als ze ontbreekt, `voorzieningen`, `producten`, `aanbieders`, `bewaartermijnen`,
  `inkomensbedragen` (elk een heel getal in zijn `eenheid`; wat nu geldt en wat nog komt), `verdeelregels`, `signaalgrenzen` (per `termijn` de `dagen` van vandaag), en `laatstGewijzigd` per onderdeel; doel `inrichting beheren`; een auditregel `raadplegen` op de inrichting;
  R-050, AUD-014). Een product en een aanbieder dragen `laatsteDag`, `null` zonder einde (AUD-071). `instelling.ondertekening` en
  `producten` zijn die van vandaag. `instelling.eigenMogelijkheden` draagt het `artikel` uit de verordening jeugdhulp, of is null als Jeugd uit staat (R-093 van jeugd)
- `GET /beheer/inrichting/ondertekening/:domein` (`wmo`, `jeugd` of `inkomen`; wie een besluit ondertekent: `nu`, `gepland` (elk met `ingangsdag`),
  `aangeboden`: hoeveel aangeboden besluiten de ondertekening van nu hebben, `wijzigingen`: hoogstens twintig, de laatste eerst, met `soort`
  (`beginstand`, `vastgelegd` of `ingetrokken`), `tijdstip` en `door`, en `meer`; doel `inrichting beheren`; auditregels `raadplegen` en
  `geschiedenis raadplegen` op de ondertekening van het domein; R-074, ADR-0052)
- `POST /beheer/inrichting/ondertekening/:domein` (`functie`, `mandaatbesluit`, `ingangsdag`; 200 met `domein`, `nu` en `gepland`; 422 `functie ongeldig`,
  `mandaatbesluit ongeldig`, `dag in het verleden` of `niets veranderd`; 503 als een ander net hetzelfde doet; R-074)
- `POST /beheer/inrichting/ondertekening/:domein/intrekken` (`ingangsdag`; haalt weg wat er op die dag zou ingaan; 422 `geen geplande wijziging`; R-074)
- `GET /beheer/inrichting/aanbod` (welke aanbieder welke hulp levert: `aanbieders`, `voorzieningen` van de Wmo en `jeugdproducten` (`null` als Jeugd uit
  staat), de laatste twee met `nu` en `gepland` (elk met `ingangsdag`), `categorieen` om uit te kiezen, `wijzigingen`: hoogstens twintig, de laatste eerst,
  en `meer`; doel `inrichting beheren`; auditregels `raadplegen` en `geschiedenis raadplegen` op het aanbod; R-075, ADR-0052)
- `POST /beheer/inrichting/aanbod` (één wijziging; `soort` zegt welke en welke velden erbij horen: `aanbieder toevoegen`, `aanbieder hernoemen`, `laatste dag aanbieder`,
  `voorziening toevoegen`, `voorziening hernoemen`, `product wijzigen`, `jeugdproduct wijzigen`, `laatste dag product` of `geplande wijziging intrekken`; 200 met het `id` waar ze
  over ging; 422 met een reden uit R-075; 503 als een ander net het aanbod wijzigt)
- `POST /beheer/inrichting/aanbod/gevolgen` (dezelfde invoer en dezelfde weigeringen, zonder iets vast te leggen; `vervallen`: hoeveel aangeboden besluiten er
  door de wijziging vervallen, en `zonderBesluit`: hoeveel aanvragen om deze voorzieningen nog geen besluit hebben, `null` buiten de Wmo; auditregel `raadplegen`)
- `GET /beheer/inrichting/verdeelregel/:team` (hoe een team van de Wmo nieuwe meldingen verdeelt: `team`, `nu` (`caseload` of `geen`), `gepland` (elk met
  `ingangsdag` en `soort`), `versie` (de laatst vastgelegde, 0 zonder), `wijzigingen`: hoogstens twintig, de laatste eerst, waarin ook `wijk` kan staan (R-082), en `meer`; doel `inrichting beheren`;
  auditregels `raadplegen` en `geschiedenis raadplegen` op de verdeelregel van het team; 404 bij een ander team dan een van de Wmo; R-076, ADR-0052)
- `POST /beheer/inrichting/verdeelregel/:team` (`soort`: `caseload` of `geen`, `ingangsdag` en de `versie` die de beheerder zag; 200 met `team`, `nu`, `gepland` en
  `versie`; 409 `intussen gewijzigd` als een ander dit team eerder wijzigde; 422 `dag in het verleden` of `niets veranderd`; 503 als een ander net het team wijzigt)
- `POST /beheer/inrichting/verdeelregel/:team/gevolgen` (`soort` en `ingangsdag`, zonder iets vast te leggen; `consulenten` met `doenMee`, `afwezig` en
  `nooitIngelogd` op de ingangsdag, `null` bij `geen`; `meldingen` met `krijgenConsulent` en `blijvenLiggen`; dezelfde 422; auditregel `raadplegen`)
- `POST /beheer/inrichting/verdeelregel/:team/intrekken` (`ingangsdag` en `versie`; haalt weg wat er op die dag zou ingaan; 409 `intussen gewijzigd`, 422
  `geen geplande wijziging`; R-076)
- `GET /beheer/inrichting/wijken` (welk team van de Wmo een wijk heeft: `peildatum` van de ingelezen tabel, `null` zonder, en `verouderd`; `zonderWijk`: het team dat een melding zonder wijk of zonder team
  bij de wijk krijgt; `wijken`, elk met `wijkcode`, `naam`, `vervallen`, `team` (`null` zonder), `gepland` (elk met `ingangsdag` en `team`) en `versie` (het laatste nummer, 0 zonder);
  `teams` om uit te kiezen, elk met hun `verdeling` (`caseload` of `geen`) van vandaag, `wijzigingen`: hoogstens twintig, de laatste eerst, en `meer`; geen adressen en geen meldingen; doel `inrichting beheren`; auditregels `raadplegen` en
  `geschiedenis raadplegen`; R-082, ADR-0027)
- `POST /beheer/inrichting/wijken/:wijkcode` (`team` (`null` voor geen team), `ingangsdag` en de `versie` die de beheerder zag; 200 met de wijk zoals hierboven; 404 bij een onbekende
  wijk of een ander team dan een van de Wmo; 409 `intussen gewijzigd`; 422 `dag in het verleden`, `niets veranderd`, `team zonder teamleider` of `wijk vervallen`; 503 als een ander net
  de wijken wijzigt)
- `POST /beheer/inrichting/wijken/:wijkcode/intrekken` (`ingangsdag` en `versie`; haalt weg wat er op die dag zou ingaan; 409 `intussen gewijzigd`, 422 `geen geplande wijziging`; R-082)
- `GET /beheer/inrichting/gebruik` (of de gemeente telt welke schermen gebruikt worden: `tellen`; `minstens`, vanaf hoeveel medewerkers een rol meetelt; `groepen`, elk met `rol` en
  `genoeg`; `maanden`, de laatste eerst, elk met `maand` (JJJJ-MM), `schermen` (`rol`, `scherm`, `geopend`) en `formulieren` (`rol`, `formulier`, `begonnen`, `opgeslagen`, `nietOpgeslagen`,
  `stoptBij` en `tegengehoudenDoor`, `null` zonder); niets over een medewerker, team of zaak; doel `inrichting beheren`; auditregel `raadplegen`; R-087, ADR-0054)
- `POST /beheer/inrichting/gebruik` (`tellen`: true of false; 200 met hetzelfde antwoord; werkt meteen, en uitzetten gooit alle tellers weg; 409 `intussen gewijzigd` als het al zo stond;
  auditregels `wijzigen` en bij uitzetten `gebruikstellers weggooien`)
- `GET /beheer/inrichting/signaalgrenzen` (vanaf hoeveel dagen een termijn op `let op` staat: `signaalgrenzen`, van de domeinen die de gemeente gebruikt, elk met
  `termijn` (`wmo-onderzoek`, `wmo-beslissen`, `jeugd-beslissen` of `inkomen-beslissen`), `nu`, `gepland` (elk met `ingangsdag` en `dagen`), `versie` (de laatst
  vastgelegde, 0 zonder), `laagste`, `hoogste`, `wijzigingen`: hoogstens twintig, de laatste eerst, en `meer`; doel `inrichting beheren`; per grens auditregels
  `raadplegen` en `geschiedenis raadplegen`; R-077, ADR-0052)
- `POST /beheer/inrichting/signaalgrenzen/:termijn` (`dagen`, `ingangsdag` en de `versie` die de beheerder zag; 200 met `termijn`, `nu`, `gepland` en `versie`; 404 als
  het domein uit staat; 409 `intussen gewijzigd`; 422 `dagen buiten de grenzen`, `dag in het verleden` of `niets veranderd`; 503 als een ander net hetzelfde doet; R-077)
- `POST /beheer/inrichting/signaalgrenzen/:termijn/gevolgen` (`dagen` en `ingangsdag`, zonder iets vast te leggen; `lopend`: van hoeveel zaken deze termijn nu loopt,
  `letOpNu` en `letOpStraks`: hoeveel daarvan vandaag op `let op` staan met de grens van nu en met de nieuwe; dezelfde 422; auditregel `raadplegen`; R-077)
- `POST /beheer/inrichting/signaalgrenzen/:termijn/intrekken` (`ingangsdag` en `versie`; haalt weg wat er op die dag zou ingaan; 409 `intussen gewijzigd`, 422
  `geen geplande wijziging`; R-077)
- `GET /beheer/inrichting/controles` (welke controles er aan staan: `controles`, elk met `controle` (`toets`, `andere-vaststeller` of `alleen-voor-jezelf`), `aan` (vandaag),
  `gepland` (elk met `ingangsdag`, `aan` en `intrekken`: `direct`, `voorstel` of null), `versie` (de laatst vastgelegde, 0 zonder), `voorstel` (het laatste, of null),
  `wijzigingen`: hoogstens twintig, de laatste eerst, en `meer`; doel `inrichting beheren`; per controle auditregels `raadplegen` en `geschiedenis raadplegen`; R-078 en
  R-079, ADR-0052)
- `POST /beheer/inrichting/controles/:controle/aanzetten` (`ingangsdag` en de `versie` die de beheerder zag; 200 met `controle`, `aan`, `gepland` en `versie`; 400 bij een
  onbekende controle; 409 `intussen gewijzigd`; 422 `dag in het verleden` of `niets veranderd`; 503 als een ander net hetzelfde doet; er is geen route om een controle
  rechtstreeks uit te zetten; R-078)
- `POST /beheer/inrichting/controles/:controle/gevolgen` (`ingangsdag`, zonder iets vast te leggen; `vervalt`: hoeveel aangeboden besluiten er hoogstens vervallen, bij de twee
  andere controles dan de toets altijd 0; dezelfde 422; auditregel `raadplegen`; R-078)
- `POST /beheer/inrichting/controles/:controle/intrekken` (`ingangsdag` en `versie`; haalt een geplande "uit" weg; 409 `intussen gewijzigd`; 422 `geen geplande wijziging`,
  of `goedkeuring nodig` bij een geplande "aan"; R-079)
- `POST /beheer/inrichting/controles/:controle/voorstellen` (`soort` (`uitzetten` of `intrekken`), `ingangsdag`, `waarom` en `versie`; 201 met het voorstel; 409 `intussen
  gewijzigd`; 422 `reden ongeldig`, `dag in het verleden`, `niets veranderd`, `geen geplande wijziging`, `geen goedkeuring nodig` of `al een voorstel`; auditregel `voorstellen`;
  R-079)
- `POST /beheer/inrichting/controles/:controle/voorstellen/gevolgen` (`soort` en `ingangsdag`, zonder iets vast te leggen; `vervalt`: hoeveel aangeboden besluiten er hoogstens
  vervallen, `eenPersoon`: of één persoon dan alleen een besluit van de Wmo voorbereidt en vaststelt, en `weerAan`: de dag waarop de controle al weer aangaat, of null; R-079)
- `POST /beheer/voorstellen/:nummer/intrekken` (leeg object; ook een voorstel van een collega; 404 onbekend, of een voorstel over het beleid; 422 `al afgehandeld`; R-079)
- `GET /beheer/inrichting/beleid` (het beleid voor bijzondere bijstand: `beleid`, null als de gemeente Inkomen niet gebruikt, en anders met `perioden` (elk `vanaf`, `totEnMet` en
  `beleid` of null: `vrijgesteldPercentage` en `draagkrachtpercentage` in honderdste procenten, `draagkrachtperiode` in maanden, `drempelbedragToepassen`, `eigenDrempelbedrag` in
  centen of null, `aanvraagtermijn` in maanden of null, en `bronnen`), `landelijkDrempelbedrag`, `versie`, `voorstel` (het laatste, of null), `wijzigingen`: hoogstens twintig, de
  laatste eerst, en `meer`; doel `inrichting beheren`; auditregels `raadplegen` en `geschiedenis raadplegen`; R-080, ADR-0052)
- `POST /beheer/inrichting/beleid/voorstellen` (`beleid`: dezelfde zes gegevens met `bron`, `ingangsdag` en `laatsteDag`; `waarom` en `versie`; 201 met het beleid en het voorstel; 409
  `intussen gewijzigd`; 422 `periode ongeldig`, `dag in het verleden`, `beleid ongeldig`, `bron ongeldig`, `eigen drempelbedrag te hoog`, `niets veranderd`, `reden ongeldig`,
  `al een voorstel` of `domein staat uit`; auditregel `voorstellen`; R-080)
- `POST /beheer/inrichting/beleid/voorstellen/gevolgen` (het beleid, zonder iets vast te leggen; `nu`: wat er zonder het voorstel op de ingangsdag geldt, en `daarna`: wat er na de
  laatste dag geldt, met `vanaf`; dezelfde 422 over het beleid; auditregel `raadplegen`; R-080)
- `POST /beheer/inrichting/beleid/voorstellen/:nummer/intrekken` (leeg object; ook een voorstel van een collega; 404 onbekend, of een voorstel over een controle; 422
  `al afgehandeld`; R-080)

Goedkeuren (R-079 en R-080, ADR-0052): rol `goedkeurder`, doel `inrichting goedkeuren`. Deze drie routes geven een beheerder zonder die rol 403.

- `GET /beheer/voorstellen` (`open`: elk met het voorstel (`nummer`, `controle`, `soort`, `ingangsdag`, `waarom`, `door`, `tijdstip`, `status`, `afgehandeld`), `aan`,
  `gepland`, `gevolgen` en `eigen`; is `soort` `beleid`, dan staat er `beleid` in plaats van `controle`, zonder `aan` en `gepland`, en heeft `gevolgen` `nu` en `daarna`; `eerder`: hoogstens twintig, de laatste eerst, en `meer`; een auditregel `raadplegen` op de lijst en op elk open voorstel)
- `POST /beheer/voorstellen/:nummer/goedkeuren` (leeg object: wat er gebeurt, staat in het voorstel; 404 onbekend; 409 `intussen gewijzigd`; 422 `eigen voorstel`,
  `al afgehandeld`, `voorstel verlopen` of, bij beleid, `eigen drempelbedrag te hoog`)
- `POST /beheer/voorstellen/:nummer/afwijzen` (`reden`; 404 onbekend; 422 `reden ongeldig`, `eigen voorstel` of `al afgehandeld`)

Zonder de rol 403 zonder auditregel, een vormfout 400, onbekend 404, een verouderde versie 409 en een fout in de inhoud 422 met `reden`, alle drie
met een auditregel `<handeling> geweigerd`; elke wijziging schrijft via de trigger van migratie 0026 of 0065 de geschiedenis
en de auditregel met de beheerder als actor.

## Taken

- `GET /taken` (consulent): de open taken van de meldingen die nu aan jou zijn toegewezen, de oudste eerst, met een
  auditregel `raadplegen` per getoonde melding (W7, ADR-0029, aanvulling 2026-12-05). Van een overdracht alleen de laatste per melding, met
  `vorigeConsulent` (R-010, AUD-067)
- `POST /meldingen/:id/taken/:taak/afhandelen` (de consulent van de melding handelt een taak `overdracht` af, met een
  auditregel `taak afhandelen`; 404 met een auditregel bij geen toegang of een andere soort, 409 als ze al is
  afgehandeld; R-010, besluit 6)
- `GET /meldingen/:id/taken/:taak/vergelijking` (de consulent van de melding, bij een open taak `mogelijke dubbele persoon`): `voornamen`, `postcode`
  en `huisnummer`, elk `gelijk`, `verschilt` of `onbekend`, en geen gegeven van de andere persoon; twee auditregels `raadplegen`, op de taak en op
  die persoon; 404 en 409 zoals bij afhandelen (R-006, AUD-076)
- `POST /meldingen/:id/taken/:taak/geen-dubbele` (dezelfde consulent legt vast dat het iemand anders is, met `reden`: `identiteit vastgesteld` of
  `gegevens verschillen`); een auditregel `taak afhandelen`, en bij `gegevens verschillen` ook `raadplegen` op de andere persoon; 404 en 409 zoals bij afhandelen, 422 met `reden` (`reden ontbreekt`, `onbekende reden`
  of `gegevens verschillen niet`) en een auditregel (R-006, AUD-076)
- `POST /meldingen/:id/taken/:taak/opnieuw-versturen` (de consulent van de melding verstuurt de toewijzing opnieuw
  vanuit een open taak `retourbericht`: een nieuw bericht met een nieuwe identificatie en hetzelfde toewijzingsnummer,
  de taak afgehandeld en een auditregel `opnieuw versturen`; 404 met een auditregel bij geen toegang of een andere
  soort taak, 409 met `reden` als de taak al is afgehandeld, er al een later bericht is of het
  bericht nog wacht op verzenden, 422 met `reden` zonder BSN
  of buiten de BRP; R-033, ADR-0038)
- `POST /meldingen/:id/taken/:taak/niet-opnieuw-versturen` (dezelfde consulent handelt de taak af zonder nieuw
  bericht, met een verplichte `reden` van hoogstens 500 tekens; de reden staat bij de afhandeling, niet in de audit
  (migratie 0035); een auditregel `taak afhandelen`; 404 en 409 zoals hierboven, 422 met `reden` zonder reden of met
  een te lange)

Bij een teruggestuurde laatste aanbieding staat in `GET /taken`, in `GET /meldingen/:id` en bij `taken` in de eigen regel
van `GET /werkvoorraad` een afgeleide taak `besluit teruggestuurd` tot opnieuw aanbieden. De reden staat alleen bij het besluit (ADR-0037, AUD-020). Wijzigde de gemeente na het aanbieden de
toets of de ondertekening, of stopt het product vóór de ingangsdatum, dan staat er een afgeleide taak `besluit opnieuw aanbieden` (R-028, AUD-016 en
AUD-071).

Een taak `retourbericht` noemt in `GET /taken` en bij de zaak de aanleiding en de retourcodes; een afgeronde melding
met een open taak staat in `GET /teamwerkvoorraad` (onderaan, zonder termijn) en kan worden herverdeeld en
overgedragen (ADR-0038, optie 6A).

## Wmo: aanvraag en beschikking

De aanvraag (R-025, ADR-0037; module `wmo-aanvraag`):

- `POST /portaal/meldingen/:id/aanvraag` (alleen de cliënt, met `voorziening`; 201 met de ontvangstbevestiging en de
  uiterste beslisdatum, en die als bericht; optioneel `instemmingPortaal: true`: alsnog instemmen met berichten via
  het portaal, vastgelegd als de aanvraag slaagt, migratie 0040)
- `POST /portaal/meldingen/:id/aanvraag/instemming` (alleen de cliënt, zonder inhoud: later alsnog instemmen met berichten
  via het portaal; 204, 409 met `al ingestemd`, `al vastgesteld` of `ingetrokken`, anders 404; migratie 0060)
- `GET /portaal/meldingen/:id/aanvraag` (alleen de cliënt: de voorzieningen, de instemming met het portaal, `kanNogInstemmen`, en met een
  aanvraag wat is aangevraagd, de uiterste beslisdatum en `besluit`: null tot het bekendmaken, daarna `dagtekening`,
  `bekendgemaaktOp` en `kanaal`, `portaal` of `post`; `einde`: null, of `soort` (`gesloten` of `doorgestuurd`) en `op`, R-091 en R-092; anders 404 met een auditregel)
- `POST /meldingen/:id/aanvraag` (de consulent van de melding registreert een aanvraag per post, e-mail of balie:
  `voorziening`, `weg`, `dagVanOntvangst`)
- `POST /meldingen/:id/aanvraag/intrekking` (de consulent van de melding: de cliënt trok de aanvraag in, met `dag`, JJJJ-MM-DD,
  en `weg`: `brief`, `e-mail`, `telefoon` of `balie`; één keer en niet terug te draaien. 201 met `ingetrokkenOp`, `weg` en
  `kanaal` van de bevestiging; de melding is dan `afgerond`. 409 `al vastgesteld`, `al bekendgemaakt` of `ingetrokken`; 422 met
  de reden bij een dag of manier die niet kan, of `geen aanvraag`; R-048, migratie 0061)
- `POST /meldingen/:id/aanvraag/intrekking/brief` (de bevestiging om af te drukken, met de naam van de cliënt en zonder adres; 409
  `niet in deze stand` als er niet is ingetrokken of de bevestiging in het portaal staat)
- `GET /meldingen/:id/einde` (de consulent van de melding, doel `besluit voorbereiden`: hoe de zaak eindigde en wat nu kan; R-091 en R-092, migratie 0135. `betreft`
  (`melding` of `aanvraag`) met `ontvangenOp`, `doorsturing` (naar wie, wanneer, waarom, door wie en het `kanaal`, of null), `verloop` (elke keer sluiten en heropenen, de
  oudste eerst), `doorsturenKanNiet` en `sluitenKanNiet` (waarom niet, of null), `heropenenKan`, `sluitredenen`, `geenAanvraagVanaf`, en `cliënt` en `zaakkop`, R-052;
  optioneel `?peildatum=JJJJ-MM-DD` voor de kop)
- `POST /meldingen/:id/doorsturen` (R-091: vastleggen dat de melding of aanvraag is doorgestuurd, met `soort` (`andere gemeente` of `andere instantie`), `naar`, `dag`
  en `reden`; één keer en niet terug te draaien, en er gaat niets naar buiten. 201 met `doorgestuurdOp` en `kanaal`; de melding is dan `afgerond`. 422 met `reden`;
  409 `besluit aangeboden`, `al vastgesteld`, `al bekendgemaakt`, `ingetrokken`, `doorgestuurd` of `zaak gesloten`)
- `POST /meldingen/:id/sluiten` (R-092: de zaak sluiten zonder besluit, met `reden`: `cliënt wil niet verder` (met `dag` en `weg`, zoals bij intrekken), `geen aanvraag
  gedaan`, `dubbel` (met `andereZaak`, een zaaknummer) of `overleden`; de eerste twee alleen zonder aanvraag. 201 met `geslotenOp`, `reden` en `kanaal`, null bij
  `overleden`: dan gaat er niets uit. 422 met `reden`, ook `andere zaak niet gevonden` voor elk nummer dat niet past; 409 zoals bij doorsturen, behalve `besluit
  aangeboden`. 503 als de zaak die doorloopt bezet is)
- `POST /meldingen/:id/heropenen` (R-092, zonder inhoud: de gesloten zaak staat weer waar ze stond; 201 met `heropendOp`; 409 `zaak niet gesloten` of `doorgestuurd`. Doet
  de cliënt of de consulent een aanvraag bij een zaak die zonder aanvraag is gesloten, dan gaat ze vanzelf open)
- `POST /meldingen/:id/einde/brief` (de bevestiging om af te drukken, met de naam van de cliënt en zonder adres: `doorsturing` of `sluiting`; 409 `niet in deze stand` als
  de bevestiging in het portaal staat, na `overleden`, of als de zaak open is)

Is de zaak gesloten of doorgestuurd, dan weigeren de andere routes van de aanvraag en het besluit, en verstrekken van het verslag, met 409 `zaak gesloten` of
`doorgestuurd` (ADR-0055). `GET /meldingen/:id`, `GET /teamwerkvoorraad` en `GET /portaal/meldingen` geven dan de status `gesloten` of `afgerond`.

409 bij een tweede aanvraag, 422 met `reden` bij een fout in de inhoud of als aanvragen nog niet kan (R-016), 404 als
het niet mag, elk met een auditregel.

De conceptbeschikking (R-028), voor de consulent van de melding:

- `GET /meldingen/:id/beschikking` (`cliënt` en `zaakkop`, R-052; de aanvraag, de vaste blokken van het sjabloon, het concept en de afgeleide stand;
  zonder aanvraag de lijst met voorzieningen; na het bekendmaken ook `toewijzing`: het toewijzingsnummer, de aanbieder
  en per bericht de aanleiding, de stand, de retourcodes en `uitkomstOnbekendOp` (wanneer de laatste poging begon waarvan niet
  bekend is of het bericht aankwam, of null; R-033), zonder XML; `kanaal` zegt hoe het besluit de inwoner bereikt,
  en `vastgesteld` is null tot het vaststellen, daarna `dagtekening`, `bekendgemaaktOp` en `bezwaarTot`; de vaste blokken
  zijn dan die uit de vastgestelde beschikking)
- `GET /meldingen/:id/beschikking/momenten` (de besluitmomenten met `dag` en `soort`:
  aangeboden, goedgekeurd, teruggestuurd, vastgesteld (alleen per post) of bekendgemaakt; leeg zonder aanvraag; een auditregel per opvraging;
  optioneel `?peildatum=JJJJ-MM-DD`)
- `PUT /meldingen/:id/beschikking/concept` (een versie opslaan, onvolledig mag).
  Verplicht veld `conceptversie` met de gelezen `concept.versie` of null bij eerste opslag. Ontbrekend geeft
  400, verouderd 409 met reden `concept veranderd`. Voor de inhoud gelden de volgende regels (de eenheid en de frequentie van de
  omvang uit de lijsten van iWmo, anders 422; optioneel `nietViaBerichtenverkeer` met een verplichte
  `redenNietViaBerichtenverkeer` en een eigen auditregel, R-031). `uitkomst` is `toekenning` (ook zonder het veld) of `afwijzing`. Een
  afwijzing (R-088, migratie 0129) heeft `motivering` en `afwijzing`: `gronden` (uit `eigen mogelijkheden`, `andere wet`, `andere gemeente` en `werkt niet mee`),
  bij `werkt niet mee` ook `gevraagd` en `gevraagdOp`, en `steuntOpAfwijkendeGegevens` (true, false of null). Velden van een toekenning erbij is 422
- `POST /meldingen/:id/beschikking/aanbieden` (met `versie` en `verslagversie`, null zonder verslag, en `aanbod` zoals het op het scherm stond; 422 met
  `ontbreekt`, of met `reden` `bericht niet geldig`, `cliënt zonder BSN`, `cliënt niet in de BRP` of `gemeente niet ingesteld` als er geen
  geldig bericht naar de aanbieder kan, AUD-024; 409 met `reden` `concept veranderd`, `verslag veranderd` of `aanbod veranderd`). Kan ook in de stand `aanbieding vervallen`:
  dezelfde inhoud wordt dan een nieuwe versie van het concept. Bij een afwijzing 422 met `reden` `reactie nog niet gevraagd` of `reactie afwachten` zolang de
  inwoner eerst mag reageren (R-089). Bij `niet behandelen` 422 `niet behandelen past niet` buiten de vier weken, of als er niets meer ontbreekt (R-090)
- `POST /meldingen/:id/beschikking/reactieverzoek` (R-089, migratie 0130: de inwoner om een reactie vragen, met `afwijking` en `uiterlijk`, JJJJ-MM-DD; geeft
  `aanvraag`, `melding`, `uiterlijk` en `kanaal`: `portaal` is een bericht `reactie gevraagd`, `post` een brief. 422 met `reden`, ook als het opgeslagen concept geen
  afwijzing op afwijkende gegevens is; 409 `reactie al gevraagd` zolang er een vraag loopt, en `al aangeboden`)
- `POST /meldingen/:id/beschikking/reactieverzoek/brief` (de laatste vraag met de naam van de inwoner om af te drukken, zonder adres; 409 `niet in deze stand` als
  de vraag in het portaal staat)
- `POST /meldingen/:id/beschikking/reactie` (wat de inwoner zei, één keer per vraag: `vraag` (de hoeveelste vraag, 1 is de eerste), `dag`, `weg` (`brief`, `e-mail`, `telefoon` of `balie`) en `inhoud`; 422 met
  `reden`; 409 `geen reactie verwacht`, en `er is een nieuwere vraag` als de reactie bij een eerdere vraag hoort)
- `POST /meldingen/:id/beschikking/uitstel` (uitstel waarmee de inwoner schriftelijk instemde, bij elke aanvraag tot het besluit is vastgesteld: `ingestemdOp`, `weg`
  (`brief` of `e-mail`), `eersteDag` en `laatsteDag`; geeft de nieuwe `uitersteDatum`, of null zolang de termijn stilstaat; 422 met `reden`)
- `POST /meldingen/:id/beschikking/aanvulverzoek` (R-090, migratie 0133: de inwoner één keer vragen om wat er ontbreekt, met `stukken` (een tot tien teksten) en
  `uiterlijk`; geeft `uiterlijk` en `kanaal`: `portaal` is een bericht `aanvulling gevraagd`, `post` een brief. De beslistermijn staat stil vanaf de dag erna.
  422 met `reden`; 409 `aanvulling al gevraagd` en `al aangeboden`)
- `POST /meldingen/:id/beschikking/aanvulverzoek/brief` (de vraag om af te drukken, zonder adres; 409 `niet in deze stand` als er geen vraag
  is, of als ze in het portaal staat)
- `POST /meldingen/:id/beschikking/aanvulling` (dat een gevraagd stuk er is: `stuk` (het hoeveelste, 1 is het eerste), `dag` en `weg` (`brief`, `e-mail`, `telefoon` of
  `balie`); geeft `ontvangenOp` en `stand`: `wacht`, `compleet` of `termijn verstreken`. Niet terug te draaien. Kan tot het besluit is vastgesteld; een aangeboden
  besluit vervalt ervan. 422 met `reden`; 409 `stuk is er al` en `geen aanvulling gevraagd`)

`GET /meldingen/:id/beschikking` noemt daarvoor ook `afwijzingsgronden` (met het artikel, en of de grond bij deze voorziening kan), `reactieverzoeken`,
`eerstReageren` (waarom aanbieden nog niet kan, of null), `uitstel` en `aanvulling` (de stukken met wat er binnenkwam, en tot en met wanneer niet behandelen kan);
`GET /besluiten/:aanvraag` noemt `reactieverzoeken` en `aanvulling`. Het concept heeft als `uitkomst` ook `niet behandelen`, met alleen een motivering.

Aanbieden, goedkeuren, terugsturen en vaststellen dragen `versie` (het concept) en `verslagversie` (het verslag) zoals ze
op het scherm stonden; `verslagversie` is `null` als er geen verslag stond. Is er intussen een andere versie van het
verslag, of ontbreekt het veld, dan volgt 409 `verslag veranderd` met een auditregel en verandert er niets. Een nieuwe
versie van het verslag laat een open aanbieding en haar goedkeuring vervallen (ADR-0037, aanvulling 2026-12-23). Hetzelfde geldt als de gemeente na het
aanbieden de toets of de ondertekening wijzigde: goedkeuren, terugsturen en vaststellen geven dan 409 `inrichting veranderd` (aanvulling 2026-12-24).
Stopt het product of de aanbieder vóór de ingangsdatum, dan is de reden `product beëindigd` (AUD-071); aanbieden geeft dan 422 met dezelfde reden.
Wijzigde de gemeente de aanbieder of het product van de voorziening, dan is de reden `aanbod veranderd` (ADR-0052, aanvulling 2026-12-28, migratie 0118).
De consulent, de toetser en de besluitvormer lezen in `aanbod` wie de hulp levert (`aanbieder`, `naam`, `categorie` en `code`), na het vaststellen zoals het
toen was; `null` als de gemeente er geen heeft ingesteld. Stuurt de consulent bij het aanbieden geen `aanbod` mee, dan vergelijkt het systeem het niet.
Kwam er na het aanbieden een gevraagd stuk binnen, dan is de reden `aanvulling ontvangen`; kan niet behandelen niet meer, dan `niet behandelen kan niet meer` (R-090).
Het antwoord aan de consulent noemt in `vervallenDoor` welke van deze redenen het is, en in `laatsteDag` de laatste dag waarop de voorziening nog kan ingaan (`null` zonder einde).

De toets (R-029; rollen `toetser` en `besluitvormer`, op rol en doel zonder toewijzing):

- `GET /besluiten` (wat wacht op toetsen of vaststellen, vaste velden zonder inhoud, een auditregel per zaak; een
  vervallen aanbieding staat er niet in, en `GET /besluiten/:aanvraag` geeft er 404 op)
- `GET /besluiten/:aanvraag` (de aanvraag, het laatst verstrekte verslag, het concept, `openCorrectieverzoeken` (alleen het aantal), en voor de
  besluitvormer `kanaal`)
- `POST /besluiten/:aanvraag/goedkeuren` en `.../terugsturen` (met `versie` en `verslagversie`, terugsturen ook
  `reden`; 409 `verslag veranderd`; 422 `eigen zaak` voor wie voorbereidde, 422 in een gemeente zonder toets, 403 met een
  auditregel zonder de rol)

Vaststellen en bekendmaken (R-030):

- `POST /besluiten/:aanvraag/vaststellen` (rol `besluitvormer`, met `versie` en `verslagversie`; in één transactie de
  beschikking, het bericht `beschikking` voor de cliënt met de laatste dag voor bezwaar, en de melding naar `afgerond`; 422 met `reden`
  zonder aanbieding, zonder goedkeuring waar de gemeente toetst, bij een ontbrekend deel (`ontbreekt`) of met `eigen zaak` voor wie aan het
  verslag of het concept schreef, tenzij de gemeente dat toestaat (migratie 0067); 409 als ze al
  is vastgesteld of bekendgemaakt of het concept of het verslag veranderde; 403 met een auditregel zonder de rol). Zonder
  instemming met het portaal alleen de beschikking: `stand` is dan `vastgesteld, nog te versturen` en `bekendgemaaktOp`
  null
- `POST /meldingen/:id/beschikking/brief` (de consulent van de melding: de vastgestelde tekst met de naam van de cliënt om
  af te drukken, zonder adres; 409 `nog niet vastgesteld` of `al bekendgemaakt`)
- `POST /meldingen/:id/beschikking/verzending` (met `dag`, JJJJ-MM-DD: de brief is op de post, één keer; daarmee is de
  beschikking bekendgemaakt en de melding `afgerond`; geeft `verzondenOp`, `bezwaarTot` en of het binnen de
  beslistermijn was; 422 `verzenddag is geen datum`, `verzenddag in de toekomst` of `verzenddag voor het vaststellen`;
  409 zoals hierboven)

In de transactie die bekendmaakt ook de toewijzing voor de aanbieder (R-031, ADR-0038): de systeemactor `ketenverzender` maakt één
toewijzing met een toewijzingsnummer en zet één WMO301 in de uitgaande wachtrij, getoetst tegen de XSD, met de cliënt
uit de gesimuleerde BRP, en schrijft de auditregel `toewijzen` met het doel `levering door aanbieder`; met "niet via
het berichtenverkeer" een toewijzing zonder bericht; 422 `cliënt zonder BSN`, `cliënt niet in de BRP` of `gemeente
niet ingesteld`.

De API leest de XSD's bij de start: zonder `bash scripts/ci/iwmo-xsd.sh` en `bash scripts/ci/ijw-xsd.sh` start ze niet
(`pnpm lokaal` en `pnpm controle:omgeving` roepen ze aan).

## Portaal van de inwoner

Portaal (rol `inwoner`, BSN uit de claim `bsn` van de gesimuleerde DigiD, ADR-0025):

- `GET /portaal/mijn-gegevens` (eigen gegevens uit de gesimuleerde BRP, zonder BSN, met een auditregel; 404 als de BRP
  het BSN niet kent)
- `POST /portaal/meldingen` (voor zichzelf of namens een ander, met de ontvangstbevestiging, R-008; 422 als de BRP een
  opgegeven BSN niet kent, 400 als het de elfproef niet haalt; namens een ander 422 met `reden` `melden namens een ander kan niet in deze
  gemeente` als de gemeente dat niet aanzette, migratie 0067)
- `GET /portaal/meldingen` (de eigen meldingen als cliënt, audit per melding)
- `GET /portaal/meldingen/:id` (alleen de cliënt; anders 404 met een auditregel; met `bewaartermijn`: hoe lang de
  gemeente bewaart en op grond waarvan, zonder datum, of null zolang de zaak geen categorie heeft, R-034)
- `GET /portaal/meldingen/:id/verslag` (alleen de cliënt, alleen de laatste verstrekte versie, R-014)
- `POST /portaal/meldingen/:id/verslag/reactie` (de cliënt reageert, R-015; optioneel `versie`, de versie die hij las:
  409 met `verslag veranderd` als er een nieuwere is, GC-209)
- `POST /portaal/meldingen/:id/verslag/correcties` (de cliënt vraagt een correctie, met een taak voor de consulent;
  optioneel `versie`, zoals bij de reactie, en optioneel `inzending`, een uuid: dezelfde nog een keer geeft hetzelfde
  antwoord, ook als er intussen een nieuwere versie is, of 409 `al ontvangen` bij een andere tekst of `versie`, ADR-0046)
- `GET /portaal/meldingen/:id/verslag/correcties/:correctie` (de afhandeling, R-017)
- `GET /portaal/meldingen/:id/documenten` en `.../documenten/:doc` (alleen de cliënt, alleen wat is vrijgegeven, de
  inhoud als bijlage; anders 404, R-018)
- `POST /portaal/meldingen/:id/persoonlijk-plan` (alleen de cliënt; nooit geweigerd om de datum, R-020, R-VB3; optioneel
  `inzending`, een uuid: hetzelfde bestand nog een keer geeft hetzelfde antwoord, een ander bestand 409 `al ontvangen`, ADR-0046;
  409 `doorgestuurd` of `zaak gesloten` als de zaak zonder besluit eindigde, R-091 en R-092)
- `GET /portaal/berichten` en `GET /portaal/berichten/:id` (de eigen berichten, zoals de ontvangstbevestiging en het
  bericht bij elke verstrekte versie van het verslag, met `nieuwereVersie`; R-014, R-021)
- `GET` en `PUT /portaal/kennisgeving` (e-mailadres en aan of uit voor de kennisgeving, Awb 2:10, ADR-0031)
- `GET /portaal/raadplegingen` (wie zag mijn gegevens: per dag datum, rol, bekeken of vastgelegd, doel en aantal,
  zonder naam, ID, team of tijd; een bericht dat de aanbieder kreeg als `verstrekt` met de naam van de aanbieder,
  R-031; afgeleid uit de audit met de index van migratie 0028; één auditregel per opvraging; R-024, ADR-0036; ook bijzondere bijstand, met
  `bijstandsaanvraagdatum` in plaats van een melding en een eigen auditregel van Inkomen, R-072 van inkomen; ook jeugdhulp die de ouder zelf aanvroeg, na een
  verse toets van het gezag per kind, met `jeugdaanvraagdatum` en `voornaam` en een eigen auditregel `namens` het kind; is de ouder niet bevoegd of zwijgt de gezagsbron, dan ontbreekt Jeugd
  zonder melding, R-037 en R-039 van jeugd, ADR-0043)

Bij `POST /portaal/meldingen` voor zichzelf optioneel `inzending` in `melding` (een UUID, bij elke poging dezelfde; ADR-0046, migratie
0063): dezelfde inzending nog een keer geeft 201 met het antwoord van de eerste keer, een andere inhoud 409 met `reden` `al ontvangen`.
Bij `POST /portaal/meldingen` optioneel `instemmingPortaal` (Awb 2:8); "mijn zaak" geeft `aanvragenMogelijk` (R-016).
Samen met `instemmingPortaal` optioneel `emailadres` in `melding`, alleen voor zichzelf: de eerste voorkeur voor de kennisgeving, als de
inwoner er nog geen heeft (R-021); 422 met `reden` `geen geldig e-mailadres`, 400 zonder instemming.
Na `POST /portaal/meldingen` verdeelt de systeemactor met de verdeelregel van het team (R-009).

## Vernietigingslijst

De vernietigingslijst (R-035, ADR-0041; module `archief`, rol `teamleider`, doel `bewaartermijn bewaken`):

- `GET /vernietigingslijst` (de afgeronde zaken van de eigen teams die voorbij de vroegste dag van vernietigen zijn,
  waarvan de toekenning voorbij is en die niet zijn uitgezonderd, met vaste velden zonder inhoud, `toegekendTot` (of null) en de stand `wacht op controle` of `akkoord`, een auditregel
  per zaak; optioneel `?peildatum=JJJJ-MM-DD`)
- `GET /vernietigingslijst/uitgezonderd` (GC-267: de zaken van de eigen teams die zijn uitgezonderd, met `zaak`, `zaaknummer`, `laatsteWijziging`, `uitgezonderdTotEnMet`, `reden`,
  `door` (de weergavenaam, of null), `vastgelegdOp` en `uitzondering`, het nummer van het oordeel; een auditregel per zaak; optioneel `?peildatum=JJJJ-MM-DD`)
- `POST /vernietigingslijst/:zaak/akkoord` en `POST /vernietigingslijst/:zaak/uitzonderen` (`reden` van hoogstens 500
  tekens en `einddatum` in de toekomst; 422 met `reden` zonder een van beide). Met `vervangt`, het nummer van een `uitzondering`, krijgt een uitgezonderde zaak een andere
  einddatum (GC-268)

Een oordeel altijd op de echte klok, 404 met een auditregel voor wie geen teamleider van het team is, 409 met `reden` (`niet op de
lijst`, `al akkoord`, `uitzondering geldt niet meer`), zonder de rol 403.

Een oordeel is een rij in `vernietigingsoordeel` (migratie 0038) en geen vastlegging bij de zaak; een akkoord vervalt
als de zaak daarna verandert. De API vernietigt niets (R-036).

## Inkomen: portaal

Bijzondere bijstand, voor de eigen bijdrage bij een toevoeging (R-060 tot en met R-062 en R-072 van inkomen, ADR-0047 en ADR-0050; module `inkomen`, rol
`inwoner`). De module werkt als `inkomen_<gemeente>` (`INKOMEN_<NAAM>_PASSWORD`); zonder die wachtwoorden start de API niet. Alle bedragen zijn hele centen.

- `GET /portaal/inkomen/formulier` (`formulier` met `inkomensmaand` en `vermogensgrens`, of null als aanvragen in deze gemeente nu niet kan: geen team van Inkomen
  of geen vermogensgrens voor vandaag; geen persoonsgegevens, dus geen auditregel)
- `POST /portaal/inkomen/aanvragen` (`leefvorm`, `inkomensmaand` en `getoondeGrens` zoals het scherm ze toonde, `maandinkomen`, `vermogen` of null, `rekeningnummer`, `instemmingPortaal`, optioneel `inzending`; 201
  met het zaaknummer en de ontvangstbevestiging, ook voor wie buiten de route valt; 422 met `reden`: `gemeente niet ingesteld`, `geen geldig rekeningnummer`,
  `andere maand`, `grens gewijzigd` of `vermogen niet boven de grens`; 409 `al ontvangen` zoals bij een melding; 400 bij een extra veld)
- `GET /portaal/inkomen/aanvragen` en `GET /portaal/inkomen/aanvragen/:id` (alleen wie aanvroeg; anders 404 zonder reden, met een auditregel). `beslissing` heeft `staatStil` zolang de gemeente op stukken
  wacht; bij `:id` staat de `weg` waarlangs de aanvraag kwam, zijn de antwoorden null waar een brief niets zegt (R-097), en staat in `aanvulling` waar ze om vroeg, `uiterlijk` wanneer en wat er al is, of null.
  `beslotenOp` is de dag van de laatste bekendmaking, of null; bij `:id` staan in `besluiten` de bekendgemaakte besluiten met de hele tekst, de berekening, `kanaal`, `bekendgemaaktOp` en `bezwaarTot`,
  en zegt `kanNogInstemmen` of de inwoner nog voor het portaal kan kiezen. `stukkenNaBesluit` is wat de inwoner na een toekenning nog kan sturen, leeg na een ander besluit, en null zolang er geen besluit is
- `POST /portaal/inkomen/aanvragen/:id/instemming` (later alsnog instemmen met berichten via het portaal, zonder inhoud; 204. 409 met `al ingestemd` of `al vastgesteld`, anders 404. Migratie 0099)
- `POST /portaal/inkomen/aanvragen/:id/documenten` (een stuk bij de eigen aanvraag: `inhoud` als base64, optioneel `inzending` en `soort`: `besluit van de Raad` (ook zonder `soort`),
  `bewijs van inkomen`, `nota van de advocaat`, `opgave woonsituatie`, `opgave vermogen` of `opgave rekeningnummer`, die laatste vijf alleen als de gemeente erom vroeg, anders 422 `stuk niet gevraagd`. Na een toekenning alleen `besluit van de Raad` of `bewijs van teruggave`, en na een ander besluit niets: 422 `stuk past niet bij dit besluit` (R-070). PDF, JPEG of
  PNG tot 5 MB; 201 met `id`, `soort` en `toegevoegdOp`; 422 met `reden`, 409 `al ontvangen`, anders 404). Het staat daarna zonder inhoud in `documenten` bij de aanvraag. De inhoud
  gaat naar de bucket van Inkomen, met de sleutel `inkomen_<gemeente>` (`OBJECTOPSLAG_INKOMEN_<NAAM>_PASSWORD`); zonder die geheimen start de API niet

Stemde de inwoner in, dan staan de ontvangstbevestiging, de vraag om stukken (`aanvulling gevraagd`) en het `besluit` ook in `GET /portaal/berichten`, met `domein` `inkomen` en `aanvraag`. De kennisgever mailt erover zonder te zeggen dat het om
bijstand gaat (ADR-0031, ADR-0050).

Een foutmelding noemt nooit een bedrag of rekeningnummer.

## Inkomen: werkplek

Verdelen, oppakken en openen (R-072 van inkomen, ADR-0050; migratie 0092). Dezelfde module en databaserol als het portaal hierboven.

- `GET /inkomen/werkvoorraad` (rol `inkomensconsulent`: alleen wat nu aan jou is toegewezen, op uiterste beslisdatum; met de stand van het `besluit`, en wat bekendgemaakt is onderaan, tenzij `vervolgNodig` of
  `rekeningnummerNodig`. `sluitenNodig` als het dossier al een maand dicht kan. Een gesloten dossier staat er niet in. `termijn` zegt hoe dringend het besluit is, of null als er niets loopt
  (R-061), en `wachtOp` wie nu aan zet is (R-072))
- `GET /inkomen/teams` (rol `inkomensteamleider`: de eigen teams van Inkomen met consulenten en aanvragen, zonder inwoner, bedragen, rekeningnummer of waarom een aanvraag buiten de
  route valt; met dezelfde `termijn` en `wachtOp` als de consulent; in `emailNietVerstuurd` de aanvragen waarbij de e-mail na 48 uur nog niet weg is)
- `GET /inkomen/teams/stappen` (rol `inkomensteamleider`; per eigen team en per stap het aantal aanvragen en de dagen van de langst wachtende, zoals
  `GET /teamwerkvoorraad/stappen`, met dezelfde velden; één auditregel `stappen raadplegen` per team; R-085, ADR-0053)
- `GET /inkomen/teams/:team/stappen/:stap` (rol `inkomensteamleider`; de aanvragen in de stap, zoals `GET /teams/:team/stappen/:stap`; audit per aanvraag; 404 met
  een auditregel op het team als je er geen teamleider van bent; R-085)
- `GET /inkomen/papieren-aanvragen/formulier/:dag` (rol `inkomensconsulent` of `inkomensteamleider`: de `inkomensmaand` en de `vermogensgrens` bij een dag van ontvangst; 422 met `datum in de toekomst` of `geen vermogensgrens bekend`; R-097)
- `POST /inkomen/aanvragers/opzoeken` (dezelfde rollen, en in een team van Inkomen, anders 403 met een auditregel. `bsn` in de body, nooit in de URL. 200 met `naam`, `geboortedatum` en `adres` uit de BRP; 422 met `bsn klopt niet` of
  `bsn onbekend`. Elke keer een auditregel `inkomensopzoeking`, zonder het BSN; er ontstaat niets; R-097)
- `POST /inkomen/papieren-aanvragen` (idem: een aanvraag die per post kwam of aan de balie is afgegeven. `bsn`, `weg` (`post` of `balie`), `ontvangenOp`, de `scan` in base64 tot 5 MB en `inzending`; en `leefvorm`, `maandinkomen`,
  `vermogen`, `rekeningnummer` en `kantoor` (`naam` en `wilBetaling`), elk null als de brief het niet zegt. 201 met `id` en `zaaknummer`; 409 `al ontvangen` als er met die sleutel iets anders kwam; 422 met de reden; R-097, migratie 0137)
- `GET /inkomen/aanvragen/:id` (de consulent van nu: de inwoner, de `weg` waarlangs de aanvraag kwam, het `kantoor` of null, de antwoorden (null waar een brief niets zegt), de documenten zonder inhoud, de `aanvulling` of null en
  waarom de aanvraag buiten de route valt; geen BSN en geen rekeningnummer)
- `GET /inkomen/aanvragen/:id/documenten/:document` (de consulent van nu: de inhoud als bijlage, met een auditregel op het document)
- `POST /inkomen/aanvragen/:id/oppakken` (de consulent van nu; nog een keer verandert niets)
- `GET /inkomen/aanvragen/:id/beoordeling` (de consulent van nu: de vier `antwoorden` met `versie`, `nogOnbekend` (wat na een aanvraag op papier nog ontbreekt: `soort` en `geldtVanaf`, R-097), wat eruit volgt in `uitkomst` (`onvolledig` met `ontbreekt`, `afwijzen` met
  `wegens`, of `rekenen`; null buiten de route), alle `feiten` met `telt`, het overgenomen `raadsbesluit` met `signalen`, `opTijd`, een eerdere `melding` en de `vermogensgrens`)
- `PUT /inkomen/aanvragen/:id/beoordeling` (`versie` zoals het scherm haar toonde, en `kosten`, `noodzaak`, `omstandigheden` en `uitzondering`, elk met `antwoord` (`ja`, `nee` of null) en
  `toelichting`; onvolledig mag)
- `POST /inkomen/aanvragen/:id/raadsbesluit` (`eigenBijdrage` en in `besluit` de `datum`, het `kenmerk`, de `soort`, `verlaging` en `ontvangenDoorAdvocaat` of null)
- `POST /inkomen/aanvragen/:id/feiten` (`waarde` met `soort` `inkomen`, `vermogen` of `leefvorm`, en `geldtVanaf`)
- `POST /inkomen/aanvragen/:id/melding` (`gemeldOp` vóór de dag van de aanvraag, en `reden`)
- `POST /inkomen/aanvragen/:id/aanvulling` (R-063, migratie 0095: `stukken` en `uiterlijk`; één keer per aanvraag. Geeft `stand` (`wacht`, `compleet` of `termijn verstreken`), per
  stuk `ontvangenOp`, de `brief`, en `viaPortaal`: zo niet, dan stuurt de consulent haar per post)
- `POST /inkomen/aanvragen/:id/ontvangst` (`soort` en `ontvangenOp`: een gevraagd stuk dat per post of aan de balie kwam)
- `POST /inkomen/aanvragen/:id/toewijzen` (de teamleider van het team: `van`, `naar` en bij herverdelen `reden`, en bij `anders` een `toelichting`; 409 `toewijzing veranderd`, 422 met
  `reden`)

- `GET /inkomen/aanvragen/:id/berekening` (de laatst vastgelegde `berekening` met haar `volgnummer`, 0 als er nog geen is: de invoer, de gebruikte parameters met hun bron, de periode, elke stap, de
  drempel en de `bijstand`; `verouderd` als er nu iets anders uit zou komen. Loopt er al een draagkrachtperiode, dan staat in `lopend` wat eerdere besluiten vaststelden en verbruikten, en in
  `geldendeDraagkracht` wat telt. `draagkrachtNu` is wat er nog over is als een ander besluit daarna draagkracht verbruikte, anders null; `eerderVerbruik` noemt alleen aanvragen die deze consulent zelf
  mag zien, met een auditregel per aanvraag; migratie 0098)
- `POST /inkomen/aanvragen/:id/proefberekening` (`andereKosten`, elk met `bedrag` en `herkomst`, `eerdereKosten` of null, en `verlaging`: waarom de inwoner om een lagere draagkracht
  vraagt, of null; legt niets vast. Het antwoord is `soort` `berekend` met de `berekening`, of
  wat er ontbreekt, zoals `parameters ontbreken` met de `namen`)
- `POST /inkomen/aanvragen/:id/berekening` (hetzelfde, met `gezien` en de `bijstand` van de proefberekening op het scherm; geeft terug wat `GET` geeft, migratie 0094)
- `GET /inkomen/aanvragen/:id/besluit` (de naam van de inwoner in `aan`, voor de brief; het `voorstel` dat uit de beoordeling en de berekening volgt, het laatst opgeslagen concept met zijn `versie`, waar het op `rustOp`, de `stand`, wat er
  `ontbreekt`, de `tekst` van de brief en de `bekendmaking` of null; `veranderd` of `inrichtingVeranderd` als het daardoor opnieuw moet; in `kanNietBehandelen` welke
  gevraagde stukken uitbleven en tot en met wanneer dat besluit bekend moet zijn, of null; R-063 en R-068, migraties 0096 en 0101)
- `PUT /inkomen/aanvragen/:id/besluit` (`versie` en `rustOp` van het scherm, `motivering`, `weigertOmDrempel`, `afwijking` met `bedrag` en `reden` of null, `nietBehandelen` (standaard false) en `aanbieden`: meteen ter vaststelling. Geeft
  terug wat `GET` geeft, ook met `draagkrachtNu`. 409 met `besluit veranderd`, `onderbouwing veranderd`, `berekening nodig` of `berekening verouderd`; 422 met `onvolledig` en wat er `ontbreekt`, of `gemeente niet ingesteld`)
- `POST /inkomen/aanvragen/:id/besluit/verzending` (de consulent van nu, voor een inwoner die niet voor het portaal koos: `dag`, waarop de brief op de post ging. Dat maakt het besluit bekend; geeft terug wat
  `GET` geeft. 409 met `nog niet vastgesteld` of `al bekendgemaakt`; 422 met `verzenddag is geen datum`, `verzenddag in de toekomst` of `verzenddag voor het vaststellen`; R-068, migratie 0099)
- `POST /inkomen/aanvragen/:id/besluit/verzending/verbeteren` (de consulent van nu: een andere `dag`, met `reden`; de laatste geldt, en in `bekendmaking.eerder` blijft elke eerdere dag staan. Geeft terug wat `GET`
  geeft. 409 met `nog niet vastgesteld`, `nog niet bekendgemaakt` of `via het portaal bekendgemaakt`; 422 als bij het vastleggen, of met `verzenddag niet veranderd`, `geen reden` of `reden te lang`; R-068, migratie 0115)
- `GET /inkomen/besluiten` (rol `inkomensbesluitvormer`: wat in de hele gemeente op vaststellen wacht, zonder inwoner en zonder bedrag. `volgnummer` is de plaats in de reeks; vanaf 2 gaat het over terugvorderen, en is `beslissing` null. `bekendTotEnMet` is bij `niet behandelen` de laatste dag om het besluit bekend te maken. De vroegste van die dag en de beslistermijn staat bovenaan)
- `GET /inkomen/besluiten/:id` (de besluitvormer: de `versie`, de inwoner, de `tekst` van de brief, de beoordeling, de berekening en de documenten zonder inhoud; `kanaal` is `portaal` of `post`; `houdtTegen` is `eigen zaak` als hij
  eraan meewerkte. Bij een later besluit zijn `beoordeling` en `berekening` null, en staan in `vervolg` het verschil en de `feiten` van na de toekenning. 404 als het niet, of niet meer, ter vaststelling ligt)
- `GET /inkomen/aanvragen/:id/vervolg` (de consulent van de aanvraag, na een toekenning: `vervolg` met het `verschil`, wat er is `teruggekregen` en `hoogstens` terug te vorderen, of null zonder toekenning; de `feiten`
  van na het besluit met een eventueel `raadsbesluit` en hoe ze zijn `afgehandeld`; de `stukken` van na het besluit, met `herkomst` en hoe ze zijn `afgehandeld`; en de `taken`, elk met `soort` en `feit`, of
  `stuk beoordelen` met `stuk`; R-070, migraties 0107 en 0116)
- `POST /inkomen/aanvragen/:id/vervolg/feiten` (`gezien`, `bekendOp`, `vervangt` of null, en `nieuw` met `soort` `besluit van de Raad`, `teruggave` of `toevoeging ingetrokken`. Optioneel `uitStuk`: het stuk waar het in staat, dat daarmee is
  beoordeeld. Geeft terug wat `GET` geeft. 409 met `geen toekenning`, `feiten veranderd` of `stuk al beoordeeld`; 422 met de reden, zoals `geen stuk` of `feit hoort bij het besluit`)
- `POST /inkomen/aanvragen/:id/vervolg/afhandeling` (`feit` en `toelichting`: wat de consulent met de taak deed. 409 met `niets af te handelen`, of met `eerst een besluit` zolang er iets terug te vorderen is)
- `POST /inkomen/aanvragen/:id/vervolg/stukken/:document/afhandeling` (`toelichting`: waarom er door dit stuk niets verandert. Geeft terug wat `GET .../vervolg` geeft. 409 met `stuk al beoordeeld`; 422 met
  `geen toelichting` of `toelichting te lang`)
- `POST /inkomen/aanvragen/:id/documenten` (de consulent van de aanvraag, na een toekenning: `soort` `besluit van de Raad` of `bewijs van teruggave`, en `inhoud` in base64, hoogstens 5 MB. 201 met wat
  `GET .../vervolg` geeft. 409 met `geen toekenning`; 422 met de reden als het bestand niet past)
- `GET /inkomen/aanvragen/:id/vervolgbesluit` (de consulent van de aanvraag: het besluit na het laatste dat is bekendgemaakt, met zijn `volgnummer`, `versie` en `stand`; `belet` zegt waarom het nu niet kan
  (`geen toekenning`, `vorig besluit nog niet bekendgemaakt`, `betaling niet uitgevoerd`, `niets terug te vorderen` of `stuk nog niet beoordeeld`), of null; `vervolg` als hierboven, de `kern` met wat de consulent koos, de `tekst` van
  de brief, en in `eerder` de besluiten na de toekenning die al bekend zijn; R-068 en R-070, migratie 0108)
- `PUT /inkomen/aanvragen/:id/vervolgbesluit` (`volgnummer`, `versie` en `feit` van het scherm, `bedrag` of null om van terugvorderen af te zien, `motivering` en `aanbieden`. Geeft terug wat `GET` geeft. 409
  met het `belet`, `besluit veranderd` of `onderbouwing veranderd`; 422 met `bedrag past niet`, `onvolledig` of `gemeente niet ingesteld`)
- `POST /inkomen/aanvragen/:id/vervolgbesluit/verzending` (`volgnummer` en `dag`: wanneer de brief van dit besluit op de post ging; verder als bij het eerste besluit)
- `POST /inkomen/aanvragen/:id/vervolgbesluit/verzending/verbeteren` (`volgnummer`, `dag` en `reden`; verder als bij het eerste besluit)
- `GET /inkomen/aanvragen/:id/dossier` (de consulent van de aanvraag: `geslotenOp` of null, `openstaand` met wat het sluiten tegenhoudt (`besluit niet bekendgemaakt`, `betaling niet uitgevoerd`,
  `mail niet verstuurd` of `open taak`), `sluitenVanaf`: de dag waarop sluiten een taak wordt, en `bezwaarTot`. Bij een gesloten dossier ook
  `bewaring`: de `categorie`, de `grondslag`, de `termijn` in `jaren` of `weken`, `vroegsteDagVanVernietigen`, en `houdtTegen` is `vordering` na een terugvordering, anders null. Heeft de gemeente voor dit besluit geen
  termijn ingericht, dan is `bewaring` `geen categorie`; R-071, migraties 0109 en 0110)
- `POST /inkomen/aanvragen/:id/sluiting` (sluit het dossier; geeft terug wat `GET` geeft. 409 met `er staat nog iets open` en wat er `openstaand` is, of met `dossier al gesloten`. Heropenen heeft geen
  route: na een nieuw feit of een teruggeboekte betaling is het dossier vanzelf weer open)
- `GET /inkomen/gesloten-dossiers/:zaaknummer` (de consulent bij wie het ligt, of de teamleider van het team: `id`, `zaaknummer`, `geslotenOp`, `team` en `consulent`, zonder inwoner of bedrag. Voor ieder ander,
  en bij een open dossier, 404 met een auditregel)
- `GET /inkomen/vernietigingslijst` (rol `inkomensteamleider`, doel `bewaartermijn inkomen bewaken`; R-073, ADR-0041 en migratie 0113: de gesloten dossiers van de eigen teams waarvan de bewaartermijn voorbij
  is, met `id`, `zaaknummer`, `categorie`, `grondslag`, `geslotenOp`, `vroegsteDagVanVernietigen` en de `stand` `wacht op controle` of `akkoord`; geen inwoner of bedrag. Een auditregel per dossier)
- `GET /inkomen/vernietigingslijst/uitgezonderd` (rol en doel als hierboven; R-073, V-I35: de dossiers van de eigen teams die nu zijn uitgezonderd, met `id`, `zaaknummer`, `geslotenOp`,
  `uitgezonderdTotEnMet`, `reden`, `door` (de weergavenaam, of null), `vastgelegdOp` en `uitzondering`, het nummer van het oordeel. Een auditregel per dossier)
- `POST /inkomen/vernietigingslijst/:id/akkoord` (`geenBezwaar` moet `true` zijn: de teamleider ging na dat er geen bezwaar of beroep loopt; anders 422 met `bezwaar niet nagegaan`. Geeft het dossier zoals het
  dan op de lijst staat) en `POST /inkomen/vernietigingslijst/:id/uitzonderen` (`reden` van hoogstens 500 tekens en `einddatum` na vandaag; anders 422 met de reden). Beide 409 met `niet op de lijst`, en een
  tweede akkoord met `al akkoord`; 404 met een auditregel voor wie het team niet leidt. Met `vervangt`, het nummer van een `uitzondering`, krijgt een uitgezonderd dossier een andere einddatum; geldt die
  uitzondering niet meer, dan 409 met `uitzondering geldt niet meer`. De API vernietigt niets
- `GET /inkomen/aanvragen/:id/betaling` (de consulent van de aanvraag: welke `rekening` er geldt, als volgnummer en nooit het nummer zelf, de `aanvraag` en het `zaaknummer`, de `stand` en `weigerreden` van de laatste betaalopdracht, `afhandeling` (`betaaldOp` en `toelichting` als de gemeente buiten het systeem betaalde, anders null), `uiterlijk`, `dringend` en
  wat een ander rekeningnummer nu doet: `mogelijk` is `wijzigen`, `vervangen` of null. Migraties 0104 en 0112)
- `POST /inkomen/aanvragen/:id/rekeningnummer` (`gezien`: het volgnummer op het scherm, 0 als er na een aanvraag op papier nog geen nummer is, en `rekeningnummer`. Alleen zolang de betaling niet is aangeboden; een vrijgave vervalt. 409 met `betaling loopt al` of
  `rekeningnummer veranderd`; 422 met `rekeningnummer klopt niet`, `rekeningnummer niet veranderd` of `rekeningnummer al geweigerd`)
- `POST /inkomen/aanvragen/:id/vervangende-betaling` (dezelfde velden. Eén nieuwe betaalopdracht nadat de vorige is teruggeboekt, of om het rekeningnummer is geweigerd; anders 409 met `niets te vervangen`)
- `GET /inkomen/besluiten/:id/documenten/:document` (de inhoud als bijlage, met een auditregel op het document)
- `POST /inkomen/besluiten/:id/vaststellen` (`versie`; geeft het `kenmerk`, de `dagtekening` en `bezwaarTot`. Migratie 0097. Verbruikt in dezelfde transactie draagkracht; veranderde die intussen door een
  ander besluit van dezelfde inwoner, dan 409 met `draagkracht veranderd` en `draagkrachtNogOver`. Stemde de inwoner in met het portaal, dan is het besluit meteen bekendgemaakt; anders is `bezwaarTot` null tot de verzending)
- `POST /inkomen/besluiten/:id/terugsturen` (`versie` en `reden`)
- `GET /inkomen/betalingen` (rol `uitkeringsadministrateur`: `staatStil` zegt of het betalen na een herstel stilstaat, en `betalingen` geeft elke betaalopdracht van de gemeente die nog niet is uitgevoerd of buiten het systeem betaald, met alleen het `kenmerk`, de `naam`, het `rekeningnummer`, het `bedrag`, welke `rekening` dat is, de
  `stand`, de `weigerreden`, het aantal `pogingen`, `opnieuwVanaf`, de laatste dag om te betalen (`uiterlijk`, en `dringend` vanaf een week ervoor), `eerderBetaald` (er ging na een herstel al een betaling zonder besluit naar dit rekeningnummer), `afTeHandelen` en `houdtTegen`; een
  auditregel per opdracht. Een opdracht ontstaat als een toekenning is bekendgemaakt. Migraties 0100 en 0102)
- `GET /inkomen/betalingen/aansluiting` (rol `uitkeringsadministrateur`; `maand` als JJJJ-MM, anders deze maand. Aantallen en totalen, zonder naam, rekeningnummer of kenmerk: `dagen` en `totaal` met `vrijgegeven`, `aangenomen`,
  `uitgevoerd` en `teruggeboekt`, `verschil` per stand van wat die maand is vrijgegeven en nu niet is uitgevoerd, en apart `buitenHetSysteem`. `nogBezig` als de maand nog loopt. Eén auditregel, met de maand)
- `POST /inkomen/betalingen/:kenmerk/vrijgeven` (`rekening`: het volgnummer op het scherm. 409 met `al vrijgegeven`, `rekeningnummer veranderd` of `besluit ontbreekt`; 422 met `eigen zaak` voor wie de
  toekenning voorbereidde of vaststelde; anders 404, met een auditregel)
- `POST /inkomen/betalingen/:kenmerk/opnieuw-aanbieden` (`poging`: het aantal pogingen op het scherm. Alleen als het financiële systeem de opdracht na die poging niet kent, en op zijn vroegst een werkdag
  later (`opnieuwVanaf`); anders 409 met `niet opnieuw aan te bieden` of `nog te vroeg om opnieuw aan te bieden`. 422 en 404 zoals bij het vrijgeven; een auditregel. Migratie 0102)
- `POST /inkomen/betalingen/:kenmerk/buiten-het-systeem-betaald` (`betaaldOp` en `toelichting`. Alleen bij `afTeHandelen`: het financiële systeem weigerde de opdracht en er kan geen vervangende komen; anders 409 met
  `betaling niet af te handelen`. 422 met `geen toelichting`, `toelichting te lang`, `datum in de toekomst`, `betaald vóór het besluit` of `eigen zaak`; anders 404. Een auditregel, zonder de toelichting. Migratie 0112, ADR-0049)
- `GET /inkomen/betaalstop` (rol `uitkeringsadministrateur`: `stil` is null als het betalen loopt. Na een herstel uit een back-up: de `stop`, `begonnenOp`, `sinds` (het laatste moment in de back-up), `wachtOp` (waarom het
  betalen nog niet aan kan, of null) en per betaling het `kenmerk`, de `naam`, het `rekeningnummer`, het `bedrag`, de `stand`, de `vergelijking` met het financiële systeem, `zonderBesluit` en `nagegaan`; een
  auditregel per betaling. Was de hele database weg, dan ook `gevonden`: per betaling die alleen het financiële systeem nog kende het `kenmerk`, de `naam`, het `rekeningnummer`, het `bedrag`, `ontvangenOp`, de
  `stand`, de `uitkomst` (`aanvraag`, `geen aanvraag` of null) en `mogelijk`: het zaaknummer en de datum van ontvangst van aanvragen met dit rekeningnummer, elk met een auditregel. Migraties 0105 en 0106, ADR-0049)
- `POST /inkomen/betaalstop/:stop/gevonden/:kenmerk` met `{ zaaknummer }` (bij welke aanvraag een gevonden betaling hoort, of null als die er niet meer is. 409 met `zaaknummer onbekend`, `andere inwoner`,
  `eerst de oudere betaling`, `nog niet vergeleken`, `heeft al een betaling`, `niets na te gaan` of `betalen staat niet stil`; een auditregel bij de betaling, en een bij de aanvraag)
- `POST /inkomen/betaalstop/:stop/betalingen/:kenmerk/nagegaan` (een betaling zonder besluit is uitgezocht. 409 met `niets na te gaan` of `betalen staat niet stil`; een auditregel)
- `POST /inkomen/betaalstop/:stop/hervatten` (zet het betalen weer aan. 409 met `betalingen nog koppelen`, `nog niet vergeleken`, `betalingen nog nagaan`, `betalingen niet bekend` of `betalen staat niet stil`; een auditregel)

Elk antwoord van de beoordeling, de berekening, het besluit, de betaling, wat er na het besluit volgt en het dossier, bij lezen en bij schrijven, geeft ook `zaakkop`: de inwoner (naam), de stand en de termijn, zoals op het overzicht (R-072, AUD-060). De proefberekening
legt niets vast en geeft haar niet.

Een feit en een raadsbesluit dragen ook `gezien` (het hoogste volgnummer op het scherm), `bekendOp` en `vervangt` (bij een correctie het volgnummer dat niet klopte, anders null). Schrijven
bij de beoordeling geeft de hele beoordeling terug, zoals `GET` (migratie 0093). 409 met `nog niet opgepakt`, `buiten de route`, `beoordeling veranderd`, `feiten veranderd`, `aanvulling al gevraagd` of `besluit vastgesteld`, en bij rekenen met `beoordeling niet klaar`, `berekening veranderd`, `uitkomst veranderd` of wat er ontbreekt; 422 met de `reden`
bij een invoerfout; 400 zonder de waarde bij een verzoek dat niet klopt.

De lijsten geven 403 zonder de rol. Op één aanvraag is elke weigering een 404 met een auditregel, ook voor wie alleen een rol van de Wmo of Jeugd heeft (V-I14); voor een inwoner 403.
Een aanvraag naar een ander team en al het werk van een consulent tegelijk overdragen kan hier nog niet.

## Jeugd: portaal

Jeugd (R-037 tot en met R-039 van jeugd, ADR-0042 en ADR-0043; module `jeugd`, rol `inwoner`, met de bevoegdheid bij
elk verzoek opnieuw uit de gezagsbron):

- `GET /portaal/jeugd/kinderen` (de kinderen voor wie deze ouder nu mag aanvragen: sleutel, voornaam en leeftijd,
  nooit een BSN; leeg als er geen zijn of de bron zwijgt)
- `POST /portaal/jeugd/aanvragen` (`kind` als sleutel, `voorziening`, `hulpvraag`, optioneel `instemmingPortaal`; 201
  met de ontvangstbevestiging en de uiterste beslisdatum, 404 als het niet mag, 422 met `reden` zonder Jeugdteam of
  bij een onbekende voorziening, 400 bij een extra veld; optioneel `inzending` zoals bij een melding, met 409
  `al ontvangen`; optioneel `emailadres` samen met `instemmingPortaal`, met 422 `geen geldig e-mailadres`, zoals bij een melding)
- `GET /portaal/jeugd/aanvragen` en `GET /portaal/jeugd/aanvragen/:id` (alleen de aanvrager, zolang hij nu bevoegd is;
  anders 404, zonder reden, met een auditregel; `kanNogInstemmen` zegt of instemmen nog kan; `einde`: null, of `soort` (`doorgestuurd` of `gesloten`),
  `op` en `bericht`, het ID van het bericht erover of null, R-095 en R-096 van jeugd)
- `POST /portaal/jeugd/aanvragen/:id/instemming` (zonder inhoud: later alsnog instemmen met berichten over deze aanvraag; 204,
  409 met `al ingestemd`, `al vastgesteld`, `ingetrokken`, `doorgestuurd` of `zaak gesloten`, anders 404; migratie 0060)

De auditregel noemt in `namens` het kind. De API start niet zonder `GEZAGSBRON=nagebootst` en `KINDSLEUTEL_GEHEIM`
(minstens 32 tekens); een rij in `nagebootste_gezagsbron_aanwijzing` (alleen de beheerrol schrijft; migratie 0045)
laat de bron over een kind iets anders zeggen of zwijgen, en `gemeente_instelling.jeugdteam` noemt het team waar een
aanvraag terechtkomt.

## Jeugd: werkplek

In de werkplek (R-041 van jeugd):

- `GET /jeugd/werkvoorraad` (rol `jeugdconsulent`, alleen wat aan jou is toegewezen). Hier, in `GET /jeugd/teams` en in
  `GET /jeugd/aanvragen/:id` geeft `termijn` de termijnstatus en de resterende dagen, of `null` als er geen termijn loopt (R-038), en
  `wachtOp` wie nu aan zet is (`consulent`, `besluitvormer`, `aanbieder` of `teamleider`, R-041)
- `GET /jeugd/teams` (rol `jeugdteamleider`: de eigen Jeugdteams met consulenten en aanvragen, zonder inhoud, en in `emailNietVerstuurd` het ID
  en het zaaknummer van de aanvragen waarbij de e-mail na 48 uur nog niet weg is, en in `andereTeams` de Jeugdteams waar een aanvraag heen kan)
- `GET /jeugd/teams/stappen` (rol `jeugdteamleider`; per eigen team en per stap het aantal aanvragen en de dagen van de langst wachtende, zoals
  `GET /teamwerkvoorraad/stappen`, met dezelfde velden; één auditregel `stappen raadplegen` per team; R-084, ADR-0053)
- `GET /jeugd/teams/:team/stappen/:stap` (rol `jeugdteamleider`; de aanvragen in de stap, zoals `GET /teams/:team/stappen/:stap`; audit per aanvraag; 404 met
  een auditregel op het team als je er geen teamleider van bent; R-084)
- `GET /jeugd/mijn-teams` (rol `jeugdteamleider`: de eigen Jeugdteams met de namen van de consulenten, zonder de aanvragen; één auditregel per team)
- `POST /jeugd/teams/:team/overdragen` (rol `jeugdteamleider`: `van`, `naar`, `reden`, zoals `POST /teams/:team/overdragen`; 200 met het ID en
  het zaaknummer van elke aanvraag, 404 of 422 met een auditregel; AUD-069)
- op één aanvraag `GET /jeugd/aanvragen/:id`, `POST .../oppakken` (de consulent van nu) en `POST .../toewijzen` (de
  teamleider, met `van`, `naar` en bij herverdelen `reden`; 409 `toewijzing veranderd`, 422 met `reden`) en `POST .../ander-team` (de
  teamleider, naar een ander Jeugdteam, altijd met `reden`; AUD-017); elke
  weigering daar is een 404 met een auditregel, voor een inwoner 403.

Een rol past bij het domein van het team (migratie 0046).

Op dezelfde aanvraag, na het oppakken (anders 409 `nog niet opgepakt`):

- `POST .../andere-ouder` (`uitkomst`, `dag`, `manier`; R-040)
- `POST .../blokkade` (`reden`) en `.../blokkade/opheffen` (R-039; migratie 0047)
- `GET` en `PUT .../beoordeling` (met `versie`; 409 `beoordeling veranderd`; R-042, migratie 0048)
- `POST` en `GET .../documenten` (`{ zaaknummer, zaakkop, documenten }`; audit per document, of één op de aanvraag als de lijst leeg is), `GET .../documenten/:doc` en `POST .../documenten/:doc/vrijgeven` (`soort` uit de
  lijst van Jeugd; 409 `al vrijgegeven`)
- de `GET` van de beoordeling, de documenten en het besluit geeft ook `zaakkop`: het kind (naam en leeftijd), de aanvrager (naam), de stand en
  de beslistermijn, zoals op het overzicht (R-041, AUD-060)
- de ouder ziet wat is vrijgegeven via `GET /portaal/jeugd/aanvragen/:id/documenten` en `.../documenten/:doc`.

De taken `andere ouder` en `kind twaalf geworden` zijn afgeleid en staan in de werkvoorraad en bij de aanvraag.

## Jeugd: een zaak na een verwijzing

Een aanbieder kan na een verwijzing door een arts om een toewijzing vragen (R-110 tot en met R-114 van jeugd, ADR-0058, migratie 0138). Het verzoek komt als bericht
binnen, niet via een route. `GET /jeugd/werkvoorraad`, `GET /jeugd/teams` en `GET /jeugd/aanvragen/:id` noemen `weg`: `portaal` of `verwijzing`. Na een verwijzing zijn `hulpvraag` en
`aanvrager` null, geeft `verwijzing` wat de aanbieder vroeg, wat het gezag tegenhoudt en welke ouders het gezag hebben, en zijn `beoordeling`, `woonplaats`, `andere-ouder`, `blokkade`
en `intrekking` er niet, en kan een document niet worden vrijgegeven (409 `geen aanvraag van een ouder`).

- `GET /jeugd/verzoeken-zonder-zaak` (rol `jeugdteamleider`: verzoeken van de laatste acht weken waar geen zaak van kwam, met `ontvangenOp`, `aanbieder`, `referentie` en
  `reden`; niets over het kind; een auditregel per bericht)
- `GET` en `PUT /jeugd/aanvragen/:id/verwijzing` (de consulent van de aanvraag: de toets met `versie`, `woonplaats`, `verwijzing`, `contract` en bij elk een toelichting. De
  `GET` geeft ook `bekend` (leeftijd, product, of er al een toewijzing loopt) en `zaakkop`. 409 `beoordeling veranderd`; 422 met `reden`; 404 of 409 `geen zaak na een verwijzing` als
  een ouder aanvroeg; 409 `buiten het platform afhandelen`; R-113)
- `POST /jeugd/aanvragen/:id/gezag` (zonder inhoud: vraagt de bron wie het gezag heeft; 200 met `uitkomst`: `vastgesteld`, `niet vastgesteld` of `bron niet
  bereikbaar`; niet meer na het bekendmaken; R-114)
- `POST /jeugd/aanvragen/:id/besluit/brief/:ouder` (de brief aan één ouder met gezag, met alleen die naam en zonder adres. Vraagt het gezag opnieuw op: 409 `gezag veranderd` als deze
  ouder het niet meer heeft, 422 met `reden` als het niet vaststaat of er een blokkade geldt. `.../besluit/verzending` kan pas als elke brief is geopend: 409 `brief nog niet
  geopend`; R-114)
- `PUT .../besluit` kent na een verwijzing alleen een toekenning (422 `na een verwijzing alleen toekennen`), alleen de aanbieder van het verzoek, en `gezagsdrager`: welke
  ouder met de toewijzing meegaat, nodig als `teKiezenGezagsdragers` er meer dan één noemt

## Jeugd: besluit, toewijzing en sluiten

Het besluit (R-043 en R-047 van jeugd, migraties 0049 tot en met 0051), voor de consulent van de aanvraag:

- `POST .../woonplaats` (`uitkomst`, `grond`)
- `GET` en `PUT .../besluit` (met `versie`). Een concept heeft een `uitkomst`: `toekenning` of `afwijzing`, en bij een afwijzing `gronden`, wat de gemeente
  vroeg (`gevraagd`, `gevraagdOp`) en `steuntOpAfwijkendeGegevens` in plaats van wat bij de hulp hoort (R-093 van jeugd, migratie 0131). 422 met `reden`,
  zoals `artikel verordening ontbreekt`. `GET` noemt ook `afwijzingsgronden` (met het artikel, en of de grond nu kan), `reactieverzoeken`, `eerstReageren`
  (waarom aanbieden nog niet kan, of null), `uitstel` en `aanvulling`. De derde `uitkomst` is `niet behandelen`, met alleen een motivering (R-094)
- `POST .../besluit/aanbieden` (422 met `ontbreekt`, of met `reden` zonder woonplaats in deze gemeente of als de gemeente voor Jeugd geen
  functie en mandaatbesluit instelde (`gemeente niet ingesteld`, migratie 0068); 409 als het concept veranderde). Bij een afwijzing 422 met `reden` `grond past niet bij
  de woonplaats`, en `reactie nog niet gevraagd`, `reactiebrief nog niet geopend` of `reactie afwachten` zolang de ouder eerst mag reageren
- `POST .../besluit/reactieverzoek` (R-094 van jeugd, migratie 0132: de ouder om een reactie vragen, met `afwijking` en `uiterlijk`; geeft `id`, `uiterlijk` en
  `kanaal`: `portaal` is een bericht `reactie gevraagd`, `post` een brief. Toetst het gezag opnieuw: 422 `aanvrager niet bevoegd`, en dan gaat er niets uit.
  422 ook als het opgeslagen concept geen afwijzing op afwijkende gegevens is; 409 `reactie al gevraagd` en `al aangeboden`)
- `POST .../besluit/reactieverzoek/brief` (de laatste vraag om af te drukken, zonder adres; toetst het gezag opnieuw. Pas daarna telt een vraag per post. 409
  `geen reactie gevraagd`, `staat in het portaal` of `termijn om te reageren voorbij`)
- `POST .../besluit/reactie` (wat de ouder zei, één keer per vraag: `vraag` (de hoeveelste vraag, 1 is de eerste), `dag`, `weg` (`brief`, `e-mail`, `telefoon`
  of `balie`) en `inhoud`; 422 met `reden`; 409 `geen reactie verwacht`, en `er is een nieuwere vraag` als de reactie bij een eerdere vraag hoort)
- `POST .../besluit/uitstel` (uitstel waarmee de ouder schriftelijk instemde, tot het besluit is vastgesteld: `ingestemdOp`, `weg` (`brief` of `e-mail`),
  `eersteDag` en `laatsteDag`; geeft de nieuwe `uitersteDatum`, of null zolang de termijn stilstaat; 422 met `reden`)
- `POST .../besluit/aanvulverzoek` (R-094 van jeugd, migratie 0134: de ouder om een aanvulling vragen, met `stukken` en `uiterlijk` zoals bij de Wmo; geeft `id`,
  `uiterlijk` en `kanaal`. Toetst het gezag opnieuw: 422 `aanvrager niet bevoegd`, en dan gaat er niets uit. 409 `aanvulling al gevraagd` en `al aangeboden`)
- `POST .../besluit/aanvulverzoek/brief` (de vraag om af te drukken, zonder adres; toetst het gezag opnieuw. Vanaf de eerste keer telt de vraag en staat de termijn
  stil. 409 `geen aanvulling gevraagd`, `staat in het portaal` of `termijn om aan te vullen voorbij`)
- `POST .../besluit/aanvulling` (dat een gevraagd stuk er is, met `stuk`, `dag` en `weg` zoals bij de Wmo; geeft `id`, `ontvangenOp` en `stand`. 409 ook
  `aanvulbrief nog niet geopend`)
- `POST .../taken/afhandelen` (`taak`; gaat ze over de toewijzing, dan ook `uitkomst`: `hulp op een andere manier toegewezen`, `hulp gaat
  niet door` of `anders`, en `toelichting`, hoogstens 500 tekens; 422 met `reden` als er een ontbreekt of als ze niet bij de taak past; 409
  `taak verdwijnt vanzelf` zolang het bericht aan de aanbieder nog wacht; R-044 en R-045)
- `POST .../besluit/brief`: de brief van een vastgesteld besluit, als dat per post gaat. Toetst het gezag opnieuw
  (422 met de reden; dan geen brief). 409 `nog niet vastgesteld` of `al bekendgemaakt`; zo vaak als nodig
- `POST .../besluit/verzending` (`dag`): de dag waarop de brief op de post ging. Daarmee is het besluit bekendgemaakt en gaat de
  toewijzing naar de aanbieder. Eén keer, niet terug te draaien; 422 `verzenddag is geen datum`, `verzenddag in de toekomst`,
  `verzenddag voor het vaststellen` of `brief nog niet geopend` (migratie 0058)

Vaststellen:

- `GET /jeugd/besluiten`, `GET /jeugd/besluiten/:id` en `POST /jeugd/besluiten/:id/vaststellen` (met `versie` en
  `beoordelingsversie`; rol `jeugdbesluitvormer`; nooit wie voorbereidde; het gezag opnieuw getoetst; in één
  transactie het besluit, het bericht voor de aanvrager en de toewijzing met één JW301). Stemde de ouder niet in met het portaal,
  of is het kind twaalf of ouder, dan alleen het besluit, en is `bezwaarTot` null: de consulent verstuurt het per post. 409
  `inrichting veranderd` als de gemeente na het aanbieden wijzigde wie er ondertekent, of het artikel uit de verordening waar de afwijzing op steunt; de
  consulent leest dat in `inrichtingVeranderd`. 409
  `product beëindigd` als de aanbieder of het product vóór de ingangsdatum stopt; de consulent leest dat in `productBeeindigd`, en elke aanbieder in
  `aanbieders` draagt `laatsteDag` (AUD-071). Aanbieden geeft dan 422 met dezelfde reden. 409 `aanbod veranderd` als de gemeente na het aanbieden de
  productcode wijzigde; de consulent leest dat in `aanbodVeranderd` (migratie 0118). Een afwijzing en `niet behandelen` maken geen toewijzing en vragen geen uitkomst over de
  andere ouder. 409 `aanvulling ontvangen` als er na het aanbieden een gevraagd stuk binnenkwam, en `niet behandelen kan niet meer` na de vier weken (R-094). `GET /jeugd/besluiten` noemt bij elk besluit `beslissing` (de uiterste datum met de uitleg), en `GET /jeugd/besluiten/:id` de `reactieverzoeken`
  en de `aanvulling`
- `POST /jeugd/besluiten/:id/terugsturen` (`versie`, `beoordelingsversie` en `reden`; rol `jeugdbesluitvormer`; nooit wie voorbereidde):
  terug naar de consulent, 200 met `id`. 422 `reden ontbreekt`, `reden te lang` of `eigen zaak`; 409 als het niet meer wacht of een
  versie veranderde, met `teruggestuurd` als een ander het al terugstuurde. De consulent leest de reden in `teruggestuurd` bij `GET
  .../besluit`, tot hij opnieuw aanbiedt (R-043 van jeugd, migratie 0073)

Aanbieden weigert (422 met `ontbreekt`) als er nu geen geldige JW301 te maken is; het concept heeft daarvoor optioneel
`telefoonOuder` en `redenNietViaBerichtenverkeer` (dan geen bericht, wel een taak).

- `POST /jeugd/aanvragen/:id/toewijzing/opnieuw-versturen` (`telefoon`, mag leeg; de consulent van de aanvraag, vanuit
  een open taak: een nieuw bericht met hetzelfde toewijzingsnummer; 409 `niets te versturen` of `bericht nog niet
  verzonden`, 422; R-045 van jeugd)
- `POST /jeugd/aanvragen/:id/toewijzing/zelf-afronden` (`uitkomst` en `toelichting`, zoals bij `taken/afhandelen`; de consulent van de
  aanvraag, zolang het bericht nog wacht en er een taak over openstaat; niet terug te draaien): trekt het bericht in, 200 met `stand`
  `ingetrokken`; 409 `bericht al verzonden` of `niets af te ronden`, 422 met `reden` (R-044 van jeugd, migratie 0071)
- `POST /jeugd/aanvragen/:id/sluiten` (de consulent van de aanvraag; 409 `er staat nog iets open` met `openstaand`;
  niet terug te draaien): daarna geeft elke andere handeling 409 `dossier gesloten`, behalve de blokkade en de taak
  `retourbericht na sluiten`
- `POST /jeugd/aanvragen/:id/intrekking` (de consulent van de aanvraag, na het oppakken: de ouder trok de aanvraag in, met `dag`,
  JJJJ-MM-DD, en `weg`: `brief`, `e-mail`, `telefoon` of `balie`; één keer en niet terug te draaien). Toetst het gezag opnieuw en sluit
  het dossier. 200 met `ingetrokkenOp`, `weg` en `kanaal` van de bevestiging. 409 `al vastgesteld`, `al bekendgemaakt` of
  `dossier gesloten`; 422 met de reden bij een dag of manier die niet kan, of `aanvrager niet bevoegd`,
  `gezagsbron niet bereikbaar` of `andere ouder heeft ook het gezag` (R-049 van jeugd, migratie 0062)
- `POST /jeugd/aanvragen/:id/intrekking/brief` (de bevestiging om af te drukken, met de naam van de ouder en zonder adres; kan ook na
  het sluiten. Toetst het gezag opnieuw; 409 `niet ingetrokken` of `staat in het portaal`)
- `GET /jeugd/werkvoorraad/gesloten` (rol `jeugdconsulent`: de eigen zaken die in de laatste zes weken zonder besluit zijn gesloten, met `id`, `zaaknummer`, `voorziening`,
  `geslotenOp` en `reden`; R-096 van jeugd; een auditregel per zaak)
- `GET /jeugd/aanvragen/:id/einde` (de consulent van de aanvraag: hoe de zaak eindigde en wat nu kan; R-095 en R-096 van jeugd, migratie 0136. Zoals
  `GET /meldingen/:id/einde`, met `andereGemeenteKanNiet` erbij: waarom doorsturen naar een andere gemeente niet kan, of null)
- `POST /jeugd/aanvragen/:id/doorsturen` (R-095: vastleggen dat de aanvraag is doorgestuurd, met `soort` (`andere gemeente` of `andere instantie`), `naar`, `dag` en
  `reden`; één keer en niet terug te draaien, en er gaat niets naar buiten. Toetst het gezag opnieuw en sluit het dossier. 201 met `doorgestuurdOp` en `kanaal`, null als
  de ouder niet bevoegd is. 422 met `reden`, ook `woonplaats niet in een andere gemeente` en `gezagsbron niet bereikbaar`; 409 `nog niet opgepakt`, `besluit aangeboden`, `al
  vastgesteld`, `al bekendgemaakt`, `ingetrokken`, `doorgestuurd` of `zaak gesloten`)
- `POST /jeugd/aanvragen/:id/sluiten-zonder-besluit` (R-096: met `reden`, `dubbel` (met `andereZaak`, een zaaknummer) of `overleden`. 201 met `geslotenOp`, `reden` en
  `kanaal`. 422 met `reden`, ook `andere zaak niet gevonden` voor elk nummer dat niet past; 409 zoals bij doorsturen, behalve `besluit aangeboden`. 503 als de zaak die
  doorloopt bezet is)
- `POST /jeugd/aanvragen/:id/heropenen` (R-096, zonder inhoud: de gesloten zaak staat weer waar ze stond; 201 met `heropendOp`; 409 met de reden als ze niet zonder besluit
  gesloten is)
- `POST /jeugd/aanvragen/:id/einde/brief` (de bevestiging om af te drukken, met de naam van de ouder en zonder adres. Toetst het gezag opnieuw; 409 als er geen brief bij
  hoort)
- `GET /jeugd/aanvragen/:id` geeft in `dossier` wat er openstaat, tot wanneer bezwaar kan, en na het sluiten de
  bewaring (8.1.2, twintig jaar, nooit eerder begonnen dan de einddatum van de toekenning; R-046 van jeugd, migratie
  0053: `bewaarcategorie` per domein)

`GET /portaal/berichten` geeft de berichten van alle domeinen, elk met `domein`; een bericht van Jeugd opent alleen
wie nu bevoegd is.

Gezag dat volgens de bron in onderzoek is, telt als niet bevoegd (R-039 van jeugd).
