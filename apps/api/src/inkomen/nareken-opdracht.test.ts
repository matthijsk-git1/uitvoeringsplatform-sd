import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../audit/audittrail.js';
import { parseGemeente } from '../gemeente/gemeente.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import {
  BerekeningenNarekenen,
  type Narekenopslag,
  type Narekentransactie,
  type TeNarekenen,
} from './application/berekeningen-narekenen.js';
import { berekenAanvraag } from './domain/bijstandsberekening.js';
import { centen } from './domain/centen.js';
import { VLIETDORP } from './domain/parameters.testhulp.js';
import { REKENREGELS_2027_UITGAVE_1 } from './domain/rekenregels-2027-uitgave-1.js';
import type { Rekenregels } from './domain/rekenregels.js';
import { narekenregels } from './nareken-opdracht.js';

// V-I7 en ADR-0048: het commando `narekenen`. Tegen een echte database staat het in `inkomenswerk.integratie.test.ts`.

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const FEBRUARI = kalenderdatum('2027-02-08');

function bewaard(nummer: number): TeNarekenen {
  const poging = berekenAanvraag(
    {
      noodzakelijkeKosten: centen(42_400),
      maandinkomen: centen(180_000),
      vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) },
      andereKosten: [],
      eerdereKosten: null,
      verlaging: null,
    },
    FEBRUARI,
    VLIETDORP,
  );
  if (poging.soort !== 'berekend') throw new Error(poging.soort);
  const aanvraag = `IA-${String(nummer).padStart(4, '0')}`;
  return { aanvraag, volgnummer: 1, berekening: poging.berekening, aangevraagdOp: FEBRUARI };
}

class Geheugen implements Narekenopslag {
  readonly audit: AuditRegel[] = [];
  transacties = 0;
  constructor(private readonly rijen: readonly TeNarekenen[]) {}
  binnen<T>(_gemeente: unknown, werk: (t: Narekentransactie) => Promise<T>): Promise<T> {
    this.transacties += 1;
    return werk({
      volgende: (na, aantal) =>
        Promise.resolve(this.rijen.filter((r) => na === undefined || r.aanvraag > na.aanvraag).slice(0, aantal)),
      schrijfAudit: (regel) => {
        this.audit.push(regel);
        return Promise.resolve();
      },
    });
  }
}
const ronde = async (rijen: readonly TeNarekenen[], versies?: readonly Rekenregels[]) => {
  const opslag = new Geheugen(rijen);
  const verslag = await new BerekeningenNarekenen(opslag, versies).ronde(vlietdorp);
  return { opslag, regels: narekenregels(verslag) };
};
const reeks = (aantal: number) => Array.from({ length: aantal }, (_, i) => bewaard(i + 1));

describe('bewaarde berekeningen narekenen (R-067; ADR-0048)', () => {
  it('alles gelijk: alleen een aantal, en één auditregel voor de ronde', async () => {
    const { opslag, regels } = await ronde(reeks(2));
    expect(regels).toEqual(['klaar: gelijk 2, anders 0']);
    expect(opslag.audit).toEqual([
      {
        actor: 'narekenaar',
        actortype: 'systeem',
        handeling: 'berekeningen narekenen',
        objecttype: 'inkomensberekening',
        objectId: 'vlietdorp',
        doel: 'berekeningen narekenen',
      },
    ]);
  });

  it.each([0, 99, 100, 101, 200, 250])('%i berekeningen: elke precies één keer', async (aantal) => {
    expect((await ronde(reeks(aantal))).regels).toEqual([`klaar: gelijk ${aantal}, anders 0`]);
  });

  it('een veranderd bedrag: het ID op het scherm en in de audit, nooit het bedrag', async () => {
    const [een, twee] = [bewaard(1), bewaard(2)];
    const { opslag, regels } = await ronde([
      een,
      { ...twee, berekening: { ...twee.berekening, bijstand: centen(4_997) } },
    ]);
    expect(regels).toEqual([
      'let op: berekening IA-0002/1 geeft nu iets anders dan er is bewaard',
      'klaar: gelijk 1, anders 1',
    ]);
    expect(opslag.audit.map((r) => [r.handeling, r.objectId])).toEqual([
      ['berekeningen narekenen', 'vlietdorp'],
      ['narekenen geeft iets anders', 'IA-0002/1'],
    ]);
    expect(JSON.stringify([opslag.audit, regels])).not.toMatch(/4.?99[67]/);
  });

  it('iemand verandert met opzet een oude versie van de regels: elke berekening valt op', async () => {
    const veranderd: Rekenregels = {
      ...REKENREGELS_2027_UITGAVE_1,
      bijstand: () => ({ zelfTeDragen: centen(0), bijstand: centen(1) }),
    };
    expect((await ronde(reeks(2), [veranderd])).regels.at(-1)).toBe('klaar: gelijk 0, anders 2');
  });

  it('een versie die uit de code is gehaald valt ook op', async () => {
    expect((await ronde(reeks(1), [])).regels.at(-1)).toBe('klaar: gelijk 0, anders 1');
  });
});
