import { describe, expect, it } from 'vitest';
import { leesRegister, RegisterOngeldig } from './registeropslag.js';

const verklaring = {
  zaak: 'M-1',
  domein: 'wmo',
  categorie: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijn_jaren: 15,
  bewaartermijn_weken: null,
  grondslag: 'Wmo 2015, art. 5.3.4',
  laatste_wijziging: '2027-02-15',
  vroegste_dag: '2042-02-15',
  aanleiding: 'termijn verstreken',
  akkoord_door: 'tara',
  akkoord_op: '2042-02-17T08:00:00+00:00',
  vernietigd_op: '2042-02-18T09:00:00.123456+00:00',
  systeem: 'proef',
  versie: '0066',
  wijze: 'verwijderd',
  aantal_documenten: 1,
  objecten_verwijderd_op: null,
};
const register = {
  gemeente: 'vlietdorp',
  geschrevenOp: '2042-02-18T10:00:00+01:00',
  volledig: true,
  verklaringen: [verklaring],
  objecten: [{ zaak: 'M-1', objectsleutel: 's-1' }],
};

describe('het vernietigingsregister lezen (R-036, AUD-038)', () => {
  it('leest een geldig register, met de microseconden van postgres', () => {
    expect(leesRegister(JSON.stringify(register))).toEqual(register);
  });

  it('een register van vóór migratie 0114 kent geen domein en geen weken: dat is van de Wmo', () => {
    const oud = Object.fromEntries(
      Object.entries(verklaring).filter(([veld]) => veld !== 'domein' && veld !== 'bewaartermijn_weken'),
    );
    expect(leesRegister(JSON.stringify({ ...register, verklaringen: [oud] }))).toEqual(register);
  });

  it('een dossier bijzondere bijstand heeft een termijn in jaren of in weken (R-073 van inkomen)', () => {
    const weken = { ...verklaring, domein: 'inkomen', bewaartermijn_jaren: null, bewaartermijn_weken: 6 };
    expect(leesRegister(JSON.stringify({ ...register, verklaringen: [weken] }))?.verklaringen).toEqual([weken]);
  });

  it.each([
    ['een afgebroken bestand', JSON.stringify(register).slice(0, -20)],
    ['een leeg bestand', ''],
    ['een ontbrekend veld', JSON.stringify({ ...register, volledig: undefined })],
    ['een veld dat er niet hoort', JSON.stringify({ ...register, verklaringen: [{ ...verklaring, naam: 'Kees' }] })],
    ['een zaak die er twee keer staat', JSON.stringify({ ...register, verklaringen: [verklaring, verklaring] })],
    ['een object zonder verklaring', JSON.stringify({ ...register, verklaringen: [] })],
  ])('weigert %s, zonder de inhoud in de melding', (_naam, inhoud) => {
    expect(() => leesRegister(inhoud)).toThrow(RegisterOngeldig);
    expect(() => leesRegister(inhoud)).not.toThrow(/M-1|Kees/);
  });
});
