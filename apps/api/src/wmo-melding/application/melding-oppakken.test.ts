import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import type { Status } from '../domain/status.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { MeldingOppakken, OppakkenNietMogelijk } from './melding-oppakken.js';
import type { MeldingGegevens, StatusWijziging } from './poorten.js';

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const fatima = { id: 'u-fatima', gemeente: vlietdorp };

function opzet(meldingen: MeldingGegevens[], opties: { gelijktijdigGewijzigd?: boolean } = {}) {
  const alle = meldingen.map((m) => ({ ...m }));
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const lezer = {
    toegewezenAan: async (_gemeente: GemeenteId, consulent: string) => alle.filter((m) => m.toegewezenAan === consulent),
    haal: async (_gemeente: GemeenteId, id: string) => alle.find((m) => m.id === id),
  };
  // Als de adapter: status en auditregel samen, alleen als de melding nog in de verwachte staat is.
  const schrijver = {
    wijzigStatus: async (gemeente: GemeenteId, wijziging: StatusWijziging, regel: AuditRegel) => {
      const melding = alle.find((m) => m.id === wijziging.id);
      if (opties.gelijktijdigGewijzigd || !melding || melding.status !== wijziging.van || melding.toegewezenAan !== wijziging.toegewezenAan) {
        return false;
      }
      melding.status = wijziging.naar;
      audit.push({ gemeente, regel });
      return true;
    },
  };
  const auditSchrijver = { schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }) };
  return { alle, audit, oppakken: new MeldingOppakken(lezer, schrijver, auditSchrijver) };
}

const melding = (id: string, status: Status, toegewezenAan: string | null = 'u-fatima'): MeldingGegevens => ({
  id,
  meldingsdatum: '2026-11-02',
  toegewezenAan,
  status,
});

describe('melding oppakken (R-004)', () => {
  it('een nieuwe, toegewezen melding: in behandeling, met een auditregel oppakken en doel melding behandelen', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-1', 'nieuw')]);

    expect(await oppakken.pakOp(fatima, 'M-1')).toEqual({ id: 'M-1', status: 'in behandeling' });
    expect(alle[0]?.status).toBe('in behandeling');
    expect(audit).toEqual([
      { gemeente: 'vlietdorp', regel: { actor: 'u-fatima', handeling: 'oppakken', objecttype: 'melding', objectId: 'M-1', doel: 'melding behandelen' } },
    ]);
  });

  it('al in behandeling: hetzelfde antwoord, geen nieuwe auditregel (S4)', async () => {
    const { oppakken, audit } = opzet([melding('M-1', 'in behandeling')]);

    expect(await oppakken.pakOp(fatima, 'M-1')).toEqual({ id: 'M-1', status: 'in behandeling' });
    expect(audit).toEqual([]);
  });

  it('afgerond: geweigerd als conflict, status blijft, auditregel oppakken geweigerd', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-1', 'afgerond')]);

    await expect(oppakken.pakOp(fatima, 'M-1')).rejects.toBeInstanceOf(OppakkenNietMogelijk);
    expect(alle[0]?.status).toBe('afgerond');
    expect(audit.map((a) => a.regel.handeling)).toEqual(['oppakken geweigerd']);
  });

  it('een melding van een collega: niet gevonden, status blijft, auditregel oppakken geweigerd', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-2', 'nieuw', 'u-daan')]);

    await expect(oppakken.pakOp(fatima, 'M-2')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(alle[0]?.status).toBe('nieuw');
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: { actor: 'u-fatima', handeling: 'oppakken geweigerd', objecttype: 'melding', objectId: 'M-2', doel: 'melding behandelen' },
      },
    ]);
  });

  it('een niet-toegewezen melding: niet gevonden', async () => {
    const { oppakken } = opzet([melding('M-4', 'nieuw', null)]);

    await expect(oppakken.pakOp(fatima, 'M-4')).rejects.toBeInstanceOf(MeldingNietGevonden);
  });

  it('een onbekende melding: hetzelfde antwoord, ook met een auditregel', async () => {
    const { oppakken, audit } = opzet([]);

    await expect(oppakken.pakOp(fatima, 'M-404')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['oppakken geweigerd']);
  });

  it('gelijktijdig gewijzigd (status of toewijzing): conflict, geen auditregel oppakken', async () => {
    const { oppakken, audit } = opzet([melding('M-1', 'nieuw')], { gelijktijdigGewijzigd: true });

    await expect(oppakken.pakOp(fatima, 'M-1')).rejects.toBeInstanceOf(OppakkenNietMogelijk);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['oppakken geweigerd']);
  });
});
