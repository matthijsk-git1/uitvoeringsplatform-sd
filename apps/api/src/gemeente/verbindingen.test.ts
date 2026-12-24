import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VERBINDINGEN_PER_POOL } from './gemeente-databases.js';

// De begroting van de verbindingen met postgres (AUD-049). Elke pool opent er hoogstens `VERBINDINGEN_PER_POOL`, per gemeente en per
// rol. Past de som niet binnen `max_connections`, dan krijgt bij drukte een willekeurige gemeente geen verbinding meer.

const wortel = new URL('../../../../', import.meta.url).pathname;
const lees = (pad: string) => readFileSync(join(wortel, pad), 'utf8');

/** De standaard van postgres; `infra/` stelt niets anders in. */
const MAX_CONNECTIONS = 100;
/** Houdt postgres zelf vrij voor de beheerrol (`superuser_reserved_connections`). */
const VOOR_BEHEER = 3;

/** Een beheercommando of de migratie: één gemeente tegelijk, en hoogstens één naast een uitrol. */
const LOS = 1;

const platform = 'infra/k8s/base/platform';
const gemeenten = /GEMEENTEN=([a-z0-9_,]+)/.exec(lees(`${platform}/kustomization.yaml`))![1]!.split(',').length;

/** Per deployment het aantal pools per gemeente: één per geheim met een databasewachtwoord, want elke rol heeft een eigen pool. */
const processen = readdirSync(join(wortel, platform))
  .filter((bestand) => lees(`${platform}/${bestand}`).includes('kind: Deployment'))
  .map((bestand) => ({ bestand, pools: lees(`${platform}/${bestand}`).match(/name: database-/g)?.length ?? 0 }))
  .filter(({ pools }) => pools > 0)
  .sort((een, ander) => een.bestand.localeCompare(ander.bestand));

describe('de verbindingen met postgres', () => {
  it('gaat over elk proces met een databasewachtwoord', () => {
    expect(processen).toEqual([
      { bestand: 'api.yaml', pools: 2 }, // de app-rol en de rol teambeheer (ADR-0035)
      { bestand: 'kennisgever.yaml', pools: 1 },
      { bestand: 'ketenverzender.yaml', pools: 1 },
    ]);
  });

  it('gaat uit van de standaard van postgres', () => {
    expect(lees('infra/k8s/base/basis/postgres.yaml')).not.toContain('max_connections');
    expect(lees('infra/compose/docker-compose.yml')).not.toContain('max_connections');
  });

  it('past binnen max_connections, ook tijdens een uitrol', () => {
    // Bij een uitrol draait van elk deployment de oude en de nieuwe pod even naast elkaar.
    const perGemeente = processen.reduce((som, { bestand, pools }) => {
      const replicas = Number(/^ {2}replicas: (\d+)$/m.exec(lees(`${platform}/${bestand}`))![1]);
      return som + pools * (replicas + 1);
    }, 0);
    const nodig = (gemeenten * perGemeente + LOS) * VERBINDINGEN_PER_POOL;
    expect(nodig).toBeLessThanOrEqual(MAX_CONNECTIONS - VOOR_BEHEER);
  });
});
