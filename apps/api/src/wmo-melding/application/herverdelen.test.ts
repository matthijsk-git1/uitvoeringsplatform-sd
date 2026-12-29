import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import type { OpgeslagenTaak } from '../domain/taak.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import {
  type InvoerMetReden,
  MeldingHerverdelen,
  OngeldigeInvoer,
  ToewijzingVeranderd,
} from './melding-herverdelen.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import { MeldingVerdelen } from './melding-verdelen.js';
import { WerkOverdragen } from './werk-overdragen.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-044 t/m GC-049: herverdelen en overdragen door de teamleider (R-010;
// besluiten-briefing-c.md; ADR-0027). Gemeente Vlietdorp, team T-V1 met teamleider TL-1 en de
// consulenten C-15 en C-20; ID's en teams zijn synthetisch [A]. Personen staan niet in deze opslag:
// `P-1` hoort bij M-1, en geen antwoord mag iets van M-1 of P-1 bevatten (punt 9).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const PEILMOMENT = '2026-11-16T09:00:00.000Z';
const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };

const melding = (id: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-11-02',
  team: 'T-V1',
  wijkcode: null,
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  ...deel,
});

function vlietdorpT_V1(meldingen: Geheugenmelding[]) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
  ];
  return {
    opslag,
    herverdelen: new MeldingHerverdelen(opslag, () => PEILMOMENT),
    overdragen: new WerkOverdragen(opslag, () => PEILMOMENT),
  };
}

const handelingen = (opslag: GeheugenVerdeelopslag) => opslag.audit.map((a) => a.regel.handeling);
const vind = (opslag: GeheugenVerdeelopslag, id: string) => opslag.meldingen.find((m) => m.id === id);

/** GC-044: TL-1 herverdeelt M-1 van C-15 naar C-20 met reden te hoge belasting. */
async function na044() {
  const t = vlietdorpT_V1([melding('M-1')]);
  await t.herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' });
  return t;
}

/** GC-047: TL-1 draagt het werk van de afwezige C-15 over aan C-20 met reden afwezig. */
async function na047() {
  const t = vlietdorpT_V1([
    melding('M-1', { status: 'nieuw' }),
    melding('M-2', { status: 'in behandeling' }),
    melding('M-3', { status: 'afgerond' }),
  ]);
  t.opslag.afwezigheden = [
    { medewerker: 'C-15', van: kalenderdatum('2026-11-16'), totEnMet: kalenderdatum('2026-11-20') },
  ];
  const overgedragen = await t.overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' });
  return { ...t, overgedragen };
}

/** Een melding inzien zoals de consulent, op de meldingen in de opslag, met deze taken bij elke melding. */
function inzienOp(
  opslag: GeheugenVerdeelopslag,
  audit: { gemeente: GemeenteId; regel: AuditRegel }[],
  taken: readonly OpgeslagenTaak[] = [],
  namen: Readonly<Record<string, string>> = {},
) {
  const gelezen = () =>
    opslag.meldingen.map((m) => ({
      id: m.id,
      zaaknummer: zaaknummerBij(m.id),
      meldingsdatum: m.meldingsdatum,
      toegewezenAan: m.toegewezenAan,
      status: m.status,
      team: m.team,
    }));
  return new MeldingInzien(
    {
      signaalgrenzen: async () => [],
      toegewezenAan: async (_g, consulent) => gelezen().filter((m) => m.toegewezenAan === consulent),
      haal: async (_g, id) => gelezen().find((m) => m.id === id),
      bijTeams: async (_g, teams) => gelezen().filter((m) => teams.includes(m.team)),
    },
    { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
    () => kalenderdatum('2026-11-16'),
    {
      inhoud: async () => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: null,
        eersteVerstrekking: null,
        toewijzingen: opslag.toewijzingen.flatMap((t) =>
          t.consulent === null ? [] : [{ consulent: t.consulent, naam: namen[t.consulent] ?? null }],
        ),
        taken,
      }),
    },
  );
}

/**
 * De taken van een melding zoals de consulent ze ziet. Eigenaar en status worden afgeleid uit de toewijzing en
 * de afhandeling, niet opgeslagen (ADR-0029, migratie 0018).
 */
async function takenGezienDoor(opslag: GeheugenVerdeelopslag, consulent: string, meldingId: string) {
  const opgeslagen: OpgeslagenTaak[] = opslag.taken
    .filter((t) => t.melding === meldingId)
    .map((t, i) => ({ id: `t-${i}`, soort: t.soort, correctieverzoek: null, afgehandeld: null }));
  const medewerker = { id: consulent, gemeente: vlietdorp, rollen: ['consulent'] };
  const detail = await inzienOp(opslag, [], opgeslagen).inzien(medewerker, meldingId);
  return detail.taken.map((t) => [t.soort, t.status, t.eigenaar]);
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('herverdelen en overdragen (golden cases GC-044 t/m GC-049)', () => {
  it('GC-044: herverdelen met reden: C-20, met een taak overdracht en één auditregel herverdelen', async () => {
    const { opslag } = await na044();

    const m1 = vind(opslag, 'M-1');
    expect(m1).toMatchObject({
      toegewezenAan: 'C-20',
      team: 'T-V1',
      status: 'in behandeling',
      meldingsdatum: '2026-11-02',
    });
    expect(bepaalOnderzoekstermijn(kalenderdatum(m1?.meldingsdatum ?? '')).einddatum).toBe('2026-12-14');
    expect(opslag.toewijzingen).toEqual([
      {
        melding: 'M-1',
        soort: 'herverdelen',
        consulent: 'C-20',
        reden: 'te hoge belasting',
        toelichting: null,
        tijdstip: PEILMOMENT,
        actor: 'TL-1',
      },
    ]);
    // Zonder eigenaar en status: die worden afgeleid (ADR-0029, migratie 0018).
    expect(opslag.taken).toEqual([{ soort: 'overdracht', melding: 'M-1' }]);
    expect(await takenGezienDoor(opslag, 'C-20', 'M-1')).toEqual([['overdracht', 'open', 'C-20']]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'TL-1',
          actortype: 'medewerker',
          handeling: 'herverdelen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);
  });

  it('GC-045: herverdelen zonder reden: 422 zonder gegevens van M-1 of P-1, alleen herverdelen geweigerd', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);

    const weigering = await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20' }));

    expect(weigering).toBeInstanceOf(OngeldigeInvoer);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect(String(weigering)).not.toContain('M-1');
    expect(String(weigering)).not.toContain('P-1');
    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-15', team: 'T-V1', status: 'in behandeling' });
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'herverdelen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
    expect(handelingen(opslag).filter((h) => h === 'herverdelen')).toEqual([]);
  });

  it('GC-046: herverdelen naar een consulent buiten het team: 404, niets gewijzigd, herverdelen geweigerd', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);
    // C-20 is alleen lid van T-V2.
    opslag.teamleden = [
      { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
      { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
      { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
    ];

    const weigering = await fout(
      herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' }),
    );

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-15', team: 'T-V1', status: 'in behandeling' });
    expect(opslag.taken).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'herverdelen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
    expect(handelingen(opslag).filter((h) => h === 'herverdelen')).toEqual([]);
  });

  it('GC-047: overdragen bij afwezigheid: M-1 en M-2 naar C-20, M-3 (afgerond) blijft bij C-15', async () => {
    const { opslag, overgedragen } = await na047();

    expect(overgedragen.meldingen.map((m) => m.id)).toEqual(['M-1', 'M-2']);
    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-20', status: 'nieuw', team: 'T-V1' });
    expect(vind(opslag, 'M-2')).toMatchObject({ toegewezenAan: 'C-20', status: 'in behandeling', team: 'T-V1' });
    expect(vind(opslag, 'M-3')).toMatchObject({ toegewezenAan: 'C-15', status: 'afgerond', team: 'T-V1' });
    expect(opslag.toewijzingen).toMatchObject([
      { melding: 'M-1', soort: 'overdragen', consulent: 'C-20', reden: 'afwezig' },
      { melding: 'M-2', soort: 'overdragen', consulent: 'C-20', reden: 'afwezig' },
    ]);
    expect(opslag.taken).toEqual([
      { soort: 'overdracht', melding: 'M-1' },
      { soort: 'overdracht', melding: 'M-2' },
    ]);
    expect(await takenGezienDoor(opslag, 'C-20', 'M-1')).toEqual([['overdracht', 'open', 'C-20']]);
    expect(await takenGezienDoor(opslag, 'C-20', 'M-2')).toEqual([['overdracht', 'open', 'C-20']]);
    const regel = (objectId: string): AuditRegel => ({
      actor: 'TL-1',
      actortype: 'medewerker',
      handeling: 'overdragen',
      objecttype: 'melding',
      objectId,
      doel: 'werk verdelen',
    });
    expect(opslag.audit.map((a) => a.regel)).toEqual([regel('M-1'), regel('M-2')]);
    expect(opslag.audit.filter((a) => a.regel.objectId === 'M-3')).toEqual([]);
  });

  it('GC-048: terugkomst van C-15 zet niets terug; ook de systeemactor verdeelt M-1 en M-2 niet opnieuw', async () => {
    const { opslag } = await na047();
    const auditNa047 = opslag.audit.length;
    const takenNa047 = structuredClone(opslag.taken);

    // De klok loopt door tot maandag 2026-11-23; C-15 is sinds zaterdag weer beschikbaar. Er gebeurt
    // niets vanzelf. Draait de verdeling toch, dan laat die toegewezen meldingen staan.
    const later = new MeldingVerdelen(opslag, () => '2026-11-23T09:00:00.000Z');
    expect(await later.verdeel(vlietdorp, 'M-1')).toEqual({ melding: 'M-1', uitkomst: 'al toegewezen' });
    expect(await later.verdeel(vlietdorp, 'M-2')).toEqual({ melding: 'M-2', uitkomst: 'al toegewezen' });

    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-20');
    expect(vind(opslag, 'M-2')?.toegewezenAan).toBe('C-20');
    expect(opslag.taken).toEqual(takenNa047);
    // Beide taken hebben nog eigenaar C-20 en status open, afgeleid (ADR-0029).
    expect(await takenGezienDoor(opslag, 'C-20', 'M-1')).toEqual([['overdracht', 'open', 'C-20']]);
    expect(await takenGezienDoor(opslag, 'C-20', 'M-2')).toEqual([['overdracht', 'open', 'C-20']]);
    const sindsdien = opslag.audit.slice(auditNa047).map((a) => a.regel);
    expect(
      sindsdien.filter(
        (r) => ['M-1', 'M-2'].includes(r.objectId) && ['toewijzen', 'herverdelen', 'overdragen'].includes(r.handeling),
      ),
    ).toEqual([]);
  });

  it('GC-049: na herverdelen ziet de vorige consulent C-15 M-1 niet meer: 404 en raadplegen geweigerd', async () => {
    const { opslag } = await na044();
    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const inzien = inzienOp(opslag, audit);
    const c15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };

    const weigering = await fout(inzien.inzien(c15, 'M-1'));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    expect(String(weigering)).not.toContain('M-1');
    expect(String(weigering)).not.toContain('P-1');
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
  });
});

describe('herverdelen en overdragen: randgevallen (R-010)', () => {
  it('zonder de rol teamleider: 404 met een auditregel, ook voor een consulent (ADR-0020)', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);
    const c20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };

    const weigering = await fout(herverdelen.herverdeel(c20, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(handelingen(opslag)).toEqual(['herverdelen geweigerd']);
    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
  });

  it('teamleider van een ander team: 404, ook als de reden ontbreekt (eerst de toegang, dan de invoer)', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);
    const tl9 = { id: 'TL-9', gemeente: vlietdorp, rollen: ['teamleider'] };

    expect(statusVoorWeigering(await fout(herverdelen.herverdeel(tl9, 'M-1', { van: 'C-15', naar: 'C-20' })))).toBe(
      404,
    );
    expect(handelingen(opslag)).toEqual(['herverdelen geweigerd']);
  });

  it('een melding die niet bestaat: 404 met een auditregel', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([]);

    const weigering = await fout(herverdelen.herverdeel(tl1, 'M-9', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.audit.map((a) => a.regel.objectId)).toEqual(['M-9']);
  });

  it('anders zonder toelichting en geen consulent opgegeven: 422', async () => {
    const { herverdelen } = vlietdorpT_V1([melding('M-1')]);

    expect(
      statusVoorWeigering(
        await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'anders' })),
      ),
    ).toBe(422);
    expect(statusVoorWeigering(await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', reden: 'afwezig' })))).toBe(
      422,
    );
  });

  it('een afwezige nieuwe consulent mag; de taak wacht (ADR-0027)', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);
    opslag.afwezigheden = [
      { medewerker: 'C-20', van: kalenderdatum('2026-11-16'), totEnMet: kalenderdatum('2026-11-20') },
    ];

    await herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' });

    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-20');
  });

  it('overdragen: alles of niets; verandert één melding tijdens de opdracht, dan gaat er niets over', async () => {
    const t = vlietdorpT_V1([melding('M-1'), melding('M-2')]);
    const binnen = t.opslag.binnen.bind(t.opslag);
    // Simuleer dat M-2 net door iemand anders is gewijzigd: herverdeel geeft voor M-2 false.
    t.opslag.binnen = (gemeente, werk) =>
      binnen(gemeente, (opslag) =>
        werk({ ...opslag, herverdeel: async (m, van, naar) => m !== 'M-2' && opslag.herverdeel(m, van, naar) }),
      );

    await expect(
      t.overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }),
    ).rejects.toThrow();

    expect(t.opslag.meldingen.map((m) => m.toegewezenAan)).toEqual(['C-15', 'C-15']);
    expect(t.opslag.taken).toEqual([]);
    expect(t.opslag.audit).toEqual([]);
  });

  it('overdragen door een teamleider van een ander team: 404 met een auditregel op het team', async () => {
    const { opslag, overdragen } = vlietdorpT_V1([melding('M-1')]);
    const tl9 = { id: 'TL-9', gemeente: vlietdorp, rollen: ['teamleider'] };

    const weigering = await fout(overdragen.draagOver(tl9, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.audit.map((a) => a.regel)).toMatchObject([
      { handeling: 'overdragen geweigerd', objecttype: 'team', objectId: 'T-V1', actor: 'TL-9' },
    ]);
    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
  });

  it('overdragen met van gelijk aan naar: 422, niets gewijzigd, alleen overdragen geweigerd (T4, W5)', async () => {
    const { opslag, overdragen } = vlietdorpT_V1([melding('M-1'), melding('M-2', { status: 'nieuw' })]);

    // Na trim() gelijk: de spaties maken er geen andere consulent van.
    const weigering = await fout(overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: ' C-15 ', reden: 'afwezig' }));

    expect(weigering).toBeInstanceOf(OngeldigeInvoer);
    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(String(weigering)).not.toContain('M-1');
    expect(opslag.meldingen.map((m) => m.toegewezenAan)).toEqual(['C-15', 'C-15']);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'overdragen geweigerd',
        objecttype: 'team',
        objectId: 'T-V1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('herverdelen naar de huidige consulent: 422, niets gewijzigd, alleen herverdelen geweigerd (T4, W5)', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);

    // Na trim() gelijk: de spaties maken er geen andere consulent van.
    const weigering = await fout(
      herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: ' C-15 ', reden: 'te hoge belasting' }),
    );

    expect(weigering).toBeInstanceOf(OngeldigeInvoer);
    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(String(weigering)).not.toContain('M-1');
    expect(String(weigering)).not.toContain('C-15');
    expect(vind(opslag, 'M-1')).toMatchObject({ toegewezenAan: 'C-15', team: 'T-V1', status: 'in behandeling' });
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'herverdelen geweigerd',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'werk verdelen',
      },
    ]);
  });

  it('een melding zonder toewijzing valt niet onder die toets: herverdelen gaat door', async () => {
    const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: null, status: 'nieuw' })]);

    await herverdelen.herverdeel(tl1, 'M-1', { van: null, naar: 'C-20' });

    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-20');
    expect(handelingen(opslag)).toEqual(['herverdelen']);
  });

  it('GC-246: drie keer in andere handen geeft één open taak, met de vorige consulent; toewijzen vraagt geen reden (AUD-067)', async () => {
    const { opslag, herverdelen, overdragen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: null })]);
    opslag.teamleden.push({ team: 'T-V1', medewerker: 'C-21', rol: 'consulent' });
    const namen = { 'C-15': 'Fatima El Amrani', 'C-20': 'Daan Vermeer' };
    const gezien = async (consulent: string) => {
      const taken = opslag.taken.map((t, i) => ({ ...t, id: `T-${i}`, correctieverzoek: null, afgehandeld: null }));
      const medewerker = { id: consulent, gemeente: vlietdorp, rollen: ['consulent'] };
      const detail = await inzienOp(opslag, [], taken, namen).inzien(medewerker, 'M-1');
      return {
        taken: detail.taken.map((t) => [t.id, t.soort, t.status]),
        vorige: detail.vorigeConsulent,
      };
    };

    const metReden = await fout(
      herverdelen.herverdeel(tl1, 'M-1', { van: null, naar: 'C-15', reden: 'anders', toelichting: 'x' }),
    );
    expect((metReden as InvoerMetReden).reden).toBe('reden hoort niet bij een eerste toewijzing');
    await herverdelen.herverdeel(tl1, 'M-1', { van: null, naar: 'C-15', reden: '', toelichting: ' ' });
    expect(opslag.toewijzingen).toMatchObject([{ consulent: 'C-15', reden: null, toelichting: null }]);
    expect(await gezien('C-15')).toEqual({ taken: [['T-0', 'overdracht', 'open']], vorige: null });

    const zonderReden = await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20' }));
    expect((zonderReden as InvoerMetReden).reden).toBe('reden ontbreekt');
    await herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' });
    await overdragen.draagOver(tl1, 'T-V1', { van: 'C-20', naar: 'C-21', reden: 'afwezig' });

    expect(await gezien('C-21')).toEqual({ taken: [['T-2', 'overdracht', 'open']], vorige: { naam: 'Daan Vermeer' } });
  });

  describe('besluit 11: de melding ligt intussen bij een ander (T6, W7; ADR-0027, aanvulling 2026-12-06; V-HV1)', () => {
    const geweigerdeRegel = {
      actor: 'TL-1',
      actortype: 'medewerker',
      handeling: 'herverdelen geweigerd',
      objecttype: 'melding',
      objectId: 'M-1',
      doel: 'werk verdelen',
    };

    it('V-HV1: TL-1 zag M-1 bij C-15, intussen ligt ze bij C-21: 409 toewijzing veranderd, niets gewijzigd', async () => {
      const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: 'C-21' })]);
      opslag.teamleden.push({ team: 'T-V1', medewerker: 'C-21', rol: 'consulent' });

      const weigering = await fout(
        herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' }),
      );

      expect(weigering).toBeInstanceOf(ToewijzingVeranderd);
      expect(statusVoorWeigering(weigering)).toBe(409);
      expect((weigering as ToewijzingVeranderd).reden).toBe('toewijzing veranderd');
      expect(String(weigering)).not.toMatch(/C-1|C-2|M-1/);
      expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-21');
      expect(opslag.toewijzingen).toEqual([]);
      expect(opslag.taken).toEqual([]);
      expect(opslag.audit.map((a) => a.regel)).toEqual([geweigerdeRegel]);
    });

    it('toewijzen op een verouderde lijst: zonder consulent gezien, intussen toegewezen: 409', async () => {
      const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: 'C-15', status: 'nieuw' })]);

      const weigering = await fout(
        herverdelen.herverdeel(tl1, 'M-1', { van: null, naar: 'C-20', reden: 'anders', toelichting: 'x' }),
      );

      expect(statusVoorWeigering(weigering)).toBe(409);
      expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
    });

    it('bij C-15 gezien, intussen aan niemand toegewezen: ook 409', async () => {
      const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: null, status: 'nieuw' })]);

      expect(
        statusVoorWeigering(
          await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' })),
        ),
      ).toBe(409);
      expect(vind(opslag, 'M-1')?.toegewezenAan).toBeNull();
    });

    it('naar de consulent die de melding intussen heeft: 409, niet de 422 van dezelfde consulent', async () => {
      const { herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: 'C-20' })]);

      expect(
        statusVoorWeigering(
          await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'te hoge belasting' })),
        ),
      ).toBe(409);
    });

    it('volgorde: geen teamleider van het team blijft 404, zonder iets over de toewijzing te zeggen (GC-046)', async () => {
      const { herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: 'C-21' })]);
      const tl9 = { id: 'TL-9', gemeente: vlietdorp, rollen: ['teamleider'] };

      expect(
        statusVoorWeigering(
          await fout(herverdelen.herverdeel(tl9, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' })),
        ),
      ).toBe(404);
    });

    it('volgorde: toewijzing veranderd gaat voor een invoerfout (geen reden)', async () => {
      const { herverdelen } = vlietdorpT_V1([melding('M-1', { toegewezenAan: 'C-21' })]);

      expect(statusVoorWeigering(await fout(herverdelen.herverdeel(tl1, 'M-1', { van: 'C-15', naar: 'C-20' })))).toBe(
        409,
      );
    });

    it('spaties in van tellen niet mee', async () => {
      const { opslag, herverdelen } = vlietdorpT_V1([melding('M-1')]);

      await herverdelen.herverdeel(tl1, 'M-1', { van: ' C-15 ', naar: 'C-20', reden: 'te hoge belasting' });

      expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-20');
    });
  });

  it('een open taak gaat mee: na herverdelen is C-20 de eigenaar, niet meer C-15 (besluiten-briefing-d.md punt 16)', async () => {
    const { opslag } = await na044();
    const taken = [
      { id: 't-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', afgehandeld: null },
      { id: 't-2', soort: 'overdracht', correctieverzoek: null, afgehandeld: null },
    ] as const;
    const c20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };

    const detail = await inzienOp(opslag, [], taken).inzien(c20, 'M-1');

    expect(detail.taken.map((t) => [t.soort, t.status, t.eigenaar])).toEqual([
      ['correctieverzoek', 'open', 'C-20'],
      ['overdracht', 'open', 'C-20'],
    ]);
  });
});
