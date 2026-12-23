# LES-0024: De auditregel hing aan de taak, niet aan de bevraging

- Context: jeugd, ketenverzender (R-039, R-044; ADR-0043)
- Categorie: audit
- Herhaling van: nee. Verwant aan LES-0009: een regel over de audit geldt voor elk pad naar de gegevens.
- Status: goedgekeurd (Matthijs, 2026-12-23)

## Wat ging er mis

De verzender vraagt vlak voor elke poging wie het gezag over het kind heeft. Mocht het bericht niet weg, dan kwam er alleen een auditregel
als er ook een nieuwe taak ontstond. Elke volgende bevraging over hetzelfde gezin stond niet in de audit. ADR-0043 zegt dat elke
bevraging een auditregel krijgt.

## Hoe ontdekt

Bij het naast elkaar leggen van documentatie en code (issue 545, punt 1). Nagespeeld op een echte database, een etmaal lang elke minuut een
ronde: 24 bevragingen zonder gezag en 288 bij een bron die zwijgt, en beide keren één auditregel.

## Oorzaak

De auditregel stond binnen de voorwaarde "is er een nieuwe taak". Een taak hoort één keer te ontstaan, een auditregel bij elke bevraging.
De test eiste na twee rondes precies één regel en legde de fout zo vast als goed gedrag.

## Oplossing

De auditregel staat buiten die voorwaarde. Zie de pull request "fix(jeugd): elke toets van het gezag door de verzender krijgt een
auditregel".

## Les

Hang een auditregel aan de raadpleging zelf, niet aan wat eruit volgt. Tel in de test de bevragingen en de auditregels, en vergelijk ze.

## Borging

- Gekozen borging: test of invariant.
- Waar: `apps/api/src/jeugd/application/toewijzingroute.test.ts` vergelijkt na elk geval onder "verzenden (V-J17)" het aantal bevragingen met
  het aantal auditregels. `apps/api/src/jeugd/jeugdverzending.integratie.test.ts` (V-J17) toetst de regels op een echte database.
- Niet geborgd: een nieuw proces dat de gezagsbron bevraagt, valt niet vanzelf onder deze test.
