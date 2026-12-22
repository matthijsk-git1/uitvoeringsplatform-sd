# Flows voor de walking skeleton

Status: stap 1 t/m 7 besloten, 2026-10-28 (Matthijs); stap 8 t/m 10 voorstel, 2026-10-20. Stap A
van het plan voor de flows en lo-fi ontwerpen (PoC-plan, punt 1 na week 4). Bouwt op
`scan-walking-skeleton.md`. Dit legt vast **wat** er in de walking skeleton zit; hoe het eruitziet,
staat in de lo-fi ontwerpen (`lofi-walking-skeleton.md`, de schermen in `lofi/`).

Besloten is wat een stap doet. De [Q]'s in een besloten stap staan nog open: ze worden elk apart
beantwoord. Verandert een antwoord een besloten stap, dan is dat een nieuw besluit. Elke stap noemt
zijn eigen status.

Afspraak van 2026-10-20: de flows blijven Wmo. Per stap staat een toets voor Jeugd en voor
Inkomen/Werk, omdat die keuzes later duur zijn. Eén flow gaat over de grens van een domein heen, en
alleen als ontwerp (stap 4).

## Leeswijzer

- Per stap een vaste tabel: aanleiding, wie doet wat, wat het systeem doet, wat de actor ziet en
  met welk doel, regel en bron, welke termijn loopt, welk scherm, de toets voor Jeugd en voor
  Inkomen/Werk, en open vragen.
- **Doel** is het doel van de raadpleging of handeling: wat later in `audit.doel` komt. [F] Nu staat
  daar de naam van de handeling (`werkvoorraad bekijken`, `melding inzien`, `melding behandelen`,
  `teamwerkvoorraad bekijken`; zie `apps/api/src/wmo-melding/application/`). [P] Een doel zegt
  waarvoor, niet wat: "onderzoek Wmo", niet "melding inzien". De doelen hieronder zijn voorlopig; de
  gesloten lijst met grondslag komt in het ADR over personen en doelen (stap B).
- Schermcodes: `P` is het inwonerportaal, `W` de werkplek van de consulent, `T` de werkplek van de
  teamleider. De lijst staat onderaan.
- Labels zoals altijd: [F] feit met bron, [P] voorstel, [A] aanname, [Q] open vraag.

## Rollen

| Rol          | Wil bereiken                                                                                                                                                        | Ziet                                                                                       | Doel (voorlopig)                    | Bestaat al                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------- | ---------------------------------- |
| Inwoner      | Ondersteuning krijgen; weten waar de zaak staat en wat er van hem of haar verwacht wordt                                                                            | Eigen melding, verslag, aanvraag, besluit en status; wie de gegevens raadpleegde           | Eigen zaak volgen                   | Nee; het portaal bestaat nog niet  |
| Consulent    | Het onderzoek doen, het verslag maken en een besluit voorbereiden, binnen de termijnen                                                                              | Alleen wat aan hem of haar is toegewezen (ADR-0015), en daarvan wat de taak vraagt (B-003) | Onderzoek Wmo; besluit voorbereiden | Ja: werkvoorraad, inzien, oppakken |
| Teamleider   | Zicht op het werk en de termijnen van het team; werk verdelen                                                                                                       | De teamwerkvoorraad: termijn en status, niet de inhoud (besluiten-teamleider T4)           | Werk verdelen; termijnen bewaken    | Ja, in de API; geen scherm (T7)    |
| Werkverdeler | [Q] Een aparte rol, of een taak van de teamleider? Gemeenten vragen erom (I-010, gewenst)                                                                           | –                                                                                          | –                                   | Nee                                |
| Toetser      | [Q] Een tweede paar ogen op het besluit. Bij één gemeente toetst een toetser nooit een eigen zaak (I-004); wanneer een zaak naar een toetser moet, is niet gevonden | –                                                                                          | –                                   | Nee                                |

- [F] Wie onderzoekt (toewijzing) en wie mag besluiten (mandaat) zijn twee verschillende relaties
  (B-007, art. 10:1; besluiten-teamleider T7).
- [P] De werkverdeler en de toetser komen pas in de flows als het klantpanel of Centric antwoord
  geeft. Tot dan verdeelt de teamleider, en is de toetser een regel per gemeente (stap 8).

## Overzicht

Het verslag is het scharnier: links ervan loopt de onderzoekstermijn van de melding, rechts ervan de
beslistermijn van de aanvraag. Die termijnen hebben elk een eigen begin.

```mermaid
flowchart LR
  subgraph Inwoner
    I1["Melden in het portaal"]
    I2["Ontvangstbevestiging:<br/>persoonlijk plan en<br/>cliëntondersteuning"]
    I5["Verslag nakijken:<br/>klopt het?"]
    I6["Aanvragen"]
    I8["Besluit ontvangen"]
  end
  subgraph Systeem
    S2["Koppeling aan een<br/>persoon voorstellen"]
    S3["In de teamwerkvoorraad;<br/>termijn in beeld"]
    S7["Termijnen bewaken"]
    S9["WMO301 naar aanbieder;<br/>WMO302 bewaken"]
    S10["Audit en<br/>bewaarmetadata"]
  end
  subgraph Teamleider
    T3["Toewijzen op regel,<br/>herverdelen met reden"]
  end
  subgraph Consulent
    C4["Werkplek met<br/>doelgebonden cliëntbeeld"]
    C5["Gesprek en verslag<br/>in zeven onderwerpen"]
    C6["Documenten"]
    C8["Besluit voorbereiden;<br/>conceptbeschikking"]
  end
  I1 --> I2
  I1 -- onderzoekstermijn start --> S2 --> S3 --> T3 --> C4 --> C5 --> I5
  I5 -- correctie --> C5
  I5 -- klopt --> I6
  C6 --> C5
  I6 -- beslistermijn start --> C8 --> I8
  C8 --> S9
  S7 -.-> S3
  S7 -.-> C8
  S10 -.- C4
```

## Per stap

### 1. De inwoner meldt zich via het inwonerportaal; bekende gegevens zijn vooringevuld

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | De inwoner heeft een vraag over ondersteuning.                                                                                                                                                                                                                                                                                                                                                                      |
| Wie doet wat         | De inwoner logt in met een gesimuleerde DigiD, ziet de vooringevulde gegevens en vult de hulpvraag in. Daarna kijkt de inwoner alles na, en past per antwoord aan wat niet klopt. Dan verstuurt de inwoner de melding.                                                                                                                                                                                              |
| Wat het systeem doet | Het haalt de gegevens op uit de gesimuleerde BRP en toont bij elk gegeven de herkomst. Bij elk veld staat waarom het nodig is. Het registreert de melding met de meldingsdatum en stuurt een ontvangstbevestiging.                                                                                                                                                                                                  |
| Ziet, met welk doel  | De inwoner ziet de eigen gegevens uit de BRP. Doel: melding doen.                                                                                                                                                                                                                                                                                                                                                   |
| Regel en bron        | [F] Ontvangstbevestiging (B-001, art. 2.3.2 lid 1). [F] Ontvangen zodra het bericht het systeem bereikt (B-007, art. 2:20; R-001, B4). [F] Wijzen op het persoonlijk plan, met gelegenheid om dat binnen zeven dagen in te dienen (art. 2.3.2 lid 2). [F] Wijzen op gratis cliëntondersteuning, ook voor de mantelzorger (lid 3). [F] Nakijken en per antwoord wijzigen (B-027); voortgang en samenvatting (B-004). |
| Termijn              | De onderzoekstermijn start op de meldingsdatum (R-001). De termijn van zeven dagen voor het persoonlijk plan start ook.                                                                                                                                                                                                                                                                                             |
| Scherm               | P1 Melden; P2 Ontvangstbevestiging.                                                                                                                                                                                                                                                                                                                                                                                 |
| Jeugd                | [Q] Een melding met een eigen onderzoekstermijn is in het gelezen deel van de Jeugdwet niet gevonden (B-024). Een melding moet meer dan één betrokkene kunnen hebben, zoals de jeugdige en de ouders (art. 2.3).                                                                                                                                                                                                    |
| Inkomen/Werk         | [A] Een aanvraag om een uitkering heeft geen voorafgaande melding zoals de Wmo; het portaal moet een ander begin aankunnen. Niet onderzocht.                                                                                                                                                                                                                                                                        |
| Open                 | [Q] Hoe tel je de zeven dagen: kalenderdagen, en geldt de Algemene termijnenwet (B-006)? [Q] Wat doet het portaal als de inwoner namens een ander meldt (mantelzorger, vertegenwoordiger)? Naar het ADR.                                                                                                                                                                                                            |

**Contactmoment zonder melding** [P]. Komt een vraag binnen die geen melding wordt (bijvoorbeeld
via de telefoon), dan legt de medewerker een contactmoment vast. Een contactmoment is geen melding
en start geen termijn. Zo is er zicht op alles wat binnenkomt (scan, punt 4). Scherm W8.

- [F] Bij één gemeente worden zulke vragen niet vastgelegd (I-004, lager vertrouwen).
- [Q] Wat mag je van een contactmoment bewaren, met welk doel en hoe lang (B-020)? Liefst zonder
  persoonsgegevens, of met een korte bewaartermijn.
- [Q] Wanneer is een vraag een melding? Geen bron in het register zegt het. [P] Een contactmoment
  mag een melding niet ongemerkt wegzetten, want met de melding start de termijn: twijfelt de
  medewerker, dan wordt het een melding.

### 2. Het systeem koppelt de inwoner aan een bestaande cliënt of maakt een nieuwe aan

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Er is een melding binnen.                                                                                                                                                                                                                                                       |
| Wie doet wat         | Het systeem stelt een koppeling voor. Bij twijfel komt er een taak voor een medewerker; [P] in de PoC de consulent.                                                                                                                                                             |
| Wat het systeem doet | Het zoekt een bestaande persoon op het BSN uit de gesimuleerde DigiD. Vindt het die, dan stelt het de koppeling voor en zegt waarop die rust. Vindt het niets, dan maakt het een nieuwe persoon aan. Het voegt nooit stil samen.                                                |
| Ziet, met welk doel  | De medewerker ziet bij een taak alleen wat nodig is om de koppeling te beoordelen. Doel: persoon koppelen.                                                                                                                                                                      |
| Regel en bron        | [F] Eerst zoeken, dan pas nieuw aanmaken; registreren zonder BRP kan, met vastlegging van de verificatie (I-008). [F] Gegevens niet zomaar samenvoegen; koppelen aan dezelfde klant moet privacy-correct (B-003). [F] Minimale gegevensverwerking (B-020, art. 5 lid 1 onder c; gelezen 2026-12-05). |
| Termijn              | Geen eigen termijn; de onderzoekstermijn loopt door.                                                                                                                                                                                                                            |
| Scherm               | W3 Koppeling beoordelen.                                                                                                                                                                                                                                                        |
| Jeugd                | [A] Bij Jeugd zijn er de jeugdige, de ouders en het gezag. Daarom moet een persoon een rol in een zaak kunnen hebben, niet alleen cliënt zijn. Naar het ADR.                                                                                                                    |
| Inkomen/Werk         | [A] Bij Inkomen is het huishouden een eenheid. Niet onderzocht. Naar het ADR, alleen als een vraag die we openhouden.                                                                                                                                                           |
| Open                 | [Q] Wat is een persoon, een cliënt per domein, een huishouden en een betrokkene? Dit is de keuze die later het duurst is; zij komt in het ADR, vóór de bouw.                                                                                                                    |

### 3. De melding komt in de werkvoorraad en wordt op regels toegewezen; de onderzoekstermijn start

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | De melding is geregistreerd en gekoppeld.                                                                                                                                                                                                                                                                                                                                                                                                               |
| Wie doet wat         | Het systeem legt de melding bij een team, en wijst haar toe volgens de verdeelregel van de gemeente. De teamleider ziet de teamwerkvoorraad en kan herverdelen, met een reden. Een consulent kan ook zelf werk oppakken, als de gemeente dat zo inricht.                                                                                                                                                                                                |
| Wat het systeem doet | Het past de verdeelregel toe en legt vast welke regel tot de toewijzing leidde. Het toont de termijn vanaf het begin. Draagt iemand werk over, dan wordt dat een taak met een eigenaar, niet een e-mail.                                                                                                                                                                                                                                                |
| Ziet, met welk doel  | De teamleider ziet termijn en status, niet de inhoud (T4). Doel: werk verdelen. De consulent ziet de eigen werkvoorraad (ADR-0015). Doel: onderzoek Wmo.                                                                                                                                                                                                                                                                                                |
| Regel en bron        | [F] Zes weken na de melding (B-001, art. 2.3.2 lid 1; R-001). R-002 tot en met R-004. [F] Een melding ligt bij precies één team; toewijzing is de grondslag voor toegang (T3; ADR-0020). [F] Gewenst door gemeenten: zelf oppakken of laten toewijzen, werk van een afwezige collega in één keer overdragen, en verdelen op caseload (I-021, I-022; gewenst, lager vertrouwen). [F] Overdrachten per e-mail bij één gemeente (I-004, lager vertrouwen). |
| Termijn              | De onderzoekstermijn loopt sinds de meldingsdatum, niet sinds de toewijzing.                                                                                                                                                                                                                                                                                                                                                                            |
| Scherm               | T1 Teamwerkvoorraad; T2 Toewijzen en herverdelen; W1 Werkvoorraad; W7 Taken.                                                                                                                                                                                                                                                                                                                                                                            |
| Jeugd                | [A] Dezelfde werkvoorraad kan werken, met een ander termijnregime per domein.                                                                                                                                                                                                                                                                                                                                                                           |
| Inkomen/Werk         | [A] Idem; de verdeelregel kan per domein verschillen.                                                                                                                                                                                                                                                                                                                                                                                                   |
| Open                 | [Q] Welke verdeelregels kennen gemeenten echt? Een algemene regel is niet gevonden (bronregister, "Niet gevonden"). [P] In de PoC verschillen de twee fictieve gemeenten er bewust in, bijvoorbeeld op wijk tegen op caseload. [Q] Mag een teamleider bij het verdelen meer zien dan de termijn, zoals de soort hulpvraag? Dat raakt T4.                                                                                                                |

### 4. De consulent opent een taakgerichte werkplek met het doelgebonden cliëntbeeld

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Een consulent pakt een toegewezen melding op (R-004).                                                                                                                                                                                                                                                                               |
| Wie doet wat         | De consulent bereidt het gesprek voor. Daarvoor leest hij of zij de hulpvraag, lopende en eerdere zaken in de Wmo, en het persoonlijk plan als dat er is. Daarna plant de consulent het gesprek.                                                                                                                                    |
| Wat het systeem doet | Het toont per taak alleen wat die taak vraagt. Elke raadpleging krijgt een auditregel, met het doel.                                                                                                                                                                                                                                |
| Ziet, met welk doel  | Doel: onderzoek Wmo.                                                                                                                                                                                                                                                                                                                |
| Regel en bron        | [F] Verwerken voor zover nodig voor het onderzoek (B-001, art. 5.1.1 lid 1; gelezen 2026-10-20). [F] Alleen wat de taak vraagt; inzage vereist een doel (B-003). [F] Vooraf lezen de consulenten de hulpvraag en oude of lopende dossiers (I-009), bij een herindicatie ook het eerdere plan, de evaluatie en het besluit (I-004). |
| Termijn              | De onderzoekstermijn loopt; de termijnstatus staat in beeld (R-002).                                                                                                                                                                                                                                                                |
| Scherm               | W2 Zaak.                                                                                                                                                                                                                                                                                                                            |
| Jeugd                | Zie de domeinoverstijgende flow hieronder.                                                                                                                                                                                                                                                                                          |
| Inkomen/Werk         | [A] Hetzelfde patroon als bij Jeugd; niet onderzocht.                                                                                                                                                                                                                                                                               |
| Open                 | [Q] Het persoonlijk plan: een document van de inwoner, of gestructureerde gegevens?                                                                                                                                                                                                                                                 |

**Domeinoverstijgende flow, alleen als ontwerp** [P]

1. In de zaak ziet de Wmo-consulent een signaal: "in dit huishouden loopt ook iets bij Jeugd", met de
   naam van de contactpersoon daar. Wat er loopt, ziet de consulent niet.
2. Vindt de consulent het nodig om te weten wat er loopt, dan kiest hij of zij een doel uit een
   lijst, bijvoorbeeld "afstemmen met andere partijen". Dat sluit aan op het onderzoek naar
   samenwerking (B-001, art. 2.3.2 lid 4).
3. Het systeem vraagt geen toegang tot het Jeugddossier. Het maakt een taak voor de contactpersoon
   bij Jeugd: "de Wmo-consulent wil afstemmen". Beide kanten krijgen een auditregel, met het doel.
4. De contactpersoon bij Jeugd beslist wat er gedeeld wordt.

- [F] Een gemeente wil zien welke voorzieningen en medewerkers al bij het huishouden betrokken zijn
  (I-010, gewenst).
- [Q] Mag het signaal in stap 1 er zelfs zijn, op welke grond, en met welke audit? Dat is vraag 4
  van het ADR. Zonder grondslag komt het er niet; dan begint de flow bij stap 3, op initiatief van
  de consulent.
- [P] Dit wordt alleen ontworpen, niet gebouwd. Het laat zien dat het model voor personen en doelen
  een tweede domein aankan.

### 5. Na het gesprek legt de consulent het verslag vast in een gestructureerd sjabloon

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Het gesprek heeft plaatsgevonden.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Wie doet wat         | De consulent legt het verslag vast in het sjabloon en stelt een oplossing voor. Dan deelt de consulent het verslag met de inwoner. De inwoner zegt of het verslag klopt, of vraagt een correctie. Komt er een correctie, dan past de consulent het verslag aan of legt hij of zij uit waarom niet. De inwoner ziet wat er met de correctie gebeurd is.                                                                                                                                  |
| Wat het systeem doet | Het sjabloon volgt de zeven onderwerpen van de wet. Per onderwerp vult het in wat al bekend is, met de herkomst. Het legt drie dingen apart vast: het verslag klopt, de inwoner vraagt aan (stap 7), en de inwoner is het eens met de voorgestelde oplossing. Dat laatste is geen voorwaarde om aan te vragen.                                                                                                                                                                          |
| Ziet, met welk doel  | De consulent: doel onderzoek Wmo. De inwoner ziet het eigen verslag: doel eigen zaak volgen.                                                                                                                                                                                                                                                                                                                                                                                            |
| Regel en bron        | [F] Zeven onderwerpen (B-001, art. 2.3.2 lid 4). [F] Persoonlijk plan betrekken (lid 5), informatie over het persoonsgebonden budget (lid 6), de inwoner levert de gegevens die nodig zijn (lid 7), en een schriftelijke weergave van de uitkomsten (lid 8). [F] Een verslag dat niet klopt wordt niet altijd aangepast; burgers tekenen soms toch (B-025, p. 14). Maak het corrigeren eenvoudiger (p. 28). [F] Bij één gemeente kan het ondertekende verslag de aanvraag zijn (I-004). |
| Termijn              | De onderzoekstermijn loopt. [P] Het systeem legt vast wanneer de inwoner de schriftelijke weergave kreeg (lid 8), zodat zichtbaar is of dat binnen de termijn van lid 1 viel.                                                                                                                                                                                                                                                                                                           |
| Scherm               | W4 Verslag; P4 Verslag nakijken; W7 Taken (een correctie).                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Jeugd                | [Q] Onderzoek en verslag in de Jeugdwet zijn nog niet nagelezen (B-024).                                                                                                                                                                                                                                                                                                                                                                                                                |
| Inkomen/Werk         | [A] Daar is een gesprek een onderdeel van het onderzoek naar de aanvraag; het patroon "klopt het verslag" past waarschijnlijk ook. Niet onderzocht.                                                                                                                                                                                                                                                                                                                                     |
| Open                 | [Q] Wie accordeert het verslag: de consulent zelf, of een tweede persoon? Niet gevonden in de interne documentatie. [Q] Moet de inwoner het verslag kunnen ondertekenen, en wat betekent een handtekening dan? Niet zelf juridisch getoetst (scan, punt 1).                                                                                                                                                                                                                             |

### 6. Documenten worden geüpload en aan het dossier gekoppeld

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Aanleiding           | Er is een document nodig of binnengekomen: een medisch advies, een offerte, of een persoonlijk plan.                                                                                                                                             |
| Wie doet wat         | De consulent of de inwoner voegt een document toe. De consulent koppelt het aan de zaak, en aan een onderwerp van het verslag.                                                                                                                   |
| Wat het systeem doet | Elk document krijgt een herkomst, een doel en een documentsoort. Werkaantekeningen zijn zichtbaar tijdelijk. De bewaartermijn volgt uit de documentsoort (stap 10).                                                                              |
| Ziet, met welk doel  | Doel: onderzoek Wmo.                                                                                                                                                                                                                             |
| Regel en bron        | [F] Documenten duurzaam toegankelijk maken en houden (vanaf 2027-01-01: B-022, art. 4.1; tot en met 2026-12-31: B-021, art. 3). [F] Documenten horen bij onderzoeksnotities (I-006); medisch advies en offertes horen bij het onderzoek, en werkaantekeningen gaan weg na het verslag (I-004). |
| Termijn              | Geen eigen termijn.                                                                                                                                                                                                                              |
| Scherm               | W5 Documenten; in P3 een knop om een document toe te voegen.                                                                                                                                                                                     |
| Jeugd                | [A] Hetzelfde patroon.                                                                                                                                                                                                                           |
| Inkomen/Werk         | [A] Idem; de bewaartermijnen verschillen per domein.                                                                                                                                                                                             |
| Open                 | [Q] Mag de inwoner elk document zien dat in de eigen zaak zit, bijvoorbeeld een medisch advies? Niet onderzocht.                                                                                                                                 |

### 7. De regelmotor bewaakt de termijnen en signaleert risico op overschrijding

**Status:** besloten, 2026-10-28 (Matthijs).

|                      |                                                                                                                                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Elke dag, en bij elke wijziging van een zaak.                                                                                                                                                                                                     |
| Wie doet wat         | Het systeem bewaakt. De consulent ziet het signaal in de werkvoorraad, de teamleider in de teamwerkvoorraad. De inwoner ziet de termijn in het portaal.                                                                                           |
| Wat het systeem doet | Het berekent elke termijn met uitleg: welke regel, welk begin, en welke verschuiving (R-001). Het signaleert vóór de termijn verstrijkt (R-002). De aanvraag krijgt een eigen datum, los van het verslag. Op die datum start de beslistermijn.    |
| Ziet, met welk doel  | Doel: termijnen bewaken; geen inhoud.                                                                                                                                                                                                             |
| Regel en bron        | [F] Zes weken voor het onderzoek (B-001, art. 2.3.2 lid 1). [F] Twee weken voor de beschikking na ontvangst van de aanvraag (art. 2.3.5 lid 2). [F] Houd je aan de termijnen van de Wmo (B-025, p. 28). [F] Een melding is geen aanvraag (B-012). |
| Termijn              | Onderzoekstermijn, beslistermijn, en de zeven dagen voor het persoonlijk plan.                                                                                                                                                                    |
| Scherm               | W1, T1 en P3.                                                                                                                                                                                                                                     |
| Jeugd                | [A] De beslistermijn volgt uit de Awb (B-007), niet uit een eigen regeling zoals in de Wmo. Niet nagelezen.                                                                                                                                       |
| Inkomen/Werk         | [A] Een eigen beslistermijn per wet; niet onderzocht. Termijnen zijn regels per domein, niet per scherm.                                                                                                                                          |
| Open                 | [Q] Hoe vraagt de inwoner aan als de inwoner het niet eens is met het verslag? [P] Dat kan altijd; aanvragen hangt niet af van "klopt" of "eens".                                                                                                 |

### 8. De consulent bereidt een besluit voor; het systeem maakt een conceptbeschikking

**Status:** voorstel, 2026-10-20.

|                      |                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Aanleiding           | Er is een aanvraag.                                                                                                                                                                                                                                                                                                                                                |
| Wie doet wat         | De consulent bereidt het besluit voor en kiest de voorziening. Volgens de regel van de gemeente gaat het besluit langs een toetser. Wie het mandaat heeft, besluit.                                                                                                                                                                                                |
| Wat het systeem doet | Het maakt een conceptbeschikking uit een sjabloon, met de gegevens uit het verslag en de aanvraag. Het toont welke regel een tweede paar ogen vraagt, en waarom. Wil de consulent afwijken van de standaardroute, dan vraagt het systeem een motivering.                                                                                                           |
| Ziet, met welk doel  | Doel: besluit voorbereiden. De toetser: doel besluit toetsen.                                                                                                                                                                                                                                                                                                      |
| Regel en bron        | [F] Beschikking binnen twee weken na de aanvraag (B-001, art. 2.3.5 lid 2). [F] Wanneer een maatwerkvoorziening wordt verstrekt (lid 3). [F] Afstemming op de omstandigheden en op andere ondersteuning (lid 5). [F] Mandaat (B-007, art. 10:1). [F] Beschikkingen uit sjablonen met tekstonderdelen (I-013). [F] Een toetser toetst nooit een eigen zaak (I-004). |
| Termijn              | De beslistermijn loopt sinds de aanvraag.                                                                                                                                                                                                                                                                                                                          |
| Scherm               | W6 Besluit voorbereiden; P3 Mijn zaak, met het besluit.                                                                                                                                                                                                                                                                                                            |
| Jeugd                | [A] Hetzelfde patroon met een ander sjabloon; de beslistermijn uit de Awb.                                                                                                                                                                                                                                                                                         |
| Inkomen/Werk         | [A] Idem; daar bepaalt een berekening een groot deel van het besluit. Niet onderzocht.                                                                                                                                                                                                                                                                             |
| Open                 | [Q] Wanneer moet een zaak langs een toetser? Niet gevonden in de interne documentatie. [Q] Wie heeft in de fictieve gemeenten het mandaat? [P] Een rol per gemeente, los van het team (T7).                                                                                                                                                                        |

### 9. Eén ketenbericht gaat naar een gesimuleerde aanbieder (iWmo)

**Status:** voorstel, 2026-10-20.

|                      |                                                                                                                                                                                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Het besluit kent een maatwerkvoorziening in natura toe.                                                                                                                                                                                             |
| Wie doet wat         | Het systeem stuurt het bericht. De consulent krijgt een taak als het retourbericht uitblijft of als de aanbieder het bericht afkeurt.                                                                                                               |
| Wat het systeem doet | Het verstuurt een WMO301 naar de gesimuleerde aanbieder en wacht op de WMO302. Komt die niet binnen drie werkdagen, dan zet het een taak in de werkvoorraad. Opnieuw versturen kan, en levert geen dubbel bericht op (idempotent, PoC-plan punt 5). |
| Ziet, met welk doel  | Doel: nog niet gekozen. "Toewijzing aan aanbieder" staat niet in de lijst van doelen (P5 in `besluiten-personen-en-doelen.md`); [P] in `docs/context/wmo-aanvraag/twijfels-briefing-e-ketenbericht.md`: het bestaande doel `levering door aanbieder`, nog niet besloten.                                                                                                                                                                                                                     |
| Regel en bron        | [F] WMO301 en WMO302; retour binnen drie werkdagen, de verzender bewaakt (B-002, regel OP090); niet na een fout in de XSD-controle, dan een foutmelding (IV028, IV032). [F] Bij één gemeente wordt de WMO302 niet bewaakt (I-004). [F] Een afwijzing kan als signaal in een werkvoorraad komen (I-014).                      |
| Termijn              | Drie werkdagen voor het retourbericht (B-002).                                                                                                                                                                                                      |
| Scherm               | W7 Taken; in W2 de status van het bericht.                                                                                                                                                                                                          |
| Jeugd                | [A] iJw heeft een eigen informatiemodel met een vergelijkbare toewijzing; niet nagelezen.                                                                                                                                                           |
| Inkomen/Werk         | Niet van toepassing: geen iStandaard voor aanbieders.                                                                                                                                                                                               |
| Open                 | [Q] Wat telt als werkdag in OP090? Niet nagelezen.                                                                                                                                                                                                  |

### 10. Elke raadpleging en handeling staat in de audittrail, met doel; bewaarmetadata zijn gezet

**Status:** voorstel, 2026-10-20.

|                      |                                                                                                                                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aanleiding           | Elke raadpleging en elke handeling in de stappen 1 tot en met 9.                                                                                                                                                                                                                                           |
| Wie doet wat         | Het systeem legt vast. De inwoner kan zien wie de eigen gegevens raadpleegde, wanneer en met welk doel.                                                                                                                                                                                                    |
| Wat het systeem doet | Elke raadpleging en elke wijziging van persoonsgegevens schrijft een auditregel, met het doel (harde regel; ADR-0015). Bij elke zaak en elk document staan de bewaartermijn en de grondslag ervoor, vanaf het begin.                                                                                       |
| Ziet, met welk doel  | De inwoner: de eigen auditregels. Doel: eigen zaak volgen.                                                                                                                                                                                                                                                 |
| Regel en bron        | [F] Recht op de data en doelen van raadplegingen van de eigen gegevens (B-019, dictum 1 en 2; gelezen 2026-12-05). [F] Vernietigen volgens het selectiebesluit, met een verklaring (vanaf 2027-01-01: B-022, art. 5.1 en 5.3, B-039, art. 4.1, en B-052; tot en met 2026-12-31: B-021, art. 5). [F] Metadata volgens een vastgesteld schema, met per document de categorie en de bewaartermijn (vanaf 2027-01-01: B-038, art. 2.5; tot en met 2026-12-31: B-023, art. 19). [P] Het plan voor bewaren en vernietigen: `plan-stap-10.md`. [F] Vernietigen in drie stappen, met controle door de vakafdeling (I-017). |
| Termijn              | De bewaartermijn per dossiersoort.                                                                                                                                                                                                                                                                         |
| Scherm               | P5 Wie zag mijn gegevens.                                                                                                                                                                                                                                                                                  |
| Jeugd                | [A] Andere bewaartermijnen; dezelfde audit.                                                                                                                                                                                                                                                                |
| Inkomen/Werk         | [A] Idem.                                                                                                                                                                                                                                                                                                  |
| Open                 | [Q] Ziet de inwoner de naam van de medewerker, of alleen de rol? Dat is een persoonsgegeven van de medewerker (zie ook besluiten-teamleider, open vragen). [Q] De selectielijst zelf is nog geen `B-`bron.                                                                                                 |

## Schermen

Invoer voor de lo-fi ontwerpen (stap C). Per scherm de rol, de stap en wat er minimaal op staat.

De ontwerpen en wat we ervan leerden staan in `lofi-walking-skeleton.md`, de schermen zelf in `lofi/`;
daar kwam T3 (werk van een afwezige collega) bij als eigen scherm.

| Code | Scherm                   | Rol        | Stap    | Minimaal                                                                                                                                                      |
| ---- | ------------------------ | ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1   | Melden                   | Inwoner    | 1       | Stappen met voortgang; vooringevulde gegevens met herkomst; per veld waarom het nodig is; nakijken en per antwoord wijzigen                                   |
| P2   | Ontvangstbevestiging     | Inwoner    | 1       | Meldingsdatum; wat er nu gebeurt; uiterste datum van het onderzoek; persoonlijk plan met uiterste datum en een knop om het toe te voegen; cliëntondersteuning |
| P3   | Mijn zaak                | Inwoner    | 1, 5–8  | Status; volgende stap; termijn; wie de consulent is; documenten toevoegen; het besluit                                                                        |
| P4   | Verslag nakijken         | Inwoner    | 5       | Het verslag per onderwerp; "klopt" of "correctie vragen"; wat er met een correctie gebeurde; los daarvan "aanvragen" en "eens met de oplossing"               |
| P5   | Wie zag mijn gegevens    | Inwoner    | 10      | Wanneer, welke rol, met welk doel                                                                                                                             |
| W1   | Werkvoorraad             | Consulent  | 3, 7    | Bestaat: melding, termijn, termijnstatus met uitleg (R-001 t/m R-004). Erbij: beslistermijn als er een aanvraag is                                            |
| W2   | Zaak                     | Consulent  | 4, 9    | Hulpvraag; lopende en eerdere Wmo-zaken; persoonlijk plan; termijnen; het signaal over Jeugd (alleen ontwerp); status van het ketenbericht                    |
| W3   | Koppeling beoordelen     | Consulent  | 2       | Voorgestelde persoon; waarop de koppeling rust; bevestigen of een nieuwe persoon                                                                              |
| W4   | Verslag                  | Consulent  | 5       | Zeven onderwerpen met herkomst; voorgestelde oplossing; delen met de inwoner; correcties met afhandeling                                                      |
| W5   | Documenten               | Consulent  | 6       | Documentsoort, herkomst, doel, onderwerp; werkaantekening als tijdelijk zichtbaar                                                                             |
| W6   | Besluit voorbereiden     | Consulent  | 8       | Aanvraagdatum en beslistermijn; voorziening; conceptbeschikking; route met toetser en waarom; motivering bij afwijken                                         |
| W7   | Taken                    | Consulent  | 3, 5, 9 | Overdracht, correctie op een verslag, uitgebleven retourbericht, afstemverzoek; elk met eigenaar en aanleiding                                                |
| W8   | Contactmoment            | Consulent  | 1       | Vastleggen zonder melding; omzetten in een melding                                                                                                            |
| T1   | Teamwerkvoorraad         | Teamleider | 3, 7    | Bestaat in de API (T4): termijn, status, team, toegewezen consulent als intern ID                                                                             |
| T2   | Toewijzen en herverdelen | Teamleider | 3       | Welke regel tot de toewijzing leidde; herverdelen met reden; werk van een afwezige in één keer overdragen                                                     |

## Voorbeelden voor specificaties

Voorbeelden in gewone taal, om er `.feature`-bestanden van te maken. `tests/specificaties/` blijft
alleen-lezen voor Claude Code; een mens schrijft en keurt de scenario's.

1. Een inwoner meldt zich op een vrijdag; de ontvangstbevestiging noemt de uiterste datum van het
   onderzoek, de uiterste datum voor het persoonlijk plan, en de cliëntondersteuning.
2. Een inwoner met een BSN die al bekend is, krijgt geen tweede persoon; de koppeling wordt
   voorgesteld, niet stil gemaakt.
3. Een melding wordt op de regel van de gemeente toegewezen; de teamleider ziet welke regel dat was.
4. Een teamleider herverdeelt een melding; zonder reden kan dat niet, en er komt een auditregel.
5. Een consulent ziet in de zaak alleen wat de taak vraagt; elke raadpleging staat in de audit, met
   het doel.
6. Een inwoner vraagt een correctie op het verslag; de consulent past het aan of legt uit waarom
   niet, en de inwoner ziet wat er gebeurde.
7. Een inwoner die het niet eens is met de voorgestelde oplossing, kan toch aanvragen; de
   beslistermijn start op de aanvraagdatum, niet op de datum van het verslag.
8. Een WMO301 zonder WMO302 binnen drie werkdagen geeft een taak in de werkvoorraad.
9. Een inwoner ziet wie de eigen gegevens raadpleegde, wanneer en met welk doel.
10. Een contactmoment zonder melding start geen termijn en komt niet in de werkvoorraad.

Voor het portaal (stap 1, gebouwd na ADR-0026), als invoer voor een `.feature` per scenario:

11. Sam, inwoner van Vlietdorp, meldt zich op 7 november 2026 voor zichzelf. De bevestiging noemt
    de meldingsdatum, 21 december 2026 als uiterste datum van het onderzoek (het einde schuift van
    zaterdag 19 december naar maandag), dat een persoonlijk plan in elk geval tot en met
    maandag 16 november 2026 kan (R-001, R-008) en de gratis cliëntondersteuning, ook voor de
    mantelzorger (R-008).
12. Sam ziet bij het melden de eigen naam, geboortedatum en het adres uit de BRP, met die herkomst,
    en kan ze daar niet wijzigen; het opvragen staat in de audittrail met doel `melden`.
13. Sam ziet in de eigen zaken alleen de meldingen waarin Sam cliënt is, met status en uiterste
    datum. Een melding die Noor namens Sam deed, staat er wel bij; bij Noor niet.
14. Lotte, inwoner van Heuvelstad, ziet geen melding van Vlietdorp, ook niet als ze het ID kent.
15. Fatima, consulent, kan niet inloggen in het portaal; Sam, inwoner, niet in de werkplek.

## Wat dit vraagt van de contextpakketten

De flows lopen over `docs/context/wmo-melding/` heen. Dat pakket dekt de melding, de werkvoorraad,
de toewijzing en de onderzoekstermijn (stappen 1, 3 en deels 7). [P] Nieuw nodig, nog niet
aangemaakt:

- personen en doelen (stap 2, en dwars door alles): eerst het ADR;
- onderzoek en verslag (stappen 4 tot en met 6): besloten als deel van `wmo-melding`
  (`besluiten-briefing-d.md`, punt 15); de aanvraag hoort bij besluit en beschikking;
- besluit en beschikking (stap 8), met de beslistermijn;
- ketenberichten iWmo (stap 9);
- audit en archief (stap 10).

## Open vragen voor het klantpanel of Centric

Uit de scan en de flows:

1. Wie accordeert het verslag?
2. Wanneer moet een zaak langs een toetser?
3. Welke stuurinformatie gebruiken teamleiders echt?
4. Wat leggen we vast van een vraag die geen melding wordt?
5. Is de werkverdeler een aparte rol, of een taak van de teamleider?
6. Welke verdeelregels gebruiken gemeenten echt?
7. Mag een teamleider bij het verdelen meer zien dan de termijn?

Naar het ADR over personen en doelen (stap B):

- persoon, cliënt per domein, huishouden en betrokkenen;
- melden namens een ander;
- het doel als gesloten lijst met grondslag;
- het signaal "er loopt iets bij Jeugd";
- BSN en BRP;
- naam of rol van de medewerker in wat de inwoner ziet.
