import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import { TESTINWONERS } from '../../../personen/adapters/testinwoners.js';
import type { Toewijzingsbericht } from '../../../berichtenverkeer/domain/toewijzingsbericht.js';
import { IwmoBerichten } from '../iwmo/iwmo-berichten.js';
import { IwmoXsd } from '../iwmo/xsd.js';
import { type Gedrag, NagebootsteKeten } from '../../../berichtenverkeer/adapters/keten/nagebootste-keten.js';

// De nagebootste keten (ADR-0038, optie 5A): de vier antwoorden, met de echte XSD's van iWmo 3.2 (B-056; ADR-0039:
// ontbreken ze, dan faalt deze test met de aanwijzing om `bash scripts/ci/iwmo-xsd.sh` te draaien).

const vlietdorp = 'vlietdorp' as GemeenteId;
const kees = TESTINWONERS.kees;

/** GC-161: Kees de Hoop, hulp bij het huishouden, 3 uur per week, bekendgemaakt op 2027-02-15. */
const VK4: Toewijzingsbericht = {
  afzender: '0518',
  ontvanger: '00000001',
  identificatie: '41',
  dagtekening: '2027-02-15',
  client: {
    bsn: kees.bsn,
    geboortedatum: kees.geboortedatum,
    geslacht: 'man',
    naam: { geslachtsnaam: 'Hoop', voorvoegsel: 'de', voornamen: kees.voornamen },
    adres: { straat: kees.straat, huisnummer: 135, postcode: kees.postcode, plaats: kees.woonplaats },
  },
  product: {
    toewijzingsnummer: 1,
    categorie: '01',
    code: 'VH01',
    toewijzingsdatum: '2027-02-15',
    toewijzingstijd: '11:00:00',
    ingangsdatum: '2027-03-01',
    einddatum: '2027-08-31',
    omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  },
};

let xsd: IwmoXsd;
let berichten: IwmoBerichten;
let inhoud: string;

beforeAll(() => {
  xsd = IwmoXsd.laad();
  berichten = new IwmoBerichten(xsd);
  inhoud = berichten.maakToewijzingsbericht(VK4);
});

afterAll(() => {
  xsd?.sluit();
});

function keten(gedrag: Gedrag, xml = inhoud) {
  const gevraagd: string[] = [];
  const nagebootst = new NagebootsteKeten(
    berichten,
    async (_, bericht) => {
      gevraagd.push(bericht);
      return gedrag;
    },
    async () => berichten.headerVanToewijzing(xml),
    () => '2027-02-16',
  );
  return { nagebootst, gevraagd };
}

const bericht = () => ({ id: 'UB-1', identificatie: '41', inhoud });

describe('de nagebootste keten (ADR-0038, optie 5A)', () => {
  it('zonder aanwijzing: aangenomen, en een goedkeurend retourbericht met de header van het heenbericht (IV028)', async () => {
    const { nagebootst, gevraagd } = keten('goedkeuren');

    expect(await nagebootst.biedAan(vlietdorp, bericht())).toBe('aangenomen');
    const retour = berichten.leesRetourbericht((await nagebootst.haalRetourOp(vlietdorp, bericht())) ?? '');

    expect(retour).toEqual({
      afzender: '0518',
      ontvanger: '00000001',
      identificatie: '41',
      dagtekening: '2027-02-15',
      identificatieRetour: 'R41',
      dagtekeningRetour: '2027-02-16',
      uitkomst: 'goedgekeurd',
      retourcodes: [],
    });
    expect(gevraagd).toEqual(['UB-1', 'UB-1']);
  });

  it('afkeuren: aangenomen, en een retourbericht met een retourcode (GC-164)', async () => {
    const { nagebootst } = keten('afkeuren');

    expect(await nagebootst.biedAan(vlietdorp, bericht())).toBe('aangenomen');
    const retour = berichten.leesRetourbericht((await nagebootst.haalRetourOp(vlietdorp, bericht())) ?? '');

    expect(retour).toMatchObject({ uitkomst: 'afgekeurd', retourcodes: ['0001'], identificatie: '41' });
  });

  it('het retourbericht bevat de cliënt niet (KB-I7)', async () => {
    const { nagebootst } = keten('afkeuren');

    const retour = (await nagebootst.haalRetourOp(vlietdorp, bericht())) ?? '';

    expect(retour).not.toContain(kees.bsn);
    expect(retour).not.toContain('Hoop');
    expect(retour).not.toContain(kees.postcode);
  });

  it('geen antwoord: aangenomen, en er komt geen retourbericht (GC-163)', async () => {
    const { nagebootst } = keten('geen antwoord');

    expect(await nagebootst.biedAan(vlietdorp, bericht())).toBe('aangenomen');
    expect(await nagebootst.haalRetourOp(vlietdorp, bericht())).toBeUndefined();
  });

  it('transportfout: het bericht komt niet aan en er is geen retourbericht (GC-167)', async () => {
    const { nagebootst } = keten('transportfout');

    expect(await nagebootst.biedAan(vlietdorp, bericht())).toBe('transportfout');
    expect(await nagebootst.haalRetourOp(vlietdorp, bericht())).toBeUndefined();
  });

  it.each([
    ['geen XML', 'dit is geen XML'],
    ['XML die niet in de XSD past', '<Bericht xmlns="http://www.istandaarden.nl/iwmo/3_2/wmo301/schema"/>'],
  ])('%s is een technische fout, zoals bij VECOZO (B-046)', async (_, kapot) => {
    const { nagebootst } = keten('goedkeuren', kapot);

    expect(await nagebootst.biedAan(vlietdorp, { ...bericht(), inhoud: kapot })).toBe('transportfout');
    expect(await nagebootst.haalRetourOp(vlietdorp, bericht())).toBeUndefined();
  });
});
