import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { INTREKKINGSBEVESTIGING_VELDEN } from '../domain/intrekking.js';
import { AanvraagIntrekken, INGETROKKEN_VELDEN, INTREKKINGSBRIEF_VELDEN } from './aanvraag-intrekken.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import { AlsnogInstemmen } from './alsnog-instemmen.js';
import { StandVeranderd } from './dossier.js';
import { EigenAanvraagInzien } from './eigen-aanvraag.js';
import {
  ALLEEN_TOETSER,
  CONCEPT,
  FATIMA,
  fout,
  klaarVoorVaststellen,
  opzet as opzetVaststellen,
  TARA,
  vlietdorp,
} from './vaststellen.testhulp.js';

// R-048 Een aanvraag intrekken (docs/context/wmo-aanvraag/regels.md; ADR-0045). Kees (P-1) deed de aanvraag A-1 op 2027-02-08.
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const VERSIES = { versie: 1, verslagversie: 1 };
const INVOER = { dag: '2027-02-09', weg: 'telefoon' };
const NU = '2027-02-10T09:00:00.000Z';

function opzet() {
  const o = opzetVaststellen();
  o.klok.nu = NU;
  const portaal: PortaalLezer = {
    persoonMetBsn: async () => 'P-1',
    rollenBij: async () => ['cliënt'],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  return {
    ...o,
    intrekken: new AanvraagIntrekken(
      o.opslag,
      () => o.klok.nu,
      () => 'BER-9',
    ),
    instemmen: new AlsnogInstemmen(portaal, o.opslag, () => o.klok.nu),
    eigen: new EigenAanvraagInzien(portaal, o.opslag, () => o.klok.nu),
  };
}

describe('R-048 een aanvraag intrekken', () => {
  it('GC-203: tot het vaststellen; de zaak is dan klaar, zonder besluit', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    o.klok.nu = NU;

    // 5. Een dag die niet kan, verandert niets.
    for (const [dag, reden] of [
      ['2027-02-07', 'dag van intrekken voor de aanvraag'],
      ['2027-02-11', 'dag van intrekken in de toekomst'],
    ] as const) {
      const geweigerd = await fout(o.intrekken.trekIn(FATIMA, 'M-1', { ...INVOER, dag }));
      expect(geweigerd).toBeInstanceOf(AanvraagGeweigerd);
      expect(geweigerd).toMatchObject({ reden });
    }
    expect(o.audit()).toEqual(Array(2).fill('C-15: aanvraag intrekken geweigerd aanvraag A-1 (besluit voorbereiden)'));
    expect(o.opslag.intrekkingen).toEqual([]);
    expect(o.opslag.meldingen).toMatchObject([{ status: 'in behandeling' }]);
    o.opslag.audit = [];

    // 1. Op 2027-02-10 legt Fatima vast dat Kees op 2027-02-09 belde.
    const ingetrokken = await o.intrekken.trekIn(FATIMA, 'M-1', INVOER);
    expect(ingetrokken).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      ingetrokkenOp: '2027-02-09',
      weg: 'telefoon',
      kanaal: 'portaal',
    });
    expect(Object.keys(ingetrokken).sort()).toEqual([...INGETROKKEN_VELDEN].sort());
    expect(o.opslag.intrekkingen).toEqual([
      { aanvraag: 'A-1', ingetrokkenOp: '2027-02-09', weg: 'telefoon', door: 'C-15', op: NU },
    ]);
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'afgerond' }]);
    expect(o.regels()).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'aanvraag intrekken',
        objecttype: 'aanvraag',
        objectId: 'A-1',
        doel: 'besluit voorbereiden',
      },
    ]);

    // 2. Kees krijgt een bevestiging als bericht, en er gaat niets naar een aanbieder.
    expect(o.opslag.berichten).toEqual([
      {
        id: 'BER-9',
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'aanvraag ingetrokken',
        toegankelijkOp: NU,
        inhoud: expect.objectContaining({
          dagtekening: '2027-02-10',
          aanvraagdatum: '2027-02-08',
          voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
          ingetrokkenOp: '2027-02-09',
          weg: 'telefoon',
        }),
      },
    ]);
    expect(o.opslag.beschikkingen).toEqual([]);
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);

    // Wat Fatima, het zaakverloop en Kees zelf daarna zien.
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({
      stand: 'ingetrokken',
      kanaal: 'portaal',
      intrekking: { ingetrokkenOp: '2027-02-09', weg: 'telefoon' },
    });
    expect(await o.voorbereiden.momenten(FATIMA, 'M-1')).toContainEqual({ dag: '2027-02-09', soort: 'ingetrokken' });
    expect(await o.eigen.inzien(KEES, 'M-1')).toMatchObject({
      kanNogInstemmen: false,
      aanvraag: { besluit: null, intrekking: { ingetrokkenOp: '2027-02-09', kanaal: 'portaal' } },
    });
    o.opslag.audit = [];

    // 3. Daarna staat de zaak vast: elke volgende handeling is 409 `ingetrokken`, met een auditregel.
    o.opslag.instemmingen.clear();
    expect((await o.besluiten.lijst(TARA)).besluiten).toEqual([]);
    for (const poging of [
      () => o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1),
      () => o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES),
      () => o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', VERSIES),
      () => o.vaststellen.stelVast(TARA, 'A-1', VERSIES),
      () => o.instemmen.stemIn(KEES, 'M-1'),
      () => o.intrekken.trekIn(FATIMA, 'M-1', INVOER),
    ]) {
      const geweigerd = await fout(poging());
      expect(geweigerd).toBeInstanceOf(StandVeranderd);
      expect(geweigerd).toMatchObject({ reden: 'ingetrokken' });
    }
    expect(o.regels()).toHaveLength(6);
    expect(o.regels().every((r) => r.handeling.endsWith(' geweigerd'))).toBe(true);
    expect(o.opslag.intrekkingen).toHaveLength(1);
    expect(o.opslag.berichten).toHaveLength(1);
    expect(o.opslag.latereInstemmingen).toEqual([]);

    // 4. Zonder instemming geen bericht, maar een brief om af te drukken.
    const zonder = opzet();
    zonder.opslag.instemmingen.clear();
    expect(await zonder.intrekken.trekIn(FATIMA, 'M-1', INVOER)).toMatchObject({ kanaal: 'post' });
    expect(zonder.opslag.berichten).toEqual([]);
    zonder.opslag.audit = [];
    const brief = await zonder.intrekken.openBrief(FATIMA, 'M-1');
    expect(brief).toMatchObject({
      aan: 'Kees de Hoop',
      zaaknummer: '2027-000001',
      dagtekening: '2027-02-10',
      weg: 'telefoon',
    });
    expect(Object.keys(brief).sort()).toEqual([...INTREKKINGSBRIEF_VELDEN].sort());
    expect([...INTREKKINGSBRIEF_VELDEN].sort()).toEqual(['aan', 'zaaknummer', ...INTREKKINGSBEVESTIGING_VELDEN].sort());
    // Een dag later is de dagtekening dezelfde.
    zonder.klok.nu = '2027-02-12T09:00:00.000Z';
    expect(await zonder.intrekken.openBrief(FATIMA, 'M-1')).toEqual(brief);
    expect(zonder.regels()).toMatchObject(
      Array(2).fill({ actor: 'C-15', handeling: 'brief openen', objecttype: 'aanvraag', objectId: 'A-1' }),
    );

    // 6. Na het vaststellen kan het niet meer, ook niet als de brief nog op de post moet.
    const teLaat = opzet();
    await klaarVoorVaststellen(teLaat);
    teLaat.opslag.instemmingen.clear();
    await teLaat.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    teLaat.opslag.audit = [];
    expect(await fout(teLaat.intrekken.trekIn(FATIMA, 'M-1', INVOER))).toMatchObject({ reden: 'al vastgesteld' });
    expect(teLaat.audit()).toEqual(['C-15: aanvraag intrekken geweigerd aanvraag A-1 (besluit voorbereiden)']);
    expect(teLaat.opslag.intrekkingen).toEqual([]);
  });

  it('ook zonder concept is de stand ingetrokken', async () => {
    const o = opzet();
    await o.intrekken.trekIn(FATIMA, 'M-1', INVOER);
    expect(await o.voorbereiden.inzien(FATIMA, 'M-1')).toMatchObject({ stand: 'ingetrokken', concept: null });
  });

  it('zonder aanvraag is er niets om in te trekken', async () => {
    const o = opzet();
    o.opslag.aanvragen = [];
    expect(await fout(o.intrekken.trekIn(FATIMA, 'M-1', INVOER))).toMatchObject({ reden: 'geen aanvraag' });
    expect(o.audit()).toEqual(['C-15: aanvraag intrekken geweigerd melding M-1 (besluit voorbereiden)']);
    expect(o.opslag.meldingen).toMatchObject([{ status: 'in behandeling' }]);
  });

  it.each([
    ['een andere consulent', { ...FATIMA, id: 'C-16' }],
    ['de besluitvormer', TARA],
    ['dezelfde consulent zonder rol', { ...FATIMA, rollen: [] }],
  ])('%s: niet gevonden, met een auditregel op de melding, ook voor de brief', async (_wie, medewerker) => {
    const o = opzet();
    expect(await fout(o.intrekken.trekIn(medewerker, 'M-1', INVOER))).toBeInstanceOf(MeldingNietGevonden);
    expect(await fout(o.intrekken.openBrief(medewerker, 'M-1'))).toBeInstanceOf(MeldingNietGevonden);
    expect(o.regels()).toMatchObject([
      { actor: medewerker.id, handeling: 'aanvraag intrekken geweigerd', objecttype: 'melding', objectId: 'M-1' },
      { actor: medewerker.id, handeling: 'brief openen geweigerd', objecttype: 'melding', objectId: 'M-1' },
    ]);
    expect(o.opslag.intrekkingen).toEqual([]);
  });

  it('de transactie en de audit horen bij de gemeente van de medewerker (ADR-0012)', async () => {
    const o = opzet();
    const heuvelstad = parseGemeente('heuvelstad', ['heuvelstad']);
    await fout(o.intrekken.trekIn({ ...FATIMA, id: 'C-99', gemeente: heuvelstad }, 'M-1', INVOER));
    expect(o.opslag.audit).toMatchObject([{ gemeente: 'heuvelstad' }]);
  });

  it('geen brief zolang er niet is ingetrokken, en ook niet als de bevestiging in het portaal staat', async () => {
    const o = opzet();
    expect(await fout(o.intrekken.openBrief(FATIMA, 'M-1'))).toMatchObject({ reden: 'niet in deze stand' });
    await o.intrekken.trekIn(FATIMA, 'M-1', INVOER);
    expect(await fout(o.intrekken.openBrief(FATIMA, 'M-1'))).toMatchObject({ reden: 'niet in deze stand' });
    expect(o.audit().filter((r) => r.includes('brief openen geweigerd'))).toHaveLength(2);
  });

  it('tegelijk met het vaststellen: nooit een besluit én een intrekking (ADR-0033)', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    const [ingetrokken, vaststellen] = await Promise.all([
      o.intrekken.trekIn(FATIMA, 'M-1', INVOER),
      fout(o.vaststellen.stelVast(TARA, 'A-1', VERSIES)),
    ]);
    expect(ingetrokken).toMatchObject({ ingetrokkenOp: '2027-02-09' });
    expect(vaststellen).toMatchObject({ reden: 'ingetrokken' });
    expect(o.opslag.beschikkingen).toEqual([]);

    const andersom = opzet();
    await klaarVoorVaststellen(andersom);
    await andersom.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(await fout(andersom.intrekken.trekIn(FATIMA, 'M-1', INVOER))).toMatchObject({ reden: 'al bekendgemaakt' });
    expect(andersom.opslag.intrekkingen).toEqual([]);
  });

  it('de melding is even bezet: een eigen auditregel, en niets veranderd', async () => {
    const o = opzet();
    o.opslag.bezet.add('M-1');
    expect(await fout(o.intrekken.trekIn(FATIMA, 'M-1', INVOER))).toBeInstanceOf(MeldingBezet);
    expect(o.audit()).toEqual(['C-15: aanvraag intrekken bezet melding M-1 (besluit voorbereiden)']);
    expect(o.opslag.intrekkingen).toEqual([]);
  });
});
