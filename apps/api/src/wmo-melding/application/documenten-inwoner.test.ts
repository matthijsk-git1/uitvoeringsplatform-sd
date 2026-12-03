import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { DocumentenVoorDeInwoner } from './documenten-inwoner.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Golden case GC-068 en randgevallen bij documenten in het portaal (R-018; besluiten-briefing-d.md punt 7;
// ADR-0030). Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1 (Kees), toegewezen aan C-15. DOC-2 is
// een medisch advies van een externe partij, niet vrijgegeven; DOC-3 een offerte, vrijgegeven op
// 2026-10-30. M-2 is van P-1 met DOC-4, vrijgegeven. P-2 (Marieke) is geen cliënt bij M-1.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };
const advies = new TextEncoder().encode('%PDF-1.7 synthetisch medisch advies');
const offerte = new TextEncoder().encode('%PDF-1.7 synthetische offerte');

async function opzet() {
  const opslag = new GeheugenDocumentopslag();
  const document = async (id: string, melding: string, soort: 'medisch advies' | 'offerte', inhoud: Uint8Array) => {
    const bewaard = await opslag.bewaar(vlietdorp, inhoud);
    return {
      id,
      melding,
      soort,
      herkomst: 'externe partij' as const,
      onderwerp: soort === 'offerte' ? 'traplift' : 'mobiliteit',
      mediatype: 'application/pdf' as const,
      grootte: bewaard.grootte,
      sha256: bewaard.sha256,
      objectsleutel: bewaard.sleutel,
      objectversie: bewaard.versie,
      toegevoegdDoor: 'C-15',
      toegevoegdOp: '2026-10-19T10:00:00.000Z',
    };
  };
  opslag.documenten = [
    { ...(await document('DOC-2', 'M-1', 'medisch advies', advies)), vrijgegeven: null },
    {
      ...(await document('DOC-3', 'M-1', 'offerte', offerte)),
      vrijgegeven: { door: 'C-15', tijdstip: '2026-10-30T10:00:00.000Z' },
    },
    {
      ...(await document('DOC-4', 'M-2', 'offerte', offerte)),
      vrijgegeven: { door: 'C-15', tijdstip: '2026-10-30T10:00:00.000Z' },
    },
  ];
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) =>
      ['M-1', 'M-2'].includes(melding) && persoon === 'P-1' ? ['cliënt'] : [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  return { opslag, documenten: new DocumentenVoorDeInwoner(portaal, opslag, opslag) };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenDocumentopslag) => opslag.audit.map((a) => a.regel);

describe('documenten in het portaal (golden case GC-068)', () => {
  it('GC-068: P-1 vraagt het niet vrijgegeven DOC-2 op: 404, geen inhoud, raadplegen geweigerd op het document', async () => {
    const { opslag, documenten } = await opzet();

    const weigering = await fout(documenten.ophalen(KEES, 'M-1', 'DOC-2'));

    expect(String(statusVoorWeigering(weigering))).toBe('404');
    expect(String(weigering)).not.toContain('DOC-2');
    expect(String(weigering)).not.toContain('mobiliteit');
    expect(regels(opslag)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'raadplegen geweigerd',
        objecttype: 'document',
        objectId: 'DOC-2',
        doel: 'eigen zaak volgen',
      },
    ]);
  });
});

describe('documenten in het portaal: randgevallen (R-018)', () => {
  it('de lijst: alleen wat is vrijgegeven, zonder herkomst; per document een auditregel', async () => {
    const { opslag, documenten } = await opzet();

    const lijst = await documenten.lijst(KEES, 'M-1');

    expect(lijst).toEqual([
      {
        id: 'DOC-3',
        soort: 'offerte',
        onderwerp: 'traplift',
        mediatype: 'application/pdf',
        grootte: offerte.byteLength,
        gedeeldOp: '2026-10-30T10:00:00.000Z',
      },
    ]);
    expect(regels(opslag).map((r) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel])).toEqual([
      ['P-1', 'raadplegen', 'document', 'DOC-3', 'eigen zaak volgen'],
    ]);
  });

  it('een vrijgegeven document ophalen: de inhoud, dan de auditregel', async () => {
    const { opslag, documenten } = await opzet();

    expect(await documenten.ophalen(KEES, 'M-1', 'DOC-3')).toEqual({
      id: 'DOC-3',
      mediatype: 'application/pdf',
      inhoud: offerte,
    });
    expect(regels(opslag).map((r) => [r.handeling, r.objectId])).toEqual([['raadplegen', 'DOC-3']]);
  });

  it('niet de cliënt: 404, ook voor een vrijgegeven document; een document bij een andere melding: op de melding', async () => {
    const { opslag, documenten } = await opzet();

    expect(statusVoorWeigering(await fout(documenten.lijst(MARIEKE, 'M-1')))).toBe(404);
    expect(statusVoorWeigering(await fout(documenten.ophalen(MARIEKE, 'M-1', 'DOC-3')))).toBe(404);
    expect(statusVoorWeigering(await fout(documenten.ophalen(KEES, 'M-1', 'DOC-4')))).toBe(404);

    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['P-2', 'persoon', 'raadplegen geweigerd', 'melding', 'M-1'],
      ['P-2', 'persoon', 'raadplegen geweigerd', 'document', 'DOC-3'],
      ['P-1', 'persoon', 'raadplegen geweigerd', 'melding', 'M-1'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregels noemen de inlog met actortype inlog', async () => {
    const { opslag, documenten } = await opzet();
    const onbekend = {
      id: 'u-onbekend',
      gemeente: vlietdorp,
      rollen: ['inwoner'],
      bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE),
    };

    expect(statusVoorWeigering(await fout(documenten.lijst(onbekend, 'M-1')))).toBe(404);
    expect(statusVoorWeigering(await fout(documenten.ophalen(onbekend, 'M-1', 'DOC-3')))).toBe(404);

    expect(regels(opslag).map((r) => [r.actor, r.actortype, r.handeling, r.objecttype, r.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'raadplegen geweigerd', 'melding', 'M-1'],
      ['u-onbekend', 'inlog', 'raadplegen geweigerd', 'document', 'DOC-3'],
    ]);
  });
});
