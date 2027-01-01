import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import { regelVoor } from '../../wmo-melding/application/werkvoorraad-regel.js';
import { tekstVoor } from '../../wmo-melding/domain/kennisgeving.js';
import { REACTIEVRAAG_VELDEN } from '../domain/reactievraag.js';
import { REACTIEVERZOEK_VELDEN, StandVeranderd } from './dossier.js';
import { EigenAanvraagInzien } from './eigen-aanvraag.js';
import { REACTIE_GEVRAAGD_VELDEN, REACTIEBRIEF_VELDEN } from './reactie-en-uitstel.js';
import {
  AFWIJZING,
  ALLEEN_TOETSER,
  CONCEPT,
  FATIMA,
  fout,
  metAanvraag,
  opzet,
  TARA,
  vastgesteldVoorDePost,
  zoalsFatimaHetZiet,
  vlietdorp,
} from './vaststellen.testhulp.js';

// R-089 Eerst laten reageren, en uitstel met instemming (docs/context/wmo-aanvraag/regels.md; ADR-0055). Kees (P-1) vroeg op 2027-02-08 aan.
const VERSIES = { versie: 1, verslagversie: 1 };
const AFWIJKING = 'De wijkverpleging vertelde dat uw dochter elke week het huis schoonmaakt.';
const OP_AFWIJKENDE_GEGEVENS = {
  ...AFWIJZING,
  afwijzing: { ...AFWIJZING.afwijzing, steuntOpAfwijkendeGegevens: true },
};
const VRAAG = { afwijking: AFWIJKING, uiterlijk: '2027-02-17' };
const REACTIE = { vraag: 1, dag: '2027-02-12', weg: 'telefoon', inhoud: 'Mijn dochter stopt ermee.' };
const UITSTEL = { ingestemdOp: '2027-02-10', weg: 'brief', eersteDag: '2027-02-10', laatsteDag: '2027-02-16' };

/** Fatima sloeg op 2027-02-10 een afwijzing op die steunt op gegevens die afwijken. */
async function metAfwijzing() {
  const o = opzet();
  o.klok.nu = '2027-02-10T09:00:00.000Z';
  await o.voorbereiden.opslaan(FATIMA, 'M-1', OP_AFWIJKENDE_GEGEVENS, null);
  o.opslag.audit = [];
  return o;
}

describe('R-089 eerst laten reageren', () => {
  it('GC-308: de cliënt krijgt de kans om te reageren, en pas daarna gaat de afwijzing naar de toets', async () => {
    const o = await metAfwijzing();

    // 5. Een laatste dag die niet kan. Acht weken na 2027-02-10 is 2027-04-07.
    for (const [uiterlijk, reden] of [
      ['2027-02-10', 'uiterste dag niet na vandaag'],
      ['2027-04-08', 'uiterste dag te ver weg'],
    ] as const) {
      expect(await fout(o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', { ...VRAAG, uiterlijk }))).toMatchObject({
        reden,
      });
    }
    expect(o.opslag.berichten).toEqual([]);

    // Zonder vraag kan aanbieden niet.
    expect((await zoalsFatimaHetZiet(o)).eerstReageren).toBe('reactie nog niet gevraagd');
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES))).toMatchObject({
      reden: 'reactie nog niet gevraagd',
    });
    o.opslag.audit = [];

    // 1. Fatima vraagt op 2027-02-10 om een reactie, uiterlijk op 2027-02-17.
    const gevraagd = await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG);
    expect(gevraagd).toEqual({ aanvraag: 'A-1', melding: 'M-1', uiterlijk: '2027-02-17', kanaal: 'portaal' });
    expect(Object.keys(gevraagd).sort()).toEqual([...REACTIE_GEVRAAGD_VELDEN].sort());
    expect(o.opslag.berichten).toMatchObject([
      {
        id: 'BER-R',
        persoon: 'P-1',
        melding: 'M-1',
        soort: 'reactie gevraagd',
        reactieTot: '2027-02-17',
        inhoud: { dagtekening: '2027-02-10', afwijking: AFWIJKING, uiterlijk: '2027-02-17' },
      },
    ]);
    expect(Object.keys(o.opslag.berichten[0]?.inhoud as object).sort()).toEqual([...REACTIEVRAAG_VELDEN].sort());

    // 2. Tot en met 2027-02-17 is het wachten; vanaf 2027-02-18 kan het ook zonder reactie.
    o.klok.nu = '2027-02-17T22:00:00.000Z';
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES))).toMatchObject({ reden: 'reactie afwachten' });
    o.klok.nu = '2027-02-18T08:00:00.000Z';
    expect((await zoalsFatimaHetZiet(o)).eerstReageren).toBeNull();

    // 3. Of Kees belt op 2027-02-12: dan kan het meteen.
    o.klok.nu = '2027-02-12T10:00:00.000Z';
    expect(await o.reactieEnUitstel.legReactieVast(FATIMA, 'M-1', REACTIE)).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      gereageerdOp: '2027-02-12',
    });
    const metReactie = await zoalsFatimaHetZiet(o);
    expect(metReactie).toMatchObject({
      eerstReageren: null,
      reactieverzoeken: [
        {
          ...VRAAG,
          gevraagdOp: '2027-02-10',
          open: false,
          reactie: { gereageerdOp: '2027-02-12', weg: 'telefoon', inhoud: REACTIE.inhoud },
        },
      ],
      // 4. De beslistermijn loopt door.
      aanvraag: { beslistermijn: { einddatum: '2027-02-22' } },
    });
    expect(Object.keys(metReactie.reactieverzoeken[0] ?? {}).sort()).toEqual([...REACTIEVERZOEK_VELDEN.verzoek].sort());
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES);

    // Tara ziet wat er is gevraagd en wat Kees zei.
    expect((await o.besluiten.inzien(TARA, 'A-1')).reactieverzoeken).toMatchObject([
      { afwijking: AFWIJKING, reactie: { inhoud: REACTIE.inhoud } },
    ]);

    // 6. De auditregels noemen de handeling, niet de inhoud.
    expect(o.audit().filter((r) => r.includes('reactie'))).toEqual([
      'C-15: reactie vragen beschikking A-1 (besluit voorbereiden)',
      'C-15: reactie vastleggen beschikking A-1 (besluit voorbereiden)',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toMatch(/dochter/);
  });

  it('na de reactie mag de consulent ook toekennen; Tara ziet de vraag dan niet', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG);
    // Een toekenning hoeft nergens op te wachten.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 1 });
    expect((await o.besluiten.inzien(TARA, 'A-1')).reactieverzoeken).toEqual([]);
  });

  it('vragen kan alleen bij een afwijzing op gegevens die afwijken, één tegelijk, en niet als het besluit bij een ander ligt', async () => {
    const o = opzet();
    const vraag = () => fout(o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG));
    o.klok.nu = '2027-02-10T09:00:00.000Z';
    const geenAfwijzing = { reden: 'geen afwijzing op afwijkende gegevens' };
    expect(await vraag()).toMatchObject(geenAfwijzing);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    expect(await vraag()).toMatchObject(geenAfwijzing);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', AFWIJZING, 1);
    expect(await vraag()).toMatchObject(geenAfwijzing);

    await o.voorbereiden.opslaan(FATIMA, 'M-1', OP_AFWIJKENDE_GEGEVENS, 2);
    expect(await vraag()).toBeUndefined();
    const tweede = await vraag();
    expect(tweede).toBeInstanceOf(StandVeranderd);
    expect(tweede).toMatchObject({ reden: 'reactie al gevraagd' });

    // Na de laatste dag kan een nieuwe vraag, en dan telt die.
    o.klok.nu = '2027-02-18T09:00:00.000Z';
    await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', { ...VRAAG, uiterlijk: '2027-02-24' });
    expect(o.opslag.reactieverzoeken.map((v) => v.volgnummer)).toEqual([1, 2]);
    expect((await zoalsFatimaHetZiet(o)).eerstReageren).toBe('reactie afwachten');
    // Een antwoord op de oude vraag komt niet bij de nieuwe terecht.
    expect(
      await fout(o.reactieEnUitstel.legReactieVast(FATIMA, 'M-1', { ...REACTIE, dag: '2027-02-18' })),
    ).toMatchObject({ reden: 'er is een nieuwere vraag' });
    await o.reactieEnUitstel.legReactieVast(FATIMA, 'M-1', { ...REACTIE, vraag: 2, dag: '2027-02-18' });
    expect(o.opslag.reacties).toMatchObject([{ volgnummer: 2 }]);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 3, verslagversie: 1 });
    expect(await vraag()).toMatchObject({ reden: 'al aangeboden' });
  });

  it('een reactie: één per vraag, en alleen als er een vraag is; ook na de laatste dag', async () => {
    const o = await metAfwijzing();
    const reageer = (anders: object = {}) =>
      fout(o.reactieEnUitstel.legReactieVast(FATIMA, 'M-1', { ...REACTIE, ...anders }));
    expect(await reageer()).toMatchObject({ reden: 'geen reactie verwacht' });
    await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG);
    o.klok.nu = '2027-02-20T09:00:00.000Z';
    expect(await reageer({ dag: '2027-02-09' })).toMatchObject({ reden: 'dag van reageren voor de vraag' });
    expect(await reageer({ dag: '2027-02-19' })).toBeUndefined();
    expect(await reageer()).toMatchObject({ reden: 'geen reactie verwacht' });
  });

  it('zonder instemming met het portaal een brief, zo vaak als nodig, elke keer met een auditregel', async () => {
    const o = await metAfwijzing();
    const open = () => o.reactieEnUitstel.openBrief(FATIMA, 'M-1');
    expect(await fout(open())).toMatchObject({ reden: 'niet in deze stand' });
    o.opslag.instemmingen.clear();
    expect((await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG)).kanaal).toBe('post');
    expect(o.opslag.berichten).toEqual([]);
    o.opslag.audit = [];

    const brief = await open();
    expect(brief).toMatchObject({ zaaknummer: '2027-000001', aan: 'Kees de Hoop', afwijking: AFWIJKING });
    expect(Object.keys(brief).sort()).toEqual([...REACTIEBRIEF_VELDEN].sort());
    await open();
    expect(o.audit()).toEqual(Array(2).fill('C-15: brief openen beschikking A-1 (besluit voorbereiden)'));
  });

  it('een vraag via het portaal heeft geen brief', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(FATIMA, 'M-1', VRAAG);
    expect(await fout(o.reactieEnUitstel.openBrief(FATIMA, 'M-1'))).toBeInstanceOf(StandVeranderd);
  });

  it('de mail noemt de laatste dag, en niet dat de gemeente wil afwijzen', () => {
    const mail = tekstVoor({ soort: 'reactie gevraagd', reactieTot: kalenderdatum('2027-02-17') });
    expect(mail.termijn).toContain('17 februari 2027');
    expect(JSON.stringify(mail)).not.toMatch(/afwijz|afgewezen/i);
  });
});

describe('R-089 uitstel met instemming', () => {
  it('GC-309: de dagen tellen bij de beslistermijn, in de zaak, de lijsten en "mijn zaak"', async () => {
    const o = opzet();
    o.opslag.aanvragen = o.opslag.aanvragen.map((a) => ({ ...a, aanvraagdatum: kalenderdatum('2027-03-01') }));
    o.klok.nu = '2027-03-09T10:00:00.000Z';
    const invoer = { ingestemdOp: '2027-03-09', weg: 'e-mail', eersteDag: '2027-03-10', laatsteDag: '2027-03-23' };
    expect((await zoalsFatimaHetZiet(o)).aanvraag.beslistermijn.einddatum).toBe('2027-03-15');

    // 4. Een uitstel dat te vroeg of te laat begint, verandert niets.
    for (const [eersteDag, reden] of [
      ['2027-03-08', 'eerste dag voor de dag van instemmen'],
      ['2027-03-16', 'eerste dag na het einde van de termijn'],
    ] as const) {
      expect(await fout(o.reactieEnUitstel.legUitstelVast(FATIMA, 'M-1', { ...invoer, eersteDag }))).toMatchObject({
        reden,
      });
    }
    expect(o.opslag.uitstel).toEqual([]);

    // 1 en 2. Veertien dagen: 2027-03-29 is Tweede Paasdag, dus 2027-03-30.
    expect(await o.reactieEnUitstel.legUitstelVast(FATIMA, 'M-1', invoer)).toEqual({
      aanvraag: 'A-1',
      melding: 'M-1',
      uitersteDatum: '2027-03-30',
    });

    // 3. De zaak, de lijst Besluiten, "mijn zaak" en de werkvoorraad.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
    const zaak = metAanvraag(await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES));
    expect(zaak.uitstel).toEqual([invoer]);
    expect(zaak.aanvraag.beslistermijn).toMatchObject({
      einddatum: '2027-03-30',
      uitleg: expect.stringContaining('ingestemd met uitstel'),
    });
    expect(await o.besluiten.lijst(ALLEEN_TOETSER)).toMatchObject({ besluiten: [{ uitersteDatum: '2027-03-30' }] });
    const portaal: PortaalLezer = {
      persoonMetBsn: async () => 'P-1',
      rollenBij: async () => ['cliënt'],
      zaak: async () => undefined,
      meldingenAlsCliënt: async () => [],
    };
    const kees = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
    expect(
      (await new EigenAanvraagInzien(portaal, o.opslag, () => o.klok.nu).inzien(kees, 'M-1')).aanvraag?.beslistermijn,
    ).toMatchObject({
      einddatum: '2027-03-30',
      uitleg: expect.stringContaining('ingestemd met uitstel'),
    });
    const [melding] = o.opslag.meldingen;
    if (melding === undefined) throw new Error('geen melding');
    const inWerkvoorraad = (peildatum: string) =>
      regelVoor({ ...melding, aanvraagdatum: '2027-03-01', uitstel: o.opslag.uitstel }, kalenderdatum(peildatum), [])
        .einddatum;
    expect(inWerkvoorraad('2027-03-09')).toBe('2027-03-30');
    // Op een eerdere peildatum was het uitstel er nog niet (ADR-0015).
    expect(inWerkvoorraad('2027-03-08')).toBe('2027-03-15');
  });

  it('een tweede uitstel telt erbij; de termijn loopt dan verder door', async () => {
    const o = opzet();
    o.klok.nu = '2027-02-10T09:00:00.000Z';
    await o.reactieEnUitstel.legUitstelVast(FATIMA, 'M-1', UITSTEL);
    o.klok.nu = '2027-02-20T09:00:00.000Z';
    const tweede = { ingestemdOp: '2027-02-20', weg: 'brief', eersteDag: '2027-03-01', laatsteDag: '2027-03-02' };
    expect(await o.reactieEnUitstel.legUitstelVast(FATIMA, 'M-1', tweede)).toMatchObject({
      uitersteDatum: '2027-03-03',
    });
    expect(o.opslag.uitstel.map((u) => u.volgnummer)).toEqual([1, 2]);
    expect(o.audit()).toEqual(Array(2).fill('C-15: uitstel vastleggen beschikking A-1 (besluit voorbereiden)'));
  });

  it('eindigt het uitstel buiten de feestdagentabel, dan is er geen datum (ADR-0015)', async () => {
    const o = opzet();
    o.opslag.aanvragen = o.opslag.aanvragen.map((a) => ({ ...a, aanvraagdatum: kalenderdatum('2028-12-01') }));
    o.klok.nu = '2028-12-05T09:00:00.000Z';
    const invoer = { ingestemdOp: '2028-12-05', weg: 'brief', eersteDag: '2028-12-05', laatsteDag: '2029-01-31' };
    expect((await o.reactieEnUitstel.legUitstelVast(FATIMA, 'M-1', invoer)).uitersteDatum).toBeNull();
  });
});

describe('R-089 de toegang', () => {
  const handelingen = (o: ReturnType<typeof opzet>) =>
    [
      ['reactie vragen', (wie: typeof FATIMA) => o.reactieEnUitstel.vraagReactie(wie, 'M-1', VRAAG)],
      ['brief openen', (wie: typeof FATIMA) => o.reactieEnUitstel.openBrief(wie, 'M-1')],
      ['reactie vastleggen', (wie: typeof FATIMA) => o.reactieEnUitstel.legReactieVast(wie, 'M-1', REACTIE)],
      ['uitstel vastleggen', (wie: typeof FATIMA) => o.reactieEnUitstel.legUitstelVast(wie, 'M-1', UITSTEL)],
    ] as const;

  it('alleen de consulent van de melding; elke weigering een auditregel', async () => {
    const o = await metAfwijzing();
    for (const [, doe] of handelingen(o)) {
      expect(await fout(doe({ ...FATIMA, id: 'C-16' }))).toBeInstanceOf(MeldingNietGevonden);
      expect(await fout(doe(TARA))).toBeInstanceOf(MeldingNietGevonden);
    }
    expect(o.audit()).toEqual(
      handelingen(o).flatMap(([naam]) =>
        ['C-16', 'T-1'].map((wie) => `${wie}: ${naam} geweigerd melding M-1 (besluit voorbereiden)`),
      ),
    );
    expect([o.opslag.reactieverzoeken, o.opslag.reacties, o.opslag.uitstel]).toEqual([[], [], []]);
  });

  it('na het vaststellen verandert er niets meer', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);
    for (const [naam, doe] of handelingen(o)) {
      const geweigerd = await fout(doe(FATIMA));
      expect(geweigerd, naam).toBeInstanceOf(StandVeranderd);
      // Ook een brief van voor het besluit gaat niet meer uit.
      expect(geweigerd, naam).toMatchObject({ reden: 'al vastgesteld' });
    }
    expect([o.opslag.reactieverzoeken, o.opslag.reacties, o.opslag.uitstel]).toEqual([[], [], []]);
  });

  it('een bezette melding: even later opnieuw, met een auditregel', async () => {
    const o = await metAfwijzing();
    o.opslag.bezet.add('M-1');
    for (const [, doe] of handelingen(o)) expect(await fout(doe(FATIMA))).toBeInstanceOf(MeldingBezet);
    expect(o.audit()).toHaveLength(4);
    expect(o.audit().every((r) => r.includes(' bezet '))).toBe(true);
  });
});
