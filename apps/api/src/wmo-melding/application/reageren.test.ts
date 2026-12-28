import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { CorrectieVragen } from './correctie-vragen.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { VerslagReageren } from './verslag-reageren.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-057 en GC-062: de inwoner reageert op het verslag (R-015, R-016; besluiten-briefing-d.md
// punt 4, 8, 12 en 20; ADR-0029). Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1 (Kees de Hoop),
// toegewezen aan C-15, status in behandeling. V-1 versie 1 is op 2026-10-26 verstrekt aan P-1. P-2 (Marieke)
// deed geen melding bij M-1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const VERSTREKT = '2026-10-26T09:00:00.000Z';

const onderwerp = (letter: string): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: `Synthetisch: onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: 'gesprek 2026-10-19',
});

function opzet() {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.zetConcept('M-1', 'V-1', LETTERS.map(onderwerp));
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: VERSTREKT, verstrektAan: 'P-1', onderwerpen: LETTERS.map(onderwerp) },
  ]);
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) => (melding === 'M-1' && persoon === 'P-1' ? ['cliënt'] : []),
    zaak: async (_g, id) =>
      id === 'M-1'
        ? {
            id,
            zaaknummer: zaaknummerBij(id),
            meldingsdatum: '2026-09-28',
            status: 'in behandeling',
            hulpvraag: null,
            eersteVerstrekking: opslag.versies.get('V-1')?.[0]?.verstrektOp ?? null,
            persoonlijkePlannen: [],
          }
        : undefined,
    meldingenAlsCliënt: async () => [],
  };
  const zaakAudit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  return {
    opslag,
    reageren: new VerslagReageren(portaal, opslag, () => '2026-10-28T10:00:00.000Z'),
    corrigeren: new CorrectieVragen(
      portaal,
      opslag,
      () => '2026-10-28T10:00:00.000Z',
      () => 'CV-1',
    ),
    /** De consulent verstrekt versie 2 (R-017). */
    verstrekVersie2: () =>
      void opslag.versies.set('V-1', [
        ...(opslag.versies.get('V-1') ?? []),
        {
          versie: 2,
          verstrektOp: '2026-10-28T09:00:00.000Z',
          verstrektAan: 'P-1',
          onderwerpen: LETTERS.map(onderwerp),
        },
      ]),
    concept: new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
    mijnZaak: new EigenZaakInzien(
      portaal,
      { schrijf: async (gemeente, regel) => void zaakAudit.push({ gemeente, regel }) },
      () => kalenderdatum('2026-10-28'),
    ),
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

const regels = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel);

describe('reageren op het verslag (golden cases GC-057 en GC-062)', () => {
  it('GC-057: P-1 zegt alleen dat het verslag klopt: oplossing en aanvraag niet opgegeven, geen aanvraag', async () => {
    const { opslag, reageren: r, concept } = opzet();

    const gereageerd = await r.reageren(KEES, 'M-1', { verslag: 'klopt' });
    const naReageren = regels(opslag);

    expect(gereageerd).toMatchObject({ melding: 'M-1', verslag: 'V-1', versie: 1 });
    expect(opslag.reacties).toEqual([
      {
        verslag: 'V-1',
        versie: 1,
        persoon: 'P-1',
        reactie: {
          verslag: 'klopt',
          oplossing: 'niet opgegeven',
          aanvraag: 'niet opgegeven',
          tijdstip: '2026-10-28T10:00:00.000Z',
        },
      },
    ]);
    const versie = (await concept.inzien(C15, 'M-1')).versies[0];
    expect(versie).toMatchObject({ versie: 1, status: 'verstrekt' });
    expect(versie?.reactie).toMatchObject({ verslag: 'klopt', oplossing: 'niet opgegeven' });
    expect(opslag.meldingen[0]?.status).toBe('in behandeling');
    expect(naReageren).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'reageren',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'reageren op eigen zaak',
      },
    ]);
  });

  it('GC-062: klopt, niet eens met de oplossing en wil aanvragen; aanvragen is mogelijk, er is nog geen aanvraag', async () => {
    const { opslag, reageren: r, mijnZaak } = opzet();

    await r.reageren(KEES, 'M-1', { verslag: 'klopt', oplossing: 'niet eens', aanvraag: 'wil aanvragen' });

    expect(opslag.reacties.map((x) => [x.versie, x.reactie.verslag, x.reactie.oplossing, x.reactie.aanvraag])).toEqual([
      [1, 'klopt', 'niet eens', 'wil aanvragen'],
    ]);
    expect(regels(opslag)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'reageren',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'reageren op eigen zaak',
      },
    ]);
    // Aanvragen is mogelijk omdat het onderzoek is uitgevoerd (lid 9); de aanvraag zelf hoort bij briefing E.
    const zaak = await mijnZaak.inzien(KEES, 'M-1');
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: true, reden: 'onderzoek uitgevoerd' });
    const beschikbareHandelingen = zaak.aanvragenMogelijk.mogelijk ? ['aanvragen'] : [];
    expect(beschikbareHandelingen).toEqual(['aanvragen']);
    expect(zaak.id).toBe('M-1');
    expect(opslag.reacties[0]?.persoon).toBe('P-1');
  });
});

describe('reageren: randgevallen (R-015, ADR-0029)', () => {
  it('een tweede reactie is een nieuwe rij; de laatste telt', async () => {
    const { opslag, reageren: r, concept } = opzet();

    await r.reageren(KEES, 'M-1', { verslag: 'klopt' });
    await r.reageren(KEES, 'M-1', { verslag: 'klopt niet', oplossing: 'eens' });

    expect(opslag.reacties).toHaveLength(2);
    expect((await concept.inzien(C15, 'M-1')).versies[0]?.reactie).toMatchObject({
      verslag: 'klopt niet',
      oplossing: 'eens',
    });
  });

  it('niet de cliënt: 404 met een auditregel reageren geweigerd, niets bewaard', async () => {
    const { opslag, reageren: r } = opzet();

    const weigering = await fout(r.reageren(MARIEKE, 'M-1', { verslag: 'klopt' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(opslag.reacties).toEqual([]);
    expect(regels(opslag).map((x) => [x.actor, x.actortype, x.handeling, x.objecttype])).toEqual([
      ['P-2', 'persoon', 'reageren geweigerd', 'verslag'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const { opslag, reageren: r } = opzet();
    const onbekend = {
      id: 'u-onbekend',
      gemeente: vlietdorp,
      rollen: ['inwoner'],
      bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE),
    };

    expect(statusVoorWeigering(await fout(r.reageren(onbekend, 'M-1', { verslag: 'klopt' })))).toBe(404);
    expect(opslag.reacties).toEqual([]);
    expect(regels(opslag).map((x) => [x.actor, x.actortype, x.handeling, x.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'reageren geweigerd', 'V-1'],
    ]);
  });

  it('een onbekend antwoord 422; zonder verstrekte versie 404', async () => {
    const { opslag, reageren: r } = opzet();

    expect(statusVoorWeigering(await fout(r.reageren(KEES, 'M-1', { verslag: 'misschien' })))).toBe(422);
    opslag.versies.clear();
    expect(statusVoorWeigering(await fout(r.reageren(KEES, 'M-1', { verslag: 'klopt' })))).toBe(404);
    expect(opslag.reacties).toEqual([]);
  });
});

describe('een versie die intussen is vervangen (golden case GC-209; AUD-025)', () => {
  it('GC-209: klopt en een correctieverzoek op versie 1 terwijl versie 2 er is: geweigerd, met een auditregel', async () => {
    const { opslag, reageren: r, corrigeren, verstrekVersie2 } = opzet();
    verstrekVersie2();

    const reactie = await fout(r.reageren(KEES, 'M-1', { verslag: 'klopt', versie: 1 }));
    const correctie = await fout(corrigeren.vragen(KEES, 'M-1', { tekst: 'Geheim', versie: 1 }));

    for (const weigering of [reactie, correctie]) {
      expect(statusVoorWeigering(weigering)).toBe(409);
      expect(weigering).toMatchObject({ reden: 'verslag veranderd' });
    }
    expect(opslag.reacties).toEqual([]);
    expect(opslag.correctieverzoeken).toEqual([]);
    expect(opslag.taken).toEqual([]);
    expect(regels(opslag).map((g) => [g.actor, g.handeling, g.objecttype, g.objectId])).toEqual([
      ['P-1', 'reageren geweigerd', 'verslag', 'V-1'],
      ['P-1', 'correctie vragen geweigerd', 'verslag', 'V-1'],
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('Geheim');

    expect(await r.reageren(KEES, 'M-1', { verslag: 'klopt', versie: 2 })).toMatchObject({ versie: 2 });
    expect(await corrigeren.vragen(KEES, 'M-1', { tekst: 'x', versie: 2 })).toMatchObject({ versie: 2 });
  });

  it('zonder versie telt de laatste, zoals een scherm van vóór de uitrol het stuurt', async () => {
    const { reageren: r, corrigeren, verstrekVersie2 } = opzet();
    verstrekVersie2();
    expect(await r.reageren(KEES, 'M-1', { verslag: 'klopt' })).toMatchObject({ versie: 2 });
    expect(await corrigeren.vragen(KEES, 'M-1', { tekst: 'x' })).toMatchObject({ versie: 2 });
  });

  it('niet de cliënt: 404, ook met een oude versie; zo is niet te zien dat er een nieuwe is', async () => {
    const { reageren: r, corrigeren } = opzet();
    expect(statusVoorWeigering(await fout(r.reageren(MARIEKE, 'M-1', { verslag: 'klopt', versie: 7 })))).toBe(404);
    expect(statusVoorWeigering(await fout(corrigeren.vragen(MARIEKE, 'M-1', { tekst: 'x', versie: 7 })))).toBe(404);
  });
});
