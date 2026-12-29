import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { bepaalOnderzoekstermijn } from '../domain/onderzoekstermijn.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingInzien } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { TeamwerkvoorraadBekijken } from './teamwerkvoorraad-bekijken.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';
import { WerkvoorraadBekijken } from './werkvoorraad-bekijken.js';
import { geenOpenKennisgevingen } from './open-kennisgevingen.testhulp.js';

// Golden cases in voorbereiding: termijnstatus, sortering, onderzoek uitgevoerd en feestdagen 2028 (R-001, R-002,
// R-003, R-013). Gemeente Vlietdorp; ID's synthetisch [A], zoals in de cases. De use cases draaien met de
// geheugenopslag, zoals in werkvoorraad.test.ts, teamwerkvoorraad.test.ts en verstrekken.test.ts.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
// [A] De teamleider van team T-V1; de cases noemen geen ID.
const TL = { id: 'TL-V1', gemeente: vlietdorp, rollen: ['teamleider'] };

const vol = (letter: string): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: `Synthetisch: uitkomst onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: 'gesprek 2026-10-19',
});

/**
 * Werkvoorraad, teamwerkvoorraad en melding inzien op één geheugenopslag. De eerste verstrekking komt uit de opslag
 * zelf (R-013), zoals de echte opslag `eersteVerstrekking` vult.
 */
function opzet(opslag: GeheugenVerslagopslag, vandaag: Kalenderdatum) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const eersteVerstrekking = (melding: string): string | null => {
    const verslag = opslag.verslagen.get(melding);
    return (verslag === undefined ? undefined : opslag.versies.get(verslag)?.[0]?.verstrektOp) ?? null;
  };
  const metVerstrekking = (m: MeldingGegevens): MeldingGegevens => ({
    ...m,
    eersteVerstrekking: eersteVerstrekking(m.id),
  });
  const lezer = {
    signaalgrenzen: async () => [],
    toegewezenAan: async (_g: GemeenteId, consulent: string) =>
      opslag.meldingen.filter((m) => m.toegewezenAan === consulent).map(metVerstrekking),
    haal: async (_g: GemeenteId, id: string) => {
      const m = opslag.meldingen.find((x) => x.id === id);
      return m && metVerstrekking(m);
    },
    bijTeams: async (_g: GemeenteId, teams: readonly string[]) =>
      opslag.meldingen.filter((m) => teams.includes(m.team)).map(metVerstrekking),
  };
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }),
  };
  const teams = {
    lidmaatschappenVan: async (_g: GemeenteId, medewerker: string) =>
      medewerker === TL.id ? [{ team: 'T-V1', rol: 'teamleider' as const }] : [],
  };
  return {
    audit,
    werkvoorraad: new WerkvoorraadBekijken(lezer, schrijver, () => vandaag),
    teamwerkvoorraad: new TeamwerkvoorraadBekijken(
      teams,
      lezer,
      schrijver,
      () => vandaag,
      geenOpenKennisgevingen,
      () => `${vandaag}T09:00:00.000Z`,
    ),
    inzien: new MeldingInzien(lezer, schrijver, () => vandaag, {
      inhoud: async (_g, id) => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: null,
        eersteVerstrekking: eersteVerstrekking(id),
        toewijzingen: [],
        taken: [],
      }),
    }),
  };
}

/** Melding M-1 van P-1, toegewezen aan C-15 in team T-V1, met een volledig concept V-1; P-1 stemde in met het portaal. */
function metM1(meldingsdatum: string, extra: MeldingGegevens[] = []): GeheugenVerslagopslag {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum,
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
    ...extra,
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.zetConcept('M-1', 'V-1', LETTERS.map(vol));
  return opslag;
}

describe('termijn: status, sortering, onderzoek uitgevoerd en feestdagen 2028 (golden cases in voorbereiding)', () => {
  // Was V-29 (R-013, R-011, R-005).
  it('GC-103: met een volledig concept maar zonder verstrekking is het onderzoek niet uitgevoerd', async () => {
    const opslag = metM1('2026-11-02');
    const { audit, inzien } = opzet(opslag, kalenderdatum('2026-11-16'));
    // Alle zeven onderwerpen zijn ingevuld; er is geen verstrekte versie.
    expect(opslag.concepten.get('V-1')?.onderwerpen).toHaveLength(7);
    expect(opslag.versies.get('V-1')).toBeUndefined();

    const melding = await inzien.inzien(C15, 'M-1');

    expect(melding).toMatchObject({ id: 'M-1', status: 'in behandeling', einddatum: '2026-12-14' });
    // Niet uitgevoerd: zonder tijdstip, zonder dag en zonder oordeel over de termijn (ook geen 'nee').
    expect(melding.onderzoek).toEqual({ uitgevoerdOp: null, dag: null, binnenTermijn: null });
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

  // Was V-TS1 (R-002, R-013, R-001; besluit 9).
  it('GC-124: na het verstrekken staat M-1 als onderzoek uitgevoerd in de werkvoorraad, het einde blijft 2026-11-09', async () => {
    const opslag = metM1('2026-09-28');
    // C-15 verstrekt V-1 versie 1 aan P-1 op 2026-11-09 (10:00 Nederlandse tijd).
    const verstrekt = await new VerslagVerstrekken(opslag, () => '2026-11-09T09:00:00.000Z').verstrekken(
      C15,
      'M-1',
      opslag.bijgewerktVan('M-1'),
    );
    expect(verstrekt).toMatchObject({ verslag: 'V-1', versie: 1, verstrektAan: 'P-1' });

    const { werkvoorraad, teamwerkvoorraad } = opzet(opslag, kalenderdatum('2026-11-16'));
    const regels = (await werkvoorraad.voor(C15, kalenderdatum('2026-11-16'))).meldingen;

    // 1. M-1 staat nog in de werkvoorraad van C-15; 2. status onderzoek uitgevoerd, zonder resterende dagen;
    // 3. het einde blijft 2026-11-09, met de uitleg van R-001.
    expect(regels.map((m) => m.id)).toEqual(['M-1']);
    expect(regels[0]).toMatchObject({
      id: 'M-1',
      einddatum: '2026-11-09',
      termijnstatus: 'onderzoek uitgevoerd',
      resterendeDagen: null,
    });
    expect(regels[0]?.uitleg).toBe(bepaalOnderzoekstermijn(kalenderdatum('2026-09-28')).uitleg);
    expect(regels[0]?.uitleg).toContain('uiterlijk op 9 november 2026');

    // 4. Dezelfde termijnstatus in de teamwerkvoorraad van de teamleider van T-V1.
    const team = (await teamwerkvoorraad.voor(TL, kalenderdatum('2026-11-16'))).meldingen;
    expect(team.find((r) => r.id === 'M-1')).toMatchObject({
      toegewezenAan: 'C-15',
      einddatum: '2026-11-09',
      termijnstatus: 'onderzoek uitgevoerd',
      resterendeDagen: null,
    });

    // 5. Met peildatum 2026-11-06, vóór het verstrekken: let op, nog 3 dagen.
    const ervoor = (await werkvoorraad.voor(C15, kalenderdatum('2026-11-06'))).meldingen;
    expect(ervoor[0]).toMatchObject({ id: 'M-1', termijnstatus: 'let op', resterendeDagen: 3 });
  });

  // Was V-TS2 (R-003, R-002, R-013; besluit 9, sortering bevestigd door Matthijs).
  it('GC-125: een uitgevoerd onderzoek onderaan: M-2, M-3, M-1, ook in de teamwerkvoorraad', async () => {
    const opslag = metM1('2026-09-28', [
      // Einde 2026-11-20 en 2026-12-28; beide nog niet verstrekt.
      {
        id: 'M-2',
        zaaknummer: '2027-000002',
        meldingsdatum: '2026-10-09',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
      {
        id: 'M-3',
        zaaknummer: '2027-000003',
        meldingsdatum: '2026-11-13',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ]);
    await new VerslagVerstrekken(opslag, () => '2026-11-09T09:00:00.000Z').verstrekken(
      C15,
      'M-1',
      opslag.bijgewerktVan('M-1'),
    );
    const { werkvoorraad, teamwerkvoorraad } = opzet(opslag, kalenderdatum('2026-11-16'));

    const regels = (await werkvoorraad.voor(C15, kalenderdatum('2026-11-16'))).meldingen;

    expect(regels.map((m) => [m.id, m.einddatum])).toEqual([
      ['M-2', '2026-11-20'],
      ['M-3', '2026-12-28'],
      ['M-1', '2026-11-09'],
    ]);
    const team = (await teamwerkvoorraad.voor(TL, kalenderdatum('2026-11-16'))).meldingen;
    expect(team.map((r) => r.id)).toEqual(['M-2', 'M-3', 'M-1']);
  });

  // Was V-FD1 (R-001, B1 en B2; R-002).
  it('GC-127: dag 42 is Goede Vrijdag 2028-04-14; na het weekend en tweede Paasdag eindigt M-1 op 2028-04-18', async () => {
    // Dag 42, en de dagen erna die geen werkdag zijn.
    expect(plusDagen(kalenderdatum('2028-03-03'), 42)).toBe('2028-04-14');
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-14'))).toEqual({ soort: 'feestdag', naam: 'Goede Vrijdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-15'))).toEqual({ soort: 'zaterdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-16'))).toEqual({ soort: 'zondag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-17'))).toEqual({ soort: 'feestdag', naam: 'Tweede Paasdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-04-18'))).toBeNull();

    const opslag = new GeheugenVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2028-03-03',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    const { werkvoorraad } = opzet(opslag, kalenderdatum('2028-04-10'));

    const [m1] = (await werkvoorraad.voor(C15, kalenderdatum('2028-04-10'))).meldingen;

    expect(m1).toMatchObject({ id: 'M-1', einddatum: '2028-04-18', termijnstatus: 'let op', resterendeDagen: 8 });
    expect(m1?.uitleg).toContain(
      'zes weken na de melding van 3 maart 2028 valt op een feestdag, daarom schuift het einde naar de eerstvolgende werkdag',
    );
  });

  // Was V-FD2 (R-001, B1 en B2).
  it('GC-128: dag 42 is Hemelvaartsdag 2028-05-25; na de gelijkgestelde 2028-05-26 en het weekend eindigt M-1 op 2028-05-29', async () => {
    expect(plusDagen(kalenderdatum('2028-04-13'), 42)).toBe('2028-05-25');
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-05-25'))).toEqual({ soort: 'feestdag', naam: 'Hemelvaartsdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-05-26'))).toEqual({ soort: 'feestdag', naam: 'Gelijkgesteld' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-05-27'))).toEqual({ soort: 'zaterdag' });
    expect(geenWerkdagVolgensAtw(kalenderdatum('2028-05-28'))).toEqual({ soort: 'zondag' });

    const opslag = new GeheugenVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2028-04-13',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    const { werkvoorraad } = opzet(opslag, kalenderdatum('2028-05-22'));

    const [m1] = (await werkvoorraad.voor(C15, kalenderdatum('2028-05-22'))).meldingen;

    expect(m1).toMatchObject({ id: 'M-1', einddatum: '2028-05-29' });
  });
});
