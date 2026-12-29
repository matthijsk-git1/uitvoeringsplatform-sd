import { describe, expect, it, vi } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type * as RolDoel from '../../autorisatie/domain/rol-doel.js';
import type { MeldingGegevens } from './poorten.js';
import { GeenConsulent, WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';

// #289.1: de werkvoorraad toetst het doel `onderzoek` zelf (R-005, ADR-0024), niet alleen de rol. Nu hoort
// `onderzoek` bij `consulent` in DOELEN_PER_ROL; deze test doet alsof dat niet zo is, zodat het wegvallen van dat
// doel bij de consulent niet ongemerkt blijft. Alleen `toetsDoel` is vervangen, en alleen voor `onderzoek`.
vi.mock('../../autorisatie/domain/rol-doel.js', async (origineel) => {
  const echt: typeof RolDoel = await origineel();
  return {
    ...echt,
    toetsDoel: (rollen: readonly string[], doel: Parameters<typeof echt.toetsDoel>[1]) =>
      doel === 'onderzoek' ? { regel: 'R-005', toegestaan: false, rol: null } : echt.toetsDoel(rollen, doel),
  };
});

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const fatima = { id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] };
const M1: MeldingGegevens = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2026-11-02',
  toegewezenAan: 'u-fatima',
  status: 'nieuw',
  team: 'standaard',
};

describe('werkvoorraad bekijken: het doel (R-005)', () => {
  it('een consulent bij wie het doel onderzoek niet past: GeenConsulent, niets gelezen, geen auditregel (B1)', async () => {
    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const gelezen: string[] = [];
    const lezer = {
      signaalgrenzen: async () => [],
      toegewezenAan: async (_gemeente: GemeenteId, consulent: string) => {
        gelezen.push(consulent);
        return [M1];
      },
      haal: async () => M1,
      bijTeams: async () => [M1],
    };
    const schrijver = {
      schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
    };
    const werkvoorraad = new WerkvoorraadBekijken(lezer, schrijver, () => kalenderdatum('2026-11-16'));

    await expect(werkvoorraad.voor(fatima)).rejects.toBeInstanceOf(GeenConsulent);
    expect(gelezen).toEqual([]);
    expect(audit).toEqual([]);
  });
});
