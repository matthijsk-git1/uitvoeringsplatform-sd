import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { tekstVoor } from '../../wmo-melding/domain/kennisgeving.js';
import { AFWIJZINGSTEKST_VELDEN } from '../domain/beschikking.js';
import { AFWIJZINGSBRIEF_VELDEN } from './beschikking-per-post.js';
import { BeschikkingGeweigerd, StandVeranderd } from './dossier.js';
import {
  AFWIJZING,
  ALLEEN_TOETSER,
  CONCEPT,
  FATIMA,
  fout,
  klaarVoorVaststellen,
  metAanvraag,
  opzet,
  TARA,
  vastgesteldVoorDePost,
  zoalsFatimaHetZiet,
} from './vaststellen.testhulp.js';

// R-088 Een aanvraag afwijzen (docs/context/wmo-aanvraag/regels.md; ADR-0055). Kees (P-1) vroeg op 2027-02-08 hulp bij het huishouden aan (A-1 bij
// M-1). Tegen de echte database: beschikking.integratie.test.ts.
const VERSIES = { versie: 1, verslagversie: 1 };

describe('R-088 een aanvraag afwijzen', () => {
  it('GC-305: een afwijzing via het portaal, zonder datum, omvang of aanbieder, en zonder toewijzing', async () => {
    const o = opzet();
    // Voor een afwijzing is geen BSN en geen BRP nodig: er gaat niets naar een aanbieder.
    o.opslag.bsns.clear();
    o.formaat.weiger = true;

    // 1. Zonder concept is er geen uitkomst.
    const begin = await zoalsFatimaHetZiet(o);
    expect(begin).toMatchObject({
      concept: null,
      vast: { uitkomst: null },
      aanvraag: { beslistermijn: { einddatum: '2027-02-22' } },
    });
    expect(begin.afwijzingsgronden).toEqual([
      { grond: 'eigen mogelijkheden', artikel: 'art. 2.3.5 lid 3', kan: true },
      { grond: 'andere wet', artikel: 'art. 2.3.5 lid 6', kan: true },
      { grond: 'andere gemeente', artikel: 'art. 2.3.5 lid 1 onder a', kan: true },
      { grond: 'werkt niet mee', artikel: 'art. 2.3.8 lid 3', kan: true },
    ]);

    // 2. Wat ontbreekt, noemt het systeem.
    const leeg = await o.voorbereiden.opslaan(FATIMA, 'M-1', { uitkomst: 'afwijzing' }, null);
    expect(leeg).toMatchObject({ vast: { uitkomst: 'afwijzing' }, concept: { versie: 1, uitkomst: 'afwijzing' } });
    const onvolledig = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES));
    expect(onvolledig).toBeInstanceOf(BeschikkingGeweigerd);
    expect(onvolledig).toMatchObject({
      reden: 'onvolledig',
      ontbreekt: ['gronden', 'motivering', 'steuntOpAfwijkendeGegevens'],
    });

    // 3. Een ingangsdatum meesturen kan niet.
    const gemengd = await fout(
      o.voorbereiden.opslaan(FATIMA, 'M-1', { ...AFWIJZING, ingangsdatum: CONCEPT.ingangsdatum }, 1),
    );
    expect(gemengd).toMatchObject({ reden: 'afwijzing met gegevens van een toekenning' });
    expect(o.opslag.versies).toHaveLength(1);

    // 4. Aanbieden, goedkeuren en vaststellen op 2027-02-18.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', AFWIJZING, 1);
    const aangeboden = metAanvraag(await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 1 }));
    expect(aangeboden.stand).toBe('wacht op toets');
    expect(o.opslag.aanbiedingen).toMatchObject([{ volgnummer: 2, aanbod: null }]);
    const voorTara = await o.besluiten.inzien(TARA, 'A-1');
    expect(voorTara).toMatchObject({ aanbod: null, reactieverzoeken: [], concept: { uitkomst: 'afwijzing' } });
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 2, verslagversie: 1 });
    o.opslag.audit = [];
    o.klok.nu = '2027-02-18T10:00:00.000Z';
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 2, verslagversie: 1 });

    expect(o.opslag.berichten).toMatchObject([
      {
        soort: 'beschikking',
        bezwaarTot: '2027-04-01',
        inhoud: {
          uitkomst: 'afwijzing',
          dagtekening: '2027-02-18',
          besluit: 'Wij wijzen uw aanvraag van 8 februari 2027 voor hulp bij het huishouden af.',
          gronden: [{ grond: 'eigen mogelijkheden', artikel: 'art. 2.3.5 lid 3' }],
          motivering: AFWIJZING.motivering,
          bezwaarTot: '2027-04-01',
        },
      },
    ]);
    const inhoud = o.opslag.berichten[0]?.inhoud as object;
    expect(Object.keys(inhoud).sort()).toEqual([...AFWIJZINGSTEKST_VELDEN, 'bezwaarTot'].sort());

    // 5. De melding is klaar, en er gaat niets naar een aanbieder.
    expect(o.opslag.meldingen).toMatchObject([{ id: 'M-1', status: 'afgerond' }]);
    expect([o.opslag.toewijzingen, o.opslag.uitgaand, o.formaat.gemaakt]).toEqual([[], [], []]);
    expect(await zoalsFatimaHetZiet(o)).toMatchObject({
      stand: 'bekendgemaakt',
      aanbod: null,
      toewijzing: null,
    });

    // 6. De mail en de auditregels zeggen niet dat het een afwijzing is.
    const mail = tekstVoor({ soort: 'beschikking', bezwaarTot: kalenderdatum('2027-04-01') });
    expect(JSON.stringify(mail)).not.toMatch(/afwijz|afgewezen/i);
    expect(o.audit()).toEqual([
      'T-1: vaststellen en bekendmaken beschikking A-1 (besluit nemen)',
      'C-15: raadplegen beschikking A-1 (besluit voorbereiden)',
    ]);
    expect(JSON.stringify(o.opslag.audit)).not.toMatch(/afwijz|eigen mogelijkheden/i);

    // 7. Geen dag van bekendmaken van een toekenning, dus geen categorie: bewaring.integratie.test.ts.
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { uitkomst: 'afwijzing' } }]);
  });

  it('GC-306: wie niet meewerkt: wat er gevraagd is en wanneer, en een besluit per post', async () => {
    const o = opzet();
    o.klok.nu = '2027-02-17T10:00:00.000Z';
    const afwijzing = { gronden: ['werkt niet mee'], steuntOpAfwijkendeGegevens: false };

    // 1. Zonder wat en wanneer kan aanbieden niet.
    await o.voorbereiden.opslaan(FATIMA, 'M-1', { ...AFWIJZING, afwijzing }, null);
    expect(await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES))).toMatchObject({
      reden: 'onvolledig',
      ontbreekt: ['gevraagd', 'gevraagdOp'],
    });

    // 2. Een dag die niet kan. De melding is van 2027-01-11.
    for (const [dag, reden] of [
      ['2027-01-10', 'dag van vragen voor de melding'],
      ['2027-02-18', 'dag van vragen in de toekomst'],
    ] as const) {
      const invoer = { ...AFWIJZING, afwijzing: { ...afwijzing, gevraagdOp: [dag] } };
      expect(await fout(o.voorbereiden.opslaan(FATIMA, 'M-1', invoer, 1))).toMatchObject({ reden });
    }

    // 3 en 4. De brief, vastgesteld en verstuurd op 2027-02-17.
    o.opslag.versies = [];
    await vastgesteldVoorDePost(o, {
      ...AFWIJZING,
      afwijzing: {
        ...afwijzing,
        gevraagd: 'Een medisch onderzoek om de omvang te bepalen.',
        gevraagdOp: ['2027-02-09', '2027-02-12'],
      },
    });
    o.opslag.beschikkingen = [];
    o.klok.nu = '2027-02-17T10:00:00.000Z';
    await o.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(await zoalsFatimaHetZiet(o)).toMatchObject({
      stand: 'vastgesteld, nog te versturen',
      aanvraag: { beslistermijn: { einddatum: '2027-02-22' } },
    });
    const brief = await o.perPost.openBrief(FATIMA, 'M-1');
    expect(Object.keys(brief).sort()).toEqual([...AFWIJZINGSBRIEF_VELDEN].sort());
    expect(brief).toMatchObject({
      aan: 'Kees de Hoop',
      dagtekening: '2027-02-17',
      gevraagd: 'Een medisch onderzoek om de omvang te bepalen.',
      gronden: [
        { artikel: 'art. 2.3.8 lid 3', uitleg: expect.stringContaining('9 februari 2027 en 12 februari 2027') },
      ],
    });
    expect(await o.perPost.legVerzendingVast(FATIMA, 'M-1', '2027-02-17')).toMatchObject({ bezwaarTot: '2027-03-31' });
    expect(o.opslag.meldingen).toMatchObject([{ status: 'afgerond' }]);
    expect([o.opslag.toewijzingen, o.opslag.uitgaand]).toEqual([[], []]);
  });

  it('GC-307: een andere gemeente kan bij hulp bij het huishouden, niet bij opvang; een andere aanbieder verandert niets', async () => {
    const o = opzet();
    o.klok.nu = '2027-02-16T10:00:00.000Z';
    const andereGemeente = {
      ...AFWIJZING,
      afwijzing: { gronden: ['andere gemeente'], steuntOpAfwijkendeGegevens: false },
    };

    // 2. Een product met categorie `16`: opvang is er voor elke ingezetene van Nederland.
    const opvang = opzet();
    opvang.opslag.aanvragen = opvang.opslag.aanvragen.map((a) => ({ ...a, id: 'A-2' }));
    opvang.opslag.wijzigProduct('hulp-bij-het-huishouden', { categorie: '16', code: 'VO16' });
    expect((await zoalsFatimaHetZiet(opvang)).afwijzingsgronden).toContainEqual({
      grond: 'andere gemeente',
      artikel: 'art. 2.3.5 lid 1 onder a',
      kan: false,
    });
    expect(await fout(opvang.voorbereiden.opslaan(FATIMA, 'M-1', andereGemeente, null))).toMatchObject({
      reden: 'grond kan niet bij opvang of beschermd wonen',
    });
    expect(opvang.opslag.versies).toEqual([]);

    // 1. Bij hulp bij het huishouden kan ze.
    const opgeslagen = metAanvraag(await o.voorbereiden.opslaan(FATIMA, 'M-1', andereGemeente, null));
    expect(opgeslagen.vast.wettelijkVoorschrift).toBe('Wmo 2015, art. 2.3.5 lid 1 onder a');
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES);

    // 3. Een andere aanbieder, een gestopt product, of helemaal geen product meer: de aanbieding blijft staan.
    o.opslag.wijzigProduct('hulp-bij-het-huishouden', { aanbieder: 'aanbieder-noord', code: 'NH01' });
    expect((await zoalsFatimaHetZiet(o)).stand).toBe('wacht op toets');
    o.opslag.stopProduct('hulp-bij-het-huishouden', kalenderdatum('2027-02-16'));
    expect((await zoalsFatimaHetZiet(o)).stand).toBe('wacht op toets');
    o.opslag.producten.delete('hulp-bij-het-huishouden');
    expect(await o.besluiten.lijst(ALLEEN_TOETSER)).toMatchObject({
      besluiten: [{ aanvraag: 'A-1', stand: 'wacht op toets' }],
    });
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', VERSIES);
    await o.vaststellen.stelVast(TARA, 'A-1', VERSIES);
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { uitkomst: 'afwijzing' } }]);
  });

  it('werd de voorziening na het opslaan opvang, dan klopt het artikel niet meer: eerst opnieuw opslaan', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', AFWIJZING, null);
    o.opslag.wijzigProduct('hulp-bij-het-huishouden', { categorie: '16', code: 'VO16' });

    const geweigerd = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', VERSIES));
    expect(geweigerd).toBeInstanceOf(StandVeranderd);
    expect(geweigerd).toMatchObject({ reden: 'aanbod veranderd' });

    // Dezelfde invoer is nu een nieuwe versie, met het andere lid.
    const opnieuw = await o.voorbereiden.opslaan(FATIMA, 'M-1', AFWIJZING, 1);
    expect(opnieuw).toMatchObject({
      concept: { versie: 2 },
      vast: { wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 4' },
    });
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 1 });
  });

  it('een nieuw verslag en een andere ondertekening laten ook een afwijzing vervallen', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o, AFWIJZING);
    o.opslag.stelIn({ functie: 'afdelingshoofd Wmo' });
    expect(await zoalsFatimaHetZiet(o)).toMatchObject({ stand: 'aanbieding vervallen' });
  });

  it('van afwijzen terug naar toekennen: een nieuwe versie, en daarna gewoon een toewijzing', async () => {
    const o = opzet();
    await o.voorbereiden.opslaan(FATIMA, 'M-1', AFWIJZING, null);
    await o.voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, 1);
    await o.voorbereiden.aanbieden(FATIMA, 'M-1', { versie: 2, verslagversie: 1 });
    await o.besluiten.keurGoed(ALLEEN_TOETSER, 'A-1', { versie: 2, verslagversie: 1 });
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 2, verslagversie: 1 });
    expect(o.opslag.toewijzingen).toHaveLength(1);
    expect(o.opslag.beschikkingen).toMatchObject([{ inhoud: { uitkomst: 'toekenning in natura' } }]);
  });
});
