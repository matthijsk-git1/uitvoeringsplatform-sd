import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { BsnBestaatAl, type NieuwePersoon } from '../../personen/application/personenopslag.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { GevraagdProduct, Verzoekbericht } from '../domain/verzoek.js';
import type { NieuweJeugdbetrokkenheid } from './jeugdopslag.js';
import {
  type NieuwVerzoek,
  type NieuweZaakNaVerwijzing,
  type Verwerkopslag,
  VerzoekenVerwerken,
} from './verzoeken-verwerken.js';

// R-110 en R-111: van een goedgekeurd verzoek zaken maken (GC-350 punt 2, 4, 7 en 8; GC-351 punt 4).

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const KIND = { voornamen: 'Kai', geboortedatum: '2018-05-01' } as BrpPersoon;
const PRODUCT: GevraagdProduct = {
  referentie: 'DB-77',
  categorie: '45',
  code: 'VJ45',
  ingangsdatum: kalenderdatum('2027-02-08'),
  einddatum: null,
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  budget: null,
  verwijzer: { type: 'huisarts', naam: 'Huisarts Proef', code: null },
  commentaar: 'Synthetische toelichting',
};
const VERZOEK: Verzoekbericht = {
  afzender: '00000001',
  ontvanger: '0518',
  identificatie: '77',
  dagtekening: '2027-02-02',
  kind: { bsn: TESTBSN_B, geboortedatum: '2018-05-01' },
  gezagsdragerBekend: false,
  producten: [PRODUCT],
};

let verzoek: Verzoekbericht;
let team: string | undefined;
let brp: () => Promise<BrpPersoon | undefined>;
let botsing: boolean;
let personen: NieuwePersoon[];
let zaken: NieuweZaakNaVerwijzing[];
let betrokkenen: NieuweJeugdbetrokkenheid[];
let verzoeken: NieuwVerzoek[];
let audit: AuditRegel[];
let teller = 0;

const opslag = {
  personen: {
    metBsn: async (bsn: string) => personen.filter((p) => p.bsn === bsn),
    voegHerkomstToe: async () => {},
    voegToe: async (p: NieuwePersoon) => {
      if (botsing) {
        botsing = false;
        throw new BsnBestaatAl();
      }
      personen.push(p);
    },
  } as unknown as Verwerkopslag['personen'],
  jeugdteam: async () => team,
  voegBetrokkenheidToe: async (b: NieuweJeugdbetrokkenheid) => void betrokkenen.push(b),
  schrijfAudit: async (regel: AuditRegel) => void audit.push(regel),
  vergrendelBericht: async () => {},
  isVerwerkt: async (bericht: string) => verzoeken.some((v) => v.bericht === bericht),
  aanbiederMet: async (agb: string) => (agb === '00000001' ? 'de-brug' : undefined),
  voegZaakToe: async (zaak: NieuweZaakNaVerwijzing) => void zaken.push(zaak),
  voegVerzoekToe: async (v: NieuwVerzoek) => void verzoeken.push(v),
} satisfies Verwerkopslag;

const verwerken = () =>
  new VerzoekenVerwerken(
    {
      // Altijd hetzelfde bericht, ook als het al is verwerkt: zo ziet de test dat het slot telt.
      teVerwerken: async () => [{ id: 'JO-1', inhoud: '<xml/>', ontvangenOp: '2027-02-03T23:30:00.000Z' }],
      binnen: async (_, werk) => werk(opslag),
    },
    { leesVerzoekbericht: () => verzoek },
    { bevraag: () => brp() },
    () => '2027-02-05T09:00:00+01:00',
    () => String((teller += 1)),
  );

beforeEach(() => {
  verzoek = VERZOEK;
  team = 'jeugd';
  brp = async () => KIND;
  botsing = false;
  personen = [];
  zaken = [];
  betrokkenen = [];
  verzoeken = [];
  audit = [];
});

describe('van een verzoek een zaak maken (R-110, R-111)', () => {
  it('maakt één zaak bij het Jeugdteam, met de dag van ontvangst in Nederlandse tijd en alleen een jeugdige', async () => {
    expect(await verwerken().ronde(VLIETDORP)).toEqual({ zaken: 1, zonderZaak: 0, mislukt: [] });
    expect(zaken).toEqual([
      {
        id: expect.any(String),
        team: 'jeugd',
        ontvangenOp: '2027-02-03T23:30:00.000Z',
        datumVanOntvangst: '2027-02-04',
        voorziening: 'jeugdhulp-ambulant',
      },
    ]);
    expect(betrokkenen.map((b) => [b.aanvraag, b.rol, b.persoon])).toEqual([
      [zaken[0]?.id, 'jeugdige', personen[0]?.id],
    ]);
    expect(verzoeken).toEqual([
      expect.objectContaining({
        bericht: 'JO-1',
        volgnummer: 1,
        uitkomst: { aanvraag: zaken[0]?.id },
        aanbieder: 'de-brug',
        gezagsdragerBekend: false,
        product: PRODUCT,
      }),
    ]);
  });

  it('schrijft een auditregel op de zaak, van een systeemactor en zonder BSN', async () => {
    await verwerken().ronde(VLIETDORP);
    expect(audit.at(-1)).toEqual({
      actor: 'verzoeken verwerken',
      actortype: 'systeem',
      handeling: 'zaak maken uit verzoek',
      objecttype: 'jeugdaanvraag',
      objectId: zaken[0]?.id,
      doel: 'verzoek om jeugdhulp ontvangen',
    });
    expect(JSON.stringify(audit)).not.toContain(TESTBSN_B);
  });

  it('maakt per product een eigen zaak; wat de gemeente niet kent, heet andere jeugdhulp', async () => {
    verzoek = { ...VERZOEK, producten: [PRODUCT, { ...PRODUCT, referentie: 'DB-78', categorie: '54', code: '54001' }] };
    expect(await verwerken().ronde(VLIETDORP)).toMatchObject({ zaken: 2 });
    expect(zaken.map((z) => z.voorziening)).toEqual(['jeugdhulp-ambulant', 'jeugdhulp-overig']);
    expect(verzoeken.map((v) => v.volgnummer)).toEqual([1, 2]);
    expect(personen).toHaveLength(1);
  });

  it('doet een bericht dat al is verwerkt niet nog eens', async () => {
    await verwerken().ronde(VLIETDORP);
    expect(await verwerken().ronde(VLIETDORP)).toEqual({ zaken: 0, zonderZaak: 0, mislukt: [] });
    expect(zaken).toHaveLength(1);
  });

  it('laat het bericht liggen als de BRP zwijgt, en houdt daarna de dag van ontvangst', async () => {
    brp = async () => Promise.reject(new Error('BRP stil'));
    expect(await verwerken().ronde(VLIETDORP)).toMatchObject({ zaken: 0, mislukt: [{ bericht: 'JO-1' }] });
    expect([verzoeken, audit]).toEqual([[], []]);
    brp = async () => KIND;
    await verwerken().ronde(VLIETDORP);
    expect(zaken[0]?.datumVanOntvangst).toBe('2027-02-04');
  });

  it('probeert het opnieuw als een ander tegelijk dezelfde persoon aanmaakte', async () => {
    botsing = true;
    expect(await verwerken().ronde(VLIETDORP)).toMatchObject({ zaken: 1, mislukt: [] });
  });

  it.each([
    ['de BRP het kind niet kent', 'kind onbekend', () => (brp = async () => undefined)],
    [
      'er een andere geboortedatum bij het BSN hoort',
      'kind onbekend',
      () => (brp = async () => ({ ...KIND, geboortedatum: '2017-01-01' })),
    ],
    [
      'het BSN niet kan bestaan',
      'kind onbekend',
      () => (verzoek = { ...VERZOEK, kind: { ...VERZOEK.kind, bsn: `${TESTBSN_A.slice(0, 8)}x` } }),
    ],
    ['de gemeente geen Jeugdteam heeft', 'geen jeugdteam', () => (team = undefined)],
  ])('maakt geen zaak als %s, en zegt waarom', async (_, reden, zet) => {
    zet();
    expect(await verwerken().ronde(VLIETDORP)).toEqual({ zaken: 0, zonderZaak: 1, mislukt: [] });
    expect([zaken, personen, betrokkenen]).toEqual([[], [], []]);
    expect(verzoeken.map((v) => v.uitkomst)).toEqual([{ reden }]);
    expect(audit).toEqual([
      expect.objectContaining({
        handeling: 'verzoek zonder zaak',
        objecttype: 'jeugdontvangenbericht',
        objectId: 'JO-1',
      }),
    ]);
  });
});
