import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BeheerGeweigerd, GeenBeheerder } from './beheerhandeling.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import { ONDERTEKENING_VELDEN, OndertekeningBeheren } from './ondertekening-beheren.js';
import type { Beheerder } from './poorten.js';

// R-074: de beheerder wijzigt wie een besluit ondertekent (ADR-0052), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const NU = { functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2026' };
const NIEUW = { functie: 'afdelingsmanager Zorg', mandaatbesluit: 'Mandaatbesluit 2027' };
const MAART = kalenderdatum('2027-03-01');
const VANDAAG = kalenderdatum('2027-02-15');

let opslag: GeheugenBeheeropslag;
let beheer: OndertekeningBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  beheer = new OndertekeningBeheren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' });
  s.ondertekeningen.push({
    domein: 'wmo',
    volgnummer: 1,
    geldtVan: kalenderdatum('2026-12-28'),
    ...NU,
    ingetrokken: false,
  });
  s.aangeboden.push(
    { domein: 'wmo', ...NU, aantal: 2 },
    { domein: 'wmo', functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit 2025', aantal: 1 },
    { domein: 'jeugd', ...NU, aantal: 5 },
  );
});

const handelingen = () => opslag.audit.map(({ regel }) => regel.handeling);
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );

describe('de ondertekening beheren (R-074)', () => {
  it('GC-258: plannen, intrekken en vandaag wijzigen, met de geschiedenis erbij', async () => {
    const eerst = await beheer.bekijken(BRAM, 'wmo');
    expect([eerst.nu.functie, eerst.gepland, String(eerst.aangeboden)]).toEqual(['teammanager Wmo', [], '2']);

    const gepland = await beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: MAART });
    expect(gepland).toEqual({ domein: 'wmo', nu: NU, gepland: [{ ingangsdag: '2027-03-01', ...NIEUW }] });
    expect(await beheer.trekIn(BRAM, 'wmo', MAART)).toEqual({ domein: 'wmo', nu: NU, gepland: [] });
    const vandaag = await beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: VANDAAG });
    expect(vandaag.nu.functie).toBe('afdelingsmanager Zorg');

    const daarna = await beheer.bekijken(BRAM, 'wmo');
    expect(daarna.wijzigingen.map((w) => [w.soort, w.door?.naam ?? null, w.tijdstip === null])).toEqual([
      ['vastgelegd', 'Bram Synthetisch', false],
      ['ingetrokken', 'Bram Synthetisch', false],
      ['vastgelegd', 'Bram Synthetisch', false],
      ['beginstand', null, true],
    ]);

    const gisteren = beheer.wijzig(BRAM, 'wmo', { ...NU, ingangsdag: kalenderdatum('2027-02-14') });
    expect(await geweigerd(gisteren)).toBe('dag in het verleden');
    expect(await geweigerd(beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: VANDAAG }))).toBe('niets veranderd');
    expect(await geweigerd(beheer.trekIn(BRAM, 'wmo', MAART))).toBe('geen geplande wijziging');
  });

  it.each([['consulent'], ['teamleider'], ['inwoner']])('een %s: niets gelezen en geen auditregel', async (rol) => {
    const ander = { ...BRAM, rollen: [rol] };
    await expect(beheer.bekijken(ander, 'wmo')).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.wijzig(ander, 'wmo', { ...NIEUW, ingangsdag: MAART })).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.trekIn(ander, 'wmo', MAART)).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it('kijken geeft twee auditregels, een weigering één; de wijziging zelf legt de database vast', async () => {
    await beheer.bekijken(BRAM, 'wmo');
    await geweigerd(beheer.wijzig(BRAM, 'wmo', { ...NIEUW, functie: ' ', ingangsdag: MAART }));
    await beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: MAART });
    expect(opslag.audit.map(({ regel }) => regel)).toEqual(
      ['raadplegen', 'geschiedenis raadplegen', 'ondertekening wijzigen geweigerd'].map((handeling) => ({
        actor: 'u-bram',
        actortype: 'medewerker',
        handeling,
        objecttype: 'ondertekening',
        objectId: 'wmo',
        doel: 'inrichting beheren',
      })),
    );
  });

  it('duurt de lock te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    opslag.bezet = true;
    await expect(beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: MAART })).rejects.toBeInstanceOf(MeldingBezet);
    await expect(beheer.trekIn(BRAM, 'wmo', MAART)).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen()).toEqual(['ondertekening wijzigen bezet', 'geplande ondertekening intrekken bezet']);
    expect(opslag.stand(vlietdorp).ondertekeningen).toHaveLength(1);
  });

  it('een ander domein en een andere gemeente blijven zoals ze waren', async () => {
    await beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: VANDAAG });
    expect((await beheer.bekijken(BRAM, 'jeugd')).nu).toEqual({ functie: null, mandaatbesluit: null });
    const buren = await beheer.bekijken({ ...BRAM, gemeente: heuvelstad }, 'wmo');
    expect([buren.nu.functie, buren.wijzigingen]).toEqual([null, []]);
  });

  it('zonder ondertekening zijn er geen aangeboden besluiten die vervallen', async () => {
    expect((await beheer.bekijken(BRAM, 'jeugd')).aangeboden).toBe(0);
  });

  it('hoogstens twintig wijzigingen, met de vermelding dat er meer zijn', async () => {
    for (let i = 0; i < 20; i += 1) {
      await beheer.wijzig(BRAM, 'wmo', { ...(i % 2 === 0 ? NIEUW : NU), ingangsdag: VANDAAG });
    }
    const { wijzigingen, meer } = await beheer.bekijken(BRAM, 'wmo');
    expect([wijzigingen.length, meer]).toEqual([20, true]);
  });

  it('alleen de vaste velden: van de aangeboden besluiten alleen het aantal (BE-I1)', async () => {
    await beheer.wijzig(BRAM, 'wmo', { ...NIEUW, ingangsdag: MAART });
    const overzicht = await beheer.bekijken(BRAM, 'wmo');
    expect(Object.keys(overzicht).sort()).toEqual([...ONDERTEKENING_VELDEN.overzicht].sort());
    expect(Object.keys(overzicht.nu).sort()).toEqual([...ONDERTEKENING_VELDEN.nu].sort());
    for (const g of overzicht.gepland) expect(Object.keys(g).sort()).toEqual([...ONDERTEKENING_VELDEN.gepland].sort());
    for (const w of overzicht.wijzigingen)
      expect(Object.keys(w).sort()).toEqual([...ONDERTEKENING_VELDEN.wijziging].sort());
  });
});
