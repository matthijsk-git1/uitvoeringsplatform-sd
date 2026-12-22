import { describe, expect, it } from 'vitest';
import { OngeldigTeken, document, element, tekst } from './xml.js';

// De kleine schrijver van ADR-0039: tekst wordt nooit opmaak, en wat XML niet toelaat wordt geweigerd.
describe('de XML-schrijver', () => {
  it('zet opmaaktekens om', () => {
    expect(tekst('a', 'x < y & y > z')).toBe('x &lt; y &amp; y &gt; z');
    expect(tekst('a', ']]>')).toBe(']]&gt;');
    expect(tekst('a', 'regel\r\n')).toBe('regel&#13;\n');
  });

  it.each([['\u0000'], ['\u0008'], ['\u000B'], ['\u001F'], ['\uFFFE'], ['\uFFFF'], ['\uD800'], ['a\uDC00']])(
    'weigert %j',
    (waarde) => {
      expect(() => tekst('Naam', waarde)).toThrow(OngeldigTeken);
    },
  );

  it('laat een tab, een regeleinde en een teken buiten het basisvlak door', () => {
    expect(tekst('a', 'a\tb\nc 😀 é')).toBe('a\tb\nc 😀 é');
  });

  it('schrijft elementen in de gegeven volgorde en slaat een ontbrekend optioneel element over', () => {
    expect(element(['A', [['B', 'een'], undefined, ['C', 2], ['D', [['E', '<']]]]])).toBe(
      '<A><B>een</B><C>2</C><D><E>&lt;</E></D></A>',
    );
  });

  it('zet de namespaces op de wortel', () => {
    expect(document('Bericht', { '': 'urn:a', i: 'urn:b' }, [['i:X', 'y']])).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<Bericht xmlns="urn:a" xmlns:i="urn:b"><i:X>y</i:X></Bericht>\n',
    );
  });
});
