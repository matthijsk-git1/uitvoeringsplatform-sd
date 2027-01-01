import { describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { JEUGDAANVULLING_VELDEN, JEUGDAANVULVRAAG_VELDEN } from '../domain/aanvulvraag.js';
import { JEUGDAANVULBRIEF_VELDEN, JEUGDAANVULLING_GEVRAAGD_VELDEN, JEUGDSTUK_VASTGELEGD_VELDEN } from './aanvullen.js';
import {
  BEOORDELING,
  CONCEPT,
  HEUVELSTAD,
  JAMILA,
  JASMIJN,
  JELLE,
  NIET_BEHANDELEN,
  type Opzet,
  opzet,
  TARA,
  weigering,
} from './besluitroute.testhulp.js';
import { JeugdaanvraagNietGevonden, type Jeugdmedewerker } from './jeugdmedewerker.js';
import { tekstBij } from './jeugdkennisgeving.js';

// R-094 Om aanvulling vragen, en een aanvraag niet behandelen (docs/context/jeugd/regels.md; ADR-0055). JA-1 is van 2027-02-08, met instemming met het
// portaal; JA-2 van 2027-02-01, zonder. Tegen de echte database: jeugdbesluit.integratie.test.ts.
const VERSLAG = 'een verslag van school MERKWOORD';
const VRAAG = { stukken: [VERSLAG], uiterlijk: '2027-03-08' };
const STUK = { stuk: 1, dag: '2027-02-22', weg: 'e-mail' };
const op = (o: Opzet, dag: string) => (o.klok.nu = `${dag}T10:00:00.000Z`);

/** Jasmijn vroeg op 2027-02-15 om een verslag van school. */
async function gevraagd(id = 'JA-1', anders: object = {}) {
  const o = await opzet();
  op(o, '2027-02-15');
  await o.aanvullen.vraag(JASMIJN, id, { ...VRAAG, ...anders });
  o.opslag.audit = [];
  return o;
}
const zie = (o: Opzet, id = 'JA-1') => o.voorbereiden.inzien(JASMIJN, id);
const inDeLijst = async (o: Opzet, id = 'JA-1') => {
  const regel = (await o.zaken.werkvoorraad(JASMIJN)).find((r) => r.id === id);
  if (regel === undefined) throw new Error('niet in de lijst');
  return regel;
};
const GEZIEN = { versie: 1, beoordelingsversie: 1 };

describe('R-094 om aanvulling vragen en niet behandelen', () => {
  it('GC-317: een verslag van school blijft uit', async () => {
    const o = await opzet();
    op(o, '2027-02-15');
    expect((await inDeLijst(o)).beslissing.einddatum).toBe('2027-04-05');
    const antwoord = await o.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG);
    expect(antwoord).toEqual({ id: 'JA-1', uiterlijk: '2027-03-08', kanaal: 'portaal' });
    expect(Object.keys(antwoord).sort()).toEqual([...JEUGDAANVULLING_GEVRAAGD_VELDEN].sort());
    expect(o.opslag.berichten).toMatchObject([
      {
        id: 'vraag-1',
        persoon: 'p-ouder',
        aanvraag: 'JA-1',
        soort: 'aanvulling gevraagd',
        inhoud: {
          dagtekening: '2027-02-15',
          stukken: [VERSLAG],
          uiterlijk: '2027-03-08',
          aanvraagdatum: '2027-02-08',
          kind: 'Kai Synthetisch',
        },
      },
    ]);
    expect(Object.keys(o.opslag.berichten[0]?.inhoud as object).sort()).toEqual([...JEUGDAANVULVRAAG_VELDEN].sort());

    // Zolang de gemeente wacht is er geen uiterste datum, en is de ouder aan zet.
    op(o, '2027-03-08');
    expect(await inDeLijst(o)).toMatchObject({
      beslissing: { einddatum: null, staatStil: true, uitleg: expect.stringContaining('16 februari 2027') },
      termijn: { status: 'staat stil', resterendeDagen: null },
      wachtOp: 'inwoner',
    });

    // 1. Er komt niets: 21 dagen stilgestaan.
    op(o, '2027-03-09');
    expect(await inDeLijst(o)).toMatchObject({
      beslissing: { einddatum: '2027-04-26', staatStil: false, uitleg: expect.stringContaining('21 dagen') },
      wachtOp: 'consulent',
    });

    // 2. Niet behandelen van 2027-03-09 tot en met 2027-04-05.
    const slaOp = () => o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, NIET_BEHANDELEN);
    for (const dag of ['2027-03-08', '2027-04-06']) {
      op(o, dag);
      expect((await zie(o)).aanvulling?.nietBehandelenTotEnMet).toBeNull();
      expect(await weigering(slaOp())).toBe('niet behandelen past niet');
    }
    for (const dag of ['2027-04-05', '2027-03-09']) {
      op(o, dag);
      expect((await zie(o)).aanvulling?.nietBehandelenTotEnMet).toBe('2027-04-05');
    }
    await slaOp();

    // 3. Zonder gezag bij de vraag: er gaat niets uit, en de termijn loopt door.
    const zonder = await opzet();
    op(zonder, '2027-02-15');
    zonder.bron.zegt = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'niet bevoegd' };
    expect(await weigering(zonder.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG))).toBe('aanvrager niet bevoegd');
    expect([zonder.opslag.aanvulverzoeken, zonder.opslag.berichten]).toEqual([[], []]);
    expect((await zonder.zaken.inzien(JASMIJN, 'JA-1')).taken).toContain('bevoegdheid veranderd');
    op(zonder, '2027-03-08');
    expect((await inDeLijst(zonder)).beslissing).toMatchObject({ einddatum: '2027-04-05', staatStil: false });
  });

  it('het besluit: zonder beoordeling, woonplaats en aanbieder, met wat er ontbreekt en het artikel uit de Awb', async () => {
    const o = await gevraagd();
    op(o, '2027-03-09');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, NIET_BEHANDELEN);
    expect(await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).toMatchObject({ stand: 'wacht op vaststellen' });
    // In de lijst van de besluitvormer telt de eerste van de twee uiterste dagen.
    expect(await o.besluiten.lijst(JAMILA)).toMatchObject([
      { id: 'JA-1', beslissing: { einddatum: '2027-04-05', uitleg: expect.stringContaining('art. 4:5 lid 4') } },
    ]);
    const terVaststelling = await o.besluiten.inzien(JAMILA, 'JA-1');
    expect(terVaststelling.aanvulling).toMatchObject({ stand: 'termijn verstreken', stukken: [{ ontvangenOp: null }] });
    expect(terVaststelling.concept.aanbieder).toBeNull();

    await o.besluiten.stelVast(JAMILA, 'JA-1', GEZIEN);
    const besluit = o.opslag.berichten.find((b) => b.soort === 'besluit');
    expect(besluit?.inhoud).toMatchObject({
      uitkomst: 'niet behandelen',
      dagtekening: '2027-03-09',
      ontbreekt: [VERSLAG],
      gevraagdOp: '2027-02-15',
      uiterlijk: '2027-03-08',
      nieuweAanvraag: expect.stringContaining('opnieuw een aanvraag'),
      motivering: NIET_BEHANDELEN.motivering,
      bezwaarTot: '2027-04-20',
    });
    expect(JSON.stringify(besluit?.inhoud)).toContain('Algemene wet bestuursrecht, art. 4:5');
    expect(o.opslag.aanbieder.toewijzingen).toEqual([]);
  });

  it('een stuk dat binnenkomt terwijl het besluit ter vaststelling ligt, trekt de aanbieding terug', async () => {
    const o = await gevraagd();
    op(o, '2027-03-09');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, NIET_BEHANDELEN);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    op(o, '2027-03-10');
    const vastgelegd = await o.aanvullen.legStukVast(JASMIJN, 'JA-1', { ...STUK, dag: '2027-03-10' });
    expect(vastgelegd).toEqual({ id: 'JA-1', ontvangenOp: '2027-03-10', stand: 'compleet' });
    expect(Object.keys(vastgelegd).sort()).toEqual([...JEUGDSTUK_VASTGELEGD_VELDEN].sort());
    expect(await zie(o)).toMatchObject({ stand: 'concept', nietBehandelenVoorbij: true });
    expect((await o.zaken.inzien(JASMIJN, 'JA-1')).taken).toContain('besluit opnieuw aanbieden');
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', GEZIEN))).toBe('niet behandelen kan niet meer');
    expect(await weigering(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('niet behandelen past niet');
  });

  it('is vier weken na de laatste dag niet vastgesteld, dan kan het niet meer', async () => {
    const o = await gevraagd();
    op(o, '2027-04-05');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, NIET_BEHANDELEN);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    op(o, '2027-04-06');
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', GEZIEN))).toBe('niet behandelen kan niet meer');
  });

  it('na de aanvulling een gewoon besluit; een stuk na het aanbieden vraagt om opnieuw aanbieden', async () => {
    const o = await gevraagd('JA-1', { stukken: [VERSLAG, 'het plan van de huisarts'] });
    op(o, '2027-02-22');
    expect(await o.aanvullen.legStukVast(JASMIJN, 'JA-1', STUK)).toMatchObject({ stand: 'wacht' });
    await o.beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    await o.woonplaats.legVast(JASMIJN, 'JA-1', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    expect(await inDeLijst(o)).toMatchObject({ wachtOp: 'besluitvormer' });

    op(o, '2027-02-24');
    await o.aanvullen.legStukVast(JASMIJN, 'JA-1', { ...STUK, stuk: 2, dag: '2027-02-23' });
    expect(await zie(o)).toMatchObject({ stand: 'concept', aanvullingOntvangen: true, nietBehandelenVoorbij: false });
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', GEZIEN))).toBe('aanvulling ontvangen');
    // Acht dagen gewacht, van 16 tot en met 23 februari.
    expect((await inDeLijst(o)).beslissing.einddatum).toBe('2027-04-13');
    const { aanvulling } = await zie(o);
    expect(aanvulling).toMatchObject({ stand: 'compleet', gevraagdOp: '2027-02-15', verstuurd: true, opnieuw: false });
    expect(Object.keys(aanvulling ?? {}).sort()).toEqual([...JEUGDAANVULLING_VELDEN.aanvulling].sort());
    expect(Object.keys(aanvulling?.stukken[0] ?? {}).sort()).toEqual([...JEUGDAANVULLING_VELDEN.stuk].sort());
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', { ...GEZIEN, versie: 2 }))).toBe('geslaagd');
  });

  it('per post telt het wachten vanaf de dag waarop de brief openging, ook als hij vaker opengaat', async () => {
    const o = await gevraagd('JA-2');
    expect(o.opslag.berichten).toEqual([]);
    expect(await zie(o, 'JA-2')).toMatchObject({ aanvulling: { kanaal: 'post', verstuurd: false, opnieuw: false } });
    op(o, '2027-02-16');
    expect((await inDeLijst(o, 'JA-2')).beslissing.einddatum).toBe('2027-03-30');
    expect(await weigering(o.aanvullen.legStukVast(JASMIJN, 'JA-2', { ...STUK, dag: '2027-02-16' }))).toBe(
      'aanvulbrief nog niet geopend',
    );

    // Zonder gezag gaat de brief niet open, en telt die poging niet.
    o.bron.zegt = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'niet bevoegd' };
    expect(await weigering(o.aanvullen.openBrief(JASMIJN, 'JA-2'))).toBe('aanvrager niet bevoegd');
    expect((await zie(o, 'JA-2')).aanvulling?.verstuurd).toBe(false);

    op(o, '2027-02-18');
    o.bron.zegt = { antwoord: 'eenhoofdig ouderlijk gezag', uitkomst: 'bevoegd' };
    const brief = await o.aanvullen.openBrief(JASMIJN, 'JA-2');
    expect(brief).toMatchObject({ aan: 'Olga Synthetisch', dagtekening: '2027-02-18', stukken: [VERSLAG] });
    expect(Object.keys(brief).sort()).toEqual([...JEUGDAANVULBRIEF_VELDEN].sort());
    op(o, '2027-02-22');
    expect((await o.aanvullen.openBrief(JASMIJN, 'JA-2')).dagtekening).toBe('2027-02-18');
    expect((await inDeLijst(o, 'JA-2')).beslissing).toMatchObject({
      einddatum: null,
      uitleg: expect.stringContaining('19 februari 2027'),
    });
    // Achttien dagen, van 19 februari tot en met 8 maart.
    op(o, '2027-03-09');
    expect((await inDeLijst(o, 'JA-2')).beslissing.einddatum).toBe('2027-04-16');
    expect(await weigering(o.aanvullen.openBrief(JASMIJN, 'JA-2'))).toBe('termijn om aan te vullen voorbij');
  });

  it('ging de brief nooit open, dan kan de vraag na de laatste dag opnieuw', async () => {
    const o = await gevraagd('JA-2');
    const opnieuw = () => o.aanvullen.vraag(JASMIJN, 'JA-2', { ...VRAAG, uiterlijk: '2027-03-22' });
    op(o, '2027-03-05');
    expect(await weigering(opnieuw())).toBe('aanvulling al gevraagd');
    op(o, '2027-03-08');
    expect(await zie(o, 'JA-2')).toMatchObject({ aanvulling: { opnieuw: true, nietBehandelenTotEnMet: null } });
    expect(await weigering(o.aanvullen.openBrief(JASMIJN, 'JA-2'))).toBe('termijn om aan te vullen voorbij');
    expect(await opnieuw()).toMatchObject({ uiterlijk: '2027-03-22' });
    expect(o.opslag.aanvulverzoeken.map((v) => v.volgnummer)).toEqual([1, 2]);
    expect((await o.aanvullen.openBrief(JASMIJN, 'JA-2')).dagtekening).toBe('2027-03-08');
    op(o, '2027-03-23');
    expect(await weigering(opnieuw())).toBe('aanvulling al gevraagd');
  });

  it('wordt het kind twaalf voor de laatste dag, dan gaat de vraag per post', async () => {
    const o = await opzet();
    op(o, '2027-02-15');
    o.opslag.personen['p-kind'] = { voornamen: 'Kai', achternaam: 'Synthetisch', geboortedatum: '2015-03-08' };
    expect(await o.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG)).toMatchObject({ kanaal: 'post' });
    o.opslag.aanvulverzoeken = [];
    const eerder = { ...VRAAG, uiterlijk: '2027-03-07' };
    expect(await o.aanvullen.vraag(JASMIJN, 'JA-1', eerder)).toMatchObject({ kanaal: 'portaal' });
  });

  it('weigert met een reden', async () => {
    const o = await opzet();
    op(o, '2027-02-15');
    const vraag = (invoer: object) => weigering(o.aanvullen.vraag(JASMIJN, 'JA-1', invoer));
    expect(await vraag({ ...VRAAG, stukken: [' '] })).toBe('geen stuk ingevuld');
    expect(await vraag({ ...VRAAG, uiterlijk: '2027-02-15' })).toBe('uiterste dag niet na vandaag');
    const stuk = (invoer = STUK) => weigering(o.aanvullen.legStukVast(JASMIJN, 'JA-1', invoer));
    expect(await stuk()).toBe('geen aanvulling gevraagd');
    expect(await weigering(o.aanvullen.openBrief(JASMIJN, 'JA-1'))).toBe('geen aanvulling gevraagd');
    // Wat al niet kon, vroeg geen gezag op.
    expect(o.bron.gevraagd).toBe(0);
    expect(await vraag(VRAAG)).toBe('geslaagd');
    expect(await weigering(o.aanvullen.openBrief(JASMIJN, 'JA-1'))).toBe('staat in het portaal');
    op(o, '2027-02-22');
    expect(await stuk({ ...STUK, dag: '2027-02-23' })).toBe('dag van ontvangen in de toekomst');
    expect(await stuk({ ...STUK, stuk: 2 })).toBe('stuk niet gevraagd');
    expect(await stuk()).toBe('geslaagd');
    expect(await stuk()).toBe('stuk is er al');
  });

  it('terwijl het besluit bij de besluitvormer ligt of vaststaat, gaat er geen vraag meer uit', async () => {
    const o = await gevraagd('JA-2');
    await o.beoordelen.slaOp(JASMIJN, 'JA-2', 0, BEOORDELING);
    await o.woonplaats.legVast(JASMIJN, 'JA-2', { uitkomst: 'in deze gemeente', grond: 'woonadres' });
    await o.voorbereiden.slaOp(JASMIJN, 'JA-2', 0, CONCEPT);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-2', 1);
    expect(await weigering(o.aanvullen.vraag(JASMIJN, 'JA-2', VRAAG))).toBe('al aangeboden');
    await o.besluiten.stelVast(JAMILA, 'JA-2', GEZIEN);
    for (const doe of [
      o.aanvullen.vraag(JASMIJN, 'JA-2', VRAAG),
      o.aanvullen.openBrief(JASMIJN, 'JA-2'),
      o.aanvullen.legStukVast(JASMIJN, 'JA-2', STUK),
    ]) {
      expect(await weigering(doe)).toBe('al vastgesteld');
    }
  });

  it('komt er een blokkade bij terwijl de bron nadenkt, dan gaat er niets uit (V-J6)', async () => {
    const o = await opzet();
    op(o, '2027-02-15');
    o.bron.terwijlZeNadenkt = async () => {
      o.bron.terwijlZeNadenkt = async () => undefined;
      await o.gezag.blokkeer(JASMIJN, 'JA-1', { reden: 'uitspraak nog niet in de bron' });
    };
    expect(await weigering(o.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG))).toBe('aanvrager niet bevoegd');
    expect([o.opslag.aanvulverzoeken, o.opslag.berichten]).toEqual([[], []]);
  });

  it('een fout halverwege laat niets achter', async () => {
    const o = await opzet();
    op(o, '2027-02-15');
    o.opslag.berichten.push = () => {
      throw new Error('synthetisch');
    };
    await expect(o.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG)).rejects.toThrow('synthetisch');
    expect(o.opslag.aanvulverzoeken).toEqual([]);
  });
});

describe('R-094 de toegang en de sporen', () => {
  const handelingen = (o: Opzet): [string, (wie: Jeugdmedewerker) => Promise<unknown>][] => [
    ['aanvulling vragen', (wie) => o.aanvullen.vraag(wie, 'JA-1', VRAAG)],
    ['aanvulbrief openen', (wie) => o.aanvullen.openBrief(wie, 'JA-1')],
    ['aanvulling vastleggen', (wie) => o.aanvullen.legStukVast(wie, 'JA-1', STUK)],
  ];

  it('alleen wie de zaak heeft; elke weigering is een 404 met een auditregel', async () => {
    const o = await opzet();
    op(o, '2027-02-22');
    for (const wie of [JELLE, JAMILA, TARA, { ...JASMIJN, gemeente: HEUVELSTAD }]) {
      for (const [naam, doe] of handelingen(o)) {
        o.opslag.audit = [];
        await expect(doe(wie), naam).rejects.toBeInstanceOf(JeugdaanvraagNietGevonden);
        expect(o.opslag.audit.map(({ regel }) => [regel.actor, regel.handeling])).toEqual([
          [wie.id, `${naam} geweigerd`],
        ]);
      }
    }
    expect([o.opslag.aanvulverzoeken, o.opslag.aanvulontvangsten, o.bron.gevraagd]).toEqual([[], [], 0]);
  });

  it('elke handeling één auditregel, zonder inhoud', async () => {
    const o = await gevraagd('JA-2');
    await o.aanvullen.openBrief(JASMIJN, 'JA-2');
    op(o, '2027-02-22');
    await o.aanvullen.legStukVast(JASMIJN, 'JA-2', STUK);
    expect(o.audit()).toEqual([
      'u-jasmijn: aanvulbrief openen jeugdaanvraag JA-2',
      'u-jasmijn: aanvulling vastleggen jeugdaanvraag JA-2',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toContain('MERKWOORD');
  });

  it('een bezette aanvraag: even later opnieuw, met een auditregel', async () => {
    const o = await gevraagd('JA-2');
    Object.assign(o.opslag, { bezet: true });
    for (const werk of [
      () => o.aanvullen.vraag(JASMIJN, 'JA-1', VRAAG),
      () => o.aanvullen.openBrief(JASMIJN, 'JA-2'),
      () => o.aanvullen.legStukVast(JASMIJN, 'JA-2', STUK),
    ])
      await expect(werk()).rejects.toBeInstanceOf(MeldingBezet);
    expect(o.opslag.audit.map(({ regel }) => regel.handeling)).toEqual([
      'aanvulling vragen bezet',
      'aanvulbrief openen bezet',
      'aanvulling vastleggen bezet',
    ]);
  });

  it('de mail noemt de laatste dag, en niet het kind, jeugdhulp of wat er ontbreekt', () => {
    const tekst = Object.values(tekstBij('aanvulling gevraagd', kalenderdatum('2027-03-08'))).join(' ');
    expect(tekst).toContain('8 maart 2027');
    expect(tekst).not.toMatch(/kind|jeugd|verslag/i);
  });
});
