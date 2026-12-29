import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';

// Golden cases GC-052 en GC-053: de consulent bereidt het gesprek voor met alleen de eigen melding
// (D-R01, R-011; besluiten-briefing-d.md punt 14; T3). Gemeente Vlietdorp; ID's synthetisch [A]. M-1
// en M-2 zijn beide van P-1 (Kees de Hoop); de persoon zit niet in deze opslag, en geen antwoord mag iets
// van P-1 bevatten.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };

const meldingen: MeldingGegevens[] = [
  {
    id: 'M-1',
    zaaknummer: '2027-000001',
    meldingsdatum: '2026-09-28',
    toegewezenAan: 'C-15',
    status: 'in behandeling',
    team: 'T-V1',
  },
  {
    id: 'M-2',
    zaaknummer: '2027-000002',
    meldingsdatum: '2025-03-03',
    toegewezenAan: 'C-20',
    status: 'afgerond',
    team: 'T-V1',
  },
];
const hulpvragen: Record<string, string> = { 'M-1': 'HV-1', 'M-2': 'HV-2' };

function opzet() {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const gelezenInhoud: string[] = [];
  const inzien = new MeldingInzien(
    {
      signaalgrenzen: async () => [],
      toegewezenAan: async (_g, consulent) => meldingen.filter((m) => m.toegewezenAan === consulent),
      haal: async (_g, id) => meldingen.find((m) => m.id === id),
      bijTeams: async (_g, teams) => meldingen.filter((m) => teams.includes(m.team)),
    },
    { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
    () => kalenderdatum('2026-10-19'),
    {
      inhoud: async (_g, id) => {
        gelezenInhoud.push(id);
        return {
          cliënt: null,
          reactietijden: [{ versie: 1, tijdstip: '2026-10-19T13:00:00Z' }],
          correctietijden: [{ ingediendOp: '2026-10-19T14:00:00Z', afgehandeldOp: null }],
          documenttijden: [{ toegevoegdOp: '2026-10-19T12:00:00Z', vrijgegevenOp: null }],
          hulpvraag: hulpvragen[id] ?? null,
          eersteVerstrekking: null,
          toewijzingen: [],
          taken: [],
        };
      },
    },
  );
  return { audit, gelezenInhoud, inzien };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('voorbereiden: alleen de eigen melding (golden cases GC-052 en GC-053)', () => {
  it('GC-052: C-15 ziet M-1 met hulpvraag HV-1, en niets van M-2; één auditregel raadplegen', async () => {
    const { audit, gelezenInhoud, inzien } = opzet();

    const antwoord = await inzien.inzien(C15, 'M-1');

    expect(antwoord).toMatchObject({ id: 'M-1', hulpvraag: 'HV-1', status: 'in behandeling' });
    expect(antwoord.verslagmomenten).toEqual([
      { dag: '2026-10-19', soort: 'correctieverzoek' },
      { dag: '2026-10-19', soort: 'reactie' },
    ]);
    expect(antwoord.documentmomenten).toEqual([{ dag: '2026-10-19', soort: 'toegevoegd' }]);
    expect(antwoord.onderzoek).toEqual({ uitgevoerdOp: null, dag: null, binnenTermijn: null });
    const tekst = JSON.stringify(antwoord);
    for (const iets of ['M-2', 'HV-2', 'afgerond', 'C-20']) expect(tekst).not.toContain(iets);
    expect(gelezenInhoud).toEqual(['M-1']);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
  });

  it('GC-053: M-2 van dezelfde inwoner is niet zichtbaar: 404 zonder gegevens van M-2 of P-1, raadplegen geweigerd', async () => {
    const { audit, gelezenInhoud, inzien } = opzet();

    const weigering = await fout(inzien.inzien(C15, 'M-2'));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['M-2', 'P-1', 'HV-2']) expect(String(weigering)).not.toContain(iets);
    // De inhoud wordt bij een weigering niet eens gelezen.
    expect(gelezenInhoud).toEqual([]);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'C-15',
          actortype: 'medewerker',
          handeling: 'raadplegen geweigerd',
          objecttype: 'melding',
          objectId: 'M-2',
          doel: 'onderzoek',
        },
      },
    ]);
  });
});
