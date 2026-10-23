# Besluiten briefing B

Besloten door Matthijs op 2026-10-21 (woensdag). Peildatum: 2026-10-21 (woensdag).

## Nieuwe en aangepaste regels (voor `regels.md`)

| Regel-ID (voorlopig) | Inhoud | Soort | Cases |
| --- | --- | --- | --- |
| R-001 (aanvulling) | De zeven dagen voor het persoonlijk plan tellen als de onderzoekstermijn: meldingsdatum is dag 0, de Algemene termijnenwet geldt. De datum heet "einde wettelijke plangelegenheid", niet "uiterste datum". | wet (lezing) | GC-027, GC-028, GC-029, GC-030, GC-034, GC-035, GC-036, GC-037, GC-031, GC-032 |
| R-001 (aanvulling) | Het exacte ontvangsttijdstip van een melding wordt bewaard en verandert niet door latere handelingen. | eigen productregel [P] | GC-050 |
| R-005 (aanvulling) | Nieuw doel `melding ontvangen`, voor een medewerker die een melding vastlegt. Grondslag: B-001 art. 2.3.2 lid 1. | eigen productregel [P] | GC-034 |
| R-VB1 | De ontvangstbevestiging noemt de uiterste onderzoeksdatum, de plangelegenheid ("in elk geval tot en met") en gratis cliëntondersteuning. Ze staat officieel in het portaal; de e-mail is alleen een kennisgeving, binnen 48 klokuren. | eigen productregel [P] binnen B-007 art. 2:8 en 2:10 | GC-027, GC-051 |
| R-VB2 | Een vraag die alleen gaat over een algemene voorziening, is een contactmoment: geen termijn, niet in de werkvoorraad. Een anonieme vraag blijft anoniem; een bekende inwoner mag gekoppeld worden. | eigen productregel [P] | GC-033, GC-034, GC-035 |
| R-VB3 | Een persoonlijk plan wordt nooit geweigerd, ook niet na de zevende dag. De onderzoekstermijn loopt gewoon door. | eigen productregel [P] | GC-037, GC-034 |

## Per vraag

1. **Zeven dagen tellen: optie A.** Bron: B-001 art. 2.3.2 lid 2; B-006 art. 1 lid 1, art. 2 en art. 4 onder a. Steun: art. 4:17 lid 1 Awb sluit de termijnenwet uitdrukkelijk uit waar dat de bedoeling is, wat erop wijst dat ze anders wel geldt. Geen uitspraak gevonden die dit voor de Wmo bevestigt of tegenspreekt. Het is de lezing die de inwoner niet benadeelt.
2. **Plan na dag 7: nooit weigeren** (R-VB3). De wet geeft het recht tot de start van het onderzoek (lid 2) en verplicht het college zo'n plan te betrekken (lid 5). Geen gevolg voor de zes weken.
3. **Kanaal: portaal officieel, e-mail als kennisgeving** (R-VB1). Voorwaarde: de inwoner heeft laten weten via het portaal bereikbaar te zijn (B-007 art. 2:8).
4. **Wanneer is een vraag een melding:** de inhoud beslist, niet het kanaal of de vorm. Bron: B-008 par. 3.4; B-nieuw-2. De twijfelregel uit de briefing ("twijfel = melding") is nog niet besloten en niet getest.
5. **Contactmoment wordt melding:** beide opties zijn juist, voor verschillende feiten (GC-034 en GC-035).
6. **Contactmoment en persoonsgegevens:** anoniem als de inwoner anoniem blijft; koppelen mag als de inwoner bekend is (R-VB2). Doel en bewaartermijn van het contactmoment zijn nog open, en of vrije tekst mag ook.
7. **Auditdoel:** nieuw doel `melding ontvangen` (R-005), voor een medewerker die een melding vastlegt (GC-034).
8. **Inhoud bevestiging:** overgenomen uit flows stap 1, met "in elk geval tot en met" voor de plandatum (R-VB1).
9. **Melding eerst ten onrechte contactmoment:** de wettelijke datum blijft; een later plan wordt toch aangenomen (via R-VB3).
10. **GC-011:** nog niet nagekeken. GC-050 blijft tot dat gebeurd is.

## Nummering

De cases zijn omgenummerd van het voorlopige briefingnummer naar het GC-nummer.

| GC-nummer | Was | Bestand |
| --- | --- | --- |
| GC-027 | B-1 | `GC-027-ontvangstbevestiging-melding-vrijdag.md` |
| GC-028 | B-2 | `GC-028-plantermijn-eindigt-zaterdag.md` |
| GC-029 | B-3 | `GC-029-plantermijn-eindigt-zondag.md` |
| GC-030 | B-4 | `GC-030-plantermijn-eindigt-eerste-kerstdag.md` |
| GC-031 | B-10 | `GC-031-plantermijn-eindigt-5-mei.md` |
| GC-032 | B-11 | `GC-032-plantermijn-eindigt-goede-vrijdag.md` |
| GC-033 | B-5 | `GC-033-anonieme-informatievraag-is-contactmoment.md` |
| GC-034 | B-6a | `GC-034-contactmoment-was-al-melding.md` |
| GC-035 | B-6b | `GC-035-informatievraag-daarna-melding.md` |
| GC-036 | B-8 | `GC-036-melding-na-middernacht-utc.md` |
| GC-037 | B-9 | `GC-037-persoonlijk-plan-na-dag-7.md` |
| GC-050 | B-7 | `GC-050-melding-zondag-2350-geopend-maandag.md` |
| GC-051 | B-1, verwachting 8 en 9 | `wacht-op-plan/GC-051-bevestiging-in-portaal-met-kennisgeving-per-e-mail.md` |

## Besluiten voor de bouw (2026-10-23)

Besloten door Matthijs op 2026-10-23, na uitleg per punt. Ze maken R-VB1, R-VB2 en R-VB3 bouwbaar en
lossen een deel van `twijfels-briefing-b.md` op.

### B1. Contactmoment (GC-033, GC-034, GC-035)

1. **Wie:** elke consulent van de gemeente legt een contactmoment vast; een contactmoment heeft geen
   toewijzing, dus de rol beslist. Alleen via de API; een scherm in de werkplek komt in een eigen stap. [P]
2. **Doel:** nieuw doel `contact vastleggen`, alleen als het contactmoment aan een persoon hangt; een
   anoniem contactmoment verwerkt geen persoonsgegevens en krijgt geen auditregel (GC-033). [Q] De
   grondslag is niet gevonden en wordt niet verzonnen: gebouwd met de grondslag als open vraag, getoetst
   door de privacy officer, zoals `werk verdelen`.
3. **Geen vrije tekst** (twijfel 3): alleen vaste velden: kanaal, tijdstip en onderwerp uit een vaste lijst.
   Minimale gegevensverwerking (B-020 art. 5 lid 1 onder c). Vrije tekst vraagt een eigen besluit. [P]
4. **Bewaartermijn** (twijfel 3): niet bekend, niet verzonnen. Gebouwd zonder verwijderen; [Q] voor de
   archiefcollega.
5. **Registreren als melding** (GC-034): de melding krijgt het tijdstip van het contactmoment als
   ontvangsttijdstip (besluit B4); daarna verdeelt de systeemactor met de verdeelregel (R-009). Eén
   auditregel `registreren als melding` op de melding, met doel `melding ontvangen` (vraag 7; lost twijfel 5
   op voor deze handeling). De consulent opent het contactmoment op zijn ID; zoeken per persoon is een [Q].

Uitwerking bij de bouw [P]:

- **Alleen een persoon die de gemeente al kent.** Een contactmoment met een BSN dat de gemeente nog niet
  kent, wordt geweigerd (422); de consulent legt het dan anoniem vast. Voor een informatievraag maakt het
  product geen nieuwe persoon aan (minimale gegevensverwerking).
- **Onderwerp:** de lijst heeft nu één waarde, `algemene voorziening`: de enige soort vraag die R-VB2
  een contactmoment noemt. Meer onderwerpen vragen een eigen besluit.
- Een anoniem contactmoment kan geen melding worden (er is geen cliënt): 422; de inwoner meldt dan zelf
  (GC-035).

### B2. Persoonlijk plan (GC-037)

6. **Hoe:** in het portaal, als document met soort `persoonlijk plan` en herkomst `inwoner`
   (besluiten-briefing-d.md punt 9). Nieuw: de inwoner uploadt zelf; BFF en nginx van het portaal krijgen
   de grote body alleen op die route.
7. **Nooit weigeren** (R-VB3): ook niet na dag 7 en niet na het verslag. De termijnen veranderen niet.
8. **Doel:** nieuw doel `persoonlijk plan indienen`, grondslag B-001 art. 2.3.2 lid 2 [F]. Auditregel
   `toevoegen` op het document.
9. **Wat de inwoner ziet:** een bevestiging met de dag van ontvangst, zonder download; het plan valt
   buiten het vrijgeven van D4.
10. **Risico:** een bestand van de inwoner bij de consulent, zonder virusscan: voor de PoC met synthetische
    data bewust geaccepteerd, in het dreigingsmodel van documenten.

### B3. Berichten en kennisgeving (GC-051)

11. Eerst een ADR (berichtenbox, e-mailadres met afmelden, een wachtrij voor de 48 klokuren, een
    mailvanger lokaal en in CI, een dependency voor SMTP); daarna bouwen.

### Doel `melding ontvangen`

12. Alleen voor registreren als melding (punt 5), waar een medewerker een melding vastlegt. Grondslag
    B-001 art. 2.3.2 lid 1.

### Volgorde

B1, B2, B3, elk in een eigen pull request.
