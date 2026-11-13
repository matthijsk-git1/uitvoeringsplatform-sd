# ADR-0028: Het verslag van het onderzoek: concept, verstrekte versies en instemming met het portaal

- Status: besloten
- Datum: 2026-10-22
- Beslisser: Matthijs (inhoudelijke besluiten in `docs/context/wmo-melding/besluiten-briefing-d.md`,
  2026-10-22; bouwplan D1 met de keuzes hieronder akkoord op 2026-10-22)

## Context

Bouwstap D1 brengt het verslag van het onderzoek: de zeven onderwerpen van B-001 art. 2.3.2 lid 4,
het verstrekken van de schriftelijke weergave (lid 8), en de dag waarop het onderzoek is
uitgevoerd (golden cases GC-052 t/m GC-056, GC-063 t/m GC-066). [F]

Nu is het verslag één tabel `verslag` (id, melding, tekst) die de app-rol alleen leest, en toont
"mijn zaak" in het portaal de tekst (R-007). Versies, onderwerpen, een status en verstrekken
bestaan niet. [F]

Verstrekken is besloten als: het verslag beschikbaar stellen in het portaal (punt 1). Een bericht
geldt dan als verzonden zodra het voor de geadresseerde toegankelijk is (B-007 art. 2:19 onder b).
Maar een bestuursorgaan mag alleen elektronisch verzenden voor zover de geadresseerde uitdrukkelijk
kenbaar heeft gemaakt langs die weg bereikbaar te zijn (B-007 art. 2:8). Die instemming legt het
systeem nog nergens vast. [F] Een cliënt namens wie iemand anders meldde, heeft die instemming dus
ook niet gegeven.

Een verstrekte versie mag niet meer veranderen: de inwoner moet later kunnen zien wat hij kreeg, en
de dag van verstrekken bepaalt of het onderzoek op tijd was (punt 1). [P]

## Opties

### Hoe het verslag wordt opgeslagen

#### Optie A: een concept dat de consulent bijwerkt, en bij verstrekken een momentopname
- Voor: de verstrekte versie en haar onderwerpen staan in tabellen waaraan de app-rol alleen
  toevoegt; de gewone rechten dwingen af dat ze nooit veranderen, zoals bij de audit en de
  toewijzingen (ADR-0012, ADR-0027). Geen trigger nodig. [P]
- Tegen: de inhoud staat twee keer: in het concept en in de laatste versie. [P]

#### Optie B: versies met een status in één tabel, wijzigen alleen zolang de status `concept` is
- Voor: één plek voor de inhoud. [P]
- Tegen: "alleen zolang `concept`" kunnen rechten per kolom niet uitdrukken; daar is een trigger
  voor nodig, een nieuw patroon in deze repo. [F]

#### Optie C: het verslag als één JSON-document per versie
- Voor: eenvoudig op te slaan. [P]
- Tegen: "elk onderwerp ingevuld, of `niet van toepassing` met reden" is in de database niet af te
  dwingen en per onderwerp lastig te toetsen. [P]

### Waar de instemming met het portaal staat

#### Optie A: een eigen tabel per persoon, waaraan alleen wordt toegevoegd
- Voor: past bij "koppelen werkt bestaande persoonsgegevens niet bij" (ADR-0024 P4); intrekken kan
  later als nieuwe rij; tijdstip en herkomst staan erbij. [P]
- Tegen: een tabel meer. [P]

#### Optie B: een kolom op `persoon`
- Voor: eenvoudig. [P]
- Tegen: de app-rol mag personen niet bijwerken (P4); de geschiedenis van de instemming gaat
  verloren. [F]

## Besluit

- **Opslag (optie A):**
  - `verslag` blijft de kop: één per melding.
  - `verslagconcept` en `conceptonderwerp`: wat de consulent schrijft; de app-rol mag ze bijwerken.
  - `verslagversie` (verslag, versie, verstrekt op, verstrekt aan) en `versieonderwerp` (letter a
    t/m g, inhoud of `niet van toepassing` met reden, herkomst): een momentopname bij verstrekken.
    De app-rol voegt alleen toe.
  - Status `concept` is het concept, `verstrekt` de laatste versie, `vervangen` een eerdere versie
    (D2). De status van een versie wordt afgeleid, niet bijgewerkt.
  - De herkomst per onderwerp is voorlopig vrije tekst; een verwijzing naar een document komt met
    D4.
  - De kolom `verslag.tekst` gaat weg. Er staan alleen synthetische testgegevens in; staat er toch
    tekst, dan stopt de migratie met een melding in plaats van gegevens weg te gooien.
- **Verstrekken:** alleen als de cliënt heeft ingestemd met berichten via het portaal (B-007 art.
  2:8). Zonder instemming weigert het systeem met `422` ("verstrekken per post is nog niet
  mogelijk") en een auditregel `verstrekken geweigerd`. Verstrekt op is het tijdstip waarop de
  versie in het portaal toegankelijk wordt (art. 2:19 onder b), met de dag in Nederlandse tijd
  (zoals besluit B4).
- **Instemming (optie A):** een tabel `instemming_portaal` (persoon, tijdstip, herkomst). De inwoner
  geeft haar bij het melden in het portaal, voor zichzelf. Een melder namens kan niet instemmen voor
  de cliënt. Het vastleggen hoort bij de handeling `melding indienen` en krijgt geen eigen
  auditregel.
- **Onderzoek uitgevoerd:** afgeleid, niet opgeslagen: het tijdstip van de eerste verstrekte versie,
  met de dag in Nederlandse tijd. "Binnen de termijn" volgt uit die dag en het einde van de
  onderzoekstermijn (R-001). De melding verandert niet. Beide staan in `GET /meldingen/:id` voor de
  consulent, met de hulpvraag (GC-052).
- **Routes:** voor de consulent het concept lezen, bijwerken en verstrekken; in het portaal een
  eigen route voor het verslag, alleen voor de cliënt en alleen verstrekte versies (punt 13). "Mijn
  zaak" toont geen verslagtekst meer, alleen een verwijzing.
- **Audit:** het concept lezen is `raadplegen`, bijwerken `verslag bijwerken`, verstrekken
  `verstrekken`; alle met objecttype `verslag` en doel `onderzoek`. Eén regel per opslaan, niet per
  onderwerp. In het portaal `raadplegen` met doel `eigen zaak volgen`.
- **Bouw in twee delen:** D1a het model, de consulentkant en het voorbereiden (GC-052, GC-053); D1b
  de instemming, verstrekken en het portaal (GC-054 t/m GC-056, GC-063 t/m GC-066). D1a verstrekt
  nog niets.

## Gevolgen

- Positief: een verstrekte versie verandert nooit, en de database dwingt dat af zonder trigger; elk
  verstrekken is uit te leggen (wanneer, aan wie, welke inhoud).
- Aanvulling (2026-11-13): twee keer tegelijk verstrekken geeft nu de tweede een 500 zonder auditregel
  (dreigingsmodel verslag, T3). ADR-0033 (voorgesteld) lost dat op met een lock op de melding; dit besluit
  verandert niet.
- Positief: verstrekken in het portaal voldoet aan art. 2:8; het systeem doet niet alsof het
  verstrekte wat de inwoner niet kan zien.
- Negatief: zonder instemming kan het verslag nog niet worden verstrekt. Dat geldt ook voor elke
  melding namens een ander, tot verstrekken per post of de instemming door de cliënt zelf er is.
  [F]
- Negatief: de inhoud staat dubbel (concept en laatste versie). [P]
- Negatief: bestaande tests die de verslagtekst in "mijn zaak" verwachten, veranderen; GC-026 blijft
  geldig, want die eist alleen dat de melder namens niets van het verslag ziet. [F]
- [Q] Instemming intrekken, en hoe de inwoner die later geeft als hij bij het melden nee zei.
- [Q] Verstrekken per post, met de verzenddatum als moment.
- [Q] De landelijke berichtenvoorziening (B-007 art. 2:19 onder c); hoort bij het ADR voor berichten
  en het mailkanaal (GC-051).
- Omkeerbaarheid: gemiddeld. Terug naar één tabel met versies kan met een migratie; de momentopnames
  zelf blijven, want daar wordt alleen aan toegevoegd.
