import { describe, expect, it, vi } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { PersoonlijkPlanIndienen } from './persoonlijk-plan.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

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
            zaaknummer: zaaknummerBij(id),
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
  let tijdstip = nu;
  return {
    opslag,
    zetNu: (later: string) => {
      tijdstip = later;
    },
    indienen: new PersoonlijkPlanIndienen(
      portaal,
      opslag,
      opslag,
      () => tijdstip,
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

describe('een persoonlijk plan bij een zaak die zonder besluit eindigde (R-091 en R-092 van wmo-aanvraag)', () => {
  it.each([
    ['doorgestuurd', 'doorgestuurd'],
    ['gesloten', 'zaak gesloten'],
  ] as const)('%s: geweigerd, niets bewaard, met een auditregel', async (soort, reden) => {
    const { opslag, indienen } = opzet();
    opslag.eindes.set('M-1', { soort, op: kalenderdatum('2026-11-30') });

    expect(await fout(indienen.indienen(KEES, 'M-1', plan))).toMatchObject({ name: 'ZaakGeeindigd', reden });
    expect(opslag.documenten).toEqual([]);
    expect(opslag.objecten.size).toBe(0);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objectId])).toEqual([
      ['P-1', 'toevoegen geweigerd', 'M-1'],
    ]);
  });

  it('doorgestuurd terwijl het plan naar de opslag ging: onder de lock alsnog geweigerd', async () => {
    const { opslag, indienen } = opzet();
    const vrij = await opslag.neemLock('M-1');
    const bezig = fout(indienen.indienen(KEES, 'M-1', plan));
    await vi.waitFor(() => expect(opslag.objecten.size).toBe(1));
    opslag.eindes.set('M-1', { soort: 'doorgestuurd', op: kalenderdatum('2026-12-01') });
    vrij();

    expect(await bezig).toMatchObject({ reden: 'doorgestuurd' });
    expect(opslag.documenten).toEqual([]);
  });

  it('het plan was al ontvangen vóór het doorsturen: nog een keer geeft hetzelfde antwoord', async () => {
    const { opslag, indienen } = opzet();
    const sleutel = '5b0c6a52-9a0e-4d0e-8a51-2f6f0a7c1d33';
    const eerste = await indienen.indienen(KEES, 'M-1', plan, sleutel);
    opslag.eindes.set('M-1', { soort: 'doorgestuurd', op: kalenderdatum('2026-12-01') });
    expect(await indienen.indienen(KEES, 'M-1', plan, sleutel)).toEqual(eerste);
  });
});

describe('hetzelfde persoonlijk plan nog een keer (GC-217; RG13, ADR-0046)', () => {
  const SLEUTEL = '5b0c6a52-9a0e-4d0e-8a51-2f6f0a7c1d33';
  const anderBestand = new TextEncoder().encode('%PDF-1.7 een ander plan');
  const regels = (opslag: GeheugenDocumentopslag) =>
    opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objectId, a.regel.doel]);

  it('GC-217: hetzelfde antwoord, niets opnieuw in de objectopslag, en een eigen auditregel; een ander bestand geweigerd', async () => {
    const { opslag, indienen, zetNu } = opzet('2026-12-01T09:00:00.000Z');
    const eerste = await indienen.indienen(KEES, 'M-1', plan, SLEUTEL);
    opslag.audit = [];
    zetNu('2026-12-02T09:00:00.000Z');

    const tweede = await indienen.indienen(KEES, 'M-1', plan, SLEUTEL);

    expect(tweede).toEqual(eerste);
    expect(tweede).toEqual({ melding: 'M-1', document: 'DOC-1', ontvangenOp: '2026-12-01T09:00:00.000Z' });
    expect(opslag.documenten).toHaveLength(1);
    expect(opslag.objecten.size).toBe(1);
    expect(regels(opslag)).toEqual([['P-1', 'toevoegen herhaald', 'DOC-1', 'persoonlijk plan indienen']]);

    opslag.audit = [];
    const geweigerd = await fout(indienen.indienen(KEES, 'M-1', anderBestand, SLEUTEL));
    expect(geweigerd).toMatchObject({ reden: 'al ontvangen' });
    expect(statusVoorWeigering(geweigerd)).toBe(409);
    expect(regels(opslag)).toEqual([['P-1', 'toevoegen geweigerd', 'DOC-1', 'persoonlijk plan indienen']]);
    expect(opslag.objecten.size).toBe(1);

    await indienen.indienen(KEES, 'M-1', plan, '0d7f3a1e-52b4-4b52-9f0b-6f6f5f0f9a10');
    expect(opslag.documenten.map((d) => d.id)).toEqual(['DOC-1', 'DOC-2']);
  });

  it('zonder sleutel verandert er niets: twee keer hetzelfde bestand geeft twee plannen', async () => {
    const { opslag, indienen } = opzet();
    await indienen.indienen(KEES, 'M-1', plan);
    await indienen.indienen(KEES, 'M-1', plan);
    expect(opslag.documenten).toHaveLength(2);
  });

  it('de eerste poging loopt nog bij de objectopslag: de tweede vindt onder de lock het plan van de eerste', async () => {
    const { opslag, indienen } = opzet();
    const [een, twee] = await Promise.all([
      indienen.indienen(KEES, 'M-1', plan, SLEUTEL),
      indienen.indienen(KEES, 'M-1', plan, SLEUTEL),
    ]);
    expect(twee).toEqual(een);
    expect(opslag.documenten).toHaveLength(1);
    expect(
      regels(opslag)
        .map(([, handeling]) => handeling)
        .sort(),
    ).toEqual(['toevoegen', 'toevoegen herhaald']);
  });

  it('niet de cliënt, met de sleutel van de cliënt: 404, en de audit noemt het document niet', async () => {
    const { opslag, indienen } = opzet();
    await indienen.indienen(KEES, 'M-1', plan, SLEUTEL);
    opslag.audit = [];

    expect(statusVoorWeigering(await fout(indienen.indienen(MARIEKE, 'M-1', plan, SLEUTEL)))).toBe(404);
    expect(regels(opslag)).toEqual([['P-2', 'toevoegen geweigerd', 'M-1', 'persoonlijk plan indienen']]);
  });

  it.each([
    ['bij een andere melding', { melding: 'M-2' }],
    ['van iemand anders bij dezelfde melding', { toegevoegdDoor: 'C-15' }],
  ])('de sleutel van een document %s: dezelfde 409, en de audit noemt dat document niet', async (_naam, anders) => {
    const { opslag, indienen } = opzet();
    await indienen.indienen(KEES, 'M-1', plan, SLEUTEL);
    const eigen = await fout(indienen.indienen(KEES, 'M-1', anderBestand, SLEUTEL));
    opslag.documenten = opslag.documenten.map((d) => ({ ...d, ...anders }));
    opslag.audit = [];

    expect(await fout(indienen.indienen(KEES, 'M-1', plan, SLEUTEL))).toEqual(eigen);
    expect(regels(opslag)).toEqual([['P-1', 'toevoegen geweigerd', 'M-1', 'persoonlijk plan indienen']]);
  });

  it('de eigen sleutel van een document van een andere soort: 409, geen plan', async () => {
    const { opslag, indienen } = opzet();
    await indienen.indienen(KEES, 'M-1', plan, SLEUTEL);
    opslag.documenten = opslag.documenten.map((d) => ({ ...d, soort: 'overig' as const }));

    expect(statusVoorWeigering(await fout(indienen.indienen(KEES, 'M-1', plan, SLEUTEL)))).toBe(409);
    expect(opslag.documenten).toHaveLength(1);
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
