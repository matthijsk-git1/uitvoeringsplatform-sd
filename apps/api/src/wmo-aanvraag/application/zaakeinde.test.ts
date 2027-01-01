import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { inTeamwerkvoorraad, inWerkvoorraad, toonstatus } from '../../wmo-melding/domain/status.js';
import { isVerouderd } from '../../wmo-melding/domain/verslag.js';
import { AanvraagDoen } from './aanvragen.js';
import { AanvraagIntrekken } from './aanvraag-intrekken.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import { AlsnogInstemmen } from './alsnog-instemmen.js';
import { StandVeranderd } from './dossier.js';
import { EigenAanvraagInzien } from './eigen-aanvraag.js';
import {
  CONCEPT,
  FATIMA,
  fout,
  klaarVoorVaststellen,
  opzet as opzetVaststellen,
  TARA,
  vlietdorp,
} from './vaststellen.testhulp.js';
import { DOORGESTUURD_VELDEN, ZaakDoorsturen } from './zaak-doorsturen.js';
import { GESLOTEN_VELDEN, HEROPEND_VELDEN, ZaakSluiten } from './zaak-sluiten.js';
import { EINDEBRIEF_VELDEN, ZAAKEINDE_VELDEN, ZaakeindeInzien } from './zaakeinde-inzien.js';
import { DOORSTUURBEVESTIGING_VELDEN, SLUITBEVESTIGING_VELDEN } from '../domain/zaakeinde.js';

// R-091 Een melding of aanvraag doorsturen en R-092 Een zaak sluiten zonder besluit (docs/context/wmo-aanvraag/regels.md; ADR-0055). Kees (P-1)
// deed melding M-1; consulent Fatima (C-15) behandelt haar. Alles synthetisch.
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const VERSIES = { versie: 1, verslagversie: 1 };
const DOORSTUREN = { soort: 'andere gemeente', naar: 'Heuvelstad', dag: '2027-02-10', reden: 'U woont in Heuvelstad.' };
const REGEL = { actor: 'C-15', actortype: 'medewerker', objecttype: 'melding', doel: 'besluit voorbereiden' };
const op = (dag: string) => `${dag}T09:00:00.000Z`;

function opzet(dag = '2027-02-10') {
  const o = opzetVaststellen();
  o.klok.nu = op(dag);
  o.opslag.medewerkers.set('C-15', 'Fatima');
  const portaal: PortaalLezer = {
    persoonMetBsn: async () => 'P-1',
    rollenBij: async () => ['cliënt'],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  const nu = () => o.klok.nu;
  let berichten = 0;
  const nieuwId = () => `BER-${++berichten}`;
  return {
    ...o,
    doorsturen: new ZaakDoorsturen(o.opslag, nu, nieuwId),
    sluiten: new ZaakSluiten(o.opslag, nu, nieuwId),
    einde: new ZaakeindeInzien(o.opslag, nu),
    intrekken: new AanvraagIntrekken(o.opslag, nu, nieuwId),
    instemmen: new AlsnogInstemmen(portaal, o.opslag, nu),
    eigen: new EigenAanvraagInzien(portaal, o.opslag, nu),
    aanvragen: new AanvraagDoen(portaal, o.opslag, nu, nieuwId),
    /** Ook de bewaarde status, met wat er van afgeleid is. */
    zaak: (id = 'M-1') => {
      const melding = o.opslag.meldingen.find((m) => m.id === id);
      if (melding === undefined) throw new Error(`geen melding ${id}`);
      return { ...melding, gesloten: o.opslag.eindeVan(id)?.soort === 'gesloten' };
    },
  };
}

/** Kees deed alleen de melding: geen verslag en geen aanvraag. */
function alleenGemeld(dag?: string) {
  const o = opzet(dag);
  o.opslag.aanvragen = [];
  o.opslag.verslagen.clear();
  o.opslag.meldingen = o.opslag.meldingen.map((m) => ({ ...m, meldingsdatum: '2027-02-08', eersteVerstrekking: null }));
  return o;
}

/** Het verslag is verstrekt op 2027-02-01, en er is geen aanvraag. */
function zonderAanvraag(dag: string) {
  const o = opzet(dag);
  o.opslag.aanvragen = [];
  return o;
}

describe('R-091 een melding of aanvraag doorsturen', () => {
  it('GC-318: naar een andere gemeente; de zaak is dan klaar, zonder besluit', async () => {
    const o = alleenGemeld('2027-02-10');

    // 5. Een dag vóór de melding van 2027-02-08 of na 2027-02-10 kan niet, en verandert niets.
    for (const [dag, reden] of [
      ['2027-02-07', 'dag van doorsturen voor de ontvangst'],
      ['2027-02-11', 'dag van doorsturen in de toekomst'],
    ] as const) {
      const geweigerd = await fout(o.doorsturen.stuurDoor(FATIMA, 'M-1', { ...DOORSTUREN, dag }));
      expect(geweigerd).toBeInstanceOf(AanvraagGeweigerd);
      expect(geweigerd).toMatchObject({ reden });
    }
    expect(o.opslag.doorsturingen).toEqual([]);
    expect(o.regels()).toEqual(Array(2).fill({ ...REGEL, handeling: 'doorsturen geweigerd', objectId: 'M-1' }));
    o.opslag.audit = [];

    // 1. Fatima legt vast dat ze de melding doorstuurde.
    const gedaan = await o.doorsturen.stuurDoor(FATIMA, 'M-1', { ...DOORSTUREN, dag: '2027-02-08' });
    expect(gedaan).toEqual({ melding: 'M-1', doorgestuurdOp: '2027-02-08', kanaal: 'portaal' });
    expect(Object.keys(gedaan).sort()).toEqual([...DOORGESTUURD_VELDEN].sort());
    expect(o.opslag.doorsturingen).toEqual([
      {
        melding: 'M-1',
        soort: 'andere gemeente',
        naar: 'Heuvelstad',
        doorgestuurdOp: '2027-02-08',
        reden: 'U woont in Heuvelstad.',
        door: 'C-15',
        op: op('2027-02-10'),
      },
    ]);

    // 2. De melding is `afgerond`, zonder besluit en zonder bezwaar.
    expect(o.zaak()).toMatchObject({ id: 'M-1', status: 'afgerond' });
    expect(inWerkvoorraad(toonstatus(o.zaak()))).toBe(false);
    expect(o.opslag.beschikkingen).toEqual([]);

    // 3. Kees krijgt een bericht, met de dag van vastleggen als dagtekening.
    expect(o.opslag.berichten).toEqual([
      {
        id: 'BER-1',
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'doorgestuurd',
        toegankelijkOp: op('2027-02-10'),
        inhoud: expect.objectContaining({
          dagtekening: '2027-02-10',
          betreft: 'melding',
          ontvangenOp: '2027-02-08',
          naar: 'Heuvelstad',
          doorgestuurdOp: '2027-02-08',
          reden: 'U woont in Heuvelstad.',
          daarna: expect.stringContaining('Klopt dit niet'),
        }),
      },
    ]);

    // 4. Er gaat niets naar buiten, en de auditregel noemt de ontvanger niet.
    expect(o.opslag.uitgaand).toEqual([]);
    expect(new Set(o.opslag.audit.map((a) => a.gemeente))).toEqual(new Set([vlietdorp]));
    expect(o.regels()).toEqual([{ ...REGEL, handeling: 'doorsturen', objectId: 'M-1' }]);

    // 5. Een tweede keer kan niet.
    expect(await fout(o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN))).toMatchObject({ reden: 'doorgestuurd' });
    expect(o.opslag.berichten).toHaveLength(1);

    // 6. Ligt er een besluit bij een ander, dan ook niet.
    const aangeboden = opzet();
    await klaarVoorVaststellen(aangeboden);
    const geweigerd = await fout(aangeboden.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN));
    expect(geweigerd).toBeInstanceOf(StandVeranderd);
    expect(geweigerd).toMatchObject({ reden: 'besluit aangeboden' });
    expect(aangeboden.zaak().status).toBe('in behandeling');
  });

  it('met een aanvraag: daarna verandert er niets meer aan het besluit, en de cliënt kan niet nog eens aanvragen', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN);
    expect(o.opslag.berichten.at(-1)).toMatchObject({ inhoud: { betreft: 'aanvraag', ontvangenOp: '2027-02-08' } });
    for (const poging of [
      () => o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1),
      () => o.intrekken.trekIn(FATIMA, 'M-1', { dag: '2027-02-10', weg: 'balie' }),
      () => o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' }),
      () => o.sluiten.heropen(FATIMA, 'M-1'),
    ]) {
      expect(await fout(poging())).toMatchObject({ name: 'StandVeranderd', reden: 'doorgestuurd' });
    }
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'doorgestuurd' });

    const gemeld = alleenGemeld();
    await gemeld.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN);
    const aanvraag = gemeld.aanvragen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });
    expect(await fout(aanvraag)).toMatchObject({ reden: 'doorgestuurd' });
    expect(gemeld.opslag.aanvragen).toEqual([]);
  });

  it('kan nog als de toetser het besluit terugstuurde, en niet meer na het vaststellen', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES);
    await o.besluiten.stuurTerug(TARA, 'A-1', { ...VERSIES, reden: 'Hoort dit niet bij Heuvelstad?' });
    expect(await o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN)).toMatchObject({ kanaal: 'portaal' });

    const klaar = opzet();
    await klaarVoorVaststellen(klaar);
    await klaar.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(await fout(klaar.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN))).toMatchObject({
      reden: 'al bekendgemaakt',
    });
  });
});

describe('R-092 een zaak sluiten zonder besluit', () => {
  it('GC-319: geen aanvraag gedaan, en de cliënt vraagt toch aan', async () => {
    // 1. Tot en met 2027-03-15 niet, vanaf 2027-03-16 wel.
    const o = zonderAanvraag('2027-03-15');
    const geweigerd = await fout(o.sluiten.sluit(FATIMA, 'M-1', { reden: 'geen aanvraag gedaan' }));
    expect(geweigerd).toBeInstanceOf(AanvraagGeweigerd);
    expect(geweigerd).toMatchObject({ reden: 'zes weken nog niet voorbij' });
    expect(await o.einde.inzien(FATIMA, 'M-1')).toMatchObject({ geenAanvraagVanaf: '2027-03-16' });
    o.opslag.audit = [];
    o.klok.nu = op('2027-03-16');
    const gesloten = await o.sluiten.sluit(FATIMA, 'M-1', { reden: 'geen aanvraag gedaan' });
    expect(gesloten).toEqual({
      melding: 'M-1',
      geslotenOp: '2027-03-16',
      reden: 'geen aanvraag gedaan',
      kanaal: 'portaal',
    });
    expect(Object.keys(gesloten).sort()).toEqual([...GESLOTEN_VELDEN].sort());
    expect(o.regels()).toEqual([{ ...REGEL, handeling: 'zaak sluiten', objectId: 'M-1' }]);

    // 2. Laat Kees eerder weten dat hij niet verder wil, dan kan het meteen.
    const eerder = zonderAanvraag('2027-02-05');
    await eerder.sluiten.sluit(FATIMA, 'M-1', { reden: 'cliënt wil niet verder', dag: '2027-02-04', weg: 'telefoon' });
    expect(eerder.opslag.sluithandelingen).toMatchObject([
      { handeling: 'gesloten', sluiting: { latenWeten: { dag: '2027-02-04', weg: 'telefoon' } } },
    ]);

    // 3. Uit elke werkvoorraad, met dezelfde status, en een bericht dat aanvragen nog kan.
    expect(o.zaak()).toMatchObject({ status: 'in behandeling', gesloten: true });
    expect(inWerkvoorraad(toonstatus(o.zaak()))).toBe(false);
    expect(inTeamwerkvoorraad(toonstatus(o.zaak()), false)).toBe(false);
    expect(o.opslag.berichten).toMatchObject([
      {
        soort: 'zaak gesloten',
        persoon: 'P-1',
        toegankelijkOp: op('2027-03-16'),
        inhoud: { geslotenOp: '2027-03-16', daarna: expect.stringContaining('nog steeds een aanvraag doen') },
      },
    ]);

    // 4. Kees vraagt op 2027-09-13 alsnog aan: de zaak gaat open, en de beslistermijn eindigt op 2027-09-27.
    o.opslag.audit = [];
    o.klok.nu = op('2027-09-13');
    const aanvraag = await o.aanvragen.aanvragen(KEES, 'M-1', { voorziening: 'begeleiding' });
    expect(aanvraag.bevestiging.beslistermijn.einddatum).toBe('2027-09-27');
    expect(o.zaak()).toMatchObject({ status: 'in behandeling', gesloten: false });
    expect(o.opslag.sluithandelingen.at(-1)).toMatchObject({ volgnummer: 2, handeling: 'heropend', bijAanvraag: true });
    expect(o.regels()).toMatchObject([
      { actor: 'P-1', actortype: 'persoon', handeling: 'zaak heropenen', objecttype: 'melding', objectId: 'M-1' },
      { actor: 'P-1', actortype: 'persoon', handeling: 'aanvragen', objecttype: 'aanvraag' },
    ]);
    expect(isVerouderd(kalenderdatum('2027-02-01'), kalenderdatum('2027-09-13'))).toBe(true);
  });

  /** Kees heeft twee zaken met een aanvraag; M-3 is van een ander, M-4 van Kees is afgerond. */
  function tweeZaken() {
    const o = opzet('2027-02-16');
    const [m1] = o.opslag.meldingen;
    const [a1] = o.opslag.aanvragen;
    if (m1 === undefined || a1 === undefined) throw new Error('geen zaak');
    o.opslag.meldingen = [
      m1,
      { ...m1, id: 'M-2', zaaknummer: '2027-000002' },
      { ...m1, id: 'M-3', zaaknummer: '2027-000003' },
      { ...m1, id: 'M-4', zaaknummer: '2027-000004', status: 'afgerond' },
    ];
    for (const [melding, persoon] of [
      ['M-2', 'P-1'],
      ['M-3', 'P-9'],
      ['M-4', 'P-1'],
    ] as const) {
      o.opslag.cliënten.set(melding, persoon);
    }
    o.opslag.aanvragen = [a1, { ...a1, id: 'A-2', melding: 'M-2' }];
    return o;
  }

  it('GC-320: een dubbele zaak, en een vergissing herstellen', async () => {
    const o = tweeZaken();
    expect(o.opslag.meldingen.map((m) => m.id)).toEqual(['M-1', 'M-2', 'M-3', 'M-4']);
    const beslistermijn = async () => (await o.einde.inzien(FATIMA, 'M-2')).zaakkop;
    expect(await beslistermijn()).toMatchObject({ status: 'in behandeling', termijn: 'beslistermijn' });
    const ervoor = await o.eigen.inzien(KEES, 'M-2');
    expect(ervoor.aanvraag?.beslistermijn.einddatum).toBe('2027-02-22');

    // 2. M-3 van een ander, M-4 die is afgerond, M-2 zelf en een nummer dat niet bestaat: steeds hetzelfde antwoord.
    for (const andereZaak of ['2027-000003', '2027-000004', '2027-000002', '2027-999999', '', undefined]) {
      const geweigerd = await fout(o.sluiten.sluit(FATIMA, 'M-2', { reden: 'dubbel', andereZaak }));
      expect(geweigerd).toMatchObject({ name: 'AanvraagGeweigerd', reden: 'andere zaak niet gevonden' });
    }
    // 5. Er is een aanvraag.
    for (const reden of ['cliënt wil niet verder', 'geen aanvraag gedaan']) {
      expect(await fout(o.sluiten.sluit(FATIMA, 'M-2', { reden, dag: '2027-02-16', weg: 'balie' }))).toMatchObject({
        reden: 'er is een aanvraag',
      });
    }
    expect(o.opslag.sluithandelingen).toEqual([]);

    // 1. Met het nummer van M-1 wel.
    await o.sluiten.sluit(FATIMA, 'M-2', { reden: 'dubbel', andereZaak: ' 2027-000001 ' });
    expect(o.opslag.berichten).toMatchObject([
      { melding: 'M-2', inhoud: { reden: expect.stringContaining('2027-000001') } },
    ]);
    expect(await beslistermijn()).toMatchObject({ status: 'gesloten', termijnstatus: null, resterendeDagen: null });
    // De zaak die doorloopt, kan niet op haar beurt dicht als dubbel van de gesloten zaak.
    expect(await fout(o.sluiten.sluit(FATIMA, 'M-1', { reden: 'dubbel', andereZaak: '2027-000002' }))).toMatchObject({
      reden: 'andere zaak niet gevonden',
    });

    // 3. Op 2027-02-16 weer open, met dezelfde beslistermijn.
    o.opslag.audit = [];
    const heropend = await o.sluiten.heropen(FATIMA, 'M-2');
    expect(heropend).toEqual({ melding: 'M-2', heropendOp: '2027-02-16' });
    expect(Object.keys(heropend).sort()).toEqual([...HEROPEND_VELDEN].sort());
    expect(o.regels()).toEqual([{ ...REGEL, handeling: 'zaak heropenen', objectId: 'M-2' }]);
    expect((await o.eigen.inzien(KEES, 'M-2')).aanvraag?.beslistermijn.einddatum).toBe('2027-02-22');
    expect(await beslistermijn()).toMatchObject({ status: 'in behandeling', termijn: 'beslistermijn' });

    // 4. Allebei in de zaak, met wie en wanneer.
    const { verloop } = await o.einde.inzien(FATIMA, 'M-2');
    expect(verloop).toEqual([
      {
        handeling: 'gesloten',
        dag: '2027-02-16',
        door: 'Fatima',
        reden: 'dubbel',
        latenWeten: null,
        andereZaak: '2027-000001',
        kanaal: 'portaal',
        bijAanvraag: false,
      },
      {
        handeling: 'heropend',
        dag: '2027-02-16',
        door: 'Fatima',
        reden: null,
        latenWeten: null,
        andereZaak: null,
        kanaal: null,
        bijAanvraag: false,
      },
    ]);
    // Het sluiten kan daarna opnieuw.
    await o.sluiten.sluit(FATIMA, 'M-2', { reden: 'dubbel', andereZaak: '2027-000001' });
    expect(o.opslag.sluithandelingen.map((h) => h.volgnummer)).toEqual([1, 2, 3]);
  });

  it('houdt een ander de zaak vast die doorloopt, dan is het antwoord "bezet", met een auditregel', async () => {
    const o = tweeZaken();
    o.opslag.bezet.add('M-1');
    const geweigerd = await fout(o.sluiten.sluit(FATIMA, 'M-2', { reden: 'dubbel', andereZaak: '2027-000001' }));
    expect(geweigerd).toBeInstanceOf(MeldingBezet);
    expect(o.audit()).toEqual(['C-15: zaak sluiten bezet melding M-2 (besluit voorbereiden)']);
  });

  it('GC-321: de cliënt is overleden; het besluit gaat van de lijst, en er gaat niets uit', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.klok.nu = op('2027-02-17');
    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([{ aanvraag: 'A-1' }]);
    const eerder = o.opslag.berichten.length;

    // 1. Fatima sluit de zaak; Tara kan niet meer vaststellen.
    expect(await o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' })).toEqual({
      melding: 'M-1',
      geslotenOp: '2027-02-17',
      reden: 'overleden',
      kanaal: null,
    });
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
    expect(await fout(o.vaststellen.stelVast(TARA, 'A-1', VERSIES))).toMatchObject({ reden: 'zaak gesloten' });

    // 2. Geen bericht en geen brief.
    expect(o.opslag.berichten).toHaveLength(eerder);
    expect(await fout(o.einde.openBrief(FATIMA, 'M-1'))).toMatchObject({ reden: 'niet in deze stand' });
    expect((await o.einde.inzien(FATIMA, 'M-1')).verloop).toMatchObject([{ reden: 'overleden', kanaal: null }]);

    // 3. Alleen een besluit geeft een categorie; er is er geen.
    expect(o.opslag.beschikkingen).toEqual([]);
  });

  it('op een gesloten zaak gaat geen enkele handeling aan het besluit door, tot ze weer opengaat', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES);
    await o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' });
    o.opslag.instemmingen.clear();
    o.opslag.audit = [];
    for (const poging of [
      () => o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1),
      () => o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES),
      () => o.besluiten.keurGoed(TARA, 'A-1', VERSIES),
      () => o.vaststellen.stelVast(TARA, 'A-1', VERSIES),
      () => o.aanvullen.vraag(FATIMA, 'M-1', { stukken: ['een offerte'], uiterlijk: '2027-02-24' }),
      () => o.instemmen.stemIn(KEES, 'M-1'),
      () => o.intrekken.trekIn(FATIMA, 'M-1', { dag: '2027-02-10', weg: 'balie' }),
      () => o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN),
      () => o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' }),
    ]) {
      const geweigerd = await fout(poging());
      expect(geweigerd).toBeInstanceOf(StandVeranderd);
      expect(geweigerd).toMatchObject({ reden: 'zaak gesloten' });
    }
    expect(o.regels()).toHaveLength(9);
    expect(o.regels().every((r) => r.handeling.endsWith(' geweigerd'))).toBe(true);
    expect(await o.eigen.inzien(KEES, 'M-1')).toMatchObject({
      kanNogInstemmen: false,
      einde: { soort: 'gesloten' },
    });
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'gesloten' });

    await o.sluiten.heropen(FATIMA, 'M-1');
    // Het besluit ligt weer waar het lag.
    expect((await o.besluiten.lijst(TARA)).besluiten).toMatchObject([{ aanvraag: 'A-1' }]);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'wacht op toets' });
  });

  it('een zaak die open is, is niet te heropenen; na het vaststellen of intrekken is ze niet te sluiten', async () => {
    const o = opzet();
    expect(await fout(o.sluiten.heropen(FATIMA, 'M-1'))).toMatchObject({ reden: 'zaak niet gesloten' });
    await o.intrekken.trekIn(FATIMA, 'M-1', { dag: '2027-02-10', weg: 'balie' });
    expect(await fout(o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' }))).toMatchObject({ reden: 'ingetrokken' });

    const vast = opzet();
    await klaarVoorVaststellen(vast);
    vast.opslag.instemmingen.clear();
    await vast.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(await fout(vast.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' }))).toMatchObject({
      reden: 'al vastgesteld',
    });
  });
});

describe('de brief en het scherm bij het einde van een zaak', () => {
  it('zonder instemming met het portaal is er een brief, met de dagtekening van het vastleggen', async () => {
    const o = alleenGemeld();
    o.opslag.instemmingen.clear();
    expect(await o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN)).toMatchObject({ kanaal: 'post' });
    expect(o.opslag.berichten).toEqual([]);
    o.opslag.audit = [];
    o.klok.nu = op('2027-02-12');
    const brief = await o.einde.openBrief(FATIMA, 'M-1');
    expect(brief).toMatchObject({
      zaaknummer: '2027-000001',
      aan: 'Kees de Hoop',
      doorsturing: { dagtekening: '2027-02-10', naar: 'Heuvelstad' },
      sluiting: null,
    });
    expect(Object.keys(brief).sort()).toEqual([...EINDEBRIEF_VELDEN].sort());
    expect(Object.keys(brief.doorsturing ?? {}).sort()).toEqual([...DOORSTUURBEVESTIGING_VELDEN].sort());
    expect(o.regels()).toEqual([{ ...REGEL, handeling: 'brief openen', objectId: 'M-1' }]);

    const dicht = zonderAanvraag('2027-03-16');
    dicht.opslag.instemmingen.clear();
    await dicht.sluiten.sluit(FATIMA, 'M-1', { reden: 'geen aanvraag gedaan' });
    const sluitbrief = await dicht.einde.openBrief(FATIMA, 'M-1');
    expect(sluitbrief).toMatchObject({ doorsturing: null, sluiting: { geslotenOp: '2027-03-16' } });
    expect(Object.keys(sluitbrief.sluiting ?? {}).sort()).toEqual([...SLUITBEVESTIGING_VELDEN].sort());
    // Weer open: dan is er geen brief meer te sturen.
    await dicht.sluiten.heropen(FATIMA, 'M-1');
    expect(await fout(dicht.einde.openBrief(FATIMA, 'M-1'))).toMatchObject({ reden: 'niet in deze stand' });
  });

  it('wie een bericht in het portaal kreeg, krijgt geen brief', async () => {
    const o = alleenGemeld();
    await o.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN);
    expect(await fout(o.einde.openBrief(FATIMA, 'M-1'))).toMatchObject({ reden: 'niet in deze stand' });
  });

  it('het scherm zegt wat kan en waarom iets niet kan, met vaste velden', async () => {
    const o = opzet();
    const open = await o.einde.inzien(FATIMA, 'M-1');
    expect(open).toMatchObject({
      betreft: 'aanvraag',
      ontvangenOp: '2027-02-08',
      doorsturing: null,
      verloop: [],
      doorsturenKanNiet: null,
      sluitenKanNiet: null,
      heropenenKan: false,
      sluitredenen: ['dubbel', 'overleden'],
      geenAanvraagVanaf: null,
    });
    expect(Object.keys(open).sort()).toEqual([...ZAAKEINDE_VELDEN.antwoord].sort());
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES);
    expect(await o.einde.inzien(FATIMA, 'M-1')).toMatchObject({
      doorsturenKanNiet: 'besluit aangeboden',
      sluitenKanNiet: null,
    });
    await o.sluiten.sluit(FATIMA, 'M-1', { reden: 'overleden' });
    const dicht = await o.einde.inzien(FATIMA, 'M-1');
    expect(dicht).toMatchObject({ sluitenKanNiet: 'zaak gesloten', heropenenKan: true, sluitredenen: [] });
    expect(Object.keys(dicht.verloop[0] ?? {}).sort()).toEqual([...ZAAKEINDE_VELDEN.verloop].sort());

    const gemeld = alleenGemeld();
    expect(await gemeld.einde.inzien(FATIMA, 'M-1')).toMatchObject({
      betreft: 'melding',
      sluitredenen: ['cliënt wil niet verder', 'geen aanvraag gedaan', 'dubbel', 'overleden'],
      geenAanvraagVanaf: null,
    });
    await gemeld.doorsturen.stuurDoor(FATIMA, 'M-1', DOORSTUREN);
    const { doorsturing } = await gemeld.einde.inzien(FATIMA, 'M-1');
    expect(doorsturing).toMatchObject({
      naar: 'Heuvelstad',
      door: 'Fatima',
      vastgelegdOp: '2027-02-10',
      kanaal: 'portaal',
    });
    expect(Object.keys(doorsturing ?? {}).sort()).toEqual([...ZAAKEINDE_VELDEN.doorsturing].sort());
  });

  it.each([
    ['een andere consulent', { ...FATIMA, id: 'C-16' }, 'M-1'],
    ['de besluitvormer', TARA, 'M-1'],
    ['een melding die er niet is', FATIMA, 'M-9'],
  ])('%s krijgt niets te zien of te doen, met een auditregel per poging', async (_wie, medewerker, melding) => {
    const o = opzet();
    for (const poging of [
      () => o.einde.inzien(medewerker, melding),
      () => o.einde.openBrief(medewerker, melding),
      () => o.doorsturen.stuurDoor(medewerker, melding, DOORSTUREN),
      () => o.sluiten.sluit(medewerker, melding, { reden: 'overleden' }),
      () => o.sluiten.heropen(medewerker, melding),
    ]) {
      expect(await fout(poging())).toBeInstanceOf(MeldingNietGevonden);
    }
    expect(o.regels().map((r) => [r.actor, r.handeling, r.objectId])).toEqual(
      ['raadplegen', 'brief openen', 'doorsturen', 'zaak sluiten', 'zaak heropenen'].map((h) => [
        medewerker.id,
        `${h} geweigerd`,
        melding,
      ]),
    );
    expect(o.opslag.doorsturingen).toEqual([]);
    expect(o.opslag.sluithandelingen).toEqual([]);
  });
});
