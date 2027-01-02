import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GEEN_GEZAGSVRAAG } from './application/besluitroute.testhulp.js';
import { type Gedrag, NagebootsteKeten } from '../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import type { Keten } from '../berichtenverkeer/application/keten.js';
import type { Schema } from '../database/schema.js';
import {
  leesConfiguratie,
  leesKetenverzenderConfiguratie,
  leesTeambeheerConfiguratie,
} from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import type { Gezagsbron } from '../personen/application/gezagsbron.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { TESTINWONERS, TESTKINDEREN } from '../personen/adapters/testinwoners.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { jeugdproducten } from '../testhulp/product.testhulp.js';
import {
  beheerdatabase,
  laatGezagsbronZeggen,
  nietInDeLijst,
  zetJeugdaanvraagKlaar,
} from '../testhulp/jeugd.testhulp.js';
import { KetenMetUitval } from '../testhulp/keten-uitval.testhulp.js';
import { slotOpBericht } from './adapters/database/aanbiedertoewijzing-opslag.js';
import { JeugdOpslag } from './adapters/database/jeugd-opslag.js';
import { JeugdverzendOpslag } from './adapters/database/jeugdverzend-opslag.js';
import { OBJECTTYPES_VAN_HET_DOSSIER } from './adapters/database/jeugddossier-opslag.js';
import { jeugdOpenWerk } from './adapters/database/open-werk.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { IjwBerichten } from './adapters/ijw/ijw-berichten.js';
import { IjwXsd } from './adapters/ijw/xsd.js';
import { jeugdaanwijzingUitDatabase, jeugdkopUitDatabase } from './adapters/keten/aanwijzing.js';
import { Beoordelen } from './application/beoordelen.js';
import { BesluitPerPost } from './application/besluit-per-post.js';
import { BesluitVoorbereiden } from './application/besluit-voorbereiden.js';
import { DossierNietTeSluiten, DossierSluiten } from './application/dossier-sluiten.js';
import { JeugdstandPastNiet } from './application/eigen-aanvraag.js';
import { gezin } from './application/geheugen-toewijzing.testhulp.js';
import { JeugdInstemmen } from './application/jeugd-instemmen.js';
import { JeugdaanvraagIntrekken } from './application/jeugdaanvraag-intrekken.js';
import { Jeugdbesluiten } from './application/jeugdbesluiten.js';
import type { Jeugdmedewerker } from './application/jeugdmedewerker.js';
import { Jeugdverzender } from './application/jeugdverzender.js';
import { JeugdstappenBekijken } from './application/jeugdstappen-bekijken.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import { ToewijzingOpnieuwVersturen, ToewijzingZelfAfronden } from './application/toewijzing-volgen.js';
import { KinderenToetsen } from './application/kinderen-toetsen.js';
import { Toewijzingsberichten } from './application/toewijzingsberichten.js';
import { WoonplaatsVastleggen } from './application/woonplaats-vastleggen.js';
import { leesOndertekening } from '../ondertekening/adapters/database/ondertekening-lezen.js';
import { aantalAangeboden, zetOndertekening } from '../testhulp/ondertekening.testhulp.js';

// Van besluit tot antwoord van de aanbieder op een echte database (R-044 en R-045 in docs/context/jeugd/regels.md; migratie 0052;
// ADR-0044): de gemeente als app_<gemeente>, de verzender als ketenverzender_<gemeente>, met de nagebootste keten en de echte
// XSD's van iJw 3.2 (eerst `bash scripts/ci/ijw-xsd.sh`). Eigen team, gezin en aanvraag per test; elke ronde doet alleen het eigen
// bericht, zodat een andere test geen last heeft van het gezag dat hier wordt gespeeld (LES-0011).
const configuratie = leesConfiguratie(process.env);
const VLIETDORP: GemeenteId = parseGemeente(
  'vlietdorp',
  configuratie.gemeenten.map((g) => g.gemeente),
);

let databases: GemeenteDatabases;
let verzenddatabases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let xsd: IjwXsd;
let formaat: IjwBerichten;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
let perPost: BesluitPerPost;
let opnieuw: ToewijzingOpnieuwVersturen;
let zelfAfronden: ToewijzingZelfAfronden;
let zaken: JeugdzakenBehandelen;
let dossier: DossierSluiten;
let intrekken: JeugdaanvraagIntrekken;
let wachtrij: JeugdverzendOpslag;

let nu: string;
let run: string;
let aanvraag: string;
let bsnKind: string;
let bsnOuder: string;
let JASMIJN: Jeugdmedewerker;
let JAMILA: Jeugdmedewerker;
/** Wie volgens de bron het gezag heeft. */
let gezagsdragers: string[];

const klok = () => nu;
const bron: Gezagsbron = {
  naam: 'proef',
  gezagOver: async (_, kind) => ({
    kind,
    antwoord: 'eenhoofdig ouderlijk gezag',
    gezagsdragers: gezagsdragers.map(parseBsn),
    inOnderzoek: false,
  }),
  kinderenVan: async () => [],
};

beforeAll(() => {
  databases = new GemeenteDatabases(configuratie);
  verzenddatabases = new GemeenteDatabases(leesKetenverzenderConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  xsd = IjwXsd.laad();
  formaat = new IjwBerichten(xsd);
  const opslag = new JeugdwerkOpslag(databases);
  const berichten = new Toewijzingsberichten(
    { bevraag: async (_, bsn) => (bsn === bsnKind ? gezin().kind : gezin().ouder) },
    formaat,
    randomUUID,
  );
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  const toets: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
    vanDeAanvrager: async (_gemeente, voor, handeling, tijdstip) => ({
      bevoegdheid: { regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false },
      legVast: (o) =>
        o.voegVaststellingToe({
          id: `JV-${randomUUID()}`,
          ouder: `ouder-${run}`,
          jeugdige: `kind-${run}`,
          aanvraag: voor,
          handeling,
          bron: 'proef',
          antwoord: 'eenhoofdig ouderlijk gezag',
          inOnderzoek: false,
          uitkomst: 'bevoegd',
          tijdstip,
        }),
    }),
  };
  besluiten = new Jeugdbesluiten(opslag, toets, GEEN_GEZAGSVRAAG, berichten, klok, randomUUID, 'proefversie');
  perPost = new BesluitPerPost(opslag, toets, berichten, klok);
  opnieuw = new ToewijzingOpnieuwVersturen(opslag, berichten, klok);
  zelfAfronden = new ToewijzingZelfAfronden(opslag, klok);
  zaken = new JeugdzakenBehandelen(opslag, klok);
  dossier = new DossierSluiten(opslag, klok);
  intrekken = new JeugdaanvraagIntrekken(opslag, toets, klok, randomUUID);
  wachtrij = new JeugdverzendOpslag(verzenddatabases);
});

afterAll(async () => {
  xsd?.sluit();
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await verzenddatabases?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  aanvraag = `JA-${run}`;
  nu = '2027-03-15T10:00:00.000Z';
  const wie = (naam: string, rol: string): Jeugdmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  JASMIJN = wie('jasmijn', 'jeugdconsulent');
  JAMILA = wie('jamila', 'jeugdbesluitvormer');
  const JOOST = wie('joost', 'jeugdteamleider');
  const bekend = new Set((await beheer.selectFrom('persoon').select('bsn').execute()).map((r) => r.bsn));
  const [eerste, tweede] = vrijeTestnummers().filter((nummer) => !bekend.has(nummer));
  if (eerste === undefined || tweede === undefined) throw new Error('geen vrij testnummer meer in deze database');
  [bsnKind, bsnOuder] = [eerste, tweede];
  gezagsdragers = [bsnOuder];
  await beheer.transaction().execute(async (trx) => {
    await zetJeugdaanvraagKlaar(trx, run, { bsnKind, bsnOuder, instemmingPortaalOp: '2027-02-08T09:15:00Z' });
    await trx
      .insertInto('teamlid')
      .values([JASMIJN, JOOST].map((m) => ({ team: `jeugd-${run}`, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
  });
  const opslag = new JeugdwerkOpslag(databases);
  await new JeugdwerkVerdelen(opslag, klok).wijsToe(JOOST, aanvraag, { van: null, naar: JASMIJN.id });
  await zaken.pakOp(JASMIJN, aanvraag);
  await new Beoordelen(opslag, klok).slaOp(JASMIJN, aanvraag, 0, {
    hulpvraag: 'x',
    problemen: 'x',
    nodigeHulp: 'x',
    eigenMogelijkheden: 'x',
    andereWet: 'x',
    betrokkenheidKind: 'x',
    verantwoordelijke: 'jeugdprofessional',
  });
  await new WoonplaatsVastleggen(opslag, klok).legVast(JASMIJN, aanvraag, {
    uitkomst: 'in deze gemeente',
    grond: 'woonadres',
  });
});

// V-J26: wat een medewerker in een van deze tests met de aanvraag deed, vindt de ouder terug in "Wie zag mijn gegevens" (R-024 van wmo-melding).
afterEach(async () => {
  const actoren = [JASMIJN, JAMILA].map((m) => m.id);
  expect(await nietInDeLijst(beheer, databases, VLIETDORP, [aanvraag], actoren)).toEqual([]);
});

const GEREGELD = { uitkomst: 'hulp op een andere manier toegewezen', toelichting: 'Synthetische toelichting' };
const maakBekend = async (anders: object = {}) => {
  await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
    aanbieder: 'aanbieder-vlietdorp',
    motivering: 'Synthetisch',
    ingangsdatum: '2027-04-01',
    einddatum: '2027-09-30',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    ...anders,
  });
  await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
  await besluiten.stelVast(JAMILA, aanvraag, { versie: 1, beoordelingsversie: 1 });
};
const berichten = () =>
  beheer
    .selectFrom('jeugduitgaandbericht as b')
    .innerJoin('jeugdaanbiedertoewijzing as t', 't.id', 'b.toewijzing')
    .select(['b.id', 'b.identificatie', 'b.inhoud', 't.id as toewijzing', 't.toewijzingsnummer'])
    .where('t.aanvraag', '=', aanvraag)
    .orderBy('b.gemaakt_op')
    .orderBy('b.identificatie')
    .execute();
const zetGedrag = (gedrag: Gedrag) =>
  beheer
    .insertInto('jeugdketen_aanwijzing')
    .values({ aanvraag, gedrag })
    .onConflict((c) => c.column('aanvraag').doUpdateSet({ gedrag }))
    .execute();
const echteKeten = () =>
  new NagebootsteKeten(
    formaat,
    jeugdaanwijzingUitDatabase(verzenddatabases),
    jeugdkopUitDatabase(verzenddatabases),
    () => '2027-03-17',
  );
/** Een ronde met alleen de berichten van deze test, zoals de wachtrij ze op dat moment geeft. */
const ronde = async (op: string, keten: Keten = echteKeten(), gezag: Gezagsbron = bron) => {
  nu = op;
  const eigen = new Set((await berichten()).map((b) => b.id));
  const vanMij = async (ids: Promise<string[]>) => (await ids).filter((id) => eigen.has(id));
  const alleenEigen = {
    teVersturen: (g: GemeenteId, t: string, n: number) => vanMij(wachtrij.teVersturen(g, t, n)),
    wachtendOpRetour: (g: GemeenteId) => vanMij(wachtrij.wachtendOpRetour(g)),
    metSlot: wachtrij.metSlot.bind(wachtrij) as typeof wachtrij.metSlot,
  };
  return new Jeugdverzender(alleenEigen, keten, formaat, gezag, randomUUID).ronde(VLIETDORP, op);
};
/** Hoe vaak de verzender het gezag over dit gezin opvroeg. */
const aantalToetsen = async () =>
  (
    await beheer
      .selectFrom('jeugdbevoegdheid')
      .select('id')
      .where('aanvraag', '=', aanvraag)
      .where('handeling', '=', 'verzenden')
      .execute()
  ).length;
/** Twee keer hetzelfde tegelijk: de lock op de aanvraag laat het tweede verzoek wachten tot het eerste klaar is (LES-0015). */
async function tegelijk<T>(werk: () => Promise<T>): Promise<PromiseSettledResult<T>[]> {
  let laatLos = () => {};
  const vrij = new Promise<void>((klaar) => (laatLos = klaar));
  let heeftLock = () => {};
  const gelockt = new Promise<void>((klaar) => (heeftLock = klaar));
  const houdVast = new JeugdwerkOpslag(databases).binnen(VLIETDORP, async (opslag) => {
    await opslag.vergrendelAanvraag(aanvraag);
    heeftLock();
    await vrij;
  });
  await gelockt;
  const beide = Promise.allSettled([werk(), werk()]);
  await expect
    .poll(async () => {
      const { rows } = await sql<{ n: string }>`select count(*) n from pg_stat_activity
        where datname = current_database() and cardinality(pg_blocking_pids(pid)) > 0`.execute(beheer);
      return Number(rows[0]?.n);
    })
    .toBe(2);
  laatLos();
  await houdVast;
  const uitkomsten = await beide;
  expect(uitkomsten.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
  return uitkomsten;
}
const zaak = async () => {
  const { toewijzing, taken } = await zaken.inzien(JASMIJN, aanvraag);
  return { stand: toewijzing?.stand, mag: toewijzing?.magOpnieuwVersturen, taken };
};
const auditOver = async (object: string) =>
  (
    await databases
      .voor(VLIETDORP)
      .selectFrom('audit')
      .select(['actor', 'handeling', 'doel'])
      .where('object_id', '=', object)
      .orderBy('id')
      .execute()
  ).map((r) => `${r.actor}: ${r.handeling} (${r.doel})`);

describe('van besluit tot antwoord van de aanbieder op een echte database', () => {
  it('V-J16: één toewijzing en één geldige JW301; na de verzending en het antwoord leest de verzender het gezin niet meer', async () => {
    await maakBekend();
    const [bericht, ...rest] = await berichten();
    if (bericht === undefined) throw new Error('geen bericht');
    expect(rest).toEqual([]);
    expect(bericht.inhoud).toContain(bsnKind);
    // De ouder staat er als gezagsdrager met naam en adres in, zonder BSN: dat vraagt het bericht niet.
    expect(bericht.inhoud).toContain('Olga');
    expect(bericht.inhoud).not.toContain(bsnOuder);
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: [] });

    const inhoudVoorDeVerzender = () => wachtrij.metSlot(VLIETDORP, bericht.id, (o) => o.inhoud(bericht.id));
    expect(await inhoudVoorDeVerzender()).toBe(bericht.inhoud);
    expect(await ronde('2027-03-15T10:01:00.000Z')).toMatchObject({ aangenomen: 1, goedgekeurd: 1, tegengehouden: 0 });
    expect(await zaak()).toEqual({ stand: 'geaccepteerd', mag: false, taken: [] });
    expect(await wachtrij.metSlot(VLIETDORP, bericht.id, (o) => o.teToetsen(bericht.id))).toBeUndefined();
    // Ook de XML met het BSN en het adres van het kind niet meer, en niet langs de view om (JG-I11).
    expect(await inhoudVoorDeVerzender()).toBeUndefined();
    const langsDeView = verzenddatabases.voor(VLIETDORP).selectFrom('jeugduitgaandbericht').select('inhoud');
    await expect(langsDeView.execute()).rejects.toThrow(/permission denied/);
    const DOEL = 'jeugdhulp laten leveren';
    expect(await auditOver(bericht.toewijzing)).toEqual([`ketenverzender: toewijzen (${DOEL})`]);
    expect(await auditOver(bericht.id)).toEqual([
      `ketenverzender: verstrekken aan aanbieder begonnen (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder (${DOEL})`,
      `ketenverzender: retourbericht verwerken (${DOEL})`,
    ]);
  });

  it('AUD-044: valt de database weg na het aannemen, dan ziet de consulent een poging zonder uitkomst; daarna hetzelfde bericht opnieuw', async () => {
    await maakBekend();
    const [bericht] = await berichten();
    if (bericht === undefined) throw new Error('geen bericht');
    const uitval = new KetenMetUitval(echteKeten(), beheer, slotOpBericht);

    expect(await ronde('2027-03-15T10:01:00.000Z', uitval)).toMatchObject({
      aangenomen: 0,
      onverwacht: [{ bericht: bericht.id }],
    });

    expect(uitval.aangenomen).toEqual([bericht.identificatie]);
    const inDeZaak = async () => (await zaken.inzien(JASMIJN, aanvraag)).toewijzing?.berichten;
    expect(await inDeZaak()).toMatchObject([{ stand: 'klaargezet', uitkomstOnbekendOp: '2027-03-15T10:01:00.000Z' }]);
    const DOEL = 'jeugdhulp laten leveren';
    expect(await auditOver(bericht.id)).toEqual([`ketenverzender: verstrekken aan aanbieder begonnen (${DOEL})`]);

    expect(await ronde('2027-03-15T10:05:00.000Z')).toMatchObject({ aangenomen: 0, transportfouten: 0 });
    expect(await ronde('2027-03-15T10:06:00.000Z')).toMatchObject({ aangenomen: 1, goedgekeurd: 1 });
    // Er is nog steeds één bericht. De poging zonder uitkomst blijft bij de zaak staan: de aanbieder kan het twee keer hebben gekregen.
    expect(await berichten()).toHaveLength(1);
    expect(await inDeZaak()).toMatchObject([{ stand: 'geaccepteerd', uitkomstOnbekendOp: '2027-03-15T10:01:00.000Z' }]);
  });

  it('V-J17: na een transportfout is het gezag weg; het bericht blijft liggen, met één taak en pas na langere tijd een nieuwe toets', async () => {
    await maakBekend();
    await zetGedrag('transportfout');
    expect(await ronde('2027-03-15T10:01:00.000Z')).toMatchObject({ transportfouten: 1 });
    gezagsdragers = [];
    expect(await ronde('2027-03-15T10:10:00.000Z')).toMatchObject({ transportfouten: 0, tegengehouden: 1 });
    expect(await zaak()).toEqual({
      stand: 'klaargezet',
      mag: false,
      taken: ['toewijzing: gezagsdrager veranderd'],
    });

    const id = (await berichten())[0]?.id ?? '';
    const inDeRij = async (op: string) => (await wachtrij.teVersturen(VLIETDORP, op, 300)).includes(id);
    expect([await inDeRij('2027-03-15T10:20:00.000Z'), await inDeRij('2027-03-15T11:10:00.000Z')]).toEqual([
      false,
      true,
    ]);
    // Nog steeds geen gezag: geen nieuwe taak, wel een nieuwe bevraging en dus een eigen auditregel (ADR-0043, LES-0024).
    expect(await ronde('2027-03-15T11:10:00.000Z')).toMatchObject({ tegengehouden: 1 });
    expect((await zaak()).taken).toEqual(['toewijzing: gezagsdrager veranderd']);
    gezagsdragers = [bsnOuder];
    await zetGedrag('goedkeuren');
    await ronde('2027-03-15T12:10:00.000Z');
    expect(await zaak()).toEqual({ stand: 'geaccepteerd', mag: false, taken: [] });
    const { rows } = await sql<{ uitkomst: string }>`
      select uitkomst from jeugdbevoegdheid where aanvraag = ${aanvraag} and handeling = 'verzenden' order by tijdstip`.execute(
      beheer,
    );
    expect(rows.map((r) => r.uitkomst)).toEqual(['bevoegd', 'niet bevoegd', 'niet bevoegd', 'bevoegd']);
    const DOEL = 'jeugdhulp laten leveren';
    expect(await auditOver(id)).toEqual([
      `ketenverzender: verstrekken aan aanbieder begonnen (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder mislukt (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder tegengehouden (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder tegengehouden (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder begonnen (${DOEL})`,
      `ketenverzender: verstrekken aan aanbieder (${DOEL})`,
      `ketenverzender: retourbericht verwerken (${DOEL})`,
    ]);
  });

  it('de verzender leest de aanwijzing voor de gezagsbron zelf; een onbekend kind houdt het bericht tegen', async () => {
    const echt = kiesGezagsbron(process.env, verzenddatabases);
    const { kyona } = TESTKINDEREN;
    const over = () => echt.gezagOver(VLIETDORP, parseBsn(kyona.bsn));
    try {
      await laatGezagsbronZeggen(beheer, kyona.persoonslijst, { antwoord: 'voogdij', gezagsdragers: [] });
      expect(await over()).toMatchObject({ antwoord: 'voogdij', gezagsdragers: [] });
    } finally {
      await laatGezagsbronZeggen(beheer, kyona.persoonslijst);
    }
    expect(await over()).toMatchObject({ gezagsdragers: [TESTINWONERS.karolien.bsn] });

    await maakBekend();
    expect(await ronde('2027-03-15T10:01:00.000Z', echteKeten(), echt)).toMatchObject({ tegengehouden: 1 });
    expect((await zaak()).stand).toBe('klaargezet');
  });

  it('V-J18: afgekeurd geeft een taak; twee keer tegelijk opnieuw versturen geeft één bericht met hetzelfde nummer', async () => {
    await maakBekend();
    await zetGedrag('afkeuren');
    await ronde('2027-03-15T10:01:00.000Z');
    expect(await zaak()).toEqual({ stand: 'afgekeurd', mag: true, taken: ['toewijzing: afgekeurd'] });

    nu = '2027-03-15T11:00:00.000Z';
    const uitkomsten = await tegelijk(() => opnieuw.verstuurOpnieuw(JASMIJN, aanvraag, ''));
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toBeInstanceOf(JeugdstandPastNiet);

    const [eerste, tweede, ...rest] = await berichten();
    expect(rest).toEqual([]);
    expect(tweede?.toewijzingsnummer).toBe(eerste?.toewijzingsnummer);
    expect(tweede?.identificatie).not.toBe(eerste?.identificatie);
    await zetGedrag('goedkeuren');
    await ronde('2027-03-15T11:01:00.000Z');
    expect(await zaak()).toEqual({ stand: 'geaccepteerd', mag: false, taken: [] });
  });

  it('per post: pas de dag van verzending maakt bekend en zet het bericht klaar; twee keer tegelijk geeft er één', async () => {
    await sql`update jeugdaanvraag set instemming_portaal_op = null where id = ${aanvraag}`.execute(beheer);
    await maakBekend();
    expect(await berichten()).toEqual([]);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
      besluit: 'vastgesteld, nog te versturen',
      taken: ['besluit versturen'],
      toewijzing: null,
    });
    const ouder = () =>
      new JeugdOpslag(databases).binnen(VLIETDORP, async (o) => ({
        berichten: (await o.berichtenVan(`ouder-${run}`)).length,
        perPost: await o.besluitPerPost(aanvraag),
      }));
    expect(await ouder()).toEqual({ berichten: 0, perPost: undefined });
    // Voor een hele lijst in één keer (AUD-089).
    const bekend = () =>
      new JeugdwerkOpslag(databases).binnen(VLIETDORP, async (o) => [
        ...(await o.bekendgemaakt([aanvraag, 'onbekend'])),
      ]);
    expect(await bekend()).toEqual([]);

    expect(await perPost.openBrief(JASMIJN, aanvraag)).toMatchObject({
      aan: 'Olga Synthetisch',
      kind: 'Kai Synthetisch',
      dagtekening: '2027-03-15',
    });
    nu = '2027-03-18T10:00:00.000Z';
    const uitkomsten = await tegelijk(() => perPost.legVerzendingVast(JASMIJN, aanvraag, '2027-03-17'));
    expect(uitkomsten.find((u) => u.status === 'fulfilled')?.value).toEqual({
      id: aanvraag,
      verzondenOp: '2027-03-17',
      bezwaarTot: '2027-04-28',
    });
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('al bekendgemaakt'));

    expect(await berichten()).toHaveLength(1);
    expect(await bekend()).toEqual([aanvraag]);
    expect(await ouder()).toEqual({
      berichten: 0,
      perPost: { dagtekening: '2027-03-15', verzondenOp: '2027-03-17' },
    });
    expect((await voorbereiden.inzien(JASMIJN, aanvraag)).besluit).toMatchObject({ bezwaarTot: '2027-04-28' });
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
      besluit: 'bekendgemaakt',
      taken: [],
      dossier: { bezwaarTot: '2027-04-28', openstaand: ['toewijzing onderweg'] },
    });
    const DOEL = 'jeugdhulp beoordelen';
    const sinds = (await auditOver(aanvraag)).filter((regel) => /(vaststellen|brief|verzending)/.test(regel));
    expect(sinds).toEqual([
      `${JAMILA.id}: vaststellen (jeugdbesluit nemen)`,
      `${JASMIJN.id}: brief openen (${DOEL})`,
      `${JASMIJN.id}: verzending vastleggen (${DOEL})`,
      `${JASMIJN.id}: verzending vastleggen geweigerd (${DOEL})`,
    ]);
  });

  it('later alsnog instemmen: tegelijk met het vaststellen bepaalt één van beide de weg; twee keer geeft er één (R-037)', async () => {
    await sql`update jeugdaanvraag set instemming_portaal_op = null where id = ${aanvraag}`.execute(beheer);
    const ouder = { id: `u-ouder-${run}`, gemeente: VLIETDORP, rollen: ['inwoner'], bsn: parseBsn(bsnOuder) };
    const opslag = new JeugdOpslag(databases);
    const toets = new KinderenToetsen(bron, { bevraag: async () => undefined }, opslag, randomUUID);
    const instemmen = new JeugdInstemmen(toets, opslag, klok);
    const rijen = () => beheer.selectFrom('jeugdinstemming').selectAll().where('aanvraag', '=', aanvraag).execute();
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ instemmingPortaal: false });

    const twee = await Promise.allSettled([instemmen.stemIn(ouder, aanvraag), instemmen.stemIn(ouder, aanvraag)]);
    expect(twee.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(twee.find((u) => u.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('al ingestemd'));
    expect(await rijen()).toEqual([{ aanvraag, ouder: `ouder-${run}`, tijdstip: new Date(nu) }]);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ instemmingPortaal: true });

    // Instemmen wacht op het werk van de gemeente aan deze aanvraag, en op een blokkade die iemand op dat moment vastlegt.
    for (const sleutel of [`jeugdaanvraag:${aanvraag}`, `jeugdblokkade:ouder-${run}:kind-${run}`]) {
      await beheer.deleteFrom('jeugdinstemming').where('aanvraag', '=', aanvraag).execute();
      let klaar = false;
      const wachtend = await beheer.transaction().execute(async (trx) => {
        await sql`select pg_advisory_xact_lock(hashtextextended(${sleutel}, 0))`.execute(trx);
        const bezig = instemmen.stemIn(ouder, aanvraag).then(() => (klaar = true));
        await new Promise((verder) => setTimeout(verder, 300));
        expect(klaar, sleutel).toBe(false);
        return { bezig };
      });
      await wachtend.bezig;
      expect(await rijen()).toHaveLength(1);
    }

    await beheer.deleteFrom('jeugdinstemming').where('aanvraag', '=', aanvraag).execute();
    const [vastgesteld, ingestemd] = await Promise.allSettled([maakBekend(), instemmen.stemIn(ouder, aanvraag)]);
    expect(vastgesteld.status).toBe('fulfilled');
    const { kanaal, ...vastgelegd } = await beheer
      .selectFrom('jeugdbesluit')
      .select(['kanaal', 'programmaversie', 'rol'])
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(vastgelegd).toEqual({ programmaversie: 'proefversie', rol: 'jeugdbesluitvormer' });
    expect({ kanaal, rijen: (await rijen()).length }).toEqual(
      ingestemd.status === 'fulfilled' ? { kanaal: 'portaal', rijen: 1 } : { kanaal: 'post', rijen: 0 },
    );
  });

  it('intrekken (R-049): twee keer tegelijk geeft er één, het dossier is dicht en de ouder krijgt een bericht', async () => {
    nu = '2027-03-16T10:00:00.000Z';
    const uitkomsten = await tegelijk(() => intrekken.trekIn(JASMIJN, aanvraag, { dag: '2027-03-15', weg: 'e-mail' }));
    expect(uitkomsten.find((u) => u.status === 'fulfilled')?.value).toEqual({
      id: aanvraag,
      ingetrokkenOp: '2027-03-15',
      weg: 'e-mail',
      kanaal: 'portaal',
    });
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('dossier gesloten'));
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
      stand: 'gesloten',
      besluit: 'ingetrokken',
      taken: [],
      intrekking: { ingetrokkenOp: '2027-03-15', weg: 'e-mail', vastgelegdOp: nu, kanaal: 'portaal' },
      dossier: { geslotenOp: nu, bewaring: 'geen categorie' },
    });
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    const ouder = await new JeugdOpslag(databases).binnen(VLIETDORP, async (o) => ({
      berichten: (await o.berichtenVan(`ouder-${run}`)).map((b) => [b.soort, b.aanvraag]),
      intrekking: await o.intrekking(aanvraag),
    }));
    expect(ouder).toEqual({
      berichten: [['aanvraag ingetrokken', aanvraag]],
      intrekking: { ingetrokkenOp: '2027-03-15' },
    });
    // De kennisgever leest het bericht zonder datum.
    const { rows } = await sql<{ soort: string; datum: string | null }>`
      select soort, datum from jeugdbericht_voor_kennisgeving where aanvraag = ${aanvraag}`.execute(beheer);
    expect(rows).toEqual([{ soort: 'aanvraag ingetrokken', datum: null }]);
    expect((await auditOver(aanvraag)).filter((regel) => regel.includes('intrekken'))).toEqual([
      `${JASMIJN.id}: aanvraag intrekken (jeugdhulp beoordelen)`,
      `${JASMIJN.id}: aanvraag intrekken geweigerd (jeugdhulp beoordelen)`,
    ]);
  });

  it('AUD-065: op wie een aanvraag wacht; alleen wat bij een ander kan liggen, wordt voor de teamleider helemaal gelezen (R-041)', async () => {
    const wachtOp = async () => {
      const [regel] = await zaken.werkvoorraad(JASMIJN);
      const kandidaten = await new JeugdwerkOpslag(databases).binnen(VLIETDORP, (o) =>
        o.misschienBijEenAnder([aanvraag, 'onbekend']),
      );
      return [regel?.wachtOp, [...kandidaten]];
    };
    expect(await wachtOp()).toEqual(['consulent', []]);
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    expect(await wachtOp()).toEqual(['besluitvormer', [aanvraag]]);
    await besluiten.stelVast(JAMILA, aanvraag, { versie: 1, beoordelingsversie: 1 });
    expect(await wachtOp()).toEqual(['aanbieder', [aanvraag]]);
    await zetGedrag('goedkeuren');
    await ronde('2027-03-15T10:01:00.000Z');
    expect(await wachtOp()).toEqual(['consulent', []]);
  });

  it('wijzigt de gemeente de productcode, dan ligt het besluit weer bij de consulent; de toewijzing krijgt de code van het vaststellen (R-043, R-044)', async () => {
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    const { wijzig } = await jeugdproducten(beheer, 'aanbieder-vlietdorp');
    try {
      await wijzig({ code: 'PROEF' });
      const eerste = { versie: 1, beoordelingsversie: 1 };
      await expect(besluiten.stelVast(JAMILA, aanvraag, eerste)).rejects.toMatchObject({ reden: 'aanbod veranderd' });
      expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual(['besluit opnieuw aanbieden']);
      expect(await voorbereiden.inzien(JASMIJN, aanvraag)).toMatchObject({ stand: 'concept', aanbodVeranderd: true });

      await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
      expect(
        await beheer
          .selectFrom('jeugdaanbieding')
          .select(['concept', 'code'])
          .where('aanvraag', '=', aanvraag)
          .orderBy('concept')
          .execute(),
      ).toMatchObject([{ concept: 1 }, { concept: 2, code: 'PROEF' }]);
      await besluiten.stelVast(JAMILA, aanvraag, { versie: 2, beoordelingsversie: 1 });
      expect(
        await beheer.selectFrom('jeugdaanbiedertoewijzing').select('code').where('aanvraag', '=', aanvraag).execute(),
      ).toEqual([{ code: 'PROEF' }]);
    } finally {
      await wijzig();
    }
  });

  it('AUD-071: stopt de aanbieder vóór de ingangsdatum, dan is het geen fout maar een reden, en ligt het besluit weer bij de consulent (R-043)', async () => {
    const invoer = {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    };
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, invoer);
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    const { wijzig } = await jeugdproducten(beheer, 'aanbieder-vlietdorp');
    const stop = (laatste_dag: string | null) => wijzig({ laatste_dag });
    try {
      await stop('2027-03-31');

      const eerste = { versie: 1, beoordelingsversie: 1 };
      await expect(besluiten.stelVast(JAMILA, aanvraag, eerste)).rejects.toMatchObject({ reden: 'product beëindigd' });
      expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual(['besluit opnieuw aanbieden']);
      const besluit = await voorbereiden.inzien(JASMIJN, aanvraag);
      expect(besluit).toMatchObject({ stand: 'concept', productBeeindigd: true });
      expect(besluit.aanbieders.find((a) => a.id === 'aanbieder-vlietdorp')?.laatsteDag).toBe('2027-03-31');
      await expect(voorbereiden.biedAan(JASMIJN, aanvraag, 1)).rejects.toMatchObject({ reden: 'product beëindigd' });

      // Weghalen, zoals de gemeente eerst deed, kan niet meer: dan zou het besluit vastlopen op een fout.
      await expect(
        beheer.deleteFrom('jeugdproduct').where('aanbieder', '=', 'aanbieder-vlietdorp').execute(),
      ).rejects.toThrow(/een product verandert nooit/);
      await voorbereiden.slaOp(JASMIJN, aanvraag, 1, { ...invoer, ingangsdatum: '2027-03-31' });
      await voorbereiden.biedAan(JASMIJN, aanvraag, 2);
      await besluiten.stelVast(JAMILA, aanvraag, { versie: 2, beoordelingsversie: 1 });
      expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual([]);
    } finally {
      await stop(null);
    }
  });

  it('AUD-016: wijzigt de gemeente de ondertekening na het aanbieden, dan wacht het besluit weer op de consulent (R-043)', async () => {
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    const vooraf = await aantalAangeboden(beheer, 'jeugd');
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    expect(await aantalAangeboden(beheer, 'jeugd')).toBe(vooraf + 1);
    const eerst = await leesOndertekening(beheer, 'jeugd');
    const eerstWmo = await leesOndertekening(beheer, 'wmo');
    try {
      // Een andere ondertekening voor de Wmo raakt Jeugd niet (AUD-030).
      await zetOndertekening(beheer, 'wmo', { functie: 'proeffunctie Wmo', mandaatbesluit: 'proefmandaat Wmo' });
      expect(await voorbereiden.inzien(JASMIJN, aanvraag)).toMatchObject({
        stand: 'wacht op vaststellen',
        inrichtingVeranderd: false,
      });
      await zetOndertekening(beheer, 'jeugd', { ...eerst, functie: 'afdelingshoofd (synthetisch)' });
      await expect(besluiten.stelVast(JAMILA, aanvraag, { versie: 1, beoordelingsversie: 1 })).rejects.toMatchObject({
        reden: 'inrichting veranderd',
      });
      expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual(['besluit opnieuw aanbieden']);
      expect(await voorbereiden.biedAan(JASMIJN, aanvraag, 1)).toMatchObject({
        stand: 'wacht op vaststellen',
        versie: 2,
        inrichtingVeranderd: false,
      });
      expect(await aantalAangeboden(beheer, 'jeugd')).toBe(vooraf + 1);
      await besluiten.stelVast(JAMILA, aanvraag, { versie: 2, beoordelingsversie: 1 });
      expect(await aantalAangeboden(beheer, 'jeugd')).toBe(vooraf);
    } finally {
      await zetOndertekening(beheer, 'wmo', eerstWmo);
      await zetOndertekening(beheer, 'jeugd', eerst);
    }
    const { rows } = await sql<{ inhoud: unknown }>`
      select inhoud from jeugdbesluit where aanvraag = ${aanvraag}`.execute(beheer);
    const besluit = JSON.stringify(rows);
    expect(besluit).toContain('afdelingshoofd (synthetisch)');
    expect(besluit).toContain(eerst.mandaatbesluit);
    expect(besluit).not.toMatch(/proeffunctie Wmo|proefmandaat Wmo/);
    expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual([]);
  });

  it('AUD-066: terugsturen en vaststellen tegelijk geeft er precies één; daarna opnieuw aanbieden en vaststellen (R-043)', async () => {
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    const gezien = { versie: 1, beoordelingsversie: 1 };
    const [terug, vast] = await Promise.allSettled([
      besluiten.stuurTerug(JAMILA, aanvraag, gezien, 'Synthetische reden'),
      besluiten.stelVast(JAMILA, aanvraag, gezien),
    ]);
    expect([terug.status, vast.status].sort()).toEqual(['fulfilled', 'rejected']);
    const { rows } = await sql<{ reden: string; actor: string }>`
      select reden, actor from jeugdterugsturing where aanvraag = ${aanvraag}`.execute(beheer);
    if (terug.status === 'rejected') {
      expect(terug.reason).toMatchObject({ reden: 'al bekendgemaakt' });
      expect(rows).toEqual([]);
      return;
    }
    expect(vast).toMatchObject({ reason: { reden: 'teruggestuurd' } });
    expect(rows).toEqual([{ reden: 'Synthetische reden', actor: JAMILA.id }]);
    expect(await voorbereiden.inzien(JASMIJN, aanvraag)).toMatchObject({
      stand: 'teruggestuurd',
      teruggestuurd: { reden: 'Synthetische reden', tijdstip: nu },
    });
    expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual(['besluit teruggestuurd']);
    expect(await voorbereiden.biedAan(JASMIJN, aanvraag, 1)).toMatchObject({ versie: 2, teruggestuurd: null });
    await besluiten.stelVast(JAMILA, aanvraag, { versie: 2, beoordelingsversie: 1 });
    expect((await zaken.inzien(JASMIJN, aanvraag)).taken).toEqual([]);
    const over = (await auditOver(aanvraag)).filter((regel) => regel.includes('terugsturen'));
    expect(over).toEqual([`${JAMILA.id}: terugsturen (jeugdbesluit nemen)`]);
  });

  it('waar de aanvraag ligt (R-084): elke stap telt vanaf de dag waarop hij begon, tot de aanbieder antwoordt', async () => {
    const JOOST: Jeugdmedewerker = { id: `u-joost-${run}`, gemeente: VLIETDORP, rollen: ['jeugdteamleider'] };
    const ligt = async (dag: string) => {
      const bekijken = new JeugdstappenBekijken(new JeugdwerkOpslag(databases), () => `${dag}T10:00:00.000Z`);
      const { teams } = await bekijken.overzicht(JOOST);
      return teams[0]?.stappen.filter((s) => s.aantal > 0).map((s) => [s.stap, s.langstWachtend]);
    };
    expect(await ligt('2027-03-16')).toEqual([['voorbereiden', 1]]);
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    nu = '2027-03-17T10:00:00.000Z';
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    expect(await ligt('2027-03-18')).toEqual([['vaststellen', 1]]);
    nu = '2027-03-19T10:00:00.000Z';
    await besluiten.stuurTerug(JAMILA, aanvraag, { versie: 1, beoordelingsversie: 1 }, 'Synthetische reden');
    expect(await ligt('2027-03-21')).toEqual([['voorbereiden', 2]]);
    nu = '2027-03-22T10:00:00.000Z';
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    await besluiten.stelVast(JAMILA, aanvraag, { versie: 2, beoordelingsversie: 1 });
    // Bekendgemaakt in het portaal; nu is de aanbieder aan zet.
    expect(await ligt('2027-03-25')).toEqual([['antwoord', 3]]);
    await ronde('2027-03-25T10:01:00.000Z');
    expect(await ligt('2027-03-26')).toEqual([]);

    // Hetzelfde verloop, voor de terugblik: pas als het besluit bekend is, en in de eigen gemeente en het eigen team.
    const klaar = (gemeente: GemeenteId, vanaf: string) =>
      new JeugdwerkOpslag(databases).binnen(gemeente, async (opslag) => {
        const teams = (await opslag.teamsGeleidDoor(JOOST.id)).map((t) => t.id);
        return opslag.afgerondeAanvragen(teams, kalenderdatum(vanaf));
      });
    const { besluiten: bekend, antwoorden } = await klaar(VLIETDORP, '2027-03-22');
    expect(bekend).toMatchObject([
      {
        aanbiedingen: [
          { op: '2027-03-17', teruggestuurdOp: '2027-03-19' },
          { op: '2027-03-22', teruggestuurdOp: null },
        ],
        vastgesteldOp: '2027-03-22',
        bekendOp: '2027-03-22',
      },
    ]);
    expect(antwoorden).toMatchObject([{ bekendOp: '2027-03-22', goedgekeurdOp: '2027-03-25' }]);
    expect((await klaar(VLIETDORP, '2027-03-23')).besluiten).toEqual([]);
    expect(
      await klaar(
        parseGemeente(
          'heuvelstad',
          configuratie.gemeenten.map((g) => g.gemeente),
        ),
        '2027-01-01',
      ),
    ).toEqual({ besluiten: [], antwoorden: [] });
  });

  it('intrekken en vaststellen tegelijk (R-049): er is een besluit of een intrekking, nooit allebei', async () => {
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, {
      aanbieder: 'aanbieder-vlietdorp',
      motivering: 'Synthetisch',
      ingangsdatum: '2027-04-01',
      einddatum: '2027-09-30',
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    });
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    const [besluit, intrekking] = await Promise.allSettled([
      besluiten.stelVast(JAMILA, aanvraag, { versie: 1, beoordelingsversie: 1 }),
      intrekken.trekIn(JASMIJN, aanvraag, { dag: '2027-03-15', weg: 'brief' }),
    ]);
    expect([besluit.status, intrekking.status].sort()).toEqual(['fulfilled', 'rejected']);
    const aantal = async (tabel: 'jeugdbesluit' | 'jeugdintrekking') =>
      (await beheer.selectFrom(tabel).select('aanvraag').where('aanvraag', '=', aanvraag).execute()).length;
    expect([await aantal('jeugdbesluit'), await aantal('jeugdintrekking')]).toEqual(
      besluit.status === 'fulfilled' ? [1, 0] : [0, 1],
    );
    expect(await berichten()).toHaveLength(besluit.status === 'fulfilled' ? 1 : 0);
  });

  it('twee verzendrondes tegelijk: het bericht gaat één keer weg, met één toets en één poging', async () => {
    await maakBekend();
    const echt = echteKeten();
    let aangeboden = 0;
    let isBezig = () => {};
    const bezig = new Promise<void>((klaar) => (isBezig = klaar));
    let laatLos = () => {};
    const vrij = new Promise<void>((klaar) => (laatLos = klaar));
    const traag: Keten = {
      biedAan: async (gemeente, bericht) => {
        aangeboden += 1;
        isBezig();
        await vrij;
        return echt.biedAan(gemeente, bericht);
      },
      haalRetourOp: (gemeente, bericht) => echt.haalRetourOp(gemeente, bericht),
    };
    const eerste = ronde('2027-03-15T10:01:00.000Z', traag);
    await bezig;
    expect(await ronde('2027-03-15T10:01:00.000Z', traag)).toMatchObject({ aangenomen: 0 });
    laatLos();
    await eerste;
    expect(aangeboden).toBe(1);
    expect(await aantalToetsen()).toBe(1);
  });

  it('zelf afronden: de verzender laat het bericht liggen en vraagt het gezag niet meer op (GC-229)', async () => {
    await maakBekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    expect((await zaak()).taken).toEqual(['toewijzing: gezagsdrager veranderd']);
    nu = '2027-03-15T10:02:00.000Z';
    const twee = await Promise.allSettled([
      zelfAfronden.rondAf(JASMIJN, aanvraag, GEREGELD),
      zelfAfronden.rondAf(JASMIJN, aanvraag, GEREGELD),
    ]);
    expect(twee.map((p) => p.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(twee.find((p) => p.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('niets af te ronden'));
    expect(await zaak()).toEqual({ stand: 'ingetrokken', mag: false, taken: [] });
    expect((await zaken.inzien(JASMIJN, aanvraag)).toewijzing?.afrondingen).toEqual([
      { reden: 'gezagsdrager veranderd', ...GEREGELD, vastgelegdOp: nu },
    ]);

    gezagsdragers = [bsnOuder];
    const eerder = await aantalToetsen();
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ aangenomen: 0, tegengehouden: 0, onverwacht: [] });
    expect(await aantalToetsen()).toBe(eerder);
  });

  it('zelf afronden terwijl de verzender met het bericht bezig is: het afronden wacht, en het aangenomen bericht telt', async () => {
    await maakBekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    gezagsdragers = [bsnOuder];
    const echt = echteKeten();
    let isBezig = () => {};
    const bezig = new Promise<void>((klaar) => (isBezig = klaar));
    let laatLos = () => {};
    const vrij = new Promise<void>((klaar) => (laatLos = klaar));
    const versturen = ronde('2027-03-15T11:10:00.000Z', {
      biedAan: async (gemeente, bericht) => {
        isBezig();
        await vrij;
        return echt.biedAan(gemeente, bericht);
      },
      haalRetourOp: async () => undefined,
    });
    await bezig;
    const afronden = zelfAfronden.rondAf(JASMIJN, aanvraag, GEREGELD).then(
      () => 'afgerond',
      (fout: unknown) => fout,
    );
    // Het afronden staat nu te wachten op het slot van de verzender.
    expect(await Promise.race([afronden, new Promise((klaar) => setTimeout(() => klaar('wacht'), 300))])).toBe('wacht');
    laatLos();
    await versturen;
    expect(await afronden).toEqual(new JeugdstandPastNiet('bericht al verzonden'));
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
  });

  it('niet via het berichtenverkeer: een toewijzing met de reden, zonder bericht, en een taak die één keer sluit', async () => {
    await maakBekend({ nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: 'Synthetische reden' });
    expect(await berichten()).toEqual([]);
    const taak = 'toewijzing: niet via het berichtenverkeer';
    expect(await zaak()).toEqual({ stand: 'geen bericht', mag: false, taken: [taak] });
    expect((await zaken.inzien(JASMIJN, aanvraag)).toewijzing?.redenNietViaBerichtenverkeer).toBe('Synthetische reden');
    await voorbereiden.sluitTaakAf(JASMIJN, aanvraag, taak, GEREGELD);
    expect((await zaak()).taken).toEqual([]);
    await expect(voorbereiden.sluitTaakAf(JASMIJN, aanvraag, taak, GEREGELD)).rejects.toBeInstanceOf(
      JeugdstandPastNiet,
    );
  });

  it('V-J20: sluiten kan na de mail, twee keer tegelijk geeft één sluiting, en een laat antwoord is een taak', async () => {
    await maakBekend();
    await zetGedrag('geen antwoord');
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-19T10:00:00.000Z');
    await voorbereiden.sluitTaakAf(JASMIJN, aanvraag, 'toewijzing: uitgebleven', GEREGELD);
    await expect(dossier.sluit(JASMIJN, aanvraag)).rejects.toEqual(new DossierNietTeSluiten(['mail niet verstuurd']));
    const mail = await beheer
      .selectFrom('jeugdbericht')
      .select('id')
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    const poging = (uitkomst: string, reden: string) => ({
      bericht: mail.id,
      tijdstip: nu,
      uitkomst,
      reden,
      voorkeur: null,
    });
    await beheer.insertInto('jeugdkennisgeving').values(poging('niet verstuurd', 'geen adres')).execute();

    nu = '2027-03-22T10:00:00.000Z';
    const twee = await Promise.allSettled([dossier.sluit(JASMIJN, aanvraag), dossier.sluit(JASMIJN, aanvraag)]);
    expect(twee.map((p) => p.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(twee.find((p) => p.status === 'rejected')?.reason).toEqual(new JeugdstandPastNiet('dossier gesloten'));
    // De audit krijgt de klok van de database: de laatste vastlegging is vandaag, en de hulp eindigt later.
    expect((await zaken.inzien(JASMIJN, aanvraag)).dossier).toMatchObject({
      geslotenOp: nu,
      openstaand: [],
      bezwaarTot: '2027-04-26',
      bewaring: { categorie: { nummer: '8.1.2' }, bewaartermijnJaren: 20, vroegsteDagVanVernietigen: '2047-09-30' },
    });
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    const teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
    try {
      const open = teambeheer
        .voor(VLIETDORP)
        .transaction()
        .execute((trx) => jeugdOpenWerk(trx, `jeugd-${run}`, JASMIJN.id));
      expect(await open).toBe(0);
    } finally {
      await teambeheer.onModuleDestroy();
    }

    await zetGedrag('goedkeuren');
    // Ook als de ronde vóór het sluiten begon en het antwoord pas daarna ophaalde.
    await ronde('2027-03-22T09:59:30.000Z');
    expect(await zaken.werkvoorraad(JASMIJN)).toMatchObject([
      { id: aanvraag, stand: 'gesloten', taken: ['retourbericht na sluiten'] },
    ]);
    const inEenKeer = () =>
      new JeugdwerkOpslag(databases).binnen(VLIETDORP, async (o) => ({
        retouren: [...(await o.retouren([aanvraag, 'onbekend']))],
        bekendgemaakt: [...(await o.bekendgemaakt([aanvraag, 'onbekend']))],
      }));
    expect(await inEenKeer()).toEqual({
      retouren: [[aanvraag, { aantal: 1, gezien: 0 }]],
      bekendgemaakt: [aanvraag],
    });
    await voorbereiden.sluitTaakAf(JASMIJN, aanvraag, 'retourbericht na sluiten');
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    expect((await inEenKeer()).retouren).toEqual([[aanvraag, { aantal: 1, gezien: 1 }]]);
  });

  it('elke vastlegging over het dossier telt mee voor de bewaartermijn, ook die over de berichten aan de aanbieder', async () => {
    await maakBekend();
    await ronde('2027-03-15T10:01:00.000Z');
    const soorten = await new JeugdwerkOpslag(databases).binnen(VLIETDORP, async (o) =>
      (await o.sporen(aanvraag)).map((s) => s.objecttype),
    );
    // Hier is geen mail en geen document, en geen verzoek van een aanbieder: een ouder vroeg aan.
    const inDitDossier = OBJECTTYPES_VAN_HET_DOSSIER.filter(
      (o) => !['jeugdbericht', 'jeugddocument', 'jeugdontvangenbericht'].includes(o),
    );
    expect(new Set(soorten)).toEqual(new Set(inDitDossier));
    // V-J26: de ouder ziet dezelfde regels, met de naam van de aanbieder bij de toewijzing en het bericht.
    const inDeLijst = await new JeugdOpslag(databases).binnen(VLIETDORP, (o) => o.sporenBij([aanvraag]));
    expect(inDeLijst.map((s) => s.objecttype).sort()).toEqual([...soorten].sort());
    for (const { objecttype, aanbieder } of inDeLijst)
      expect(aanbieder !== null, objecttype).toBe(['jeugdtoewijzing', 'jeugduitgaandbericht'].includes(objecttype));
    const elders = await new JeugdwerkOpslag(databases).binnen(VLIETDORP, (o) => o.sporen(`${aanvraag}-anders`));
    expect(elders).toEqual([]);
  });
});
