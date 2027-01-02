import { randomUUID } from 'node:crypto';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Schema } from '../database/schema.js';
import { GeheugenInhoudsopslag } from '../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import { alsBrpPersoon } from '../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../personen/adapters/testinwoners.js';
import type { Inwoner } from '../personen/application/inwoner.js';
import { parseBsn } from '../personen/domain/koppelen.js';
import { vrijeTestnummers } from '../testhulp/bsn.testhulp.js';
import { TESTTEAM_INKOMEN, zetBedragenEnBeleid, zetInkomensteam } from '../testhulp/inkomen.testhulp.js';
import { beheerdatabase } from '../testhulp/jeugd.testhulp.js';
import { InkomensOpslag } from './adapters/database/inkomens-opslag.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { InkomensaanvraagNietGevonden } from './application/aanvrager.js';
import { type Aanvraaginvoer, BijstandAanvragen } from './application/bijstand-aanvragen.js';
import { BijstandBehandelen } from './application/bijstand-behandelen.js';
import { BijstandBeoordelen } from './application/bijstand-beoordelen.js';
import { BijstandBerekenen } from './application/bijstand-berekenen.js';
import { Bijstandsbesluiten } from './application/bijstandsbesluiten.js';
import { BijstandsbesluitVoorbereiden } from './application/bijstandsbesluit-voorbereiden.js';
import { DraagkrachtVeranderd, InkomensstandPastNiet } from './application/inkomensfouten.js';
import type { Inkomensmedewerker } from './application/inkomensmedewerker.js';
import { InkomenswerkVerdelen } from './application/inkomenswerk-verdelen.js';
import { PapierenAanvraagAannemen } from './application/papieren-aanvraag-aannemen.js';
import { PartnertoestemmingGeven } from './application/partnertoestemming-geven.js';
import { LEGE_BEOORDELING } from './domain/beoordeling.js';
import { rekenNa } from './domain/bijstandsberekening.js';
import { centen } from './domain/centen.js';
import { GEEN_KEUZES } from './domain/inkomensbesluit.js';

// V-I40 Een aanvraag met een partner op een echte database, met de rol inkomen_<gemeente> (R-098 en R-099; ADR-0056; migratie 0138). Elke test neemt twee
// testnummers die de gemeente nog niet kent (LES-0011). Dat deze mensen een stel zijn, is verzonnen.
const AANGEVRAAGD = '2027-02-08T09:15:00.000Z';
const BEHANDELD = '2027-02-22T10:00:00.000Z';
const GEBOREN = kalenderdatum(TESTINWONERS.karolien.geboortedatum);
const NIETS = { andereKosten: [], eerdereKosten: null, verlaging: null } as const;

let nu: string;
let beheer: Kysely<Schema>;
let databases: GemeenteDatabases;
let VLIETDORP: GemeenteId;
let aanvragen: BijstandAanvragen;
let papier: PapierenAanvraagAannemen;
let toestemming: PartnertoestemmingGeven;
let verdelen: InkomenswerkVerdelen;
let zaken: BijstandBehandelen;
let beoordelen: BijstandBeoordelen;
let rekenen: BijstandBerekenen;
let voorbereiden: BijstandsbesluitVoorbereiden;
let besluiten: Bijstandsbesluiten;
let vrij: string[];

const run = randomUUID().slice(0, 8);
const wie = (naam: string, rol: string): Inkomensmedewerker => ({
  id: `u-${naam}-${run}`,
  gemeente: VLIETDORP,
  rollen: [rol],
});
let IVO: Inkomensmedewerker;
let TESSA: Inkomensmedewerker;
let INES: Inkomensmedewerker;

beforeAll(async () => {
  beheer = beheerdatabase('vlietdorp');
  await zetInkomensteam(beheer);
  await zetBedragenEnBeleid(beheer);
  databases = new GemeenteDatabases(leesInkomenConfiguratie(process.env));
  const [gemeente] = databases.gemeenten.filter((g) => g === 'vlietdorp');
  if (gemeente === undefined) throw new Error('Geen verbinding voor vlietdorp');
  VLIETDORP = gemeente;
  [IVO, TESSA, INES] = [
    wie('ivo', 'inkomensconsulent'),
    wie('tessa', 'inkomensteamleider'),
    wie('ines', 'inkomensbesluitvormer'),
  ];
  const klok = () => nu;
  const brp = { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) };
  const opslag = new InkomensOpslag(databases);
  const werk = new InkomenswerkOpslag(databases);
  aanvragen = new BijstandAanvragen(opslag, brp, klok, randomUUID);
  papier = new PapierenAanvraagAannemen(opslag, new GeheugenInhoudsopslag(randomUUID), brp, klok, randomUUID);
  toestemming = new PartnertoestemmingGeven(opslag, klok);
  verdelen = new InkomenswerkVerdelen(werk, klok);
  zaken = new BijstandBehandelen(werk, new GeheugenInhoudsopslag(), klok);
  beoordelen = new BijstandBeoordelen(werk, klok);
  rekenen = new BijstandBerekenen(werk, klok);
  voorbereiden = new BijstandsbesluitVoorbereiden(werk, klok);
  besluiten = new Bijstandsbesluiten(werk, new GeheugenInhoudsopslag(), klok, 'proefversie', randomUUID);
  await beheer
    .insertInto('teamlid')
    .values([IVO, TESSA].map((m) => ({ team: TESTTEAM_INKOMEN, medewerker: m.id, rol: m.rollen[0] ?? '' })))
    .execute();
  const personen = await beheer.selectFrom('persoon').select('bsn').execute();
  const gebruikt = new Set(personen.map((p) => p.bsn));
  vrij = vrijeTestnummers().filter((n) => !gebruikt.has(n));
});
afterAll(async () => {
  await beheer?.deleteFrom('teamlid').where('medewerker', 'in', [IVO.id, TESSA.id]).execute();
  await databases?.onModuleDestroy();
  await beheer?.destroy();
});

let NORA: Inwoner;
let SAM: Inwoner;
const nieuweInwoner = (): Inwoner => {
  const nummer = vrij.pop();
  if (nummer === undefined) throw new Error('Geen vrij testnummer meer');
  return { id: `sub-${randomUUID()}`, gemeente: VLIETDORP, rollen: ['inwoner'], bsn: parseBsn(nummer) };
};
beforeEach(() => {
  nu = AANGEVRAAGD;
  [NORA, SAM] = [nieuweInwoner(), nieuweInwoner()];
});

const metPartner = (partner: Inwoner, over: Partial<Aanvraaginvoer> = {}): Aanvraaginvoer => ({
  leefvorm: 'met partner',
  partner: { soort: 'gegevens', bsn: partner.bsn, geboortedatum: GEBOREN },
  inkomensmaand: kalenderdatum('2027-01-01'),
  maandinkomen: centen(250_000),
  getoondeGrens: centen(1_653_000),
  vermogen: null,
  rekeningnummer: 'NL91ABNA0417164300',
  instemmingPortaal: true,
  ...over,
});
const persoonVan = async ({ bsn }: Inwoner) =>
  (await beheer.selectFrom('persoon').select('id').where('bsn', '=', bsn).executeTakeFirst())?.id;
const auditVan = async (aanvraag: string) =>
  (
    await beheer
      .selectFrom('audit')
      .select(['actor', 'handeling', 'doel'])
      .where('object_id', '=', aanvraag)
      .orderBy('id')
      .execute()
  ).map((r) => [r.actor, r.handeling, r.doel]);
const antwoorden = (aanvraag: string) =>
  beheer
    .selectFrom('inkomensfeit')
    .select(['volgnummer', 'toestemming', 'herkomst', 'vastgelegd_door'])
    .where('aanvraag', '=', aanvraag)
    .where('soort', '=', 'toestemming partner')
    .orderBy('volgnummer')
    .execute();

/** Ivo heeft de aanvraag, nam het besluit van de Raad over (€ 496,00) en beantwoordde elke vraag met ja. */
async function beoordeel(aanvraag: string, gezien: number) {
  nu = BEHANDELD;
  await verdelen.wijsToe(TESSA, aanvraag, { van: null, naar: IVO.id });
  await zaken.pakOp(IVO, aanvraag);
  await beoordelen.legRaadsbesluitVast(IVO, aanvraag, {
    gezien,
    bekendOp: kalenderdatum('2027-02-22'),
    vervangt: null,
    eigenBijdrage: centen(49_600),
    besluit: {
      datum: kalenderdatum('2027-02-01'),
      kenmerk: '4AB1234',
      soort: 'gewone toevoeging',
      verlaging: true,
      ontvangenDoorAdvocaat: null,
    },
  });
  const ja = { antwoord: 'ja', toelichting: '' } as const;
  await beoordelen.slaOp(IVO, aanvraag, 0, { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja });
}
async function biedAan(aanvraag: string, bijstand: number, berekening = 1) {
  await rekenen.legVast(IVO, aanvraag, { ...NIETS, gezien: berekening - 1, bijstand: centen(bijstand) });
  const { rustOp, versie } = await voorbereiden.inzien(IVO, aanvraag);
  const keuzes = { ...GEEN_KEUZES, motivering: 'Synthetische motivering' };
  return voorbereiden.slaOp(IVO, aanvraag, { gezien: versie, rustOp, keuzes, aanbieden: true });
}

describe('V-I40: aanvragen met een partner en toestemming geven (R-098)', () => {
  it('in het portaal: de partner staat erbij en kan antwoorden; drie keer tegelijk is één antwoord', async () => {
    const { id } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    const [nora, sam] = [await persoonVan(NORA), await persoonVan(SAM)];
    expect(await beheer.selectFrom('inkomenspartner').select(['persoon']).where('aanvraag', '=', id).execute()).toEqual(
      [{ persoon: sam }],
    );
    expect(
      await beheer
        .selectFrom('inkomensaanvraag')
        .select(['persoon', 'buiten_de_route'])
        .where('id', '=', id)
        .executeTakeFirst(),
    ).toEqual({ persoon: nora, buiten_de_route: [] });
    expect(await antwoorden(id)).toEqual([]);

    await Promise.all([1, 2, 3].map(() => toestemming.antwoord(SAM, id, 'ja')));
    expect(await antwoorden(id)).toEqual([
      { volgnummer: 4, toestemming: 'ja', herkomst: 'partner', vastgelegd_door: sam },
    ]);
    expect((await auditVan(id)).sort()).toEqual(
      [
        [nora, 'aanvragen', 'bijstand aanvragen'],
        [sam, 'toestemming geven', 'bijstand toestemming geven'],
        [sam, 'toestemming geven herhaald', 'bijstand toestemming geven'],
        [sam, 'toestemming geven herhaald', 'bijstand toestemming geven'],
      ].sort(),
    );
  });

  it('wie geen partner bij de aanvraag is, kan niet antwoorden, ook de aanvrager niet', async () => {
    const { id } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    for (const ander of [NORA, nieuweInwoner()]) {
      await expect(toestemming.antwoord(ander, id, 'ja')).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    }
    expect(await antwoorden(id)).toEqual([]);
  });

  it('op papier: wie meetekende, stemde in op de dag van de brief, en de medewerker legde dat vast', async () => {
    const { id } = await papier.neemAan(IVO, {
      bsn: NORA.bsn,
      partner: { soort: 'gegevens', bsn: SAM.bsn, toestemming: true },
      weg: 'post',
      ontvangenOp: kalenderdatum('2027-02-05'),
      leefvorm: 'met partner',
      maandinkomen: centen(250_000),
      vermogen: { getoondeGrens: centen(1_653_000), bedrag: null },
      rekeningnummer: null,
      kantoor: null,
      scan: Buffer.from('%PDF-1.7 synthetisch'),
      inzending: randomUUID(),
    });
    expect(await antwoorden(id)).toEqual([
      { volgnummer: 4, toestemming: 'ja', herkomst: 'op papier', vastgelegd_door: IVO.id },
    ]);
  });

  it('een zaak tussen de partners: over de partner staat er niets', async () => {
    const invoer = metPartner(SAM, { partner: { soort: 'zaak tussen partners' }, getoondeGrens: centen(826_500) });
    const { id } = await aanvragen.vraagAan(NORA, invoer);
    expect(await persoonVan(SAM)).toBeUndefined();
    expect(
      await beheer.selectFrom('inkomensaanvraag').select('buiten_de_route').where('id', '=', id).executeTakeFirst(),
    ).toEqual({ buiten_de_route: ['zaak tussen partners'] });
  });
});

describe('V-I40: één gezamenlijke draagkracht (R-099)', () => {
  it('de berekening komt precies zo terug en is na te rekenen; pas na de toestemming kan ze er zijn', async () => {
    const { id } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    await beoordeel(id, 3);
    expect(await rekenen.proef(IVO, id, NIETS)).toEqual({ soort: 'feiten ontbreken', feiten: ['toestemming partner'] });
    await toestemming.antwoord(SAM, id, 'ja');
    const na = await rekenen.legVast(IVO, id, { ...NIETS, gezien: 0, bijstand: centen(39_014) });
    expect(na.berekening).toMatchObject({
      regels: '2027-01-01, gehuwden, uitgave 1',
      parameters: { 'norm gehuwden': { waarde: 206_863 }, 'vermogensgrens gehuwden': { waarde: 1_653_000 } },
      draagkracht: 10_586,
      bijstand: 39_014,
    });
    if (na.berekening === null) throw new Error('geen berekening');
    expect(rekenNa(na.berekening, kalenderdatum('2027-02-08'))).toEqual(na.berekening);
    expect(await rekenen.inzien(IVO, id)).toEqual(na);
  });

  it('wie van de twee ook aanvraagt: het besluit verbruikt dezelfde periode, en tegelijk vaststellen lukt er één', async () => {
    const { id: vanNora } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    await toestemming.antwoord(SAM, vanNora, 'ja');
    const { id: vanSam } = await aanvragen.vraagAan(SAM, metPartner(NORA));
    await toestemming.antwoord(NORA, vanSam, 'ja');
    for (const id of [vanNora, vanSam]) {
      await beoordeel(id, 4);
      await biedAan(id, 39_014);
    }
    const uitkomsten = await Promise.allSettled(
      [vanNora, vanSam].map((id) => besluiten.stelVast(INES, id, { volgnummer: 1, versie: 1 })),
    );
    expect(uitkomsten.flatMap((u) => (u.status === 'rejected' ? [u.reason as unknown] : []))).toEqual([
      new DraagkrachtVeranderd(centen(0)),
    ]);

    const [nora = '', sam = ''] = [await persoonVan(NORA), await persoonVan(SAM)];
    const perioden = await beheer
      .selectFrom('draagkrachtperiode')
      .select(['persoon', 'partner', 'vanaf', 'tot_en_met'])
      .where('persoon', 'in', [nora, sam])
      .execute();
    expect(perioden).toHaveLength(1);
    expect([perioden[0]?.persoon, perioden[0]?.partner].sort()).toEqual([nora, sam].sort());
    expect(perioden[0]).toMatchObject({ vanaf: '2027-02-01', tot_en_met: '2028-01-31' });

    // Wat de een verbruikte, is voor de ander op: de tweede aanvraag krijgt nu alles vergoed.
    const gelukt = uitkomsten.findIndex((u) => u.status === 'fulfilled');
    const tweede = gelukt === 0 ? vanSam : vanNora;
    await biedAan(tweede, 49_600, 2);
    await besluiten.stelVast(INES, tweede, { volgnummer: 1, versie: 2 });
    const verbruik = await beheer
      .selectFrom('draagkrachtverbruik')
      .select('bedrag')
      .where('persoon', 'in', [nora, sam])
      .execute();
    expect(verbruik.map((v) => v.bedrag).sort()).toEqual([0, 10_586]);
  });

  it('heeft de partner daarna alleen een aanvraag, dan past die niet in de route: hetzelfde inkomen telt nooit twee keer', async () => {
    const { id } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    await toestemming.antwoord(SAM, id, 'ja');
    await beoordeel(id, 4);
    await biedAan(id, 39_014);
    await besluiten.stelVast(INES, id, { volgnummer: 1, versie: 1 });
    const alleen = metPartner(NORA, { leefvorm: 'alleen', partner: undefined, getoondeGrens: centen(826_500) });
    const { id: vanSam } = await aanvragen.vraagAan(SAM, alleen);
    expect(
      await beheer.selectFrom('inkomensaanvraag').select('buiten_de_route').where('id', '=', vanSam).executeTakeFirst(),
    ).toEqual({ buiten_de_route: ['andere draagkrachtperiode'] });
  });

  it('zegt de partner nee nadat het besluit is aangeboden, dan is er geen besluit', async () => {
    const { id } = await aanvragen.vraagAan(NORA, metPartner(SAM));
    await toestemming.antwoord(SAM, id, 'ja');
    await beoordeel(id, 4);
    await biedAan(id, 39_014);
    await toestemming.antwoord(SAM, id, 'nee');
    await expect(besluiten.stelVast(INES, id, { volgnummer: 1, versie: 1 })).rejects.toBeInstanceOf(
      InkomensstandPastNiet,
    );
    expect((await zaken.inzien(IVO, id)).buitenDeRoute).toEqual(['partner stemt niet in']);
  });
});
