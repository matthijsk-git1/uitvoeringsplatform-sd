import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { OngeldigBericht } from '../../berichtenverkeer/application/berichtenformaat.js';
import type { Berichtenformaat } from './berichtenformaat.js';
import { BeschikkingGeweigerd } from './dossier.js';
import { GeheugenAanvraagopslag } from './geheugen-aanvraagopslag.testhulp.js';
import { OPNIEUW_VERSTUURD_VELDEN, OpnieuwVersturenKanNiet, ToewijzingOpnieuwVersturen } from './opnieuw-versturen.js';

// Concept-cases GC-168 en GC-169 (docs/context/wmo-aanvraag/golden-cases/): opnieuw versturen (R-033). Gemeente
// Vlietdorp; ID's synthetisch [A]. M-1 is van Kees (P-1), toegewezen aan C-15 (Fatima) en afgerond: de beschikking is
// op 2027-02-15 om 11:00 bekendgemaakt. Toewijzing TW-1 heeft toewijzingsnummer 7; bericht UB-1 (identificatie 41) is
// op 2027-02-16 afgekeurd, en er is een open taak TAAK-1 `retourbericht`. Fatima verstuurt opnieuw op 2027-02-17.
// Het formaat is hier nagebootst (JSON); de echte XML tegen de XSD toetst de integratietest.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const FATIMA = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const DAAN = { id: 'C-16', gemeente: vlietdorp, rollen: ['consulent'] };
const TARA = { id: 'T-1', gemeente: vlietdorp, rollen: ['teamleider', 'toetser', 'besluitvormer'] };
const BEKENDGEMAAKT = '2027-02-15T10:00:00.000Z';
/** 2027-02-17 om 09:30 Nederlandse tijd. */
const OPNIEUW = '2027-02-17T08:30:00.000Z';

const KEES_IN_DE_BRP: BrpPersoon = {
  voornamen: 'Kees',
  achternaam: 'de Hoop',
  voorvoegsel: 'de',
  geslachtsnaam: 'Hoop',
  geslacht: 'man',
  geboortedatum: '1967-04-19',
  straat: 'Groenewegje',
  huisnummer: '135',
  huisnummerGetal: 135,
  postcode: '2515LR',
  woonplaats: "'s-Gravenhage",
};

function opzet() {
  const opslag = new GeheugenAanvraagopslag();
  opslag.bsns.set('P-1', TESTBSN_A);
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2027-01-11',
      toegewezenAan: 'C-15',
      status: 'afgerond',
      team: 'T-V1',
      eersteVerstrekking: '2027-02-01T09:00:00.000Z',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.toewijzingen = [
    {
      id: 'TW-1',
      aanvraag: 'A-1',
      melding: 'M-1',
      toewijzingsnummer: 7,
      aanbieder: 'aanbieder-vlietdorp',
      categorie: '01',
      code: 'VH01',
      toegewezenOp: BEKENDGEMAAKT,
      ingangsdatum: kalenderdatum('2027-03-01'),
      einddatum: kalenderdatum('2027-08-31'),
      omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
      redenNietViaBerichtenverkeer: null,
    },
  ];
  opslag.uitgaand = [
    {
      id: 'UB-1',
      toewijzing: 'TW-1',
      soort: 'WMO301',
      identificatie: '41',
      dagtekening: kalenderdatum('2027-02-15'),
      aanleiding: 'bekendmaking',
      inhoud: 'eerste bericht',
      gemaaktOp: BEKENDGEMAAKT,
    },
  ];
  opslag.laatsteBerichtidentificatie = 41;
  opslag.retouren.set('UB-1', 'afgekeurd');
  opslag.retourtaken = [{ id: 'TAAK-1', melding: 'M-1', uitgaandBericht: 'UB-1' }];
  const formaat = {
    weiger: false as boolean,
    gemaakt: [] as Toewijzingsbericht[],
    maakToewijzingsbericht(bericht: Toewijzingsbericht): string {
      if (this.weiger) throw new OngeldigBericht('toewijzingsbericht', [{ element: 'Straatnaam', fout: 'te lang' }]);
      this.gemaakt.push(bericht);
      return JSON.stringify(bericht);
    },
    leesRetourbericht(): never {
      throw new Error('niet in deze test');
    },
  } satisfies Berichtenformaat & { weiger: boolean; gemaakt: Toewijzingsbericht[] };
  const brp: { personen: Record<string, BrpPersoon>; bevraagd: number } = {
    personen: { [TESTBSN_A]: KEES_IN_DE_BRP },
    bevraagd: 0,
  };
  let teller = 1;
  return {
    opslag,
    formaat,
    brp,
    opnieuw: new ToewijzingOpnieuwVersturen(
      opslag,
      () => OPNIEUW,
      () => `UB-${++teller}`,
      {
        bevraag: async (_gemeente, bsn) => {
          brp.bevraagd += 1;
          return brp.personen[bsn];
        },
      },
      formaat,
    ),
    audit: () =>
      opslag.audit.map(
        (a) => `${a.regel.actor}: ${a.regel.handeling} ${a.regel.objecttype} ${a.regel.objectId} (${a.regel.doel})`,
      ),
  };
}

const fout = async (belofte: Promise<unknown>): Promise<unknown> =>
  belofte.then(
    () => undefined,
    (f: unknown) => f,
  );

describe('R-033 opnieuw versturen', () => {
  it('GC-168: een nieuw bericht met een andere identificatie en hetzelfde toewijzingsnummer; de taak is afgehandeld; één auditregel', async () => {
    const o = opzet();

    const antwoord = await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1');

    expect(antwoord).toEqual({ taak: 'TAAK-1', status: 'afgehandeld', opnieuwVerstuurd: true });
    expect(Object.keys(antwoord).sort()).toEqual([...OPNIEUW_VERSTUURD_VELDEN].sort());
    // 1. UB-2: een andere identificatie, dezelfde toewijzing, de dagtekening van vandaag.
    expect(o.opslag.uitgaand).toHaveLength(2);
    expect(o.opslag.uitgaand[0]).toMatchObject({ id: 'UB-1', toewijzing: 'TW-1', identificatie: '41' });
    expect(o.opslag.uitgaand[1]).toMatchObject({
      id: 'UB-2',
      toewijzing: 'TW-1',
      soort: 'WMO301',
      identificatie: '42',
      dagtekening: '2027-02-17',
      aanleiding: 'opnieuw versturen',
      gemaaktOp: OPNIEUW,
    });
    // Hetzelfde toewijzingsnummer (IV066); de toewijzingsdatum en -tijd blijven het tijdstip van bekendmaken.
    expect(o.formaat.gemaakt).toHaveLength(1);
    expect(o.formaat.gemaakt[0]).toMatchObject({
      afzender: '0518',
      ontvanger: '00000001',
      identificatie: '42',
      dagtekening: '2027-02-17',
      client: { bsn: TESTBSN_A, naam: { geslachtsnaam: 'Hoop', voorvoegsel: 'de', voornamen: 'Kees' } },
      product: {
        toewijzingsnummer: 7,
        categorie: '01',
        code: 'VH01',
        toewijzingsdatum: '2027-02-15',
        toewijzingstijd: '11:00:00',
        ingangsdatum: '2027-03-01',
        einddatum: '2027-08-31',
      },
    });
    expect(o.opslag.toewijzingen).toHaveLength(1);
    // 2. De taak is afgehandeld, door Fatima.
    expect(o.opslag.taakafhandelingen).toEqual([{ taak: 'TAAK-1', door: 'C-15', tijdstip: OPNIEUW }]);
    // 3. Precies één auditregel.
    expect(o.opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'opnieuw versturen',
        objecttype: 'toewijzing',
        objectId: 'TW-1',
        doel: 'besluit voorbereiden',
      },
    ]);
  });

  it('na uitblijven (geen retourbericht) gaat het net zo', async () => {
    const o = opzet();
    o.opslag.retouren.clear();

    expect((await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')).opnieuwVerstuurd).toBe(true);
    expect(o.opslag.uitgaand).toHaveLength(2);
  });

  it('GC-169: twee keer tegelijk: één nieuw bericht, de ander 409 met een auditregel; nog steeds één toewijzingsnummer', async () => {
    const o = opzet();

    const uitkomsten = await Promise.all([
      fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')),
      fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')),
    ]);

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    const geweigerd = uitkomsten.find((u) => u !== undefined);
    expect(geweigerd).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect((geweigerd as OpnieuwVersturenKanNiet).reden).toBe('taak al afgehandeld');
    expect(o.opslag.uitgaand).toHaveLength(2);
    expect(o.opslag.taakafhandelingen).toHaveLength(1);
    // 1. Precies één nieuw bericht.
    expect(o.opslag.uitgaand.map((u) => u.id)).toEqual(['UB-1', 'UB-2']);
    // 3. De toewijzing heeft nog steeds één toewijzingsnummer.
    expect(o.opslag.toewijzingen).toMatchObject([{ id: 'TW-1', toewijzingsnummer: 7 }]);
    // 2. Het andere verzoek laat een auditregel van de weigering achter.
    expect(o.opslag.audit.map((a) => a.regel)).toContainEqual({
      actor: 'C-15',
      actortype: 'medewerker',
      handeling: 'opnieuw versturen geweigerd',
      objecttype: 'toewijzing',
      objectId: 'TW-1',
      doel: 'besluit voorbereiden',
    });
    expect(o.audit().sort()).toEqual([
      'C-15: opnieuw versturen geweigerd toewijzing TW-1 (besluit voorbereiden)',
      'C-15: opnieuw versturen toewijzing TW-1 (besluit voorbereiden)',
    ]);
  });

  it('er is al een later bericht van de toewijzing: 409, geen derde bericht (OP080)', async () => {
    const o = opzet();
    o.opslag.uitgaand.push({
      ...o.opslag.uitgaand[0]!,
      id: 'UB-9',
      identificatie: '90',
      aanleiding: 'opnieuw versturen',
    });

    const geweigerd = await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1'));

    expect(geweigerd).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect((geweigerd as OpnieuwVersturenKanNiet).reden).toBe('al een bericht onderweg');
    expect(o.opslag.uitgaand).toHaveLength(2);
    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.audit()).toEqual(['C-15: opnieuw versturen geweigerd toewijzing TW-1 (besluit voorbereiden)']);
  });

  it('de aanbieder keurde intussen toch goed: de taak is afgehandeld zonder nieuw bericht, en de BRP is niet bevraagd', async () => {
    const o = opzet();
    o.opslag.retouren.set('UB-1', 'goedgekeurd');

    expect(await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')).toEqual({
      taak: 'TAAK-1',
      status: 'afgehandeld',
      opnieuwVerstuurd: false,
    });
    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.brp.bevraagd).toBe(0);
    expect(o.opslag.taakafhandelingen).toHaveLength(1);
    expect(o.audit()).toEqual(['C-15: taak afhandelen taak TAAK-1 (besluit voorbereiden)']);
  });

  it('een andere consulent, een teamleider en een onbekende melding: niet gevonden, met een auditregel; niets verandert', async () => {
    const o = opzet();

    expect(await fout(o.opnieuw.verstuurOpnieuw(DAAN, 'M-1', 'TAAK-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.opnieuw.verstuurOpnieuw(TARA, 'M-1', 'TAAK-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-404', 'TAAK-1'))).toBeInstanceOf(MeldingNietGevonden);

    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.brp.bevraagd).toBe(0);
    expect(o.audit()).toEqual([
      'C-16: opnieuw versturen geweigerd melding M-1 (besluit voorbereiden)',
      'T-1: opnieuw versturen geweigerd melding M-1 (besluit voorbereiden)',
      'C-15: opnieuw versturen geweigerd melding M-404 (besluit voorbereiden)',
    ]);
  });

  it('een onbekende taak, of een taak van een andere melding: niet gevonden, met een auditregel', async () => {
    const o = opzet();
    o.opslag.retourtaken.push({ id: 'TAAK-2', melding: 'M-2', uitgaandBericht: 'UB-1' });

    expect(await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-404'))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-2'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.audit()).toEqual([
      'C-15: opnieuw versturen geweigerd melding M-1 (besluit voorbereiden)',
      'C-15: opnieuw versturen geweigerd melding M-1 (besluit voorbereiden)',
    ]);
  });

  it('de cliënt heeft geen BSN, de BRP kent hem niet, of de gemeente is niet ingesteld: 422, de taak blijft open', async () => {
    const zonderBsn = opzet();
    zonderBsn.opslag.bsns.clear();
    const nietInBrp = opzet();
    nietInBrp.brp.personen = {};
    const nietIngesteld = opzet();
    nietIngesteld.opslag.agbCodes.clear();

    for (const [o, reden] of [
      [zonderBsn, 'cliënt zonder BSN'],
      [nietInBrp, 'cliënt niet in de BRP'],
      [nietIngesteld, 'gemeente niet ingesteld'],
    ] as const) {
      const geweigerd = await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1'));
      expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
      expect((geweigerd as BeschikkingGeweigerd).reden).toBe(reden);
      expect(o.opslag.uitgaand).toHaveLength(1);
      expect(o.opslag.taakafhandelingen).toEqual([]);
      expect(o.audit()).toEqual(['C-15: opnieuw versturen geweigerd toewijzing TW-1 (besluit voorbereiden)']);
    }
  });

  it('een bericht dat niet geldig is tegen de XSD: 422 met een auditregel; de taak blijft open (AUD-024)', async () => {
    const o = opzet();
    o.formaat.weiger = true;

    const geweigerd = await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1'));

    expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
    expect(geweigerd).toMatchObject({ reden: 'bericht niet geldig' });
    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.audit()).toEqual(['C-15: opnieuw versturen geweigerd toewijzing TW-1 (besluit voorbereiden)']);
  });

  it('een bezette melding: MeldingBezet met de auditregel `... bezet`, niets geschreven (ADR-0033)', async () => {
    const o = opzet();
    o.opslag.bezet.add('M-1');

    expect(await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1'))).toBeInstanceOf(MeldingBezet);
    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.audit()).toEqual(['C-15: opnieuw versturen bezet melding M-1 (besluit voorbereiden)']);
  });
});

describe('R-033 een taak retourbericht afhandelen zonder opnieuw te versturen (ADR-0038, aanvulling 2026-12-20)', () => {
  const REDEN = 'Synthetische reden: de zorg is anders geregeld.';

  it('met een reden: de taak is afgehandeld met de reden erbij, geen nieuw bericht, één auditregel zonder de reden', async () => {
    const o = opzet();

    const antwoord = await o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', { reden: `  ${REDEN} ` });

    expect(antwoord).toEqual({ taak: 'TAAK-1', status: 'afgehandeld', opnieuwVerstuurd: false });
    expect(Object.keys(antwoord).sort()).toEqual([...OPNIEUW_VERSTUURD_VELDEN].sort());
    expect(o.opslag.taakafhandelingen).toEqual([{ taak: 'TAAK-1', door: 'C-15', tijdstip: OPNIEUW, reden: REDEN }]);
    expect(o.opslag.uitgaand).toHaveLength(1);
    expect(o.formaat.gemaakt).toEqual([]);
    expect(o.brp.bevraagd).toBe(0);
    expect(o.opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'taak afhandelen',
        objecttype: 'taak',
        objectId: 'TAAK-1',
        doel: 'besluit voorbereiden',
      },
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toContain('Synthetische');
  });

  it('ook na uitblijven, en ook als er al een later bericht van de toewijzing is', async () => {
    const o = opzet();
    o.opslag.retouren.clear();
    o.opslag.uitgaand.push({
      ...o.opslag.uitgaand[0]!,
      id: 'UB-9',
      identificatie: '90',
      aanleiding: 'opnieuw versturen',
    });

    expect((await o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', { reden: REDEN })).status).toBe(
      'afgehandeld',
    );
    expect(o.opslag.uitgaand).toHaveLength(2);
  });

  it.each([
    ['zonder reden', {}, 'reden ontbreekt'],
    ['met een lege reden', { reden: '   ' }, 'reden ontbreekt'],
    ['met een te lange reden', { reden: 'a'.repeat(501) }, 'reden te lang'],
  ])('%s: 422 met een auditregel, de taak blijft open', async (_naam, invoer, reden) => {
    const o = opzet();

    const geweigerd = await fout(o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', invoer));

    expect(geweigerd).toBeInstanceOf(BeschikkingGeweigerd);
    expect((geweigerd as BeschikkingGeweigerd).reden).toBe(reden);
    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.audit()).toEqual(['C-15: taak afhandelen geweigerd taak TAAK-1 (besluit voorbereiden)']);
  });

  it('een taak niet verzonden: opnieuw versturen 409, geen nieuw bericht; afhandelen met een reden kan wel (R-032)', async () => {
    const o = opzet();
    // Het bericht is nog door geen keten aangenomen: de verzender biedt het zelf opnieuw aan.
    o.opslag.retouren.clear();
    o.opslag.retourtaken = [{ id: 'TAAK-1', melding: 'M-1', uitgaandBericht: 'UB-1', aanleiding: 'niet verzonden' }];

    const geweigerd = await fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1'));

    expect(geweigerd).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect((geweigerd as OpnieuwVersturenKanNiet).reden).toBe('bericht nog niet verzonden');
    expect(o.opslag.uitgaand.map((b) => b.id)).toEqual(['UB-1']);
    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.audit()).toEqual(['C-15: opnieuw versturen geweigerd toewijzing TW-1 (besluit voorbereiden)']);

    o.opslag.audit = [];
    await o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', { reden: REDEN });

    expect(o.opslag.taakafhandelingen).toMatchObject([{ taak: 'TAAK-1', door: 'C-15' }]);
    expect(o.opslag.uitgaand.map((b) => b.id)).toEqual(['UB-1']);
  });

  it('een open taak niet verzonden waarvan het bericht intussen is afgekeurd: opnieuw versturen kan (AUD-023)', async () => {
    const o = opzet();
    o.opslag.retourtaken = [{ id: 'TAAK-1', melding: 'M-1', uitgaandBericht: 'UB-1', aanleiding: 'niet verzonden' }];

    const antwoord = await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1');

    expect(antwoord).toEqual({ taak: 'TAAK-1', status: 'afgehandeld', opnieuwVerstuurd: true });
    expect(o.opslag.uitgaand.map((b) => [b.id, b.identificatie, b.aanleiding])).toEqual([
      ['UB-1', '41', 'bekendmaking'],
      ['UB-2', '42', 'opnieuw versturen'],
    ]);
  });

  it('en is het intussen goedgekeurd, dan gaat er geen bericht uit en is de taak klaar', async () => {
    const o = opzet();
    o.opslag.retouren.set('UB-1', 'goedgekeurd');
    o.opslag.retourtaken = [{ id: 'TAAK-1', melding: 'M-1', uitgaandBericht: 'UB-1', aanleiding: 'niet verzonden' }];

    expect((await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')).opnieuwVerstuurd).toBe(false);
    expect(o.opslag.uitgaand).toHaveLength(1);
  });

  it('de taak is al afgehandeld: 409 met een auditregel; de eerste afhandeling blijft', async () => {
    const o = opzet();
    await o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1');
    o.opslag.audit = [];

    const geweigerd = await fout(o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', { reden: REDEN }));

    expect(geweigerd).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect((geweigerd as OpnieuwVersturenKanNiet).reden).toBe('taak al afgehandeld');
    expect(o.opslag.taakafhandelingen).toEqual([{ taak: 'TAAK-1', door: 'C-15', tijdstip: OPNIEUW }]);
    expect(o.audit()).toEqual(['C-15: taak afhandelen geweigerd taak TAAK-1 (besluit voorbereiden)']);
  });

  it('twee keer tegelijk: één afhandeling, de ander 409', async () => {
    const o = opzet();

    const uitkomsten = await Promise.all([
      fout(o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-1', { reden: REDEN })),
      fout(o.opnieuw.verstuurOpnieuw(FATIMA, 'M-1', 'TAAK-1')),
    ]);

    expect(uitkomsten.filter((u) => u === undefined)).toHaveLength(1);
    expect(uitkomsten.find((u) => u !== undefined)).toBeInstanceOf(OpnieuwVersturenKanNiet);
    expect(o.opslag.taakafhandelingen).toHaveLength(1);
  });

  it('een andere consulent, een teamleider, een onbekende melding of taak: niet gevonden, met een auditregel; de toegang gaat voor de reden', async () => {
    const o = opzet();

    expect(await fout(o.opnieuw.handelAfZonderVersturen(DAAN, 'M-1', 'TAAK-1', {}))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(await fout(o.opnieuw.handelAfZonderVersturen(TARA, 'M-1', 'TAAK-1', {}))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(await fout(o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-404', 'TAAK-1', {}))).toBeInstanceOf(
      MeldingNietGevonden,
    );
    expect(await fout(o.opnieuw.handelAfZonderVersturen(FATIMA, 'M-1', 'TAAK-404', {}))).toBeInstanceOf(
      MeldingNietGevonden,
    );

    expect(o.opslag.taakafhandelingen).toEqual([]);
    expect(o.audit()).toEqual([
      'C-16: taak afhandelen geweigerd melding M-1 (besluit voorbereiden)',
      'T-1: taak afhandelen geweigerd melding M-1 (besluit voorbereiden)',
      'C-15: taak afhandelen geweigerd melding M-404 (besluit voorbereiden)',
      'C-15: taak afhandelen geweigerd melding M-1 (besluit voorbereiden)',
    ]);
  });
});
