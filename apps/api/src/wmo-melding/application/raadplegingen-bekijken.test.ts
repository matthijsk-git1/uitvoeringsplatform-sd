import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { Auditspoor } from '../domain/raadpleging.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeenInwoner } from './melding-indienen.js';
import { RAADPLEGINGEN_VELDEN, RaadplegingenBekijken } from './raadplegingen-bekijken.js';

// R-024 (ADR-0036). Kees is P-1 en bekend bij de gemeente; Marieke niet. Gemeente Vlietdorp; ID's synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };

const spoor = (deel: Partial<Auditspoor>): Auditspoor => ({
  tijdstip: '2026-11-18T10:00:00Z',
  actor: 'C-15',
  actortype: 'medewerker',
  handeling: 'raadplegen',
  doel: 'onderzoek',
  objecttype: 'melding',
  melding: { id: 'M-1', meldingsdatum: '2026-11-02' },
  rolInZaak: 'cliënt',
  ...deel,
});

function opzet(sporen: Auditspoor[]) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const gevraagd: string[] = [];
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => (bsn === TESTBSN_A ? 'P-1' : undefined),
    rollenBij: async () => [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  const bekijken = new RaadplegingenBekijken(portaal, {
    binnen: async (gemeente, werk) =>
      werk({
        sporenVan: async (persoon) => {
          gevraagd.push(persoon);
          return sporen;
        },
        schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
      }),
  });
  return { bekijken, audit, gevraagd };
}

describe('R-024 wie zag mijn gegevens: de use case', () => {
  it('geeft de regels per dag samengevat, met één auditregel per opvraging', async () => {
    const { bekijken, audit, gevraagd } = opzet([spoor({}), spoor({ tijdstip: '2026-11-18T11:00:00Z' })]);
    expect(await bekijken.bekijk(KEES)).toEqual([
      {
        datum: '2026-11-18',
        rol: 'consulent',
        wat: 'bekeken',
        doel: 'het onderzoek naar uw situatie',
        aantal: 2,
        meldingsdatum: '2026-11-02',
      },
    ]);
    expect(gevraagd).toEqual(['P-1']);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'raadplegingen',
          objectId: 'P-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });

  it('de eigen regels als inlog tellen als eigen (WZ5 A)', async () => {
    const { bekijken } = opzet([spoor({ actortype: 'inlog', actor: 'u-kees', doel: 'eigen zaak volgen' })]);
    expect(await bekijken.bekijk(KEES)).toEqual([]);
  });

  it('zonder persoon in de gemeente: een lege lijst, niets geraadpleegd en geen auditregel', async () => {
    const { bekijken, audit, gevraagd } = opzet([spoor({})]);
    expect(await bekijken.bekijk(MARIEKE)).toEqual([]);
    expect(gevraagd).toEqual([]);
    expect(audit).toEqual([]);
  });

  it.each([[['consulent']], [['teamleider']], [[]]])('zonder de rol inwoner (%j): GeenInwoner', async (rollen) => {
    const { bekijken, audit } = opzet([spoor({})]);
    await expect(bekijken.bekijk({ ...KEES, rollen })).rejects.toBeInstanceOf(GeenInwoner);
    expect(audit).toEqual([]);
  });

  it('geeft precies de vaste velden terug, ook als de opslag meer meegeeft', async () => {
    const meer = { ...spoor({}), naam: 'Fatima', team: 'Team Noord', bsn: TESTBSN_A } as Auditspoor;
    const { bekijken } = opzet([meer]);
    const [regel] = await bekijken.bekijk(KEES);
    expect(Object.keys(regel ?? {}).sort()).toEqual([...RAADPLEGINGEN_VELDEN].sort());
    expect(RAADPLEGINGEN_VELDEN).toEqual(['datum', 'rol', 'wat', 'doel', 'aantal', 'meldingsdatum']);
    expect(JSON.stringify(regel)).not.toMatch(/Fatima|Team Noord|C-15|M-1|T10:00/);
  });
});
