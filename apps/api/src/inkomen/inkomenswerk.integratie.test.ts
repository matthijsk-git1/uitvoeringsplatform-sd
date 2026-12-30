import { randomUUID } from 'node:crypto';
import { type Kysely, sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BeheerOpslag } from '../beheer/adapters/database/beheer-opslag.js';
import { BeheerGeweigerd } from '../beheer/application/beheerhandeling.js';
import { TeamsBeheren } from '../beheer/application/teams-beheren.js';
import type { Schema } from '../database/schema.js';
import { GeheugenInhoudsopslag } from '../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { leesInkomenConfiguratie, leesTeambeheerConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import {
  nietInDeLijst,
  zetBedragenEnBeleid,
  zetBijstandsaanvraagKlaar,
  zetInkomensstuk,
  zetInkomensteam,
} from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { InkomensOpslag } from './adapters/database/inkomens-opslag.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { inkomenOpenWerk } from './adapters/database/open-werk.js';
import { StukNaBesluitToevoegen } from './application/stuk-na-besluit-toevoegen.js';
import { InkomensaanvraagNietGevonden } from './application/aanvrager.js';
import { BijstandAanvullen } from './application/bijstand-aanvullen.js';
import { BijstandBehandelen } from './application/bijstand-behandelen.js';
import { BijstandBerekenen } from './application/bijstand-berekenen.js';
import { BijstandBeoordelen } from './application/bijstand-beoordelen.js';
import { DraagkrachtVeranderd, InkomensinvoerGeweigerd, InkomensstandPastNiet } from './application/inkomensfouten.js';
import { BijstandBetalen } from './application/bijstand-betalen.js';
import { BijstandVervolgen, type NieuwVervolg } from './application/bijstand-vervolgen.js';
import { BijstandInstemmen, InstemmenPastNiet } from './application/bijstand-instemmen.js';
import { BijstandsbesluitVersturen } from './application/bijstandsbesluit-versturen.js';
import { InkomensdossierNietTeSluiten, InkomensdossierSluiten } from './application/dossier-sluiten.js';
import { EigenBijstandsaanvragen } from './application/eigen-bijstandsaanvragen.js';
import { Inkomensberichten } from './application/inkomensberichten.js';
import { Bijstandsbesluiten } from './application/bijstandsbesluiten.js';
import { BijstandsbesluitVoorbereiden } from './application/bijstandsbesluit-voorbereiden.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { LEGE_BEOORDELING } from './domain/beoordeling.js';
import { NarekenOpslag } from './adapters/database/nareken-opslag.js';
import { BerekeningenNarekenen } from './application/berekeningen-narekenen.js';
import { rekenNa } from './domain/bijstandsberekening.js';
import type { Rekenregels } from './domain/rekenregels.js';
import { REKENREGELS_2027_UITGAVE_1 } from './domain/rekenregels-2027-uitgave-1.js';
import { centen } from './domain/centen.js';
import { GEEN_KEUZES } from './domain/inkomensbesluit.js';
import { geldendFeit } from './domain/inkomensfeit.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { VervolgbesluitVoorbereiden } from './application/vervolgbesluit-voorbereiden.js';
import { InkomensstappenBekijken } from './application/inkomensstappen-bekijken.js';
import { InkomenswerkVerdelen, ToewijzingVeranderd } from './application/inkomenswerk-verdelen.js';
import { aantalAangeboden } from '../testhulp/ondertekening.testhulp.js';

// Behandelen en verdelen bij Inkomen op een echte database (R-072 van inkomen; migratie 0092), met de rechten van inkomen_<gemeente> en van het
// teambeheer. Eigen team, medewerkers en aanvraag per test (LES-0011).
const NU = '2027-02-22T10:00:00.000Z';
let VLIETDORP: GemeenteId;
let databases: GemeenteDatabases;
let teambeheer: GemeenteDatabases;
let beheer: Kysely<Schema>;
let zaken: BijstandBehandelen;
let beoordelen: BijstandBeoordelen;
let rekenen: BijstandBerekenen;
let aanvullen: BijstandAanvullen;
let voorbereiden: BijstandsbesluitVoorbereiden;
let besluiten: Bijstandsbesluiten;
let nu = NU;
let werk: InkomenswerkVerdelen;
let teams: TeamsBeheren;

let team: string;
let aanvraag: string;
let persoon: string;
let IVO: Inkomensmedewerker;
let IMRE: Inkomensmedewerker;
let TESSA: Inkomensmedewerker;
let INES: Inkomensmedewerker;

beforeAll(() => {
  const configuratie = leesInkomenConfiguratie(process.env);
  VLIETDORP = parseGemeente(
    'vlietdorp',
    configuratie.gemeenten.map((g) => g.gemeente),
  );
  databases = new GemeenteDatabases(configuratie);
  teambeheer = new GemeenteDatabases(leesTeambeheerConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  const opslag = new InkomenswerkOpslag(databases);
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => nu);
  werk = new InkomenswerkVerdelen(opslag, () => nu);
  beoordelen = new BijstandBeoordelen(opslag, () => nu);
  rekenen = new BijstandBerekenen(opslag, () => nu);
  aanvullen = new BijstandAanvullen(opslag, () => nu, randomUUID);
  voorbereiden = new BijstandsbesluitVoorbereiden(opslag, () => nu);
  besluiten = new Bijstandsbesluiten(opslag, new GeheugenInhoudsopslag(), () => nu, 'proefversie', randomUUID);
  teams = new TeamsBeheren(new BeheerOpslag(teambeheer), randomUUID);
});
afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await teambeheer?.onModuleDestroy();
});

beforeEach(async () => {
  nu = NU;
  const run = randomUUID().slice(0, 8);
  const wie = (naam: string, rol: string): Inkomensmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  IVO = wie('ivo', 'inkomensconsulent');
  IMRE = wie('imre', 'inkomensconsulent');
  TESSA = wie('tessa', 'inkomensteamleider');
  INES = wie('ines', 'inkomensbesluitvormer');
  await beheer.transaction().execute(async (trx) => {
    ({ team, aanvraag, persoon } = await zetBijstandsaanvraagKlaar(trx, run));
    await trx
      .insertInto('teamlid')
      .values([IVO, IMRE, TESSA].map((m) => ({ team, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
    await trx.insertInto('medewerker').values({ id: IVO.id, weergavenaam: 'Ivo Synthetisch' }).execute();
  });
});

// V-I36: wat een medewerker in een van deze tests met een aanvraag deed, vindt de inwoner terug in "Wie zag mijn gegevens" (R-072).
afterEach(async () => {
  // Udo ziet in zijn lijst ook de betalingen die een andere test achterliet.
  const personen = await beheer
    .selectFrom('inkomensaanvraag as a')
    .leftJoin('betaalopdracht as b', 'b.aanvraag', 'a.id')
    .select('a.persoon')
    .distinct()
    .where((e) => e.or([e('a.team', '=', team), e('b.kenmerk', 'is not', null)]))
    .execute();
  const actoren = [IVO, IMRE, TESSA, INES].map((m) => m.id).concat(`u-udo-${persoon}`);
  const ontbreekt = await nietInDeLijst(
    beheer,
    databases,
    VLIETDORP,
    personen.map((p) => p.persoon),
    { actoren },
  );
  expect(ontbreekt).toEqual([]);
});

const geefAan = (naar: Inkomensmedewerker, van: Inkomensmedewerker | null = null) =>
  werk.wijsToe(TESSA, aanvraag, { van: van?.id ?? null, naar: naar.id, ...(van && { reden: 'afwezig' }) });
/** In welke stap de aanvraag op die dag ligt (R-085) en hoeveel dagen al. */
const ligt = async (dag: string) => {
  const bekijken = new InkomensstappenBekijken(new InkomenswerkOpslag(databases), () => `${dag}T10:00:00.000Z`);
  const eigen = (await bekijken.overzicht(TESSA)).teams.find((t) => t.id === team);
  return eigen?.stappen.filter((s) => s.aantal > 0).map((s) => [s.stap, s.langstWachtend]);
};
const toewijzingen = () =>
  beheer
    .selectFrom('inkomenstoewijzing')
    .select(['nummer', 'consulent', 'reden'])
    .where('aanvraag', '=', aanvraag)
    .orderBy('nummer')
    .execute();

describe('bijzondere bijstand verdelen en behandelen op een echte database', () => {
  it('toewijzen, zien, oppakken, herverdelen: de vorige ziet niets meer en de nieuwe pakt zelf op', async () => {
    expect(await werk.teams(TESSA)).toMatchObject([
      {
        id: team,
        consulenten: [
          { id: IVO.id, naam: 'Ivo Synthetisch' },
          { id: IMRE.id, naam: null },
        ],
        aanvragen: [{ id: aanvraag, stand: 'nog niet toegewezen', consulent: null }],
      },
    ]);
    await geefAan(IVO);
    expect(await zaken.inzien(IVO, aanvraag)).toMatchObject({
      stand: 'toegewezen',
      inwoner: { naam: 'Nora Synthetisch', leeftijd: 34 },
      antwoorden: { leefvorm: 'alleen', maandinkomen: 144_805, vermogen: null },
      documenten: [{ soort: 'besluit van de Raad' }],
    });
    await zaken.pakOp(IVO, aanvraag);
    expect(await zaken.werkvoorraad(IVO)).toMatchObject([{ id: aanvraag, stand: 'in behandeling' }]);

    await geefAan(IMRE, IVO);
    expect(await zaken.werkvoorraad(IVO)).toEqual([]);
    await expect(zaken.pakOp(IVO, aanvraag)).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(await zaken.werkvoorraad(IMRE)).toMatchObject([{ id: aanvraag, stand: 'toegewezen' }]);
    expect(await toewijzingen()).toEqual([
      { nummer: 1, consulent: IVO.id, reden: null },
      { nummer: 2, consulent: IMRE.id, reden: 'afwezig' },
    ]);
    const audit = await beheer
      .selectFrom('audit')
      .select(['actor', 'handeling'])
      .where('object_id', '=', aanvraag)
      .orderBy('id')
      .execute();
    expect(audit.map((r) => [r.actor, r.handeling])).toEqual([
      [TESSA.id, 'raadplegen'],
      [TESSA.id, 'toewijzen'],
      [IVO.id, 'raadplegen'],
      [IVO.id, 'oppakken'],
      [IVO.id, 'raadplegen'],
      [TESSA.id, 'herverdelen'],
      [IVO.id, 'oppakken geweigerd'],
      [IMRE.id, 'raadplegen'],
    ]);
  });

  it('twee teamleiders tegelijk: één toewijzing, en de ander hoort dat de lijst verouderd is', async () => {
    const uitkomsten = await Promise.allSettled([geefAan(IVO), geefAan(IMRE)]);
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(new ToewijzingVeranderd());
    expect(await toewijzingen()).toHaveLength(1);
  });

  it('vijf keer tegelijk oppakken is één keer oppakken', async () => {
    await geefAan(IVO);
    await Promise.all(Array.from({ length: 5 }, () => zaken.pakOp(IVO, aanvraag)));
    expect(
      await beheer.selectFrom('inkomensoppakking').select('nummer').where('aanvraag', '=', aanvraag).execute(),
    ).toEqual([{ nummer: 1 }]);
  });

  it('boven het team de aanvragen waarbij de e-mail na 48 uur niet weg is, tot de kennisgever klaar is', async () => {
    const signaal = async () =>
      (
        await new InkomenswerkVerdelen(new InkomenswerkOpslag(databases), () => '2098-01-05T09:00:00.001Z').teams(TESSA)
      ).map((t) => t.emailNietVerstuurd.map((z) => z.id));
    // In een verre toekomst: een draaiende kennisgever raakt het bericht niet aan.
    const bericht = `IB-${aanvraag}`;
    await beheer
      .insertInto('inkomensbericht')
      .values({
        id: bericht,
        aanvraag,
        soort: 'ontvangstbevestiging',
        inhoud: '{}',
        datum: '2098-03-01',
        toegankelijk_op: '2098-01-03T09:00:00Z',
      })
      .execute();
    expect(await signaal()).toEqual([[aanvraag]]);
    await beheer
      .insertInto('inkomenskennisgeving')
      .values({ bericht, tijdstip: '2098-01-05T09:00:00Z', uitkomst: 'niet verstuurd', reden: 'geen adres' })
      .execute();
    expect(await signaal()).toEqual([[]]);
  });

  it('het beheer haalt een consulent met open werk niet uit het team, en noemt het domein niet (R-023, IN-I7)', async () => {
    const BRAM = { id: 'u-bram-inkomenswerk', gemeente: VLIETDORP, rollen: ['beheerder'] };
    await geefAan(IVO);
    const telling = (medewerker: string) =>
      teambeheer
        .voor(VLIETDORP)
        .transaction()
        .execute((trx) => inkomenOpenWerk(trx, team, medewerker));
    expect([await telling(IVO.id), await telling(IMRE.id)]).toEqual([1, 0]);
    const haalWeg = teams.beeindigLid(BRAM, team, { medewerker: IVO.id, rol: 'inkomensconsulent' });
    await expect(haalWeg).rejects.toBeInstanceOf(BeheerGeweigerd);
    await expect(haalWeg).rejects.toThrow(/^(?!.*(inkomen|bijstand)).*$/i);
    await geefAan(IMRE, IVO);
    expect([await telling(IVO.id), await telling(IMRE.id)]).toEqual([0, 1]);
    await teams.beeindigLid(BRAM, team, { medewerker: IVO.id, rol: 'inkomensconsulent' });
  });

  it('beoordelen: elke versie, elk feit en het besluit van de Raad komen terug zoals ze zijn vastgelegd', async () => {
    await geefAan(IVO);
    await zaken.pakOp(IVO, aanvraag);
    const verzoek = { bekendOp: kalenderdatum('2027-02-22'), vervangt: null };
    const besluit = {
      datum: kalenderdatum('2027-02-01'),
      kenmerk: '4AB1234',
      soort: 'gewone toevoeging',
      verlaging: true,
      ontvangenDoorAdvocaat: kalenderdatum('2027-02-03'),
    } as const;
    const eigenBijdrage = centen(19_600);
    await beoordelen.legRaadsbesluitVast(IVO, aanvraag, { ...verzoek, gezien: 3, eigenBijdrage, besluit });
    const waarde = { soort: 'inkomen', bedrag: centen(150_000), overDrieMaanden: true } as const;
    const geldtVanaf = kalenderdatum('2026-11-01');
    await beoordelen.legFeitVast(IVO, aanvraag, { ...verzoek, gezien: 4, vervangt: 1, waarde, geldtVanaf });
    await beoordelen.legMeldingVast(IVO, aanvraag, { gemeldOp: kalenderdatum('2027-02-01'), reden: 'Belde' });
    const nee = { antwoord: 'nee', toelichting: 'Synthetisch' } as const;
    const antwoorden = { ...LEGE_BEOORDELING, kosten: nee };
    await beoordelen.slaOp(IVO, aanvraag, 0, antwoorden);

    const gelezen = await beoordelen.inzien(IVO, aanvraag);
    expect(gelezen).toMatchObject({
      versie: 1,
      opgeslagenOp: NU,
      antwoorden,
      uitkomst: { uitkomst: 'afwijzen', wegens: 'kosten' },
      raadsbesluit: { ...besluit, eigenBijdrage, volgnummer: 4, signalen: [], nieuwBesluitTotEnMet: '2027-03-15' },
      melding: { gemeldOp: '2027-02-01', reden: 'Belde' },
    });
    expect(gelezen.feiten.at(-1)).toMatchObject({ ...waarde, geldtVanaf, herkomst: 'medewerker', telt: true });
    // De inwoner ziet nog wat hij zelf invulde.
    expect((await zaken.inzien(IVO, aanvraag)).antwoorden.maandinkomen).toBe(144_805);
    const audit = await beheer
      .selectFrom('audit')
      .select(['handeling', 'objecttype', 'object_id'])
      .where('object_id', 'like', `${aanvraag}%`)
      .where('objecttype', 'in', ['inkomensfeit', 'inkomensmelding', 'inkomensbeoordeling'])
      .orderBy('id')
      .execute();
    expect(audit.map((r) => `${r.handeling} ${r.objecttype} ${r.object_id.replace(aanvraag, 'IA')}`)).toEqual([
      'vastleggen inkomensfeit IA/4',
      'vastleggen inkomensfeit IA/5',
      'vastleggen inkomensmelding IA',
      'opslaan inkomensbeoordeling IA',
      'raadplegen inkomensbeoordeling IA',
    ]);
  });

  it('om stukken vragen: één keer, ook bij twee schermen, en de beslisdatum schuift op (R-061, R-063)', async () => {
    await geefAan(IVO);
    await zaken.pakOp(IVO, aanvraag);
    const vraag = () =>
      aanvullen.vraag(IVO, aanvraag, {
        stukken: ['besluit van de Raad', 'bewijs van inkomen'],
        uiterlijk: kalenderdatum('2027-03-08'),
      });
    const uitkomsten = await Promise.allSettled([vraag(), vraag(), vraag()]);
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    // Het besluit van de Raad van vóór de vraag was niet genoeg.
    expect((await zaken.inzien(IVO, aanvraag)).aanvulling).toMatchObject({
      stand: 'wacht',
      viaPortaal: false,
      stukken: [{ ontvangenOp: null }, { ontvangenOp: null }],
    });
    // Een week later zijn ze er: een per post, en van het andere nam Ivo de inhoud over.
    nu = '2027-03-01T10:00:00.000Z';
    const [gemeldOp, datum] = [kalenderdatum('2027-02-27'), kalenderdatum('2027-02-24')];
    await aanvullen.legOntvangstVast(IVO, aanvraag, { soort: 'bewijs van inkomen', ontvangenOp: gemeldOp });
    await beoordelen.legRaadsbesluitVast(IVO, aanvraag, {
      gezien: 3,
      bekendOp: kalenderdatum('2027-03-01'),
      vervangt: null,
      eigenBijdrage: centen(19_600),
      besluit: { datum, kenmerk: '4AB1234', soort: 'gewone toevoeging', verlaging: true, ontvangenDoorAdvocaat: null },
    });
    const [regel] = await zaken.werkvoorraad(IVO);
    expect(regel?.beslissing).toMatchObject({ einddatum: '2027-04-12', staatStil: false });
    expect((await werk.teams(TESSA))[0]?.aanvragen[0]?.beslissing).toEqual(regel?.beslissing);
    const audit = await beheer
      .selectFrom('audit')
      .select('handeling')
      .where('object_id', '=', aanvraag)
      .where('objecttype', '=', 'inkomensaanvulling')
      .orderBy('id')
      .execute();
    expect(audit.map((r) => r.handeling).sort()).toEqual([
      'ontvangst vastleggen',
      'opvragen',
      'opvragen geweigerd',
      'opvragen geweigerd',
    ]);
  });

  it('waar de aanvraag ligt (R-085): toewijzen vanaf ontvangst, stukken vanaf de vraag, en daarna telt het voorbereiden opnieuw', async () => {
    expect(await ligt('2027-02-20')).toEqual([['toewijzen', 12]]);
    await geefAan(IVO);
    await zaken.pakOp(IVO, aanvraag);
    expect(await ligt('2027-02-24')).toEqual([['voorbereiden', 2]]);
    nu = '2027-02-25T10:00:00.000Z';
    const uiterlijk = kalenderdatum('2027-03-08');
    await aanvullen.vraag(IVO, aanvraag, { stukken: ['bewijs van inkomen'], uiterlijk });
    expect(await ligt('2027-02-28')).toEqual([['stukken', 3]]);
    nu = '2027-03-02T10:00:00.000Z';
    const ontvangenOp = kalenderdatum('2027-03-01');
    await aanvullen.legOntvangstVast(IVO, aanvraag, { soort: 'bewijs van inkomen', ontvangenOp });
    expect(await ligt('2027-03-05')).toEqual([['voorbereiden', 4]]);
  });

  it('twee schermen tegelijk: één versie, en het andere hoort dat er iets veranderde', async () => {
    await geefAan(IVO);
    await zaken.pakOp(IVO, aanvraag);
    const uitkomsten = await Promise.allSettled(
      [1, 2, 3].map(() => beoordelen.slaOp(IVO, aanvraag, 0, LEGE_BEOORDELING)),
    );
    expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new InkomensstandPastNiet('beoordeling veranderd'),
      new InkomensstandPastNiet('beoordeling veranderd'),
    ]);
  });

  describe('rekenen (R-065 tot en met R-067)', () => {
    const NIETS = { andereKosten: [], eerdereKosten: null, verlaging: null };
    const verzoek = { bekendOp: kalenderdatum('2027-02-22'), vervangt: null };

    /** V-I3: een inkomen van € 1.800,00 en een eigen bijdrage van € 424,00, en elke vraag met ja beantwoord. */
    async function klaarOmTeRekenen(inkomen = 180_000) {
      await zetBedragenEnBeleid(beheer);
      await geefAan(IVO);
      await zaken.pakOp(IVO, aanvraag);
      const datum = kalenderdatum('2027-02-01');
      await beoordelen.legRaadsbesluitVast(IVO, aanvraag, {
        ...verzoek,
        gezien: 3,
        eigenBijdrage: centen(42_400),
        besluit: {
          datum,
          kenmerk: '4AB1234',
          soort: 'gewone toevoeging',
          verlaging: false,
          ontvangenDoorAdvocaat: null,
        },
      });
      await legInkomenVast(4, 1, inkomen);
      const ja = { antwoord: 'ja', toelichting: '' } as const;
      await beoordelen.slaOp(IVO, aanvraag, 0, { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja });
    }
    const legInkomenVast = (gezien: number, vervangt: number, bedrag = 180_000) =>
      beoordelen.legFeitVast(IVO, aanvraag, {
        ...verzoek,
        gezien,
        vervangt,
        waarde: { soort: 'inkomen', bedrag: centen(bedrag) },
        geldtVanaf: kalenderdatum('2027-01-01'),
      });

    it('V-I7: wat er is vastgelegd, komt precies zo terug en is na te rekenen; een nieuw feit verandert het niet', async () => {
      await klaarOmTeRekenen();
      const proef = await rekenen.proef(IVO, aanvraag, NIETS);
      if (proef.soort !== 'berekend') throw new Error(proef.soort);
      const andereKosten = [
        { bedrag: centen(10_500), herkomst: 'Synthetische nota 2' },
        { bedrag: centen(0), herkomst: 'Synthetische nota 1' },
      ];
      const na = await rekenen.legVast(IVO, aanvraag, { ...NIETS, andereKosten, gezien: 0, bijstand: centen(15_496) });

      expect(na).toMatchObject({ volgnummer: 1, vastgelegdOp: NU, verouderd: false });
      expect(na.berekening).toEqual({
        ...proef.berekening,
        invoer: { ...proef.berekening.invoer, andereKosten },
        draagkrachtNogOver: 26_904,
        zelfTeDragen: 26_904,
        bijstand: 15_496,
      });
      if (na.berekening === null) throw new Error('geen berekening');
      expect(rekenNa(na.berekening, kalenderdatum('2027-02-08'))).toEqual(na.berekening);

      await legInkomenVast(5, 5);
      expect(await rekenen.inzien(IVO, aanvraag)).toEqual({ ...na, verouderd: true });
    });

    it('V-I7: narekenen vergelijkt elke bewaarde berekening, en noemt welke iets anders geeft', async () => {
      await klaarOmTeRekenen();
      await rekenen.legVast(IVO, aanvraag, { ...NIETS, gezien: 0, bijstand: centen(4_996) });
      const andereKosten = [{ bedrag: centen(10_500), herkomst: 'Synthetische nota' }];
      await rekenen.legVast(IVO, aanvraag, { ...NIETS, andereKosten, gezien: 1, bijstand: centen(15_496) });
      const ronde = async (versies?: readonly Rekenregels[]) => {
        const { gelijk, anders } = await new BerekeningenNarekenen(new NarekenOpslag(databases), versies).ronde(
          VLIETDORP,
        );
        return { gelijk, anders: anders.filter((a) => a.aanvraag === aanvraag).map((a) => a.volgnummer) };
      };
      const eerst = await ronde();
      expect(eerst.anders).toEqual([]);
      expect(eerst.gelijk).toBeGreaterThanOrEqual(2);

      // Iemand verandert met opzet een oude versie van de regels.
      const veranderd: Rekenregels = {
        ...REKENREGELS_2027_UITGAVE_1,
        drempel: () => ({ uitkomst: 'weigeren kan', drempelbedrag: centen(1) }),
      };
      expect((await ronde([veranderd])).anders).toEqual([1, 2]);
      const regels = await beheer
        .selectFrom('audit')
        .select(['object_id', 'actor', 'doel'])
        .where('object_id', 'like', `${aanvraag}/%`)
        .where('handeling', '=', 'narekenen geeft iets anders')
        .orderBy('object_id')
        .execute();
      expect(regels).toEqual(
        [1, 2].map((n) => ({ object_id: `${aanvraag}/${n}`, actor: 'narekenaar', doel: 'berekeningen narekenen' })),
      );
    });

    it('drie schermen tegelijk: één berekening, en geen bedrag in de audit', async () => {
      await klaarOmTeRekenen();
      const uitkomsten = await Promise.allSettled(
        [1, 2, 3].map(() => rekenen.legVast(IVO, aanvraag, { ...NIETS, gezien: 0, bijstand: centen(4_996) })),
      );
      expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
        new InkomensstandPastNiet('berekening veranderd'),
        new InkomensstandPastNiet('berekening veranderd'),
      ]);
      const audit = await beheer
        .selectFrom('audit')
        .select(['handeling', 'object_id'])
        .where('objecttype', '=', 'inkomensberekening')
        .where('object_id', 'like', `${aanvraag}%`)
        .execute();
      expect(audit.map((r) => `${r.handeling} ${r.object_id.replace(aanvraag, 'IA')}`).sort()).toEqual([
        'vastleggen IA/1',
        'vastleggen geweigerd IA',
        'vastleggen geweigerd IA',
      ]);
    });

    it('R-068: opslaan en aanbieden komen precies zo terug; drie schermen geven één versie, zonder bedrag in de audit', async () => {
      await klaarOmTeRekenen();
      await zetInkomensteam(beheer);
      await rekenen.legVast(IVO, aanvraag, { ...NIETS, gezien: 0, bijstand: centen(4_996) });
      const rustOp = { beoordeling: 1, berekening: 1, feit: 5 };
      const afwijking = { bedrag: centen(10_000), reden: 'Synthetische reden' };
      const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering', afwijking };
      const eerste = { gezien: 0, rustOp, keuzes, aanbieden: false };
      const uitkomsten = await Promise.allSettled([1, 2, 3].map(() => voorbereiden.slaOp(IVO, aanvraag, eerste)));
      expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
        new InkomensstandPastNiet('besluit veranderd'),
        new InkomensstandPastNiet('besluit veranderd'),
      ]);

      const na = await voorbereiden.slaOp(IVO, aanvraag, { ...eerste, gezien: 1, aanbieden: true });
      expect(na).toMatchObject({
        stand: 'wacht op vaststellen',
        versie: 2,
        ...keuzes,
        rustOp,
        tekst: { kern: { soort: 'toekenning', bedrag: 10_000 }, afwijking: 'Synthetische reden' },
      });
      expect(await voorbereiden.inzien(IVO, aanvraag)).toEqual(na);

      await legInkomenVast(5, 5);
      expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({ stand: 'concept', veranderd: true });
      const audit = await beheer
        .selectFrom('audit')
        .select(['handeling', 'object_id'])
        .where('objecttype', '=', 'inkomensbesluit')
        .where('object_id', 'like', `${aanvraag}%`)
        .execute();
      expect(audit.map((r) => `${r.handeling} ${r.object_id.replace(aanvraag, 'IA')}`).sort()).toEqual([
        'aanbieden IA/1',
        'opslaan IA/1',
        'opslaan geweigerd IA',
        'opslaan geweigerd IA',
        'raadplegen IA',
        'raadplegen IA',
      ]);
    });

    /** Klaar om vast te stellen: versie 1, door Ivo. */
    async function biedAan(inkomen = 180_000, bijstand = 4_996) {
      await klaarOmTeRekenen(inkomen);
      await zetInkomensteam(beheer);
      await rekenen.legVast(IVO, aanvraag, { ...NIETS, gezien: 0, bijstand: centen(bijstand) });
      const rustOp = { beoordeling: 1, berekening: 1, feit: 5 };
      const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering' };
      return voorbereiden.slaOp(IVO, aanvraag, { gezien: 0, rustOp, keuzes, aanbieden: true });
    }
    const auditVanHetBesluit = async () => {
      const regels = await beheer
        .selectFrom('audit')
        .select(['handeling', 'object_id'])
        .where('objecttype', '=', 'inkomensbesluit')
        .where('actor', '=', INES.id)
        .execute();
      return regels.map((r) => `${r.handeling} ${r.object_id.replace(aanvraag, 'IA')}`).sort();
    };

    it('R-068: Ines ziet het, stelt vast, en de momentopname komt precies zo terug', async () => {
      const { tekst } = await biedAan();
      expect((await besluiten.lijst(INES)).map((b) => b.id)).toContain(aanvraag);
      expect(await besluiten.inzien(INES, aanvraag)).toMatchObject({
        versie: 1,
        inwoner: { naam: 'Nora Synthetisch', leeftijd: 34 },
        tekst,
        documenten: [{ soort: 'besluit van de Raad' }],
      });
      const vast = await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
      expect(vast).toMatchObject({ dagtekening: '2027-02-22' });
      expect(vast.kenmerk).toMatch(/^B-2027-[0-9]{6}$/);
      expect((await besluiten.lijst(INES)).map((b) => b.id)).not.toContain(aanvraag);
      expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({
        stand: 'vastgesteld, nog te versturen',
        bekendmaking: null,
        tekst: { ...tekst, kenmerk: vast.kenmerk, dagtekening: '2027-02-22' },
      });
      await expect(legInkomenVast(5, 5)).rejects.toEqual(new InkomensstandPastNiet('besluit vastgesteld'));
    });

    it('V-I28: niet behandelen, zonder beoordeling of berekening; er komt niets om te betalen', async () => {
      await geefAan(IVO);
      await zaken.pakOp(IVO, aanvraag);
      await zetInkomensteam(beheer);
      nu = '2027-02-10T10:00:00.000Z';
      const uiterlijk = kalenderdatum('2027-02-20');
      await aanvullen.vraag(IVO, aanvraag, { stukken: ['bewijs van inkomen'], uiterlijk });
      nu = NU;
      const { rustOp } = await voorbereiden.inzien(IVO, aanvraag);
      const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering', nietBehandelen: true };
      const na = await voorbereiden.slaOp(IVO, aanvraag, { gezien: 0, rustOp, keuzes, aanbieden: true });
      expect(na).toMatchObject({ stand: 'wacht op vaststellen', nietBehandelen: true, rustOp });
      expect(await voorbereiden.inzien(IVO, aanvraag)).toEqual(na);
      await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
      expect(
        await new BijstandsbesluitVersturen(new InkomenswerkOpslag(databases), () => nu, randomUUID).legVerzendingVast(
          IVO,
          aanvraag,
          '2027-02-22',
        ),
      ).toMatchObject({
        stand: 'bekendgemaakt',
        tekst: { kern: { soort: 'niet behandelen', stukken: ['bewijs van inkomen'] } },
      });
      const betalingen = await beheer
        .selectFrom('betaalopdracht')
        .select('kenmerk')
        .where('aanvraag', '=', aanvraag)
        .execute();
      expect(betalingen).toEqual([]);
    });

    it('twee besluitvormers tegelijk: één besluit, en de ander hoort dat het er al is', async () => {
      const aangeboden = () =>
        new InkomenswerkOpslag(databases).binnen(VLIETDORP, (o) => o.ooitAangeboden([aanvraag, 'onbekend']));
      expect([...(await aangeboden())]).toEqual([]);
      const vooraf = await aantalAangeboden(beheer, 'inkomen');
      await biedAan();
      expect([...(await aangeboden())]).toEqual([aanvraag]);
      expect(await aantalAangeboden(beheer, 'inkomen')).toBe(vooraf + 1);
      const uitkomsten = await Promise.allSettled(
        [1, 2, 3].map(() => besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 })),
      );
      expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(await aantalAangeboden(beheer, 'inkomen')).toBe(vooraf);
      expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
        new InkomensstandPastNiet('besluit vastgesteld'),
        new InkomensstandPastNiet('besluit vastgesteld'),
      ]);
      expect(await auditVanHetBesluit()).toEqual([
        'vaststellen IA/1',
        'vaststellen geweigerd IA',
        'vaststellen geweigerd IA',
      ]);
    });

    it('vaststellen en een nieuw feit tegelijk: nooit een besluit op iets anders dan er is bekeken', async () => {
      await biedAan();
      const [besluit, nieuwFeit] = await Promise.allSettled([
        besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 }),
        legInkomenVast(5, 5),
      ]);
      const redenen = [besluit, nieuwFeit].map((u) =>
        u?.status === 'rejected' ? (u.reason as { reden: string }).reden : null,
      );
      expect([
        [null, 'besluit vastgesteld'],
        ['onderbouwing veranderd', null],
      ]).toContainEqual(redenen);
    });

    describe('V-I22: twee aanvragen in één draagkrachtperiode', () => {
      let eerste: string;
      /** Van dezelfde inwoner twee aanvragen, elk aangeboden met alle draagkracht. Vanaf hier is `aanvraag` de tweede. */
      async function biedTweeAan() {
        nu = '2027-06-28T10:00:00.000Z';
        await biedAan();
        eerste = aanvraag;
        const run = randomUUID().slice(0, 8);
        ({ aanvraag } = await beheer
          .transaction()
          .execute((trx) => zetBijstandsaanvraagKlaar(trx, run, { team, persoon, dag: '2027-06-14' })));
        await biedAan();
      }
      const verbruik = () =>
        beheer
          .selectFrom('draagkrachtverbruik')
          .select(['aanvraag', 'nummer', 'bedrag'])
          .where('persoon', '=', persoon)
          .orderBy('aanvraag')
          .orderBy('nummer')
          .execute();

      it('tegelijk vastgesteld: er slaagt er één, en de ander hoort hoeveel er over is', async () => {
        await biedTweeAan();
        const uitkomsten = await Promise.allSettled([
          besluiten.stelVast(INES, eerste, { volgnummer: 1, versie: 1 }),
          besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 }),
        ]);
        const [gelukt] = uitkomsten.flatMap((u) => (u.status === 'fulfilled' ? [u.value.id] : []));
        expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
          new DraagkrachtVeranderd(centen(0)),
        ]);
        expect(await verbruik()).toEqual([{ aanvraag: gelukt, nummer: 0, bedrag: 37_404 }]);
      });

      it('opnieuw gerekend komt de lopende periode precies zo terug, en is de berekening na te rekenen', async () => {
        await biedTweeAan();
        await besluiten.stelVast(INES, eerste, { volgnummer: 1, versie: 1 });
        expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({ stand: 'concept', draagkrachtNu: 0 });
        const andereKosten = [{ bedrag: centen(5_000), herkomst: 'Synthetische nota' }];
        const opgave = { ...NIETS, andereKosten, gezien: 1, bijstand: centen(42_400) };
        const na = await rekenen.legVast(IVO, aanvraag, opgave);
        expect(na).toMatchObject({
          verouderd: false,
          draagkrachtNu: null,
          eerderVerbruik: [{ aanvraag: eerste, bedrag: 37_404, herkomst: null }],
          berekening: {
            periode: { begin: '2027-02-01', einde: '2028-01-31' },
            lopend: { vaststelling: 1, bedrag: 37_404, verbruikt: 37_404 },
          },
        });
        if (na.berekening === null) throw new Error('geen berekening');
        expect(rekenNa(na.berekening, kalenderdatum('2027-06-14'))).toEqual(na.berekening);

        const rustOp = { beoordeling: 1, berekening: 2, feit: 5 };
        const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering' };
        await voorbereiden.slaOp(IVO, aanvraag, { gezien: 1, rustOp, keuzes, aanbieden: true });
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 2 });
        const regels = await verbruik();
        expect(regels).toHaveLength(3);
        expect(regels).toContainEqual({ aanvraag, nummer: 0, bedrag: 0 });
        expect(regels).toContainEqual({ aanvraag, nummer: 1, bedrag: 5_000 });
        // De kop zegt hoe de aanvraag er nu voor staat, en die ging verder.
        expect(await rekenen.inzien(IVO, aanvraag)).toEqual({ ...na, zaakkop: expect.anything() });
      });
    });

    describe('bekendmaken (R-060 en R-068)', () => {
      let nora: Inwoner;
      let instemmen: BijstandInstemmen;
      beforeEach(async () => {
        const gebruikt = new Set((await beheer.selectFrom('persoon').select('bsn').execute()).map((p) => p.bsn));
        const nummer = vrijeTestnummers().find((n) => !gebruikt.has(n));
        if (nummer === undefined) throw new Error('Geen vrij testnummer meer');

        await sql`update persoon set bsn = ${nummer}, bsn_herkomst = gegevens_herkomst where id = ${persoon}`.execute(
          beheer,
        );
        nora = { id: `sub-${persoon}`, gemeente: VLIETDORP, rollen: ['inwoner'], bsn: parseBsn(nummer) };
        instemmen = new BijstandInstemmen(new InkomensOpslag(databases), () => nu);
        await beheer
          .insertInto('inkomensrekening')
          .values({
            aanvraag,
            volgnummer: 1,
            rekeningnummer: 'NL91ABNA0417164300',
            herkomst: 'inwoner',
            vastgelegd_door: persoon,
            vastgelegd_op: '2027-02-08T09:15:00Z',
          })
          .execute();
      });
      const bekendmakingen = () =>
        beheer
          .selectFrom('inkomensbekendmaking')
          .select(['kanaal', 'bekendgemaakt_op', 'bezwaar_tot'])
          .where('aanvraag', '=', aanvraag)
          .execute();
      const berichten = () =>
        beheer
          .selectFrom('inkomensbericht')
          .select(['soort', 'besluit', 'datum'])
          .where('aanvraag', '=', aanvraag)
          .execute();
      const PER_POST = { kanaal: 'post', bekendgemaakt_op: '2027-02-22', bezwaar_tot: '2027-04-05' };

      it('per post: de dag van verzending, vijf keer tegelijk is één keer, en de inwoner ziet het besluit in het portaal', async () => {
        await biedAan();
        const { kenmerk } = await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
        expect([await bekendmakingen(), await berichten()]).toEqual([[], []]);
        const eigen = new EigenBijstandsaanvragen(new InkomensOpslag(databases), () => nu);
        expect(await eigen.inzien(nora, aanvraag)).toMatchObject({ beslotenOp: null, besluiten: [] });

        const versturen = new BijstandsbesluitVersturen(new InkomenswerkOpslag(databases), () => nu, randomUUID);
        const uitkomsten = await Promise.allSettled(
          Array.from({ length: 5 }, () => versturen.legVerzendingVast(IVO, aanvraag, '2027-02-22')),
        );
        expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('al bekendgemaakt'),
        );
        expect([await bekendmakingen(), await berichten()]).toEqual([[PER_POST], []]);
        expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({ stand: 'bekendgemaakt' });
        expect(await eigen.inzien(nora, aanvraag)).toMatchObject({
          beslotenOp: '2027-02-22',
          besluiten: [{ kenmerk, kanaal: 'post', bekendgemaaktOp: '2027-02-22', bezwaarTot: '2027-04-05', eerder: [] }],
        });
      });

      it('V-I33: de dag van verzending verbeteren, vijf keer tegelijk is één keer; de inwoner ziet beide dagen en niet de reden', async () => {
        await biedAan();
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
        const later = '2027-03-01T10:00:00.000Z';
        const versturen = new BijstandsbesluitVersturen(new InkomenswerkOpslag(databases), () => later, randomUUID);
        await versturen.legVerzendingVast(IVO, aanvraag, '2027-02-24');
        const nieuw = { dag: '2027-02-22', reden: 'Synthetisch: verkeerde dag overgenomen.' };
        const uitkomsten = await Promise.allSettled(
          Array.from({ length: 5 }, () => versturen.verbeterVerzending(IVO, aanvraag, nieuw)),
        );
        expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensinvoerGeweigerd('verzenddag niet veranderd'),
        );
        // De eerste rij verandert niet.
        expect(await bekendmakingen()).toEqual([
          { ...PER_POST, bekendgemaakt_op: '2027-02-24', bezwaar_tot: '2027-04-07' },
        ]);
        const eerste = { bekendgemaaktOp: '2027-02-24', bezwaarTot: '2027-04-07', verbeterdOp: '2027-03-01' };
        const geldt = { kanaal: 'post', bekendgemaaktOp: '2027-02-22', bezwaarTot: '2027-04-05' };
        expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({
          bekendmaking: { ...geldt, eerder: [{ ...eerste, reden: nieuw.reden }] },
        });
        const eigen = new EigenBijstandsaanvragen(new InkomensOpslag(databases), () => later);
        const gezien = await eigen.inzien(nora, aanvraag);
        expect(gezien).toMatchObject({ beslotenOp: '2027-02-22', besluiten: [geldt] });
        expect(gezien.besluiten[0]?.eerder).toEqual([eerste]);
      });

      it('na later instemmen staat het meteen in het portaal, met een bericht', async () => {
        await biedAan();
        await instemmen.stemIn(nora, aanvraag);
        await expect(instemmen.stemIn(nora, aanvraag)).rejects.toEqual(new InstemmenPastNiet('al ingestemd'));
        expect(await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 })).toMatchObject({
          bezwaarTot: '2027-04-05',
        });
        expect(await bekendmakingen()).toEqual([{ ...PER_POST, kanaal: 'portaal' }]);
        expect(await berichten()).toEqual([{ soort: 'besluit', besluit: 1, datum: '2027-04-05' }]);
        const postvak = new Inkomensberichten(new InkomensOpslag(databases));
        expect(await postvak.lijst(nora)).toMatchObject([{ aanvraag, soort: 'besluit' }]);
      });

      it('R-069: de toekenning staat meteen klaar; vijf keer tegelijk vrijgeven is één keer, en niet door wie eraan werkte', async () => {
        await biedAan();
        await instemmen.stemIn(nora, aanvraag);
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
        const betalen = new BijstandBetalen(new InkomenswerkOpslag(databases), () => nu);
        const ROL = 'uitkeringsadministrateur';
        const UDO: Inkomensmedewerker = { ...INES, id: `u-udo-${persoon}`, rollen: [ROL] };
        const { kenmerk } = await beheer
          .selectFrom('betaalopdracht')
          .select('kenmerk')
          .where('aanvraag', '=', aanvraag)
          .executeTakeFirstOrThrow();
        const staat = async () => (await betalen.lijst(UDO)).betalingen.find((b) => b.kenmerk === kenmerk);
        expect(await staat()).toMatchObject({ rekening: 1, stand: 'klaargezet', houdtTegen: null });
        for (const medewerker of [INES, IVO]) {
          await expect(betalen.geefVrij({ ...medewerker, rollen: [ROL] }, kenmerk, 1)).rejects.toEqual(
            new InkomensinvoerGeweigerd('eigen zaak'),
          );
        }
        const uitkomsten = await Promise.allSettled(Array.from({ length: 5 }, () => betalen.geefVrij(UDO, kenmerk, 1)));
        expect(uitkomsten.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(uitkomsten.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('al vrijgegeven'),
        );
        expect(await staat()).toMatchObject({ stand: 'vrijgegeven', pogingen: 0, opnieuwVanaf: null });

        // Terwijl iemand de opdracht aanbiedt, wacht een ander rekeningnummer; daarna ligt het vast.
        const opEenAnder = beheer.transaction().execute(async (aanbieden) => {
          await aanbieden
            .insertInto('betaalpoging')
            .values({ kenmerk, nummer: 1, rekening: 1, tijdstip: nu })
            .execute();
          await beheer.transaction().execute(async (wijzigen) => {
            await sql`set local lock_timeout = 200`.execute(wijzigen);
            const nieuw = { volgnummer: 2, rekeningnummer: 'NL20INGB0001234567' };
            const vastgelegd = { herkomst: 'inwoner', vastgelegd_door: 'p-synthetisch', vastgelegd_op: nu };
            await wijzigen
              .insertInto('inkomensrekening')
              .values({ aanvraag, ...nieuw, ...vastgelegd })
              .execute();
            await wijzigen
              .insertInto('betaalrekening')
              .values({ kenmerk, ...nieuw, actor: 'u-iris', tijdstip: nu })
              .execute();
          });
        });
        await expect(opEenAnder).rejects.toMatchObject({ code: '55P03' });

        // Wat het betaalproces vastlegt: een poging waar het financiële systeem niets van weet (V-I9).
        await beheer.insertInto('betaalpoging').values({ kenmerk, nummer: 1, rekening: 1, tijdstip: nu }).execute();
        expect(await staat()).toMatchObject({ stand: 'onbekend', pogingen: 1, opnieuwVanaf: null });
        await beheer
          .insertInto('betaalantwoord')
          .values({ kenmerk, volgnummer: 1, poging: 1, soort: 'niet bekend', reden: null, ontvangen_op: nu })
          .execute();
        const { opnieuwVanaf } = (await staat()) ?? {};
        const later = new BijstandBetalen(new InkomenswerkOpslag(databases), () => `${opnieuwVanaf}T09:00:00.000Z`);
        const beslissingen = await Promise.allSettled([1, 2, 3].map(() => later.biedOpnieuwAan(UDO, kenmerk, 1)));
        expect(beslissingen.filter((b) => b.status === 'fulfilled')).toHaveLength(1);
        expect(await staat()).toMatchObject({ stand: 'onbekend', opnieuwVanaf: null });
        const antwoord = (volgnummer: number, soort: string) =>
          beheer
            .insertInto('betaalantwoord')
            .values({ kenmerk, volgnummer, poging: null, soort, reden: null, ontvangen_op: nu })
            .execute();
        await antwoord(2, 'uitgevoerd');
        expect(await staat()).toBeUndefined();
        await antwoord(3, 'teruggeboekt');
        expect(await staat()).toMatchObject({ stand: 'teruggeboekt', weigerreden: null });
      });

      /** Toegekend, bekendgemaakt in het portaal en betaald; geeft het kenmerk van de opdracht. */
      async function kenToeEnBetaal(inkomen?: number, bijstand?: number): Promise<string> {
        await biedAan(inkomen, bijstand);
        await instemmen.stemIn(nora, aanvraag);
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
        const { kenmerk } = await beheer
          .selectFrom('betaalopdracht')
          .select('kenmerk')
          .where('aanvraag', '=', aanvraag)
          .executeTakeFirstOrThrow();
        await beheer
          .insertInto('betaalvrijgave')
          .values({ kenmerk, rekening: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: nu })
          .execute();
        await beheer.insertInto('betaalpoging').values({ kenmerk, nummer: 1, rekening: 1, tijdstip: nu }).execute();
        await beheer
          .insertInto('betaalantwoord')
          .values({ kenmerk, volgnummer: 1, poging: null, soort: 'uitgevoerd', reden: null, ontvangen_op: nu })
          .execute();
        return kenmerk;
      }

      it('waar de aanvraag ligt (R-085): vaststellen, versturen en betalen, tot het geld er is; komt het terug, dan bij de consulent', async () => {
        await biedAan();
        expect(await ligt('2027-02-23')).toEqual([['vaststellen', 1]]);
        nu = '2027-02-24T10:00:00.000Z';
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
        expect(await ligt('2027-02-27')).toEqual([['versturen', 3]]);
        nu = '2027-03-01T10:00:00.000Z';
        const versturen = new BijstandsbesluitVersturen(new InkomenswerkOpslag(databases), () => nu, randomUUID);
        await versturen.legVerzendingVast(IVO, aanvraag, '2027-03-01');
        expect(await ligt('2027-03-05')).toEqual([['betalen', 4]]);
        const { kenmerk } = await beheer
          .selectFrom('betaalopdracht')
          .select('kenmerk')
          .where('aanvraag', '=', aanvraag)
          .executeTakeFirstOrThrow();
        await beheer
          .insertInto('betaalvrijgave')
          .values({ kenmerk, rekening: 1, actor: 'u-udo', rol: 'uitkeringsadministrateur', tijdstip: nu })
          .execute();
        await beheer.insertInto('betaalpoging').values({ kenmerk, nummer: 1, rekening: 1, tijdstip: nu }).execute();
        const antwoord = (volgnummer: number, soort: string, ontvangen_op: string) =>
          beheer
            .insertInto('betaalantwoord')
            .values({ kenmerk, volgnummer, poging: null, soort, reden: null, ontvangen_op })
            .execute();
        await antwoord(1, 'uitgevoerd', '2027-03-06T10:00:00.000Z');
        expect(await ligt('2027-03-07')).toEqual([]);
        const klaar = () =>
          new InkomenswerkOpslag(databases).binnen(VLIETDORP, async (opslag) => {
            const { besluiten: alle, betalingen } = await opslag.afgerondeAanvragen(
              [team],
              kalenderdatum('2027-03-01'),
            );
            return { besluiten: alle.filter((b) => b.bekendOp === '2027-03-01'), betalingen };
          });
        // Hetzelfde verloop, voor de terugblik.
        expect(await klaar()).toMatchObject({
          besluiten: [
            {
              aanbiedingen: [{ op: '2027-02-22', teruggestuurdOp: null }],
              vastgesteldOp: '2027-02-24',
              bekendOp: '2027-03-01',
            },
          ],
          betalingen: [{ bekendOp: '2027-03-01', uitgevoerdOp: '2027-03-06' }],
        });
        await antwoord(2, 'teruggeboekt', '2027-03-08T10:00:00.000Z');
        expect(await ligt('2027-03-10')).toEqual([['taak', 2]]);
        expect((await klaar()).betalingen).toEqual([]);
      });

      it('V-I8, V-I18: het tweede besluit komt naast het eerste; twee keer tegelijk vaststellen is één keer', async () => {
        const kenmerk = await kenToeEnBetaal();
        const eerste = await voorbereiden.inzien(IVO, aanvraag);

        nu = '2027-05-10T10:00:00.000Z';
        const opslag = new InkomenswerkOpslag(databases);
        const vervolgen = new BijstandVervolgen(opslag, () => nu);
        const vandaag = { bekendOp: kalenderdatum('2027-05-10'), vervangt: null };
        await vervolgen.legVast(IVO, aanvraag, {
          ...vandaag,
          gezien: 5,
          nieuw: {
            soort: 'besluit van de Raad',
            eigenBijdrage: centen(40_000),
            besluit: {
              datum: kalenderdatum('2027-04-19'),
              kenmerk: '2 AB 1234',
              soort: 'gewone toevoeging',
              verlaging: true,
            },
          },
        });
        await vervolgen.legVast(IVO, aanvraag, {
          ...vandaag,
          gezien: 6,
          nieuw: {
            soort: 'teruggave',
            bedrag: centen(2_400),
            betaaldDoor: 'Raad',
            stuk: 'Synthetische brief',
            geldtVanaf: kalenderdatum('2027-05-03'),
          },
        });
        const tweede = new VervolgbesluitVoorbereiden(opslag, () => nu);
        const keuze = { volgnummer: 2, feit: 7, bedrag: centen(2_400), motivering: 'Synthetische weging' };
        const schermen = await Promise.allSettled(
          [1, 2, 3].map(() => tweede.slaOp(IVO, aanvraag, { ...keuze, gezien: 0, aanbieden: true })),
        );
        expect(schermen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(schermen.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('besluit veranderd'),
        );
        expect(await tweede.inzien(IVO, aanvraag)).toMatchObject({
          volgnummer: 2,
          stand: 'wacht op vaststellen',
          belet: null,
          vervolg: { hoogstens: 2_400 },
          kern: { soort: 'terugvordering', bedrag: 2_400, hoogstens: 2_400 },
          motivering: 'Synthetische weging',
          veranderd: false,
        });
        expect((await besluiten.lijst(INES)).filter((b) => b.id === aanvraag)).toMatchObject([
          { volgnummer: 2, beslissing: null },
        ]);
        expect(await besluiten.inzien(INES, aanvraag)).toMatchObject({
          vervolg: { hoogstens: 2_400, feiten: [{ volgnummer: 6 }, { volgnummer: 7 }] },
          beoordeling: null,
        });

        const gezien = { volgnummer: 2, versie: 1 };
        const samen = await Promise.allSettled([1, 2, 3].map(() => besluiten.stelVast(INES, aanvraag, gezien)));
        expect(samen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(samen.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('besluit vastgesteld'),
        );
        expect(await berichten()).toMatchObject([{ besluit: 1 }, { besluit: 2, datum: '2027-06-21' }]);
        expect(await tweede.inzien(IVO, aanvraag)).toMatchObject({
          volgnummer: 3,
          belet: 'niets terug te vorderen',
          vervolg: { eerderBesloten: 2_400, hoogstens: 0 },
          eerder: [{ volgnummer: 2, tekst: { kern: { bedrag: 2_400 } }, bekendmaking: { bezwaarTot: '2027-06-21' } }],
        });
        expect((await zaken.werkvoorraad(IVO)).find((r) => r.id === aanvraag)).toMatchObject({ vervolgNodig: false });
        // Het eerste besluit staat zoals het was. Er is niets extra betaald, en het verbruik van de draagkracht is hetzelfde (V-I8, punt 4; J15).
        expect(await voorbereiden.inzien(IVO, aanvraag)).toEqual(eerste);
        const telBij = async (tabel: 'betaalopdracht' | 'draagkrachtverbruik') =>
          (await beheer.selectFrom(tabel).select('aanvraag').where('aanvraag', '=', aanvraag).execute()).length;
        expect([await telBij('betaalopdracht'), await telBij('draagkrachtverbruik')]).toEqual([1, 1]);
        // De inwoner ziet beide besluiten.
        const eigen = new EigenBijstandsaanvragen(new InkomensOpslag(databases), () => nu);
        expect((await eigen.inzien(nora, aanvraag)).besluiten).toMatchObject([
          { kern: { soort: 'toekenning' } },
          { kern: { soort: 'terugvordering', bedrag: 2_400 } },
        ]);

        // R-071: sluiten wacht op de mail over de besluiten. Twee keer tegelijk is één keer; komt de betaling terug, dan is het dossier weer open.
        const dossiers = new InkomensdossierSluiten(opslag, () => nu);
        await expect(dossiers.sluit(IVO, aanvraag)).rejects.toEqual(
          new InkomensdossierNietTeSluiten(['mail niet verstuurd']),
        );
        for (const { id } of await beheer
          .selectFrom('inkomensbericht')
          .select('id')
          .where('aanvraag', '=', aanvraag)
          .execute()) {
          const klaar = { bericht: id, tijdstip: nu, uitkomst: 'niet verstuurd', reden: 'geen adres', voorkeur: null };
          await beheer.insertInto('inkomenskennisgeving').values(klaar).execute();
        }
        const zichtbaar = async () => [
          (await zaken.werkvoorraad(IVO)).some((r) => r.id === aanvraag),
          (await opslag.binnen(VLIETDORP, (o) => o.aanvragenInTeams([team]))).some((a) => a.id === aanvraag),
          (await beheer.transaction().execute((trx) => inkomenOpenWerk(trx, team, IVO.id))) === 1,
        ];
        expect(await zichtbaar()).toEqual([true, true, true]);
        const sluitingen = await Promise.allSettled([1, 2, 3].map(() => dossiers.sluit(IVO, aanvraag)));
        expect(sluitingen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
        expect(sluitingen.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('dossier al gesloten'),
        );
        // V-I15, punt 4: deze gemeente richtte voor Inkomen geen termijn in, en die van een ander domein geldt nooit.
        expect((await dossiers.inzien(IVO, aanvraag)).bewaring).toBe('geen categorie');
        expect(await zichtbaar()).toEqual([false, false, false]);
        const { zaaknummer } = await zaken.inzien(IVO, aanvraag);
        expect(await dossiers.zoek(IVO, zaaknummer)).toEqual({
          id: aanvraag,
          zaaknummer,
          geslotenOp: nu,
          team,
          consulent: IVO.id,
        });
        await beheer
          .insertInto('betaalantwoord')
          .values({ kenmerk, volgnummer: 2, poging: null, soort: 'teruggeboekt', reden: null, ontvangen_op: nu })
          .execute();
        expect(await dossiers.inzien(IVO, aanvraag)).toMatchObject({
          geslotenOp: null,
          openstaand: ['betaling niet uitgevoerd'],
        });
        expect(await zichtbaar()).toEqual([true, true, true]);
      });

      // De kleinste proef van ADR-0047. Bedragen en dagen uit V-I18; de gemeente hoorde op 7 juni alleen van de Raad, en op 14 juni van Nora.
      it('V-I18: drie besluiten op een aanvraag; per dag klopt wat er is toegekend en welke eigen bijdrage de gemeente kende', async () => {
        await kenToeEnBetaal(144_805, 42_400);
        const opslag = new InkomenswerkOpslag(databases);
        const vervolgen = new BijstandVervolgen(opslag, () => nu);
        const voorstel = new VervolgbesluitVoorbereiden(opslag, () => nu);
        const legVast = (gezien: number, nieuw: NieuwVervolg) =>
          vervolgen.legVast(IVO, aanvraag, {
            gezien,
            nieuw,
            bekendOp: kalenderdatum(nu.slice(0, 10)),
            vervangt: null,
          });
        const verlaging = (bedrag: number, datum: string): NieuwVervolg => ({
          soort: 'besluit van de Raad',
          eigenBijdrage: centen(bedrag),
          besluit: { datum: kalenderdatum(datum), kenmerk: '2 AB 1234', soort: 'gewone toevoeging', verlaging: true },
        });
        const terug = (bedrag: number, dag: string): NieuwVervolg => ({
          soort: 'teruggave',
          bedrag: centen(bedrag),
          betaaldDoor: 'Raad',
          stuk: 'Synthetische brief',
          geldtVanaf: kalenderdatum(dag),
        });
        const slaOp = (volgnummer: number, feit: number, bedrag: number) =>
          voorstel.slaOp(IVO, aanvraag, {
            volgnummer,
            feit,
            bedrag: centen(bedrag),
            motivering: 'Synthetische weging',
            gezien: 0,
            aanbieden: true,
          });

        nu = '2027-05-10T10:00:00.000Z';
        await legVast(5, verlaging(19_600, '2027-04-19'));
        await legVast(6, terug(22_800, '2027-05-03'));
        nu = '2027-05-24T10:00:00.000Z';
        await slaOp(2, 7, 22_800);
        await besluiten.stelVast(INES, aanvraag, { volgnummer: 2, versie: 1 });
        nu = '2027-06-14T10:00:00.000Z';
        await legVast(7, verlaging(14_600, '2027-06-07'));
        await legVast(8, terug(5_000, '2027-06-07'));

        // Punt 4: samen meer dan de toekenning kan niet; punt 1: hoogstens 50,00.
        await expect(slaOp(3, 9, 15_000)).rejects.toMatchObject({ reden: 'bedrag past niet' });
        await slaOp(3, 9, 5_000);
        // Punt 5: twee besluitvormers tegelijk geven één besluit en één weigering.
        const samen = await Promise.allSettled(
          [1, 2].map(() => besluiten.stelVast(INES, aanvraag, { volgnummer: 3, versie: 1 })),
        );
        expect(samen.map((u) => u.status).sort()).toEqual(['fulfilled', 'rejected']);
        expect(samen.find((u) => u.status === 'rejected')?.reason).toEqual(
          new InkomensstandPastNiet('besluit vastgesteld'),
        );

        // Punt 2: wat er per saldo was toegekend.
        const eigen = new EigenBijstandsaanvragen(new InkomensOpslag(databases), () => nu);
        const reeks = (await eigen.inzien(nora, aanvraag)).besluiten;
        const saldoOp = (dag: string) =>
          reeks
            .filter((b) => b.bekendgemaaktOp <= dag)
            .reduce((saldo, { kern }) => {
              if (kern.soort === 'toekenning') return saldo + kern.bedrag;
              return kern.soort === 'terugvordering' ? saldo - kern.bedrag : saldo;
            }, 0);
        expect([saldoOp('2027-04-01'), saldoOp('2027-06-01'), saldoOp('2027-06-14')]).toEqual([42_400, 19_600, 14_600]);

        // Punt 3: op 10 juni was de tweede verlaging er al, en wist de gemeente dat nog niet.
        const feiten = (await vervolgen.inzien(IVO, aanvraag)).feiten;
        const gekend = (geldtOp: string, bekendOp: string) =>
          geldendFeit(feiten, 'eigen bijdrage', kalenderdatum(geldtOp), kalenderdatum(bekendOp))?.bedrag;
        expect(gekend('2027-06-10', '2027-06-10')).toBe(19_600);
        expect(gekend('2027-06-10', '2027-06-14')).toBe(14_600);
      });

      it('instemmen en vaststellen tegelijk: het portaal met een bericht, of de post zonder instemming', async () => {
        await biedAan();
        const [instemming, besluit] = await Promise.allSettled([
          instemmen.stemIn(nora, aanvraag),
          besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 }),
        ]);
        expect(besluit.status).toBe('fulfilled');
        const kanalen = (await bekendmakingen()).map((b) => b.kanaal);
        if (instemming.status === 'fulfilled') expect(kanalen).toEqual(['portaal']);
        else expect([instemming.reason, kanalen]).toEqual([new InstemmenPastNiet('al vastgesteld'), []]);
      });
    });

    it('R-070: na de toekenning verandert het besluit niet; drie schermen leggen één feit vast, en een mens handelt het af', async () => {
      await biedAan();
      await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
      const besluit = await voorbereiden.inzien(IVO, aanvraag);
      nu = '2027-05-10T10:00:00.000Z';
      const vervolgen = new BijstandVervolgen(new InkomenswerkOpslag(databases), () => nu);
      const vandaag = { bekendOp: kalenderdatum('2027-05-10'), vervangt: null };
      const raadsbesluit = {
        datum: kalenderdatum('2027-04-19'),
        kenmerk: '2 AB 1234',
        soort: 'gewone toevoeging',
        verlaging: true,
      } as const;
      const nieuw = { soort: 'besluit van de Raad', eigenBijdrage: centen(40_000), besluit: raadsbesluit } as const;
      const schermen = await Promise.allSettled(
        [1, 2, 3].map(() => vervolgen.legVast(IVO, aanvraag, { ...vandaag, nieuw, gezien: 5 })),
      );
      expect(schermen.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(schermen.find((u) => u.status === 'rejected')?.reason).toEqual(
        new InkomensstandPastNiet('feiten veranderd'),
      );
      const na = await vervolgen.legVast(IVO, aanvraag, {
        ...vandaag,
        gezien: 6,
        nieuw: {
          soort: 'teruggave',
          bedrag: centen(1_000),
          betaaldDoor: 'advocaat',
          stuk: 'Synthetische brief',
          geldtVanaf: kalenderdatum('2027-05-03'),
        },
      });
      expect(na).toMatchObject({
        vervolg: { toegekend: 4_996, verschil: 2_400, teruggekregen: 1_000, hoogstens: 1_000 },
        feiten: [
          { volgnummer: 6, bedrag: 40_000, raadsbesluit: { ...raadsbesluit, ontvangenDoorAdvocaat: null } },
          { volgnummer: 7, bedrag: 1_000, betaaldDoor: 'advocaat', stuk: 'Synthetische brief', raadsbesluit: null },
        ],
        taken: [
          { soort: 'terugvordering beoordelen', feit: 7 },
          { soort: 'teruggave nagaan', feit: 6 },
        ],
      });
      expect(await vervolgen.inzien(IVO, aanvraag)).toEqual(na);

      // Zolang er iets terug te vorderen is, sluit niemand een taak af. Blijkt de teruggave er niet geweest, dan kan het wel, en één keer.
      const handelAf = () => vervolgen.handelAf(IVO, aanvraag, 6, 'Synthetisch');
      await expect(handelAf()).rejects.toEqual(new InkomensstandPastNiet('eerst een besluit'));
      const geldtVanaf = kalenderdatum('2027-05-03');
      const nietTerug = {
        soort: 'teruggave',
        bedrag: centen(0),
        betaaldDoor: 'advocaat',
        stuk: 'Synthetisch',
      } as const;
      await vervolgen.legVast(IVO, aanvraag, {
        ...vandaag,
        vervangt: 7,
        gezien: 7,
        nieuw: { ...nietTerug, geldtVanaf },
      });
      const twee = await Promise.allSettled([handelAf(), handelAf()]);
      expect(twee.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(twee.find((u) => u.status === 'rejected')?.reason).toEqual(
        new InkomensstandPastNiet('niets af te handelen'),
      );
      const weg = { soort: 'toevoeging ingetrokken', reden: 'onjuiste gegevens', geldtVanaf } as const;
      expect(await vervolgen.legVast(IVO, aanvraag, { ...vandaag, nieuw: weg, gezien: 8 })).toMatchObject({
        feiten: [
          { volgnummer: 6, afgehandeld: { toelichting: 'Synthetisch', tijdstip: nu } },
          { volgnummer: 7, gecorrigeerd: true, afgehandeld: null },
          { volgnummer: 8, bedrag: 0 },
          { volgnummer: 9, reden: 'onjuiste gegevens' },
        ],
        taken: [{ soort: 'toevoeging ingetrokken', feit: 9 }],
      });
      expect((await zaken.werkvoorraad(IVO)).find((r) => r.id === aanvraag)).toMatchObject({ vervolgNodig: true });
      // Het besluit staat zoals het was, en is nog na te rekenen (V-I7, V-I8).
      expect(await voorbereiden.inzien(IVO, aanvraag)).toEqual({ ...besluit, zaakkop: expect.anything() });
    });

    it('V-I34: een stuk na de toekenning, per post en uit het portaal, komt precies zo terug; drie keer tegelijk beoordelen is één keer', async () => {
      // Een stuk van vóór het besluit is geen taak.
      await beheer.transaction().execute((trx) => zetInkomensstuk(trx, aanvraag, '2027-02-09T10:00:00Z'));
      await biedAan();
      await besluiten.stelVast(INES, aanvraag, { volgnummer: 1, versie: 1 });
      nu = '2027-05-10T10:00:00.000Z';
      const opslag = new InkomenswerkOpslag(databases);
      const vervolgen = new BijstandVervolgen(opslag, () => nu);
      const stukken = new StukNaBesluitToevoegen(opslag, new GeheugenInhoudsopslag(randomUUID), () => nu, randomUUID);
      const pdf = new TextEncoder().encode('%PDF-1.7 synthetisch');
      const eerste = (await stukken.voegToe(IVO, aanvraag, 'besluit van de Raad', pdf)).stukken[0]?.id ?? '';
      const later = '2027-05-10T11:00:00.000Z';
      const tweede = await beheer
        .transaction()
        .execute((trx) => zetInkomensstuk(trx, aanvraag, later, 'bewijs van teruggave'));
      const open = await vervolgen.inzien(IVO, aanvraag);
      expect(open.stukken).toEqual([
        { id: eerste, soort: 'besluit van de Raad', herkomst: 'medewerker', toegevoegdOp: nu, afgehandeld: null },
        { id: tweede, soort: 'bewijs van teruggave', herkomst: 'inwoner', toegevoegdOp: later, afgehandeld: null },
      ]);
      expect(open.taken).toEqual([eerste, tweede].map((stuk) => ({ soort: 'stuk beoordelen', stuk })));
      expect((await zaken.werkvoorraad(IVO)).find((r) => r.id === aanvraag)).toMatchObject({ vervolgNodig: true });

      const na = await vervolgen.legVast(IVO, aanvraag, {
        bekendOp: kalenderdatum('2027-05-10'),
        vervangt: null,
        gezien: 5,
        uitStuk: tweede,
        nieuw: {
          soort: 'teruggave',
          bedrag: centen(1_000),
          betaaldDoor: 'advocaat',
          stuk: 'Synthetisch',
          geldtVanaf: kalenderdatum('2027-05-03'),
        },
      });
      expect(na.stukken[1]?.afgehandeld).toEqual({ toelichting: null, feit: 6, tijdstip: nu });
      const keren = await Promise.allSettled(
        [1, 2, 3].map(() => vervolgen.handelStukAf(IVO, aanvraag, eerste, 'Hetzelfde besluit')),
      );
      expect(keren.filter((u) => u.status === 'fulfilled')).toHaveLength(1);
      expect(keren.find((u) => u.status === 'rejected')?.reason).toEqual(
        new InkomensstandPastNiet('stuk al beoordeeld'),
      );
      const klaar = await vervolgen.inzien(IVO, aanvraag);
      expect(klaar.stukken[0]?.afgehandeld).toEqual({ toelichting: 'Hetzelfde besluit', feit: null, tijdstip: nu });
      expect(klaar.taken.map((t) => t.soort)).not.toContain('stuk beoordelen');
      const regels = await beheer
        .selectFrom('audit')
        .select(['handeling', 'object_id'])
        .where('objecttype', '=', 'inkomensstukafhandeling')
        .where('handeling', '=', 'afhandelen')
        .where('actor', '=', IVO.id)
        .orderBy('id')
        .execute();
      expect(regels).toEqual([tweede, eerste].map((object_id) => ({ handeling: 'afhandelen', object_id })));
    });

    it('terugsturen: de reden komt terug bij de consulent en staat niet in de audit', async () => {
      await biedAan();
      await besluiten.stuurTerug(INES, aanvraag, { volgnummer: 1, versie: 1 }, 'Synthetische reden');
      expect(await voorbereiden.inzien(IVO, aanvraag)).toMatchObject({
        stand: 'teruggestuurd',
        teruggestuurd: { reden: 'Synthetische reden', op: NU },
      });
      expect((await besluiten.lijst(INES)).map((b) => b.id)).not.toContain(aanvraag);
      expect(await ligt('2027-02-25')).toEqual([['voorbereiden', 3]]);
      expect(await auditVanHetBesluit()).toEqual(['terugsturen IA/1']);
    });
  });
});
