import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import {
  beoordeelRegister,
  RegisterKentMeer,
  type Registerbron,
  type Registeropslag,
  Registreren,
  type Registerstand,
  type Registerverklaring,
  type Vernietigingsregister,
} from './vernietigingsregister.js';

// Het vernietigingsregister buiten de database (R-036; ADR-0041, aanvulling 2026-12-24; AUD-038).

const vlietdorp = 'vlietdorp' as GemeenteId;
const NU = '2042-02-18T10:00:00+01:00';

const verklaring = (zaak: string): Registerverklaring => ({
  zaak,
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
  akkoord_op: '2042-02-17T09:00:00+01:00',
  vernietigd_op: '2042-02-18T10:00:00+01:00',
  systeem: 'proef',
  versie: '0066',
  wijze: 'verwijderd',
  aantal_documenten: 1,
  objecten_verwijderd_op: null,
});

const stand = (...zaken: string[]): Registerstand => ({
  verklaringen: zaken.map(verklaring),
  objecten: zaken.map((zaak) => ({ zaak, objectsleutel: `${zaak}-sleutel` })),
});

const register = (zaken: string[], over: Partial<Vernietigingsregister> = {}): Vernietigingsregister => ({
  gemeente: vlietdorp,
  geschrevenOp: NU,
  volledig: true,
  ...stand(...zaken),
  ...over,
});

class Bron implements Registerbron {
  constructor(public stand: Registerstand) {}
  async omDeBeurt<T>(_gemeente: GemeenteId, werk: (lees: () => Promise<Registerstand>) => Promise<T>) {
    return werk(async () => this.stand);
  }
}

class Opslag implements Registeropslag {
  readonly geschreven: Vernietigingsregister[] = [];
  weigert = false;
  constructor(public inhoud?: Vernietigingsregister) {}
  async lees() {
    return this.inhoud;
  }
  async schrijf(nieuw: Vernietigingsregister) {
    if (this.weigert) throw new Error('de opslag weigert');
    this.geschreven.push(nieuw);
    this.inhoud = nieuw;
  }
}

describe('het register rond een run (R-036)', () => {
  it('staat vóór de run op onvolledig en erna op volledig, met de stand van dat moment', async () => {
    const bron = new Bron(stand());
    const opslag = new Opslag();
    const registreren = new Registreren(bron, opslag, () => NU);

    await registreren.begin(vlietdorp);
    bron.stand = stand('M-1', 'M-2');
    const geschreven = await registreren.rondAf(vlietdorp);

    expect(opslag.geschreven.map((r) => [r.volledig, r.verklaringen.length])).toEqual([
      [false, 0],
      [true, 2],
    ]);
    expect(opslag.inhoud).toEqual(register(['M-1', 'M-2']));
    expect(geschreven).toEqual({ verklaringen: 2, objecten: 2 });
  });

  it('schrijft bij een volgende run ook wat een eerdere run niet kon wegschrijven', async () => {
    const opslag = new Opslag(register([], { volledig: false }));
    const registreren = new Registreren(new Bron(stand('M-1')), opslag, () => NU);

    await registreren.begin(vlietdorp);
    await registreren.rondAf(vlietdorp);

    expect(opslag.inhoud).toEqual(register(['M-1']));
  });

  it('overschrijft geen register dat meer verklaringen kent dan de database', async () => {
    const opslag = new Opslag(register(['M-1', 'M-2']));
    const registreren = new Registreren(new Bron(stand('M-2')), opslag, () => NU);

    await expect(registreren.begin(vlietdorp)).rejects.toThrow(RegisterKentMeer);
    await expect(registreren.rondAf(vlietdorp)).rejects.toThrow(RegisterKentMeer);
    expect(opslag.geschreven).toEqual([]);
  });

  it('overschrijft geen register van een andere gemeente', async () => {
    const opslag = new Opslag(register([], { gemeente: 'heuvelstad' }));

    await expect(new Registreren(new Bron(stand()), opslag, () => NU).begin(vlietdorp)).rejects.toThrow(
      'andere gemeente',
    );
    expect(opslag.geschreven).toEqual([]);
  });

  it('geeft een fout als het wegschrijven mislukt', async () => {
    const opslag = new Opslag();
    opslag.weigert = true;

    await expect(new Registreren(new Bron(stand()), opslag, () => NU).begin(vlietdorp)).rejects.toThrow('weigert');
  });
});

describe('is het register genoeg voor een herstel?', () => {
  it('een volledig register dat elke verklaring uit de back-up kent, is genoeg', () => {
    const gelezen = register(['M-1', 'M-2']);

    expect(beoordeelRegister(vlietdorp, gelezen, ['M-2'])).toEqual({ register: gelezen });
  });

  it('zonder register is er een gebrek', () => {
    expect(beoordeelRegister(vlietdorp, undefined, [])).toEqual({ gebrek: 'ontbreekt' });
  });

  it('een register van een andere gemeente wordt niet gebruikt, ook niet met een bevestiging', () => {
    expect(beoordeelRegister(vlietdorp, register(['M-1'], { gemeente: 'heuvelstad' }), [])).toEqual({
      gebrek: 'is van een andere gemeente',
    });
  });

  it('een register van een run die niet is afgerond, is onvolledig maar wel bruikbaar', () => {
    const gelezen = register(['M-1'], { volledig: false });

    expect(beoordeelRegister(vlietdorp, gelezen, [])).toEqual({
      register: gelezen,
      gebrek: 'is onvolledig: een run is begonnen en niet afgerond',
    });
  });

  it('een register dat een verklaring uit de back-up mist, is onvolledig maar wel bruikbaar', () => {
    const gelezen = register(['M-1']);

    expect(beoordeelRegister(vlietdorp, gelezen, ['M-1', 'M-2'])).toEqual({
      register: gelezen,
      gebrek: 'is onvolledig: het mist een verklaring die wel in de back-up staat',
    });
  });
});
