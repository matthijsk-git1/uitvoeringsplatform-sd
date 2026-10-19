# LES-0008: De inloglimiet van de BFF gold achter nginx voor iedereen samen

- Context: werkplek en BFF (ADR-0018), dreigingsmodel D1
- Categorie: ontbrekende-test
- Herhaling van: deels LES-0006 (een beveiligingsmaatregel niet getest zoals hij uitgerold wordt);
  de oorzaak hier is een open [A] die bij de uitrol niet is nagelopen
- Status: goedgekeurd

## Wat ging er mis

De BFF laat hoogstens 20 inlogpogingen per minuut per IP-adres toe (M4). In het cluster staat
nginx (de werkplek) vóór de BFF, en de BFF zag alleen het adres van nginx. De limiet gold daar dus
voor alle gebruikers van alle gemeenten samen: 20 verzoeken per minuut van wie dan ook
blokkeerden het inloggen voor iedereen. Het dreigingsmodel had dit als [A] staan ("achter een
proxy vraagt het IP-adres `trust proxy`"), maar bij de uitrol in het cluster is die aanname niet
nagelopen.

## Hoe ontdekt

Bij punt 3 van de review van week 4: de specificaties via de browser tegen het cluster kregen 429
bij twee runs kort na elkaar.

## Oorzaak

- [F] Express gebruikt het adres van de verbinding als `req.ip`, tenzij `trust proxy` aan staat.
  Bron: https://expressjs.com/en/guide/behind-proxies.html
- De unittests van de limiet stuurden verzoeken rechtstreeks naar de BFF. De vorm waarin hij
  uitgerold wordt (achter nginx) kwam in geen test voor.
- [F] Bij de fix bleek nog iets: in kind ziet nginx verkeer van buiten als `10.244.0.1`, een
  adres binnen het pod-subnet (`10.244.0.0/16`). Gecontroleerd in het toegangslog van nginx,
  2026-10-19. Het eerste plan wilde de BFF het hele pod-subnet als proxy laten vertrouwen. Dan was
  `10.244.0.1` ook vertrouwd, en telde het adres dat de afzender zelf in `X-Forwarded-For` zet.

## Oplossing

- `VERTROUWDE_PROXY_HOPS` in de BFF: het aantal proxy's vóór de BFF. Standaard 0, in het cluster 1.
  Express neemt dan het adres dat nginx achteraan in `X-Forwarded-For` zet; wat de afzender
  ervoor zet, telt niet. Een aantal en geen adresbereik: dat hangt alleen af van wie de BFF kan
  bereiken, en dat legt de NetworkPolicy vast (aanvulling op ADR-0018).
- `controleer-afscherming.sh` controleert ook `postgres -> bff:3001: dicht`.
- Zie de pull request "fix(bff): inloglimiet per afzender achter nginx".

## Les

Loop bij elke uitrol in een nieuwe vorm (achter een proxy, in een cluster) de [A]'s van het
dreigingsmodel na. Vertrouw een proxy op het aantal hops als je niet zeker weet welke adressen er
vóór de proxy kunnen opduiken.

## Borging

- Gekozen borging: test en pipeline-controle.
- Waar:
  - `apps/bff/src/auth/auth.controller.test.ts`: een vervalst adres geeft geen eigen teller, met en
    zonder vertrouwde proxy; met één vertrouwde proxy heeft elk doorgegeven adres een eigen teller;
    zonder header telt het adres van de verbinding. Op de oude code faalden de twee tests die per
    adres een eigen teller verwachten.
  - `scripts/cluster/controleer-inloglimiet.sh`, in de CI-job `cluster`. Van buiten geven
    vervalste adressen na hoogstens 21 pogingen 429. Een poging van binnen de pod van de werkplek
    (een ander adres voor nginx) krijgt 302. Met `VERTROUWDE_PROXY_HOPS=0` faalt die tweede
    controle (geprobeerd, 2026-10-19).
- Voorstel, niet geborgd: in het dreigingsmodel bij elke [A] noemen in welke omgeving hij is
  nagelopen.
