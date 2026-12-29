import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { ontbrekendeTests, type Verzoek } from './routecontrole.testhulp.js';
import { INTEGRATIETEST } from './routes-op-de-lijst.testhulp.js';

declare module 'vitest' {
  export interface ProvidedContext {
    /** De map waarin elk testbestand zijn verzoeken opschrijft. */
    verzoekenmap: string;
  }
}

/**
 * Om de hele testrun heen (globalSetup): na afloop de controle of elke route een test heeft. Alleen als alle bestanden en alle tests
 * draaiden en slaagden; een deel van de tests, een rode test of `--watch` zegt niets over de routes.
 */
export default function rondDeRun(project: TestProject): () => Promise<void> {
  const map = mkdtempSync(join(tmpdir(), 'verzoeken-'));
  project.provide('verzoekenmap', map);
  return async () => {
    try {
      const { vitest } = project;
      const gedraaid = vitest.state.getTestModules();
      const alles = (await project.globTestFiles()).testFiles.length;
      const deel = gedraaid.length < alles || vitest.config.testNamePattern !== undefined || vitest.config.watch;
      if (deel || !gedraaid.every((m) => m.ok())) return;

      const verzoeken = readdirSync(map).flatMap((naam) =>
        readFileSync(join(map, naam), 'utf8')
          .trimEnd()
          .split('\n')
          .map((regel) => JSON.parse(regel) as Verzoek),
      );
      // Pas hier laden: wie een deel van de tests draait, hoeft de hele app niet te laden.
      const { AppModule } = await import('../app.module.js');
      const { routesVan } = await import('./routes.testhulp.js');
      const fouten = ontbrekendeTests(routesVan(AppModule), verzoeken, INTEGRATIETEST, (bestand) =>
        existsSync(join(project.config.root, 'src', bestand)),
      );
      if (fouten.length > 0) {
        throw new Error(
          `Elke route van de API heeft een test over HTTP nodig (.claude/rules/testen.md):\n- ${fouten.join('\n- ')}`,
        );
      }
    } finally {
      rmSync(map, { recursive: true, force: true });
    }
  };
}
