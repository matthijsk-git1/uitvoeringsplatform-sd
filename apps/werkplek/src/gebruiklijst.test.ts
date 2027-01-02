// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORMULIEREN, TELROLLEN } from './gebruik';
import { FORMULIERNAAM, SCHERMNAAM } from './gebruiksnamen';

// De lijst met schermen en formulieren die meetellen (R-087, ADR-0054) staat in de API en in de werkplek. Een naam die de API niet kent, telt stil niet mee.
// Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.

describe('de lijst van de werkplek is die van de API', () => {
  const lees = (pad: string) => readFileSync(new URL(pad, import.meta.url), 'utf8');
  const api = lees('../../api/src/gebruik/domain/gebruik.ts');
  const namen = (tekst: string) => [...tekst.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');
  const schermenApi = new Map(
    [
      ...(/export const SCHERMEN = \{([\s\S]*?)\n\} as const/.exec(api)?.[1] ?? '').matchAll(
        / {2}(\w+): \[([^\]]*)\]/g,
      ),
    ].map((m) => [m[1] ?? '', namen(m[2] ?? '')]),
  );

  it('dezelfde rollen', () => {
    expect([...schermenApi.keys()]).toEqual(TELROLLEN);
  });

  it('elk scherm van een rol uit een team staat er, en geen ander', () => {
    const app = [...lees('./App.tsx').matchAll(/ scherm\(\s*'([^']+)',\s*(?:null|'(\w+)')/g)];
    expect(app.length).toBeGreaterThan(50);
    // Een ander startscherm dan dat van de Wmo-consulent telt onder het pad in de kop.
    const hier = app
      .filter(([, pad, rol]) => (rol === undefined || TELROLLEN.includes(rol)) && (pad !== '/' || rol === 'consulent'))
      .map(([, pad]) => pad);
    // Een scherm voor twee rollen telt bij één ervan.
    expect([...schermenApi.values()].flat().sort()).toEqual([...new Set(hier)].sort());
  });

  it('elk scherm en elk formulier heeft een naam voor de beheerder', () => {
    expect(Object.keys(SCHERMNAAM).sort()).toEqual([...schermenApi.values()].flat().sort());
    expect(Object.keys(FORMULIERNAAM)).toEqual(Object.keys(FORMULIEREN));
  });

  it('dezelfde formulieren met dezelfde onderdelen', () => {
    const blok = /export const FORMULIEREN = \{([\s\S]*?)\n\} as const/.exec(api)?.[1] ?? '';
    const vanApi = [...blok.matchAll(/^ {2}'?([\w ]+?)'?: \{\n[\s\S]*?onderdelen: \[([^\]]*)\]/gm)].map((m) => [
      m[1],
      namen(m[2] ?? '').sort(),
    ]);
    const hier = Object.entries(FORMULIEREN).map(([naam, f]) => [naam, [...new Set(Object.values(f.velden))].sort()]);
    expect(Object.fromEntries(hier)).toEqual(Object.fromEntries(vanApi));
  });

  it('elk formulier in de werkplek telt mee, of staat hier met de reden', () => {
    const TELT_NIET: Readonly<Record<string, readonly string[]>> = {
      'een scherm van de beheerder of de goedkeurder': [
        'Aanbodformulier',
        'BeheerBeleidScherm',
        'BeheerControlesScherm',
        'BeheerOndertekeningScherm',
        'BeheerScherm',
        'BeheerSignaalgrenzenScherm',
        'BeheerTeamScherm',
        'BeheerVerdeelregelScherm',
        'BeheerWijkenScherm',
        'Controlevoorstel',
        'GoedkeurenScherm',
      ],
      'een scherm van een rol die niet in een team zit': [
        'BesluitenScherm',
        'BijstandBetaalhandeling',
        'BijstandVaststellenScherm',
        'BijstandbetaalstopScherm',
        'JeugdVaststellenScherm',
      ],
      'een handeling van een paar velden, die je in één keer doet': [
        'AfwezigheidScherm',
        'BijstandDossierZoeken',
        'BijstandNakomendeStukken',
        'BijstandOpTijd',
        'BijstandRaadsbesluit',
        'BijstandStukken',
        'BijstandUitzonderen',
        'BijstandVervolgfeit',
        'BijstandVerzenddagVerbeteren',
        'BijstandbetalingScherm',
        'BijstandvernietigingslijstScherm',
        'BijstandvervolgScherm',
        'DubbeleBeoordelen',
        'HerverdeelFormulier',
        'Intrekformulier',
        'JeugdAfronden',
        'JeugdGezag',
        'JeugdToewijzing',
        'JeugdWoonplaats',
        'OverdragenScherm',
        'PapierenAanvragerZoeken',
        'TakenScherm',
        'Verzendingformulier',
        'ZaakUitzonderen',
        'Zaakeindeformulieren',
      ],
    };
    const zonder = readdirSync(new URL('.', import.meta.url))
      .filter((bestand) => bestand.endsWith('.tsx') && !bestand.endsWith('.test.tsx'))
      .filter((bestand) => /<form\b(?!\s+\{\.\.\.telt\()/.test(lees(`./${bestand}`)))
      .map((bestand) => bestand.replace('.tsx', ''));
    expect(zonder.sort()).toEqual(Object.values(TELT_NIET).flat().sort());
  });
});
