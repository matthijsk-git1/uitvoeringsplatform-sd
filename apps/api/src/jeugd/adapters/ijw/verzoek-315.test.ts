import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { TESTKINDEREN } from '../../../personen/adapters/testinwoners.js';
import { VERWIJZERTYPES } from '../../domain/verzoek.js';
import { IjwBerichten } from './ijw-berichten.js';
import type { VerzoekVanAanbieder } from './verzoek-315.js';
import { IjwXsd } from './xsd.js';

// R-110 van jeugd, concept-cases GC-350 en GC-351: de JW315 lezen en met een JW316 beantwoorden, tegen de XSD's van iJw 3.2 (B-062).

const kind = Object.values(TESTKINDEREN)[0] as (typeof TESTKINDEREN)[keyof typeof TESTKINDEREN];
const VJ33: VerzoekVanAanbieder = {
  afzender: '00000001',
  ontvanger: '0518',
  identificatie: 'DB-2027-1',
  dagtekening: '2027-02-03',
  kind: { bsn: kind.bsn, geboortedatum: '2018-06-01', geslachtsnaam: 'Jansen', voornamen: 'Kai' },
  gezagsdragerBekend: false,
  producten: [
    {
      referentie: 'DB-77',
      categorie: '45',
      code: 'VJ45',
      ingangsdatum: kalenderdatum('2027-02-15'),
      einddatum: kalenderdatum('2027-08-14'),
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
      budget: null,
      verwijzer: { type: 'huisarts', naam: 'Huisartsenpraktijk De Linde', code: '01000001' },
      commentaar: 'Past op dinsdag.',
    },
  ],
};
const product = VJ33.producten[0] as VerzoekVanAanbieder['producten'][number];

let xsd: IjwXsd;
let berichten: IjwBerichten;
beforeAll(() => {
  xsd = IjwXsd.laad();
  berichten = new IjwBerichten(xsd);
});
afterAll(() => xsd?.sluit());

describe('de JW315 lezen', () => {
  it('geeft wat de aanbieder vroeg, zonder de naam van het kind', () => {
    const xml = berichten.maakVerzoekbericht(VJ33);
    expect(xml).toContain('<BerichtCode>446</BerichtCode>');
    expect(berichten.leesVerzoekbericht(xml)).toEqual({
      ...VJ33,
      kind: { bsn: kind.bsn, geboortedatum: '2018-06-01' },
    });
  });

  it('wat mag ontbreken, is null; elk type verwijzer wordt herkend', () => {
    const producten = VERWIJZERTYPES.map((type, i) => ({
      ...product,
      referentie: `R-${i}`,
      categorie: null,
      code: null,
      einddatum: null,
      omvang: null,
      budget: i === 0 ? 1250 : null,
      verwijzer: { type, naam: null, code: null },
      commentaar: null,
    }));
    const gelezen = berichten.leesVerzoekbericht(
      berichten.maakVerzoekbericht({ ...VJ33, gezagsdragerBekend: null, producten }),
    );
    expect(gelezen?.producten).toEqual(producten);
    expect(gelezen?.gezagsdragerBekend).toBeNull();
  });

  it('het commentaar over het kind komt bij dat over het product', () => {
    const xml = berichten
      .maakVerzoekbericht(VJ33)
      .replace('<AangevraagdeProducten>', '<Commentaar>Bel de ouder na vieren.</Commentaar><AangevraagdeProducten>');
    expect(berichten.leesVerzoekbericht(xml)?.producten[0]?.commentaar).toBe(
      'Bel de ouder na vieren.\n\nPast op dinsdag.',
    );
  });

  it.each([
    ['een verplicht element ontbreekt', (xml: string) => xml.replace(/<Geslacht>.*<\/Geslacht>/, '')],
    ['een datum buiten de kalender', (xml: string) => xml.replace('2027-02-15', '12027-02-15')],
  ])('niet geldig (%s): geen verzoek, wel van wie het is', (_, maakKapot) => {
    const xml = maakKapot(berichten.maakVerzoekbericht(VJ33));
    expect(berichten.leesVerzoekbericht(xml)).toBeNull();
    expect(berichten.kenmerkVan(xml)).toEqual({
      afzender: '00000001',
      ontvanger: '0518',
      identificatie: 'DB-2027-1',
      dagtekening: '2027-02-03',
    });
  });

  it.each([
    ['geen XML', () => 'dit is geen XML'],
    ['een DTD', (xml: string) => xml.replace('<Bericht', '<!DOCTYPE Bericht []><Bericht')],
    ['geen afzender', (xml: string) => xml.replace('<Afzender>00000001', '<Afzender>AGB')],
    ['een te lange identificatie', (xml: string) => xml.replace('DB-2027-1', 'DB-2027-12345')],
    ['een onmogelijke dagtekening', (xml: string) => xml.replace('2027-02-03', '2027-02-30')],
  ])('%s: niet te lezen van wie het is', (_, maakKapot) => {
    expect(berichten.kenmerkVan(maakKapot(berichten.maakVerzoekbericht(VJ33)))).toBeUndefined();
  });
});

describe('de JW316', () => {
  const { afzender, ontvanger, identificatie, dagtekening } = VJ33;
  const kop = { afzender, ontvanger, identificatie, dagtekening };
  it.each([[[]], [['0001']]])('neemt de kop van het verzoek over, met de codes %j', (retourcodes) => {
    const xml = berichten.maakAntwoordOpVerzoek({
      ...kop,
      identificatieRetour: '12',
      dagtekeningRetour: '2027-02-03',
      retourcodes,
    });
    expect(xml).toContain('<BerichtCode>447</BerichtCode>');
    expect(xml).toContain('<Afzender>00000001</Afzender><Ontvanger>0518</Ontvanger>');
    expect(xml.includes('<RetourCode>0001</RetourCode>')).toBe(retourcodes.length > 0);
    expect(berichten.neemtAan(xml)).toBe(true);
    expect(berichten.neemtAan(berichten.maakVerzoekbericht(VJ33))).toBe(false);
  });
});
