import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { BuitenFeestdagentabel } from '../../kalender/domain/feestdagen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { AanvraagDoen } from './aanvragen.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import { BeschikkingVoorbereiden } from './beschikking-voorbereiden.js';
import { Besluiten } from './besluiten.js';
import { EigenAanvraagInzien } from './eigen-aanvraag.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { BeschikkingVaststellen } from './vaststellen.js';
import { BERICHT_PAST } from './vaststellen.testhulp.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// #505: lezen werkt ook als de beslistermijn niet te bepalen is, omdat de feestdagentabel het jaar niet dekt
// (ADR-0015, aanvulling 2026-12-22). Vastleggen gokt niet: zonder datum voor de inwoner blijft het een fout.
// Datums en ID's synthetisch. M-1 en A-1 zijn oud (2010); M-2 en A-2 vallen binnen de tabel.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['besluitvormer'] };
const VOORZIENING = { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' };
const WERKPLEK = 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2010 niet volledig.';
const CONCEPT = {
  motivering: 'Synthetische motivering.',
  ingangsdatum: '2027-03-01',
  einddatum: '2027-08-31',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  // Zonder bericht aan de aanbieder: deze test gaat over de termijn, niet over de BRP en de XML.
  nietViaBerichtenverkeer: true,
  redenNietViaBerichtenverkeer: 'Synthetisch: geen bericht in deze test.',
};

function opzet(nu = '2027-02-15T10:00:00.000Z') {
  const opslag = new GeheugenAanvraagopslag();
  opslag.instelling = {
    toets: 'nooit',
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
    gemeentecode: '0518',
    voorbereiderMagVaststellen: false,
  };
  const melding = (id: string, meldingsdatum: string, eersteVerstrekking: string) => ({
    id,
    zaaknummer: zaaknummerBij(id),
    meldingsdatum,
    toegewezenAan: 'C-15',
    status: 'in behandeling' as const,
    team: 'T-V1',
    eersteVerstrekking,
  });
  opslag.meldingen = [
    melding('M-1', '2010-05-03', '2010-06-01T09:00:00.000Z'),
    melding('M-2', '2027-01-11', '2027-02-01T09:00:00.000Z'),
  ];
  const aanvraag = (id: string, bij: string, datum: string) => ({
    id,
    melding: bij,
    voorziening: VOORZIENING,
    aanvraagdatum: kalenderdatum(datum),
    weg: 'post' as const,
    ontvangenOp: null,
    geregistreerdOp: '2010-06-01T10:00:00.000Z',
    geregistreerdDoor: 'C-15',
  });
  opslag.aanvragen = [aanvraag('A-1', 'M-1', '2010-06-01'), aanvraag('A-2', 'M-2', '2027-02-08')];
  for (const [m, datum] of [
    ['M-1', '2010-06-01'],
    ['M-2', '2027-02-01'],
  ] as const) {
    opslag.cliënten.set(m, 'P-1');
    opslag.verslagen.set(m, { verslag: `V-${m}`, versie: 1, verstrektOp: `${datum}T09:00:00.000Z`, onderwerpen: [] });
  }
  opslag.instemmingen.add('P-1');
  const portaal: PortaalLezer = {
    persoonMetBsn: async () => 'P-1',
    rollenBij: async () => ['cliënt'],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  let teller = 0;
  const klok = () => nu;
  const nieuwId = () => String((teller += 1));
  const nooit = (): never => {
    throw new Error('niet in deze test');
  };
  return {
    opslag,
    eigen: new EigenAanvraagInzien(portaal, opslag, klok),
    doen: new AanvraagDoen(portaal, opslag, klok, nieuwId),
    voorbereiden: new BeschikkingVoorbereiden(opslag, klok, BERICHT_PAST),
    besluiten: new Besluiten(opslag, klok),
    vaststellen: new BeschikkingVaststellen(
      opslag,
      klok,
      nieuwId,
      'proefversie',
      { bevraag: nooit },
      { maakToewijzingsbericht: nooit, leesRetourbericht: nooit },
    ),
  };
}

async function biedAan(t: ReturnType<typeof opzet>, melding: string): Promise<void> {
  await t.voorbereiden.opslaan(FATIMA, melding, CONCEPT, null);
  await t.voorbereiden.aanbieden(FATIMA, melding, { versie: 1, verslagversie: 1 });
}

describe('#505 een aanvraag met een datum buiten de feestdagentabel', () => {
  it('het portaal toont de aanvraag, met een onbekende uiterste beslisdatum', async () => {
    const { aanvraag } = await opzet().eigen.inzien(KEES, 'M-1');

    expect(aanvraag).toMatchObject({
      id: 'A-1',
      aanvraagdatum: '2010-06-01',
      beslistermijn: {
        einddatum: null,
        uitleg: 'De uiterste datum voor het besluit is voor deze aanvraag niet te berekenen.',
      },
    });
  });

  it('Besluit voorbereiden toont de aanvraag, met een onbekende uiterste beslisdatum en waarom', async () => {
    expect(await opzet().voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      aanvraag: { id: 'A-1', beslistermijn: { einddatum: null, uitleg: WERKPLEK } },
    });
  });

  it('Besluiten: één oude aanvraag laat de lijst staan, onderaan en met een onbekende datum', async () => {
    const t = opzet();
    await biedAan(t, 'M-1');
    await biedAan(t, 'M-2');

    const { besluiten } = await t.besluiten.lijst(TARA);

    expect(besluiten.map((b) => [b.aanvraag, b.uitersteDatum])).toEqual([
      ['A-2', '2027-02-22'],
      ['A-1', null],
    ]);
    expect((await t.besluiten.inzien(TARA, 'A-1')).aanvraag.beslistermijn).toEqual({
      einddatum: null,
      staatStil: false,
      uitleg: WERKPLEK,
    });
  });

  it('vaststellen van een oude aanvraag slaagt; of het binnen de beslistermijn was, is onbekend', async () => {
    const t = opzet();
    await biedAan(t, 'M-1');

    expect(await t.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 })).toMatchObject({
      stand: 'bekendgemaakt',
      dagtekening: '2027-02-15',
      uitersteDatum: null,
      binnenBeslistermijn: null,
    });
  });

  it('bekendmaken gokt geen laatste dag voor bezwaar: vanaf 18 november 2028 een fout, en er verandert niets', async () => {
    const t = opzet('2028-11-18T10:00:00.000Z');
    await biedAan(t, 'M-2');

    await expect(t.vaststellen.stelVast(TARA, 'A-2', { versie: 1, verslagversie: 1 })).rejects.toThrow(
      BuitenFeestdagentabel,
    );
    expect(t.opslag.berichten).toEqual([]);
    expect(t.opslag.meldingen[1]?.status).toBe('in behandeling');
  });
});

describe('#505 aanvragen bij een oude melding (R-016, R-025)', () => {
  it('met een verstrekt verslag is het einde van de onderzoekstermijn niet nodig: de aanvraag slaagt', async () => {
    const t = opzet();
    t.opslag.aanvragen = [];

    const { bevestiging } = await t.doen.aanvragen(KEES, 'M-1', { voorziening: VOORZIENING.id });

    expect(bevestiging.beslistermijn.einddatum).toBe('2027-03-01');
  });

  it('zonder verslag en zonder einde van de onderzoekstermijn wordt ze geweigerd, zoals het portaal toont', async () => {
    const t = opzet();
    t.opslag.aanvragen = [];
    t.opslag.meldingen = t.opslag.meldingen.map((m) => ({ ...m, eersteVerstrekking: null }));

    await expect(t.doen.aanvragen(KEES, 'M-1', { voorziening: VOORZIENING.id })).rejects.toThrow(AanvraagGeweigerd);
  });
});
