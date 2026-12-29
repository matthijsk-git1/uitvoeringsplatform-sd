import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Status } from '../domain/status.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { MeldingOppakken, OPGEPAKT_VELDEN, OppakkenNietMogelijk } from './melding-oppakken.js';
import type { MeldingGegevens, StatusWijziging } from './poorten.js';
import { WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const fatima = { id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] };
const tara = { id: 'u-tara', gemeente: vlietdorp, rollen: ['teamleider'] };

function opzet(meldingen: MeldingGegevens[], opties: { gelijktijdigGewijzigd?: boolean } = {}) {
  const alle = meldingen.map((m) => ({ ...m }));
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async (_gemeente: GemeenteId, consulent: string) =>
      alle.filter((m) => m.toegewezenAan === consulent),
    haal: async (_gemeente: GemeenteId, id: string) => alle.find((m) => m.id === id),
    bijTeams: async (_gemeente: GemeenteId, teams: readonly string[]) => alle.filter((m) => teams.includes(m.team)),
  };
  // Als de adapter: status en auditregel samen, alleen als de melding nog in de verwachte staat is.
  const schrijver = {
    wijzigStatus: async (gemeente: GemeenteId, wijziging: StatusWijziging, regel: AuditRegel) => {
      const melding = alle.find((m) => m.id === wijziging.id);
      if (
        opties.gelijktijdigGewijzigd ||
        !melding ||
        melding.status !== wijziging.van ||
        melding.toegewezenAan !== wijziging.toegewezenAan
      ) {
        return false;
      }
      melding.status = wijziging.naar;
      audit.push({ gemeente, regel });
      return true;
    },
  };
  const auditSchrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  const vandaag = () => kalenderdatum('2026-11-16');
  return {
    alle,
    audit,
    oppakken: new MeldingOppakken(lezer, schrijver, auditSchrijver),
    werkvoorraad: new WerkvoorraadBekijken(lezer, auditSchrijver, vandaag),
  };
}

const melding = (id: string, status: Status, toegewezenAan: string | null = 'u-fatima'): MeldingGegevens => ({
  id,
  zaaknummer: zaaknummerBij(id),
  meldingsdatum: '2026-11-02',
  toegewezenAan,
  status,
  team: 'standaard',
});

describe('melding oppakken (R-004)', () => {
  it('GC-012: een nieuwe, toegewezen melding: in behandeling, met een auditregel oppakken en doel onderzoek', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-1', 'nieuw')]);

    expect(await oppakken.pakOp(fatima, 'M-1')).toEqual({ id: 'M-1', status: 'in behandeling' });
    expect(alle[0]?.status).toBe('in behandeling');
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'oppakken',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
  });

  it('GC-013: al in behandeling: hetzelfde antwoord, geen nieuwe auditregel (S4)', async () => {
    const { oppakken, audit } = opzet([melding('M-1', 'in behandeling')]);

    expect(await oppakken.pakOp(fatima, 'M-1')).toEqual({ id: 'M-1', status: 'in behandeling' });
    expect(audit).toEqual([]);
  });

  it('GC-014: afgerond: geweigerd als conflict, status blijft, auditregel oppakken geweigerd', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-1', 'afgerond')]);

    await expect(oppakken.pakOp(fatima, 'M-1')).rejects.toBeInstanceOf(OppakkenNietMogelijk);
    expect(alle[0]?.status).toBe('afgerond');
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'oppakken geweigerd',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'onderzoek',
        },
      },
    ]);
  });

  it('GC-015: oppakken verandert de termijn niet: einddatum 2026-11-23 en let op, voor en na', async () => {
    const { oppakken, werkvoorraad } = opzet([
      {
        id: 'M-3',
        zaaknummer: '2027-000003',
        meldingsdatum: '2026-10-12',
        toegewezenAan: 'u-fatima',
        status: 'nieuw',
        team: 'standaard',
      },
    ]);
    const m3 = async () =>
      (await werkvoorraad.voor(fatima, kalenderdatum('2026-11-16'))).meldingen.find((m) => m.id === 'M-3');

    expect(await m3()).toMatchObject({
      status: 'nieuw',
      einddatum: '2026-11-23',
      termijnstatus: 'let op',
      resterendeDagen: 7,
    });
    const opgepakt = await oppakken.pakOp(fatima, 'M-3');
    expect(opgepakt).toEqual({ id: 'M-3', status: 'in behandeling' });
    // ADR-0024 P6: de vaste velden van het antwoord.
    expect(Object.keys(opgepakt).sort()).toEqual([...OPGEPAKT_VELDEN].sort());
    expect(await m3()).toMatchObject({
      status: 'in behandeling',
      einddatum: '2026-11-23',
      termijnstatus: 'let op',
      resterendeDagen: 7,
    });
  });

  it('een melding van een collega: niet gevonden, status blijft, auditregel oppakken geweigerd', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-2', 'nieuw', 'u-daan')]);

    await expect(oppakken.pakOp(fatima, 'M-2')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(alle[0]?.status).toBe('nieuw');
    expect(audit).toEqual([
      {
        gemeente: 'vlietdorp',
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'oppakken geweigerd',
          objecttype: 'melding',
          objectId: 'M-2',
          doel: 'onderzoek',
        },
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

  it('zonder rol consulent, ook als de melding aan je is toegewezen: niet gevonden, status blijft, auditregel (ADR-0020)', async () => {
    const { oppakken, alle, audit } = opzet([melding('M-6', 'nieuw', 'u-tara')]);

    await expect(oppakken.pakOp(tara, 'M-6')).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(alle[0]?.status).toBe('nieuw');
    expect(audit.map((a) => [a.regel.actor, a.regel.handeling])).toEqual([['u-tara', 'oppakken geweigerd']]);
  });

  it('gelijktijdig gewijzigd (status of toewijzing): conflict, geen auditregel oppakken', async () => {
    const { oppakken, audit } = opzet([melding('M-1', 'nieuw')], { gelijktijdigGewijzigd: true });

    await expect(oppakken.pakOp(fatima, 'M-1')).rejects.toBeInstanceOf(OppakkenNietMogelijk);
    expect(audit.map((a) => a.regel.handeling)).toEqual(['oppakken geweigerd']);
  });
});
