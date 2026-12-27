import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { kennisgevingsmail } from '../../kennisgeving/domain/kennisgeving.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandAanvragen } from './bijstand-aanvragen.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';
import { Inkomensberichten } from './inkomensberichten.js';
import { tekstBij } from './inkomenskennisgeving.js';

// R-060 en R-072 (docs/context/inkomen/regels.md; ADR-0031): de ontvangstbevestiging als bericht in het portaal. Karolien speelt Nora uit V-I1.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const inwoner = (account: 'karolien' | 'karel', rollen: readonly string[] = ['inwoner']): Inwoner => ({
  id: `sub-${account}`,
  gemeente: VLIETDORP,
  rollen,
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');
const NU = '2027-02-08T09:15:00.000Z';

let opslag: GeheugenInkomensopslag;
let berichten: Inkomensberichten;
let vraagAan: (over?: { instemmingPortaal?: boolean; inzending?: string }) => ReturnType<BijstandAanvragen['vraagAan']>;

beforeEach(() => {
  let teller = 0;
  opslag = new GeheugenInkomensopslag();
  berichten = new Inkomensberichten(opslag);
  const aanvragen = new BijstandAanvragen(
    opslag,
    { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) },
    () => NU,
    () => String((teller += 1)),
  );
  vraagAan = (over = {}) =>
    aanvragen.vraagAan(KAROLIEN, {
      leefvorm: 'alleen',
      inkomensmaand: kalenderdatum('2027-01-01'),
      maandinkomen: centen(144_805),
      getoondeGrens: centen(826_500),
      vermogen: null,
      rekeningnummer: 'NL91ABNA0417164300',
      instemmingPortaal: true,
      ...over,
    });
});

const berichtaudit = () =>
  opslag.audit
    .map(({ regel }) => regel)
    .filter((r) => r.objecttype === 'inkomensbericht')
    .map((r) => [r.actortype, r.handeling, r.objectId, r.doel]);

describe('de ontvangstbevestiging in het postvak (R-060)', () => {
  it('V-I1: wie instemt, leest dezelfde bevestiging als bericht, met een auditregel per keer', async () => {
    const { id: aanvraag, ontvangstbevestiging } = await vraagAan();
    const lijst = await berichten.lijst(KAROLIEN);
    const id = opslag.berichten[0]?.id ?? '';
    expect(lijst).toEqual([{ id, aanvraag, soort: 'ontvangstbevestiging', toegankelijkOp: NU }]);
    expect(await berichten.inzien(KAROLIEN, id)).toEqual({ ...lijst[0], inhoud: ontvangstbevestiging });
    expect(await berichten.kent(VLIETDORP, id)).toBe(true);
    expect(berichtaudit()).toEqual([
      ['persoon', 'raadplegen', id, 'bijstand zaak volgen'],
      ['persoon', 'raadplegen', id, 'bijstand zaak volgen'],
    ]);
  });

  it('zonder instemming komt er geen bericht (B-007 art. 2:8)', async () => {
    await vraagAan({ instemmingPortaal: false });
    expect(opslag.berichten).toEqual([]);
  });

  it('dezelfde inzending nog een keer geeft geen tweede bericht (ADR-0046)', async () => {
    const inzending = '6f8b7f0a-0000-4000-8000-000000000001';
    await vraagAan({ inzending });
    await vraagAan({ inzending });
    expect(opslag.berichten).toHaveLength(1);
  });

  it('het bericht van een ander en een bericht dat niet bestaat geven hetzelfde antwoord, met een auditregel', async () => {
    await vraagAan();
    expect(await berichten.lijst(KAREL)).toEqual([]);
    for (const id of [opslag.berichten[0]?.id ?? '', 'bestaat-niet']) {
      await expect(berichten.inzien(KAREL, id)).rejects.toEqual(new InkomensaanvraagNietGevonden());
      expect(berichtaudit().at(-1)).toEqual(['inlog', 'raadplegen geweigerd', id, 'bijstand zaak volgen']);
    }
    expect(await berichten.kent(VLIETDORP, 'bestaat-niet')).toBe(false);
  });

  it('een medewerker van Inkomen heeft hier geen postvak', async () => {
    const ivo = inwoner('karel', ['inkomensconsulent']);
    await expect(berichten.lijst(ivo)).rejects.toBeInstanceOf(GeenInwoner);
    await expect(berichten.inzien(ivo, '1')).rejects.toBeInstanceOf(GeenInwoner);
  });

  it('de inhoud van het bericht noemt geen bedrag en geen rekeningnummer (R-072)', async () => {
    await vraagAan();
    const inhoud = JSON.stringify(opslag.berichten);
    for (const geheim of ['144805', '826500', 'ABNA', KAROLIEN.bsn]) expect(inhoud).not.toContain(geheim);
  });
});

describe('de mail bij een bericht van Inkomen (B-007 art. 2:10 lid 2; ADR-0050)', () => {
  it.each([
    ['ontvangstbevestiging', 'De gemeente beslist uiterlijk op 5 april 2027.'],
    ['aanvulling gevraagd', 'Termijn: U kunt de stukken sturen tot en met 5 april 2027.'],
    ['besluit', 'Termijn: Bezwaar maken kan tot en met 5 april 2027'],
  ] as const)('%s: noemt de datum, en niet waar het over gaat', (soort, zin) => {
    const mail = kennisgevingsmail(
      'Vlietdorp',
      'https://portaal.example/berichten/1',
      tekstBij(soort, kalenderdatum('2027-04-05')),
      kalenderdatum('2027-02-08'),
      'het portaal',
    );
    expect(mail.tekst).toContain(zin);
    expect(`${mail.onderwerp} ${mail.tekst}`).not.toMatch(/bijstand|inkomen|geld|rechts|raad|advoca|toevoeging/i);
  });
});
