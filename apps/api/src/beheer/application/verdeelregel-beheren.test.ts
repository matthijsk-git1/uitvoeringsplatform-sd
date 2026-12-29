import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { regelversie } from '../../wmo-melding/domain/verdeelregel.testhulp.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { VERDEELREGEL_VELDEN, VerdeelregelBeheren } from './verdeelregel-beheren.js';

// R-076: de beheerder kiest hoe een team nieuwe meldingen verdeelt (ADR-0052, aanvulling 2026-12-29), met een opslag in het geheugen. Synthetisch.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const LOTTE: Beheerder = { ...BRAM, id: 'u-lotte' };
const VANDAAG = kalenderdatum('2027-02-15');
const MAART = kalenderdatum('2027-03-01');
const NOORD = { id: 'noord', naam: 'Team Noord' };

let opslag: GeheugenBeheeropslag;
let beheer: VerdeelregelBeheren;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  opslag.nu = () => new Date('2027-02-15T09:00:00Z');
  beheer = new VerdeelregelBeheren(opslag, () => opslag.nu().toISOString());
  const s = opslag.stand(vlietdorp);
  s.medewerkers.push({ id: 'u-bram', naam: 'Bram Synthetisch' }, { id: 'u-lotte', naam: 'Lotte Synthetisch' });
  s.teams.push({ ...NOORD, domein: 'wmo' }, { id: 'jeugd', naam: 'Team Jeugd', domein: 'jeugd' });
  s.bezetting['noord|2027-03-01'] = { doenMee: 2, afwezig: 1, nooitIngelogd: 1 };
  s.onverdeeld['noord'] = { teVerdelen: 3, voorTeamleider: 1 };
});

const handelingen = () => opslag.audit.map(({ regel }) => regel.handeling);
const geweigerd = async (werk: Promise<unknown>) =>
  werk.then(
    () => 'gelukt',
    (fout: unknown) => (fout instanceof BeheerGeweigerd ? fout.reden : String(fout)),
  );

describe('de verdeelregel van een team beheren (R-076)', () => {
  it('GC-270: vooraf de gevolgen, dan plannen en intrekken; wie een oude stand zag, overschrijft niets', async () => {
    const caseload = { soort: 'caseload', ingangsdag: kalenderdatum('2027-03-01') } as const;
    const { consulenten, meldingen } = await beheer.gevolgen(BRAM, 'noord', caseload);
    expect([consulenten?.doenMee, consulenten?.afwezig, consulenten?.nooitIngelogd].map(String)).toEqual([
      '2',
      '1',
      '1',
    ]);
    expect([meldingen.krijgenConsulent, meldingen.blijvenLiggen].map(String)).toEqual(['3', '1']);

    expect(await beheer.bekijken(BRAM, 'noord')).toMatchObject({ team: NOORD, nu: 'geen', gepland: [], versie: 0 });
    const gepland = await beheer.kies(BRAM, 'noord', { ...caseload, versie: 0 });
    expect(gepland).toEqual({ team: NOORD, nu: 'geen', gepland: [caseload], versie: 1 });
    const ingetrokken = await beheer.trekIn(BRAM, 'noord', { ingangsdag: MAART, versie: 1 });
    expect(ingetrokken).toEqual({ team: NOORD, nu: 'geen', gepland: [], versie: 2 });

    const gisteren = { soort: 'caseload', ingangsdag: kalenderdatum('2027-02-14'), versie: 2 } as const;
    expect(await geweigerd(beheer.kies(BRAM, 'noord', gisteren))).toBe('dag in het verleden');
    const alZo = { soort: 'geen', ingangsdag: VANDAAG, versie: 2 } as const;
    expect(await geweigerd(beheer.kies(BRAM, 'noord', alZo))).toBe('niets veranderd');
    const weg = { ingangsdag: MAART, versie: 2 };
    expect(await geweigerd(beheer.trekIn(BRAM, 'noord', weg))).toBe('geen geplande wijziging');

    await beheer.kies(LOTTE, 'noord', { soort: 'caseload', ingangsdag: VANDAAG, versie: 2 });
    const oud = { soort: 'caseload', ingangsdag: MAART, versie: 2 } as const;
    expect(await geweigerd(beheer.kies(BRAM, 'noord', oud))).toBe('intussen gewijzigd');

    const daarna = await beheer.bekijken(BRAM, 'noord');
    expect([daarna.nu, daarna.gepland]).toEqual(['caseload', []]);
    expect(daarna.wijzigingen.map((w) => [w.soort, w.verdeling, w.ingangsdag, w.door?.naam])).toEqual([
      ['vastgelegd', 'caseload', '2027-02-15', 'Lotte Synthetisch'],
      ['ingetrokken', 'geen', '2027-03-01', 'Bram Synthetisch'],
      ['vastgelegd', 'caseload', '2027-03-01', 'Bram Synthetisch'],
    ]);
  });

  it('een regel op wijk die er al was, blijft zichtbaar tot er iets anders ingaat, met de beginstand erbij', async () => {
    opslag.stand(vlietdorp).verdeelregels.push({ ...regelversie(1, 'wijk', null), team: 'noord' });
    const stand = await beheer.kies(BRAM, 'noord', { soort: 'geen', ingangsdag: MAART, versie: 1 });
    expect([stand.nu, stand.gepland]).toEqual(['wijk', [{ ingangsdag: '2027-03-01', soort: 'geen' }]]);
    expect((await beheer.bekijken(BRAM, 'noord')).wijzigingen.at(-1)).toEqual({
      tijdstip: null,
      door: null,
      soort: 'beginstand',
      verdeling: 'wijk',
      ingangsdag: null,
    });
  });

  it.each([['consulent'], ['teamleider'], ['inwoner']])('een %s: niets gelezen en geen auditregel', async (rol) => {
    const ander = { ...BRAM, rollen: [rol] };
    const wens = { soort: 'caseload', ingangsdag: MAART } as const;
    await expect(beheer.bekijken(ander, 'noord')).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.gevolgen(ander, 'noord', wens)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.kies(ander, 'noord', { ...wens, versie: 0 })).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.trekIn(ander, 'noord', { ...wens, versie: 0 })).rejects.toBeInstanceOf(GeenBeheerder);
    expect([opslag.actoren, opslag.audit]).toEqual([[], []]);
  });

  it.each([['een team van Jeugd', 'jeugd'] as const, ['een onbekend team', 'zuid'] as const])(
    '%s: niet gevonden, met een auditregel, en er verandert niets',
    async (_wat, team) => {
      const wens = { soort: 'caseload', ingangsdag: MAART } as const;
      await expect(beheer.bekijken(BRAM, team)).rejects.toBeInstanceOf(NietGevonden);
      await expect(beheer.gevolgen(BRAM, team, wens)).rejects.toBeInstanceOf(NietGevonden);
      await expect(beheer.kies(BRAM, team, { ...wens, versie: 0 })).rejects.toBeInstanceOf(NietGevonden);
      await expect(beheer.trekIn(BRAM, team, { ...wens, versie: 0 })).rejects.toBeInstanceOf(NietGevonden);
      expect(handelingen()).toEqual([
        'raadplegen geweigerd',
        'verdeelregel wijzigen geweigerd',
        'verdeelregel wijzigen geweigerd',
        'geplande verdeelregel intrekken geweigerd',
      ]);
      expect(opslag.stand(vlietdorp).verdeelregels).toEqual([]);
    },
  );

  it('kijken geeft twee auditregels, de gevolgen één en een weigering één; de keuze zelf legt de database vast', async () => {
    await beheer.bekijken(BRAM, 'noord');
    await beheer.gevolgen(BRAM, 'noord', { soort: 'caseload', ingangsdag: MAART });
    await geweigerd(beheer.kies(BRAM, 'noord', { soort: 'geen', ingangsdag: MAART, versie: 0 }));
    await beheer.kies(BRAM, 'noord', { soort: 'caseload', ingangsdag: MAART, versie: 0 });
    expect(opslag.audit.map(({ regel }) => regel)).toEqual(
      ['raadplegen', 'geschiedenis raadplegen', 'raadplegen', 'verdeelregel wijzigen geweigerd'].map((handeling) => ({
        actor: 'u-bram',
        actortype: 'medewerker',
        handeling,
        objecttype: 'verdeelregel',
        objectId: 'noord',
        doel: 'inrichting beheren',
      })),
    );
  });

  it('duurt de lock op het team te lang, dan verandert er niets en staat dat in de audit (LES-0015)', async () => {
    opslag.bezet = true;
    const wens = { soort: 'caseload', ingangsdag: MAART, versie: 0 } as const;
    await expect(beheer.kies(BRAM, 'noord', wens)).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen()).toEqual(['verdeelregel wijzigen bezet']);
    expect(opslag.stand(vlietdorp).verdeelregels).toEqual([]);
  });

  it('een andere gemeente met hetzelfde team-ID blijft zoals ze was', async () => {
    opslag.stand(heuvelstad).teams.push({ id: 'noord', naam: 'Team Noord (Heuvelstad)', domein: 'wmo' });
    await beheer.kies(BRAM, 'noord', { soort: 'caseload', ingangsdag: VANDAAG, versie: 0 });
    const buren = await beheer.bekijken({ ...BRAM, gemeente: heuvelstad }, 'noord');
    expect([buren.nu, buren.versie, buren.wijzigingen]).toEqual(['geen', 0, []]);
  });

  it('hoogstens twintig wijzigingen, met de vermelding dat er meer zijn', async () => {
    for (let versie = 0; versie < 21; versie += 1) {
      const soort = versie % 2 === 0 ? 'caseload' : 'geen';
      await beheer.kies(BRAM, 'noord', { soort, ingangsdag: VANDAAG, versie });
    }
    const { wijzigingen, meer } = await beheer.bekijken(BRAM, 'noord');
    expect([wijzigingen.length, meer]).toEqual([20, true]);
  });

  it('alleen de vaste velden (BE-I1)', async () => {
    const wens = { soort: 'caseload', ingangsdag: MAART } as const;
    expect(Object.keys(await beheer.gevolgen(BRAM, 'noord', wens))).toEqual(VERDEELREGEL_VELDEN.gevolgen);
    await beheer.kies(BRAM, 'noord', { ...wens, versie: 0 });
    const overzicht = await beheer.bekijken(BRAM, 'noord');
    expect(Object.keys(overzicht).sort()).toEqual([...VERDEELREGEL_VELDEN.overzicht].sort());
    for (const g of overzicht.gepland) expect(Object.keys(g).sort()).toEqual([...VERDEELREGEL_VELDEN.gepland].sort());
    for (const w of overzicht.wijzigingen)
      expect(Object.keys(w).sort()).toEqual([...VERDEELREGEL_VELDEN.wijziging].sort());
  });
});
