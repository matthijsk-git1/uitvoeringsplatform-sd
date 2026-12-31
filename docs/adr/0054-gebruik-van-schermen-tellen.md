# ADR-0054: Tellen of schermen en formulieren gebruikt worden, zonder te volgen wie dat doet

- Status: besloten
- Datum: 2026-12-30
- Beslisser: Matthijs (akkoord 2026-12-30 op het voorstel over het gebruik van schermen: nu al klein bouwen, standaard uit)

## Context

- [F] Niemand kan zien of een scherm gebruikt wordt, of waar iemand binnen een formulier afhaakt. ADR-0053 laat zien waar zaken liggen; wat er op een
  scherm gebeurt, viel daar uitdrukkelijk buiten.
- [F] Wie de werkplek gebruikt, zijn medewerkers. Een voorziening die geschikt is om hun gedrag of prestaties waar te nemen, vraagt instemming van de
  ondernemingsraad (B-111, art. 27 lid 1 onder l). Dat geldt ook voor een regeling over hun persoonsgegevens (onder k). De Autoriteit Persoonsgegevens
  noemt dit bij personeelsvolgsystemen (B-114).
- [F] Voor het lezen of opslaan van iets op het apparaat van de gebruiker is in beginsel toestemming nodig. Dat hoeft niet als het alleen gaat over de
  kwaliteit of de effectiviteit van een geleverde dienst, met geen of geringe gevolgen voor de persoonlijke levenssfeer (B-112, art. 11.7a lid 1 en 3).
- [F] Gegevens zijn pas anoniem als niemand er met redelijke middelen nog een persoon uit haalt (B-113, punt 17 en 38; een versie voor consultatie).
- [F] De leverancier verwerkt alleen in opdracht van de gemeente. Bepaalt hij zelf een doel, dan is hij zelf verantwoordelijk (B-020, art. 28 lid 3 onder a en
  lid 10).

## Opties

A. **Aantallen per week, per gemeente.** De werkplek meldt dat iets gebeurde, de API telt één op en bewaart verder niets. Zegt wat er gebeurt, niet waarom.
B. **De audittrail tellen.** Er is geen nieuwe opslag nodig. Maar de audittrail staat op naam en is er voor verantwoording (ADR-0012), en ze weet niets van
   een formulier dat niet werd opgeslagen.
C. **Bezoeken volgen met een code per sessie.** Dan is te zien welke stappen iemand achter elkaar zet. Met tijdstippen en een klein team is een code snel een
   medewerker, en dan is het een volgsysteem.
D. **Een kant-en-klaar meetpakket, met of zonder schermopnames.** Snel klaar en veel mogelijkheden. Schermen met persoonsgegevens gaan dan langs een pakket dat
   meer vastlegt dan nodig, en het is een nieuwe dependency.
E. **Niets meten, en vijf tot acht consulenten laten meekijken** (ADR-0007). Dat geeft het waarom. Of een scherm in het hele land gebruikt wordt, zegt het niet.

## Besluit

Optie A, naast E [P]. De regel is R-087.

- **Standaard uit.** De gemeente zet het zelf aan. Zolang het uit staat, stuurt de werkplek niets.
- **Alleen aantallen per week, voor de hele gemeente.** De tabel `gebruiksteller` heeft een week, een soort, een naam uit een vaste lijst en een aantal. Er is geen
  kolom voor een medewerker, een team, een zaak of een tijdstip, en de week moet een maandag zijn.
- **Een gesloten lijst.** Alleen namen die in de code staan, tellen mee. Een onbekende reden telt als `anders`. Wat iemand invult, gaat nooit mee.
- **Niets bij minder dan vijf medewerkers** met de rol die het scherm gebruikt. Dan telt het ook niet voor later. Daarom doen alleen rollen uit een team mee:
  van de andere weet het platform niet hoeveel medewerkers ze hebben.
- **Geen auditregel per telling.** Zo'n regel zou juist vastleggen wie wanneer wat deed. Een teller is geen gegeven over een persoon. Wie het aanzet of
  uitzet, komt wel in de audit.
- **Niets in de browser.** Geen cookie en geen code. De werkplek vraagt bij elk scherm of er geteld wordt en onthoudt alleen in het open scherm waar iemand was.
- **Tellen houdt het werk nooit tegen.** Mislukt het, dan komt er één regel in de log met de gemeente en de fout, zonder wie of wat.
- **Dertien maanden bewaren** [P], zodat een maand te vergelijken is met dezelfde maand een jaar eerder. Het opruimen gebeurt bij het tellen zelf.
- **Wie het ziet:** alleen de beheerder van de gemeente, per maand, met uitleg voor de medewerkers. De leverancier krijgt de cijfers alleen na een schriftelijke
  afspraak.
- **Uitzetten gooit de tellers weg** [P]. Ze hebben dan geen doel meer, en het opruimen gebeurt alleen bij het tellen zelf. Aan- en uitzetten werkt meteen, zonder
  goedkeurder: het verandert niets voor een inwoner (ADR-0052).
- Het portaal valt erbuiten. Daar gaat het om inwoners, en dat vraagt een eigen afweging.

## Gevolgen

- Positief: te zien welke schermen niemand opent, waar mensen in een formulier stoppen en welke melding het opslaan het vaakst tegenhoudt.
- Positief: wat er niet staat, kan ook niet uitlekken, en is er later niet alsnog bij te zoeken.
- Negatief: wie het tellen per ongeluk uitzet, is alle aantallen kwijt. Het scherm vraagt het daarom eerst.
- Negatief: het zegt nooit waarom. "Gestopt bij de motivering" kan ook betekenen dat de telefoon ging.
- Negatief: één medewerker kan een cijfer bepalen, want hoeveel verschillende mensen er meetelden, is niet te zien.
- Negatief: een afgebroken formulier telt soms alleen als begonnen, zonder het veld waar iemand stopte: na uitloggen, bij een verlopen sessie of als de browser
  vastloopt.
- Negatief: elk scherm doet een extra verzoek om te vragen of er geteld wordt, ook als het uit staat. Zoals elk verzoek houdt dat de sessie open.
- Negatief: elk nieuw scherm en elk nieuw formulier moet op de lijst, in de API en in de werkplek. Een test faalt als dat niet gebeurt.
- Negatief: wie de opdracht zelf nabootst, kan een teller ophogen. De cijfers zijn dus geen bewijs en geen grond voor een oordeel.
- [A] De toegangslog van nginx noemt elk verzoek, ook dit, met tijd en IP-adres. Welk formulier het was, staat er niet in. De log zegt dus niet meer dan ze door de
  andere verzoeken al deed.
- [Q] Privacyfunctionaris: op welke grond en voor welk doel telt de gemeente dit, en is vijf medewerkers genoeg?
- [Q] Ondernemingsraad van de gemeente: is instemming nodig (B-111), en onder welke voorwaarden?
- [Q] Jurist: geldt art. 11.7a van de Telecommunicatiewet voor een werkplek van medewerkers, en past dit onder de uitzondering (B-112)?
- [Q] Archivaris: mogen de aantallen na dertien maanden weg?
- Omkeerbaarheid: goed. Uitzetten kan altijd. De tabel, de kolom en de routes kunnen weg zonder dat een zaak verandert.
