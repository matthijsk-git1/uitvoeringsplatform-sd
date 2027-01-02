import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { GEEN_GEZAGSVRAAG } from './application/besluitroute.testhulp.js';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { type GemeenteId, parseGemeente } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { beheerdatabase, nietInDeLijst, zetJeugdaanvraagKlaar } from '../testhulp/jeugd.testhulp.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { JeugdaanvraagAanvullen } from './application/aanvullen.js';
import { Beoordelen } from './application/beoordelen.js';
import { BesluitPerPost } from './application/besluit-per-post.js';
import { BesluitVoorbereiden } from './application/besluit-voorbereiden.js';
import { afwijzing, BEOORDELING, NIET_BEHANDELEN, weigering } from './application/besluitroute.testhulp.js';
import { toewijzingsberichtenInDeTest } from './application/geheugen-toewijzing.testhulp.js';
import { Jeugdbesluiten } from './application/jeugdbesluiten.js';
import type { Jeugdmedewerker } from './application/jeugdmedewerker.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdstappenBekijken } from './application/jeugdstappen-bekijken.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './application/kinderen-toetsen.js';
import { ReactieEnUitstel } from './application/reactie-en-uitstel.js';
import { WoonplaatsVastleggen } from './application/woonplaats-vastleggen.js';

// Afwijzen, eerst laten reageren, uitstel, aanvullen en niet behandelen bij Jeugd op een echte database (R-093, R-094 in docs/context/jeugd/regels.md;
// migraties 0131, 0132 en 0134; ADR-0055), met de rechten van de app-rol. De regels zelf staan in afwijzen.test.ts, reactie-en-uitstel.test.ts en
// aanvullen.test.ts. Eigen team, gezin en aanvraag per
// test (LES-0011). Een toekenning, met haar bericht aan de aanbieder, staat in jeugdverzending.integratie.test.ts.
const configuratie = leesConfiguratie(process.env);
const toegestaan = configuratie.gemeenten.map((g) => g.gemeente);
const VLIETDORP: GemeenteId = parseGemeente('vlietdorp', toegestaan);
const HEUVELSTAD: GemeenteId = parseGemeente('heuvelstad', toegestaan);
const ARTIKEL = 'Verordening jeugdhulp proef (synthetisch), art. 5';

let databases: GemeenteDatabases;
let beheer: Kysely<Schema>;
let zaken: JeugdzakenBehandelen;
let verdelen: JeugdwerkVerdelen;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
let perPost: BesluitPerPost;
let reactieEnUitstel: ReactieEnUitstel;
let aanvullen: JeugdaanvraagAanvullen;
let stappen: JeugdstappenBekijken;

let nu: string;
let run: string;
let aanvraag: string;
let JASMIJN: Jeugdmedewerker;
let JOOST: Jeugdmedewerker;
let JAMILA: Jeugdmedewerker;
let artikelVooraf: string | null;

const klok = () => nu;

beforeAll(async () => {
  databases = new GemeenteDatabases(configuratie);
  beheer = beheerdatabase('vlietdorp');
  const opslag = new JeugdwerkOpslag(databases);
  const berichten = toewijzingsberichtenInDeTest();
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
  zaken = new JeugdzakenBehandelen(opslag, klok);
  verdelen = new JeugdwerkVerdelen(opslag, klok);
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, toets, GEEN_GEZAGSVRAAG, berichten, klok, randomUUID, 'proefversie');
  perPost = new BesluitPerPost(opslag, toets, berichten, klok);
  reactieEnUitstel = new ReactieEnUitstel(opslag, toets, klok, randomUUID);
  aanvullen = new JeugdaanvraagAanvullen(opslag, toets, klok, randomUUID);
  stappen = new JeugdstappenBekijken(opslag, klok);
  const { jeugd_verordening_artikel } = await beheer
    .selectFrom('gemeente_instelling')
    .select('jeugd_verordening_artikel')
    .executeTakeFirstOrThrow();
  artikelVooraf = jeugd_verordening_artikel;
});

const zetArtikel = (artikel: string | null) =>
  beheer.updateTable('gemeente_instelling').set({ jeugd_verordening_artikel: artikel }).execute();

afterAll(async () => {
  await beheer?.destroy();
  await databases?.onModuleDestroy();
});

beforeEach(() => {
  run = randomUUID().slice(0, 8);
  aanvraag = `JA-${run}`;
  nu = '2027-02-17T10:00:00.000Z';
  const wie = (naam: string, rol: string): Jeugdmedewerker => ({
    id: `u-${naam}-${run}`,
    gemeente: VLIETDORP,
    rollen: [rol],
  });
  JASMIJN = wie('jasmijn', 'jeugdconsulent');
  JOOST = wie('joost', 'jeugdteamleider');
  JAMILA = wie('jamila', 'jeugdbesluitvormer');
});

// V-J26: wat een medewerker hier deed, vindt de ouder terug in "Wie zag mijn gegevens" (R-024 van wmo-melding).
afterEach(async () => {
  await zetArtikel(artikelVooraf);
  const actoren = [JASMIJN, JOOST, JAMILA].map((m) => m.id);
  expect(await nietInDeLijst(beheer, databases, VLIETDORP, [aanvraag], actoren)).toEqual([]);
});

/** Opgepakt, beoordeeld en met een woonplaats in deze gemeente; met `portaal` stemde Olga in met het portaal. */
async function zetKlaar(portaal: boolean): Promise<void> {
  await beheer.transaction().execute(async (trx) => {
    await zetJeugdaanvraagKlaar(trx, run, { instemmingPortaalOp: portaal ? '2027-02-08T09:15:00Z' : null });
    await trx
      .insertInto('teamlid')
      .values([JASMIJN, JOOST].map((m) => ({ team: `jeugd-${run}`, medewerker: m.id, rol: m.rollen[0] ?? '' })))
      .execute();
  });
  await verdelen.wijsToe(JOOST, aanvraag, { van: null, naar: JASMIJN.id });
  await zaken.pakOp(JASMIJN, aanvraag);
  const opslag = new JeugdwerkOpslag(databases);
  await new Beoordelen(opslag, klok).slaOp(JASMIJN, aanvraag, 0, BEOORDELING);
  const HIER = { uitkomst: 'in deze gemeente', grond: 'woonadres' };
  await new WoonplaatsVastleggen(opslag, klok).legVast(JASMIJN, aanvraag, HIER);
}
const VERSIES = { versie: 1, beoordelingsversie: 1 };
const berichtsoorten = async () =>
  (await beheer.selectFrom('jeugdbericht').select('soort').where('aanvraag', '=', aanvraag).execute())
    .map((b) => b.soort)
    .sort();
const toewijzingen = () =>
  beheer.selectFrom('jeugdaanbiedertoewijzing').select('id').where('aanvraag', '=', aanvraag).execute();

describe('een aanvraag jeugdhulp afwijzen (R-093, R-094)', () => {
  it('van het concept via de vraag en de reactie tot het bericht, zonder toewijzing (GC-310, GC-313)', async () => {
    await zetKlaar(true);
    await zetArtikel(ARTIKEL);
    const concept = afwijzing(['eigen mogelijkheden'], { steuntOpAfwijkendeGegevens: true });
    expect(await voorbereiden.slaOp(JASMIJN, aanvraag, 0, concept)).toMatchObject({
      afwijzing: { gronden: ['eigen mogelijkheden'], steuntOpAfwijkendeGegevens: true },
      eerstReageren: 'reactie nog niet gevraagd',
    });
    const vraag = { afwijking: 'Synthetische afwijking.', uiterlijk: '2027-02-24' };
    expect(await reactieEnUitstel.vraagReactie(JASMIJN, aanvraag, vraag)).toMatchObject({ kanaal: 'portaal' });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, aanvraag, 1))).toBe('reactie afwachten');
    nu = '2027-02-18T10:00:00.000Z';
    const reactie = { vraag: 1, dag: '2027-02-18', weg: 'telefoon', inhoud: 'Synthetische reactie.' };
    await reactieEnUitstel.legReactieVast(JASMIJN, aanvraag, reactie);
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    expect(await besluiten.inzien(JAMILA, aanvraag)).toMatchObject({
      reactieverzoeken: [
        { afwijking: vraag.afwijking, reactie: { gereageerdOp: '2027-02-18', inhoud: reactie.inhoud } },
      ],
      houdtTegen: null,
    });

    // Een ander artikel dan bij het aanbieden: opnieuw aanbieden.
    await zetArtikel(`${ARTIKEL} lid 2`);
    expect(await weigering(besluiten.stelVast(JAMILA, aanvraag, VERSIES))).toBe('inrichting veranderd');
    await zetArtikel(ARTIKEL);
    await besluiten.stelVast(JAMILA, aanvraag, VERSIES);

    const { inhoud } = await beheer
      .selectFrom('jeugdbesluit')
      .select('inhoud')
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(inhoud).toMatchObject({
      uitkomst: 'afwijzing',
      wettelijkVoorschrift: `Jeugdwet, art. 2.3 lid 1; ${ARTIKEL}`,
    });
    expect(await berichtsoorten()).toEqual(['besluit', 'reactie gevraagd']);
    expect(await toewijzingen()).toEqual([]);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ besluit: 'bekendgemaakt', taken: [] });
  });

  it('per post: de brief met de vraag, de brief met het besluit en de verzending; ook dan geen bericht en geen toewijzing', async () => {
    await zetKlaar(false);
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, afwijzing(['andere wet'], { steuntOpAfwijkendeGegevens: true }));
    const vraag = { afwijking: 'Synthetische afwijking.', uiterlijk: '2027-02-24' };
    expect(await reactieEnUitstel.vraagReactie(JASMIJN, aanvraag, vraag)).toMatchObject({ kanaal: 'post' });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, aanvraag, 1))).toBe('reactiebrief nog niet geopend');
    // Ging de brief niet op tijd open, dan telt de vraag niet.
    nu = '2027-02-25T10:00:00.000Z';
    expect(await weigering(voorbereiden.biedAan(JASMIJN, aanvraag, 1))).toBe('reactie nog niet gevraagd');
    await reactieEnUitstel.vraagReactie(JASMIJN, aanvraag, { ...vraag, uiterlijk: '2027-03-04' });
    expect(await reactieEnUitstel.openBrief(JASMIJN, aanvraag)).toMatchObject({ aan: 'Olga Synthetisch' });
    nu = '2027-03-05T10:00:00.000Z';
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    await besluiten.stelVast(JAMILA, aanvraag, VERSIES);
    expect(await perPost.openBrief(JASMIJN, aanvraag)).toMatchObject({ gronden: [{ artikel: 'art. 1.2 lid 1' }] });
    await perPost.legVerzendingVast(JASMIJN, aanvraag, '2027-03-05');
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ besluit: 'bekendgemaakt', taken: [] });
    expect(await berichtsoorten()).toEqual([]);
    expect(await toewijzingen()).toEqual([]);
  });

  it('uitstel telt in de zaak, in de werklijst en bij de teamleider', async () => {
    await zetKlaar(true);
    const uitstel = { ingestemdOp: '2027-02-17', weg: 'brief', eersteDag: '2027-03-01', laatsteDag: '2027-03-14' };
    expect(await reactieEnUitstel.legUitstelVast(JASMIJN, aanvraag, uitstel)).toMatchObject({
      uitersteDatum: '2027-04-19',
    });
    // Van 17 februari tot en met 19 april: 61 dagen; zonder uitstel 47.
    const termijn = { resterendeDagen: 61 };
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ termijn });
    expect(await zaken.werkvoorraad(JASMIJN)).toMatchObject([{ id: aanvraag, termijn }]);
    expect((await verdelen.teams(JOOST)).flatMap((t) => t.aanvragen)).toMatchObject([{ id: aanvraag, termijn }]);
  });

  it('een andere gemeente ziet de aanvraag niet: geweigerd, met een auditregel in de eigen gemeente', async () => {
    await zetKlaar(true);
    const elders = { ...JASMIJN, gemeente: HEUVELSTAD };
    const uitstel = { ingestemdOp: '2027-02-17', weg: 'brief', eersteDag: '2027-03-01', laatsteDag: '2027-03-14' };
    await expect(reactieEnUitstel.legUitstelVast(elders, aanvraag, uitstel)).rejects.toThrow();
    const audit = (gemeente: GemeenteId) =>
      databases
        .voor(gemeente)
        .selectFrom('audit')
        .select('handeling')
        .where('object_id', '=', aanvraag)
        .where('handeling', 'like', 'uitstel%')
        .execute();
    expect(await audit(HEUVELSTAD)).toEqual([{ handeling: 'uitstel vastleggen geweigerd' }]);
    expect(await audit(VLIETDORP)).toEqual([]);
  });
});

describe('een aanvulling vragen en een aanvraag jeugdhulp niet behandelen (R-094)', () => {
  const VRAAG = { stukken: ['Synthetisch verslag', 'Synthetisch plan'], uiterlijk: '2027-03-08' };
  const bijDeTeamleider = async () => (await verdelen.teams(JOOST)).flatMap((t) => t.aanvragen);
  const stukkenstap = async () =>
    (await stappen.overzicht(JOOST)).teams[0]?.stappen.find((stap) => stap.stap === 'stukken');

  it('via het portaal: de termijn staat stil, er komt te weinig, en het besluit noemt wat er ontbreekt (GC-317)', async () => {
    await zetKlaar(true);
    nu = '2027-02-15T10:00:00.000Z';
    expect(await aanvullen.vraag(JASMIJN, aanvraag, VRAAG)).toMatchObject({ kanaal: 'portaal' });
    expect(await weigering(aanvullen.vraag(JASMIJN, aanvraag, VRAAG))).toBe('aanvulling al gevraagd');
    nu = '2027-02-20T10:00:00.000Z';
    await aanvullen.legStukVast(JASMIJN, aanvraag, { stuk: 2, dag: '2027-02-19', weg: 'e-mail' });
    const stil = { termijn: { status: 'staat stil', resterendeDagen: null }, wachtOp: 'inwoner' };
    expect(await zaken.werkvoorraad(JASMIJN)).toMatchObject([{ id: aanvraag, ...stil }]);
    expect(await bijDeTeamleider()).toMatchObject([{ id: aanvraag, ...stil }]);
    expect(await stukkenstap()).toMatchObject({ aantal: 1, langstWachtend: 5, wachtOp: 'inwoner' });

    nu = '2027-03-09T10:00:00.000Z';
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ beslissing: { einddatum: '2027-04-26' } });
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, NIET_BEHANDELEN);
    expect(await voorbereiden.biedAan(JASMIJN, aanvraag, 1)).toMatchObject({
      uitkomst: 'niet behandelen',
      aanvulling: { stand: 'termijn verstreken', nietBehandelenTotEnMet: '2027-04-05' },
    });
    await besluiten.stelVast(JAMILA, aanvraag, VERSIES);
    const { inhoud } = await beheer
      .selectFrom('jeugdbesluit')
      .select('inhoud')
      .where('aanvraag', '=', aanvraag)
      .executeTakeFirstOrThrow();
    expect(inhoud).toMatchObject({ uitkomst: 'niet behandelen', ontbreekt: ['Synthetisch verslag'] });
    expect(await berichtsoorten()).toEqual(['aanvulling gevraagd', 'besluit']);
    expect(await toewijzingen()).toEqual([]);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ besluit: 'bekendgemaakt', taken: [] });
    // In de terugblik duurde het wachten op de ouder 21 dagen.
    const { besluiten: afgerond } = await new JeugdwerkOpslag(databases).binnen(VLIETDORP, (opslag) =>
      opslag.afgerondeAanvragen([`jeugd-${run}`], kalenderdatum('2027-03-01')),
    );
    expect(afgerond).toMatchObject([{ stukken: { gevraagdOp: '2027-02-15', einde: '2027-03-08' } }]);
  });

  it('per post staat de termijn stil vanaf de eerste keer dat de brief openging; een stuk na het aanbieden trekt dat terug', async () => {
    await zetKlaar(false);
    expect(await aanvullen.vraag(JASMIJN, aanvraag, VRAAG)).toMatchObject({ kanaal: 'post' });
    nu = '2027-02-18T10:00:00.000Z';
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({ beslissing: { einddatum: '2027-04-05' } });
    expect(await aanvullen.openBrief(JASMIJN, aanvraag)).toMatchObject({
      aan: 'Olga Synthetisch',
      dagtekening: '2027-02-18',
    });
    nu = '2027-02-22T10:00:00.000Z';
    await aanvullen.openBrief(JASMIJN, aanvraag);
    expect(await zaken.inzien(JASMIJN, aanvraag)).toMatchObject({
      beslissing: { staatStil: true, uitleg: expect.stringContaining('19 februari 2027') },
    });
    nu = '2027-03-09T10:00:00.000Z';
    await voorbereiden.slaOp(JASMIJN, aanvraag, 0, NIET_BEHANDELEN);
    await voorbereiden.biedAan(JASMIJN, aanvraag, 1);
    for (const stuk of [1, 2])
      await aanvullen.legStukVast(JASMIJN, aanvraag, { stuk, dag: '2027-03-09', weg: 'brief' });
    expect(await weigering(besluiten.stelVast(JAMILA, aanvraag, VERSIES))).toBe('niet behandelen kan niet meer');
    expect(await berichtsoorten()).toEqual([]);
  });

  it('een andere gemeente kan er niet bij: geweigerd, met een auditregel daar', async () => {
    await zetKlaar(true);
    const elders = { ...JASMIJN, gemeente: HEUVELSTAD };
    await expect(aanvullen.vraag(elders, aanvraag, VRAAG)).rejects.toThrow();
    const audit = (gemeente: GemeenteId) =>
      databases
        .voor(gemeente)
        .selectFrom('audit')
        .select('handeling')
        .where('object_id', '=', aanvraag)
        .where('handeling', 'like', 'aanvulling%')
        .execute();
    expect(await audit(HEUVELSTAD)).toEqual([{ handeling: 'aanvulling vragen geweigerd' }]);
    expect(await audit(VLIETDORP)).toEqual([]);
  });
});
