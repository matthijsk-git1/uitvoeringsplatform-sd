import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { MeldingAanAnderTeam } from './melding-aan-ander-team.js';
import { InvoerMetReden, MeldingHerverdelen, ToewijzingVeranderd } from './melding-herverdelen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { MeldingVerdelen } from './melding-verdelen.js';

// R-010 en R-022 (AUD-017; ADR-0027 en ADR-0035, aanvulling 2026-12-25): de teamleider brengt een melding met een reden naar een
// ander team van de Wmo. Teams, medewerkers en nummers zijn synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const NU = '2026-11-16T09:00:00.000Z';
const tara = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
const zoe = { id: 'TL-2', gemeente: vlietdorp, rollen: ['teamleider'] };

const melding = (deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id: 'M-1',
  meldingsdatum: '2026-11-02',
  team: 'T-V1',
  wijkcode: null,
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  ...deel,
});

function opzet(meldingen = [melding()]) {
  const opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = meldingen;
  opslag.teams = [
    { id: 'T-V1', naam: 'Team Noord', domein: 'wmo' },
    { id: 'T-V2', naam: 'Team Zuid', domein: 'wmo' },
    { id: 'T-V3', naam: 'Team Leeg', domein: 'wmo' },
    { id: 'T-J1', naam: 'Jeugdteam', domein: 'jeugd' },
  ];
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'TL-2', rol: 'teamleider' },
    { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
    { team: 'T-V3', medewerker: 'C-20', rol: 'consulent' },
  ];
  return { opslag, naarTeam: new MeldingAanAnderTeam(opslag, () => NU) };
}

const REDEN = { van: 'C-15', naar: 'T-V2', reden: 'hoort bij een ander team' };
const handelingen = (opslag: GeheugenVerdeelopslag) => opslag.audit.map((a) => a.regel.handeling);

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('een melding naar een ander team (R-010, AUD-017)', () => {
  it('GC-236: M-1 gaat van Team Noord naar Team Zuid, zonder consulent; de reden staat in de geschiedenis', async () => {
    const { opslag, naarTeam } = opzet();
    opslag.regels = [{ id: 'VR-2', versie: 1, team: 'T-V2', soort: 'caseload' }];

    expect(await naarTeam.draagOver(tara, 'M-1', REDEN)).toEqual({ melding: 'M-1', team: 'T-V2' });

    expect(opslag.meldingen[0]).toMatchObject({
      id: 'M-1',
      team: 'T-V2',
      toegewezenAan: null,
      status: 'in behandeling',
      meldingsdatum: '2026-11-02',
    });
    expect(opslag.toewijzingen).toEqual([
      {
        melding: 'M-1',
        soort: 'ander team',
        consulent: null,
        vanTeam: 'T-V1',
        naarTeam: 'T-V2',
        reden: 'hoort bij een ander team',
        toelichting: null,
        tijdstip: NU,
        actor: 'TL-1',
      },
    ]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'TL-1',
          actortype: 'medewerker',
          handeling: 'aan ander team overdragen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'werk verdelen',
        },
      },
    ]);

    // Het systeem verdeelt haar niet, ook al heeft Team Zuid een verdeelregel: dat doet de teamleider van Team Zuid.
    const verdeeld = await new MeldingVerdelen(opslag, () => NU).verdeel(vlietdorp, 'M-1');
    expect(verdeeld.uitkomst).toBe('al verdeeld');
    const herverdelen = new MeldingHerverdelen(opslag, () => NU);
    // Zonder reden: na de overdracht is er niemand van wie de melding weggaat (AUD-067).
    const poging = { van: null, naar: 'C-20' };
    expect(String(statusVoorWeigering(await fout(herverdelen.herverdeel(tara, 'M-1', poging))))).toBe('404');
    await herverdelen.herverdeel(zoe, 'M-1', poging);
    expect(opslag.meldingen[0]?.toegewezenAan).toBe('C-20');
  });

  it('een melding die nog bij niemand ligt, kan ook naar een ander team', async () => {
    const { opslag, naarTeam } = opzet([melding({ toegewezenAan: null, status: 'nieuw' })]);
    await naarTeam.draagOver(tara, 'M-1', { ...REDEN, van: null });
    expect(opslag.meldingen[0]).toMatchObject({ team: 'T-V2', toegewezenAan: null, status: 'nieuw' });
  });

  it.each([
    ['een consulent', { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] }, REDEN],
    ['de teamleider van het andere team', zoe, REDEN],
    ['naar een team dat niet bestaat', tara, { ...REDEN, naar: 'T-V9' }],
    ['naar een team van Jeugd', tara, { ...REDEN, naar: 'T-J1' }],
  ])('%s: 404 met een auditregel, en er verandert niets', async (_omschrijving, wie, invoer) => {
    const { opslag, naarTeam } = opzet();
    expect(await fout(naarTeam.draagOver(wie, 'M-1', invoer))).toBeInstanceOf(MeldingNietGevonden);
    expect(handelingen(opslag)).toEqual(['aan ander team overdragen geweigerd']);
    expect(opslag.meldingen[0]).toMatchObject({ team: 'T-V1', toegewezenAan: 'C-15' });
    expect(opslag.toewijzingen).toEqual([]);
  });

  it('een melding die niet bestaat: 404 met een auditregel', async () => {
    const { opslag, naarTeam } = opzet([]);
    expect(await fout(naarTeam.draagOver(tara, 'M-1', REDEN))).toBeInstanceOf(MeldingNietGevonden);
    expect(handelingen(opslag)).toEqual(['aan ander team overdragen geweigerd']);
  });

  it('ligt de melding intussen bij een ander: 409, vóór elke invoerfout', async () => {
    const { opslag, naarTeam } = opzet([melding({ toegewezenAan: 'C-16' })]);
    const weigering = await fout(naarTeam.draagOver(tara, 'M-1', { ...REDEN, reden: undefined }));
    expect(weigering).toBeInstanceOf(ToewijzingVeranderd);
    expect(statusVoorWeigering(weigering)).toBe(409);
    expect(handelingen(opslag)).toEqual(['aan ander team overdragen geweigerd']);
  });

  it.each([
    ['zonder team', { ...REDEN, naar: ' ' }, 'team ontbreekt'],
    ['het team waar ze al ligt', { ...REDEN, naar: 'T-V1' }, 'zaak ligt al bij dit team'],
    ['een team zonder teamleider', { ...REDEN, naar: 'T-V3' }, 'team zonder teamleider'],
    ['zonder reden', { ...REDEN, reden: undefined }, 'reden ontbreekt'],
    ['"anders" zonder toelichting', { ...REDEN, reden: 'anders' }, 'toelichting ontbreekt'],
  ])('%s: 422 met de reden en een auditregel', async (_omschrijving, invoer, reden) => {
    const { opslag, naarTeam } = opzet();
    const weigering = await fout(naarTeam.draagOver(tara, 'M-1', invoer));
    expect(weigering).toBeInstanceOf(InvoerMetReden);
    expect(weigering).toMatchObject({ reden });
    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(handelingen(opslag)).toEqual(['aan ander team overdragen geweigerd']);
    expect(opslag.toewijzingen).toEqual([]);
  });

  it('wacht de lock te lang: een auditregel bezet, en er verandert niets', async () => {
    const { opslag, naarTeam } = opzet();
    opslag.bezet.add('T-V1');
    await expect(naarTeam.draagOver(tara, 'M-1', REDEN)).rejects.toThrow();
    expect(handelingen(opslag)).toEqual(['aan ander team overdragen bezet']);
  });

  it('gaat de melding naar een ander team terwijl herverdelen op de lock wacht: 409, ook voor wie beide teams leidt', async () => {
    const { opslag } = opzet();
    opslag.teamleden.push({ team: 'T-V2', medewerker: 'TL-1', rol: 'teamleider' });
    opslag.bijVergrendelen = () => {
      opslag.meldingen = [melding({ team: 'T-V2' })];
    };
    const herverdelen = new MeldingHerverdelen(opslag, () => NU);
    const weigering = await fout(herverdelen.herverdeel(tara, 'M-1', { van: 'C-15', naar: 'C-20', reden: 'afwezig' }));
    expect(weigering).toBeInstanceOf(ToewijzingVeranderd);
  });
});
