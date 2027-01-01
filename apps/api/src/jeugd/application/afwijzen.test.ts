import { describe, expect, it } from 'vitest';
import { VASTGESTELDE_AFWIJZING_VELDEN } from '../domain/besluit.js';
import { AFWIJZINGSBRIEF_VELDEN } from './besluit-per-post.js';
import {
  afwijzing,
  BEOORDELING,
  CONCEPT,
  JAMILA,
  JASMIJN,
  type Opzet,
  opzet,
  weigering,
} from './besluitroute.testhulp.js';
import { JeugdbesluitOnvolledig } from './besluitstukken.js';

// R-093 Een aanvraag jeugdhulp afwijzen (docs/context/jeugd/regels.md; ADR-0055). Tegen de echte database: jeugdbesluit.integratie.test.ts.
const ARTIKEL = 'Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5';
const HIER = { uitkomst: 'in deze gemeente', grond: 'woonadres' };
const ELDERS = { uitkomst: 'in een andere gemeente', grond: 'woonadres voor het verblijf' };
const VERSIES = { versie: 1, beoordelingsversie: 1 };

async function metArtikel(): Promise<Opzet> {
  const o = await opzet();
  o.opslag.artikelVerordening = ARTIKEL;
  return o;
}
async function beoordeeld(o: Opzet, id = 'JA-1', woonplaats = HIER): Promise<void> {
  await o.beoordelen.slaOp(JASMIJN, id, 0, BEOORDELING);
  await o.woonplaats.legVast(JASMIJN, id, woonplaats);
}

describe('R-093 een aanvraag jeugdhulp afwijzen', () => {
  it('GC-310: omdat het gezin het zelf kan, met het artikel uit de verordening; zonder dat artikel kan die grond niet', async () => {
    const o = await metArtikel();
    o.klok.nu = '2027-03-10T10:00:00.000Z';
    await beoordeeld(o);
    // De uiterste beslisdatum is 2027-04-05: nog 26 dagen.
    expect((await o.zaken.inzien(JASMIJN, 'JA-1')).termijn).toMatchObject({ resterendeDagen: 26 });

    // 1. Zonder concept is er geen uitkomst; een afwijzing met een ingangsdatum kan niet.
    const leeg = await o.voorbereiden.inzien(JASMIJN, 'JA-1');
    expect(leeg).toMatchObject({ uitkomst: null, afwijzing: null });
    expect(leeg.afwijzingsgronden).toEqual([
      { grond: 'eigen mogelijkheden', artikel: 'art. 2.3 lid 1', kan: true },
      { grond: 'andere wet', artikel: 'art. 1.2 lid 1', kan: true },
      { grond: 'andere gemeente', artikel: 'art. 2.3 lid 1', kan: true },
      { grond: 'werkt niet mee', artikel: 'art. 8.1.2 lid 3', kan: true },
    ]);
    const inhoud = afwijzing(['eigen mogelijkheden']);
    const gemengd = { ...inhoud, ingangsdatum: CONCEPT.ingangsdatum };
    expect(await weigering(o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, gemengd))).toBe(
      'afwijzing met gegevens van een toekenning',
    );
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, inhoud);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    expect(await o.besluiten.inzien(JAMILA, 'JA-1')).toMatchObject({
      concept: { uitkomst: 'afwijzing', aanbieder: null },
      reactieverzoeken: [],
      houdtTegen: null,
    });

    // 2. Het bericht, en een mail die niets verraadt (jeugdkennisgeving.test.ts).
    o.opslag.audit = [];
    expect(await o.besluiten.stelVast(JAMILA, 'JA-1', VERSIES)).toEqual({
      id: 'JA-1',
      dagtekening: '2027-03-10',
      bezwaarTot: '2027-04-21',
    });
    expect(o.opslag.berichten).toMatchObject([
      {
        soort: 'besluit',
        inhoud: {
          uitkomst: 'afwijzing',
          dagtekening: '2027-03-10',
          bezwaarTot: '2027-04-21',
          gronden: [{ grond: 'eigen mogelijkheden', artikel: `art. 2.3 lid 1, en ${ARTIKEL}` }],
          motivering: inhoud.motivering,
          wettelijkVoorschrift: `Jeugdwet, art. 2.3 lid 1; ${ARTIKEL}`,
        },
      },
    ]);
    const bericht = o.opslag.berichten[0]?.inhoud as object;
    expect(Object.keys(bericht).sort()).toEqual([...VASTGESTELDE_AFWIJZING_VELDEN, 'bezwaarTot'].sort());
    expect(JSON.stringify(bericht)).toContain('Kai Synthetisch');
    expect(JSON.stringify(o.opslag.audit)).not.toMatch(/afwijz|eigen mogelijkheden|MERKWOORD/i);

    // 3. Geen toewijzing, en geen taak die daarop wacht.
    expect(o.audit()).toEqual(['u-jamila: vaststellen en bekendmaken jeugdbesluit JA-1']);
    expect(await o.zaken.inzien(JASMIJN, 'JA-1')).toMatchObject({ besluit: 'bekendgemaakt', taken: [] });

    // 4. Heuvelstad vulde geen artikel in.
    const heuvelstad = await opzet();
    await beoordeeld(heuvelstad);
    expect((await heuvelstad.voorbereiden.inzien(JASMIJN, 'JA-1')).afwijzingsgronden[0]).toMatchObject({ kan: false });
    expect(await weigering(heuvelstad.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, inhoud))).toBe(
      'artikel verordening ontbreekt',
    );
    expect(heuvelstad.opslag.concepten).toEqual([]);
  });

  it('wijzigt de gemeente het artikel na het aanbieden, dan vervalt de aanbieding; bij een andere grond niet (GC-310, punt 5)', async () => {
    const o = await metArtikel();
    await beoordeeld(o);
    await beoordeeld(o, 'JA-2');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, afwijzing(['eigen mogelijkheden']));
    await o.voorbereiden.slaOp(JASMIJN, 'JA-2', 0, afwijzing(['andere wet']));
    for (const id of ['JA-1', 'JA-2']) await o.voorbereiden.biedAan(JASMIJN, id, 1);
    o.opslag.artikelVerordening = 'Verordening jeugdhulp Vlietdorp 2028 (synthetisch), art. 6';

    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', VERSIES))).toBe('inrichting veranderd');
    expect(await o.voorbereiden.inzien(JASMIJN, 'JA-1')).toMatchObject({ stand: 'concept', inrichtingVeranderd: true });
    expect((await o.zaken.inzien(JASMIJN, 'JA-1')).taken).toEqual(['besluit opnieuw aanbieden']);
    expect((await o.voorbereiden.inzien(JASMIJN, 'JA-2')).stand).toBe('wacht op vaststellen');

    // Haalt de gemeente het weg, dan kan ook opnieuw aanbieden niet.
    o.opslag.artikelVerordening = null;
    expect(await weigering(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1))).toBe('artikel verordening ontbreekt');
    expect(o.opslag.besluiten).toEqual([]);
  });

  it('GC-311: de woonplaats en de grond moeten bij elkaar passen', async () => {
    const o = await metArtikel();
    o.klok.nu = '2027-02-16T10:00:00.000Z';
    await o.beoordelen.slaOp(JASMIJN, 'JA-1', 0, BEOORDELING);
    const probeer = async (inhoud: object) => {
      const versie = o.opslag.concepten.length;
      await o.voorbereiden.slaOp(JASMIJN, 'JA-1', versie, inhoud as typeof CONCEPT);
      return weigering(o.voorbereiden.biedAan(JASMIJN, 'JA-1', versie + 1));
    };
    const past = 'grond past niet bij de woonplaats';

    // 3. Niets vastgelegd: geen enkele afwijzing.
    for (const grond of ['andere gemeente', 'andere wet']) {
      expect(await probeer(afwijzing([grond]))).toBe('woonplaats niet vastgelegd');
    }

    // 1 en 2. In een andere gemeente.
    await o.woonplaats.legVast(JASMIJN, 'JA-1', ELDERS);
    expect(await probeer(CONCEPT)).toBe('woonplaats in een andere gemeente');
    expect(await probeer(afwijzing(['andere wet']))).toBe(past);
    expect(await probeer(afwijzing(['andere wet', 'andere gemeente']))).toBe('geslaagd');
    expect(await probeer(afwijzing(['andere gemeente']))).toBe('geslaagd');

    // 3. In deze gemeente. De aanbieding die er lag, kan Jamila dan ook niet meer vaststellen.
    await o.woonplaats.legVast(JASMIJN, 'JA-1', HIER);
    const versie = o.opslag.concepten.length;
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', { versie, beoordelingsversie: 1 }))).toBe(past);
    expect(await probeer(afwijzing(['andere gemeente']))).toBe(past);
    expect(o.opslag.besluiten).toEqual([]);
  });

  it('GC-312: na niet meewerken, bij gezamenlijk gezag en met een onvolledige beoordeling', async () => {
    const o = await opzet();
    o.klok.nu = '2027-03-08T10:00:00.000Z';
    o.bron.zegt = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    o.opslag.gezag['p-ouder p-kind'] = { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: o.klok.nu };
    await o.woonplaats.legVast(JASMIJN, 'JA-1', HIER);

    // 1. Een toekenning wacht op de andere ouder en op de hele beoordeling. Een andere grond ook op de beoordeling.
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    await expect(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1)).rejects.toBeInstanceOf(JeugdbesluitOnvolledig);
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 1, afwijzing(['andere wet']));
    await expect(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 2)).rejects.toBeInstanceOf(JeugdbesluitOnvolledig);

    // 2. Wat zij vroeg, en wanneer. De aanvraag is van 2027-02-08.
    const nietMee = (anders: object = {}) => afwijzing(['werkt niet mee'], anders);
    expect(await weigering(o.voorbereiden.slaOp(JASMIJN, 'JA-1', 2, nietMee({ gevraagdOp: ['2027-02-07'] })))).toBe(
      'dag van vragen voor de aanvraag',
    );
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 2, nietMee());
    await expect(o.voorbereiden.biedAan(JASMIJN, 'JA-1', 3)).rejects.toEqual(
      new JeugdbesluitOnvolledig(['gevraagd', 'gevraagdOp']),
    );
    const gevraagd = { gevraagd: 'Een gesprek met Kai', gevraagdOp: ['2027-02-15', '2027-02-24'] };
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 3, nietMee(gevraagd));
    expect((await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 4)).stand).toBe('wacht op vaststellen');

    // 4. Zonder bevoegdheid geen besluit.
    const versies = { versie: 4, beoordelingsversie: (await o.besluiten.inzien(JAMILA, 'JA-1')).beoordelingsversie };
    o.bron.zegt = { antwoord: 'tijdelijk geen gezag', uitkomst: 'niet bevoegd' };
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', versies))).toBe('aanvrager niet bevoegd');

    // 3. Vaststellen zonder uitkomst over Pim. Daarna de taak.
    o.bron.zegt = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    expect(await o.besluiten.stelVast(JAMILA, 'JA-1', versies)).toMatchObject({ dagtekening: '2027-03-08' });
    expect(JSON.stringify(o.opslag.besluiten)).toContain('15 februari 2027 en 24 februari 2027');
    expect((await o.zaken.inzien(JASMIJN, 'JA-1')).taken).toContain('bekendmaking aan de andere ouder');
  });

  it('een toekenning bij gezamenlijk gezag wacht wel op de andere ouder', async () => {
    const o = await opzet();
    o.bron.zegt = { antwoord: 'gezamenlijk ouderlijk gezag', uitkomst: 'bevoegd' };
    await beoordeeld(o);
    await o.voorbereiden.slaOp(JASMIJN, 'JA-1', 0, CONCEPT);
    await o.voorbereiden.biedAan(JASMIJN, 'JA-1', 1);
    expect(await weigering(o.besluiten.stelVast(JAMILA, 'JA-1', VERSIES))).not.toBe('geslaagd');
  });

  it('per post: een brief met de gronden, en na de verzending geen toewijzing', async () => {
    const o = await metArtikel();
    await beoordeeld(o, 'JA-2');
    await o.voorbereiden.slaOp(JASMIJN, 'JA-2', 0, afwijzing(['andere wet']));
    await o.voorbereiden.biedAan(JASMIJN, 'JA-2', 1);
    await o.besluiten.stelVast(JAMILA, 'JA-2', VERSIES);
    expect(o.opslag.berichten).toEqual([]);

    const brief = await o.perPost.openBrief(JASMIJN, 'JA-2');
    expect(Object.keys(brief).sort()).toEqual([...AFWIJZINGSBRIEF_VELDEN].sort());
    expect(brief).toMatchObject({ aan: 'Olga Synthetisch', gronden: [{ artikel: 'art. 1.2 lid 1' }] });
    o.opslag.audit = [];
    await o.perPost.legVerzendingVast(JASMIJN, 'JA-2', '2027-03-15');
    expect(o.audit()).toEqual(['u-jasmijn: verzending vastleggen jeugdbesluit JA-2']);
    expect((await o.zaken.inzien(JASMIJN, 'JA-2')).taken).toEqual([]);
  });
});
