import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DATABASEROLLEN, leesAlleRollen } from './configuratie.js';

// Eén lijst met databaserollen (ADR-0050). Het init-script en de scripts lezen het bestand; de code en de instellingen hieronder kunnen dat
// niet, en moeten er dus gelijk aan zijn. Vergeet iemand een nieuwe rol ergens, dan faalt dit.
const lees = (pad: string) => readFileSync(new URL(`../../../../${pad}`, import.meta.url), 'utf8');

const LIJST = lees('infra/compose/init/rollen-per-gemeente.txt').trimEnd().split('\n');
const GEMEENTEN = ['VLIETDORP', 'HEUVELSTAD'];

describe('de databaserollen per gemeente (ADR-0012, ADR-0050)', () => {
  it('de code kent dezelfde rollen als de lijst, elk één keer', () => {
    expect([...DATABASEROLLEN]).toEqual(LIJST);
    expect(new Set(LIJST).size).toBe(LIJST.length);
  });

  it.each(['.env.example', 'infra/compose/docker-compose.yml', 'scripts/ci/test-omgeving.sh'])(
    '%s heeft een wachtwoord voor elke rol van elke gemeente',
    (pad) => {
      const tekst = lees(pad);
      for (const rol of LIJST) {
        for (const gemeente of GEMEENTEN) {
          expect(tekst).toMatch(new RegExp(`^\\s*${rol.toUpperCase()}_${gemeente}_PASSWORD[=:]`, 'm'));
        }
      }
    },
  );

  it('postgres in het cluster krijgt de Secret van elke rol', () => {
    const postgres = lees('infra/k8s/base/basis/postgres.yaml');
    for (const rol of LIJST) {
      expect(postgres).toContain(`name: ${rol === 'app' ? 'database-gemeenten' : `database-${rol}`}\n`);
    }
  });
});

describe('leesAlleRollen', () => {
  const omgeving = {
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    GEMEENTEN: 'vlietdorp',
    ...Object.fromEntries(LIJST.map((rol) => [`${rol.toUpperCase()}_VLIETDORP_PASSWORD`, `geheim-${rol}`])),
  };

  it('geeft elke rol met de database en het wachtwoord', () => {
    expect(leesAlleRollen(omgeving)).toHaveLength(LIJST.length);
    expect(leesAlleRollen(omgeving)[0]).toEqual({
      gemeente: 'vlietdorp',
      database: 'gemeente_vlietdorp',
      gebruiker: 'app_vlietdorp',
      wachtwoord: 'geheim-app',
    });
  });

  it('weigert zonder het wachtwoord van een rol, en noemt alleen de variabele', () => {
    expect(() => leesAlleRollen({ ...omgeving, VERNIETIGER_VLIETDORP_PASSWORD: '' })).toThrow(
      'VERNIETIGER_VLIETDORP_PASSWORD',
    );
  });
});
