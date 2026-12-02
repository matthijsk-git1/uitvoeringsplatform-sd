import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../domain/koppelen.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from './gesimuleerde-brp.js';
import { ONBEKEND_BSN, TESTINWONERS } from './testinwoners.js';

// De tabel met testinwoners is de ene plek voor hun gegevens (plan-testgegevens-brp-v.md, stap B1). De realms noemen
// dezelfde accounts en nummers, maar zijn JSON en kunnen de tabel niet lezen; deze test houdt ze gelijk.

interface Realm {
  realm: string;
  users?: { username: string; realmRoles?: string[]; attributes?: { bsn?: string[] } }[];
}

const map = new URL('../../../../../infra/keycloak/realms/', import.meta.url);
const realms = readdirSync(map)
  .filter((naam) => naam.endsWith('.json'))
  .map((naam) => JSON.parse(readFileSync(new URL(naam, map), 'utf8')) as Realm);

const opAccount = <T extends { account: string }>(lijst: T[]): T[] =>
  [...lijst].sort((a, b) => a.account.localeCompare(b.account));

/** De elfproef van een BSN: negen cijfers, gewogen met 9 tot en met 2 en -1. */
const haaltElfproef = (bsn: string): boolean =>
  [...bsn].reduce((som, cijfer, i) => som + Number(cijfer) * (i === 8 ? -1 : 9 - i), 0) % 11 === 0;

const inwoners = Object.entries(TESTINWONERS);
const gemeenten = [...new Set(inwoners.map(([, inwoner]) => inwoner.gemeente))];

describe('testinwoners', () => {
  it('de realms noemen precies de testinwoners uit de tabel, in dezelfde gemeente en met hetzelfde BSN', () => {
    const uitDeRealms = realms.flatMap((realm) =>
      (realm.users ?? [])
        .filter((gebruiker) => gebruiker.realmRoles?.includes('inwoner'))
        .map((gebruiker) => ({
          account: gebruiker.username,
          gemeente: realm.realm,
          bsn: gebruiker.attributes?.bsn,
        })),
    );
    const uitDeTabel = inwoners.map(([account, inwoner]) => ({
      account,
      gemeente: inwoner.gemeente,
      bsn: [inwoner.bsn],
    }));

    expect(opAccount(uitDeRealms)).toEqual(opAccount(uitDeTabel));
  });

  it('geen twee testinwoners delen een BSN, en het onbekende BSN is van niemand', () => {
    const nummers = inwoners.map(([, inwoner]) => inwoner.bsn);

    expect(new Set(nummers).size).toBe(nummers.length);
    expect(nummers).not.toContain(ONBEKEND_BSN);
  });

  // [A] bij V11, tot stap B2: synthetische nummers halen de elfproef niet en kunnen dus geen uitgegeven BSN zijn.
  it('elk nummer heeft negen cijfers en haalt de elfproef niet', () => {
    for (const bsn of [...inwoners.map(([, inwoner]) => inwoner.bsn), ONBEKEND_BSN]) {
      expect(bsn).toMatch(/^\d{9}$/);
      expect(haaltElfproef(bsn)).toBe(false);
    }
  });

  it('de gesimuleerde BRP kent elke testinwoner in de eigen gemeente, en in geen andere', async () => {
    const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);

    for (const [, { gemeente, bsn, ...persoon }] of inwoners) {
      for (const andere of gemeenten) {
        const gevonden = await brp.bevraag(parseGemeente(andere, gemeenten), parseBsn(bsn));
        expect(gevonden).toEqual(andere === gemeente ? persoon : undefined);
      }
    }
  });

  it('de gesimuleerde BRP kent het onbekende BSN in geen gemeente', async () => {
    const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);

    for (const gemeente of gemeenten) {
      expect(await brp.bevraag(parseGemeente(gemeente, gemeenten), parseBsn(ONBEKEND_BSN))).toBeUndefined();
    }
  });
});
