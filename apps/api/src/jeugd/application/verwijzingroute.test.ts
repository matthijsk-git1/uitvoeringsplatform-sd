import { beforeEach, describe, expect, it } from 'vitest';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import type { GezagOverKind } from '../../personen/application/gezagsbron.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { Verwijzing } from '../domain/verwijzing.js';
import { Beoordelen } from './beoordelen.js';
import { BesluitPerPost } from './besluit-per-post.js';
import { BESLUIT_VOORBEREIDEN_VELDEN, BesluitVoorbereiden } from './besluit-voorbereiden.js';
import { JAMILA, JASMIJN, JELLE, weigering, wie } from './besluitroute.testhulp.js';
import { BRIEF_NA_VERWIJZING_VELDEN, BriefNaVerwijzing } from './brief-na-verwijzing.js';
import { GeheugenJeugdwerk } from './geheugen-jeugdwerk.testhulp.js';
import { gezin, toewijzingsberichtenInDeTest } from './geheugen-toewijzing.testhulp.js';
import { GezagOpvragen } from './gezag-opvragen.js';
import { GezagsdragersVragen } from './gezagsdragers-vragen.js';
import { JEUGDBESLUIT_TER_VASTSTELLING_VELDEN, Jeugdbesluiten } from './jeugdbesluiten.js';
import { JeugddocumentenBehandelen } from './jeugddocumenten-consulent.js';
import { JEUGDZAAK_VELDEN, JeugdzakenBehandelen } from './jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';
import {
  BESLUIT_NA_VERWIJZING_VELDEN,
  VERWIJZING_TER_VASTSTELLING_VELDEN,
  VERWIJZING_VELDEN,
} from './na-verwijzing.js';
import { VERWIJZINGSTOETS_VELDEN, VerwijzingToetsen } from './verwijzing-toetsen.js';
import { VERZOEK_ZONDER_ZAAK_VELDEN, VerzoekenZonderZaak } from './verzoeken-zonder-zaak.js';

// R-111 tot en met R-114: van een zaak na een verwijzing tot de toewijzing (GC-350 punt 5, GC-351 punt 4, GC-352 en V-J38). De huisarts verwees Kai, en De Brug vroeg op
// 2027-02-03 om 2 uur per week met referentie DB-77. Olga en Pim hebben samen het gezag; Kai woont bij Olga. Synthetische gegevens.

const BSN = { olga: parseBsn(TESTBSN_A), kai: parseBsn(TESTBSN_B), pim: parseBsn(TESTBSN_ANDERE_GEMEENTE) };
const VERWIJZING: Verwijzing = {
  aanbieder: 'aanbieder-a',
  naamAanbieder: 'De Brug (synthetisch)',
  gezagsdragerBekend: false,
  referentie: 'DB-77',
  categorie: '45',
  code: 'VJ45',
  ingangsdatum: kalenderdatum('2027-02-15'),
  einddatum: kalenderdatum('2027-08-14'),
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  budget: null,
  verwijzer: { type: 'huisarts', naam: 'Huisarts Proef', code: null },
  commentaar: 'Commentaar MERKWOORD',
};
const INVOER = {
  uitkomst: 'toekenning',
  aanbieder: 'aanbieder-a',
  motivering: 'De verwijzing is geldig MERKWOORD',
  ingangsdatum: '2027-02-15',
  einddatum: '2027-08-14',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
};
const DRIE_KEER_JA = {
  woonplaats: { uitkomst: 'in deze gemeente', grond: 'woonadres' },
  woonplaatsToelichting: '',
  verwijzing: true,
  verwijzingToelichting: 'Brief gezien MERKWOORD',
  contract: true,
  contractToelichting: '',
};
const SAMEN: GezagOverKind = {
  kind: BSN.kai,
  antwoord: 'gezamenlijk ouderlijk gezag',
  gezagsdragers: [BSN.olga, BSN.pim],
  inOnderzoek: false,
};

let opslag: GeheugenJeugdwerk;
let nu: string;
let bronZegt: () => Promise<GezagOverKind | undefined>;
let gevraagd: number;
let brp: Map<string, BrpPersoon>;
let zaken: JeugdzakenBehandelen;
let toetsen: VerwijzingToetsen;
let gezag: GezagOpvragen;
let voorbereiden: BesluitVoorbereiden;
let besluiten: Jeugdbesluiten;
let brief: BriefNaVerwijzing;
let perPost: BesluitPerPost;
let pim: string;

beforeEach(async () => {
  opslag = new GeheugenJeugdwerk();
  nu = '2027-02-04T10:00:00.000Z';
  gevraagd = 0;
  bronZegt = async () => SAMEN;
  const { kind, ouder } = gezin();
  brp = new Map<string, BrpPersoon>([
    [BSN.kai, { ...kind, geboortedatum: '2018-05-01' }],
    [BSN.olga, ouder],
    [BSN.pim, { ...ouder, voornamen: 'Pim', geslacht: 'man', huisnummer: '99', huisnummerGetal: 99 }],
  ]);
  opslag.personen = {
    'p-kind': { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2018-05-01' },
    'p-ouder': { voornamen: 'Olga', achternaam: 'Synthetisch', geboortedatum: '1990-01-01' },
  };
  opslag.aanvragen = [
    {
      gemeente: 'vlietdorp',
      aanvraag: {
        id: 'JA-1',
        zaaknummer: '2027-000001',
        team: 'jeugd',
        weg: 'verwijzing',
        ontvangenOp: '2027-02-03T09:00:00.000Z',
        datumVanOntvangst: kalenderdatum('2027-02-03'),
        voorziening: 'jeugdhulp-ambulant',
        hulpvraag: null,
        aanvrager: null,
        jeugdige: 'p-kind',
        instemmingPortaalOp: null,
        uitstel: [],
        aanvulling: null,
      },
    },
  ];
  opslag.verwijzingen = { 'JA-1': VERWIJZING };
  opslag.toewijzingen = [
    {
      aanvraag: 'JA-1',
      nummer: 1,
      consulent: 'u-jasmijn',
      reden: null,
      toelichting: null,
      actor: 'u-joost',
      tijdstip: '2027-02-03T11:00:00.000Z',
    },
  ];
  const klok = () => nu;
  let id = 0;
  const nieuwId = () => `nieuw-${(id += 1)}`;
  const bevraag = async (_: unknown, bsn: string) => brp.get(bsn);
  const gezagsdragers = new GezagsdragersVragen(
    {
      naam: 'proef',
      gezagOver: () => {
        gevraagd += 1;
        return bronZegt();
      },
      kinderenVan: async () => [],
    },
    { bevraag },
    opslag,
    nieuwId,
  );
  const geenAanvrager: Pick<KinderenToetsen, 'vanDeAanvrager'> = {
    vanDeAanvrager: async () => {
      throw new Error('een zaak na een verwijzing heeft geen aanvrager');
    },
  };
  const berichten = toewijzingsberichtenInDeTest({ bevraag });
  zaken = new JeugdzakenBehandelen(opslag, klok);
  toetsen = new VerwijzingToetsen(opslag, klok);
  gezag = new GezagOpvragen(opslag, gezagsdragers, klok);
  voorbereiden = new BesluitVoorbereiden(opslag, berichten, klok);
  besluiten = new Jeugdbesluiten(opslag, geenAanvrager, gezagsdragers, berichten, klok, nieuwId, 'proefversie');
  brief = new BriefNaVerwijzing(opslag, gezagsdragers, klok);
  perPost = new BesluitPerPost(opslag, geenAanvrager, berichten, klok);
  await zaken.pakOp(JASMIJN, 'JA-1');
  opslag.audit = [];
});

const audit = () => opslag.audit.map(({ regel: r }) => `${r.actor}: ${r.handeling} ${r.objecttype}`);
const zaak = () => zaken.inzien(JASMIJN, 'JA-1');
const vraagGezag = async () => {
  const klaar = await gezag.vraagOp(JASMIJN, 'JA-1');
  pim = Object.keys(opslag.personen).find((p) => opslag.personen[p]?.voornamen === 'Pim') ?? '';
  return klaar;
};
const totAanbieden = async (invoer: object = INVOER) => {
  await toetsen.slaOp(JASMIJN, 'JA-1', 0, DRIE_KEER_JA);
  await vraagGezag();
  await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, invoer as never);
};
const totVaststellen = async (invoer: object = INVOER) => {
  await totAanbieden(invoer);
  await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
};
const stelVast = (door = JAMILA) => besluiten.stelVast(door, 'JA-1', { versie: 1, beoordelingsversie: 1 });
const totVersturen = async (invoer: object = INVOER) => {
  await totVaststellen(invoer);
  nu = '2027-02-09T10:00:00.000Z';
  await stelVast();
};
const verstuur = (dag = '2027-02-09') => perPost.legVerzendingVast(JASMIJN, 'JA-1', dag);
const bericht = () => JSON.parse(opslag.aanbieder.berichten.at(-1)?.inhoud ?? '{}') as Toewijzingsbericht;

describe('wat de consulent ziet (R-111, R-112)', () => {
  it('GC-350: de verwijzing in plaats van een hulpvraag, zonder aanvrager, met de antwoorddag als termijn', async () => {
    const gezien = await zaak();
    expect(gezien.datumVanOntvangst).toBe('2027-02-03');
    expect(Object.keys(gezien).sort()).toEqual([...JEUGDZAAK_VELDEN].sort());
    expect(gezien).toMatchObject({
      weg: 'verwijzing',
      hulpvraag: null,
      aanvrager: null,
      gezag: null,
      beslissing: { einddatum: '2027-02-10', uitleg: expect.stringContaining('OP274') },
      andereOuder: { nodig: false, houdtTegen: null, uitkomsten: [] },
      taken: [],
    });
    expect(Object.keys(gezien.verwijzing ?? {})).toEqual(VERWIJZING_VELDEN);
    expect(gezien.verwijzing).toEqual({
      aanbieder: 'De Brug (synthetisch)',
      verwijzer: VERWIJZING.verwijzer,
      gevraagd: expect.objectContaining({
        referentie: 'DB-77',
        categorie: '45',
        code: 'VJ45',
        omvang: VERWIJZING.omvang,
      }),
      commentaar: 'Commentaar MERKWOORD',
      gezagsdragerBekend: false,
      buitenDezeRonde: null,
      onbeantwoord: ['toets woonplaats', 'toets verwijzing', 'toets contract'],
      toetsHoudtTegen: null,
      gezag: null,
      gezagHoudtTegen: 'gezag niet vastgesteld',
      gezagsdragers: [],
    });
    expect(gevraagd).toBe(0);
  });

  it('de beoordeling van R-042 is er niet, en een zaak van een ander bestaat niet', async () => {
    const beoordelen = new Beoordelen(opslag, () => nu);
    await expect(beoordelen.inzien(JASMIJN, 'JA-1')).rejects.toThrow('Aanvraag niet gevonden');
    for (const werk of [
      () => toetsen.inzien(JELLE, 'JA-1'),
      () => toetsen.slaOp(JELLE, 'JA-1', 0, DRIE_KEER_JA),
      () => gezag.vraagOp(JELLE, 'JA-1'),
      () => brief.open(JELLE, 'JA-1', 'p-ouder'),
    ]) {
      await expect(werk()).rejects.toThrow('Aanvraag niet gevonden');
    }
    expect(gevraagd).toBe(0);
  });

  it('een document vrijgeven kan niet: er is geen ouder die aanvroeg, en niets in het portaal', async () => {
    await zaak();
    const documenten = new JeugddocumentenBehandelen(
      opslag,
      new GeheugenInhoudsopslag(),
      () => nu,
      () => 'JD-1',
    );
    opslag.documenten.push({ id: 'JD-1', aanvraag: 'JA-1', vrijgegevenOp: null } as never);
    expect(await weigering(documenten.geefVrij(JASMIJN, 'JA-1', 'JD-1'))).toBe('geen aanvraag van een ouder');
    expect(opslag.documenten[0]?.vrijgegevenOp).toBeNull();
    expect(audit()).toContain('u-jasmijn: vrijgeven geweigerd jeugdaanvraag');
  });
});

describe('R-113 de toets', () => {
  it('toont wat het systeem weet, en bewaart elke keer een versie', async () => {
    opslag.looptAl.add('JA-1');
    const leeg = await toetsen.inzien(JASMIJN, 'JA-1');
    expect(Object.keys(leeg).sort()).toEqual([...VERWIJZINGSTOETS_VELDEN, 'zaakkop'].sort());
    expect(leeg).toMatchObject({
      versie: 0,
      bekend: { leeftijd: 8, product: 'levert het gevraagde product', looptAl: true },
    });

    const klaar = await toetsen.slaOp(JASMIJN, 'JA-1', 0, DRIE_KEER_JA);
    expect(klaar).toMatchObject({ versie: 1, onbeantwoord: [], houdtTegen: null, woonplaats: DRIE_KEER_JA.woonplaats });
    expect(await weigering(toetsen.slaOp(JASMIJN, 'JA-1', 0, DRIE_KEER_JA))).toBe('beoordeling veranderd');
    // Dezelfde woonplaats komt er geen tweede keer bij.
    await toetsen.slaOp(JASMIJN, 'JA-1', 1, { ...DRIE_KEER_JA, contract: false });
    expect(opslag.woonplaatsen).toHaveLength(1);
    expect(audit()).toEqual([
      'u-jasmijn: raadplegen jeugdbeoordeling',
      'u-jasmijn: opslaan jeugdbeoordeling',
      'u-jasmijn: opslaan geweigerd jeugdbeoordeling',
      'u-jasmijn: opslaan jeugdbeoordeling',
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain('MERKWOORD');
  });

  it('zonder drie antwoorden geen besluit, en met een nee geen toekenning', async () => {
    await vraagGezag();
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 0, INVOER);
    await expect(voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).rejects.toMatchObject({
      ontbreekt: ['toets woonplaats', 'toets verwijzing', 'toets contract'],
    });
    await toetsen.slaOp(JASMIJN, 'JA-1', 0, { ...DRIE_KEER_JA, contract: false });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('past niet binnen het contract');
    await toetsen.slaOp(JASMIJN, 'JA-1', 1, { ...DRIE_KEER_JA, verwijzing: false });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('geen geldige verwijzing');
    const elders = { uitkomst: 'in een andere gemeente', grond: 'woonadres' };
    await toetsen.slaOp(JASMIJN, 'JA-1', 2, { ...DRIE_KEER_JA, woonplaats: elders });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('woonplaats in een andere gemeente');
  });

  it('een ander antwoord na het aanbieden haalt het besluit terug', async () => {
    await totVaststellen();
    await toetsen.slaOp(JASMIJN, 'JA-1', 1, { ...DRIE_KEER_JA, contractToelichting: 'nog eens bekeken' });
    expect(await weigering(stelVast())).toBe('concept veranderd');
  });
});

describe('V-J38: wat deze ronde niet in het platform kan', () => {
  it.each([
    ['een kind van twaalf op de dag van ontvangst', '2015-02-03', 'huisarts', 'kind twaalf of ouder'],
    ['een andere verwijzer', '2018-05-01', 'gecertificeerde instelling', 'andere verwijzer'],
  ] as const)('%s', async (_, geboortedatum, type, reden) => {
    opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum };
    opslag.verwijzingen['JA-1'] = { ...VERWIJZING, verwijzer: { ...VERWIJZING.verwijzer, type } };
    const gezien = await zaak();
    expect(gezien.taken).toEqual(['buiten het platform afhandelen']);
    expect(gezien.verwijzing?.buitenDezeRonde).toBe(reden);
    expect(await weigering(toetsen.slaOp(JASMIJN, 'JA-1', 0, DRIE_KEER_JA))).toBe('buiten het platform afhandelen');
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 0, INVOER))).toBe('buiten het platform afhandelen');
  });

  it('wordt het kind later twaalf, dan loopt de zaak door', async () => {
    opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2015-02-05' };
    nu = '2027-02-06T10:00:00.000Z';
    expect((await zaak()).taken).toEqual([]);
    expect(await weigering(toetsen.slaOp(JASMIJN, 'JA-1', 0, DRIE_KEER_JA))).toBe('geslaagd');
  });
});

describe('R-114 wie het gezag heeft', () => {
  it('legt de ouders vast en maakt wie de gemeente nog niet kent', async () => {
    expect(await vraagGezag()).toEqual({ id: 'JA-1', uitkomst: 'vastgesteld' });
    expect(opslag.gezagsvragen).toEqual([
      expect.objectContaining({ handeling: 'gezag opvragen', bron: 'proef', ouders: ['p-ouder', pim] }),
    ]);
    expect((await zaak()).verwijzing?.gezagsdragers).toEqual([
      { id: 'p-ouder', naam: 'Olga Synthetisch', geblokkeerd: false, briefGeopendOp: null },
      { id: pim, naam: 'Pim Synthetisch', geblokkeerd: false, briefGeopendOp: null },
    ]);
    expect(audit()).toContain('u-jasmijn: gezag opvragen jeugdaanvraag');
    expect(JSON.stringify(opslag.audit)).not.toMatch(new RegExp(Object.values(BSN).join('|')));
  });

  it('een ouder die de BRP niet kent: het gezag staat niet vast, met een taak', async () => {
    brp.delete(BSN.pim);
    expect(await vraagGezag()).toEqual({ id: 'JA-1', uitkomst: 'niet vastgesteld' });
    expect(await zaak()).toMatchObject({ taken: ['gezag vaststellen'], verwijzing: { gezagsdragers: [] } });
  });

  it('zwijgt de bron, dan blijft het vorige antwoord staan', async () => {
    await vraagGezag();
    bronZegt = async () => {
      throw new Error('stil');
    };
    expect(await vraagGezag()).toEqual({ id: 'JA-1', uitkomst: 'bron niet bereikbaar' });
    expect((await zaak()).verwijzing).toMatchObject({ gezagHoudtTegen: null, gezag: { uitkomst: 'vastgesteld' } });
  });
});

describe('toekennen na een verwijzing (R-114)', () => {
  it('het concept begint met wat er is gevraagd, zonder motivering', async () => {
    await vraagGezag();
    const concept = await voorbereiden.inzien(JASMIJN, 'JA-1');
    const { zaakkop, ...rest } = concept;
    expect(Object.keys(rest).sort()).toEqual([...BESLUIT_VOORBEREIDEN_VELDEN].sort());
    expect(zaakkop.aanvrager).toBeNull();
    expect(Object.keys(concept.verwijzing ?? {})).toEqual(BESLUIT_NA_VERWIJZING_VELDEN);
    expect(concept).toMatchObject({
      uitkomst: null,
      versie: 0,
      aanbieder: 'aanbieder-a',
      ingangsdatum: '2027-02-15',
      omvang: VERWIJZING.omvang,
      ontbreekt: ['motivering'],
      beoordelingOntbreekt: [],
      afwijzingsgronden: [],
      vast: { wettelijkVoorschrift: 'Jeugdwet, art. 2.3 en art. 2.6 lid 1 onder e' },
      verwijzing: { teKiezenGezagsdragers: [{ id: 'p-ouder' }, { id: pim }] },
    });
  });

  it('afwijzen kan deze stap niet, en alleen de aanbieder van het verzoek kan worden gekozen', async () => {
    opslag.aanbieders = [...opslag.aanbieders, { ...opslag.aanbieders[0]!, id: 'aanbieder-b' }];
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 0, { uitkomst: 'niet behandelen' } as never))).toBe(
      'na een verwijzing alleen toekennen',
    );
    const anders = { ...INVOER, aanbieder: 'aanbieder-b' };
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 0, anders))).toBe('onbekende aanbieder');
  });

  it('1: wie voorbereidde, stelt niet vast; de besluitvormer ziet geen commentaar en geen naam van de arts', async () => {
    await totVaststellen();
    const beiden = wie('u-jasmijn', 'jeugdconsulent', 'jeugdbesluitvormer');
    expect(await weigering(stelVast(beiden))).toBe('eigen zaak');
    const ter = await besluiten.inzien(JAMILA, 'JA-1');
    expect(Object.keys(ter).sort()).toEqual([...JEUGDBESLUIT_TER_VASTSTELLING_VELDEN].sort());
    expect(Object.keys(ter.verwijzing ?? {})).toEqual(VERWIJZING_TER_VASTSTELLING_VELDEN);
    expect(ter).toMatchObject({ aanvrager: null, kanaal: 'post', houdtTegen: null });
    expect(ter.verwijzing).toMatchObject({
      verwijzer: 'huisarts',
      afwijking: null,
      toets: { verwijzing: true, contract: true },
      gezagsdragers: ['Olga Synthetisch', 'Pim Synthetisch'],
    });
    expect(JSON.stringify(ter)).not.toMatch(/Huisarts Proef|Commentaar/);
  });

  it('GC-352: pas vast te stellen met vastgesteld gezag, dan twee brieven, één dag van versturen, en één toewijzing met Olga', async () => {
    await totVaststellen();
    bronZegt = async () => ({ ...SAMEN, inOnderzoek: true });
    expect(await weigering(stelVast())).toBe('gezag niet vastgesteld');
    expect((await zaak()).taken).toEqual(['gezag vaststellen']);
    bronZegt = async () => SAMEN;
    nu = '2027-02-09T10:00:00.000Z';
    await stelVast();
    expect(opslag.besluiten).toMatchObject([{ kanaal: 'post', bekendgemaaktOp: null }]);
    expect(opslag.berichten).toEqual([]);
    expect((await zaak()).taken).toEqual(['besluit versturen']);

    expect(await weigering(verstuur())).toBe('brief nog niet geopend');
    const aanOlga = await brief.open(JASMIJN, 'JA-1', 'p-ouder');
    expect(Object.keys(aanOlga).sort()).toEqual([...BRIEF_NA_VERWIJZING_VELDEN].sort());
    expect(aanOlga.aan).toBe('Olga Synthetisch');
    expect(JSON.stringify(aanOlga)).not.toMatch(/Pim|Dorpsstraat/);
    expect(aanOlga.besluit).toContain('na een verwijzing door de huisarts');
    expect(await weigering(verstuur())).toBe('brief nog niet geopend');
    const aanPim = await brief.open(JASMIJN, 'JA-1', pim);
    expect(aanPim.aan).toBe('Pim Synthetisch');
    expect(JSON.stringify(aanPim)).not.toMatch(/Olga|Dorpsstraat/);

    expect(await verstuur()).toEqual({ id: 'JA-1', verzondenOp: '2027-02-09', bezwaarTot: '2027-03-23' });
    expect(opslag.aanbieder.toewijzingen).toMatchObject([
      { referentieAanbieder: 'DB-77', gezagsdrager: 'p-ouder', toewijzingsnummer: 1 },
    ]);
    expect(opslag.aanbieder.berichten).toHaveLength(1);
    expect(bericht()).toMatchObject({
      client: { bsn: BSN.kai },
      relaties: [{ naam: { voornamen: 'Olga' } }],
      product: { referentieAanbieder: 'DB-77' },
    });
    expect(JSON.stringify(bericht())).not.toContain('Pim');
    expect((await zaak()).taken).toEqual([]);
  });

  it('6: kent de aanbieder de gezagsdrager al, dan gaat er niemand mee', async () => {
    opslag.verwijzingen['JA-1'] = { ...VERWIJZING, gezagsdragerBekend: true };
    await totVersturen();
    for (const ouder of ['p-ouder', pim]) await brief.open(JASMIJN, 'JA-1', ouder);
    await verstuur();
    expect(opslag.aanbieder.toewijzingen).toMatchObject([{ gezagsdrager: null }]);
    expect(bericht()).toMatchObject({ relaties: [], gezagsdragerBekend: true });
  });

  it('7: een andere omvang staat met wat er was gevraagd in het besluit', async () => {
    await totVersturen({ ...INVOER, omvang: { ...INVOER.omvang, volume: 1 } });
    expect((await brief.open(JASMIJN, 'JA-1', 'p-ouder')) as object).toMatchObject({
      naVerwijzing: { verwijzer: 'huisarts', afwijking: 'De aanbieder vroeg om 2 uur per week.' },
    });
  });

  it('8: staat het gezag bij het vaststellen niet vast, dan kan het niet en komt er een taak', async () => {
    await totVaststellen();
    bronZegt = async () => ({ ...SAMEN, inOnderzoek: true });
    expect(await weigering(stelVast())).toBe('gezag niet vastgesteld');
    expect(opslag.besluiten).toEqual([]);
    expect((await zaak()).taken).toEqual(['gezag vaststellen']);
    expect(audit()).toContain('u-jamila: vaststellen en bekendmaken geweigerd jeugdbesluit');
  });

  it('wonen ze allebei bij Kai, dan kiest de consulent wie er meegaat', async () => {
    brp.set(BSN.pim, { ...gezin().ouder, voornamen: 'Pim' });
    await totAanbieden();
    await expect(voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).rejects.toMatchObject({
      ontbreekt: ['gezagsdrager kiezen'],
    });
    expect(await weigering(voorbereiden.slaOp(JASMIJN, 'JA-1', 1, { ...INVOER, gezagsdrager: 'p-kind' }))).toBe(
      'onbekende gezagsdrager',
    );
    await voorbereiden.slaOp(JASMIJN, 'JA-1', 1, { ...INVOER, gezagsdrager: pim });
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 2))).toBe('geslaagd');
  });
});

describe('R-114 een blokkade, en gezag dat verandert', () => {
  const blokkeer = () =>
    opslag.blokkades.push({
      ouder: pim,
      jeugdige: 'p-kind',
      nummer: 1,
      reden: 'veiligheid',
      aanvraag: 'JA-0',
      actor: 'u-jelle',
      tijdstip: '2027-02-04T12:00:00.000Z',
    } as never);

  it('een blokkade bij een ouder houdt aanbieden, vaststellen en de brief tegen', async () => {
    await totAanbieden();
    blokkeer();
    expect(await weigering(voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('blokkade bij een ouder');
    expect(await zaak()).toMatchObject({ taken: ['blokkade bij een ouder'], blokkade: null });
    opslag.blokkades = [];
    await voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    blokkeer();
    expect(await weigering(stelVast())).toBe('blokkade bij een ouder');
    opslag.blokkades = [];
    await stelVast();
    blokkeer();
    expect(await weigering(brief.open(JASMIJN, 'JA-1', 'p-ouder'))).toBe('blokkade bij een ouder');
    expect(opslag.briefopeningen).toEqual([]);
  });

  it('wie het gezag verloor, krijgt geen brief meer, en de dag van versturen wacht alleen nog op Olga', async () => {
    await totVersturen();
    await brief.open(JASMIJN, 'JA-1', 'p-ouder');
    bronZegt = async () => ({ ...SAMEN, antwoord: 'eenhoofdig ouderlijk gezag', gezagsdragers: [BSN.olga] });
    expect(await weigering(brief.open(JASMIJN, 'JA-1', pim))).toBe('gezag veranderd');
    expect(await weigering(verstuur())).toBe('geslaagd');
  });

  it('een persoon die nooit gezag had in deze zaak: bestaat niet, zonder de bron te vragen', async () => {
    await totVersturen();
    const voor = gevraagd;
    await expect(brief.open(JASMIJN, 'JA-1', 'p-kind')).rejects.toThrow('Aanvraag niet gevonden');
    expect(gevraagd).toBe(voor);
  });
});

describe('verzoeken zonder zaak (R-110)', () => {
  it('GC-351: de teamleider ziet ze acht weken, zonder iets over het kind; een consulent niet', async () => {
    const lijst = new VerzoekenZonderZaak(opslag, () => nu);
    const verzoek = { naamAanbieder: 'De Brug (synthetisch)', referentie: 'DB-78', reden: 'kind onbekend' } as const;
    opslag.verzoekenZonderZaak = [
      { ...verzoek, bericht: 'JO-2', ontvangenOp: '2027-02-03T23:30:00.000Z' },
      { ...verzoek, bericht: 'JO-1', ontvangenOp: '2026-11-01T10:00:00.000Z' },
    ];
    const gezien = await lijst.lijst(wie('u-joost', 'jeugdteamleider'));
    expect(gezien).toEqual([
      { ontvangenOp: '2027-02-04', aanbieder: 'De Brug (synthetisch)', referentie: 'DB-78', reden: 'kind onbekend' },
    ]);
    expect(Object.keys(gezien[0] ?? {})).toEqual(VERZOEK_ZONDER_ZAAK_VELDEN);
    expect(audit()).toEqual(['u-joost: raadplegen jeugdontvangenbericht']);
    await expect(lijst.lijst(JASMIJN)).rejects.toThrow('Geen rol van Jeugd');
  });
});
