// De stappen van scripts/ci/test-herstel-toegang.sh tegen de wegwerpgemeenten (AUD-005): de beginstand, wat er na de back-up
// verandert, en wie er nu bij wat kan. Alles wat een mens doet, gaat via de use cases van de API met de eigen databaserollen;
// alleen de beginstand zet de beheerrol neer. De gezagsbron is de nagebootste: die noemt Karolien steeds als enige met gezag
// over Kyona, ook nadat de consulent haar blokkeerde. Alleen testpersonen van RvIG (B-030) en verzonnen medewerkers.
//   node scripts/ci/herstel-toegang-proef.mjs <beginstand|na-back-up|nieuwe-aanvragen|naar-west|inkomen-opnieuw|toegang> <gemeente>
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const [actie, gemeenteNaam] = process.argv.slice(2);
const api = new URL('../../apps/api/', import.meta.url);
const van = (pad) => import(new URL(`dist/${pad}`, api));
const { sql } = await import(createRequire(new URL('package.json', api)).resolve('kysely'));
const { leesBeheerConfiguratie, leesConfiguratie, leesInkomenConfiguratie, leesTeambeheerConfiguratie } =
  await van('gemeente/configuratie.js');
const { GemeenteDatabases, maakPostgresDatabase } = await van('gemeente/gemeente-databases.js');
const { TESTINWONERS: T, TESTKINDEREN: K } = await van('personen/adapters/testinwoners.js');

const configuratie = leesConfiguratie(process.env);
const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeenteNaam);
if (verbinding === undefined) throw new Error('onbekende gemeente');
const { gemeente } = verbinding;
const beheerrol = leesBeheerConfiguratie(process.env);
const db = maakPostgresDatabase(
  {
    host: configuratie.host,
    poort: configuratie.poort,
    database: verbinding.database,
    gebruiker: beheerrol.gebruiker,
    wachtwoord: beheerrol.wachtwoord,
  },
  gemeente,
);
const databases = new GemeenteDatabases(configuratie);
const teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
const inkomendatabases = new GemeenteDatabases(leesInkomenConfiguratie(process.env));

/** De use cases, met dezelfde adapters als de API. */
async function gebruik() {
  const { JeugdOpslag } = await van('jeugd/adapters/database/jeugd-opslag.js');
  const { JeugdwerkOpslag } = await van('jeugd/adapters/database/jeugdwerk-opslag.js');
  const { KinderenToetsen } = await van('jeugd/application/kinderen-toetsen.js');
  const { EigenJeugdaanvragen } = await van('jeugd/application/eigen-jeugdaanvragen.js');
  const { GezagBehandelen } = await van('jeugd/application/gezag-behandelen.js');
  const { JeugdwerkVerdelen } = await van('jeugd/application/jeugdwerk-verdelen.js');
  const { JeugdzakenBehandelen } = await van('jeugd/application/jeugdzaken-behandelen.js');
  const { InkomenswerkOpslag } = await van('inkomen/adapters/database/inkomenswerk-opslag.js');
  const { InkomenswerkVerdelen } = await van('inkomen/application/inkomenswerk-verdelen.js');
  const { BijstandBehandelen } = await van('inkomen/application/bijstand-behandelen.js');
  const { TeamwerkvoorraadBekijken } = await van('wmo-melding/application/teamwerkvoorraad-bekijken.js');
  const { TeamOpslag } = await van('wmo-melding/adapters/database/team-opslag.js');
  const { MeldingOpslag } = await van('wmo-melding/adapters/database/melding-opslag.js');
  const { MeldingInzien } = await van('wmo-melding/application/melding-inzien.js');
  const { MeldingHerverdelen } = await van('wmo-melding/application/melding-herverdelen.js');
  const { MeldingAanAnderTeam } = await van('wmo-melding/application/melding-aan-ander-team.js');
  const { VerdeelOpslag } = await van('wmo-melding/adapters/database/verdeel-opslag.js');
  const { Audittrail } = await van('audit/audittrail.js');
  const { TeamsBeheren } = await van('beheer/application/teams-beheren.js');
  const { BeheerOpslag } = await van('beheer/adapters/database/beheer-opslag.js');
  const { kiesGezagsbron } = await van('personen/adapters/gezagsbron-keuze.js');
  const { GesimuleerdeBrp } = await van('personen/adapters/gesimuleerde-brp.js');
  // Een vaste dag: Kyona en Esmee zijn dan jonger dan twaalf (R-039). Wat na de beginstand gebeurt, is ook later op die dag.
  let klok = Date.parse(actie === 'beginstand' ? '2027-02-10T09:00:00Z' : '2027-02-10T10:00:00Z');
  const nu = () => new Date((klok += 1000)).toISOString();
  const vandaag = () => '2027-02-10';
  const jeugd = new JeugdOpslag(databases);
  const jeugdwerk = new JeugdwerkOpslag(databases);
  const inkomenswerk = new InkomenswerkOpslag(inkomendatabases);
  const meldingen = new MeldingOpslag(databases);
  const audit = new Audittrail(databases);
  const toets = new KinderenToetsen(
    kiesGezagsbron({ GEZAGSBRON: 'nagebootst' }, databases),
    new GesimuleerdeBrp({}),
    jeugd,
    randomUUID,
  );
  return {
    toets,
    eigenAanvragen: new EigenJeugdaanvragen(toets, jeugd, nu),
    gezag: new GezagBehandelen(jeugdwerk, nu),
    verdelen: new JeugdwerkVerdelen(jeugdwerk, nu),
    zaken: new JeugdzakenBehandelen(jeugdwerk, nu),
    bijstandVerdelen: new InkomenswerkVerdelen(inkomenswerk, nu),
    // Deze proef opent geen document.
    bijstand: new BijstandBehandelen(
      inkomenswerk,
      { haal: () => Promise.reject(new Error('geen document in de proef')) },
      nu,
    ),
    teamwerkvoorraad: new TeamwerkvoorraadBekijken(new TeamOpslag(databases), meldingen, audit, vandaag, meldingen, nu),
    inzien: new MeldingInzien(meldingen, audit, vandaag, meldingen),
    herverdelen: new MeldingHerverdelen(new VerdeelOpslag(databases), nu),
    anderTeam: new MeldingAanAnderTeam(new VerdeelOpslag(databases), nu),
    teams: new TeamsBeheren(new BeheerOpslag(teambeheer), randomUUID),
    nu,
  };
}

const medewerker = (id, ...rollen) => ({ id, gemeente, rollen });
const ouder = (p) => ({ id: `inlog-${p.voornamen}`, gemeente, rollen: ['inwoner'], bsn: p.bsn });
const tess = medewerker('tess', 'teamleider', 'jeugdteamleider', 'inkomensteamleider');
const tom = medewerker('tom', 'teamleider', 'jeugdteamleider', 'inkomensteamleider');
const joost = medewerker('joost', 'consulent', 'jeugdconsulent', 'inkomensconsulent');
const olga = medewerker('olga', 'teamleider', 'jeugdteamleider', 'inkomensteamleider');
const jasmijn = medewerker('jasmijn', 'consulent', 'jeugdconsulent', 'inkomensconsulent');
const bram = medewerker('bram', 'beheerder');

async function aanvraag(id, aanvrager, jeugdige) {
  await sql`insert into jeugdaanvraag (id, team, weg, ontvangen_op, datum_van_ontvangst, voorziening, hulpvraag)
    values (${id}, 'proef-jeugd', 'portaal', '2027-02-08T09:15:00Z', '2027-02-08', 'jeugdhulp-ambulant', 'Synthetisch')`.execute(
    db,
  );
  for (const [rol, persoon] of [
    ['jeugdige', jeugdige],
    ['aanvrager', aanvrager],
  ]) {
    await sql`insert into jeugdbetrokkenheid (aanvraag, rol, persoon, koppelgrond, koppelherkomst)
      values (${id}, ${rol}, ${persoon}, 'bsn', 'H')`.execute(db);
  }
}

/** Een aanvraag bijzondere bijstand van Karolien. */
async function bijstandsaanvraag(id) {
  await sql`insert into inkomensaanvraag (id, team, weg, kostensoort, ontvangen_op, datum_van_ontvangst, persoon, koppelgrond, koppelherkomst,
      buiten_de_route, instemming_portaal_op)
    values (${id}, 'proef-inkomen', 'portaal', 'eigen bijdrage rechtsbijstand', '2027-02-08T09:15:00Z', '2027-02-08', 'karolien',
      'gelijk BSN', 'H', '{}', null)`.execute(db);
  await sql`insert into inkomensfeit (aanvraag, volgnummer, soort, bedrag, getoonde_grens, leefvorm, geldt_vanaf, bekend_op, herkomst,
      vastgelegd_door, vastgelegd_op)
    select ${id}, nr, soort, bedrag, grens, leefvorm, vanaf::date, '2027-02-08', 'inwoner', 'karolien', '2027-02-08T09:15:00Z'
    from (values (1, 'inkomen', 144805, null::int, null, '2027-01-01'), (2, 'vermogen', null, 826500, null, '2027-02-08'),
      (3, 'leefvorm', null, null, 'alleen', '2027-02-08')) f (nr, soort, bedrag, grens, leefvorm, vanaf)`.execute(db);
}

// Karolien vroeg jeugdhulp aan voor Kyona (JA-1), Edwina (JA-2) en Ewald (JA-3) voor Esmee. Joost behandelt JA-1, JA-3 en de
// Wmo-melding M-1. Ewald is al geblokkeerd. M-3 en JA-4 (van Karolien voor Esmee, zonder gezag) gaan later naar een ander team.
// Bij Inkomen heeft Joost IA-1 en Jasmijn IA-2.
async function beginstand() {
  await sql`insert into herkomst (id, soort) values ('H', 'brp')`.execute(db);
  await sql`insert into team (id, naam, domein) values ('proef-jeugd', 'Proef Jeugd', 'jeugd'), ('proef-wmo', 'Proef Wmo', 'wmo'),
    ('proef-klein', 'Proef klein', 'wmo'),
    ('proef-inkomen', 'Proef Inkomen', 'inkomen')`.execute(db);
  await sql`insert into medewerker (id, weergavenaam) values ('tess', 'Tess'), ('tom', 'Tom'), ('joost', 'Joost'),
    ('jasmijn', 'Jasmijn')`.execute(db);
  await sql`insert into teamlid (team, medewerker, rol) values ('proef-jeugd', 'tess', 'jeugdteamleider'),
    ('proef-jeugd', 'tom', 'jeugdteamleider'), ('proef-jeugd', 'joost', 'jeugdconsulent'),
    ('proef-jeugd', 'jasmijn', 'jeugdconsulent'), ('proef-wmo', 'tess', 'teamleider'), ('proef-wmo', 'tom', 'teamleider'),
    ('proef-wmo', 'joost', 'consulent'), ('proef-wmo', 'jasmijn', 'consulent'), ('proef-klein', 'tess', 'teamleider'),
    ('proef-inkomen', 'tess', 'inkomensteamleider'), ('proef-inkomen', 'tom', 'inkomensteamleider'),
    ('proef-inkomen', 'joost', 'inkomensconsulent'), ('proef-inkomen', 'jasmijn', 'inkomensconsulent')`.execute(db);
  await sql`insert into melding (id, meldingsdatum, team, toegewezen_aan) values ('M-1', '2027-01-11', 'proef-wmo', 'joost'),
    ('M-2', '2027-01-12', 'proef-wmo', 'jasmijn'), ('M-3', '2027-01-13', 'proef-wmo', null)`.execute(db);
  for (const [id, p] of [
    ['karolien', T.karolien],
    ['edwina', T.edwina],
    ['ewald', T.ewald],
    ['kyona', K.kyona],
    ['esmee', K.esmee],
  ]) {
    await sql`insert into persoon (id, bsn, bsn_herkomst, voornamen, achternaam, geboortedatum, gegevens_herkomst)
      values (${id}, ${p.bsn}, 'H', ${p.voornamen}, ${p.achternaam}, ${p.geboortedatum}, 'H')`.execute(db);
  }
  await aanvraag('JA-1', 'karolien', 'kyona');
  await aanvraag('JA-2', 'edwina', 'esmee');
  await aanvraag('JA-3', 'ewald', 'esmee');
  await aanvraag('JA-4', 'karolien', 'esmee');
  const u = await gebruik();
  for (const id of ['JA-1', 'JA-3', 'JA-4']) {
    await u.verdelen.wijsToe(tom, id, { van: null, naar: 'joost' });
    await u.zaken.pakOp(joost, id);
  }
  await u.herverdelen.herverdeel(tom, 'M-3', { van: null, naar: 'joost' });
  await u.gezag.blokkeer(joost, 'JA-3', { reden: 'onduidelijk wie het gezag heeft' });
  for (const [id, wie] of [
    ['IA-1', joost],
    ['IA-2', jasmijn],
  ]) {
    await bijstandsaanvraag(id);
    await u.bijstandVerdelen.wijsToe(tom, id, { van: null, naar: wie.id });
    await u.bijstand.pakOp(wie, id);
  }
}

// Karolien wordt geblokkeerd en de blokkade van Ewald opgeheven; de zaken van Joost gaan naar Jasmijn, en twee ervan naar een team dat
// er nog niet was: M-3 en JA-4. Olga wijst ze daar toe aan Ilse, zonder reden. Joost en Tess gaan uit de teams; Nadia komt erbij, als
// consulent en als de nieuwe teamleider van het kleine team.
async function naBackUp() {
  const u = await gebruik();
  await u.gezag.blokkeer(joost, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
  await u.gezag.hefBlokkadeOp(joost, 'JA-3');
  for (const id of ['JA-1', 'JA-3']) {
    await u.verdelen.wijsToe(tom, id, { van: 'joost', naar: 'jasmijn', reden: 'uit dienst' });
  }
  await u.herverdelen.herverdeel(tom, 'M-1', { van: 'joost', naar: 'jasmijn', reden: 'uit dienst' });
  await u.bijstandVerdelen.wijsToe(tom, 'IA-1', { van: 'joost', naar: 'jasmijn', reden: 'uit dienst' });
  await sql`insert into team (id, naam, domein) values ('proef-oost', 'Proef Oost', 'wmo'),
    ('proef-jeugd-oost', 'Proef Jeugd Oost', 'jeugd')`.execute(db);
  await sql`insert into teamlid (team, medewerker, rol) values ('proef-oost', 'olga', 'teamleider'),
    ('proef-oost', 'ilse', 'consulent'),
    ('proef-jeugd-oost', 'olga', 'jeugdteamleider'), ('proef-jeugd-oost', 'ilse', 'jeugdconsulent')`.execute(db);
  const reden = 'hoort bij een ander team';
  await u.anderTeam.draagOver(tom, 'M-3', { van: 'joost', naar: 'proef-oost', reden });
  await u.verdelen.naarAnderTeam(tom, 'JA-4', { van: 'joost', naar: 'proef-jeugd-oost', reden });
  await u.verdelen.wijsToe(olga, 'JA-4', { van: null, naar: 'ilse' });
  await u.herverdelen.herverdeel(olga, 'M-3', { van: null, naar: 'ilse' });
  // Postgres hergebruikt vrijgekomen ruimte: een latere rij kan dus vóór een eerdere staan. Hier staat de overdracht na de toewijzing.
  await sql`update toewijzing set actor = actor where melding = 'M-3' and soort = 'ander team'`.execute(db);
  await sql`insert into medewerker (id, weergavenaam) values ('nadia', 'Nadia')`.execute(db);
  await sql`insert into teamlid (team, medewerker, rol) values ('proef-wmo', 'nadia', 'consulent'),
    ('proef-klein', 'nadia', 'teamleider')`.execute(db);
  for (const [team, lid, rol] of [
    ['proef-jeugd', 'joost', 'jeugdconsulent'],
    ['proef-jeugd', 'tess', 'jeugdteamleider'],
    ['proef-wmo', 'joost', 'consulent'],
    ['proef-wmo', 'tess', 'teamleider'],
    ['proef-klein', 'tess', 'teamleider'],
    ['proef-inkomen', 'joost', 'inkomensconsulent'],
    ['proef-inkomen', 'tess', 'inkomensteamleider'],
  ]) {
    await u.teams.beeindigLid(bram, team, { medewerker: lid, rol });
  }
}

// Twee aanvragen die geen enkele back-up kent, elk met een blokkade: JA-8 van Edwina voor Kyona, een paar zonder andere
// aanvraag, en JA-9 van Edwina voor Esmee, een paar dat ook JA-2 heeft.
async function nieuweAanvragen() {
  await aanvraag('JA-8', 'edwina', 'kyona');
  await aanvraag('JA-9', 'edwina', 'esmee');
  const u = await gebruik();
  for (const id of ['JA-8', 'JA-9']) {
    await u.verdelen.wijsToe(tom, id, { van: null, naar: 'jasmijn' });
    await u.zaken.pakOp(jasmijn, id);
    await u.gezag.blokkeer(jasmijn, id, { reden: 'onduidelijk wie het gezag heeft' });
  }
}

// Twee zaken gaan naar teams die er nog niet waren: M-2 en JA-2.
async function naarWest() {
  const u = await gebruik();
  await sql`insert into team (id, naam, domein) values ('proef-west', 'Proef West', 'wmo'),
    ('proef-jeugd-west', 'Proef Jeugd West', 'jeugd')`.execute(db);
  await sql`insert into teamlid (team, medewerker, rol) values ('proef-west', 'nadia', 'teamleider'),
    ('proef-jeugd-west', 'nadia', 'jeugdteamleider')`.execute(db);
  const reden = 'hoort bij een ander team';
  await u.anderTeam.draagOver(tom, 'M-2', { van: 'jasmijn', naar: 'proef-west', reden });
  await u.verdelen.naarAnderTeam(tom, 'JA-2', { van: null, naar: 'proef-jeugd-west', reden });
}

// Een herstel trok de toewijzing van IA-1 in. Tom wijst haar opnieuw toe, nu meteen aan Jasmijn: met het nummer dat in de oude back-up van Joost is.
async function inkomenOpnieuw() {
  await (await gebruik()).bijstandVerdelen.wijsToe(tom, 'IA-1', { van: null, naar: 'jasmijn' });
}

/** Eén regel per bevoegdheidscontrole. Een weigering telt als uitkomst; elke andere fout niet. */
async function toegang() {
  const u = await gebruik();
  const WEIGERINGEN = [
    'JeugdaanvraagNietGevonden',
    'MeldingNietGevonden',
    'GeenTeamleider',
    'GeenJeugdrol',
    'InkomensaanvraagNietGevonden',
  ];
  const probeer = async (naam, werk) => {
    try {
      const uitkomst = await werk();
      console.log(`${naam}: ${Array.isArray(uitkomst) ? uitkomst.sort().join(' ') || 'niets' : uitkomst}`);
    } catch (fout) {
      if (!WEIGERINGEN.includes(fout.name)) throw fout;
      console.log(`${naam}: geweigerd`);
    }
  };
  for (const p of ['karolien', 'edwina', 'ewald']) {
    await probeer(`${p} leest`, async () => (await u.eigenAanvragen.bekijk(ouder(T[p]))).map((a) => a.id));
  }
  for (const id of ['JA-1', 'JA-2', 'JA-3']) {
    await probeer(`besluit op ${id}`, async () => {
      const getoetst = await u.toets.vanDeAanvrager(gemeente, id, 'vaststellen', u.nu());
      return getoetst?.bevoegdheid.uitkomst ?? 'geen aanvraag';
    });
  }
  for (const wie of [tess, tom]) {
    await probeer(`${wie.id} teamlijst jeugd`, async () =>
      (await u.verdelen.teams(wie)).flatMap((t) => t.aanvragen.map((a) => a.id)),
    );
    await probeer(`${wie.id} teamlijst wmo`, async () =>
      (await u.teamwerkvoorraad.voor(wie)).meldingen.map((m) => m.id),
    );
    await probeer(`${wie.id} teamlijst inkomen`, async () =>
      (await u.bijstandVerdelen.teams(wie)).flatMap((t) => t.aanvragen.map((a) => a.id)),
    );
  }
  for (const wie of [joost, jasmijn]) {
    for (const id of ['JA-1', 'JA-3']) {
      await probeer(`${wie.id} opent ${id}`, async () => ((await u.zaken.inzien(wie, id)) ? 'mag' : 'niets'));
    }
    for (const id of ['IA-1', 'IA-2']) {
      await probeer(`${wie.id} opent ${id}`, async () => ((await u.bijstand.inzien(wie, id)) ? 'mag' : 'niets'));
    }
    await probeer(`${wie.id} opent M-1`, async () => ((await u.inzien.inzien(wie, 'M-1')) ? 'mag' : 'niets'));
  }
  // Handelen, niet alleen lezen: overdragen kan alleen een teamleider van het team. `van` klopt nooit, dus er verandert niets.
  for (const wie of [tess, tom]) {
    await probeer(`${wie.id} verdeelt JA-1`, async () => {
      try {
        await u.verdelen.wijsToe(wie, 'JA-1', { van: 'niemand', naar: 'jasmijn', reden: 'afwezig' });
        return 'gewijzigd';
      } catch (fout) {
        if (fout.name === 'JeugdtoewijzingVeranderd') return 'mag';
        throw fout;
      }
    });
  }
}

const ACTIES = {
  beginstand,
  'na-back-up': naBackUp,
  'nieuwe-aanvragen': nieuweAanvragen,
  'naar-west': naarWest,
  'inkomen-opnieuw': inkomenOpnieuw,
  toegang,
};
try {
  if (ACTIES[actie] === undefined) throw new Error('onbekende actie');
  await ACTIES[actie]();
} finally {
  await db.destroy();
  await databases.onModuleDestroy();
  await teambeheer.onModuleDestroy();
  await inkomendatabases.onModuleDestroy();
}
