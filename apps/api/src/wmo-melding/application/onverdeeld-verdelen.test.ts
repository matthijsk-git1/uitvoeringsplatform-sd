import { beforeEach, describe, expect, it } from 'vitest';
import { DatabaseOnbereikbaar } from '../../gemeente/gemeente-databases.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { soortOp } from '../domain/verdeelregel.js';
import { alsVersie, type Geheugenmelding, GeheugenVerdeelopslag } from './geheugen-verdeelopslag.testhulp.js';
import { MeldingVerdelen } from './melding-verdelen.js';
import { type Onverdeeld, type OnverdeeldLezer, OnverdeeldVerdelen } from './onverdeeld-verdelen.js';

// R-009 Opnieuw verdelen (ADR-0027, aanvulling 2026-12-25; AUD-045). Synthetische teams en ID's [A].
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);

let nu: string;
let opslag: GeheugenVerdeelopslag;
/** Wanneer elke melding binnenkwam. */
let ontvangen: Record<string, string>;
let verdelen: MeldingVerdelen;

const plek = (m: Onverdeeld) => `${m.ontvangenOp} ${m.id}`;
/** Zoals de query in `VerdeelOpslag`; die heeft haar eigen integratietest. */
const lezer: OnverdeeldLezer = {
  onverdeeld: async (_gemeente, voor, dag, hoogstens, na) =>
    opslag.meldingen
      .filter(
        (m) =>
          m.status === 'nieuw' &&
          m.toegewezenAan === null &&
          (ontvangen[m.id] ?? '') < voor &&
          !opslag.toewijzingen.some((t) => t.melding === m.id) &&
          soortOp(opslag.regels.filter((r) => r.team === m.team).map(alsVersie), dag) !== 'geen',
      )
      .map((m) => ({ id: m.id, ontvangenOp: ontvangen[m.id] ?? '' }))
      .sort((a, b) => plek(a).localeCompare(plek(b)))
      .filter((m) => na === undefined || plek(m) > plek(na))
      .slice(0, hoogstens),
};
const ronde = (met: Pick<MeldingVerdelen, 'verdeel'> = verdelen) =>
  new OnverdeeldVerdelen(lezer, met, () => nu).ronde(vlietdorp);

const melding = (id: string, team: string, deel: Partial<Geheugenmelding> = {}): Geheugenmelding => ({
  id,
  meldingsdatum: '2026-11-16',
  team,
  wijkcode: null,
  toegewezenAan: null,
  status: 'nieuw',
  ...deel,
});
const consulentVan = (id: string) => opslag.meldingen.find((m) => m.id === id)?.toegewezenAan;
const auditOver = (id: string) => opslag.audit.map((a) => a.regel).filter((r) => r.objectId === id);

beforeEach(() => {
  nu = '2026-11-16T09:00:00.000Z';
  ontvangen = {
    'M-1': '2026-11-16T08:54:00.000Z',
    'M-2': '2026-11-16T08:56:00.000Z',
    'M-3': '2026-11-16T08:30:00.000Z',
  };
  opslag = new GeheugenVerdeelopslag();
  opslag.meldingen = [melding('M-1', 'T-V1'), melding('M-2', 'T-V1'), melding('M-3', 'T-V2')];
  opslag.regels = [
    { id: 'VR-V1', versie: 1, team: 'T-V1', soort: 'caseload' },
    { id: 'VR-V2', versie: 1, team: 'T-V2', soort: 'caseload' },
  ];
  opslag.teamleden = [
    { team: 'T-V1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-V1', medewerker: 'C-15', rol: 'consulent' },
    { team: 'T-V2', medewerker: 'C-20', rol: 'consulent' },
  ];
  const dag = kalenderdatum('2026-11-16');
  opslag.afwezigheden = [{ medewerker: 'C-20', van: dag, totEnMet: dag }];
  verdelen = new MeldingVerdelen(opslag, () => nu);
});

describe('een melding alsnog verdelen (R-009; ADR-0027, aanvulling 2026-12-25)', () => {
  it('GC-235: wat niet verdeeld werd, komt na vijf minuten alsnog aan de beurt; wat al besloten is, blijft ongemoeid', async () => {
    opslag.meldingen.push(melding('M-4', 'T-V2'));
    ontvangen['M-4'] = '2026-11-16T08:20:00.000Z';
    await verdelen.verdeel(vlietdorp, 'M-4');
    expect(opslag.signalen).toMatchObject([{ melding: 'M-4', reden: 'niemand beschikbaar' }]);

    expect(await ronde()).toEqual({ verdeeld: ['M-3', 'M-1'], mislukt: [] });

    expect(consulentVan('M-1')).toBe('C-15');
    expect(opslag.toewijzingen.find((t) => t.melding === 'M-1')).toMatchObject({
      consulent: 'C-15',
      verdeelregel: { id: 'VR-V1', versie: 1 },
    });
    expect(auditOver('M-1')).toMatchObject([{ handeling: 'toewijzen', actortype: 'systeem', doel: 'werk verdelen' }]);
    expect(consulentVan('M-3')).toBeNull();
    expect(auditOver('M-3')).toMatchObject([{ handeling: 'toewijzen zonder consulent', actortype: 'systeem' }]);
    expect(consulentVan('M-2')).toBeNull();
    expect(auditOver('M-2')).toEqual([]);
    expect(opslag.signalen.map((s) => [s.melding, s.team, s.reden])).toEqual([
      ['M-4', 'T-V2', 'niemand beschikbaar'],
      ['M-3', 'T-V2', 'niemand beschikbaar'],
    ]);

    nu = '2026-11-16T09:05:00.000Z';
    expect(await ronde()).toEqual({ verdeeld: ['M-2'], mislukt: [] });
    expect(consulentVan('M-2')).toBe('C-15');
    for (const id of ['M-1', 'M-3', 'M-4']) expect(auditOver(id)).toHaveLength(1);
  });

  it('blijft het bij één melding mislukken, dan gaan de andere door en probeert de volgende ronde het opnieuw (LES-0033)', async () => {
    const fout = new Error('synthetische fout');
    let stuk = true;
    const metFout = {
      verdeel: async (gemeente: GemeenteId, id: string) => {
        if (stuk && id === 'M-3') throw fout;
        return verdelen.verdeel(gemeente, id);
      },
    };

    expect(await ronde(metFout)).toEqual({ verdeeld: ['M-1'], mislukt: [{ bericht: 'M-3', fout }] });

    stuk = false;
    expect((await ronde(metFout)).verdeeld).toEqual(['M-3']);
  });

  it('blijven er meer mislukken dan er in één ronde passen, dan komt de rest in de volgende ronde toch aan de beurt', async () => {
    // Een team dat op slot blijft, met honderd oudere meldingen dan die van het andere team.
    const vast = Array.from({ length: 100 }, (_, i) => `V-${String(i).padStart(3, '0')}`);
    opslag.meldingen = [...vast.map((id) => melding(id, 'T-V1')), melding('M-1', 'T-V1')];
    ontvangen = { ...Object.fromEntries(vast.map((id) => [id, '2026-11-16T07:00:00.000Z'])), 'M-1': ontvangen['M-1']! };
    const geprobeerd: string[] = [];
    const metSlot = {
      verdeel: async (gemeente: GemeenteId, id: string) => {
        geprobeerd.push(id);
        if (id.startsWith('V-')) throw new MeldingBezet();
        return verdelen.verdeel(gemeente, id);
      },
    };
    const rondes = new OnverdeeldVerdelen(lezer, metSlot, () => nu);

    expect((await rondes.ronde(vlietdorp)).mislukt).toHaveLength(100);
    expect(await rondes.ronde(vlietdorp)).toEqual({ verdeeld: ['M-1'], mislukt: [] });
    // Achteraan gekomen begint het weer bij de oudste.
    geprobeerd.length = 0;
    expect((await rondes.ronde(vlietdorp)).mislukt).toHaveLength(100);
    expect(geprobeerd).toEqual(vast);
  });

  it('is de database weg, dan stopt de ronde: elke volgende melding zou weer op een verbinding wachten', async () => {
    const geprobeerd: string[] = [];
    const weg = {
      verdeel: async (_gemeente: GemeenteId, id: string) => {
        geprobeerd.push(id);
        throw new DatabaseOnbereikbaar(new Error('synthetisch'));
      },
    };

    await expect(ronde(weg)).rejects.toBeInstanceOf(DatabaseOnbereikbaar);
    expect(geprobeerd).toEqual(['M-3']);
  });

  it('wees de teamleider haar intussen zelf toe, of is ze ingetrokken, dan verandert er niets', async () => {
    const traag: OnverdeeldLezer = {
      onverdeeld: async (...vraag) => {
        const gevonden = await lezer.onverdeeld(...vraag);
        // Precies tussen het zoeken en het verdelen.
        opslag.meldingen = opslag.meldingen.map((m) =>
          m.id === 'M-1' ? { ...m, toegewezenAan: 'C-20' } : { ...m, status: 'afgerond' },
        );
        return gevonden;
      },
    };

    expect(await new OnverdeeldVerdelen(traag, verdelen, () => nu).ronde(vlietdorp)).toEqual({
      verdeeld: [],
      mislukt: [],
    });
    expect(consulentVan('M-1')).toBe('C-20');
    expect(opslag.audit).toEqual([]);
    expect(opslag.signalen).toEqual([]);
  });
});
