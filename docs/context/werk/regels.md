# Regels: werk (hulp bij werk aanvragen, één smalle route)

Elke regel heeft een ID, een bron, een geldigheidsperiode en minstens één concept-case.

Stand 2027-01-02: **voorstel, niets gebouwd en niet nagelezen door een deskundige.** Matthijs koos op 2027-01-02 voor alle adviezen WB1 tot en met WB7 in
`docs/ontwerp/plan-hulp-bij-werk.md`. De vragen staan met een nummer in `open-vragen.md`.

Geldigheid, voor alle regels hieronder: [P] aanvragen vanaf 2027-01-01. Let op: de officiële tekst van de Participatiewet per 2027-01-01 (B-073) mist op 2027-01-02 nog de wijzigingen in art. 6, 7, 8a, 9, 10, 17
en 18, terwijl die wel gelden (B-074). Waar het verschil telt, staat B-074 erbij.

Labels: [F] feit met bron, [P] voorstel of eigen productregel, [A] aanname, [Q] open vraag.

## R-130 Hulp bij werk aanvragen

- Bron:
  - B-073 art. 7 lid 1 onder a en 10 lid 1 [F]: de gemeente ondersteunt bij arbeidsinschakeling, en iemand met algemene bijstand heeft daar aanspraak op volgens de verordening.
  - B-073 art. 10 lid 5 [F]: die persoon, of een werkgever, kan een aanvraag indienen.
  - B-150 r.o. 5.6 [F]: een brief waarin iemand om ondersteuning of een opleiding vraagt, is een aanvraag, ook als er iets anders boven staat.
  - B-073 art. 53a lid 1 [F]: wat de gemeente bij UWV, de polisadministratie of de BRP kan halen, vraagt ze niet aan de inwoner.
  - B-020 art. 5 lid 1 onder c [F]: niet meer gegevens dan nodig.
  - Alleen via het portaal, en één soort hulp: eigen productregel [P] (WB1, WB2).
- Regel:
  - De inwoner vraagt zelf aan, ingelogd. Het formulier vraagt twee dingen: welk werk hij wil doen, en welke cursus of opleiding hij daarvoor nodig denkt te hebben. Weet hij dat laatste niet, dan kan hij dat zeggen [P].
  - Het formulier vraagt niet naar gezondheid, schulden, gezin of uitkering. Bij de open velden staat dat de inwoner daar niets over hoeft te schrijven [P] (W4).
  - Of iemand bijstand krijgt, zoekt de consulent op in de eigen administratie van de gemeente (R-132) [P].
  - De dag van ontvangst is de dag in Nederlandse tijd. De inwoner krijgt een ontvangstbevestiging met de uiterste beslisdatum (R-131).
  - Berichten, post en later alsnog instemmen met het portaal gaan zoals bij bijzondere bijstand (R-060 van inkomen) [P].
  - Vraagt iemand hulp in een gesprek of een brief, dan is dat ook een aanvraag. Die neemt de eerste versie niet in het systeem op; een medewerker behandelt haar erbuiten [P].
- Open vragen: W4.
- Concept-cases: V-W1, V-W5.

## R-131 De beslistermijn

- Bron:
  - B-007 art. 4:13, 4:14 lid 3 en 4:15 [F]: zonder wettelijke termijn een redelijke termijn, die in elk geval na acht weken voorbij is als er geen besluit en geen bericht van uitstel is. Vragen om aanvulling schort op.
  - B-006 art. 1 [F]: eindigt een termijn op een zaterdag, zondag of erkende feestdag, dan loopt hij door tot de eerstvolgende gewone dag.
  - In B-073 art. 7, 8a en 10 staat geen eigen termijn voor deze aanvraag [F]. Een verordening kan er een noemen (W2).
  - B-150 r.o. 2.1 [F]: in die zaak besliste de gemeente niet op tijd op een aanvraag om ondersteuning, en was ze € 1.260 aan dwangsom verschuldigd.
- Regel:
  - De uiterste beslisdatum is acht weken na ontvangst. Stilstaan en doorlopen gaan zoals in R-061 van inkomen [P] (W2).
  - Een afspraak, een gesprek of een plan van aanpak telt niet als besluit op de aanvraag. De termijn loopt door tot het besluit bekend is gemaakt [P].
  - Een lijst toont hoe dringend het besluit is, met dezelfde grenzen als bij de andere domeinen [P].
- Open vragen: W2.
- Concept-cases: V-W1, V-W5.

## R-132 Wie in deze route past

- Bron:
  - B-073 art. 7 lid 1 onder a [F]: zeven groepen hebben recht op ondersteuning; mensen met algemene bijstand zijn er één van.
  - B-073 art. 7 lid 3 onder a en 7a lid 1 [F]: voor wie jonger is dan 27 geldt een eigen artikel. Daarin telt eerst of onderwijs mogelijk en passend is.
  - B-073 art. 40 lid 1, met art. 10 lid 6 [F]: de gemeente van de woonplaats beslist.
  - Alleen mensen van 27 jaar of ouder met algemene bijstand van deze gemeente: eigen productregel [P] (WB1).
- Regel:
  - De leeftijd komt uit de BRP, op de dag van aanvraag. Wie dan de pensioenleeftijd heeft bereikt, past niet in de route [P].
  - De consulent legt vast of de inwoner op de dag van aanvraag algemene bijstand van deze gemeente krijgt, met de dag waarop hij dat opzocht. Het platform kent die uitkering zelf niet [P] (W6).
  - Past iemand niet, of is er twijfel, dan wijst het systeem **niet** af. De aanvraag krijgt de stand `buiten de route` met de reden, en een medewerker behandelt haar buiten het systeem. De beslistermijn loopt
    door [P].
  - Iemand die niet past, kan wel recht op hulp hebben. Het bericht aan de inwoner zegt dat zijn aanvraag verder wordt behandeld, en nooit dat hij geen recht heeft [P].
- Open vragen: W6.
- Concept-cases: V-W3, V-W4.

## R-133 Het onderzoek

- Bron:
  - B-073 art. 10 lid 4 [F]: of een voorziening nodig is, in welke mate en hoelang, onderzoekt de gemeente. Het besluit rust op dat onderzoek.
  - B-151 r.o. 4.3 en B-152 r.o. 4.4 [F]: de gemeente bepaalt welke voorziening past, niet de inwoner. Ze levert wel maatwerk, na een zorgvuldige afweging die op de persoon is toegesneden.
  - B-073 art. 8a lid 2 onder a [F]: de verordening zegt wie voor welke voorziening in aanmerking komt, en houdt rekening met omstandigheden zoals zorgtaken.
  - B-073 art. 7 lid 4 [F]: het beoordelen van iemands omstandigheden en het vaststellen van rechten en plichten laat de gemeente niet aan derden over.
  - B-058 art. 30 lid 1 onder b [F]: gegevens over gezondheid mogen alleen als dat nodig is voor re-integratie of begeleiding in verband met ziekte of arbeidsongeschiktheid.
  - B-007 art. 4:5 en 4:7 [F]: aanvullen, en eerst mogen reageren.
- Regel:
  - Er is minstens één gesprek met de inwoner, met de dag en de vorm: aan de balie, aan huis, per telefoon of met beeld [P].
  - De consulent beantwoordt vijf vragen, in deze volgorde, elk met een toelichting [P]:
    1. Wat wil en kan de inwoner?
    2. Waar loopt hij tegenaan op weg naar dat werk?
    3. Is hulp van de gemeente daarvoor nodig, of lukt het op een andere manier?
    4. Welke cursus of opleiding past, hoeveel en hoelang?
    5. Past dat bij zijn omstandigheden, zoals zorgtaken en reistijd?
  - Is het antwoord op vraag 3 nee, dan vervallen vraag 4 en 5.
  - Het systeem vult geen antwoord in en berekent geen kans op werk [P].
  - De consulent legt geen diagnose of medicijnen vast. Wel wat iemand kan, en wat hij nodig heeft om mee te doen. Is er meer nodig, dan gaat de aanvraag `buiten de route` [P] (WB6, W4).
  - Aanvullen gaat zoals in R-063 van inkomen: één keer, met een termijn [P].
- Open vragen: W4, W7.
- Concept-cases: V-W1, V-W2, V-W6, V-W14.

## R-134 Het besluit

- Bron:
  - B-073 art. 10 lid 4 [F]; B-007 art. 1:3, 3:41, 3:45, 3:46, 4:84 en 6:7 [F].
  - B-151 r.o. 4.3 en B-152 r.o. 4.4 [F]: de gemeente maakt duidelijk waaruit de voorziening bestaat, waarom die voor deze inwoner past en welk tijdpad geldt.
  - Twee mensen: eigen productregel [P], zoals bij de andere domeinen.
- Regel:
  - De soorten in deze route zijn `toekenning`, `gedeeltelijke toekenning`, `afwijzing`, `niet behandelen`, `wijziging` en `beëindiging`. Elk besluit is een nieuwe rij in een reeks bij de aanvraag (ADR-0061) [P].
  - Een `wijziging` komt na een toekenning, als de hulp of een verplichting verandert. Ze bevat de hele nieuwe stand, en de brief zegt wat er anders is [P] (W10).
  - Een andere cursus dan de inwoner vroeg, of minder, is een `gedeeltelijke toekenning`. De brief zegt waarom [P].
  - Een toekenning noemt altijd vier dingen: waaruit de hulp bestaat, waarom die past, wanneer ze begint en hoelang ze duurt. Ontbreekt er een, dan is aanbieden niet mogelijk [P].
  - De werkconsulent bereidt voor, de werkbesluitvormer stelt vast. Dat is nooit dezelfde persoon [P].
  - Er is geen besluit zonder mens, en het systeem stelt geen afwijzing voor [P].
  - Geen geld meer is in deze versie geen reden om af te wijzen. Een verordening kan een plafond kennen (B-154 art. 2.4 [F]); dat is een vraag [P] (W5).
  - Stopt de gemeente de hulp eerder dan is toegekend, dan is dat een `beëindiging`. De inwoner mag eerst reageren (B-007 art. 4:8 [F]) [P].
- Open vragen: W1, W5, W10.
- Concept-cases: V-W1, V-W2, V-W6, V-W7, V-W12, V-W13.

## R-135 Het plan van aanpak

- Bron:
  - B-073 art. 44a lid 1 [F]: het plan bevat de uitwerking van de ondersteuning, de verplichtingen die op werk zijn gericht, en wat er gebeurt als iemand die niet nakomt.
  - B-073 art. 44a lid 2 [F]: de gemeente begeleidt iemand met recht op algemene bijstand bij het uitvoeren, en evalueert samen met die persoon.
  - B-073 art. 9 lid 1, na B-074 onderdeel H [F]: de plichten gelden naar vermogen.
  - B-153 p. 153 [F]: het toesnijden van die plichten op iemands omstandigheden gaat bij besluit, en dat is een besluit in de zin van de Awb.
  - B-150 r.o. 5.3 [F]: een brief met de afspraak dat iemand zelf een voorstel doet, was een besluit, want die maakte een plicht concreet.
  - B-073 art. 44 lid 4 [F]: bij mensen van 18 tot 27 jaar is het plan een bijlage bij de toekenning van bijstand. Voor wie ouder is, zegt de wet niet waar het plan bij hoort.
- Regel:
  - Na een toekenning maken inwoner en consulent een plan. Het bevat een doel, de toegekende hulp, afspraken met een dag erbij, en de dag van de evaluatie (R-136) [P].
  - Elke afspraak heeft één soort [P] (WB3):
    - `hulp`: wat de gemeente doet;
    - `eigen stap`: wat de inwoner zelf wil doen. Niet nakomen heeft geen gevolg;
    - `verplichting`: wat de inwoner moet doen. Die kan alleen in het plan staan als ze in een bekendgemaakt besluit staat.
  - Het systeem vraagt bij elke nieuwe of gewijzigde afspraak of de inwoner dit moet doen. Is het antwoord ja, dan is er eerst een `wijziging` nodig, met een brief en bezwaar (R-134) [P].
  - Bij elke eigen stap leest de inwoner dat die niet hoeft [P].
  - Bij een verplichting staat welke gevolgen de wet noemt. Het systeem legt geen gevolg op en stelt er geen voor [P].
  - Elke wijziging is een nieuwe versie. Een oudere versie blijft leesbaar zoals ze was [P].
  - De inwoner ziet elke versie in het portaal en kan reageren. Hij kan zeggen dat hij het eens is, of niet, met een toelichting. Zijn akkoord is geen voorwaarde om verder te gaan; een reactie is wel een taak voor de
    consulent [P] (WB7, W3).
  - Zonder reactie staat er "nog niet gereageerd", en nooit "akkoord" [P].
- Open vragen: W1, W3.
- Concept-cases: V-W1, V-W7, V-W8, V-W10.

## R-136 Evalueren en bijstellen

- Bron: B-073 art. 44a lid 2 [F]: de gemeente evalueert het plan periodiek, samen met de inwoner, en stelt het zo nodig bij. Hoe vaak, staat er niet (W7). De termijn hieronder is een eigen productregel [P].
- Regel:
  - Elk plan heeft één volgende evaluatiedag. Het voorstel is dertien weken na de vorige versie of evaluatie; de gemeente kan een andere termijn instellen, en de consulent kan een eerdere dag kiezen [P].
  - Vanaf veertien dagen vooraf staat de evaluatie in de werkvoorraad van de consulent. Is de dag voorbij, dan blijft ze staan met `te laat`. Er gebeurt verder niets vanzelf [P].
  - De stand wordt afgeleid uit het plan en de evaluaties, en nergens apart bijgehouden (ADR-0029) [P].
  - Een evaluatie legt vast: de dag, wat er is gelukt, wat niet, wat de inwoner ervan vindt, en de uitkomst: `doorgaan`, `bijstellen` of `afronden` [P].
  - `bijstellen` vraagt een nieuwe versie van het plan (R-135). Verandert de hulp zelf of een verplichting, dan komt er eerst een nieuw besluit (R-134) [P].
  - Een evaluatie zonder de inwoner kan alleen met een reden, en de inwoner krijgt dan de uitkomst om op te reageren [P].
  - De teamleider ziet hoeveel evaluaties te laat zijn en bij welke consulent, zonder de inhoud [P].
- Open vragen: W7.
- Concept-cases: V-W8, V-W9.

## R-137 Afronden, sluiten en bewaren

- Bron:
  - B-052 resultaten 8.1, 8.2 en 8.4.1 [F]: een verstrekte voorziening tien jaar na de geldigheidsduur, een geweigerde vijf jaar, een afgebroken voorziening in het sociaal domein zes weken. Hulp bij werk staat er niet
    bij naam bij (W8).
  - B-097 [F]: een nieuw selectiebesluit wordt in het voorjaar van 2027 verwacht.
  - B-073 art. 7 lid 1 onder a en 10 lid 2 [F]: iemand kan ook zonder bijstand nog recht op ondersteuning hebben.
- Regel:
  - De consulent rondt af met een reden uit een vaste lijst: `werk gevonden`, `hulp afgerond`, `inwoner stopt`, `verhuisd`, `overleden` of `anders`, met een toelichting [P].
  - Eindigt de bijstand terwijl de hulp nog loopt, dan stopt de hulp niet vanzelf. De consulent krijgt een taak om te bekijken of de hulp doorgaat [P] (W6).
  - Sluiten kan pas als elk besluit bekend is gemaakt en er geen taak of reactie meer openstaat. Een lopende termijn voor bezwaar houdt sluiten niet tegen; het systeem noemt de laatste dag [P].
  - Komt er na het sluiten een feit bij, dan is het dossier weer open, zoals in R-071 van inkomen [P].
  - Het eerste besluit bepaalt de categorie: toegekend 8.1, afgewezen 8.2, niet behandeld 8.4.1. De termijn begint bij de laatste sluiting. Zonder categorie voor dit domein staat er `geen categorie` [P] (W8).
- Open vragen: W6, W8.
- Concept-cases: V-W11, V-W15.

## R-138 Wie een zaak ziet

- Bron: B-073 art. 65 [F]: geheimhouding, met een korte lijst uitzonderingen. B-020 art. 5 [F]. B-019 dictum 1 en 2 [F]. Eigen rollen en een eigen databaserol: eigen productregel [P] (WB4, WB5).
- Regel:
  - Drie rollen [P]: `werkconsulent` en `werkteamleider` in een team, en `werkbesluitvormer` voor de hele gemeente.

| Rol | Doel | Ziet en doet |
| --- | --- | --- |
| `werkconsulent` | `hulp bij werk beoordelen` | alleen de eigen, toegewezen aanvragen: onderzoek, plan en evaluatie |
| `werkteamleider` | `werk verdelen naar consulenten` | de aanvragen van het eigen team: nummer, data, stand en consulent, zonder inhoud |
| `werkbesluitvormer` | `besluit hulp bij werk nemen` | alleen aangeboden besluiten, met het onderzoek waar ze op rusten |

  - Een rol van de Wmo, Jeugd of Inkomen geeft geen toegang, en ook geen teken dát er een zaak is. Andersom ook niet, hoewel Werk en Inkomen op dezelfde wet rusten [P] (WB4).
  - Wie in twee domeinen werkt, heeft per domein een eigen toewijzing en ziet ze nooit op één scherm [P].
  - Elke raadpleging en wijziging schrijft een auditregel met het doel. Wat iemand wil, kan of nodig heeft, komt nooit in de audit of in een log [P].
  - De inwoner ziet in "wie zag mijn gegevens" de dagen en doelen, in dezelfde vorm als bij bijzondere bijstand (R-072 van inkomen) [P].
- Concept-cases: V-W12, V-W16.
