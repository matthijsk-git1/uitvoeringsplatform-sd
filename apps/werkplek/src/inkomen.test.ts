// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ANTWOORDEN,
  MAX_HERKOMST,
  MAX_TOELICHTING,
  RAADSBESLUITSIGNALEN,
  REKENPARAMETERS,
  TOEVOEGINGSOORTEN,
  VRAGEN,
} from './bff/bijstandsbeoordeling';
import {
  AFWIJZINGSGRONDEN,
  BEKENDMAKINGSKANALEN,
  BESLUITDELEN,
  MAX_AFWIJKREDEN,
  MAX_MOTIVERING,
  MAX_TERUGSTUURREDEN,
  VOORSTELREDENEN,
} from './bff/bijstandsbesluit';
import { MAX_AFHANDELTOELICHTING, SYSTEEMSTANDEN, VERGELIJKUITKOMSTEN, WEIGERREDENEN } from './bff/bijstandsbetaling';
import { DOSSIERPUNTEN } from './bff/bijstandsdossier';
import { VERNIETIGSTANDEN } from './bff/bijstandsvernietiging';
import { REKENINGVERVOLGEN } from './bff/bijstandsrekening';
import { VERVOLGBELETTEN } from './bff/bijstandsvervolgbesluit';
import { INTREKKINGSREDENEN, MAX_STUK, TERUGBETALERS, VERVOLGTAAKSOORTEN } from './bff/bijstandsvervolg';
import {
  AANVULSTANDEN,
  AANVRAAGWEGEN,
  AANVULSTUKKEN,
  BESLUITSTANDEN,
  BIJSTAND_WACHT_OP,
  BIJSTANDSSTANDEN,
  DOCUMENTSOORTEN,
  LEEFVORMEN,
  REDENEN_BUITEN_DE_ROUTE,
  STUKKEN_NA_BESLUIT,
} from './bff/inkomen';
import { MAX_KANTOOR, PAPIERWEGEN } from './bff/papierenaanvraag';

// De vaste waarden van de werkplek zijn die van de API (ADR-0028). Als tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const domein = (bestand: string) =>
  readFileSync(new URL(`../../api/src/inkomen/domain/${bestand}.ts`, import.meta.url), 'utf8');

/** De waarden tussen aanhalingstekens in `export const <naam> = [...]` of `export type <naam> = ...;`. */
const waarden = (bestand: string, naam: string): string[] =>
  [
    ...(new RegExp(`export (?:const|type) ${naam}\\s*=([^;]*);`).exec(domein(bestand))?.[1] ?? '').matchAll(
      /'([^']*)'/g,
    ),
  ].map((m) => m[1] ?? '');

describe('de vaste waarden van bijzondere bijstand', () => {
  it.each([
    ['toewijzen', 'Inkomensstand', BIJSTANDSSTANDEN],
    ['wacht-op', 'WACHT_OP', BIJSTAND_WACHT_OP],
    ['route', 'REDENEN_BUITEN_DE_ROUTE', REDENEN_BUITEN_DE_ROUTE],
    ['route', 'LEEFVORMEN', LEEFVORMEN],
    ['papieren-aanvraag', 'AANVRAAGWEGEN', AANVRAAGWEGEN],
    ['papieren-aanvraag', 'PAPIERWEGEN', PAPIERWEGEN],
    ['document', 'INKOMENSDOCUMENTSOORTEN', DOCUMENTSOORTEN],
    ['document', 'AANVULSTUKKEN', AANVULSTUKKEN],
    ['document', 'STUKKEN_NA_BESLUIT', STUKKEN_NA_BESLUIT],
    ['aanvulling', 'Aanvulstand', AANVULSTANDEN],
    ['beoordeling', 'VRAGEN', VRAGEN],
    ['beoordeling', 'ANTWOORDEN', ANTWOORDEN],
    ['raadsbesluit', 'TOEVOEGINGSOORTEN', TOEVOEGINGSOORTEN],
    ['raadsbesluit', 'Raadsbesluitsignaal', RAADSBESLUITSIGNALEN],
    ['inkomensbesluit', 'AFWIJZINGSGRONDEN', AFWIJZINGSGRONDEN],
    ['inkomensbesluit', 'BESLUITSTANDEN', BESLUITSTANDEN],
    ['inkomensbesluit', 'Besluitdeel', BESLUITDELEN],
    ['inkomensbesluit', 'Voorstelreden', VOORSTELREDENEN],
    ['bekendmaking', 'BEKENDMAKINGSKANALEN', BEKENDMAKINGSKANALEN],
    ['inkomensfeit', 'TERUGBETALERS', TERUGBETALERS],
    ['inkomensfeit', 'INTREKKINGSREDENEN', INTREKKINGSREDENEN],
    ['vervolg', 'VERVOLGTAAKSOORTEN', VERVOLGTAAKSOORTEN],
    ['vervolgbesluit', 'Vervolgbelet', VERVOLGBELETTEN],
    ['dossier', 'DOSSIERPUNTEN', DOSSIERPUNTEN],
    ['vernietigingslijst', 'StandOpDeLijst', VERNIETIGSTANDEN],
    ['betaling', 'Rekeningvervolg', REKENINGVERVOLGEN],
    ['betaling', 'SYSTEEMSTANDEN', SYSTEEMSTANDEN],
    ['betaling', 'VERGELIJKUITKOMSTEN', VERGELIJKUITKOMSTEN],
    ['betaling', 'WEIGERREDENEN', WEIGERREDENEN],
  ])('%s: %s', (bestand, naam, keuzes) => {
    expect([...keuzes]).toEqual(waarden(bestand, naam));
  });

  it('de parameters van de berekening: alle, behalve de aanvraagtermijn', () => {
    const tabel = /export const PARAMETERS = \{([\s\S]*?)\n\} as const/.exec(domein('parameters'))?.[1] ?? '';
    const namen = [...tabel.matchAll(/^ {2}(?:'([^']+)'|(\w+)): \{/gm)].map((m) => m[1] ?? m[2]);
    expect([...REKENPARAMETERS, 'aanvraagtermijn']).toEqual(namen);
  });

  it.each([
    ['beoordeling', 'MAX_TOELICHTING', MAX_TOELICHTING],
    ['bijstandsberekening', 'MAX_HERKOMST', MAX_HERKOMST],
    ['inkomensbesluit', 'MAX_MOTIVERING', MAX_MOTIVERING],
    ['inkomensbesluit', 'MAX_AFWIJKREDEN', MAX_AFWIJKREDEN],
    ['inkomensbesluit', 'MAX_TERUGSTUURREDEN', MAX_TERUGSTUURREDEN],
    ['papieren-aanvraag', 'MAX_KANTOOR', MAX_KANTOOR],
    ['vervolg', 'MAX_TOELICHTING', MAX_AFHANDELTOELICHTING],
    ['inkomensfeit', 'MAX_STUK', MAX_STUK],
  ])('%s: %s', (bestand, naam, grens) => {
    expect(domein(bestand).replace(/(?<=\d)_(?=\d)/g, '')).toContain(`export const ${naam} = ${grens};`);
  });
});
