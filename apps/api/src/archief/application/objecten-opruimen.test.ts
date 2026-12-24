import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { ObjectenOpruimen, type Objectverwijderaar, type Objectwachtrij } from './objecten-opruimen.js';

// R-036 (ADR-0041, optie 4A): na de database de objecten, met een lijst die bijhoudt wat nog moet.

const vlietdorp = 'vlietdorp' as GemeenteId;
const NU = '2042-02-18T10:00:00+01:00';

class Geheugen implements Objectwachtrij {
  readonly wacht = new Map<string, Set<string>>();
  readonly compleet = new Map<string, string>();
  readonly inGebruik = new Set<string>();

  zet(zaak: string, ...sleutels: string[]): void {
    this.wacht.set(zaak, new Set(sleutels));
  }
  async wachtend() {
    return [...this.wacht]
      .filter(([zaak]) => !this.compleet.has(zaak))
      .map(([zaak, sleutels]) => ({ zaak, objectsleutels: [...sleutels].sort() }))
      .sort((a, b) => a.zaak.localeCompare(b.zaak));
  }
  async nogInGebruik(_gemeente: GemeenteId, sleutel: string) {
    return this.inGebruik.has(sleutel);
  }
  async schrap(_gemeente: GemeenteId, zaak: string, sleutel: string) {
    this.wacht.get(zaak)?.delete(sleutel);
  }
  async rondAf(_gemeente: GemeenteId, zaak: string, tijdstip: string) {
    if ((this.wacht.get(zaak)?.size ?? 0) > 0) return false;
    this.compleet.set(zaak, tijdstip);
    return true;
  }
}

class Opslag implements Objectverwijderaar {
  readonly versies = new Map<string, number>();
  readonly weigert = new Set<string>();
  readonly gevraagd: string[] = [];

  async verwijderAlleVersies(_gemeente: GemeenteId, sleutel: string) {
    this.gevraagd.push(sleutel);
    if (this.weigert.has(sleutel)) throw new Error('de opslag weigert');
    const aantal = this.versies.get(sleutel) ?? 0;
    this.versies.delete(sleutel);
    return aantal;
  }
}

function opstelling() {
  const wachtrij = new Geheugen();
  const opslag = new Opslag();
  return { wachtrij, opslag, opruimen: new ObjectenOpruimen(wachtrij, () => NU) };
}

describe('R-036 de objecten van een vernietigde zaak', () => {
  it('elk object met alle versies weg, de lijst leeg en de verklaring compleet', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a', 'obj-b');
    opslag.versies.set('obj-a', 1).set('obj-b', 3);

    const verslag = await opruimen.ronde(vlietdorp, opslag);

    expect(verslag).toEqual({ uitgevoerd: true, zaken: ['M-1'], objecten: 2, versies: 4, mislukt: [] });
    expect(opslag.versies.size).toBe(0);
    expect(wachtrij.wacht.get('M-1')?.size).toBe(0);
    expect(wachtrij.compleet.get('M-1')).toBe(NU);
  });

  it('een zaak zonder documenten is meteen compleet', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1');

    expect(await opruimen.ronde(vlietdorp, opslag)).toMatchObject({ zaken: ['M-1'], objecten: 0, mislukt: [] });
    expect(wachtrij.compleet.has('M-1')).toBe(true);
    expect(opslag.gevraagd).toEqual([]);
  });

  it('weigert de opslag één object, dan blijft dat op de lijst, de verklaring onvolledig en gaat de rest door', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a', 'obj-b');
    wachtrij.zet('M-2', 'obj-c');
    opslag.versies.set('obj-a', 1).set('obj-b', 1).set('obj-c', 1);
    opslag.weigert.add('obj-a');

    const verslag = await opruimen.ronde(vlietdorp, opslag);

    expect(verslag).toEqual({ uitgevoerd: true, zaken: ['M-2'], objecten: 2, versies: 2, mislukt: ['M-1'] });
    expect([...(wachtrij.wacht.get('M-1') ?? [])]).toEqual(['obj-a']);
    expect(wachtrij.compleet.has('M-1')).toBe(false);
  });

  it('een volgende run maakt af wat bleef liggen', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a');
    opslag.versies.set('obj-a', 2);
    opslag.weigert.add('obj-a');
    await opruimen.ronde(vlietdorp, opslag);
    opslag.weigert.clear();

    const verslag = await opruimen.ronde(vlietdorp, opslag);

    expect(verslag).toMatchObject({ zaken: ['M-1'], objecten: 1, versies: 2, mislukt: [] });
    expect(wachtrij.compleet.get('M-1')).toBe(NU);
  });

  it('een object dat al weg is (de vorige run viel stil na de opslag): alleen de rij gaat weg', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a');

    expect(await opruimen.ronde(vlietdorp, opslag)).toMatchObject({ zaken: ['M-1'], objecten: 1, versies: 0 });
  });

  it('een object waar nog een document naar wijst, blijft staan: de opslag wordt er niet om gevraagd', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a', 'obj-b');
    opslag.versies.set('obj-a', 1).set('obj-b', 1);
    wachtrij.inGebruik.add('obj-a');

    const verslag = await opruimen.ronde(vlietdorp, opslag);

    expect(verslag).toMatchObject({ zaken: [], objecten: 1, mislukt: ['M-1'] });
    expect(opslag.gevraagd).toEqual(['obj-b']);
    expect(opslag.versies.has('obj-a')).toBe(true);
  });

  it('een compleet verklaarde zaak komt niet opnieuw aan de beurt', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1');
    await opruimen.ronde(vlietdorp, opslag);

    expect(await opruimen.ronde(vlietdorp, opslag)).toMatchObject({ zaken: [], objecten: 0, mislukt: [] });
  });

  it('met `zaken` alleen die zaken; de rest blijft wachten', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a');
    wachtrij.zet('M-2', 'obj-b');
    opslag.versies.set('obj-a', 1).set('obj-b', 1);

    const verslag = await opruimen.ronde(vlietdorp, opslag, { zaken: ['M-2', 'M-9'] });

    expect(verslag).toMatchObject({ zaken: ['M-2'], objecten: 1, mislukt: [] });
    expect(opslag.versies.has('obj-a')).toBe(true);
    expect(wachtrij.compleet.has('M-1')).toBe(false);
  });

  it('als proef: telt wat wacht en vraagt de opslag niets', async () => {
    const { wachtrij, opslag, opruimen } = opstelling();
    wachtrij.zet('M-1', 'obj-a', 'obj-b');
    wachtrij.zet('M-2');
    opslag.versies.set('obj-a', 1);

    const verslag = await opruimen.ronde(vlietdorp, undefined);

    expect(verslag).toEqual({ uitgevoerd: false, zaken: ['M-1', 'M-2'], objecten: 2, versies: 0, mislukt: [] });
    expect(wachtrij.wacht.get('M-1')?.size).toBe(2);
    expect(wachtrij.compleet.size).toBe(0);
    expect(opslag.versies.get('obj-a')).toBe(1);
  });
});
