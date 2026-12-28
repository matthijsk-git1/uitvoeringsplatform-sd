import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { VERBINDINGEN_PER_POOL, VERBINDINGEN_VOOR_INKOMEN } from './gemeente-databases.js';

// De begroting van de verbindingen met postgres (AUD-049). Elke pool opent er hoogstens `VERBINDINGEN_PER_POOL`, per gemeente en per
// rol; die van Inkomen is kleiner. Past de som niet binnen `max_connections`, dan krijgt bij drukte een willekeurige gemeente geen verbinding meer.

const wortel = new URL('../../../../', import.meta.url).pathname;
const lees = (pad: string) => readFileSync(join(wortel, pad), 'utf8');

/** Besloten op 2026-12-26 (ADR-0050, aanvulling). De standaard van postgres is 100. */
const MAX_CONNECTIONS = 200;
/** Houdt postgres zelf vrij voor de beheerrol (`superuser_reserved_connections`). */
const VOOR_BEHEER = 3;

/** Een beheercommando of de migratie: één gemeente tegelijk, en hoogstens één naast een uitrol. */
const LOS = 1;

/** Het nagebootste financiële systeem heeft één pool, op een eigen database (ADR-0049). Bij een uitrol draaien er twee pods. */
const FINANCIEEL_NAGEBOOTST = 2;

const platform = 'infra/k8s/base/platform';
const gemeenten = /GEMEENTEN=([a-z0-9_,]+)/.exec(lees(`${platform}/kustomization.yaml`))![1]!.split(',').length;

/**
 * Per deployment de pools per gemeente: één per geheim met een databasewachtwoord, want elke rol heeft een eigen pool. Met hoeveel verbindingen
 * die hoogstens opent.
 */
const processen = readdirSync(join(wortel, platform))
  .filter((bestand) => lees(`${platform}/${bestand}`).includes('kind: Deployment'))
  .map((bestand) => ({ bestand, pools: lees(`${platform}/${bestand}`).match(/name: database-[a-z]+/g) ?? [] }))
  .filter(({ pools }) => pools.length > 0)
  .map(({ bestand, pools }) => ({
    bestand,
    pools: Object.fromEntries(
      pools.map((geheim) => {
        const rol = geheim.replace('name: database-', '');
        return [rol, rol === 'inkomen' ? VERBINDINGEN_VOOR_INKOMEN : VERBINDINGEN_PER_POOL];
      }),
    ),
  }))
  .sort((een, ander) => een.bestand.localeCompare(ander.bestand));

describe('de verbindingen met postgres', () => {
  it('gaat over elk proces met een databasewachtwoord', () => {
    expect(processen).toEqual([
      // De app-rol, de rol teambeheer (ADR-0035) en de rol van Inkomen (ADR-0050).
      { bestand: 'api.yaml', pools: { gemeenten: 5, teambeheer: 5, inkomen: 3 } },
      { bestand: 'betaler.yaml', pools: { betaler: 5 } },
      { bestand: 'kennisgever.yaml', pools: { kennisgever: 5 } },
      { bestand: 'ketenverzender.yaml', pools: { ketenverzender: 5 } },
    ]);
  });

  it('geeft alleen Inkomen een kleinere pool', () => {
    const kleiner = readdirSync(join(wortel, 'apps/api/src'), { recursive: true, encoding: 'utf8' })
      .filter((pad) => pad.endsWith('.module.ts'))
      .filter((pad) => lees(`apps/api/src/${pad}`).includes('VERBINDINGEN_VOOR_INKOMEN)'));
    expect(kleiner).toEqual(['inkomen/inkomen.module.ts']);
  });

  it('is lokaal en in het cluster hetzelfde ingesteld', () => {
    for (const pad of ['infra/k8s/base/basis/postgres.yaml', 'infra/compose/docker-compose.yml'])
      expect(lees(pad).match(/max_connections=\d+/g), pad).toEqual([`max_connections=${MAX_CONNECTIONS}`]);
  });

  it('past binnen max_connections, ook tijdens een uitrol', () => {
    // Bij een uitrol draait van elk deployment de oude en de nieuwe pod even naast elkaar.
    const perGemeente = processen.reduce((som, { bestand, pools }) => {
      const replicas = Number(/^ {2}replicas: (\d+)$/m.exec(lees(`${platform}/${bestand}`))![1]);
      const verbindingen = Object.values(pools).reduce((een, ander) => een + ander, 0);
      return som + verbindingen * (replicas + 1);
    }, 0);
    const nodig = gemeenten * perGemeente + (LOS + FINANCIEEL_NAGEBOOTST) * VERBINDINGEN_PER_POOL;
    expect(nodig).toBeLessThanOrEqual(MAX_CONNECTIONS - VOOR_BEHEER);
  });
});
