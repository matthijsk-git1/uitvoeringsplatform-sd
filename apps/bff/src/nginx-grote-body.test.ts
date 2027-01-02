import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GROTE_ROUTES } from './app-instellingen.js';
import { GROTE_JSON_LIMIET } from './grote-json.js';

// Voor de BFF staat nginx, met een eigen grens op de body: 1 MB, behalve op de routes in zijn reguliere expressie (ADR-0030). Staat een route met een
// document daar niet in, dan krijgt de gebruiker in het cluster 413 terwijl lokaal alles werkt (LES-0042).

const sjabloon = readFileSync(new URL('../../../infra/images/werkplek/default.conf.template', import.meta.url), 'utf8');
const [, patroon = '(?!)'] = /location ~ (\S+) \{\s+client_max_body_size 7m;/.exec(sjabloon) ?? [];
const nginx = new RegExp(patroon);

const VOORBEELDEN = [
  '/api/meldingen/M-1/documenten',
  '/api/jeugd/aanvragen/JA-1/documenten',
  '/api/inkomen/aanvragen/IA-1/documenten',
  '/api/inkomen/papieren-aanvragen',
  '/api/portaal/meldingen/M-1/persoonlijk-plan',
  '/api/portaal/inkomen/aanvragen/IA-1/documenten',
];

describe('de grens van nginx op de body (ADR-0030)', () => {
  const groot = Object.values(GROTE_ROUTES)
    .flat()
    .filter(({ limiet }) => limiet === GROTE_JSON_LIMIET);

  it('elke route met een document heeft hieronder een voorbeeld', () => {
    for (const { pad } of groot) expect(VOORBEELDEN.some((v) => pad.test(v))).toBe(true);
  });

  it.each(VOORBEELDEN)('laat een document door op %s', (pad) => {
    expect(groot.some((r) => r.pad.test(pad))).toBe(true);
    expect(nginx.test(pad)).toBe(true);
  });

  it.each(['/api/ik', '/api/inkomen/aanvragen/IA-1', '/api/inkomen/papieren-aanvragen/formulier/2027-02-08'])(
    'houdt de gewone grens op %s',
    (pad) => {
      expect(nginx.test(pad)).toBe(false);
    },
  );
});
