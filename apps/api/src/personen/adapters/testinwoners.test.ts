import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import {
  synthetischNummer,
  TESTBSN_A,
  TESTBSN_ANDERE_GEMEENTE,
  TESTBSN_B,
  TESTBSN_ZONDER_PERSOON,
  TESTNUMMER_ZONDER_ELFPROEF,
  VRIJE_TESTNUMMERS,
  vrijeTestnummers,
  willekeurigTestnummer,
} from '../../testhulp/bsn.testhulp.js';
import { haaltElfproef, parseBsn } from '../domain/koppelen.js';
import { alsBrpPersoon, GesimuleerdeBrp, SYNTHETISCHE_BRP } from './gesimuleerde-brp.js';
import {
  GEMEENTECODES,
  NAAMGENOTEN,
  ONBEKEND_BSN,
  type Testinwoner,
  TESTINWONERS,
  TESTKINDEREN,
  TESTSET,
} from './testinwoners.js';

// De tabel met testinwoners is de ene plek voor hun gegevens (plan-testgegevens-brp-v.md, stap B1 en B2). De realms
// noemen dezelfde accounts en nummers, maar zijn JSON en kunnen de tabel niet lezen; deze test houdt ze gelijk.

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

const inwoners = Object.entries(TESTINWONERS);
const gemeenten = Object.keys(GEMEENTECODES);
const codes: Readonly<Record<string, string>> = GEMEENTECODES;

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

  it('geen twee testinwoners delen een BSN of een persoonslijst, en het onbekende BSN is van niemand', () => {
    const nummers = inwoners.map(([, inwoner]) => inwoner.bsn);
    const lijsten = inwoners.map(([, inwoner]) => inwoner.persoonslijst);

    expect(new Set(nummers).size).toBe(nummers.length);
    expect(new Set(lijsten).size).toBe(lijsten.length);
    expect(nummers).not.toContain(ONBEKEND_BSN);
  });

  // Keuze 1 en 2 van het plan: elke testinwoner is een hele persoon uit de testset van RvIG (B-030), met een BSN dat
  // ook in de lijst met gereserveerde testnummers staat (B-031). Die lijst zelf staat niet in de repo; wat hier te
  // toetsen is: de elfproef, de reeks waarin onze nummers liggen (9999), en de herkomst per persoon.
  it('elke testinwoner heeft een herkomst in de testset en een BSN dat de elfproef haalt, uit de reeks 9999', () => {
    expect(TESTSET).toEqual({ bron: 'B-030', versie: '2026-11-01' });
    for (const [account, inwoner] of inwoners) {
      expect(inwoner.persoonslijst, account).toMatch(/^Lg\d\d_\d+$/);
      expect(inwoner.bsn, account).toMatch(/^9999\d{5}$/);
      expect(haaltElfproef(inwoner.bsn), account).toBe(true);
      expect(inwoner.geboortedatum, account).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  // ADR-0025, aanvulling 2026-12-12: de losse delen voor het ketenbericht (R-031) zeggen hetzelfde als wat we tonen.
  it('de losse delen van naam en huisnummer vormen samen de achternaam en het huisnummer zoals getoond', () => {
    const personen: readonly Testinwoner[] = [
      ...Object.values(TESTINWONERS),
      ...Object.values(NAAMGENOTEN),
      ...Object.values(TESTKINDEREN),
    ];
    for (const persoon of personen) {
      const lijst = persoon.persoonslijst;
      expect([persoon.voorvoegsel, persoon.geslachtsnaam].filter(Boolean).join(' '), lijst).toBe(persoon.achternaam);
      expect(`${persoon.huisnummerGetal}${persoon.huisletter ?? ''}`, lijst).toBe(persoon.huisnummer);
      expect(persoon.huisletter ?? 'A', lijst).toMatch(/^[A-Za-z]$/);
      expect(['man', 'vrouw', 'onbekend'], lijst).toContain(persoon.geslacht);
    }
    expect(alsBrpPersoon(TESTINWONERS.kees)).toMatchObject({
      voorvoegsel: 'de',
      geslachtsnaam: 'Hoop',
      geslacht: 'man',
    });
    expect(alsBrpPersoon(TESTINWONERS.marieke)).toMatchObject({ huisnummerGetal: 219, huisletter: 'B' });
    expect(alsBrpPersoon(TESTINWONERS.marieke)).not.toHaveProperty('voorvoegsel');
    expect(alsBrpPersoon(TESTINWONERS.kees)).not.toHaveProperty('huisletter');
  });

  // Keuze 4: een vaste gemeentecode per gemeente; een testinwoner staat in de testset ingeschreven onder de code van
  // de gemeente waar hij inlogt (ADR-0025, aanvulling 2026-12-02).
  it('elke testinwoner staat in de testset ingeschreven onder de gemeentecode van zijn gemeente', () => {
    expect(GEMEENTECODES).toEqual({ vlietdorp: '0518', heuvelstad: '0363' });
    for (const [account, inwoner] of inwoners) {
      expect(inwoner.gemeentecode, account).toBe(codes[inwoner.gemeente]);
    }
  });

  // Het account is de voornaam van de testpersoon (keuze 3); de drivers leiden het account af van de naam in de
  // specificatie ("Kees" wordt `kees`).
  it('elk account is de voornaam van de testpersoon, in kleine letters', () => {
    for (const [account, inwoner] of inwoners) {
      expect(account).toBe(inwoner.voornamen.toLowerCase());
    }
  });

  // R-039 (docs/context/jeugd/regels.md): een kind logt niet in en staat dus niet in de realm, maar is wel een hele
  // persoon uit de testset, met een eigen nummer.
  it('een testkind heeft geen account, en een eigen BSN en persoonslijst uit de testset', () => {
    const kinderen: readonly [string, Testinwoner][] = Object.entries(TESTKINDEREN);
    const accounts = realms.flatMap((realm) => (realm.users ?? []).map((gebruiker) => gebruiker.username));
    for (const [naam, kind] of kinderen) {
      expect(accounts, naam).not.toContain(naam);
      expect(kind.persoonslijst, naam).toMatch(/^Lg\d\d_\d+$/);
      expect(kind.bsn, naam).toMatch(/^9999\d{5}$/);
      expect(haaltElfproef(kind.bsn), naam).toBe(true);
      expect(kind.gemeentecode, naam).toBe(codes[kind.gemeente]);
      expect(inwoners.map(([, inwoner]) => inwoner.bsn)).not.toContain(kind.bsn);
    }
  });

  // Stap B3: `parseBsn` toetst de elfproef, dus ook een verzonnen persoon heeft een nummer dat haar haalt. Dat zijn
  // gereserveerde testnummers van RvIG zonder persoon (B-031): de vaste nummers uit de reeks 0000 onder de vrije
  // reeks, en het onbekende BSN uit de reeks 9999. Ze horen bij geen testinwoner: een nummer uit de testset staat
  // alleen bij de persoon uit de testset (keuze 2). De lijst van RvIG staat niet in de repo; de telling staat in het
  // bronregister.
  const vast = [TESTBSN_ANDERE_GEMEENTE, TESTBSN_ZONDER_PERSOON];

  it('de vaste nummers van verzonnen personen halen de elfproef, liggen onder de vrije reeks en zijn van geen testinwoner', () => {
    const nummers = inwoners.map(([, inwoner]) => inwoner.bsn);

    expect(new Set(vast).size).toBe(vast.length);
    for (const bsn of vast) {
      expect(bsn).toMatch(/^00000\d{4}$/);
      expect(Number(bsn)).toBeGreaterThanOrEqual(12);
      expect(Number(bsn)).toBeLessThan(VRIJE_TESTNUMMERS.van);
      expect(haaltElfproef(bsn)).toBe(true);
      expect(nummers).not.toContain(bsn);
    }
  });

  it('het onbekende BSN haalt de elfproef, ligt in de reeks 9999 en is van geen testinwoner of verzonnen persoon', () => {
    expect(ONBEKEND_BSN).toMatch(/^9999\d{5}$/);
    expect(haaltElfproef(ONBEKEND_BSN)).toBe(true);
    expect([...inwoners.map(([, inwoner]) => inwoner.bsn), ...vast]).not.toContain(ONBEKEND_BSN);
  });

  it('een willekeurig testnummer haalt de elfproef en ligt in de vrije reeks, naast de vaste nummers', () => {
    for (let i = 0; i < 500; i += 1) {
      const nummer = willekeurigTestnummer();
      expect(nummer).toMatch(/^\d{9}$/);
      expect(haaltElfproef(nummer)).toBe(true);
      expect(Number(nummer)).toBeGreaterThanOrEqual(VRIJE_TESTNUMMERS.van);
      expect(Number(nummer)).toBeLessThanOrEqual(VRIJE_TESTNUMMERS.tot);
    }
    // Onder de nummers uit de testset in deze reeks: het laagste daarvan is 000007390 (geteld op 2026-12-02).
    expect(VRIJE_TESTNUMMERS.tot).toBeLessThan(7390);
  });

  it('de vrije testnummers: elk nummer in de vrije reeks dat de elfproef haalt, oplopend, 363 stuks', () => {
    const reeks = vrijeTestnummers();

    expect(reeks).toHaveLength(363);
    expect([...reeks].sort()).toEqual(reeks);
    for (const nummer of reeks) {
      expect(haaltElfproef(nummer)).toBe(true);
      expect(Number(nummer)).toBeGreaterThanOrEqual(VRIJE_TESTNUMMERS.van);
      expect(Number(nummer)).toBeLessThanOrEqual(VRIJE_TESTNUMMERS.tot);
    }
    for (let i = 0; i < 100; i += 1) expect(reeks).toContain(willekeurigTestnummer());
  });

  it('een synthetisch nummer en het nummer voor een foutsituatie halen de elfproef niet', () => {
    expect(TESTNUMMER_ZONDER_ELFPROEF).toMatch(/^\d{9}$/);
    expect(haaltElfproef(TESTNUMMER_ZONDER_ELFPROEF)).toBe(false);
    for (let i = 0; i < 500; i += 1) {
      const nummer = synthetischNummer();
      expect(nummer).toMatch(/^\d{9}$/);
      expect(haaltElfproef(nummer)).toBe(false);
    }
  });

  it('de gesimuleerde BRP kent elke testinwoner in de eigen gemeente, en in geen andere', async () => {
    const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);

    for (const [, inwoner] of inwoners) {
      for (const andere of gemeenten) {
        const gevonden = await brp.bevraag(parseGemeente(andere, gemeenten), parseBsn(inwoner.bsn));
        expect(gevonden).toEqual(andere === inwoner.gemeente ? alsBrpPersoon(inwoner) : undefined);
      }
    }
  });

  it('de gesimuleerde BRP geeft naam, geslacht, geboortedatum en adres, en niet de herkomst of het BSN', () => {
    expect(Object.keys(alsBrpPersoon(TESTINWONERS.kees)).sort()).toEqual(
      [
        'achternaam',
        'geboortedatum',
        'geslacht',
        'geslachtsnaam',
        'huisnummer',
        'huisnummerGetal',
        'postcode',
        'straat',
        'voornamen',
        'voorvoegsel',
        'woonplaats',
      ].sort(),
    );
  });

  // Stap B4: de golden cases gebruiken personen uit de testset. `BSN-A` en `BSN-B` zijn Kees en Marieke; GC-021 en
  // GC-022 gebruiken een paar met dezelfde naam en geboortedatum.
  it("BSN-A en BSN-B zijn de BSN's van Kees en Marieke", () => {
    expect([TESTBSN_A, TESTBSN_B]).toEqual([TESTINWONERS.kees.bsn, TESTINWONERS.marieke.bsn]);
  });

  it('de naamgenoten: dezelfde voornaam, geslachtsnaam en geboortedatum, een eigen BSN en adres, zonder account', async () => {
    const { paula, naamgenoot } = NAAMGENOTEN;
    const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);

    expect([naamgenoot.voornamen, naamgenoot.achternaam, naamgenoot.geboortedatum]).toEqual([
      paula.voornamen,
      paula.achternaam,
      paula.geboortedatum,
    ]);
    expect(naamgenoot.bsn).not.toBe(paula.bsn);
    expect([naamgenoot.postcode, naamgenoot.huisnummer]).not.toEqual([paula.postcode, paula.huisnummer]);
    for (const persoon of [paula, naamgenoot]) {
      expect(persoon.bsn).toMatch(/^9999\d{5}$/);
      expect(haaltElfproef(persoon.bsn)).toBe(true);
      expect(persoon.gemeentecode).toBe(codes[persoon.gemeente]);
      expect(inwoners.map(([, inwoner]) => inwoner.bsn)).not.toContain(persoon.bsn);
      expect(await brp.bevraag(parseGemeente(persoon.gemeente, gemeenten), parseBsn(persoon.bsn))).toEqual(
        alsBrpPersoon(persoon),
      );
    }
  });

  it('de gesimuleerde BRP kent het onbekende BSN in geen gemeente', async () => {
    const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);

    for (const gemeente of gemeenten) {
      expect(await brp.bevraag(parseGemeente(gemeente, gemeenten), parseBsn(ONBEKEND_BSN))).toBeUndefined();
    }
  });
});
