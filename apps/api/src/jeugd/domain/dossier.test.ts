import { describe, expect, it } from 'vitest';
import type { Bewaarcategorie, Vastleggingsspoor } from '../../archief/domain/bewaartermijn.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bewaringVanDossier, watNogOpenstaat } from './dossier.js';

// R-046 Het dossier sluiten en bewaren (docs/context/jeugd/regels.md), met concept-case V-J20. Alles verzonnen.

const KLAAR = { bekendgemaakt: true, toewijzing: 'geaccepteerd', mailOpen: false, taken: [] } as const;

describe('wat het sluiten tegenhoudt', () => {
  it('na een geaccepteerde toewijzing staat er niets meer open', () => {
    expect(watNogOpenstaat(KLAAR)).toEqual([]);
  });

  it.each(['afgekeurd', 'uitgebleven', 'geen bericht', 'ingetrokken'] as const)(
    'een toewijzing die %s is, houdt alleen tegen zolang haar taak openstaat',
    (toewijzing) => {
      expect(watNogOpenstaat({ ...KLAAR, toewijzing })).toEqual([]);
      expect(watNogOpenstaat({ ...KLAAR, toewijzing, taken: ['toewijzing: afgekeurd'] })).toEqual(['open taak']);
    },
  );

  it.each(['klaargezet', 'verzonden'] as const)(
    'een bericht dat %s is, moet eerst zijn antwoord hebben',
    (toewijzing) => {
      expect(watNogOpenstaat({ ...KLAAR, toewijzing })).toEqual(['toewijzing onderweg']);
    },
  );

  it('noemt alles wat openstaat', () => {
    const open = { bekendgemaakt: false, toewijzing: null, mailOpen: true, taken: ['andere ouder'] } as const;
    expect(watNogOpenstaat(open)).toEqual(['besluit niet bekendgemaakt', 'mail niet verstuurd', 'open taak']);
  });

  it('dat het kind twaalf is geworden, houdt niets tegen: dat gaat nooit meer over', () => {
    expect(watNogOpenstaat({ ...KLAAR, taken: ['kind twaalf geworden'] })).toEqual([]);
  });
});

describe('de bewaartermijn (V-J20)', () => {
  const JEUGD: Bewaarcategorie = {
    nummer: '8.1.2',
    omschrijving: 'Individuele jeugdhulpvoorziening verstrekt',
    bewaartermijnJaren: 20,
    grondslag: 'Selectielijst 2020, 8.1.2',
    resultaat: 'verstrekt',
  };
  const spoor = (dag: string, handeling = 'dossier sluiten'): Vastleggingsspoor => ({
    tijdstip: `${dag}T10:00:00.000Z`,
    handeling,
    actortype: 'medewerker',
    objecttype: 'jeugdaanvraag',
    doel: 'jeugdhulp beoordelen',
  });
  const vandaag = kalenderdatum('2028-01-10');
  const bewaring = (einddatum: string | null, dag = '2027-03-22', categorieen = [JEUGD]) =>
    bewaringVanDossier(false, einddatum === null ? null : kalenderdatum(einddatum), [spoor(dag)], categorieen, vandaag);

  it('twintig jaar begint op de einddatum van de toekenning als het dossier eerder dichtging', () => {
    expect(bewaring('2027-09-30')).toEqual({
      categorie: { nummer: '8.1.2', omschrijving: 'Individuele jeugdhulpvoorziening verstrekt' },
      grondslag: 'Selectielijst 2020, 8.1.2',
      bewaartermijnJaren: 20,
      laatsteWijziging: '2027-03-22',
      vroegsteDagVanVernietigen: '2047-09-30',
    });
  });

  it('en op de laatste vastlegging als die later is; een raadpleging daarna telt niet', () => {
    const sporen = [spoor('2027-10-05'), spoor('2027-12-01', 'raadplegen')];
    expect(bewaringVanDossier(false, kalenderdatum('2027-09-30'), sporen, [JEUGD], vandaag)).toMatchObject({
      laatsteWijziging: '2027-10-05',
      vroegsteDagVanVernietigen: '2047-10-05',
    });
  });

  it('zonder einddatum is er een categorie, maar geen vroegste dag', () => {
    expect(bewaring(null)).toMatchObject({ categorie: { nummer: '8.1.2' }, vroegsteDagVanVernietigen: null });
  });

  it('zonder rij voor Jeugd is er geen categorie', () => {
    expect(bewaring('2027-09-30', '2027-03-22', [])).toBe('geen categorie');
  });

  it('een ingetrokken aanvraag heeft geen categorie, ook niet die van verstrekt (R-049)', () => {
    expect(bewaringVanDossier(true, null, [spoor('2027-03-22')], [JEUGD], vandaag)).toBe('geen categorie');
  });

  it('een dossier zonder vastlegging is een fout, nooit een te vroege dag', () => {
    expect(() => bewaringVanDossier(false, null, [], [JEUGD], vandaag)).toThrow(/geen vastlegging/);
  });
});
