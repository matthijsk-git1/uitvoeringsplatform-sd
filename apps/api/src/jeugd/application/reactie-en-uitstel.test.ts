import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { JEUGDREACTIEVRAAG_VELDEN } from '../domain/reactievraag.js';
import {
  afwijzing,
  BEOORDELING,
  CONCEPT,
  HEUVELSTAD,
  JAMILA,
  JASMIJN,
  JELLE,
  type Opzet,
  opzet,
  TARA,
  weigering,
} from './besluitroute.testhulp.js';
import { beslissingVoor } from './beslissing.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { tekstBij } from './jeugdkennisgeving.js';
import {
  JEUGDREACTIEBRIEF_VELDEN,
  REACTIE_GEVRAAGD_VELDEN,
  REACTIE_VASTGELEGD_VELDEN,
  UITSTEL_VASTGELEGD_VELDEN,
} from './reactie-en-uitstel.js';
import { REACTIEVERZOEK_VELDEN } from './reactievragen.js';

// R-094 De ouder eerst laten reageren, en uitstel met instemming (docs/context/jeugd/regels.md; ADR-0055). JA-1 is van 2027-02-08, met instemming met
// het portaal; JA-2 van 2027-02-01, zonder. Tegen de echte database: jeugdbesluit.integratie.test.ts.
const AFWIJKING = 'De school zegt dat Kai op tijd slaapt MERKWOORD';
const VRAAG = { afwijking: AFWIJKING, uiterlijk: '2027-02-24' };
const REACTIE = { vraag: 1, dag: '2027-02-18', weg: 'telefoon', inhoud: 'Kai slaapt thuis slecht MERKWOORD' };
const UITSTEL = { ingestemdOp: '2027-02-17', weg: 'e-mail', eersteDag: '2027-03-01', laatsteDag: '2027-03-14' };

const OP_AFWIJKENDE_GEGEVENS = afwijzing(['andere wet'], { steuntOpAfwijkendeGegevens: true });

/** Beide zaken met een beoordeling, een woonplaats en een afwijzing die steunt op wat de school zei. Het is 2027-02-17. */
async function metAfwijzing(): Promise<Opzet> {
  const o = await opzet();
  o.klok.nu = '2027-02-17T10:00:00.000Z';
  for (const id of ['JA-1', 'JA-2']) {
    await o.beoordelen.slaOp(JASMIJN, id, 0, BEOORDELING);
    await o.woonplaats.legVast(JASMIJN, id, { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await o.voorbereiden.slaOp(JASMIJN, id, 0, OP_AFWIJKENDE_GEGEVENS);
  }
  o.opslag.audit = [];
  return o;
}
const beslisdatum = (o: Opzet, id: string) => {
  const { aanvraag } = o.opslag.aanvragen.find((a) => a.aanvraag.id === id) ?? {};
  if (aanvraag === undefined) throw new Error('geen aanvraag');
  const uitstel = o.opslag.uitstel.filter((u) => u.aanvraag === id);
  return beslissingVoor({ weg: 'portaal', ...aanvraag, uitstel }, kalenderdatum('2027-02-17')).einddatum;
};

describe('R-094 eerst laten reageren', () => {
  it('GC-313: een bericht in het portaal, wachten tot en met de laatste dag of tot de ouder reageert, en dan pas aanbieden', async () => {
    const o = await metAfwijzing();
    const biedAan = () => weigering(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1));
    const zie = async () => (await o.voorbereiden.inzien(JASMIJN, 'JA-1')).eerstReageren;
    expect(await zie()).toBe('reactie nog niet gevraagd');
    expect(await biedAan()).toBe('reactie nog niet gevraagd');

    // 1. De vraag op 2027-02-17, uiterlijk 2027-02-24.
    const gevraagd = await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG);
    expect(gevraagd).toEqual({ id: 'JA-1', uiterlijk: '2027-02-24', kanaal: 'portaal' });
    expect(Object.keys(gevraagd).sort()).toEqual([...REACTIE_GEVRAAGD_VELDEN].sort());
    expect(o.opslag.berichten).toMatchObject([
      {
        id: 'vraag-1',
        persoon: 'p-ouder',
        aanvraag: 'JA-1',
        soort: 'reactie gevraagd',
        inhoud: { dagtekening: '2027-02-17', uiterlijk: '2027-02-24', afwijking: AFWIJKING, kind: 'Kai Synthetisch' },
      },
    ]);
    const bericht = o.opslag.berichten[0]?.inhoud as object;
    expect(Object.keys(bericht).sort()).toEqual([...JEUGDREACTIEVRAAG_VELDEN].sort());
    expect(o.opslag.vaststellingen).toMatchObject([{ handeling: 'reactie vragen', uitkomst: 'bevoegd' }]);

    // 2. Tot en met 2027-02-24 is het wachten; vanaf 2027-02-25 kan het ook zonder reactie.
    o.klok.nu = '2027-02-24T22:00:00.000Z';
    expect(await biedAan()).toBe('reactie afwachten');
    o.klok.nu = '2027-02-25T08:00:00.000Z';
    expect(await zie()).toBeNull();

    // 3. Olga belt op 2027-02-18: dan kan het meteen.
    o.klok.nu = '2027-02-18T10:00:00.000Z';
    const vastgelegd = await o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-1', REACTIE);
    expect(vastgelegd).toEqual({ id: 'JA-1', gereageerdOp: '2027-02-18' });
    expect(Object.keys(vastgelegd).sort()).toEqual([...REACTIE_VASTGELEGD_VELDEN].sort());
    const { reactieverzoeken } = await o.voorbereiden.inzien(JASMIJN, 'JA-1');
    expect(reactieverzoeken).toMatchObject([
      { afwijking: AFWIJKING, open: false, verstuurd: true, reactie: { gereageerdOp: '2027-02-18', weg: 'telefoon' } },
    ]);
    expect(Object.keys(reactieverzoeken[0] ?? {}).sort()).toEqual([...REACTIEVERZOEK_VELDEN.verzoek].sort());
    expect(await biedAan()).toBe('geslaagd');
    expect(beslisdatum(o, 'JA-1')).toBe('2027-04-05');

    // 4. Jamila ziet de vraag en wat Olga zei. De auditregels noemen de handeling, niet de inhoud.
    expect((await o.besluiten.inzien(JAMILA, 'JA-1')).reactieverzoeken).toMatchObject([
      { afwijking: AFWIJKING, reactie: { inhoud: REACTIE.inhoud } },
    ]);
    expect(o.audit().filter((r) => r.includes('reactie'))).toEqual([
      'u-jasmijn: reactie vragen jeugdbesluit JA-1',
      'u-jasmijn: reactie vastleggen jeugdbesluit JA-1',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toContain('MERKWOORD');
  });

  it('GC-314: is de ouder niet bevoegd, dan gaat er niets uit; een brief telt pas als de consulent haar op tijd opende', async () => {
    const o = await metAfwijzing();
    const vraag = () => weigering(o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-2', VRAAG));
    const biedAan = () => weigering(o.voorbereiden.biedAan(JASMIJN, 'JA-2', 1));
    const brief = () => o.reactieEnUitstel.openBrief(JASMIJN, 'JA-2');
    const bevoegd = o.bron.zegt;
    const nietBevoegd = { antwoord: 'tijdelijk geen gezag', uitkomst: 'niet bevoegd' } as const;

    // 1. Geen gezag op 2027-02-17: geen vraag, wel een taak.
    o.bron.zegt = nietBevoegd;
    expect(await vraag()).toBe('aanvrager niet bevoegd');
    expect([o.opslag.reactieverzoeken, o.opslag.berichten]).toEqual([[], []]);
    expect((await o.zaken.inzien(JASMIJN, 'JA-2')).taken).toEqual(['bevoegdheid veranderd']);

    // 2. Per post: de vraag telt pas als de brief openging.
    o.bron.zegt = bevoegd;
    expect(await vraag()).toBe('geslaagd');
    expect(o.opslag.reactieverzoeken).toMatchObject([{ kanaal: 'post', uiterlijk: '2027-02-24' }]);
    expect(o.opslag.berichten).toEqual([]);
    expect(await biedAan()).toBe('reactiebrief nog niet geopend');
    o.bron.zegt = nietBevoegd;
    expect(await weigering(brief())).toBe('aanvrager niet bevoegd');
    expect(await biedAan()).toBe('reactiebrief nog niet geopend');

    // 3. De brief gaat open op 2027-02-18. Vanaf 2027-02-25 kan aanbieden.
    o.bron.zegt = bevoegd;
    o.klok.nu = '2027-02-18T10:00:00.000Z';
    o.opslag.audit = [];
    const geopend = await brief();
    expect(geopend).toMatchObject({ aan: 'Olga Synthetisch', afwijking: AFWIJKING, uiterlijk: '2027-02-24' });
    expect(Object.keys(geopend).sort()).toEqual([...JEUGDREACTIEBRIEF_VELDEN].sort());
    await brief();
    expect(o.audit()).toEqual(Array(2).fill('u-jasmijn: reactiebrief openen jeugdbesluit JA-2'));
    expect(await biedAan()).toBe('reactie afwachten');
    o.klok.nu = '2027-02-25T10:00:00.000Z';
    expect(await weigering(brief())).toBe('termijn om te reageren voorbij');
    expect(await biedAan()).toBe('geslaagd');
  });

  it('na het besluit gaat er geen brief meer uit die belooft dat de ouder eerst nog kan reageren', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-2', VRAAG);
    await o.reactieEnUitstel.openBrief(JASMIJN, 'JA-2');
    o.klok.nu = '2027-02-18T10:00:00.000Z';
    await o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-2', REACTIE);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-2', 1);
    await o.besluiten.stelVast(JAMILA, 'JA-2', { versie: 1, beoordelingsversie: 1 });
    expect(await weigering(o.reactieEnUitstel.openBrief(JASMIJN, 'JA-2'))).toBe('al vastgesteld');
  });

  it('ging de brief niet op tijd open, dan is er een nieuwe vraag nodig', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-2', VRAAG);
    o.klok.nu = '2027-02-25T10:00:00.000Z';
    expect((await o.voorbereiden.inzien(JASMIJN, 'JA-2')).eerstReageren).toBe('reactie nog niet gevraagd');
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-2', { ...VRAAG, uiterlijk: '2027-03-04' });
    expect(o.opslag.reactieverzoeken.map((v) => v.volgnummer)).toEqual([1, 2]);
  });

  it('wordt het kind twaalf voor de laatste dag, dan een brief in plaats van een bericht', async () => {
    const o = await metAfwijzing();
    const kind = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2015-02-24' };
    o.opslag.personen = { ...o.opslag.personen, 'p-kind': kind };
    expect((await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG)).kanaal).toBe('post');
  });

  it('een vraag past alleen bij een afwijzing op gegevens die afwijken, één tegelijk, en niet als het besluit bij een ander ligt', async () => {
    const o = await metAfwijzing();
    const vraag = () => weigering(o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG));
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT);
    expect(await vraag()).toBe('geen afwijzing op afwijkende gegevens');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 2, afwijzing(['andere wet']));
    expect(await vraag()).toBe('geen afwijzing op afwijkende gegevens');
    // Zonder een reden om te vragen, vraagt het systeem de bron ook niet.
    expect(o.bron.gevraagd).toBe(0);
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 3, OP_AFWIJKENDE_GEGEVENS);
    expect(await vraag()).toBe('geslaagd');
    expect(await vraag()).toBe('reactie al gevraagd');
    expect(await weigering(o.reactieEnUitstel.openBrief(JASMIJN, 'JA-1'))).toBe('staat in het portaal');
    await o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-1', { ...REACTIE, dag: '2027-02-17' });
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 4);
    expect(await vraag()).toBe('al aangeboden');
  });

  it('een reactie: één per vraag, en alleen als er een vraag is; ook na de laatste dag', async () => {
    const o = await metAfwijzing();
    const reageer = (anders: object = {}) =>
      weigering(o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-1', { ...REACTIE, ...anders }));
    expect(await weigering(o.reactieEnUitstel.openBrief(JASMIJN, 'JA-1'))).toBe('geen reactie gevraagd');
    expect(await reageer()).toBe('geen reactie verwacht');
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG);
    o.klok.nu = '2027-02-26T09:00:00.000Z';
    expect(await reageer({ dag: '2027-02-16' })).toBe('dag van reageren voor de vraag');
    expect(await reageer({ dag: '2027-02-25' })).toBe('geslaagd');
    expect(await reageer()).toBe('geen reactie verwacht');
  });

  it('een antwoord op een oude vraag komt niet bij de nieuwe terecht', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG);
    o.klok.nu = '2027-02-26T09:00:00.000Z';
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', { ...VRAAG, uiterlijk: '2027-03-05' });
    const reageer = (vraag: number) =>
      weigering(o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-1', { ...REACTIE, dag: '2027-02-26', vraag }));
    expect(await reageer(1)).toBe('er is een nieuwere vraag');
    expect(await reageer(2)).toBe('geslaagd');
  });

  it('verloor de ouder het gezag terwijl de bron nadacht, dan telt dat mee', async () => {
    const o = await metAfwijzing();
    o.bron.terwijlZeNadenkt = async () => {
      o.bron.terwijlZeNadenkt = async () => undefined;
      await o.gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
    };
    expect(await weigering(o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG))).toBe('aanvrager niet bevoegd');
    expect([o.opslag.reactieverzoeken, o.opslag.berichten]).toEqual([[], []]);
  });

  it('de mail noemt de laatste dag, en niet het kind, Jeugd of dat de gemeente wil afwijzen', () => {
    const mail = tekstBij('reactie gevraagd', kalenderdatum('2027-02-24'));
    expect(mail.termijn).toContain('24 februari 2027');
    expect(JSON.stringify(mail)).not.toMatch(/afwijz|afgewezen|jeugd|kind/i);
  });
});

describe('R-094 uitstel met instemming', () => {
  it('GC-315: de dagen tellen bij de beslistermijn, ook bij een toekenning; een verkeerde dag verandert niets', async () => {
    const o = await metAfwijzing();
    const leg = (id: string, anders: object = {}) =>
      o.reactieEnUitstel.legUitstelVast(JASMIJN, id, { ...UITSTEL, ...anders });
    expect(beslisdatum(o, 'JA-1')).toBe('2027-04-05');

    // 2. Een uitstel dat te vroeg of te laat begint.
    expect(await weigering(leg('JA-1', { eersteDag: '2027-02-16' }))).toBe('eerste dag voor de dag van instemmen');
    expect(await weigering(leg('JA-1', { eersteDag: '2027-04-06', laatsteDag: '2027-04-20' }))).toBe(
      'eerste dag na het einde van de termijn',
    );
    expect(o.opslag.uitstel).toEqual([]);

    // 1. Veertien dagen: van 2027-04-05 naar 2027-04-19.
    const vastgelegd = await leg('JA-1');
    expect(vastgelegd).toEqual({ id: 'JA-1', uitersteDatum: '2027-04-19' });
    expect(Object.keys(vastgelegd).sort()).toEqual([...UITSTEL_VASTGELEGD_VELDEN].sort());
    expect((await o.voorbereiden.inzien(JASMIJN, 'JA-1')).uitstel).toEqual([
      { ingestemdOp: '2027-02-17', weg: 'e-mail', eersteDag: '2027-03-01', laatsteDag: '2027-03-14' },
    ]);

    // 3. De werkvoorraad van Jasmijn en de lijst van Jamila tellen het mee.
    const inWerkvoorraad = (await o.zaken.werkvoorraad(JASMIJN)).find((r) => r.id === 'JA-1');
    expect(inWerkvoorraad?.termijn).toMatchObject({ resterendeDagen: 61 });
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 2);
    expect(await o.besluiten.lijst(JAMILA)).toMatchObject([
      { id: 'JA-1', beslissing: { einddatum: '2027-04-19', uitleg: expect.stringContaining('uitstel') } },
    ]);
    expect(o.audit().filter((r) => r.includes('uitstel'))).toEqual([
      'u-jasmijn: uitstel vastleggen geweigerd jeugdaanvraag JA-1',
      'u-jasmijn: uitstel vastleggen geweigerd jeugdaanvraag JA-1',
      'u-jasmijn: uitstel vastleggen jeugdaanvraag JA-1',
    ]);
  });

  it('een tweede uitstel telt erbij, en buiten de feestdagentabel is er geen datum (ADR-0015)', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.legUitstelVast(JASMIJN, 'JA-1', UITSTEL);
    const tweede = { ...UITSTEL, eersteDag: '2027-03-15', laatsteDag: '2027-03-16' };
    expect((await o.reactieEnUitstel.legUitstelVast(JASMIJN, 'JA-1', tweede)).uitersteDatum).toBe('2027-04-21');
    expect(o.opslag.uitstel.map((u) => u.volgnummer)).toEqual([1, 2]);

    o.opslag.uitstel = [];
    o.opslag.aanvragen = o.opslag.aanvragen.map((a) => ({
      ...a,
      aanvraag: { ...a.aanvraag, datumVanOntvangst: kalenderdatum('2028-10-20') },
    }));
    o.klok.nu = '2028-10-23T09:00:00.000Z';
    const laat = { ingestemdOp: '2028-10-23', weg: 'brief', eersteDag: '2028-10-24', laatsteDag: '2028-12-29' };
    expect((await o.reactieEnUitstel.legUitstelVast(JASMIJN, 'JA-1', laat)).uitersteDatum).toBeNull();
  });
});

describe('R-094 de toegang', () => {
  const handelingen = (o: Opzet) =>
    [
      ['reactie vragen', (wie: Jeugdmedewerker) => o.reactieEnUitstel.vraagReactie(wie, 'JA-1', VRAAG)],
      ['reactiebrief openen', (wie: Jeugdmedewerker) => o.reactieEnUitstel.openBrief(wie, 'JA-1')],
      ['reactie vastleggen', (wie: Jeugdmedewerker) => o.reactieEnUitstel.legReactieVast(wie, 'JA-1', REACTIE)],
      ['uitstel vastleggen', (wie: Jeugdmedewerker) => o.reactieEnUitstel.legUitstelVast(wie, 'JA-1', UITSTEL)],
    ] as const;
  const vastgelegd = (o: Opzet) => [o.opslag.reactieverzoeken, o.opslag.reacties, o.opslag.uitstel];

  it.each([
    ['een andere consulent', JELLE],
    ['de jeugdbesluitvormer', JAMILA],
    ['een medewerker met alleen Wmo-rollen', TARA],
    ['een andere gemeente', { ...JASMIJN, gemeente: HEUVELSTAD }],
  ])('voor %s bestaat het niet, en elke weigering is een auditregel', async (_wie, medewerker) => {
    const o = await metAfwijzing();
    for (const [, doe] of handelingen(o)) {
      await expect(doe(medewerker)).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
    }
    expect(o.opslag.audit.map(({ regel }) => regel.handeling)).toEqual(
      handelingen(o).map(([naam]) => `${naam} geweigerd`),
    );
    expect([vastgelegd(o), o.bron.gevraagd]).toEqual([[[], [], []], 0]);
  });

  it('na het vaststellen verandert er niets meer', async () => {
    const o = await metAfwijzing();
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 1, CONCEPT);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 2);
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', { versie: 2, beoordelingsversie: 1 }))).toBe(
      'geslaagd',
    );
    for (const [naam, doe] of handelingen(o)) expect(await weigering(doe(JASMIJN)), naam).not.toBe('geslaagd');
    expect(vastgelegd(o)).toEqual([[], [], []]);
  });

  it('een bezette aanvraag: even later opnieuw, met een auditregel', async () => {
    const o = await metAfwijzing();
    await o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-2', VRAAG);
    Object.assign(o.opslag, { bezet: true, audit: [] });
    const doen = [
      () => o.reactieEnUitstel.vraagReactie(JASMIJN, 'JA-1', VRAAG),
      () => o.reactieEnUitstel.openBrief(JASMIJN, 'JA-2'),
      () => o.reactieEnUitstel.legReactieVast(JASMIJN, 'JA-2', REACTIE),
      () => o.reactieEnUitstel.legUitstelVast(JASMIJN, 'JA-1', UITSTEL),
    ];
    for (const werk of doen) await expect(werk()).rejects.toBeInstanceOf(MeldingBezet);
    expect(o.opslag.audit.map(({ regel }) => regel.handeling).sort()).toEqual([
      'reactie vastleggen bezet',
      'reactie vragen bezet',
      'reactiebrief openen bezet',
      'uitstel vastleggen bezet',
    ]);
  });
});
