import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bewaarcategorie } from '../../archief/domain/bewaartermijn.js';
import type { Aanbieding, Keten } from '../../berichtenverkeer/application/keten.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { GEEN_GEZAGSVRAAG } from './besluitroute.testhulp.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import type { Gezagsbron } from '../../personen/application/gezagsbron.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitPerPost } from './besluit-per-post.js';
import { BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { JeugdbesluitOnvolledig } from './besluitstukken.js';
import { DossierNietTeSluiten, DossierSluiten } from './dossier-sluiten.js';
import { GezagBehandelen } from './gezag-behandelen.js';
import { GeheugenJeugdwerk, jeugdaanvraag } from './geheugen-jeugdwerk.testhulp.js';
import { alsJson, GeheugenJeugdwachtrij, gezin, toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import { Jeugdbesluiten } from './jeugdbesluiten.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { JeugdstappenBekijken } from './jeugdstappen-bekijken.js';
import { JeugdwerkVerdelen } from './jeugdwerk-verdelen.js';
import { Jeugdverzender } from './jeugdverzender.js';
import { JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import { ToewijzingOpnieuwVersturen, ToewijzingZelfAfronden } from './toewijzing-volgen.js';
import { WoonplaatsVastleggen } from './woonplaats-vastleggen.js';

// R-044 en R-045 Van bekendgemaakt besluit tot antwoord van de aanbieder (docs/context/jeugd/regels.md), met de concept-cases V-J16 tot en
// met V-J19 uit docs/context/jeugd/wacht-op-plan/. De verzender en de consulent werken op dezelfde gegevens in het geheugen.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const HEUVELSTAD = parseGemeente('heuvelstad', ['vlietdorp', 'heuvelstad']);
const wie = (id: string, ...rollen: string[]): Jeugdmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const JASMIJN = wie('u-jasmijn', 'jeugdconsulent');
const JAMILA = wie('u-jamila', 'jeugdbesluitvormer');
const CONCEPT = {
  aanbieder: 'aanbieder-a',
  motivering: 'Omdat Kai hulp nodig heeft MERKWOORD',
  ingangsdatum: '2027-04-01',
  einddatum: '2027-09-30',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};
const BEOORDELING = {
  hulpvraag: 'MERKWOORD',
  problemen: 'MERKWOORD',
  nodigeHulp: 'MERKWOORD',
  eigenMogelijkheden: 'MERKWOORD',
  andereWet: 'MERKWOORD',
  betrokkenheidKind: 'MERKWOORD',
  verantwoordelijke: 'jeugdprofessional',
};

let opslag: GeheugenJeugdwerk;
let nu: string;
let brp: ReturnType<typeof gezin>;
let ouderInBrp: boolean;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
let perPost: BesluitPerPost;
let opnieuw: ToewijzingOpnieuwVersturen;
let zelfAfronden: ToewijzingZelfAfronden;
let zaken: JeugdzakenBehandelen;
let dossier: DossierSluiten;
let verzender: Jeugdverzender;
let wachtrij: GeheugenJeugdwachtrij;
/** Wat de keten doet, en wat ze antwoordt per identificatie. */
let transport: Aanbieding;
let retour: Record<string, readonly string[]>;
let aangeboden: string[];
/** Wie volgens de bron het gezag heeft; null: ze zwijgt. */
let gezagsdragers: string[] | null;
/** Hoe vaak de verzender de gezagsbron iets vroeg. */
let bevragingen: number;
let formaat: typeof alsJson;

async function opzet(): Promise<void> {
  opslag = new GeheugenJeugdwerk();
  nu = '2027-03-15T10:00:00.000Z';
  brp = gezin();
  ouderInBrp = true;
  transport = 'aangenomen';
  retour = {};
  aangeboden = [];
  gezagsdragers = [TESTBSN_A];
  bevragingen = 0;
  formaat = alsJson;
  const klok = () => nu;
  opslag.nu = klok;
  const berichten = toewijzingsberichtenInDeTest(
    { bevraag: async (_, bsn) => (bsn === TESTBSN_B ? brp.kind : ouderInBrp ? brp.ouder : undefined) },
    { maakToewijzingsbericht: (b) => formaat.maakToewijzingsbericht(b) },
  );
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  const vanDeAanvrager: KinderenToetsen['vanDeAanvrager'] = async (_gemeente, aanvraag, handeling, tijdstip) => ({
    bevoegdheid: { regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false } as const,
    // De brief telt pas als geopend als de toets bij het openen is vastgelegd.
    legVast: async (o) => {
      if (handeling !== 'brief openen') return;
      const toets = { id: 'JV-1', ouder: 'p-ouder', jeugdige: 'p-kind', aanvraag, handeling, tijdstip, bron: 'test' };
      const zei = { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: false, uitkomst: 'bevoegd' } as const;
      await o.voegVaststellingToe({ ...toets, ...zei });
    },
  });
  besluiten = new Jeugdbesluiten(
    opslag,
    { vanDeAanvrager },
    GEEN_GEZAGSVRAAG,
    berichten,
    klok,
    () => 'bericht-1',
    'proefversie',
  );
  perPost = new BesluitPerPost(opslag, { vanDeAanvrager }, berichten, klok);
  opnieuw = new ToewijzingOpnieuwVersturen(opslag, berichten, klok);
  zelfAfronden = new ToewijzingZelfAfronden(opslag, klok);
  zaken = new JeugdzakenBehandelen(opslag, klok);
  dossier = new DossierSluiten(opslag, klok);
  wachtrij = new GeheugenJeugdwachtrij(opslag);
  const keten: Keten = {
    biedAan: async (_, { id }) => {
      aangeboden.push(id);
      return transport;
    },
    haalRetourOp: async (_, { identificatie }) => {
      const codes = retour[identificatie];
      return codes && JSON.stringify({ identificatie, codes });
    },
  };
  const lezer = {
    leesRetourbericht: (inhoud: string) => {
      const { identificatie, codes } = JSON.parse(inhoud) as { identificatie: string; codes: string[] };
      const heen = opslag.aanbieder.berichten.find((b) => b.identificatie === identificatie);
      return {
        afzender: 'aanbieder',
        ontvanger: 'gemeente',
        identificatie,
        dagtekening: heen?.dagtekening ?? '',
        identificatieRetour: `R${identificatie}`,
        dagtekeningRetour: '2027-03-17',
        uitkomst: codes.length === 0 ? ('goedgekeurd' as const) : ('afgekeurd' as const),
        retourcodes: codes,
      };
    },
  };
  const bron: Pick<Gezagsbron, 'naam' | 'gezagOver'> = {
    naam: 'test',
    gezagOver: async (_, kind) => {
      bevragingen += 1;
      if (gezagsdragers === null) throw new Error('stil');
      return {
        kind,
        antwoord: 'eenhoofdig ouderlijk gezag',
        gezagsdragers: gezagsdragers.map(parseBsn),
        inOnderzoek: false,
      };
    },
  };
  let v = 0;
  verzender = new Jeugdverzender(wachtrij, keten, lezer, bron as Gezagsbron, () => String((v += 1)));

  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2016-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.aanvragen = [
    { gemeente: 'vlietdorp', aanvraag: jeugdaanvraag('JA-1', { instemmingPortaalOp: '2027-02-08T09:15:00.000Z' }) },
  ];
  opslag.toewijzingen.push({ aanvraag: 'JA-1', nummer: 1, consulent: 'u-jasmijn' } as never);
  await zaken.pakOp(JASMIJN, 'JA-1');
  await new Beoordelen(opslag, klok).slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
  await new WoonplaatsVastleggen(opslag, klok).legVast(JASMIJN, 'JA-1', {
    uitkomst: 'in deze gemeente',
    grond: 'woonadres',
  });
}
beforeEach(opzet);

const biedAan = async (anders: object = {}) => {
  await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, { ...CONCEPT, ...anders });
  await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
};
const stelVast = async () => {
  await besluiten.stelVast(JAMILA, 'JA-1', { versie: 1, beoordelingsversie: 1 });
  opslag.audit = [];
};
const bekend = async (anders: object = {}) => {
  await biedAan(anders);
  await stelVast();
};
const ronde = (op: string) => verzender.ronde(VLIETDORP, (nu = op));
const zaak = async () => {
  const { toewijzing, taken } = await zaken.inzien(JASMIJN, 'JA-1');
  return { stand: toewijzing?.stand, mag: toewijzing?.magOpnieuwVersturen, taken };
};
const inhoudVan = (n: number) => JSON.parse(opslag.aanbieder.berichten[n]?.inhoud ?? '{}') as Toewijzingsbericht;
const weigering = (werk: Promise<unknown>) =>
  werk.then(
    () => 'geslaagd',
    (fout: unknown) =>
      fout instanceof JeugdbesluitOnvolledig
        ? fout.ontbreekt
        : fout instanceof Error && 'reden' in fout
          ? fout.reden
          : fout,
  );
const handelingen = () => opslag.audit.map(({ regel: r }) => `${r.actor}: ${r.handeling}`);
const VERANDERD = 'toewijzing: gezagsdrager veranderd';
const GEREGELD = { uitkomst: 'hulp op een andere manier toegewezen', toelichting: 'Telefonisch geregeld MERKWOORD' };

describe('wacht op (R-041, AUD-065)', () => {
  it('de consulent en de teamleider lezen hetzelfde, van het aanbieden tot het sluiten', async () => {
    const team = {
      gemeente: 'vlietdorp',
      id: 'jeugd',
      naam: 'Jeugd',
      leiders: ['u-joost'],
      consulenten: ['u-jasmijn'],
    };
    opslag.teams = [team];
    const verdelen = new JeugdwerkVerdelen(opslag, () => nu);
    const wachtOp = async () => {
      const [eigen] = await zaken.werkvoorraad(JASMIJN);
      const [bijHetTeam] = await verdelen.teams(wie('u-joost', 'jeugdteamleider'));
      expect(bijHetTeam?.aanvragen.map((a) => a.wachtOp)).toEqual(eigen === undefined ? [] : [eigen.wachtOp]);
      return eigen?.wachtOp;
    };
    expect(await wachtOp()).toBe('consulent');
    await biedAan();
    expect(await wachtOp()).toBe('besluitvormer');
    await stelVast();
    expect(await wachtOp()).toBe('aanbieder');
    retour = { '41': ['0001'] };
    await ronde('2027-03-17T10:00:00.000Z');
    // Afgekeurd: een open taak.
    expect(await wachtOp()).toBe('consulent');
    await opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '');
    expect(await wachtOp()).toBe('aanbieder');
    // De ouder verloor het gezag: het bericht staat nog klaar, en er is een taak.
    gezagsdragers = [];
    await ronde('2027-03-17T10:30:00.000Z');
    expect(await wachtOp()).toBe('consulent');
    gezagsdragers = [TESTBSN_A];
    retour = { '42': [] };
    await ronde('2027-03-17T11:00:00.000Z');
    expect(await wachtOp()).toBe('consulent');
  });
});

describe('waar het werk ligt (R-084)', () => {
  it('van het voorbereiden tot het antwoord van de aanbieder, met een taak ertussen', async () => {
    const team = { gemeente: 'vlietdorp', id: 'jeugd', naam: 'Jeugd', leiders: ['u-joost'], consulenten: [] };
    opslag.teams = [team];
    const stappen = new JeugdstappenBekijken(opslag, () => nu);
    const joost = wie('u-joost', 'jeugdteamleider');
    const ligt = async (op: string) => {
      nu = op;
      const { teams } = await stappen.overzicht(joost);
      return teams[0]?.stappen.flatMap((s) => (s.aantal > 0 ? [s.stap, s.langstWachtend] : []));
    };
    // Zonder het tijdstip van toewijzen telt ze vanaf de ontvangst op 8 februari.
    expect(await ligt('2027-03-15T10:00:00.000Z')).toEqual(['voorbereiden', 35]);
    await biedAan();
    expect(await ligt('2027-03-16T10:00:00.000Z')).toEqual(['vaststellen', 1]);
    await stelVast();
    expect(await ligt('2027-03-18T10:00:00.000Z')).toEqual(['antwoord', 2]);
    retour = { '41': ['0001'] };
    await ronde('2027-03-19T10:00:00.000Z');
    // Afgekeurd: een open taak van de consulent.
    expect(await ligt('2027-03-22T10:00:00.000Z')).toEqual(['taak', 3]);
    const { zaken: bijTaak } = await stappen.zaken(joost, 'jeugd', 'taak');
    expect(bijTaak).toEqual([expect.objectContaining({ dagen: 3, termijn: null, einddatum: null })]);
    await opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '');
    expect(await ligt('2027-03-23T10:00:00.000Z')).toEqual(['antwoord', 1]);
    retour = { '42': [] };
    await ronde('2027-03-23T11:00:00.000Z');
    expect(await ligt('2027-03-24T10:00:00.000Z')).toEqual([]);
  });
});

describe('bij het besluit', () => {
  it('V-J16: precies één toewijzing en één bericht, met het kind en de ouder, en zonder de inhoud van de zaak', async () => {
    await bekend();
    const { toewijzingen, berichten, taken } = opslag.aanbieder;
    expect(toewijzingen).toMatchObject([{ aanvraag: 'JA-1', toewijzingsnummer: 1, aanbieder: 'aanbieder-a' }]);
    expect(berichten).toMatchObject([{ aanleiding: 'bekendmaking', identificatie: '41', dagtekening: '2027-03-15' }]);
    expect(taken).toEqual([]);
    expect(inhoudVan(0)).toMatchObject({
      client: { bsn: TESTBSN_B, naam: { voornamen: 'Kai' } },
      relaties: [{ soort: 'ouder', naam: { voornamen: 'Olga' }, contact: { adres: { straat: 'Dorpsstraat' } } }],
      product: { toewijzingsnummer: 1 },
    });
    expect(berichten[0]?.inhoud).not.toContain('MERKWOORD');
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: [] });
  });

  it('wat er mist voor het bericht, ziet de consulent al bij het aanbieden', async () => {
    brp.ouder = { ...brp.ouder, huisnummerGetal: 14 };
    expect(await weigering(biedAan())).toEqual(['contactgegeven van de ouder']);
    ouderInBrp = false;
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toEqual(['ouder niet in de BRP']);
    opslag.aanbieder.gemeentecode = null;
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toEqual(['gemeente niet ingesteld']);
    expect(opslag.aanbiedingen).toEqual([]);
    // De proef verbruikt geen nummer en slaat niets op.
    expect([opslag.aanbieder.nummer, opslag.aanbieder.berichten]).toEqual([0, []]);
  });

  it('een bericht dat niet in het formaat past, is ook een reden om niet aan te bieden', async () => {
    formaat = {
      maakToewijzingsbericht: () => {
        throw new OngeldigBericht('toewijzingsbericht', []);
      },
    };
    expect(await weigering(biedAan())).toEqual(['bericht niet geldig']);
  });

  it('met een telefoonnummer kan een ouder op een ander adres wel; de besluitvormer ziet dat nummer niet', async () => {
    brp.ouder = { ...brp.ouder, huisnummerGetal: 14 };
    await biedAan({ telefoonOuder: '06-12345678' });
    const { concept } = await besluiten.inzien(JAMILA, 'JA-1');
    expect(concept).not.toHaveProperty('telefoonOuder');
    expect(concept).toHaveProperty('redenNietViaBerichtenverkeer', null);
    await stelVast();
    expect(inhoudVan(0).relaties?.[0]?.contact).toEqual({ telefoon: { landnummer: '0031', nummer: '0612345678' } });
  });

  it('V-J16: verhuist de ouder na het aanbieden, dan is er een besluit en een toewijzing, en een taak in plaats van een bericht', async () => {
    await biedAan();
    brp.ouder = { ...brp.ouder, huisnummerGetal: 14 };
    await stelVast();
    expect([opslag.besluiten.length, opslag.aanbieder.toewijzingen.length, opslag.aanbieder.berichten.length]).toEqual([
      1, 1, 0,
    ]);
    expect(await zaak()).toEqual({
      stand: 'geen bericht',
      mag: true,
      taken: ['toewijzing: contactgegeven beoordelen'],
    });
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toEqual(['contactgegeven van de ouder']);
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '112'))).toBe('geen Nederlands telefoonnummer');
    await opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '0612345678');
    expect(inhoudVan(0).relaties?.[0]?.contact).toHaveProperty('telefoon');
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: [] });
  });

  it('niet via het berichtenverkeer: een eigen auditregel, een toewijzing zonder bericht en een taak die de consulent afsluit', async () => {
    const keuze = { nietViaBerichtenverkeer: true, redenNietViaBerichtenverkeer: 'Onveilig MERKWOORD' };
    // Er hoeft geen bericht te kunnen, dus de BRP doet er niet toe.
    ouderInBrp = false;
    opslag.audit = [];
    await biedAan(keuze);
    expect(handelingen()).toEqual([
      'u-jasmijn: niet via het berichtenverkeer',
      'u-jasmijn: opslaan',
      'u-jasmijn: aanbieden',
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
    await stelVast();
    const taak = 'toewijzing: niet via het berichtenverkeer';
    expect(await zaak()).toEqual({ stand: 'geen bericht', mag: false, taken: [taak] });
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('niets te versturen');
    expect(await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', taak, GEREGELD)).toEqual({ id: 'JA-1', taak });
    expect((await zaak()).taken).toEqual([]);
    expect(await weigering(voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', taak, GEREGELD))).toBe('taak staat niet open');
  });

  it('mislukt de toewijzing, dan is er ook geen besluit', async () => {
    await biedAan();
    opslag.aanbieder.toewijzingen = Object.assign([], {
      push: () => {
        throw new Error('synthetische fout');
      },
    });
    await expect(besluiten.stelVast(JAMILA, 'JA-1', { versie: 1, beoordelingsversie: 1 })).rejects.toThrow(
      'synthetische fout',
    );
    expect([opslag.besluiten, opslag.berichten]).toEqual([[], []]);
  });
});

describe('verzenden (V-J17)', () => {
  // ADR-0043: elke bevraging van de gezagsbron is een verwerking, met een auditregel. Dat geldt in elk geval hieronder (LES-0024).
  afterEach(() => {
    expect(bevragingen).toBeGreaterThan(0);
    const toetsen = handelingen().filter((h) => h.startsWith('ketenverzender: verstrekken aan aanbieder'));
    expect(toetsen.filter((h) => !h.includes(' begonnen'))).toHaveLength(bevragingen);
  });

  it('toetst eerst het gezag en legt dat vast, en verstuurt dan', async () => {
    await bekend();
    expect(await ronde('2027-03-15T10:01:00.000Z')).toMatchObject({ aangenomen: 1, tegengehouden: 0 });
    expect(opslag.vaststellingen).toMatchObject([{ aanvraag: 'JA-1', handeling: 'verzenden', uitkomst: 'bevoegd' }]);
    expect(opslag.audit).toEqual(
      ['verstrekken aan aanbieder begonnen', 'verstrekken aan aanbieder'].map((handeling) => ({
        gemeente: VLIETDORP,
        regel: {
          actor: 'ketenverzender',
          actortype: 'systeem',
          handeling,
          objecttype: 'jeugduitgaandbericht',
          objectId: opslag.aanbieder.berichten[0]?.id,
          doel: 'jeugdhulp laten leveren',
        },
      })),
    );
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
  });

  it('eindigt het gezag na een transportfout, dan gaat het bericht niet weg en is er één taak, geen tweede nummer', async () => {
    await bekend();
    transport = 'transportfout';
    await ronde('2027-03-15T10:01:00.000Z');
    gezagsdragers = [];
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ tegengehouden: 1, transportfouten: 0 });
    await ronde('2027-03-16T11:00:00.000Z');
    expect(aangeboden).toHaveLength(1);
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: [VERANDERD] });
    expect(opslag.aanbieder.toewijzingen).toHaveLength(1);
    // Eén taak, maar twee toetsen: elke toets is een bevraging over het gezin en krijgt een eigen auditregel.
    expect(handelingen().filter((h) => h.includes('tegengehouden'))).toHaveLength(2);
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('bericht nog niet verzonden');
  });

  it('noemt een nieuwe reden, en gaat alsnog weg als het gezag weer klopt', async () => {
    await bekend();
    gezagsdragers = null;
    await ronde('2027-03-15T10:01:00.000Z');
    expect((await zaak()).taken).toEqual(['toewijzing: bron niet bereikbaar']);
    gezagsdragers = [];
    await ronde('2027-03-15T10:10:00.000Z');
    expect((await zaak()).taken).toEqual([VERANDERD]);
    gezagsdragers = [TESTBSN_A];
    await ronde('2027-03-15T10:30:00.000Z');
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
  });

  it('blijft het gezag weg, dan houdt de zaak na zestig dagen nog een taak: de consulent kan haar niet wegzetten', async () => {
    await bekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    expect(await weigering(voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', VERANDERD))).toBe('taak verdwijnt vanzelf');
    expect(handelingen().at(-1)).toBe('u-jasmijn: taak afhandelen geweigerd');
    await ronde('2027-05-14T10:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: [VERANDERD] });
  });

  const rondAf = (invoer: object = GEREGELD) =>
    zelfAfronden.rondAf(JASMIJN, 'JA-1', { uitkomst: '', toelichting: '', ...invoer });

  it('GC-229: de consulent rondt de toewijzing zelf af, en daarna gaat het bericht nooit meer weg', async () => {
    await bekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    expect((await zaak()).taken).toEqual(['toewijzing: gezagsdrager veranderd']);
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.magZelfAfronden).toBe(true);
    opslag.audit = opslag.audit.filter(({ regel }) => regel.actor === 'ketenverzender');

    // Zonder uitkomst of toelichting gebeurt er niets.
    expect(await weigering(rondAf({}))).toBe('uitkomst ontbreekt');
    expect(await weigering(rondAf({ uitkomst: GEREGELD.uitkomst }))).toBe('toelichting ontbreekt');
    expect((await zaak()).taken).toEqual([VERANDERD]);

    nu = '2027-03-15T10:20:00.000Z';
    expect(await rondAf()).toEqual({ id: 'JA-1', stand: 'ingetrokken' });
    expect(await zaak()).toEqual({ stand: 'ingetrokken', mag: false, taken: [] });
    const { toewijzing } = await zaken.inzien(JASMIJN, 'JA-1');
    expect(toewijzing?.magZelfAfronden).toBe(false);
    expect(toewijzing?.berichten.map((b) => b.stand)).toEqual(['ingetrokken']);
    expect(toewijzing?.afrondingen).toEqual([
      {
        reden: 'gezagsdrager veranderd',
        uitkomst: 'hulp op een andere manier toegewezen',
        toelichting: 'Telefonisch geregeld MERKWOORD',
        vastgelegdOp: nu,
      },
    ]);

    // De ouder krijgt het gezag terug: het bericht blijft liggen en de bron krijgt geen vraag meer.
    gezagsdragers = [TESTBSN_A];
    const gevraagd = bevragingen;
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ aangenomen: 0, tegengehouden: 0, onverwacht: [] });
    expect([aangeboden, bevragingen]).toEqual([[], gevraagd]);
    expect(await weigering(rondAf())).toBe('niets af te ronden');
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('niets te versturen');

    // De uitkomst staat bij het dossier, ook na het sluiten; de audit noemt alleen de handeling, bij de toewijzing.
    opslag.gemaild.add('bericht-1');
    await dossier.sluit(JASMIJN, 'JA-1');
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.afrondingen).toHaveLength(1);
    expect(opslag.audit.map(({ regel }) => regel).filter((r) => r.handeling === 'toewijzing zelf afronden')).toEqual([
      {
        actor: 'u-jasmijn',
        actortype: 'medewerker',
        handeling: 'toewijzing zelf afronden',
        objecttype: 'jeugdtoewijzing',
        objectId: opslag.aanbieder.toewijzingen[0]?.id,
        doel: 'jeugdhulp beoordelen',
      },
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');

    // Opnieuw, en nu nam de keten het bericht net aan: dan is er niets meer in te trekken.
    await opzet();
    await bekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    gezagsdragers = [TESTBSN_A];
    await ronde('2027-03-15T11:10:00.000Z');
    expect(await weigering(rondAf())).toBe('bericht al verzonden');
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
    expect(handelingen().filter((h) => h.startsWith('u-jasmijn: toewijzing'))).toEqual([
      'u-jasmijn: toewijzing zelf afronden geweigerd',
    ]);
  });

  it('sloot de consulent de taak al af toen er nog geen uitkomst bij hoorde, dan kan de toewijzing alsnog worden afgerond', async () => {
    await bekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    const oud = {
      aanvraag: 'JA-1',
      taak: 'toewijzing',
      toewijzingstaak: opslag.aanbieder.taken[0]?.id ?? '',
      retourenGezien: null,
      afronding: null,
      ingetrokkenBericht: null,
      tijdstip: '2027-03-15T10:02:00.000Z',
      actor: JASMIJN.id,
    } as const;
    opslag.afsluitingen.push(oud);
    expect((await zaak()).taken).toEqual([VERANDERD]);

    expect(await rondAf()).toEqual({ id: 'JA-1', stand: 'ingetrokken' });
    expect(await zaak()).toEqual({ stand: 'ingetrokken', mag: false, taken: [] });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.afrondingen).toHaveLength(1);
    expect(opslag.afsluitingen).toContain(oud);
  });

  it('nam de keten het bericht aan in een ronde die eerder begon dan de taak, dan valt er niets meer in te trekken', async () => {
    await bekend();
    // De ronde van een andere verzender vindt geen gezag en maakt de taak. De ronde die eerder begon, komt daarna pas bij het bericht.
    gezagsdragers = [];
    await ronde('2027-03-15T10:05:00.000Z');
    expect((await zaak()).taken).toEqual([VERANDERD]);
    gezagsdragers = [TESTBSN_A];
    expect(await ronde('2027-03-15T10:01:00.000Z')).toMatchObject({ aangenomen: 1 });

    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.magZelfAfronden).toBe(false);
    expect(await weigering(rondAf())).toBe('bericht al verzonden');
  });

  it('trekt de consulent het bericht in nadat de ronde begon, dan slaat de verzender het over', async () => {
    await bekend();
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    const lijst = await wachtrij.teVersturen();
    await rondAf();
    gezagsdragers = [TESTBSN_A];
    const gevraagd = bevragingen;
    wachtrij.teVersturen = async () => lijst;
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ aangenomen: 0, tegengehouden: 0, onverwacht: [] });
    expect([aangeboden, bevragingen]).toEqual([[], gevraagd]);
  });

  it('alleen de consulent met de zaak rondt af, en alleen als het bericht nog wacht', async () => {
    await bekend();
    expect(await weigering(rondAf())).toBe('niets af te ronden');
    gezagsdragers = [];
    await ronde('2027-03-15T10:01:00.000Z');
    for (const ander of [wie('u-jelle', 'jeugdconsulent'), JAMILA, wie(JASMIJN.id, 'consulent')]) {
      await expect(zelfAfronden.rondAf(ander, 'JA-1', GEREGELD)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    }
    expect((await zaak()).taken).toEqual([VERANDERD]);
  });

  it('zwijgt de bron steeds opnieuw, dan krijgt elke toets een auditregel en blijft het bij één taak', async () => {
    await bekend();
    gezagsdragers = null;
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-15T10:10:00.000Z');
    await ronde('2027-03-15T10:20:00.000Z');
    expect((await zaak()).taken).toEqual(['toewijzing: bron niet bereikbaar']);
    const regels = opslag.audit.map(({ regel }) => regel).filter((r) => r.actor === 'ketenverzender');
    expect(regels).toEqual(
      Array.from({ length: 3 }, () => ({
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'verstrekken aan aanbieder tegengehouden',
        objecttype: 'jeugduitgaandbericht',
        objectId: opslag.aanbieder.berichten[0]?.id,
        doel: 'jeugdhulp laten leveren',
      })),
    );
  });

  it('een blokkade houdt het bericht ook tegen', async () => {
    await bekend();
    wachtrij.geblokkeerd = true;
    expect(await ronde('2027-03-15T10:01:00.000Z')).toMatchObject({ tegengehouden: 1 });
    expect((await zaak()).taken).toContain(VERANDERD);
  });

  it('is het kind al twaalf bij het besluit, dan gaat de toewijzing ook weg (GC-200)', async () => {
    opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2015-03-15' };
    await bekend();
    // Het besluit ging per post: pas de verzending maakt de toewijzing.
    expect(opslag.aanbieder.berichten).toEqual([]);
    await perPost.openBrief(JASMIJN, 'JA-1');
    await perPost.legVerzendingVast(JASMIJN, 'JA-1', '2027-03-15');
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ aangenomen: 1, tegengehouden: 0 });
  });

  it('wordt het kind twaalf na het besluit, dan gaat de toegekende hulp gewoon door', async () => {
    opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2015-03-16' };
    await bekend();
    expect(await ronde('2027-03-16T10:00:00.000Z')).toMatchObject({ aangenomen: 1, tegengehouden: 0 });
  });
});

describe('het antwoord en opnieuw versturen (V-J18, V-J19)', () => {
  it('V-J18: afgekeurd geeft één taak; twee keer klikken geeft één nieuw bericht met hetzelfde nummer', async () => {
    await bekend();
    retour = { '41': ['0001'] };
    await ronde('2027-03-17T10:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'afgekeurd', mag: true, taken: ['toewijzing: afgekeurd'] });
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.berichten).toEqual([
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-03-15T10:00:00.000Z',
        stand: 'afgekeurd',
        retourcodes: ['0001'],
        uitkomstOnbekendOp: null,
      },
    ]);
    opslag.audit = [];

    expect(await opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '')).toEqual({ id: 'JA-1', stand: 'klaargezet' });
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('bericht nog niet verzonden');
    const id = opslag.aanbieder.toewijzingen[0]?.id;
    expect(opslag.audit.map(({ regel: r }) => [r.handeling, r.objecttype, r.objectId, r.doel])).toEqual([
      ['opnieuw versturen', 'jeugdtoewijzing', id, 'jeugdhulp beoordelen'],
      ['opnieuw versturen geweigerd', 'jeugdtoewijzing', id, 'jeugdhulp beoordelen'],
    ]);
    expect(opslag.aanbieder.berichten).toHaveLength(2);
    expect([inhoudVan(1).identificatie, inhoudVan(1).product.toewijzingsnummer]).toEqual(['42', 1]);

    retour = { '42': [] };
    await ronde('2027-03-17T11:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'geaccepteerd', mag: false, taken: [] });
  });

  it('V-J19: na de retourtermijn uitgebleven; een late afkeuring van het oude bericht verandert de stand niet', async () => {
    await bekend();
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-18T10:00:00.000Z');
    expect((await zaak()).stand).toBe('verzonden');
    await ronde('2027-03-19T10:00:00.000Z');
    await ronde('2027-03-19T11:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'uitgebleven', mag: true, taken: ['toewijzing: uitgebleven'] });
    expect(opslag.aanbieder.taken).toHaveLength(1);

    await opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '');
    retour = { '41': ['0001'] };
    await ronde('2027-03-19T12:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
    // De consulent ziet wel wat er met het oude bericht gebeurde.
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.berichten.map((b) => b.stand)).toEqual([
      'verzonden',
      'afgekeurd',
    ]);
  });

  it('een late afkeuring na het afsluiten van "uitgebleven" is een nieuwe taak', async () => {
    await bekend();
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-19T10:00:00.000Z');
    await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'toewijzing: uitgebleven', GEREGELD);
    retour = { '41': ['0001'] };
    await ronde('2027-03-19T10:00:00.000Z');
    expect((await zaak()).taken).toEqual(['toewijzing: afgekeurd']);
  });

  it('GC-230: een taak over de toewijzing sluit alleen met een uitkomst en een toelichting', async () => {
    await bekend();
    opslag.gemaild.add('bericht-1');
    retour = { '41': ['0001'] };
    await ronde('2027-03-15T10:01:00.000Z');
    nu = '2027-03-16T10:00:00.000Z';
    const sluitAf = (afronding?: { uitkomst: string; toelichting: string }) =>
      voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'toewijzing: afgekeurd', afronding);
    opslag.audit = [];
    expect(await weigering(sluitAf())).toBe('uitkomst ontbreekt');
    expect(await weigering(sluitAf({ uitkomst: 'hulp gaat niet door', toelichting: ' ' }))).toBe(
      'toelichting ontbreekt',
    );
    expect((await zaak()).taken).toEqual(['toewijzing: afgekeurd']);

    await sluitAf({ uitkomst: 'hulp gaat niet door', toelichting: ' De ouder ziet ervan af MERKWOORD ' });
    expect(await zaak()).toEqual({ stand: 'afgekeurd', mag: false, taken: [] });
    await dossier.sluit(JASMIJN, 'JA-1');
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing?.afrondingen).toEqual([
      {
        reden: 'afgekeurd',
        uitkomst: 'hulp gaat niet door',
        toelichting: 'De ouder ziet ervan af MERKWOORD',
        vastgelegdOp: nu,
      },
    ]);
    expect(handelingen()).toEqual([
      'u-jasmijn: taak afhandelen geweigerd',
      'u-jasmijn: taak afhandelen geweigerd',
      'u-jasmijn: raadplegen',
      'u-jasmijn: taak afhandelen',
      'u-jasmijn: raadplegen',
      'u-jasmijn: dossier sluiten',
      'u-jasmijn: raadplegen',
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
  });

  it('een andere taak heeft geen uitkomst', async () => {
    await biedAan();
    expect(await weigering(voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'bevoegdheid veranderd', GEREGELD))).toBe(
      'uitkomst past niet bij deze taak',
    );
  });

  it('komt het bericht dagen niet aan, dan is er een taak en blijft het systeem hetzelfde bericht aanbieden', async () => {
    await bekend();
    transport = 'transportfout';
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-19T10:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'klaargezet', mag: false, taken: ['toewijzing: niet verzonden'] });
    transport = 'aangenomen';
    await ronde('2027-03-19T11:00:00.000Z');
    expect(await zaak()).toEqual({ stand: 'verzonden', mag: false, taken: [] });
    expect(new Set(aangeboden).size).toBe(1);
  });

  it.each([
    ['een andere consulent', wie('u-jelle', 'jeugdconsulent')],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', wie('u-tara', 'teamleider', 'consulent')],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat de aanvraag niet', async (_wie, medewerker) => {
    await bekend();
    retour = { '41': ['0001'] };
    await ronde('2027-03-17T10:00:00.000Z');
    await expect(opnieuw.verstuurOpnieuw(medewerker, 'JA-1', '')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    expect(opslag.audit.at(-1)?.regel).toMatchObject({ handeling: 'opnieuw versturen geweigerd', objectId: 'JA-1' });
    expect(opslag.aanbieder.berichten).toHaveLength(1);
  });

  it('zonder besluit is er niets te versturen, en een lock die te lang wacht verandert niets', async () => {
    expect((await zaken.inzien(JASMIJN, 'JA-1')).toewijzing).toBeNull();
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('niets te versturen');
    opslag.bezet = true;
    await expect(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', '')).rejects.toBeInstanceOf(MeldingBezet);
    expect(handelingen().at(-1)).toBe('u-jasmijn: opnieuw versturen bezet');
  });
});

describe('het dossier sluiten (R-046, V-J20)', () => {
  const JOOST = wie('u-joost', 'jeugdteamleider');
  const JEUGD: Bewaarcategorie = {
    nummer: '8.1.2',
    omschrijving: 'Individuele jeugdhulpvoorziening verstrekt',
    bewaartermijnJaren: 20,
    grondslag: 'Selectielijst 2020, 8.1.2',
    resultaat: 'verstrekt',
  };
  const LAAT = '2027-03-24T08:00:00.000Z';
  let verdelen: JeugdwerkVerdelen;

  beforeEach(() => {
    opslag.categorieen = [JEUGD];
    opslag.teams = [
      { gemeente: 'vlietdorp', id: 'jeugd', naam: 'Jeugd', leiders: [JOOST.id], consulenten: [JASMIJN.id, 'u-jelle'] },
    ];
    verdelen = new JeugdwerkVerdelen(opslag, () => nu);
  });

  const sluit = async (op: string) => {
    nu = op;
    return dossier.sluit(JASMIJN, 'JA-1').then(
      () => [],
      (fout: unknown) => (fout instanceof DossierNietTeSluiten ? fout.openstaand : fout),
    );
  };
  const dossierNu = async () => (await zaken.inzien(JASMIJN, 'JA-1')).dossier;
  const klaarOmTeSluiten = async () => {
    await bekend();
    opslag.gemaild.add('bericht-1');
    retour = { '41': [] };
    await ronde('2027-03-15T10:01:00.000Z');
    opslag.audit = [];
  };
  /** Gesloten terwijl de aanbieder zweeg, en dan komt er toch een antwoord. */
  const laatAntwoord = async (codes: string[], begonOp = LAAT) => {
    await bekend();
    opslag.gemaild.add('bericht-1');
    await ronde('2027-03-15T10:01:00.000Z');
    await ronde('2027-03-19T10:00:00.000Z');
    await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'toewijzing: uitgebleven', GEREGELD);
    expect(await sluit('2027-03-22T10:00:00.000Z')).toEqual([]);
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    retour = { '41': codes };
    await ronde(begonOp);
  };

  it('kan pas als er niets meer openstaat, en noemt wat dat is', async () => {
    expect(await sluit('2027-03-15T10:00:00.000Z')).toEqual(['besluit niet bekendgemaakt']);
    await bekend();
    expect(await sluit('2027-03-15T10:00:30.000Z')).toEqual(['toewijzing onderweg', 'mail niet verstuurd']);
    expect(handelingen()).toEqual(['u-jasmijn: dossier sluiten geweigerd']);
    opslag.gemaild.add('bericht-1');
    retour = { '41': ['0001'] };
    await ronde('2027-03-15T10:01:00.000Z');
    expect(await sluit('2027-03-16T10:00:00.000Z')).toEqual(['open taak']);
    expect((await dossierNu()).openstaand).toEqual(['open taak']);

    await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'toewijzing: afgekeurd', GEREGELD);
    expect(await sluit('2027-03-22T10:00:00.000Z')).toEqual([]);
    expect((await zaken.inzien(JASMIJN, 'JA-1')).stand).toBe('gesloten');
  });

  it('de termijn van Jeugd, vanaf het einde van de toekenning; bezwaar kan nog', async () => {
    await klaarOmTeSluiten();
    expect(await dossierNu()).toEqual({ geslotenOp: null, openstaand: [], bezwaarTot: '2027-04-26', bewaring: null });
    await sluit('2027-03-22T10:00:00.000Z');
    expect(await dossierNu()).toEqual({
      geslotenOp: '2027-03-22T10:00:00.000Z',
      openstaand: [],
      bezwaarTot: '2027-04-26',
      bewaring: {
        categorie: { nummer: '8.1.2', omschrijving: 'Individuele jeugdhulpvoorziening verstrekt' },
        grondslag: 'Selectielijst 2020, 8.1.2',
        bewaartermijnJaren: 20,
        laatsteWijziging: '2027-03-22',
        // De hulp is toegekend tot en met 2027-09-30.
        vroegsteDagVanVernietigen: '2047-09-30',
      },
    });
    opslag.categorieen = [];
    expect((await dossierNu()).bewaring).toBe('geen categorie');
  });

  it('daarna verandert er niets meer aan; blokkeren kan nog, want de ouder ziet het dossier nog', async () => {
    await klaarOmTeSluiten();
    await sluit('2027-03-22T10:00:00.000Z');
    expect(handelingen()).toEqual(['u-jasmijn: dossier sluiten']);
    expect(await weigering(dossier.sluit(JASMIJN, 'JA-1'))).toBe('dossier gesloten');
    expect(await weigering(new Beoordelen(opslag, () => nu).slaOp(JASMIJN, 'JA-1', 1, BEOORDELING))).toBe(
      'dossier gesloten',
    );
    expect(await weigering(opnieuw.verstuurOpnieuw(JASMIJN, 'JA-1', ''))).toBe('dossier gesloten');
    expect(
      await weigering(verdelen.wijsToe(JOOST, 'JA-1', { van: JASMIJN.id, naar: 'u-jelle', reden: 'afwezig' })),
    ).toBe('dossier gesloten');
    await new GezagBehandelen(opslag, () => nu).blokkeer(JASMIJN, 'JA-1', { reden: 'onduidelijk wie het gezag heeft' });
    expect(opslag.blokkades).toHaveLength(1);
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    expect((await verdelen.teams(JOOST))[0]?.aanvragen).toEqual([]);
  });

  it.each([[[]], [['0001']]])(
    'een antwoord dat te laat komt (%j), is één taak bij een dossier dat dicht blijft',
    async (codes) => {
      await laatAntwoord(codes);
      const [regel] = await zaken.werkvoorraad(JASMIJN);
      expect(regel).toMatchObject({
        id: 'JA-1',
        stand: 'gesloten',
        termijn: null,
        taken: ['retourbericht na sluiten'],
      });
      expect(await zaak()).toMatchObject({ mag: false, taken: ['retourbericht na sluiten'] });
      expect((await verdelen.teams(JOOST))[0]?.aanvragen).toMatchObject([
        { id: 'JA-1', stand: 'gesloten', termijn: null },
      ]);
      // Is de consulent er niet meer, dan geeft de teamleider haar aan een ander.
      await verdelen.wijsToe(JOOST, 'JA-1', { van: JASMIJN.id, naar: 'u-jelle', reden: 'uit dienst' });
      const JELLE = wie('u-jelle', 'jeugdconsulent');
      // Behandelen is het niet meer: oppakken kan en hoeft niet.
      expect(await weigering(zaken.pakOp(JELLE, 'JA-1'))).toBe('dossier gesloten');
      await voorbereiden.sluitTaakAf(JELLE, 'JA-1', 'retourbericht na sluiten');
      expect(await zaken.werkvoorraad(JELLE)).toEqual([]);
      expect((await zaken.inzien(JELLE, 'JA-1')).dossier).toMatchObject({ geslotenOp: '2027-03-22T10:00:00.000Z' });
    },
  );

  it('AUD-089: een lijst vraagt niets per gesloten dossier, want na jaren heeft een team er duizenden', async () => {
    await laatAntwoord(['0001']);
    const gevraagd: string[] = [];
    const binnen = opslag.binnen.bind(opslag);
    vi.spyOn(opslag, 'binnen').mockImplementation((gemeente, werk) =>
      binnen(gemeente, (o) =>
        werk({
          ...o,
          aanbiedertoewijzing: (id) => (gevraagd.push(`toewijzing ${id}`), o.aanbiedertoewijzing(id)),
          taakafsluitingen: (id) => (gevraagd.push(`afsluitingen ${id}`), o.taakafsluitingen(id)),
          besluitstukken: (id) => (gevraagd.push(`besluit ${id}`), o.besluitstukken(id)),
          retouren: (ids) => (gevraagd.push(`retouren ${ids.length}`), o.retouren(ids)),
          bekendgemaakt: (ids) => (gevraagd.push(`bekendgemaakt ${ids.length}`), o.bekendgemaakt(ids)),
        }),
      ),
    );
    expect((await verdelen.teams(JOOST))[0]?.aanvragen).toMatchObject([{ id: 'JA-1', bekendgemaakt: true }]);
    expect(gevraagd).toEqual(['retouren 1', 'bekendgemaakt 1']);
    await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'retourbericht na sluiten');
    gevraagd.length = 0;
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
    expect(gevraagd).toEqual(['retouren 1']);
  });

  it('ook een antwoord uit een ronde die vóór het sluiten begon, is een taak', async () => {
    // De ronde begon om 09:59:30 en haalde het antwoord pas op na het sluiten van 10:00.
    await laatAntwoord(['0001'], '2027-03-22T09:59:30.000Z');
    expect(await zaken.werkvoorraad(JASMIJN)).toMatchObject([{ id: 'JA-1', taken: ['retourbericht na sluiten'] }]);
    await voorbereiden.sluitTaakAf(JASMIJN, 'JA-1', 'retourbericht na sluiten');
    expect(await zaken.werkvoorraad(JASMIJN)).toEqual([]);
  });

  it('alleen de consulent met de zaak sluit', async () => {
    await klaarOmTeSluiten();
    for (const ander of [wie('u-jelle', 'jeugdconsulent'), JOOST, JAMILA, wie(JASMIJN.id, 'consulent')]) {
      await expect(dossier.sluit(ander, 'JA-1')).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    }
    expect(opslag.sluitingen).toEqual([]);
    expect(new Set(handelingen().map((h) => h.split(': ')[1]))).toEqual(new Set(['dossier sluiten geweigerd']));
  });
});
