# GC-209: Reageren op een versie die intussen is vervangen

- Regel: R-015, R-017
- Bron: het onderzoek gebeurt in samenspraak met de cliënt: B-001 art. 2.3.2 lid 1 [F]. Een reactie hoort bij één versie van het
  verslag: GC-057 [P]. Dat een reactie alleen telt op de versie die de inwoner zag: eigen productregel [P], AUD-025.
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Verslag V-1 bij melding M-1 van P-1. P-1 opent versie 1 in het portaal. Daarna verstrekt de
  consulent versie 2, na een correctie. P-1 heeft versie 1 nog op het scherm.
- Verwacht:
  1. P-1 geeft aan dat het verslag `klopt`. Het systeem weigert (`verslag veranderd`), met een auditregel `reageren geweigerd` op V-1.
     Er staat geen reactie bij versie 1 en geen bij versie 2.
  2. Vraagt P-1 een correctie, dan weigert het systeem op dezelfde manier, met `correctie vragen geweigerd`. Er ontstaat geen verzoek
     en geen taak.
  3. Het portaal toont versie 2 en zegt dat er niets is verstuurd. De tekst van een correctieverzoek blijft staan. De antwoorden op de
     vragen zijn weer leeg, want die gingen over versie 1.
  4. Reageert P-1 daarna op versie 2, dan telt die reactie bij versie 2.
- Toelichting: anders zegt het dossier dat de inwoner instemde met een tekst die hij niet zag.
- Opgesteld door / datum: Claude Code / 2026-12-24
