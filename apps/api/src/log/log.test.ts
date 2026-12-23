import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { synthetischNummer } from '../testhulp/bsn.testhulp.js';
import { GEEN_GEMEENTE, gemeenteVanDatabase, Log, logregel, soortVan } from './log.js';

// Synthetisch adres en nummer; ze mogen nooit in de log komen (security.md, ADR-0003).
const ADRES = 'test-inwoner@voorbeeld.example';
const BSN = synthetischNummer();

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);

class SmtpFout extends Error {
  readonly code = 'EENVELOPE';
  constructor() {
    super(`Can't send mail - all recipients were rejected: 550 ${ADRES}`);
    this.name = 'SmtpFout';
  }
}

/** Een Log die de regels per niveau bewaart in plaats van ze te schrijven. */
function opgevangen() {
  const regels: { niveau: string; regel: string }[] = [];
  const logboek = new Log({
    info: (regel) => regels.push({ niveau: 'info', regel }),
    waarschuwing: (regel) => regels.push({ niveau: 'waarschuwing', regel }),
    fout: (regel) => regels.push({ niveau: 'fout', regel }),
  });
  return { regels, logboek };
}

describe('een logregel draagt altijd de gemeente (ADR-0003)', () => {
  it('begint met de gemeente', () => {
    expect(logregel(vlietdorp, 'al bijgewerkt')).toBe('vlietdorp: al bijgewerkt');
  });

  it('buiten een gemeente: expliciet "-", geen lege plek', () => {
    expect(GEEN_GEMEENTE).toBe('-');
    expect(logregel(GEEN_GEMEENTE, 'kennisgever: gestopt')).toBe('-: kennisgever: gestopt');
  });

  it('een gewone tekst is geen gemeente: het type weigert hem (bewaakt door pnpm typecheck)', () => {
    const { logboek, regels } = opgevangen();
    // @ts-expect-error een string is geen GemeenteId; zo komt er nooit een willekeurige gemeente in de log.
    logboek.info('vlietdorp', 'tekst');
    // @ts-expect-error de gemeente is verplicht: zonder gemeente geen regel.
    logboek.fout('verdelen mislukt', new Error('x'));
    // @ts-expect-error ook de losse functie eist de gemeente.
    logregel('tekst');
    expect(regels).toHaveLength(2);
  });

  it('per niveau naar de eigen uitgang', () => {
    const { regels, logboek } = opgevangen();

    logboek.info(vlietdorp, 'eerste ronde klaar');
    logboek.waarschuwing(vlietdorp, 'kennisgeving bij B-1 te laat');
    logboek.fout(vlietdorp, 'ronde mislukt', new SmtpFout());

    expect(regels).toEqual([
      { niveau: 'info', regel: 'vlietdorp: eerste ronde klaar' },
      { niveau: 'waarschuwing', regel: 'vlietdorp: kennisgeving bij B-1 te laat' },
      { niveau: 'fout', regel: 'vlietdorp: ronde mislukt: SmtpFout (EENVELOPE)' },
    ]);
  });
});

describe('van een fout alleen de naam en de code, nooit de melding (security.md)', () => {
  it('naam en code, niet de message', () => {
    const regel = logregel(vlietdorp, 'ronde mislukt', new SmtpFout());

    expect(regel).toBe('vlietdorp: ronde mislukt: SmtpFout (EENVELOPE)');
    expect(regel).not.toContain('@');
    expect(regel).not.toContain('recipients');
  });

  it('een fout zonder eigen code: de code van de oorzaak, en ook daarvan niet de melding', () => {
    const oorzaak = Object.assign(new Error(`connect ${ADRES}`), { code: 'ECONNREFUSED' });
    expect(soortVan(new Error('x', { cause: oorzaak }))).toBe('Error (ECONNREFUSED)');
    expect(soortVan(new Error('x', { cause: new Error(ADRES) }))).toBe('Error');
  });

  it('een databasefout met een waarde in de melding: alleen de naam en de SQLSTATE', () => {
    // Zo ziet een fout van pg eruit: de naam is `error`, de waarde staat in de melding.
    const fout = Object.assign(new Error(`duplicate key value violates unique constraint (bsn)=(${BSN})`), {
      name: 'error',
      code: '23505',
    });

    const regel = logregel(vlietdorp, 'verdelen van melding M-1 mislukt', fout);

    expect(regel).toBe('vlietdorp: verdelen van melding M-1 mislukt: error (23505)');
    expect(regel).not.toContain(BSN);
  });

  it('een Error zonder code: alleen de naam', () => {
    expect(logregel(vlietdorp, 'ronde mislukt', new TypeError(`ongeldig adres ${ADRES}`))).toBe(
      'vlietdorp: ronde mislukt: TypeError',
    );
  });

  it('een niet-Error: alleen de soort, ook als het een tekst met een adres is', () => {
    const regel = logregel(vlietdorp, 'ronde mislukt', `mislukt voor ${ADRES}`);

    expect(regel).toBe('vlietdorp: ronde mislukt: string');
    expect(regel).not.toContain('@');
  });

  it('een object met code en message: de code, niet de message', () => {
    expect(soortVan({ code: 'ECONNRESET', message: `verbinding voor ${ADRES}` })).toBe('object (ECONNRESET)');
  });

  it('een naam of code die geen naam of code is, komt er niet in', () => {
    const fout = Object.assign(new Error('x'), { name: ADRES, code: `fout ${ADRES}` });

    expect(soortVan(fout)).toBe('Error');
  });
});

describe('gemeenteVanDatabase: de gemeente voor de log van een migratie (#196 punt 2)', () => {
  it('haalt de gemeente uit de naam van de gemeentedatabase', () => {
    expect(logregel(gemeenteVanDatabase('gemeente_vlietdorp'), 'migratie 0018: 0 taken')).toBe(
      'vlietdorp: migratie 0018: 0 taken',
    );
    expect(gemeenteVanDatabase('gemeente_herstelproef_a1')).toBe('herstelproef_a1');
  });

  it('geeft "-" bij elke andere naam', () => {
    for (const naam of ['beheer', 'gemeente_', 'gemeente_Vliet', 'gemeente_1a', 'xgemeente_vlietdorp', '', undefined]) {
      expect(gemeenteVanDatabase(naam)).toBe(GEEN_GEMEENTE);
    }
  });
});
