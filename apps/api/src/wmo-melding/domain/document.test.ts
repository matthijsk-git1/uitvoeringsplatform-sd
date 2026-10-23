import { describe, expect, it } from 'vitest';
import { herkenMediatype, MAX_DOCUMENT_BYTES, MAX_ONDERWERP, toetsDocument, toetsInhoud } from './document.js';

const bytes = (...b: number[]) => new Uint8Array(b);
const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch');

describe('R-018 documenten (besluiten-briefing-d.md punt 7)', () => {
  it('soort en herkomst uit de vaste lijst, het onderwerp kort en niet leeg', () => {
    expect(toetsDocument({ soort: 'offerte', herkomst: 'externe partij', onderwerp: ' traplift ' })).toEqual({
      geldig: true,
      gegevens: { soort: 'offerte', herkomst: 'externe partij', onderwerp: 'traplift' },
    });
    expect(toetsDocument({ soort: 'brief', herkomst: 'inwoner', onderwerp: 'x' })).toEqual({
      geldig: false,
      fout: 'onbekende soort',
    });
    expect(toetsDocument({ soort: 'overig', herkomst: 'buurman', onderwerp: 'x' })).toMatchObject({
      fout: 'onbekende herkomst',
    });
    expect(toetsDocument({ soort: 'overig', herkomst: 'inwoner', onderwerp: '  ' })).toMatchObject({
      fout: 'onderwerp ontbreekt',
    });
    expect(
      toetsDocument({ soort: 'overig', herkomst: 'inwoner', onderwerp: 'x'.repeat(MAX_ONDERWERP + 1) }),
    ).toMatchObject({ fout: 'onderwerp te lang' });
  });

  it('het type aan de eerste bytes: PDF, JPEG en PNG; een naam of opgegeven type telt niet', () => {
    expect(herkenMediatype(pdf)).toBe('application/pdf');
    expect(herkenMediatype(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(herkenMediatype(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(herkenMediatype(new TextEncoder().encode('<html><script>'))).toBeUndefined();
    expect(herkenMediatype(bytes(0x25, 0x50))).toBeUndefined();
  });

  it('de inhoud: niet leeg, hoogstens 5 MB, en een bekend type', () => {
    expect(toetsInhoud(pdf)).toEqual({ geldig: true, mediatype: 'application/pdf' });
    expect(toetsInhoud(new Uint8Array())).toMatchObject({ fout: 'het document is leeg' });
    const teGroot = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
    teGroot.set(pdf);
    expect(toetsInhoud(teGroot)).toMatchObject({ fout: 'het document is groter dan 5 MB' });
    expect(toetsInhoud(new TextEncoder().encode('MZ uitvoerbaar'))).toMatchObject({
      fout: 'alleen PDF, JPEG of PNG',
    });
  });
});
