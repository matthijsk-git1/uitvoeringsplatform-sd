import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NagebootsteKeten } from '../berichtenverkeer/adapters/keten/nagebootste-keten.js';
import type { Schema } from '../database/schema.js';
import { leesConfiguratie, leesKetenverzenderConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import type { BrpPersoon } from '../personen/application/brp.js';
import type { Gezagsbron, GezagOverKind } from '../personen/application/gezagsbron.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { beheerdatabase, nietInDeLijst } from '../testhulp/jeugd.testhulp.js';
import { JeugdverzendOpslag } from './adapters/database/jeugdverzend-opslag.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { NagebootsteVerzoeken, OntvangstOpslag } from './adapters/database/ontvangst-opslag.js';
import { VerwerkOpslag } from './adapters/database/verwerk-opslag.js';
import { IjwBerichten } from './adapters/ijw/ijw-berichten.js';
import type { VerzoekVanAanbieder } from './adapters/ijw/verzoek-315.js';
import { IjwXsd } from './adapters/ijw/xsd.js';
import { jeugdaanwijzingUitDatabase, jeugdkopUitDatabase } from './adapters/keten/aanwijzing.js';
import { BesluitPerPost } from './application/besluit-per-post.js';
import { BesluitVoorbereiden } from './application/besluit-voorbereiden.js';
import { weigering } from './application/besluitroute.testhulp.js';
import { BriefNaVerwijzing } from './application/brief-na-verwijzing.js';
import { DossierSluiten } from './application/dossier-sluiten.js';
import { gezin } from './application/geheugen-toewijzing.testhulp.js';
import { GezagOpvragen } from './application/gezag-opvragen.js';
import { GezagsdragersVragen } from './application/gezagsdragers-vragen.js';
import { Jeugdbesluiten } from './application/jeugdbesluiten.js';
import type { Jeugdmedewerker } from './application/jeugdmedewerker.js';
import { Jeugdontvanger } from './application/jeugdontvanger.js';
import { JeugdstappenBekijken } from './application/jeugdstappen-bekijken.js';
import { Jeugdverzender } from './application/jeugdverzender.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './application/kinderen-toetsen.js';
import { Toewijzingsberichten } from './application/toewijzingsberichten.js';
import { VerwijzingToetsen } from './application/verwijzing-toetsen.js';
import { VerzoekenVerwerken } from './application/verzoeken-verwerken.js';
import { VerzoekenZonderZaak } from './application/verzoeken-zonder-zaak.js';

// Van het verzoek van een aanbieder tot de toewijzing op een echte database (R-110 tot en met R-114 in docs/context/jeugd/regels.md; ADR-0058; migratie 0138), met
// concept-cases GC-350, GC-351 en GC-352: ontvangen als ketenverzender_<gemeente>, verwerken en behandelen als app_<gemeente>, met de echte XSD's van iJw 3.2. De regels
// zelf staan in application/verwijzingroute.test.ts. Eigen team en gezin per test (LES-0011); elke ronde doet alleen de eigen berichten.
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
let ontvanger: Jeugdontvanger;
let verwerken: VerzoekenVerwerken;
let zaken: JeugdzakenBehandelen;
let verdelen: JeugdwerkVerdelen;
let toetsen: VerwijzingToetsen;
let gezag: GezagOpvragen;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
let brief: BriefNaVerwijzing;
let perPost: BesluitPerPost;

let nu: string;
let run: string;
let gemeentecode: string;
let jeugdteamVooraf: string | null;
let bsn: { kai: string; olga: string; pim: string };
let brp: Map<string, BrpPersoon>;
let JASMIJN: Jeugdmedewerker;
let JAMILA: Jeugdmedewerker;
let JOOST: Jeugdmedewerker;

const klok = () => nu;
const samen = (): GezagOverKind => ({
  kind: parseBsn(bsn.kai),
  antwoord: 'gezamenlijk ouderlijk gezag',
  gezagsdragers: [parseBsn(bsn.olga), parseBsn(bsn.pim)],
  inOnderzoek: false,
});
const bron: Gezagsbron = { naam: 'proef', gezagOver: async () => samen(), kinderenVan: async () => [] };
const geenAanvrager: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
  vanDeAanvrager: () => Promise.reject(new Error('een zaak na een verwijzing heeft geen aanvrager')),
};

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  verzenddatabases = new GemeenteDatabases(leesKetenverzenderConfiguratie(process.env));
  beheer = beheerdatabase('vlietdorp');
  xsd = IjwXsd.laad();
  formaat = new IjwBerichten(xsd);
  const opslag = new JeugdwerkOpslag(databases);
  const bevraag = async (_: unknown, nummer: string) => brp.get(nummer);
  const gezagsdragers = new GezagsdragersVragen(bron, { bevraag }, opslag, randomUUID);
  const berichten = new Toewijzingsberichten({ bevraag }, formaat, randomUUID);
  const wachtend = new NagebootsteVerzoeken(verzenddatabases);
  ontvanger = new Jeugdontvanger(
    {
      wachtend: async (g, n) => (await wachtend.wachtend(g, n)).filter((b) => b.id.startsWith(run)),
      bevestig: (g, id) => wachtend.bevestig(g, id),
    },
    new OntvangstOpslag(verzenddatabases),
    formaat,
    () => `${run}-${randomUUID()}`.slice(0, 40),
  );
  const teVerwerken = new VerwerkOpslag(databases);
  verwerken = new VerzoekenVerwerken(
    {
      teVerwerken: async (g, n) => (await teVerwerken.teVerwerken(g, n)).filter((b) => b.id.startsWith(`JO-${run}`)),
      binnen: teVerwerken.binnen.bind(teVerwerken) as typeof teVerwerken.binnen,
    },
    formaat,
    { bevraag },
    klok,
    randomUUID,
  );
  zaken = new JeugdzakenBehandelen(opslag, klok);
  verdelen = new JeugdwerkVerdelen(opslag, klok);
  toetsen = new VerwijzingToetsen(opslag, klok);
  gezag = new GezagOpvragen(opslag, gezagsdragers, klok);
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, geenAanvrager, gezagsdragers, berichten, klok, randomUUID, 'proefversie');
  brief = new BriefNaVerwijzing(opslag, gezagsdragers, klok);
  perPost = new BesluitPerPost(opslag, geenAanvrager, berichten, klok);
  const instelling = await beheer
    .selectFrom('gemeente_instelling')
    .select(['gemeentecode', 'jeugdteam'])
    .executeTakeFirstOrThrow();
  gemeentecode = instelling.gemeentecode ?? '';
  jeugdteamVooraf = instelling.jeugdteam;
});

const zetJeugdteamOp = (jeugdteam: string | null) =>
  beheer.updateTable('gemeente_instelling').set({ jeugdteam }).execute();

afterAll(async () => {
  xsd?.sluit();
  await beheer?.destroy();
  await databases?.onModuleDestroy();
  await verzenddatabases?.onModuleDestroy();
});

beforeEach(async () => {
  run = randomUUID().slice(0, 8);
  nu = '2027-02-03T09:00:00.000Z';
  const wie = (naam: string, rol: string): Jeugdmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  JASMIJN = wie('jasmijn', 'jeugdconsulent');
  JAMILA = wie('jamila', 'jeugdbesluitvormer');
  JOOST = wie('joost', 'jeugdteamleider');
  const bekend = new Set((await beheer.selectFrom('persoon').select('bsn').execute()).map((r) => r.bsn));
  const [kai, olga, pim] = vrijeTestnummers().filter((nummer) => !bekend.has(nummer));
  if (kai === undefined || olga === undefined || pim === undefined) throw new Error('te weinig vrije testnummers');
  bsn = { kai, olga, pim };
  const { kind, ouder } = gezin();
  brp = new Map<string, BrpPersoon>([
    [kai, { ...kind, geboortedatum: '2018-06-01' }],
    [olga, ouder],
    [pim, { ...ouder, voornamen: 'Pim', geslacht: 'man', huisnummer: '99', huisnummerGetal: 99 }],
  ]);
  await beheer
    .insertInto('team')
    .values({ id: `jeugd-${run}`, naam: 'Proef Jeugd', domein: 'jeugd' })
    .execute();
  await beheer
    .insertInto('teamlid')
    .values([JASMIJN, JOOST].map((m) => ({ team: `jeugd-${run}`, medewerker: m.id, rol: m.rollen[0] ?? '' })))
    .execute();
  await zetJeugdteamOp(`jeugd-${run}`);
});

const eigenZaken = async () =>
  (await beheer.selectFrom('jeugdaanvraag').select('id').where('team', '=', `jeugd-${run}`).execute()).map((r) => r.id);

// Elke handeling van een medewerker op de zaak is er een die "Wie zag mijn gegevens" kent of bewust weglaat (V-J26).
afterEach(async () => {
  await zetJeugdteamOp(jeugdteamVooraf);
  const actoren = [JASMIJN, JOOST, JAMILA].map((m) => m.id);
  expect(await nietInDeLijst(beheer, databases, VLIETDORP, await eigenZaken(), actoren)).toEqual([]);
});

const PRODUCT: VerzoekVanAanbieder['producten'][number] = {
  referentie: 'DB-77',
  categorie: '45',
  code: 'VJ45',
  ingangsdatum: kalenderdatum('2027-02-15'),
  einddatum: kalenderdatum('2027-08-14'),
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  budget: null,
  verwijzer: { type: 'huisarts', naam: 'Huisarts Proef', code: null },
  commentaar: 'Synthetisch commentaar',
};
const verzoek = (anders: Partial<VerzoekVanAanbieder> = {}): VerzoekVanAanbieder => ({
  afzender: '00000001',
  ontvanger: gemeentecode,
  identificatie: run,
  dagtekening: '2027-02-03',
  kind: { bsn: bsn.kai, geboortedatum: '2018-06-01', geslachtsnaam: 'Synthetisch', voornamen: 'Kai' },
  gezagsdragerBekend: false,
  producten: [PRODUCT],
  ...anders,
});
/** De aanbieder stuurt, de verzender haalt op, en de API maakt er een zaak van. */
const stuur = async (bericht: VerzoekVanAanbieder, volgnummer = 1) => {
  await beheer
    .insertInto('nagebootst_verzoekbericht')
    .values({ id: `${run}-${volgnummer}`, inhoud: formaat.maakVerzoekbericht(bericht) })
    .execute();
  const ontvangst = await ontvanger.ronde(VLIETDORP, nu);
  expect(ontvangst.mislukt).toEqual([]);
  const verwerking = await verwerken.ronde(VLIETDORP);
  expect(verwerking.mislukt).toEqual([]);
  return { ontvangst, verwerking };
};
const ontvangen = () =>
  beheer
    .selectFrom('jeugdontvangenbericht as o')
    .innerJoin('jeugduitgaandbericht as u', 'u.ontvangen', 'o.id')
    .select(['o.id', 'o.uitkomst', 'o.retourcodes', 'o.inhoud', 'u.id as antwoord', 'u.inhoud as xml'])
    .where('o.identificatie', '=', run)
    .execute();

describe('een verzoek van een aanbieder ontvangen (GC-350, GC-351)', () => {
  it('wordt een zaak bij het Jeugdteam, met één antwoord in goede orde; hetzelfde bericht nog eens geeft niets nieuws', async () => {
    const { ontvangst, verwerking } = await stuur(verzoek());
    expect(ontvangst).toMatchObject({ goedgekeurd: 1, afgekeurd: 0 });
    expect(verwerking).toMatchObject({ zaken: 1, zonderZaak: 0 });
    expect(await ontvangen()).toMatchObject([
      { uitkomst: 'goedgekeurd', retourcodes: [], inhoud: expect.stringContaining(bsn.kai) },
    ]);
    const [id] = await eigenZaken();
    const bijJoost = (await verdelen.teams(JOOST)).flatMap((t) => t.aanvragen);
    expect(bijJoost).toMatchObject([{ id, weg: 'verwijzing' }]);

    const nogEens = await stuur(verzoek(), 2);
    expect(nogEens.ontvangst).toMatchObject({ goedgekeurd: 0, dubbel: 1 });
    expect(nogEens.verwerking).toMatchObject({ zaken: 0 });
    expect(await ontvangen()).toHaveLength(1);
    expect(await eigenZaken()).toEqual([id]);
  });

  it('twee producten worden twee zaken van hetzelfde kind', async () => {
    const tweede = { ...PRODUCT, referentie: 'DB-78', categorie: '50', code: null };
    expect((await stuur(verzoek({ producten: [PRODUCT, tweede] }))).verwerking).toMatchObject({ zaken: 2 });
    const personen = await beheer
      .selectFrom('jeugdbetrokkenheid')
      .select(['rol', 'persoon'])
      .where('aanvraag', 'in', await eigenZaken())
      .execute();
    expect(personen.map((p) => p.rol)).toEqual(['jeugdige', 'jeugdige']);
    expect(new Set(personen.map((p) => p.persoon)).size).toBe(1);
  });

  it('kent de BRP het kind niet, dan is er geen zaak en ziet de teamleider waarom', async () => {
    brp.clear();
    expect((await stuur(verzoek())).verwerking).toMatchObject({ zaken: 0, zonderZaak: 1 });
    expect(await eigenZaken()).toEqual([]);
    const lijst = new VerzoekenZonderZaak(new JeugdwerkOpslag(databases), klok);
    expect(await lijst.lijst(JOOST)).toContainEqual({
      ontvangenOp: '2027-02-03',
      aanbieder: expect.any(String) as string,
      referentie: 'DB-77',
      reden: 'kind onbekend',
    });
    nu = '2027-04-01T09:00:00.000Z';
    expect((await lijst.lijst(JOOST)).filter((v) => v.ontvangenOp === '2027-02-03')).toEqual([]);
  });

  it('een bericht voor een andere gemeente: afgekeurd, zonder zaak, en de inhoud blijft niet bewaard', async () => {
    const { ontvangst, verwerking } = await stuur(verzoek({ ontvanger: '0999' }));
    expect(ontvangst).toMatchObject({ goedgekeurd: 0, afgekeurd: 1 });
    expect(verwerking).toMatchObject({ zaken: 0, zonderZaak: 0 });
    const [rij] = await ontvangen();
    expect(rij).toMatchObject({ uitkomst: 'afgekeurd', inhoud: null });
    expect(rij?.retourcodes).not.toEqual([]);
    expect(rij?.xml).not.toContain(bsn.kai);
  });
});

describe('van de zaak tot de toewijzing (GC-352)', () => {
  const DRIE_KEER_JA = {
    woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' },
    woonplaatsToelichting: '',
    verwijzing: true,
    verwijzingToelichting: 'Synthetisch',
    contract: true,
    contractToelichting: '',
  };

  it('toets, gezag, besluit, twee brieven, en één JW301 met de referentie en Olga die de aanbieder aanneemt', async () => {
    await stuur(verzoek());
    const [id = ''] = await eigenZaken();
    await verdelen.wijsToe(JOOST, id, { van: null, naar: JASMIJN.id });
    await zaken.pakOp(JASMIJN, id);
    expect(await zaken.inzien(JASMIJN, id)).toMatchObject({
      hulpvraag: null,
      aanvrager: null,
      beslissing: { einddatum: '2027-02-10' },
      verwijzing: { gevraagd: { referentie: 'DB-77', omvang: PRODUCT.omvang }, commentaar: 'Synthetisch commentaar' },
    });
    expect(await toetsen.slaOp(JASMIJN, id, 0, DRIE_KEER_JA)).toMatchObject({
      versie: 1,
      toets: { verwijzingToelichting: 'Synthetisch' },
      bekend: { leeftijd: 8, product: 'levert het gevraagde product', looptAl: false },
    });
    expect(await gezag.vraagOp(JASMIJN, id)).toEqual({ id, uitkomst: 'vastgesteld' });
    const ouders = (await zaken.inzien(JASMIJN, id)).verwijzing?.gezagsdragers ?? [];
    const ouder = (naam: string) => ouders.find((o) => o.naam.startsWith(naam))?.id ?? '';
    expect(ouders).toHaveLength(2);

    const concept = { ...PRODUCT, aanbieder: 'aanbieder-vlietdorp', motivering: 'Synthetisch', gezagsdrager: '' };
    const invoer = { ...concept, omvang: PRODUCT.omvang ?? {}, einddatum: PRODUCT.einddatum ?? '' };
    await voorbereiden.slaOp(JASMIJN, id, 0, invoer);
    await voorbereiden.biedAan(JASMIJN, id, 1);
    expect(await besluiten.lijst(JAMILA)).toContainEqual(expect.objectContaining({ id }));
    nu = '2027-02-09T10:00:00.000Z';
    await besluiten.stelVast(JAMILA, id, { versie: 1, beoordelingsversie: 1 });
    expect(await weigering(perPost.legVerzendingVast(JASMIJN, id, '2027-02-09'))).toBe('brief nog niet geopend');
    for (const naam of ['Olga', 'Pim']) {
      const aanOuder = await brief.open(JASMIJN, id, ouder(naam));
      expect(aanOuder.aan).toContain(naam);
      expect(JSON.stringify(aanOuder)).not.toContain(naam === 'Olga' ? 'Pim' : 'Olga');
    }
    expect(await perPost.legVerzendingVast(JASMIJN, id, '2027-02-09')).toMatchObject({ bezwaarTot: '2027-03-23' });

    const [bericht, ...rest] = await beheer
      .selectFrom('jeugduitgaandbericht as b')
      .innerJoin('jeugdaanbiedertoewijzing as t', 't.id', 'b.toewijzing')
      .select(['b.id', 'b.inhoud', 't.referentie_aanbieder', 't.gezagsdrager'])
      .where('t.aanvraag', '=', id)
      .execute();
    expect(rest).toEqual([]);
    expect(bericht).toMatchObject({ referentie_aanbieder: 'DB-77', gezagsdrager: ouder('Olga') });
    for (const wel of ['DB-77', bsn.kai, 'Olga']) expect(bericht?.inhoud).toContain(wel);
    for (const niet of ['Pim', bsn.olga, bsn.pim, 'Huisarts Proef']) expect(bericht?.inhoud).not.toContain(niet);

    // Het antwoord op het verzoek gaat in dezelfde ronde mee, zonder het gezag te toetsen.
    const mijn = new Set([bericht?.id, ...(await ontvangen()).map((o) => o.antwoord)]);
    const wachtrij = new JeugdverzendOpslag(verzenddatabases);
    const vanMij = async (ids: Promise<string[]>) => (await ids).filter((m) => mijn.has(m));
    const verzender = new Jeugdverzender(
      {
        teVersturen: (g, t, n) => vanMij(wachtrij.teVersturen(g, t, n)),
        wachtendOpRetour: (g) => vanMij(wachtrij.wachtendOpRetour(g)),
        metSlot: wachtrij.metSlot.bind(wachtrij) as typeof wachtrij.metSlot,
      },
      new NagebootsteKeten(
        formaat,
        jeugdaanwijzingUitDatabase(verzenddatabases),
        jeugdkopUitDatabase(verzenddatabases),
        () => '2027-02-09',
      ),
      formaat,
      bron,
      randomUUID,
    );
    const verslag = await verzender.ronde(VLIETDORP, '2027-02-09T10:01:00.000Z');
    expect(verslag).toMatchObject({ aangenomen: 2, goedgekeurd: 1, tegengehouden: 0 });
    expect(await zaken.inzien(JASMIJN, id)).toMatchObject({
      besluit: 'bekendgemaakt',
      toewijzing: { stand: 'geaccepteerd' },
      taken: [],
    });
    const stappen = await new JeugdstappenBekijken(new JeugdwerkOpslag(databases), klok).overzicht(JOOST);
    expect(stappen.teams.map((t) => t.id)).toEqual([`jeugd-${run}`]);
    expect(await new DossierSluiten(new JeugdwerkOpslag(databases), klok).sluit(JASMIJN, id)).toMatchObject({ id });

    // Een tweede verzoek voor hetzelfde product: de toets zegt dat er al een toewijzing loopt.
    await stuur(verzoek({ identificatie: `${run}b`, producten: [{ ...PRODUCT, referentie: 'DB-79' }] }), 3);
    const [tweede = ''] = (await eigenZaken()).filter((z) => z !== id);
    await verdelen.wijsToe(JOOST, tweede, { van: null, naar: JASMIJN.id });
    await zaken.pakOp(JASMIJN, tweede);
    expect(await toetsen.inzien(JASMIJN, tweede)).toMatchObject({ bekend: { looptAl: true } });
  });

  it('geen BSN, naam of commentaar in de audit, en het ontvangen en verwerken staan er met een eigen actor', async () => {
    await stuur(verzoek());
    const [id = ''] = await eigenZaken();
    const [bericht] = await ontvangen();
    const regels = await databases
      .voor(VLIETDORP)
      .selectFrom('audit')
      .selectAll()
      .where('object_id', 'in', [id, bericht?.id ?? ''])
      .execute();
    expect(regels.map((r) => `${r.actor}: ${r.handeling}`).sort()).toEqual([
      'ketenverzender: verzoek ontvangen',
      'verzoeken verwerken: zaak maken uit verzoek',
    ]);
    expect(JSON.stringify(regels)).not.toMatch(new RegExp(`${bsn.kai}|Kai|Synthetisch|Huisarts`));
  });
});
