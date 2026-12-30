import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { DoelNietToegestaan, type eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { MeldingOnbekend, MeldingVerdelen, VERDEELACTOR } from './melding-verdelen.js';

// Golden cases GC-038 t/m GC-043: automatisch toewijzen (R-009; besluiten-briefing-c.md; ADR-0027).
// Teams, verdeelregels, wijkcodes en ID's zijn synthetisch [A]; de adressen horen bij openbare testpersonen van de BRP. De peildatum is maandag 2026-11-16;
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

const CASELOAD = { versie: 1, soort: 'caseload' } as const;

/** Vlietdorp: T-V1 krijgt de nieuwe zaken, met C-15; T-V2 heeft wijk 051801 (vastlegging 1), met C-20; T-V3 heeft wijk 051803 en geen teamleider. */
function vlietdorpMetWijken(...meldingen: Geheugenmelding[]) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.regels = [
    { id: 'VR-V1', team: 'T-V1', ...CASELOAD },
    { id: 'VR-V2', team: 'T-V2', ...CASELOAD },
  ];
  opslag.teams = ['T-V1', 'T-V2', 'T-V3'].map((id) => ({ id, naam: id, domein: 'wmo' }));
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'TL-2', rol: 'teamleider' },
    { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V3', medewerker: 'C-25', rol: 'consulent' },
  ];
  const vanaf = { geldtVan: kalenderdatum('2026-11-02'), ingetrokken: false };
  opslag.wijkteams = [
    { id: 1, wijkcode: '051801', team: 'T-V2', ...vanaf },
    { id: 2, wijkcode: '051803', team: 'T-V3', ...vanaf },
  ];
  opslag.adreswijken = new Map([
    ['2511CA 21', '051801'],
    ['2511CA 49', '051802'],
    ['2511CA 50', '051803'],
  ]);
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
  it('GC-038: een melding gaat naar het team van de wijk 051801, en daar naar C-20, zonder taak', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1', { wijkuitkomst: null }));
    opslag.adressen.set('M-1', { postcode: '2511CA', huisnummer: '21' });

    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({
      team: 'T-V2',
      toegewezenAan: 'C-20',
      status: 'nieuw',
      wijkcode: '051801',
      wijkteam: 1,
    });
    expect(opslag.toewijzingen).toEqual([
      {
        melding: 'M-1',
        soort: 'verdeelregel',
        consulent: 'C-20',
        geenConsulentReden: null,
        verdeelregel: { id: 'VR-V2', versie: 1 },
        tijdstip: PEILMOMENT,
        actor: 'verdelen',
      },
    ]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.signalen).toEqual([]);
    expect(opslag.audit).toEqual(
      ['wijk opzoeken', 'team van de wijk', 'toewijzen'].map((handeling) => ({
        gemeente: vlietdorp,
        regel: {
          actor: 'verdelen',
          actortype: 'systeem',
          handeling,
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      })),
    );
    // Eén team tegelijk (ADR-0033): eerst waar ze binnenkwam, daarna waar ze heen ging.
    expect(opslag.vergrendeld).toEqual(['T-V1', 'T-V2']);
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

  it('GC-041: onbekende wijk, geen team bij de wijk, of een team zonder teamleider: de melding blijft bij T-V1 en gaat naar C-15', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(
      ...['M-1', 'M-2', 'M-3'].map((id) => melding(id, 'T-V1', { wijkuitkomst: null })),
    );
    opslag.adressen = new Map([
      ['M-1', { postcode: '1102DS', huisnummer: '550' }],
      ['M-2', { postcode: '2511CA', huisnummer: '49' }],
      ['M-3', { postcode: '2511CA', huisnummer: '50' }],
    ]);

    for (const [id, wijkcode, wijkuitkomst] of [
      ['M-1', null, 'adres niet in de tabel'],
      ['M-2', '051802', 'gevonden'],
      ['M-3', '051803', 'gevonden'],
    ] as const) {
      await verdelen.verdeel(vlietdorp, id);
      expect(toegewezen(opslag, id)).toMatchObject({
        team: 'T-V1',
        toegewezenAan: 'C-15',
        wijkcode,
        wijkuitkomst,
        wijkteam: null,
      });
      expect(opslag.toewijzingen.at(-1)).toMatchObject({ melding: id, verdeelregel: { id: 'VR-V1', versie: 1 } });
      expect(
        auditVan(opslag)
          .filter((r) => r.objectId === id)
          .map((r) => [r.handeling, r.doel]),
      ).toEqual([
        ['wijk opzoeken', 'werk verdelen'],
        ['toewijzen', 'werk verdelen'],
      ]);
    }
    expect(opslag.signalen).toEqual([]);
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
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1'));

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
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'standaard'));

    expect(await verdelen.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'geen verdeelregel' });
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('al toegewezen: niets veranderd, geen auditregel', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1', { toegewezenAan: 'C-15' }));

    expect(await verdelen.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'al toegewezen' });
    expect(toegewezen(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
    expect(opslag.audit).toEqual([]);
  });

  it('vergrendelt het team vóór het tellen', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1'));

    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(opslag.vergrendeld).toEqual(['T-V1']);
  });

  it('het team van de wijk zonder verdeelregel: de melding gaat er wel heen, en wacht daar op de teamleider', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1', { wijkuitkomst: null }));
    opslag.adressen.set('M-1', { postcode: '2511CA', huisnummer: '21' });
    opslag.regels = [];

    expect(await verdelen.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'geen verdeelregel' });
    expect(toegewezen(opslag, 'M-1')).toMatchObject({ team: 'T-V2', toegewezenAan: null });
    expect(auditVan(opslag).map((r) => r.handeling)).toEqual(['wijk opzoeken', 'team van de wijk']);
  });

  it('hoort de wijk bij het team waar de melding al ligt, dan verhuist er niets, maar staat de vastlegging er wel bij', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V2', { wijkuitkomst: null }));
    opslag.adressen.set('M-1', { postcode: '2511CA', huisnummer: '21' });

    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ team: 'T-V2', wijkteam: 1 });
    expect(auditVan(opslag).map((r) => r.handeling)).toEqual(['wijk opzoeken', 'toewijzen']);
  });

  it('een andere indeling daarna verplaatst een melding niet meer', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1', { wijkuitkomst: null }));
    opslag.adressen.set('M-1', { postcode: '2511CA', huisnummer: '49' });
    opslag.regels = [];
    await verdelen.verdeel(vlietdorp, 'M-1');
    const [eerste] = opslag.wijkteams;
    opslag.wijkteams = [{ ...eerste!, id: 3, wijkcode: '051802' }];
    await verdelen.verdeel(vlietdorp, 'M-1');

    expect(toegewezen(opslag, 'M-1')).toMatchObject({ team: 'T-V1', wijkteam: null });
  });

  it('een onbekende melding: een fout, niets geschreven', async () => {
    const { opslag, verdelen } = vlietdorpMetWijken(melding('M-1', 'T-V1'));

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
