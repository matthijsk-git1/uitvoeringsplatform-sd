// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bijstandsfout, bijstandsstand } from './bijstandeisen';

// Elke reden waarmee de API iets bij een aanvraag voor bijzondere bijstand weigert, heeft hier een tekst (ADR-0028). Als tekst gelezen, niet geïmporteerd:
// de werkplek hangt niet aan de code van de API.
const bronnen = [
  'inkomen/domain',
  'inkomen/application',
  'kalender/domain',
  'archief/domain',
  'documentinhoud/domain',
].flatMap((map) => {
  const adres = new URL(`../../api/src/${map}/`, import.meta.url);
  return readdirSync(adres)
    .filter((b) => b.endsWith('.ts') && !b.endsWith('.test.ts'))
    .map((b) => readFileSync(new URL(b, adres), 'utf8'));
});

/** De tekst na `export type <naam> =`; een type dat verderop begint, hoort er niet bij. */
function typetekst(naam: string): string {
  const gevonden = bronnen.flatMap(
    (b) => new RegExp(`export type ${naam} =([\\s\\S]*?);\\n\\n`).exec(`${b}\n\n`)?.[1] ?? [],
  );
  expect(gevonden, `type ${naam}`).toHaveLength(1);
  return gevonden[0] ?? '';
}

/** De waarden van een unie, met die van de types waarnaar ze verwijst. */
const redenen = (naam: string): string[] => {
  const tekst = typetekst(naam);
  return [
    ...[...tekst.matchAll(/'([^']*)'/g)].map((m) => m[1] ?? ''),
    ...[...tekst.matchAll(/\| ([A-Z]\w+)(?=\s|$)/g)].flatMap((m) => redenen(m[1] ?? '')),
  ];
};

/** `soort` van elke uitkomst waarbij er niet gerekend is. */
const nietTeBerekenen = [
  ...new Set(
    bronnen
      .flatMap((b) => [...b.matchAll(/readonly soort: '([^']*)'/g)].map((m) => m[1] ?? ''))
      .filter((s) => /ontbreken$|te hoog$|^geen rekenregels$|^vermogen opnieuw|^andere draagkrachtperiode$/.test(s)),
  ),
];

describe('elke reden van de API heeft een tekst', () => {
  it('ongeldige invoer (422), met het veld waar ze bij hoort', () => {
    const alle = redenen('Invoerreden');
    expect(alle).toEqual(expect.arrayContaining(['bekend op in de toekomst', 'stuk dubbel', 'geen kenmerk']));
    expect(alle.filter((r) => bijstandsfout(r) === undefined)).toEqual([]);
  });

  it('past niet bij de stand (409)', () => {
    expect(nietTeBerekenen).toHaveLength(6);
    const alle = [...redenen('Standreden'), ...nietTeBerekenen].filter((r) => r !== 'soort');
    expect(alle).toContain('beoordeling veranderd');
    expect(alle.filter((r) => bijstandsstand(r) === undefined)).toEqual([]);
  });

  it('een reden die niemand kent, geeft niets terug, ook niet als ze op een ingebouwde naam lijkt', () => {
    expect([bijstandsfout('constructor'), bijstandsstand('toString')]).toEqual([undefined, undefined]);
  });
});
