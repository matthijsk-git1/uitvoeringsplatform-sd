import { describe, expect, it } from 'vitest';
import { leesRekeningnummer } from './rekeningnummer.js';

// R-060. De nummers zijn de voorbeelden uit het register (B-104), geen rekening van een inwoner.
describe('leesRekeningnummer', () => {
  it.each([
    ['het Nederlandse voorbeeld', 'NL91ABNA0417164300', 'NL91ABNA0417164300'],
    ['met spaties en kleine letters', ' nl91 abna 0417 1643 00 ', 'NL91ABNA0417164300'],
    ['een ander land mag ook (B-103 art. 9)', 'NO93 8601 1117 947', 'NO9386011117947'],
  ])('%s', (_, invoer, verwacht) => {
    expect(leesRekeningnummer(invoer)).toBe(verwacht);
  });

  it.each([
    ['een cijfer anders', 'NL91ABNA0417164301'],
    ['twee cijfers omgewisseld', 'NL91ABNA0471164300'],
    ['een cijfer te weinig', 'NL91ABNA041716430'],
    ['geen IBAN', '0417164300'],
    ['leeg', ''],
    ['met een ander teken', 'NL91-ABNA-0417-1643-00'],
    ['kloppende controlecijfers, maar geen Nederlandse vorm', 'NL9386011117947'],
  ])('weigert %s', (_, invoer) => {
    expect(leesRekeningnummer(invoer)).toBeNull();
  });
});
