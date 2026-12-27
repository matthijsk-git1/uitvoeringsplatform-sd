import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GeheugenBeheeropslag, legeInrichting } from './geheugen-beheeropslag.testhulp.js';
import { INRICHTING_VELDEN, InrichtingBekijken } from './inrichting-bekijken.js';
import type { Beheerder } from './poorten.js';
import { GeenBeheerder } from './teams-beheren.js';

// De beheerder ziet hoe de eigen gemeente is ingericht (R-050; AUD-014): alleen lezen, met per onderdeel de datum van de laatste
// wijziging. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };

let opslag: GeheugenBeheeropslag;
let bekijken: InrichtingBekijken;
const audit = () => opslag.audit.map(({ gemeente, regel }) => ({ gemeente, ...regel }));
const regel = (handeling: string, objecttype: string, objectId: string, doel: string) => ({
  gemeente: vlietdorp,
  actor: 'u-bram',
  actortype: 'medewerker',
  handeling,
  objecttype,
  objectId,
  doel,
});

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  bekijken = new InrichtingBekijken(opslag);
});

describe('de inrichting bekijken (R-050)', () => {
  it('GC-244: wat de gemeente instelde, met de datum van de laatste wijziging', async () => {
    opslag.stand(vlietdorp).inrichting = {
      instelling: {
        toets: 'altijd',
        voorbereiderMagVaststellen: false,
        ondertekening: [
          { domein: 'wmo', functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit Vlietdorp 2027' },
          { domein: 'jeugd', functie: 'teammanager Jeugd', mandaatbesluit: null },
        ],
        meldenNamensAnder: true,
        gemeentecode: '0518',
      },
      voorzieningen: [
        { domein: 'jeugd', naam: 'ambulante jeugdhulp' },
        { domein: 'wmo', naam: 'hulp bij het huishouden' },
        { domein: 'wmo', naam: 'begeleiding' },
      ],
      producten: [
        {
          domein: 'wmo',
          voorziening: 'begeleiding',
          aanbieder: 'Aanbieder Vlietdorp',
          categorie: '02',
          code: 'VB01',
          laatsteDag: '2026-12-31',
        },
      ],
      aanbieders: [{ naam: 'Aanbieder Vlietdorp', agbCode: '00000001', laatsteDag: null }],
      bewaartermijnen: [
        {
          domein: 'wmo',
          nummer: '8.1.1',
          omschrijving: 'Wmo-voorziening verstrekt',
          jaren: 15,
          weken: null,
          grondslag: 'Wmo 2015 art. 5.3.4',
        },
      ],
      verdeelregels: [
        {
          id: 'VR-2',
          team: { id: 'noord', naam: 'Team Noord' },
          soort: 'wijk',
          versie: 3,
          wijken: [
            { wijkcode: 'W-ZUID', consulent: { id: 'u-daan', naam: null } },
            { wijkcode: 'W-NOORD', consulent: { id: 'u-fatima', naam: 'Fatima Synthetisch' } },
          ],
        },
        { id: 'VR-1', team: { id: 'anker', naam: 'Anker' }, soort: 'caseload', versie: 1, wijken: [] },
      ],
      wijzigingen: [
        { tabel: 'gemeente_instelling', veld: 'toets', tijdstip: new Date('2026-11-02T10:00:00Z') },
        { tabel: 'gemeente_instelling', veld: 'mandaatbesluit', tijdstip: new Date('2026-12-01T10:00:00Z') },
      ],
    };

    const inrichting = await bekijken.inrichting(BRAM);
    expect([inrichting.instelling?.toets, inrichting.instelling?.voorbereiderMagVaststellen]).toEqual([
      'altijd',
      false,
    ]);
    expect(inrichting.instelling?.ondertekening).toEqual([
      { domein: 'wmo', functie: 'teammanager Wmo', mandaatbesluit: 'Mandaatbesluit Vlietdorp 2027' },
      { domein: 'jeugd', functie: 'teammanager Jeugd', mandaatbesluit: null },
    ]);
    // Eerst de Wmo, dan Jeugd, en daarbinnen op naam.
    expect(inrichting.voorzieningen.map((v) => v.naam)).toEqual([
      'begeleiding',
      'hulp bij het huishouden',
      'ambulante jeugdhulp',
    ]);
    expect(inrichting.producten.map((p) => [p.voorziening, p.aanbieder, p.code])).toEqual([
      ['begeleiding', 'Aanbieder Vlietdorp', 'VB01'],
    ]);
    expect(inrichting.bewaartermijnen.map((b) => [b.nummer, b.jaren])).toEqual([['8.1.1', 15]]);
    expect(inrichting.verdeelregels).toEqual([
      { team: { id: 'anker', naam: 'Anker' }, soort: 'caseload', versie: 1, wijken: [] },
      {
        team: { id: 'noord', naam: 'Team Noord' },
        soort: 'wijk',
        versie: 3,
        wijken: [
          { wijkcode: 'W-NOORD', consulent: { id: 'u-fatima', naam: 'Fatima Synthetisch' } },
          { wijkcode: 'W-ZUID', consulent: { id: 'u-daan', naam: null } },
        ],
      },
    ]);
    const dag = (d: Date | null) => d?.toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' }) ?? null;
    expect(dag(inrichting.laatstGewijzigd.toets)).toBe('2026-11-02');
    expect(dag(inrichting.laatstGewijzigd.ondertekening)).toBe('2026-12-01');
    expect(dag(inrichting.laatstGewijzigd.voorzieningen)).toBeNull();
    // Een verdeelregel op wijk noemt collega's; daarom ook een regel op het team.
    expect(audit()).toEqual([
      regel('raadplegen', 'inrichting', 'vlietdorp', 'inrichting beheren'),
      regel('raadplegen', 'team', 'noord', 'inrichting beheren'),
    ]);
  });

  it('een gemeente zonder inrichting ziet dat er niets is, en niet die van een andere gemeente', async () => {
    opslag
      .stand(vlietdorp)
      .inrichting.aanbieders.push({ naam: 'Aanbieder Vlietdorp', agbCode: '00000001', laatsteDag: null });
    const leeg = await bekijken.inrichting({ ...BRAM, gemeente: heuvelstad });
    expect([leeg.instelling, leeg.aanbieders, leeg.verdeelregels]).toEqual([null, [], []]);
    expect(Object.values(leeg.laatstGewijzigd).every((d) => d === null)).toBe(true);
    expect(audit()).toEqual([
      { ...regel('raadplegen', 'inrichting', 'heuvelstad', 'inrichting beheren'), gemeente: heuvelstad },
    ]);
  });

  it.each([['consulent'], ['teamleider'], ['besluitvormer'], ['jeugdteamleider'], ['inwoner']])(
    'de rol %s ziet de inrichting niet, zonder auditregel',
    async (rol) => {
      await expect(bekijken.inrichting({ ...BRAM, rollen: [rol] })).rejects.toBeInstanceOf(GeenBeheerder);
      expect(opslag.audit).toEqual([]);
    },
  );

  it('het antwoord heeft alleen de vaste velden (BE-I1)', async () => {
    opslag.stand(vlietdorp).inrichting = {
      ...legeInrichting(),
      verdeelregels: [
        {
          id: 'VR-1',
          team: { id: 'noord', naam: 'Team Noord' },
          soort: 'wijk',
          versie: 1,
          wijken: [{ wijkcode: 'W-1', consulent: { id: 'u-daan', naam: null } }],
        },
      ],
    };
    const inrichting = await bekijken.inrichting(BRAM);
    expect(Object.keys(inrichting).sort()).toEqual([...INRICHTING_VELDEN.inrichting].sort());
    expect(Object.keys(inrichting.verdeelregels[0] ?? {}).sort()).toEqual([...INRICHTING_VELDEN.verdeelregel].sort());
    expect(Object.keys(inrichting.verdeelregels[0]?.wijken[0] ?? {}).sort()).toEqual(
      [...INRICHTING_VELDEN.wijk].sort(),
    );
  });
});
