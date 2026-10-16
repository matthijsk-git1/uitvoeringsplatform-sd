# Golden cases Wmo-melding: besluiten en twijfels

Bij GC-001 tot en met GC-011. Alle datums nagerekend (weekdag erbij).

## Besluiten die Matthijs moet nemen

Stand 2026-10-16: B1, B2 en B4 genomen zoals voorgesteld; B3 nog open. Derde sorteersleutel
voor R-003: melding-ID (twijfel 1). Verwerkt in `regels.md`.

De cases gaan uit van het voorstel hieronder. Kies je anders, dan veranderen de verwachte
uitkomsten; zie per besluit welke cases.

### B1 Dag van melding is dag 0: einde = meldingsdatum + 42 dagen [P]
- Er is geen wettelijke telregel [F].
- B-011 (CRvB 2018:3972): melding op di 2015-04-07, termijn "niet eerder dan" op
  di 2015-05-19 geëindigd. Dat is precies + 42. Met + 41 (ma 2015-05-18) zou de termijn een
  dag eerder eindigen dan de CRvB zegt; dat pleit tegen optie B [A].
- B-007 (Awb art. 6:8 lid 1) telt vanaf de dag na de gebeurtenis; alleen een analogie.
- Optie B (+ 41) heeft geen bron.
- B-011 en B-007 zijn nog niet door jou nagelezen, en dit besluit leunt er volledig op.
- Raakt: alle cases.

### B2 De Algemene termijnenwet toepassen [P]
- B-006 art. 1 lid 1 [F]: een in een wet gestelde termijn die op zaterdag, zondag of een
  feestdag eindigt, loopt door tot de eerstvolgende dag die dat niet is. De Wmo is een wet; zes
  weken valt onder de grens van twaalf weken (art. 4 onder a).
- B-014: de CRvB paste de Atw toe op een beslistermijn van een college (te verifiëren). Over
  art. 2.3.2 zelf is geen uitspraak gevonden [Q].
- Optie B (niet toepassen) heeft geen bron.
- Raakt: GC-002, GC-003, GC-009, GC-010.

### B3 Geen opschorting in het systeem [P]
- De Wmo regelt geen opschorting [F]; Awb 4:15 geldt alleen voor aanvragen, en een melding is
  geen aanvraag (B-012, te verifiëren).
- De MvT (B-008) noemt overleg en instemming met een langere duur. Een afgesproken datum
  náást de wettelijke einddatum kan later, als eigen regel; de wettelijke einddatum blijft dan
  staan. Daar maak ik nu geen golden case voor.
- Let op: sommige gemeenten regelen in hun beleidsregels wel een verlenging in overleg met de
  inwoner, met een schriftelijk bevestigde nieuwe termijn (B-015), of passen Awb 4:14 toe op de
  hele procedure (B-016). Dat lijkt op optie B: een afgesproken datum naast de wettelijke. De
  juridische grond daarvoor blijft onzeker [Q]; het pleit wel voor die optie als latere regel.
- Interne bronnen bevestigen dit beeld: een procesfase "Hersteltermijn" (I-002) en een
  generieke zaakopschorting (I-003) bestaan, maar geen van beide zet volgens de documentatie de
  wettelijke termijn stil.
- Raakt: geen case nu.

### B4 Meldingsdatum is de dag van ontvangst [P]
- De meldingsdatum is de kalenderdatum in Nederlandse tijd (Europe/Amsterdam) waarop de
  melding de gemeente bereikt, ongeacht het kanaal. Niet de datum van registratie, en niet
  de datum waarop een contactmoment aan een werkproces wordt gekoppeld.
- Waarom nodig: in de praktijk liggen ontvangst en registratie uit elkaar. Een melding kan via
  telefoon, e-mail, klantcontact of de website binnenkomen, en een medewerker beslist later of
  er een melding wordt geregistreerd (I-001, I-004). De interne documentatie zegt niet welke
  datum dan telt.
- Openbare bronnen (gezocht op 2026-10-16):
  - B-001 art. 2.3.2 lid 1 [F]: de termijn loopt als "bij het college melding wordt gedaan",
    en het college bevestigt "de ontvangst van de melding". De wet koppelt de melding dus aan
    het college, niet aan een registratie. Dat de ontvangst het startpunt is, is een lezing
    van die tekst [A], geen letterlijke regel.
  - B-007 Awb art. 2:20 [F]: een elektronisch bericht geldt als ontvangen op het moment dat het
    het systeem van het bestuursorgaan bereikt of daar elektronisch toegankelijk wordt. Voor
    een digitale melding, zoals in GC-011, is dat de harde grond.
  - B-015 en B-016 [F]: de beleidsregels van twee gemeenten noemen de melding vormvrij en laten
    de datum van ontvangst registreren. Dat is lokale praktijk, geen wet, maar het bevestigt de
    lezing.
- Niet gevonden: een CRvB-uitspraak die het startmoment bij een mondelinge of telefonische
  melding uitdrukkelijk vastlegt [Q]. De tijdzone noemt geen bron; Nederlandse tijd is een [A].
- Raakt: GC-011. Voor een digitale melding is de grond nu openbaar; GC-011 kan definitief
  zodra jij art. 2:20 hebt nagelezen.

## Voorstel voor regels.md

- R-001, regel: "De onderzoekstermijn eindigt 42 kalenderdagen na de dag van melding (dag van
  melding is dag 0). Valt die dag op een zaterdag, zondag of feestdag, dan eindigt de termijn
  op de eerstvolgende dag die dat niet is (Atw art. 1 lid 1)." Bronnen: B-001, B-006, B-011.
- R-001, uitleg bij een verschoven einde: "Het onderzoek moet uiterlijk op [datum] klaar zijn:
  zes weken na de melding van [datum] valt op een [zaterdag/zondag/feestdag], daarom schuift het
  einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1)."
- R-001, open vragen 1 tot en met 3: vervangen door B1 tot en met B4. Nieuwe open vraag: het
  startmoment bij een mondelinge of telefonische melding, en bij een melding die bij een
  partner van de gemeente binnenkomt (zoals een gebiedsteam, B-015).
- R-002: de interne documentatie kent geen grenzen of statussen voor deze termijn (alleen voor
  bezwaarschriften, een ander proces). R-002 blijft dus een eigen productregel [P], zoals er
  al staat.
- Nummering golden cases: R-001 GC-001 tot en met GC-003 en GC-011; R-002 GC-004 tot en met
  GC-008 en GC-010; R-003 GC-009.

## Voorstel voor de context (woordenlijst en README)

- Woordenlijst, nieuw begrip "Meldingsdatum" (`meldingsdatum`): de dag waarop de melding de
  gemeente bereikt, in Nederlandse tijd, ongeacht het kanaal; niet de dag van registratie.
  Start van de onderzoekstermijn. Bron: B-001 art. 2.3.2 lid 1; invulling [P] (B4).
- README van de context, bij "Verboden aannames":
  - Een procesfase, zoals een hersteltermijn, zet de wettelijke onderzoekstermijn niet stil
    (B-001 regelt geen opschorting; I-002, I-003).
  - Een gemeentelijke termijn komt naast de wettelijke termijn, nooit in plaats daarvan (I-001).
  - De registratiedatum is niet de meldingsdatum (B4).

## Consistentie met de specificatie

Peildatum 2026-11-16:
- M-3 (2026-10-12): einde ma 2026-11-23, 7 dagen resterend, `let op`.
- M-1 (2026-11-02): einde ma 2026-12-14, 28 dagen resterend, `ruim`.
- M-3 staat boven M-1. Klopt met de specificatie, en zou ook met optie B kloppen (6 en 27 dagen).

## Twijfels en open vragen

1. [Q] R-003 zegt niets over meldingen met dezelfde einddatum én dezelfde meldingsdatum. Dan
   is de volgorde niet bepaald, en een test kan wisselend uitvallen. Voorstel: als derde sleutel
   het melding-ID, of de volgorde van ontvangst als die er is.
2. [A] R-002 telt "resterende dagen" in kalenderdagen. Dat staat er niet letterlijk; het volgt
   uit "tot die is beantwoord: kalenderdagen" in de README van de context.
3. Vervangen door besluit B4 en GC-011.
4. [Q] Hoort de uitlegtekst bij de golden case? De specificatie toetst "ziet zij waarom". Bij
   GC-002, GC-003 en GC-010 zou ik de verwachte uitleg dan opnemen.
5. [Q] Voor de Atw is een tabel met concrete feestdagen nodig. Hemelvaart, tweede Paas- en
   Pinksterdag hangen van Pasen af en de datum van Koningsdag kan schuiven. Die datums staan nu in
   geen enkele bron in het register. Voorstel: een feestdagentabel 2026-2028 met bron, zodat de
   code niet zelf Pasen uitrekent zonder controle.
6. [P] Extra case zodra B-009 is nagelezen: melding do 2027-03-25 + 42 = do 2027-05-06
   (Hemelvaart) -> vr 2027-05-07 (gelijkgesteld, B-009) -> za, zo -> ma 2027-05-10. Dat toetst
   een feestdag, een gelijkgestelde dag en een weekend achter elkaar.
7. GC-002, GC-009 en GC-010 gebruiken een melding op zaterdag of een verschuiving door
   Kerst. Die cases staan of vallen met B2.
8. [Q] Wmo art. 2.3.2 lid 1 vraagt een ontvangstbevestiging. Bij één gemeente krijgt de inwoner
   bij een telefonische melding met direct een afspraak alleen de afspraakbrief (I-004). Is dat
   genoeg? Niet voor deze golden cases, wel voor een latere regel over de ontvangstbevestiging.
9. [P] Later, als er een gemeentelijke termijn komt: een case waarin die korter is dan de
   wettelijke en de wettelijke einddatum toch blijft staan (I-001).
10. I-001 tot en met I-005 zijn samenvattingen van Copilot, niet door jou gelezen. Dezelfde
    status als B-007 tot en met B-014: eerst zelf nalopen voordat een case erop leunt. GC-011
    gebruikt ze alleen als aanleiding, niet als bewijs.
