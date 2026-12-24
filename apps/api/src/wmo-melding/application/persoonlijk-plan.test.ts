import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { PersoonlijkPlanIndienen } from './persoonlijk-plan.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Golden case GC-037 en randgevallen bij het persoonlijk plan (R-020; R-VB3; besluiten-briefing-b.md,
// besluiten voor de bouw punt 6 t/m 10). Gemeente Vlietdorp; ID's synthetisch [A]. Kees de Hoop is P-1
// (`BSN-A`, synthetisch); zijn melding M-1 bereikte Vlietdorp op 2026-11-20 (vrijdag) om 14:00 Nederlandse
// tijd. Marieke (P-2) is geen cliënt bij M-1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const plan = new TextEncoder().encode('%PDF-1.7 synthetisch persoonlijk plan');

function opzet(nu = '2026-12-01T09:00:00.000Z') {
  const opslag = new GeheugenDocumentopslag();
  // Schrijven zonder lock op de melding faalt (ADR-0033).
  opslag.eisLock = true;
  opslag.betrokkenheden = [{ melding: 'M-1', persoon: 'P-1', rol: 'cliënt' }];
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) =>
      opslag.betrokkenheden.filter((b) => b.melding === melding && b.persoon === persoon).map((b) => b.rol),
    zaak: async (_g, id) =>
      id === 'M-1'
        ? {
            id,
            meldingsdatum: '2026-11-20',
            status: 'in behandeling',
            hulpvraag: null,
            eersteVerstrekking: null,
            persoonlijkePlannen: opslag.documenten
              .filter((d) => d.soort === 'persoonlijk plan' && d.herkomst === 'inwoner')
              .map((d) => d.toegevoegdOp),
          }
        : undefined,
    meldingenAlsCliënt: async () => [],
  };
  let nr = 0;
  return {
    opslag,
    indienen: new PersoonlijkPlanIndienen(
      portaal,
      opslag,
      opslag,
      () => nu,
      () => `DOC-${++nr}`,
    ),
    zaak: new EigenZaakInzien(portaal, { schrijf: async () => undefined }, () => kalenderdatum('2026-12-01')),
  };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('het persoonlijk plan (golden case GC-037)', () => {
  it('GC-037: P-1 dient op 2026-12-01 een plan in bij M-1: aangenomen; plangelegenheid 2026-11-27 en onderzoek 2027-01-04 blijven', async () => {
    const { opslag, indienen, zaak } = opzet();

    const ontvangen = await indienen.indienen(KEES, 'M-1', plan);

    expect(ontvangen).toEqual({ melding: 'M-1', document: 'DOC-1', ontvangenOp: '2026-12-01T09:00:00.000Z' });
    expect(opslag.documenten.map((d) => [d.id, d.melding, d.soort, d.herkomst, d.toegevoegdDoor])).toEqual([
      ['DOC-1', 'M-1', 'persoonlijk plan', 'inwoner', 'P-1'],
    ]);
    const mijnZaak = await zaak.inzien(KEES, 'M-1');
    expect(mijnZaak.persoonlijkPlan).toEqual({ totEnMet: '2026-11-27', ontvangen: ['2026-12-01T09:00:00.000Z'] });
    expect(mijnZaak.onderzoekstermijn.einddatum).toBe('2027-01-04');
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.doel])).toEqual([
      ['P-1', 'toevoegen', 'document', 'persoonlijk plan indienen'],
    ]);
  });
});

describe('het persoonlijk plan: randgevallen (R-020)', () => {
  it('ook ver na de verstrekking of in een volgend jaar: nooit geweigerd om de datum', async () => {
    const { opslag, indienen } = opzet('2027-03-15T09:00:00.000Z');

    await indienen.indienen(KEES, 'M-1', plan);

    expect(opslag.documenten).toHaveLength(1);
  });

  it('niet de cliënt: 404 met toevoegen geweigerd; niets opgeslagen', async () => {
    const { opslag, indienen } = opzet();

    expect(statusVoorWeigering(await fout(indienen.indienen(MARIEKE, 'M-1', plan)))).toBe(404);
    expect(opslag.documenten).toEqual([]);
    expect(opslag.objecten.size).toBe(0);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objecttype])).toEqual([
      ['P-2', 'persoon', 'toevoegen geweigerd', 'melding'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const { opslag, indienen } = opzet();
    const onbekend = {
      id: 'u-onbekend',
      gemeente: vlietdorp,
      rollen: ['inwoner'],
      bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE),
    };

    expect(statusVoorWeigering(await fout(indienen.indienen(onbekend, 'M-1', plan)))).toBe(404);
    expect(opslag.documenten).toEqual([]);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'toevoegen geweigerd', 'M-1'],
    ]);
  });

  it('geen PDF, JPEG of PNG: 422, niets in de objectopslag', async () => {
    const { opslag, indienen } = opzet();

    const weigering = await fout(indienen.indienen(KEES, 'M-1', new TextEncoder().encode('MZ uitvoerbaar')));

    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(String(weigering)).toContain('alleen PDF, JPEG of PNG');
    expect(opslag.objecten.size).toBe(0);
  });

  it('de cliënt is na de eerste toets geen cliënt meer: 404 met toevoegen geweigerd; los object, geen document', async () => {
    const { opslag, indienen } = opzet();
    const bewaar = opslag.bewaar.bind(opslag);
    // Tussen de eerste toets en de lock verandert de betrokkenheid (ADR-0033).
    opslag.bewaar = async (gemeente, inhoud) => {
      const bewaard = await bewaar(gemeente, inhoud);
      opslag.betrokkenheden = [];
      return bewaard;
    };

    expect(statusVoorWeigering(await fout(indienen.indienen(KEES, 'M-1', plan)))).toBe(404);
    expect(opslag.documenten).toEqual([]);
    expect(opslag.objecten.size).toBe(1);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.objectId])).toEqual([
      ['P-1', 'toevoegen geweigerd', 'melding', 'M-1'],
    ]);
  });

  it('wacht op de lock op de melding en slaat pas daarna op (ADR-0033)', async () => {
    const { opslag, indienen } = opzet();
    const vrij = await opslag.neemLock('M-1');

    const bezig = indienen.indienen(KEES, 'M-1', plan);
    await new Promise((klaar) => setTimeout(klaar, 0));
    expect(opslag.objecten.size).toBe(1);
    expect(opslag.documenten).toEqual([]);

    vrij();
    await bezig;
    expect(opslag.documenten).toHaveLength(1);
  });
});
