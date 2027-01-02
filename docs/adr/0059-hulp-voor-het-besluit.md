# ADR-0059: Jeugd: spoedhulp die begint vóór het besluit

- Status: besloten
- Datum: 2027-01-02
- Beslisser: Matthijs (akkoord op 2027-01-02 op het voorstel "verwijzing door de huisarts, spoed en pgb", met alle tien de adviezen, de nieuwe ADR's,
  de rechten en het datamodel). Dit ADR werkt het deel over spoed uit.

## Context

Kan hulp aan een kind niet wachten, dan begint ze vóór het besluit. Het platform kan dat niet: een toewijzing ontstaat alleen bij het bekendmaken van een besluit
(R-044). Het portaal zegt alleen dat bellen beter is dan wachten.

- [F] Jeugdhulp is altijd bereikbaar en beschikbaar als onmiddellijk iets moet gebeuren (B-024 art. 2.6 lid 1 onder b). De toelichting noemt dag en nacht (B-130).
- [F] De wet noemt geen termijn voor het besluit achteraf. Twee gelezen verordeningen wel: een beschikking binnen vier weken na de start. Een ervan noemt de hulp
  uitdrukkelijk tijdelijk (B-135 art. 4 lid 7, B-136 art. 5 lid 6).
- [F] De iJw kent geen regel over spoed, en de JW301 heeft geen veld voor een beschikking (B-061, B-062). Een toewijzing vóór het besluit is dus gewoon te versturen.
- [F] Nu is er per besluit precies één toewijzing, en per zaak één besluit (R-044, ADR-0037).
- [F] Elke handeling namens een kind vraagt nu dat het gezag vaststaat (R-039). Bij spoed is daar soms geen tijd voor.

## Opties

### 1. Wie start spoedhulp?

#### Optie 1A: één consulent met een apart recht
- Voor: het kan meteen, ook als er geen collega is. [P]
- Tegen: één persoon zet hulp en kosten in gang zonder dat iemand meekijkt. [P]

#### Optie 1B: twee mensen, zoals bij elk besluit
- Voor: dezelfde scheiding als overal. [P]
- Tegen: 's nachts is de tweede er niet, en dan gaat het buiten het systeem om. [P]

#### Optie 1C: elke jeugdconsulent
- Voor: geen nieuw recht. [P]
- Tegen: iedereen kan dan hulp starten en elk kind opzoeken. [P]

### 2. Hoe ziet dat recht eruit?

#### Optie 2A: een extra rol `jeugdspoed`, naast `jeugdconsulent`
- Voor: de gemeente geeft en ontneemt haar in haar eigen accountbeheer, en het token zegt het bij elke handeling. [P]
- Voor: een team houdt één rol die behandelt en één die leidt (ADR-0042, aanvulling 2026-12-26). [P]
- Tegen: een rol erbij op alle plekken die rollen kennen. [F]

#### Optie 2B: een vinkje per teamlid in het beheer
- Voor: geen nieuwe rol. [P]
- Tegen: een tweede soort recht naast de rollen, dat elke controle apart moet lezen. [P]

### 3. Waar hangt de tijdelijke toewijzing aan?

#### Optie 3A: aan een vastgelegde spoedstart, in dezelfde tabel als de andere toewijzingen
- Voor: verzenden, retour, opnieuw versturen en zelf afronden werken meteen. [P]
- Tegen: "één toewijzing per besluit" wordt "één per spoedstart en één per besluit". De database moet dat bewaken. [P]

#### Optie 3B: een eigen tabel
- Tegen: alles rond berichten bestaat dan nog een keer. [P]

### 4. Wat doet het besluit achteraf?

#### Optie 4A: het bevestigt altijd de tijdelijke hulp, en zegt of er vervolghulp komt
- Voor: wat is gegeven, blijft gegeven. Het gezin krijgt op papier waar het recht op had, met bezwaar. [P]
- Tegen: is het onderzoek na vier weken niet af, dan moet vervolghulp met een eigen aanvraag. Daarom mag de tijdelijke hulp langer lopen dan de beslistermijn. [P]

#### Optie 4B: twee besluiten in één zaak
- Voor: eerst snel de tijdelijke hulp, later het vervolg. [P]
- Tegen: één zaak met meer dan één besluit is een verbouwing van de hele route (ADR-0037, ADR-0055 optie 1C). [P]

### 5. Mag de hulp starten als het gezag niet vaststaat?

#### Optie 5A: ja, met een verplichte reden en een taak; het besluit wacht
- Voor: het kind wacht niet op een bron die zwijgt. [P]
- Tegen: achteraf kan blijken dat de beller geen gezag had, of dat de andere ouder het er niet mee eens is. [P]

#### Optie 5B: nee
- Tegen: dan helpt het platform juist niet als het moet. [P]

## Besluit

**1A, 2A, 3A, 4A en 5A.** Akkoord van Matthijs op 2027-01-02 op de keuzes 8 en 9 van het voorstel; 2A, 3A en 4A zijn bij het uitwerken gekozen, binnen dat
akkoord [P].

- **De consulent legt vast, het systeem beoordeelt niet.** Of het spoed is, bepaalt een mens. De reden is verplicht, en staat bij de zaak en niet in de audit.
- **De zaak is meteen van wie haar start**, in het eigen Jeugdteam. De teamleider ziet elke spoedstart in een overzicht.
- **De hulp is tijdelijk.** De einddatum is verplicht. Ze ligt niet vóór de uiterste beslisdag, en hoogstens twaalf weken na de start: vier voor het besluit en acht
  voor een gewone aanvraag daarna.
- **Het besluit komt binnen vier weken na de start.** De gemeente kan een ander getal instellen. Twee mensen nemen het.
- **Het gezag moet vaststaan vóór het besluit.** Zolang dat niet zo is, staat er een taak open.
- **Geen spoedknop in het portaal.** Niemand ziet die 's nachts. Het portaal blijft naar de telefoon verwijzen.
- **Alleen vrijwillige, ambulante hulp, in natura,** voor een kind onder de twaalf. Een uithuisplaatsing, gesloten jeugdhulp en een pgb horen er niet bij. Voor het
  pgb zegt een gelezen verordening dat ook (B-135 [F]).

Het datamodel (stap 4, één pull request):

| Wat | Hoe |
| --- | --- |
| De weg van een zaak | `jeugdaanvraag` krijgt de weg `spoed`. Dan is er een spoedstart, en geen aanvrager |
| De spoedstart | Eigen tabel, hoogstens één per zaak, alleen toevoegen: wie belde en in welke hoedanigheid, de reden, de aanbieder, de periode, de omvang, en of het gezag was nagegaan |
| De toewijzing | Hoort bij een spoedstart of bij een besluit, nooit bij allebei. Hoogstens één van elk per zaak |
| Het besluit | Noemt de tijdelijke hulp, en of er vervolghulp is |
| De beslistermijn na spoed | Een instelling van de gemeente voor Jeugd, met een geschiedenis (ADR-0051) |

De regels zijn R-117 tot en met R-119 in `docs/context/jeugd/regels.md`.

## Gevolgen

- Positief: hulp kan direct beginnen, en staat vanaf de eerste minuut in het systeem met wie, waarom en tot wanneer.
- Negatief: één medewerker kan kosten maken en een kind op BSN opzoeken. Daar staan het aparte recht, de reden, de einddatum, de audit en het overzicht tegenover.
  Dat overzicht werkt alleen als de teamleider kijkt.
- Negatief: loopt de tijdelijke hulp af en is er nog geen vervolg, dan stopt ze. De consulent krijgt op tijd een taak; verlengen kan deze ronde niet.
- Negatief: is vervolghulp van een andere aanbieder nodig, dan begint die pas na de einddatum van de tijdelijke hulp. Eerder stoppen regelt de consulent zelf met de
  aanbieder.
- Bewaren: er is altijd hulp verstrekt, dus de termijn van R-046 geldt, ook als er geen vervolghulp komt.
- Omkeerbaarheid: hoog zolang er geen spoedstart is vastgelegd.

Open, en te beantwoorden vóór productie:

- [Q] Jurist: mag vrijwillige spoedhulp starten als het gezag nog niet is nagegaan? Tot dan wel, met een reden.
- [Q] Jurist: is een brief aan beide ouders genoeg, ook als één van hen belde? Tot dan wel. Is er bezwaar van de andere ouder, dan houdt dat het vervolg tegen (R-040).
- [Q] Wie start spoedhulp buiten kantoortijd, als dat een andere organisatie dan de gemeente is? Dat verschilt per gemeente [A], en dit ontwerp kent alleen eigen
  medewerkers.
