# Lessen

Lesrecords van opgeloste fouten die een patroon, aanname of domeinmisverstand
blootlegden. Doel: dezelfde fout niet twee keer maken, en waar het kan automatisch
tegenhouden.

## Werkwijze

1. Na een fix schrijft Claude Code een lesrecord met de skill `lesrecord`, status `voorstel`.
2. Een mens beoordeelt het in de pull request en zet de status op `goedgekeurd`.
   Lessen sturen toekomstig gedrag; een foute les is net zo gevaarlijk als foute code.
3. De borging komt in dezelfde pull request, in de sterkst haalbare vorm.
4. Goedgekeurde lessen die nog niet in een test zitten, komen kort in de sectie
   "Bekende valkuilen" van `CLAUDE.md`.
5. Elk kwartaal: lessen die in een test geborgd zijn, gaan uit `CLAUDE.md`.

## Wekelijks, tien minuten

Welke categorieen kwamen terug? Wat moet een test, regel of skill worden?

## Meetpunten

- Herhaalde fouten per categorie (moet dalen)
- Aandeel pull requests dat in één keer door review komt
- Tijd van ontdekking tot fix
