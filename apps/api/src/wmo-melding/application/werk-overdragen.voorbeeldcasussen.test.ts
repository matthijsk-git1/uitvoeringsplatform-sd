import 'reflect-metadata';
import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { RollenGuard } from '../../authenticatie/guards.js';
import type { Gebruiker } from '../../authenticatie/token-controle.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { alsHttpFout, statusVoorWeigering, WerkvoorraadController } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { taakVan } from '../domain/taak.js';
import type { Teamrol } from '../domain/team.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import type { Bewaringlezer } from './bewaring.js';
import type { AfgerondBekijken } from './afgerond-bekijken.js';
import type { MeldingInzien } from './melding-inzien.js';
import { MeldingAanAnderTeam } from './melding-aan-ander-team.js';
import { InvoerMetReden, MeldingHerverdelen, OngeldigeInvoer } from './melding-herverdelen.js';
import type { MeldingOppakken } from './melding-oppakken.js';
import type { TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { TeamNietGevonden, WerkOverdragen } from './werk-overdragen.js';
import type { WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';

// Concept-cases V-1 t/m V-9 (GC-075 t/m GC-083): werk overdragen door de teamleider (R-010, C-R06;
// besluiten-briefing-c.md punt 4 en 5; ADR-0027). Gemeente Vlietdorp, peildatum maandag 2026-11-16. ID's, teams en
// personen zijn synthetisch [A]. Personen staan niet in deze opslag: `P-n` hoort bij `M-n`, en geen antwoord mag iets
// van een melding of persoon bevatten (besluiten-briefing-c.md punt 9). Opzet zoals herverdelen.test.ts (GC-047).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const PEILMOMENT = '2026-11-16T09:00:00.000Z';
const tl1 = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };

/** Melding `id` van persoon `P-n` (niet in deze opslag), in T-V1 bij C-15 tenzij anders gegeven. */
const melding = (id: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-11-02',
  team: 'T-V1',
  wijkcode: null,
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  ...deel,
});

type Lid = { team: string; medewerker: string; rol: Teamrol };
const T_V1: Lid[] = [
  { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
  { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
  { team: 'T-V1', medewerker: 'C-20', rol: 'consulent' },
];

function vlietdorpMet(meldingen: Geheugenmelding[], teamleden: Lid[] = T_V1) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.teamleden = teamleden;
  return { opslag, overdragen: new WerkOverdragen(opslag, () => PEILMOMENT) };
}

const vind = (opslag: GeheugenVerdeelopslag, id: string) => opslag.meldingen.find((m) => m.id === id);
const handelingen = (opslag: GeheugenVerdeelopslag) => opslag.audit.map((a) => a.regel.handeling);

/** De taken van een melding met hun afgeleide status en eigenaar (ADR-0029: eigenaar is wie de melding nu heeft). */
const takenVan = (opslag: GeheugenVerdeelopslag, meldingId: string) =>
  opslag.taken
    .filter((t) => t.melding === meldingId)
    .map((t, i) =>
      taakVan(
        { id: `t-${i}`, soort: t.soort, correctieverzoek: null, afgehandeld: null },
        vind(opslag, meldingId)?.toegewezenAan ?? null,
      ),
    )
    .map((t) => ({ soort: t.soort, status: t.status, eigenaar: t.eigenaar }));

/** De auditregel van een weigering bij overdragen: op het team, want er is nog geen melding gekozen. */
const geweigerdOp = (team: string): AuditRegel => ({
  actor: 'TL-1',
  actortype: 'medewerker',
  handeling: 'overdragen geweigerd',
  objecttype: 'team',
  objectId: team,
  doel: 'werk verdelen',
});

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

/** Wat de client ziet van een weigering: de fout en het HTTP-antwoord dat de controller ervan maakt. */
function zichtbaar(weigering: unknown): string {
  const http = alsHttpFout(weigering) as { getResponse?: () => unknown };
  return `${String(weigering)} ${JSON.stringify(http.getResponse?.() ?? null)}`;
}

describe('werk overdragen (concept-cases GC-075 t/m GC-083, R-010, C-R06)', () => {
  // Was V-1 (R-010, R-001).
  it('GC-075: na overdragen blijven team, status, meldingsdatum en onderzoekstermijn gelijk', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1')]);

    const overgedragen = await overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' });

    expect(overgedragen).toEqual({
      team: 'T-V1',
      consulent: 'C-20',
      meldingen: [{ id: 'M-1', zaaknummer: '2027-000001' }],
    });
    const m1 = vind(opslag, 'M-1');
    // Eén veld toegewezenAan: aan C-20 en aan niemand anders.
    expect(m1).toEqual({
      id: 'M-1',
      meldingsdatum: '2026-11-02',
      team: 'T-V1',
      wijkcode: null,
      toegewezenAan: 'C-20',
      status: 'in behandeling',
    });
    expect(bepaalOnderzoekstermijn(kalenderdatum(m1?.meldingsdatum ?? '')).einddatum).toBe('2026-12-14');
  });

  // Was V-2 (R-010, R-022).
  it('GC-076: een teamleider die ook consulent is in het team, draagt het werk aan zichzelf over', async () => {
    const { opslag, overdragen } = vlietdorpMet(
      [melding('M-1')],
      [
        { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
        { team: 'T-V1', medewerker: 'TL-1', rol: 'consulent' },
        { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
      ],
    );

    await overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'TL-1', reden: 'afwezig' });

    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan])).toEqual([['M-1', 'TL-1']]);
    expect(opslag.toewijzingen).toEqual([
      {
        melding: 'M-1',
        soort: 'overdragen',
        consulent: 'TL-1',
        reden: 'afwezig',
        toelichting: null,
        tijdstip: PEILMOMENT,
        actor: 'TL-1',
      },
    ]);
    expect(opslag.taken).toEqual([{ soort: 'overdracht', melding: 'M-1' }]);
    expect(takenVan(opslag, 'M-1')).toEqual([{ soort: 'overdracht', status: 'open', eigenaar: 'TL-1' }]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'TL-1',
          actortype: 'medewerker',
          handeling: 'overdragen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);
  });

  // Was V-3 (R-010).
  it('GC-077: zonder werk dat niet is afgerond, gaat er niets over en komt er geen auditregel', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-3', { status: 'afgerond' })]);

    const overgedragen = await overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' });

    expect(overgedragen.meldingen).toEqual([]);
    expect(vind(opslag, 'M-3')).toMatchObject({ toegewezenAan: 'C-15', status: 'afgerond' });
    expect(opslag.toewijzingen).toEqual([]);
    expect(takenVan(opslag, 'M-3')).toEqual([]);
    expect(handelingen(opslag)).not.toContain('overdragen');
    expect(handelingen(opslag)).not.toContain('overdragen geweigerd');
    expect(opslag.audit).toEqual([]);
  });

  // Was V-4 (R-010).
  it('GC-078: overdragen zonder reden: 422 reden ontbreekt, niets gewijzigd, alleen overdragen geweigerd op het team', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1')]);

    const weigering = await fout(overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20' }));

    expect(weigering).toBeInstanceOf(InvoerMetReden);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as InvoerMetReden).reden).toBe('reden ontbreekt');
    expect(zichtbaar(weigering)).not.toContain('M-1');
    expect(zichtbaar(weigering)).not.toContain('P-1');
    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan, m.status])).toEqual([['M-1', 'C-15', 'in behandeling']]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit).toEqual([{ gemeente: vlietdorp, regel: geweigerdOp('T-V1') }]);
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor])).toEqual([
      ['overdragen geweigerd', 'team', 'T-V1', 'TL-1'],
    ]);
    expect(opslag.audit.map((a) => a.regel.doel)).toEqual(['werk verdelen']);
    expect(handelingen(opslag).filter((h) => h === 'overdragen')).toEqual([]);
  });

  // Was V-5 (R-010).
  it('GC-079: reden anders zonder toelichting: 422 toelichting ontbreekt, niets gewijzigd, overdragen geweigerd', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1')]);

    const weigering = await fout(overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'anders' }));

    expect(weigering).toBeInstanceOf(InvoerMetReden);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as InvoerMetReden).reden).toBe('toelichting ontbreekt');
    expect(zichtbaar(weigering)).not.toContain('M-1');
    expect(zichtbaar(weigering)).not.toContain('P-1');
    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan, m.status])).toEqual([['M-1', 'C-15', 'in behandeling']]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([geweigerdOp('T-V1')]);
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor])).toEqual([
      ['overdragen geweigerd', 'team', 'T-V1', 'TL-1'],
    ]);
    expect(opslag.audit.map((a) => a.regel.doel)).toEqual(['werk verdelen']);
  });

  // Was V-6 (R-010).
  it('GC-080: overdragen aan dezelfde consulent (met spaties): 422, niets gewijzigd, alleen overdragen geweigerd', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1'), melding('M-2', { status: 'nieuw' })]);

    const weigering = await fout(overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: ' C-15 ', reden: 'afwezig' }));

    expect(weigering).toBeInstanceOf(OngeldigeInvoer);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as InvoerMetReden).reden).toBe('nieuwe consulent is dezelfde als de vorige');
    for (const verboden of ['M-1', 'M-2', 'P-1', 'P-2']) expect(zichtbaar(weigering)).not.toContain(verboden);
    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan, m.status])).toEqual([
      ['M-1', 'C-15', 'in behandeling'],
      ['M-2', 'C-15', 'nieuw'],
    ]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([geweigerdOp('T-V1')]);
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor])).toEqual([
      ['overdragen geweigerd', 'team', 'T-V1', 'TL-1'],
    ]);
    expect(opslag.audit.map((a) => a.regel.doel)).toEqual(['werk verdelen']);
    expect(handelingen(opslag).filter((h) => h === 'overdragen')).toEqual([]);
  });

  // Was V-7 (R-010).
  it('GC-081: overdragen aan een consulent buiten het team: 404, niets gewijzigd, overdragen geweigerd', async () => {
    const { opslag, overdragen } = vlietdorpMet(
      [melding('M-1')],
      [
        { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
        { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
        // C-20 heeft alleen een lidmaatschap in T-V2.
        { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
      ],
    );

    const weigering = await fout(overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));

    expect(weigering).toBeInstanceOf(TeamNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    expect(zichtbaar(weigering)).not.toContain('M-1');
    expect(zichtbaar(weigering)).not.toContain('P-1');
    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan, m.status])).toEqual([['M-1', 'C-15', 'in behandeling']]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([geweigerdOp('T-V1')]);
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor])).toEqual([
      ['overdragen geweigerd', 'team', 'T-V1', 'TL-1'],
    ]);
    expect(opslag.audit.map((a) => a.regel.doel)).toEqual(['werk verdelen']);
  });

  // Was V-8 (R-010, R-022).
  it('GC-082: een teamleider kan het werk in een ander team niet overdragen: 404 met overdragen geweigerd op T-V2', async () => {
    const { opslag, overdragen } = vlietdorpMet(
      [melding('M-5', { team: 'T-V2', toegewezenAan: 'C-20' })],
      [
        { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
        // C-15 is ook consulent in T-V2: de weigering kan alleen uit het team van TL-1 komen.
        { team: 'T-V2', medewerker: 'C-15', rol: 'consulent' },
        { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
      ],
    );

    const weigering = await fout(overdragen.draagOver(tl1, 'T-V2', { van: 'C-20', naar: 'C-15', reden: 'afwezig' }));

    expect(weigering).toBeInstanceOf(TeamNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    expect(zichtbaar(weigering)).not.toContain('M-5');
    expect(zichtbaar(weigering)).not.toContain('P-5');
    expect(opslag.meldingen.map((m) => [m.id, m.team, m.toegewezenAan, m.status])).toEqual([
      ['M-5', 'T-V2', 'C-20', 'in behandeling'],
    ]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.map((a) => a.regel)).toEqual([geweigerdOp('T-V2')]);
    expect(opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor])).toEqual([
      ['overdragen geweigerd', 'team', 'T-V2', 'TL-1'],
    ]);
    expect(opslag.audit.map((a) => a.regel.doel)).toEqual(['werk verdelen']);
  });

  // Was V-9 (R-010, R-005).
  it('GC-083: een consulent kan geen werk overdragen: 403 door de rollenguard, zonder auditregel', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1')]);
    const controller = new WerkvoorraadController(
      {} as WerkvoorraadBekijken,
      {} as MeldingInzien,
      {} as MeldingOppakken,
      {} as TeamwerkvoorraadBekijken,
      new MeldingHerverdelen(opslag, () => PEILMOMENT),
      new MeldingAanAnderTeam(opslag, () => PEILMOMENT),
      overdragen,
      {} as Bewaringlezer,
      {} as AfgerondBekijken,
    );
    const c20: Gebruiker = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
    // Zoals Nest de route afhandelt: eerst de rollenguard op POST /teams/:team/overdragen, dan pas de controller.
    const viaDeRoute = async (gebruiker: Gebruiker, team: string, body: unknown) => {
      const context = {
        getHandler: () => WerkvoorraadController.prototype.draagOver,
        getClass: () => WerkvoorraadController,
        switchToHttp: () => ({ getRequest: () => ({ headers: {}, gebruiker }) }),
      } as unknown as ExecutionContext;
      new RollenGuard(new Reflector()).canActivate(context);
      return controller.draagOver(gebruiker, team, body);
    };

    const weigering = await fout(viaDeRoute(c20, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));

    expect(weigering).toBeInstanceOf(ForbiddenException);
    expect(String((weigering as ForbiddenException).getStatus())).toBe('403');
    const antwoord = JSON.stringify((weigering as ForbiddenException).getResponse());
    for (const verboden of ['T-V1', 'M-1', 'P-1']) expect(antwoord).not.toContain(verboden);
    expect(opslag.meldingen.map((m) => [m.id, m.toegewezenAan, m.status])).toEqual([['M-1', 'C-15', 'in behandeling']]);
    expect(opslag.taken).toEqual([]);
    expect(opslag.toewijzingen).toEqual([]);
    expect(opslag.audit.filter((a) => a.regel.actor === 'C-20' && a.regel.objectId === 'T-V1')).toEqual([]);
    expect(handelingen(opslag).filter((h) => h.startsWith('overdragen'))).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  // Was V-K9 (R-032, R-010; ADR-0038, optie 6A; ADR-0029). De taak `retourbericht` staat niet in deze opslag: de
  // eigenaar wordt afgeleid uit wie de melding nu heeft, en overdragen raakt de taak zelf niet aan.
  it('GC-166: een afgeronde melding met een open taak retourbericht gaat mee bij overdragen; de taak is daarna van de nieuwe consulent', async () => {
    const { opslag, overdragen } = vlietdorpMet([
      melding('M-1', { meldingsdatum: '2027-01-11', status: 'afgerond', openTaak: true }),
    ]);
    const taak = {
      id: 'TAAK-1',
      soort: 'retourbericht',
      correctieverzoek: null,
      retourbericht: { aanleiding: 'uitgebleven', retourcodes: [] },
      afgehandeld: null,
    } as const;
    const voor = taakVan(taak, vind(opslag, 'M-1')?.toegewezenAan ?? null);
    expect(voor.eigenaar).toBe('C-15');

    const overgedragen = await overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' });

    expect(overgedragen).toEqual({
      team: 'T-V1',
      consulent: 'C-20',
      meldingen: [{ id: 'M-1', zaaknummer: '2027-000001' }],
    });
    expect(vind(opslag, 'M-1')).toMatchObject({ id: 'M-1', status: 'afgerond', toegewezenAan: 'C-20' });
    // 1. De taak is van Daan (C-20) en niet meer van Fatima (C-15).
    const na = taakVan(taak, vind(opslag, 'M-1')?.toegewezenAan ?? null);
    expect(na.eigenaar).toBe('C-20');
    expect(na.eigenaar).not.toBe('C-15');
    // 2. De taak is niet veranderd: dezelfde soort en aanleiding, en ze is nog open.
    expect(na).toEqual({ ...voor, eigenaar: 'C-20' });
    expect(na).toMatchObject({ soort: 'retourbericht', status: 'open', retourbericht: { aanleiding: 'uitgebleven' } });
  });

  it('een afgeronde melding zonder open taak gaat niet mee bij overdragen (GC-166)', async () => {
    const { opslag, overdragen } = vlietdorpMet([melding('M-1', { status: 'afgerond' })]);

    const overgedragen = await overdragen.draagOver(tl1, 'T-V1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' });

    expect(overgedragen.meldingen).toEqual([]);
    expect(vind(opslag, 'M-1')?.toegewezenAan).toBe('C-15');
  });
});
