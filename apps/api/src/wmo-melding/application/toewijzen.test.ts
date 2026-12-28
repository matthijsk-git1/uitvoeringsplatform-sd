import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { DoelNietToegestaan, type eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { MeldingOnbekend, MeldingVerdelen, VERDEELACTOR } from './melding-verdelen.js';

// Golden cases GC-038 t/m GC-043: automatisch toewijzen (R-009; besluiten-briefing-c.md; ADR-0027).
// Teams, verdeelregels, wijkcodes en ID's zijn synthetisch [A]. De peildatum is maandag 2026-11-16;
// het systeem verdeelt om 10:00 Nederlandse tijd (09:00 UTC).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const PEILMOMENT = '2026-11-16T09:00:00.000Z';

const melding = (id: string, team: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-11-02',
  team,
  wijkcode: null,
  toegewezenAan: null,
  status: 'nieuw',
  ...deel,
});

/** Vlietdorp: team T-V1 met teamleider TL-1 en de consulenten C-15 en C-20; VR-V1 verdeelt op wijk. */
function vlietdorpOpWijk(m: Geheugenmelding) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = [m];
  opslag.regels = [
    {
      id: 'VR-V1',
      versie: 1,
      team: 'T-V1',
      soort: 'wijk',
      wijken: new Map([
        ['W-NOORD', 'C-15'],
        ['W-ZUID', 'C-20'],
      ]),
    },
  ];
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
  ];
  return { opslag, verdelen: new MeldingVerdelen(opslag, () => PEILMOMENT) };
}

/** Heuvelstad: team T-H1 met teamleider TL-2 en de consulenten C-15 en C-20; VR-H1 verdeelt op caseload. */
function heuvelstadOpCaseload(meldingen: Geheugenmelding[]) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.regels = [{ id: 'VR-H1', versie: 1, team: 'T-H1', soort: 'caseload' }];
  opslag.teamleden = [
    { team: 'T-H1', medewerker: 'TL-2', rol: 'teamleider' },
    { team: 'T-H1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-H1', medewerker: 'C-20', rol: 'consulent' },
  ];
  return { opslag, verdelen: new MeldingVerdelen(opslag, () => PEILMOMENT) };
}

const auditVan = (opslag: GeheugenVerdeelopslag) => opslag.audit.map((a) => a.regel);
const toegewezen = (opslag: GeheugenVerdeelopslag, id: string) => opslag.meldingen.find((m) => m.id === id);

describe('automatisch toewijzen (golden cases GC-038 t/m GC-043)', () => {
  it('GC-038: toewijzen op wijk in Vlietdorp: W-NOORD gaat naar C-15, met regel en versie, zonder taak', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1', { wijkcode: 'W-NOORD' }));

    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-15', team: 'T-V1', status: 'nieuw' });
    expect(opslag.toewijzingen).toEqual([
      {
        melding: 'M-1',
        soort: 'verdeelregel',
        consulent: 'C-15',
        geenConsulentReden: null,
        verdeelregel: { id: 'VR-V1', versie: 1 },
        tijdstip: PEILMOMENT,
        actor: 'verdelen',
      },
    ]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.signalen).toEqual([]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'verdelen',
          actortype: 'systeem',
          handeling: 'toewijzen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);
  });

  it('GC-039: toewijzen op caseload in Heuvelstad: C-20 heeft 1 tegen 2, want afgerond telt niet', async () => {
    const { opslag, verdelen } = heuvelstadOpCaseload([
      melding('M-1', 'T-H1'),
      melding('M-2', 'T-H1', { toegewezenAan: 'C-15', status: 'nieuw' }),
      melding('M-3', 'T-H1', { toegewezenAan: 'C-15', status: 'in behandeling' }),
      melding('M-4', 'T-H1', { toegewezenAan: 'C-20', status: 'in behandeling' }),
      melding('M-5', 'T-H1', { toegewezenAan: 'C-20', status: 'afgerond' }),
    ]);

    await verdelen.verdeel(heuvelstad, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-20', team: 'T-H1', status: 'nieuw' });
    expect(opslag.toewijzingen).toMatchObject([{ verdeelregel: { id: 'VR-H1', versie: 1 } }]);
    expect(auditVan(opslag)).toEqual([
      {
        actor: 'verdelen',
        actortype: 'systeem',
        handeling: 'toewijzen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('GC-040: gelijke caseload: C-20 kreeg het langst geen toewijzing en wint, tegen de volgorde van het ID in', async () => {
    const { opslag, verdelen } = heuvelstadOpCaseload([
      melding('M-1', 'T-H1'),
      melding('M-2', 'T-H1', { toegewezenAan: 'C-15', status: 'nieuw' }),
      melding('M-3', 'T-H1', { toegewezenAan: 'C-20', status: 'in behandeling' }),
      melding('M-4', 'T-H1', { toegewezenAan: 'C-20', status: 'afgerond' }),
    ]);
    const eerder = (m: string, consulent: string, tijdstip: string) => ({
      melding: m,
      soort: 'verdeelregel' as const,
      consulent,
      geenConsulentReden: null,
      verdeelregel: { id: 'VR-H1', versie: 1 },
      tijdstip,
      actor: 'verdelen',
    });
    // De laatste toewijzing aan C-15 was op 2026-11-12 om 10:00, die aan C-20 op 2026-11-09 om 10:00.
    opslag.toewijzingen = [
      eerder('M-3', 'C-20', '2026-11-09T09:00:00.000Z'),
      eerder('M-2', 'C-15', '2026-11-12T09:00:00.000Z'),
    ];

    await verdelen.verdeel(heuvelstad, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-20', team: 'T-H1', status: 'nieuw' });
    expect(opslag.toewijzingen.at(-1)).toMatchObject({ verdeelregel: { id: 'VR-H1', versie: 1 } });
    expect(auditVan(opslag)).toEqual([
      {
        actor: 'verdelen',
        actortype: 'systeem',
        handeling: 'toewijzen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('GC-041: onbekende wijk: geen consulent, één signaal voor TL-1 met alleen het ID, toewijzen zonder consulent', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1', { wijkcode: 'W-OOST' }));

    const uitkomst = await verdelen.verdeel(vlietdorp, 'M-1');

    expect(uitkomst.uitkomst).toBe('verdeeld');
    expect(toegewezen(opslag, 'M-1')).toMatchObject({ toegewezenAan: null, team: 'T-V1', status: 'nieuw' });
    expect(opslag.toewijzingen).toMatchObject([
      { consulent: null, geenConsulentReden: 'wijk onbekend', verdeelregel: { id: 'VR-V1', versie: 1 } },
    ]);
    expect(opslag.signalen).toEqual([{ melding: 'M-1', team: 'T-V1', reden: 'wijk onbekend', tijdstip: PEILMOMENT }]);
    expect(opslag.teamleidersVan('T-V1')).toEqual(['TL-1']);
    expect(auditVan(opslag)).toEqual([
      {
        actor: 'verdelen',
        actortype: 'systeem',
        handeling: 'toewijzen zonder consulent',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('GC-042: iedereen afwezig: geen consulent, één signaal voor TL-2 met reden niemand beschikbaar', async () => {
    const { opslag, verdelen } = heuvelstadOpCaseload([melding('M-1', 'T-H1')]);
    opslag.afwezigheden = ['C-15', 'C-20'].map((medewerker) => ({
      medewerker,
      van: kalenderdatum('2026-11-16'),
      totEnMet: kalenderdatum('2026-11-20'),
    }));

    await verdelen.verdeel(heuvelstad, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ toegewezenAan: null, team: 'T-H1', status: 'nieuw' });
    expect(opslag.toewijzingen).toMatchObject([
      { consulent: null, geenConsulentReden: 'niemand beschikbaar', verdeelregel: { id: 'VR-H1', versie: 1 } },
    ]);
    expect(opslag.signalen).toEqual([
      { melding: 'M-1', team: 'T-H1', reden: 'niemand beschikbaar', tijdstip: PEILMOMENT },
    ]);
    expect(opslag.teamleidersVan('T-H1')).toEqual(['TL-2']);
    expect(auditVan(opslag)).toEqual([
      {
        actor: 'verdelen',
        actortype: 'systeem',
        handeling: 'toewijzen zonder consulent',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('GC-043: toewijzen op dag 14 verandert de meldingsdatum 2026-11-02 en het einde 2026-12-14 niet', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1', { wijkcode: 'W-NOORD' }));

    await verdelen.verdeel(vlietdorp, 'M-1');

    const m = toegewezen(opslag, 'M-1');
    expect(m?.toegewezenAan).toBe('C-15');
    expect(m?.meldingsdatum).toBe('2026-11-02');
    expect(bepaalOnderzoekstermijn(kalenderdatum(m?.meldingsdatum ?? '')).einddatum).toBe('2026-12-14');
  });
});

describe('wie nog nooit inlogde (AUD-018)', () => {
  it('GC-228: C-15 logde nooit in: M-1 gaat naar C-20, ook met meer werk; logde niemand in, dan een signaal', async () => {
    const meldingen = () => [
      melding('M-1', 'T-H1'),
      melding('M-2', 'T-H1', { toegewezenAan: 'C-20', status: 'in behandeling' }),
    ];
    const eerst = heuvelstadOpCaseload(meldingen());
    eerst.opslag.nooitIngelogd = ['C-15'];
    await eerst.verdelen.verdeel(heuvelstad, 'M-1');

    expect(toegewezen(eerst.opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-20', status: 'nieuw' });
    expect(eerst.opslag.signalen).toEqual([]);
    expect(auditVan(eerst.opslag)).toMatchObject([{ handeling: 'toewijzen', doel: 'werk verdelen' }]);

    const daarna = heuvelstadOpCaseload(meldingen());
    daarna.opslag.nooitIngelogd = ['C-15', 'C-20'];
    await daarna.verdelen.verdeel(heuvelstad, 'M-1');

    expect(toegewezen(daarna.opslag, 'M-1')).toMatchObject({ toegewezenAan: null, team: 'T-H1' });
    expect(daarna.opslag.signalen).toMatchObject([{ melding: 'M-1', reden: 'niemand beschikbaar' }]);
    expect(auditVan(daarna.opslag)).toMatchObject([{ handeling: 'toewijzen zonder consulent' }]);
  });
});

describe('verdelen: randgevallen (ADR-0027)', () => {
  it('een team zonder verdeelregel: er gebeurt niets, ook geen auditregel', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'standaard'));

    expect(await verdelen.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'geen verdeelregel' });
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('al toegewezen: niets veranderd, geen auditregel', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1', { wijkcode: 'W-ZUID', toegewezenAan: 'C-15' }));

    expect(await verdelen.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'al toegewezen' });
    expect(toegewezen(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
    expect(opslag.audit).toEqual([]);
  });

  it('vergrendelt het team vóór het tellen', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1', { wijkcode: 'W-NOORD' }));

    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(opslag.vergrendeld).toEqual(['T-V1']);
  });

  it('een onbekende melding: een fout, niets geschreven', async () => {
    const { opslag, verdelen } = vlietdorpOpWijk(melding('M-1', 'T-V1'));

    await expect(verdelen.verdeel(vlietdorp, 'M-9')).rejects.toThrow(MeldingOnbekend);
    expect(opslag.audit).toEqual([]);
  });
});

describe('de systeemactor verdelen eist zijn doel (R-005)', () => {
  it('bij het opstarten: werk verdelen, voor de vaste actor; gooit de eis, dan start hij niet', () => {
    const gevraagd: Parameters<typeof eisDoel>[] = [];
    new MeldingVerdelen(
      new GeheugenVerdeelopslag(),
      () => PEILMOMENT,
      (actor, doel) => {
        gevraagd.push([actor, doel]);
        return 'systeem';
      },
    );
    expect(gevraagd).toEqual([[VERDEELACTOR, 'werk verdelen']]);

    const weiger = () => {
      throw new DoelNietToegestaan(VERDEELACTOR, 'werk verdelen');
    };
    expect(() => new MeldingVerdelen(new GeheugenVerdeelopslag(), () => PEILMOMENT, weiger)).toThrow(
      DoelNietToegestaan,
    );
  });
});
