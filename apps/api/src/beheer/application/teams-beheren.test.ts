import { beforeEach, describe, expect, it } from 'vitest';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenBeheeropslag } from './geheugen-beheeropslag.testhulp.js';
import type { Beheerder } from './poorten.js';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from './beheerhandeling.js';
import { BEHEER_VELDEN, TeamsBeheren } from './teams-beheren.js';

// R-023 (ADR-0035): de use cases van het beheer met een opslag in het geheugen. Synthetische ID's en namen; een
// medewerker-ID heeft de vorm van een UUID (BH4), maar dat toetst de grens.
const namen = ['vlietdorp', 'heuvelstad'];
const vlietdorp = parseGemeente('vlietdorp', namen);
const heuvelstad = parseGemeente('heuvelstad', namen);
const BRAM: Beheerder = { id: 'u-bram', gemeente: vlietdorp, rollen: ['beheerder'] };
const TARA = 'u-tara';
const FATIMA = 'u-fatima';

let opslag: GeheugenBeheeropslag;
let beheer: TeamsBeheren;
let volgnummer: number;

beforeEach(() => {
  opslag = new GeheugenBeheeropslag();
  volgnummer = 0;
  beheer = new TeamsBeheren(opslag, () => `team-${++volgnummer}`);
  const s = opslag.stand(vlietdorp);
  s.teams.push({ id: 'noord', naam: 'Team Noord', domein: 'wmo' }, { id: 'anker', naam: 'Anker', domein: 'wmo' });
  s.ontvangend.wmo = 'noord';
  s.medewerkers.push({ id: TARA, naam: 'Tara Synthetisch' }, { id: FATIMA, naam: 'Fatima Synthetisch' });
  s.ingelogd.push(TARA, FATIMA);
  s.leden.push(
    { team: 'noord', medewerker: TARA, rol: 'teamleider' },
    { team: 'noord', medewerker: FATIMA, rol: 'consulent' },
    { team: 'noord', medewerker: 'u-zonder-naam', rol: 'consulent' },
  );
  opslag.stand(heuvelstad).teams.push({ id: 'west', naam: 'Team West', domein: 'wmo' });
});

const auditVan = (gemeente: GemeenteId = vlietdorp) =>
  opslag.audit.filter((a) => a.gemeente === gemeente).map((a) => a.regel);
const regel = (handeling: string, objecttype: string, objectId: string, doel = 'toegang inrichten') => ({
  actor: 'u-bram',
  actortype: 'medewerker',
  handeling,
  objecttype,
  objectId,
  doel,
});

describe('R-023: alleen de beheerder (BH1, BH2)', () => {
  it.each([
    ['een consulent', ['consulent']],
    ['een teamleider', ['teamleider']],
    ['een inwoner', ['inwoner']],
    ['zonder rol', []],
  ])('%s: GeenBeheerder, niets gelezen en geen auditregel', async (_omschrijving, rollen) => {
    const ander: Beheerder = { ...BRAM, rollen };
    await expect(beheer.teams(ander)).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.team(ander, 'noord')).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.maakTeam(ander, { naam: 'Team X' })).rejects.toBeInstanceOf(GeenBeheerder);
    await expect(beheer.voegMedewerkerToe(ander, { id: 'u-x', naam: 'X' })).rejects.toBeInstanceOf(GeenBeheerder);
    expect(opslag.actoren).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });
});

describe('lezen (BH9 A)', () => {
  it('alle teams van de eigen gemeente op naam, met de leden op naam; een auditregel raadplegen per team', async () => {
    expect(await beheer.teams(BRAM)).toEqual({
      teams: [
        { id: 'anker', naam: 'Anker', domein: 'wmo', ontvangtNieuweZaken: false, leden: [] },
        {
          id: 'noord',
          naam: 'Team Noord',
          domein: 'wmo',
          ontvangtNieuweZaken: true,
          leden: [
            { medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true },
            { medewerker: TARA, naam: 'Tara Synthetisch', rol: 'teamleider', ingelogd: true },
            { medewerker: 'u-zonder-naam', naam: null, rol: 'consulent', ingelogd: false },
          ],
        },
      ],
    });
    expect(auditVan()).toEqual([regel('raadplegen', 'team', 'anker'), regel('raadplegen', 'team', 'noord')]);
    expect(auditVan(heuvelstad)).toEqual([]);
  });

  it('de medewerkers op naam, met een auditregel per medewerker', async () => {
    expect(await beheer.medewerkers(BRAM)).toEqual({
      medewerkers: [
        { id: FATIMA, naam: 'Fatima Synthetisch', ingelogd: true },
        { id: TARA, naam: 'Tara Synthetisch', ingelogd: true },
      ],
    });
    expect(auditVan()).toEqual([regel('raadplegen', 'medewerker', FATIMA), regel('raadplegen', 'medewerker', TARA)]);
  });

  it('de velden liggen vast (BE-I1), met of iemand ooit inlogde en zonder wanneer (AUD-018)', async () => {
    const { teams } = await beheer.teams(BRAM);
    expect(Object.keys({ teams })).toEqual(BEHEER_VELDEN.teams);
    for (const team of teams) {
      expect(Object.keys(team)).toEqual(BEHEER_VELDEN.team);
      for (const lid of team.leden) expect(Object.keys(lid)).toEqual(BEHEER_VELDEN.lid);
    }
    const { medewerkers } = await beheer.medewerkers(BRAM);
    for (const m of medewerkers) expect(Object.keys(m)).toEqual(BEHEER_VELDEN.medewerker);
  });
});

describe('één team met de laatste wijzigingen (AUD-075)', () => {
  it('GC-243: wie wat wanneer aan het team veranderde, de laatste eerst', async () => {
    opslag.stand(vlietdorp).medewerkers.push({ id: 'u-daan', naam: 'Daan Synthetisch' });
    const klok = (tijd: string) => (opslag.nu = () => new Date(`2026-11-16T${tijd}:00+01:00`));
    klok('09:00');
    const { id } = await beheer.maakTeam(BRAM, { naam: 'Team Oost' });
    klok('09:05');
    await beheer.voegLidToe(BRAM, id, { medewerker: TARA, rol: 'teamleider' });
    klok('09:10');
    await beheer.voegLidToe(BRAM, id, { medewerker: 'u-daan', rol: 'consulent' });
    klok('09:15');
    await beheer.hernoemTeam(BRAM, id, { naam: 'Wijkteam Oost' });
    klok('09:20');
    await beheer.beeindigLid(BRAM, id, { medewerker: 'u-daan', rol: 'consulent' });
    klok('09:25');
    await beheer.laatOntvangen({ ...BRAM, id: 'u-lies' }, id);
    opslag.audit.length = 0;

    const { team, wijzigingen, meer } = await beheer.team(BRAM, id);
    expect([team.id, team.naam, team.leden.map((l) => l.medewerker)]).toEqual(['team-1', 'Wijkteam Oost', ['u-tara']]);
    const tijd = (t: Date) => t.toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', timeStyle: 'short' });
    expect(
      wijzigingen.map((w) => [tijd(w.tijdstip), w.soort, w.naamOud, w.naam, w.lid?.naam, w.rol, w.door?.id]),
    ).toEqual([
      ['09:25', 'nieuwe zaken hier', null, null, undefined, null, 'u-lies'],
      ['09:20', 'lidmaatschap beeindigd', null, null, 'Daan Synthetisch', 'consulent', 'u-bram'],
      ['09:15', 'naam gewijzigd', 'Team Oost', 'Wijkteam Oost', undefined, null, 'u-bram'],
      ['09:10', 'lid toegevoegd', null, null, 'Daan Synthetisch', 'consulent', 'u-bram'],
      ['09:05', 'lid toegevoegd', null, null, 'Tara Synthetisch', 'teamleider', 'u-bram'],
      ['09:00', 'team aangemaakt', null, 'Team Oost', undefined, null, 'u-bram'],
    ]);
    expect(meer).toBe(false);
    expect(auditVan()).toEqual([
      regel('raadplegen', 'team', 'team-1'),
      regel('geschiedenis raadplegen', 'team', 'team-1'),
    ]);

    // Bij het vorige team staat dat nieuwe zaken er niet meer binnenkomen.
    const noord = await beheer.team(BRAM, 'noord');
    expect(noord.wijzigingen.map((w) => [w.soort, w.door?.id])).toEqual([['nieuwe zaken elders', 'u-lies']]);
  });

  it('hoogstens twintig, en dan zegt het antwoord dat er meer zijn', async () => {
    for (let i = 1; i <= 21; i++) await beheer.hernoemTeam(BRAM, 'anker', { naam: `Anker ${i}` });
    const { wijzigingen, meer } = await beheer.team(BRAM, 'anker');
    expect(wijzigingen).toHaveLength(20);
    expect(wijzigingen[0]?.naam).toBe('Anker 21');
    expect(meer).toBe(true);
  });

  it('een team van een andere gemeente of een onbekend team: niet gevonden, met een auditregel in de eigen gemeente', async () => {
    await expect(beheer.team(BRAM, 'west')).rejects.toBeInstanceOf(NietGevonden);
    expect(auditVan()).toEqual([regel('raadplegen geweigerd', 'team', 'west')]);
    expect(auditVan(heuvelstad)).toEqual([]);
  });

  it('de velden liggen vast (BE-I1)', async () => {
    await beheer.voegLidToe(BRAM, 'anker', { medewerker: TARA, rol: 'teamleider' });
    const antwoord = await beheer.team(BRAM, 'anker');
    expect(Object.keys(antwoord)).toEqual(BEHEER_VELDEN.teamMetWijzigingen);
    expect(Object.keys(antwoord.team)).toEqual(BEHEER_VELDEN.team);
    for (const w of antwoord.wijzigingen) {
      expect(Object.keys(w)).toEqual(BEHEER_VELDEN.wijziging);
      expect(Object.keys(w.door ?? {})).toEqual(BEHEER_VELDEN.wie);
      expect(Object.keys(w.lid ?? {})).toEqual(BEHEER_VELDEN.wie);
    }
  });
});

describe('teams aanmaken en hernoemen', () => {
  it('een team aanmaken: het systeem maakt het ID, de naam zonder spaties eromheen', async () => {
    expect(await beheer.maakTeam(BRAM, { naam: '  Team Oost ' })).toEqual({
      id: 'team-1',
      naam: 'Team Oost',
      domein: 'wmo',
      ontvangtNieuweZaken: false,
      leden: [],
    });
    expect(opslag.stand(vlietdorp).teams).toContainEqual({ id: 'team-1', naam: 'Team Oost', domein: 'wmo' });
    expect(opslag.actoren).toEqual(['u-bram']);
    // De wijziging zelf schrijft de trigger in de database; de use case schrijft geen auditregel.
    expect(auditVan()).toEqual([]);
  });

  it('een lege naam: 422 naam ongeldig, met een auditregel, niets aangemaakt', async () => {
    await expect(beheer.maakTeam(BRAM, { naam: '  ' })).rejects.toEqual(new BeheerGeweigerd('naam ongeldig'));
    expect(auditVan()).toEqual([regel('team aanmaken geweigerd', 'team', 'team-1')]);
    expect(opslag.stand(vlietdorp).teams).toHaveLength(2);
  });

  it('hernoemen', async () => {
    const team = await beheer.hernoemTeam(BRAM, 'anker', { naam: 'Team Anker' });
    expect(team).toEqual({ id: 'anker', naam: 'Team Anker', domein: 'wmo', ontvangtNieuweZaken: false, leden: [] });
  });

  it('een team van een andere gemeente of een onbekend team: niet gevonden, met een auditregel', async () => {
    await expect(beheer.hernoemTeam(BRAM, 'west', { naam: 'Team W' })).rejects.toBeInstanceOf(NietGevonden);
    expect(auditVan()).toEqual([regel('team hernoemen geweigerd', 'team', 'west')]);
    expect(opslag.stand(heuvelstad).teams).toEqual([{ id: 'west', naam: 'Team West', domein: 'wmo' }]);
  });
});

describe('lidmaatschappen (R-022, R-023, BH8)', () => {
  it('een lid toevoegen; het antwoord geeft het team met de leden', async () => {
    const team = await beheer.voegLidToe(BRAM, 'anker', { medewerker: FATIMA, rol: 'consulent' });
    expect(team.leden).toEqual([{ medewerker: FATIMA, naam: 'Fatima Synthetisch', rol: 'consulent', ingelogd: true }]);
  });

  it('nog eens hetzelfde lidmaatschap: 422 al lid', async () => {
    await expect(beheer.voegLidToe(BRAM, 'noord', { medewerker: FATIMA, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('al lid'),
    );
    expect(auditVan()).toEqual([regel('lid toevoegen geweigerd', 'team', 'noord')]);
  });

  it('een onbekende medewerker of een onbekend team: niet gevonden', async () => {
    await expect(
      beheer.voegLidToe(BRAM, 'noord', { medewerker: 'u-onbekend', rol: 'consulent' }),
    ).rejects.toBeInstanceOf(NietGevonden);
    await expect(beheer.voegLidToe(BRAM, 'zuid', { medewerker: FATIMA, rol: 'consulent' })).rejects.toBeInstanceOf(
      NietGevonden,
    );
  });

  it('een consulent zonder open meldingen beëindigen', async () => {
    const team = await beheer.beeindigLid(BRAM, 'noord', { medewerker: FATIMA, rol: 'consulent' });
    expect(team.leden.map((l) => l.medewerker)).not.toContain(FATIMA);
  });

  it('een consulent met open meldingen in het team: 422 nog werk in dit team, met een auditregel, het lid blijft', async () => {
    opslag.stand(vlietdorp).open[`noord|${FATIMA}`] = 2;
    await expect(beheer.beeindigLid(BRAM, 'noord', { medewerker: FATIMA, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('nog werk in dit team'),
    );
    expect(auditVan()).toEqual([regel('lidmaatschap beeindigen geweigerd', 'team', 'noord')]);
    expect(opslag.stand(vlietdorp).leden).toContainEqual({ team: 'noord', medewerker: FATIMA, rol: 'consulent' });
  });

  it('de laatste teamleider: 422 laatste teamleider', async () => {
    await expect(beheer.beeindigLid(BRAM, 'noord', { medewerker: TARA, rol: 'teamleider' })).rejects.toEqual(
      new BeheerGeweigerd('laatste teamleider'),
    );
  });

  it('een lidmaatschap dat er niet is: 422 geen lid', async () => {
    await expect(beheer.beeindigLid(BRAM, 'anker', { medewerker: FATIMA, rol: 'consulent' })).rejects.toEqual(
      new BeheerGeweigerd('geen lid'),
    );
  });
});

describe('welk team de nieuwe zaken krijgt (R-023, AUD-017)', () => {
  const ontvangt = async () => (await beheer.teams(BRAM)).teams.filter((t) => t.ontvangtNieuweZaken).map((t) => t.id);
  const maakTeamleider = (team: string, rol: 'teamleider' | 'jeugdteamleider' = 'teamleider') =>
    opslag.stand(vlietdorp).leden.push({ team, medewerker: FATIMA, rol });

  it('GC-237: Bram kiest Anker; nieuwe meldingen gaan daarheen in plaats van naar Team Noord', async () => {
    maakTeamleider('anker');
    expect(await ontvangt()).toEqual(['noord']);
    const vanaf = auditVan().length;

    expect(await beheer.laatOntvangen(BRAM, 'anker')).toMatchObject({ id: 'anker', ontvangtNieuweZaken: true });

    expect(await ontvangt()).toEqual(['anker']);
    // De wijziging zelf legt de trigger van de database vast, met het doel `inrichting beheren`; hier staan alleen de raadplegingen.
    expect(auditVan().slice(vanaf)).toEqual([
      regel('raadplegen', 'team', 'anker'),
      regel('raadplegen', 'team', 'noord'),
    ]);
    // Een team zonder teamleider kan niet: daar ziet niemand de meldingen.
    opslag.stand(vlietdorp).teams.push({ id: 'oost', naam: 'Team Oost', domein: 'wmo' });
    await expect(beheer.laatOntvangen(BRAM, 'oost')).rejects.toEqual(new BeheerGeweigerd('team zonder teamleider'));
    expect(auditVan().at(-1)).toEqual(regel('ontvangend team kiezen geweigerd', 'team', 'oost', 'inrichting beheren'));
    expect(await ontvangt()).toEqual(['anker']);
  });

  it('de Wmo en Jeugd kiezen elk hun eigen team', async () => {
    const s = opslag.stand(vlietdorp);
    s.teams.push(
      { id: 'jeugd', naam: 'Jeugd', domein: 'jeugd' },
      { id: 'jeugd-2', naam: 'Jeugd Twee', domein: 'jeugd' },
    );
    s.ontvangend.jeugd = 'jeugd';
    maakTeamleider('jeugd-2', 'jeugdteamleider');
    await beheer.laatOntvangen(BRAM, 'jeugd-2');
    expect(s.ontvangend.wmo).toBe('noord');
    expect(await ontvangt()).toEqual(['jeugd-2', 'noord']);
  });

  it('staat Jeugd uit bij de gemeente, dan zet deze keuze het niet aan', async () => {
    opslag.stand(vlietdorp).teams.push({ id: 'jeugd', naam: 'Jeugd', domein: 'jeugd' });
    maakTeamleider('jeugd', 'jeugdteamleider');
    await expect(beheer.laatOntvangen(BRAM, 'jeugd')).rejects.toEqual(new BeheerGeweigerd('domein staat uit'));
    expect(opslag.stand(vlietdorp).ontvangend.jeugd).toBeNull();
  });

  it('een team van een andere gemeente: niet gevonden; zonder de rol beheerder: geweigerd', async () => {
    await expect(beheer.laatOntvangen(BRAM, 'west')).rejects.toBeInstanceOf(NietGevonden);
    const tara: Beheerder = { ...BRAM, rollen: ['teamleider'] };
    await expect(beheer.laatOntvangen(tara, 'noord')).rejects.toBeInstanceOf(GeenBeheerder);
    expect(opslag.stand(heuvelstad).ontvangend.wmo).toBe('standaard');
  });

  it('wacht de lock te lang: een auditregel bezet, en er verandert niets', async () => {
    maakTeamleider('anker');
    opslag.bezet = true;
    await expect(beheer.laatOntvangen(BRAM, 'anker')).rejects.toBeInstanceOf(MeldingBezet);
    expect(auditVan()).toEqual([regel('ontvangend team kiezen bezet', 'team', 'anker', 'inrichting beheren')]);
    expect(opslag.stand(vlietdorp).ontvangend.wmo).toBe('noord');
  });
});

describe('medewerkers', () => {
  it('toevoegen met een naam', async () => {
    expect(await beheer.voegMedewerkerToe(BRAM, { id: 'u-daan', naam: 'Daan Synthetisch' })).toEqual({
      id: 'u-daan',
      naam: 'Daan Synthetisch',
      ingelogd: false,
    });
  });

  it('wie al inlogde voordat de beheerder een naam toevoegt, staat er meteen zo in (AUD-018)', async () => {
    opslag.stand(vlietdorp).ingelogd.push('u-daan');
    opslag.stand(heuvelstad).ingelogd.push('u-iris');

    expect(await beheer.voegMedewerkerToe(BRAM, { id: 'u-daan', naam: 'Daan Synthetisch' })).toMatchObject({
      ingelogd: true,
    });
    // Een inlog in een andere gemeente telt niet: elke gemeente heeft een eigen database.
    expect(await beheer.voegMedewerkerToe(BRAM, { id: 'u-iris', naam: 'Iris Synthetisch' })).toMatchObject({
      ingelogd: false,
    });
  });

  it('een ID dat er al is: 422 medewerker bestaat al; de naam blijft', async () => {
    await expect(beheer.voegMedewerkerToe(BRAM, { id: TARA, naam: 'Iemand Anders' })).rejects.toEqual(
      new BeheerGeweigerd('medewerker bestaat al'),
    );
    expect(opslag.stand(vlietdorp).medewerkers).toContainEqual({ id: TARA, naam: 'Tara Synthetisch' });
    expect(auditVan()).toEqual([regel('medewerker toevoegen geweigerd', 'medewerker', TARA)]);
  });

  it('de naam wijzigen; een onbekende medewerker: niet gevonden', async () => {
    expect(await beheer.wijzigNaam(BRAM, FATIMA, { naam: 'Fatma Synthetisch' })).toEqual({
      id: FATIMA,
      naam: 'Fatma Synthetisch',
      ingelogd: true,
    });
    await expect(beheer.wijzigNaam(BRAM, 'u-onbekend', { naam: 'X' })).rejects.toBeInstanceOf(NietGevonden);
  });
});

describe('bezet (ADR-0033)', () => {
  it('wacht de lock te lang: MeldingBezet, een auditregel bezet, niets veranderd', async () => {
    opslag.bezet = true;
    await expect(beheer.hernoemTeam(BRAM, 'noord', { naam: 'Ander' })).rejects.toBeInstanceOf(MeldingBezet);
    expect(auditVan()).toEqual([regel('team hernoemen bezet', 'team', 'noord')]);
    expect(opslag.stand(vlietdorp).teams).toContainEqual({ id: 'noord', naam: 'Team Noord', domein: 'wmo' });
  });
});

describe('teams van Jeugd (ADR-0042; R-041 van jeugd)', () => {
  const JASMIJN = 'u-jasmijn';
  const JOOST = 'u-joost';

  beforeEach(() => {
    const s = opslag.stand(vlietdorp);
    s.teams.push({ id: 'jeugd', naam: 'Team Jeugd', domein: 'jeugd' });
    s.medewerkers.push({ id: JASMIJN, naam: 'Jasmijn Synthetisch' }, { id: JOOST, naam: 'Joost Synthetisch' });
    s.leden.push(
      { team: 'jeugd', medewerker: JOOST, rol: 'jeugdteamleider' },
      { team: 'jeugd', medewerker: JASMIJN, rol: 'jeugdconsulent' },
    );
  });

  it('een Jeugdteam aanmaken; hernoemen laat het domein staan', async () => {
    const team = await beheer.maakTeam(BRAM, { naam: 'Jeugd Oost', domein: 'jeugd' });
    expect(team).toEqual({ id: 'team-1', naam: 'Jeugd Oost', domein: 'jeugd', ontvangtNieuweZaken: false, leden: [] });
    expect(await beheer.hernoemTeam(BRAM, 'team-1', { naam: 'Jeugd Zuid' })).toEqual({ ...team, naam: 'Jeugd Zuid' });
  });

  it.each([
    ['jeugd', 'consulent'],
    ['jeugd', 'teamleider'],
    ['noord', 'jeugdconsulent'],
    ['noord', 'jeugdteamleider'],
  ] as const)('in team %s kan niemand %s worden: 422 met een auditregel', async (team, rol) => {
    await expect(beheer.voegLidToe(BRAM, team, { medewerker: FATIMA, rol })).rejects.toEqual(
      new BeheerGeweigerd('rol past niet bij het team'),
    );
    expect(auditVan()).toEqual([regel('lid toevoegen geweigerd', 'team', team)]);
  });

  it('een medewerker mag in een Wmo-team en in een Jeugdteam zitten', async () => {
    const team = await beheer.voegLidToe(BRAM, 'jeugd', { medewerker: FATIMA, rol: 'jeugdconsulent' });
    expect(team.leden.map((l) => [l.medewerker, l.rol])).toContainEqual([FATIMA, 'jeugdconsulent']);
  });

  it('een jeugdconsulent met aanvragen en de laatste jeugdteamleider kunnen niet weg (BH8)', async () => {
    opslag.stand(vlietdorp).open['jeugd|u-jasmijn'] = 1;
    await expect(beheer.beeindigLid(BRAM, 'jeugd', { medewerker: JASMIJN, rol: 'jeugdconsulent' })).rejects.toEqual(
      new BeheerGeweigerd('nog werk in dit team'),
    );
    await expect(beheer.beeindigLid(BRAM, 'jeugd', { medewerker: JOOST, rol: 'jeugdteamleider' })).rejects.toEqual(
      new BeheerGeweigerd('laatste teamleider'),
    );
  });
});
