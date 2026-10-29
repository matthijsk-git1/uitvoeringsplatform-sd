# GC-055: Een verslag met een leeg onderwerp wordt niet verstrekt

- Regel: D-R02 (sjabloon met zeven onderwerpen), voorlopig; R-005
- Bron: het college onderzoekt alle zeven onderwerpen: B-001 art. 2.3.2 lid 4 [F].
  Blokkeren bij een leeg onderwerp: eigen productregel [P]. Een invoerfout krijgt `422`,
  zonder persoonsgegevens: `besluiten-briefing-c.md`, punt 9 [P]. Auditvorm: K2, K3 en
  Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` bij `M-1`, versie 1, heeft
  status `concept`. De onderwerpen `a`, `b`, `c`, `e`, `f` en `g` bevatten inhoud met
  herkomst. Onderwerp `d` is leeg en heeft geen reden. Op 2026-10-26 (maandag) probeert
  `C-15` `V-1` te verstrekken aan `P-1`.
- Verwacht:
  - het antwoord is `422`, met de melding dat onderwerp `d` leeg is, zonder andere
    gegevens van `V-1` of `P-1`;
  - `V-1` versie 1 heeft nog status `concept`;
  - bij `V-1` staat geen verstrekdatum;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `verstrekken geweigerd`, objecttype `verslag`, object `V-1`, actor `C-15`, doel
    `onderzoek`.
  - er komt geen regel met handeling `verstrekken` bij.
- Toelichting:
  - Gekozen optie bij open vraag 5 [P]: elk onderwerp is ingevuld, of staat op
    `niet van toepassing` met een reden (GC-056). Leeg mag niet. Zo kan een onderwerp
    dat de wet noemt niet ongemerkt overgeslagen worden.
  - Een ingevuld vak bewijst niet dat het onderwerp goed is onderzocht. De regel vangt
    alleen het vergeten onderwerp.
  - `422` en niet `404`: een leeg onderwerp is een invoerfout, geen weigering van
    toegang. `C-15` ziet het verslag al, dus `404` zou niets verbergen. Zo besloten bij
    briefing C (`besluiten-briefing-c.md`, punt 9; GC-045).
- Opgesteld door / datum: Matthijs / 2026-10-22
