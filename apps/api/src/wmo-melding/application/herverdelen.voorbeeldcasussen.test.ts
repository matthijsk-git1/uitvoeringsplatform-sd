import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { InvoerMetReden, MeldingHerverdelen, ToewijzingVeranderd } from './melding-herverdelen.js';
import { MeldingVerdelen } from './melding-verdelen.js';
import type { MeldingenLezer } from './poorten.js';
import { TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';
import { geenOpenKennisgevingen } from './open-kennisgevingen.testhulp.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-100, GC-101, GC-102 en GC-126: herverdelen (R-010) en verdelen (R-009, C-R02), en de werkvoorraad
// na herverdelen (R-003). Peildatum maandag 2026-11-16, 10:00 Nederlandse tijd. Teams, regels en ID's zijn
// synthetisch [A]. Personen staan niet in de opslag: `P-1` hoort bij M-1 en mag in geen antwoord staan (punt 9).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const heuvelstad = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const PEILMOMENT = '2026-11-16T09:00:00.000Z';
const PEILDATUM = kalenderdatum('2026-11-16');

const melding = (id: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-11-02',
  team: 'T-V1',
  wijkcode: null,
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  ...deel,
});

/** Vlietdorp, team T-V1 met teamleider TL-1 en de consulenten C-15, C-20 en C-21. */
function vlietdorpT_V1(meldingen: Geheugenmelding[]) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-21', rol: 'consulent' },
  ];
  return { opslag, herverdelen: new MeldingHerverdelen(opslag, () => PEILMOMENT) };
}

/** Leest de meldingen zoals ze nu in de opslag staan, voor de werkvoorraad en de teamwerkvoorraad. */
function lezerOp(opslag: GeheugenVerdeelopslag): MeldingenLezer {
  const gelezen = () =>
    opslag.meldingen.map((m) => ({
      id: m.id,
      zaaknummer: zaaknummerBij(m.id),
      meldingsdatum: m.meldingsdatum,
      toegewezenAan: m.toegewezenAan,
      status: m.status,
      team: m.team,
    }));
  return {
    signaalgrenzen: async () => [],
    toegewezenAan: async (_g, consulent) => gelezen().filter((m) => m.toegewezenAan === consulent),
    haal: async (_g, id) => gelezen().find((m) => m.id === id),
    bijTeams: async (_g, teams) => gelezen().filter((m) => teams.includes(m.team)),
  };
}

const vind = (opslag: GeheugenVerdeelopslag, id: string) => opslag.meldingen.find((m) => m.id === id);

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('herverdelen en verdelen (golden cases GC-100, GC-101, GC-102 en GC-126)', () => {
  // Was V-26 (R-010).
  it('GC-100: herverdelen naar de consulent die de melding al heeft: 422, niets gewijzigd, herverdelen geweigerd', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([
      melding('M-1', { toegewezenAan: 'C-15', status: 'in behandeling' }),
    ]);
    const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };

    const weigering = await fout(
      herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: ' C-15 ', reden: 'te hoge belasting' }),
    );

    expect(weigering).toBeInstanceOf(InvoerMetReden);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as InvoerMetReden).reden).toBe('nieuwe consulent is dezelfde als de huidige');
    for (const gegeven of ['M-1', 'P-1', 'C-15']) expect(String(weigering)).not.toContain(gegeven);
    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-15', team: 'T-V1', status: 'in behandeling' });
    expect(opslag.taken.filter((t) => t.melding === 'M-1')).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'TL-1',
          actortype: 'medewerker',
          handeling: 'herverdelen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);
  });

  // Was V-27 (R-010, R-003, R-005).
  it('GC-101: na herverdelen noemt de werkvoorraad van C-15 M-2 en niet M-1, met alleen raadplegen van M-2', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([
      melding('M-1', { toegewezenAan: 'C-15', status: 'in behandeling' }),
      melding('M-2', { toegewezenAan: 'C-15', status: 'in behandeling' }),
    ]);
    const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
    // De eindtoestand van GC-044: TL-1 herverdeelt M-1 van C-15 naar C-20.
    await herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' });
    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-20');
    expect(opslag.teamleden).toContainEqual({ team: 'T-V1', medewerker: 'C-15', rol: 'consulent' });

    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const werkvoorraad = new WerkvoorraadBekijken(
      lezerOp(opslag),
      { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
      () => PEILDATUM,
    );
    const c15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };

    const uitkomst = await werkvoorraad.voor(c15, PEILDATUM);

    expect(uitkomst.meldingen.map((m) => m.id)).toEqual(['M-2']);
    expect(uitkomst.meldingen.map((m) => m.id)).not.toContain('M-1');
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: 'M-2',
          doel: 'onderzoek',
        },
      },
    ]);
    expect(audit.filter((a) => a.regel.objectId === 'M-1')).toEqual([]);
  });

  // Was V-28 (C-R02, R-009).
  it('GC-102: een afwezige C-15 met de laagste caseload krijgt M-1 niet; C-20 wel, met VR-H1 versie 1', async () => {
    const opslag = new GeheugenVerdeelopslag();
    opslag.meldingen = [
      melding('M-1', { team: 'T-H1', toegewezenAan: null, status: 'nieuw' }),
      melding('M-2', { team: 'T-H1', toegewezenAan: 'C-20', status: 'in behandeling' }),
      melding('M-3', { team: 'T-H1', toegewezenAan: 'C-20', status: 'nieuw' }),
    ];
    opslag.regels = [{ id: 'VR-H1', versie: 1, team: 'T-H1', soort: 'caseload' }];
    opslag.teamleden = [
      { team: 'T-H1', medewerker: 'C-15', rol: 'consulent' },
      { team: 'T-H1', medewerker: 'C-20', rol: 'consulent' },
    ];
    // C-15 is afwezig van maandag 2026-11-16 tot en met vrijdag 2026-11-20.
    opslag.afwezigheden = [
      { medewerker: 'C-15', van: kalenderdatum('2026-11-16'), totEnMet: kalenderdatum('2026-11-20') },
    ];

    await new MeldingVerdelen(opslag, () => PEILMOMENT).verdeel(heuvelstad, 'M-1');

    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-20', team: 'T-H1', status: 'nieuw' });
    expect(opslag.toewijzingen).toMatchObject([
      { melding: 'M-1', consulent: 'C-20', verdeelregel: { id: 'VR-H1', versie: 1 } },
    ]);
    expect(opslag.audit).toEqual([
      {
        gemeente: heuvelstad,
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

  // Was V-HV1 (R-010, R-022; besluit 11).
  it('GC-126: TL-1 zag M-1 bij C-15, intussen ligt ze bij C-21: geweigerd, niets gewijzigd, herverdelen geweigerd', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([
      melding('M-1', { toegewezenAan: 'C-15', status: 'in behandeling' }),
    ]);
    // Een tweede teamleider van T-V1 wijst M-1 intussen toe aan C-21.
    opslag.teamleden.push({ team: 'T-V1', medewerker: 'TL-2', rol: 'teamleider' });
    const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
    const tl2 = { id: 'TL-2', gemeente: vlietdorp, rollen: ['teamleider'] };
    await herverdelen.herverdeel(tl2, 'M-1', { van: 'C-15', naar: 'C-21', reden: 'te hoge belasting' });
    const auditVoor = opslag.audit.length;
    const toewijzingenVoor = structuredClone(opslag.toewijzingen);
    const takenVoor = structuredClone(opslag.taken);

    const weigering = await fout(
      herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' }),
    );

    // 1. Geweigerd omdat de toewijzing intussen veranderde.
    expect(weigering).toBeInstanceOf(ToewijzingVeranderd);
    expect(String(statusVoorWeigering(weigering))).toBe('409');
    expect((weigering as ToewijzingVeranderd).reden).toBe('toewijzing veranderd');
    // 2. M-1 blijft bij C-21; geen herverdeling, geschiedenis of taak erbij.
    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-21');
    expect(opslag.toewijzingen).toEqual(toewijzingenVoor);
    expect(opslag.taken).toEqual(takenVoor);
    // 3. Precies één auditregel erbij.
    expect(opslag.audit.slice(auditVoor)).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'TL-1',
          actortype: 'medewerker',
          handeling: 'herverdelen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);
    // 4. De teamwerkvoorraad van TL-1 toont M-1 nu bij C-21 (het opnieuw laden doet de werkplek).
    const teamwerkvoorraad = new TeamwerkvoorraadBekijken(
      {
        lidmaatschappenVan: async (_g, medewerker) =>
          opslag.teamleden.filter((l) => l.medewerker === medewerker).map((l) => ({ team: l.team, rol: l.rol })),
      },
      lezerOp(opslag),
      { schrijf: async () => undefined },
      () => PEILDATUM,
      geenOpenKennisgevingen,
      () => PEILMOMENT,
    );
    const { meldingen } = await teamwerkvoorraad.voor(tl1, PEILDATUM);
    expect(meldingen.map((m) => [m.id, m.toegewezenAan])).toEqual([['M-1', 'C-21']]);
  });
});
