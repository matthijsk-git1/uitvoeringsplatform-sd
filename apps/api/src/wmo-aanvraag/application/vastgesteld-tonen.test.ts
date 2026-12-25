import { describe, expect, it } from 'vitest';
import { FATIMA, klaarVoorVaststellen, opzet, TARA, vastgesteldVoorDePost } from './vaststellen.testhulp.js';

// R-030 Wat is vastgesteld, verandert niet meer; ook niet op het scherm van de consulent (AUD-074,
// docs/context/wmo-aanvraag/regels.md). De werkplek toont dan de vaste delen zoals ze in de beschikking staan, en niet
// de inrichting en het verslag van vandaag. De toetser en de besluitvormer openen een vastgesteld besluit niet meer.
type Opzet = ReturnType<typeof opzet>;

const VAN_TOEN = {
  namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
  mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  verslag: { versie: 1, verstrektOp: '2027-02-01T09:00:00.000Z' },
};
const VAN_NU = {
  namens: 'namens het college van burgemeester en wethouders van Vlietdorp, afdelingshoofd Zorg',
  mandaatbesluit: 'Mandaatbesluit Vlietdorp 2027 (synthetisch)',
  verslag: { versie: 2, verstrektOp: '2027-02-20T09:00:00.000Z' },
};

/** De gemeente wijzigt het mandaat, en een verwerkte correctie geeft een nieuwe versie van het verslag. */
function veranderDeInrichting({ opslag }: Opzet): void {
  if (opslag.instelling === undefined) throw new Error('De geheugenopslag heeft geen instelling');
  opslag.instelling = {
    ...opslag.instelling,
    functie: 'afdelingshoofd Zorg',
    mandaatbesluit: VAN_NU.mandaatbesluit,
  };
  opslag.verslagen.set('M-1', { verslag: 'V-1', ...VAN_NU.verslag, onderwerpen: [] });
}

async function vasteDelen(o: Opzet) {
  const beeld = await o.voorbereiden.inzien(FATIMA, 'M-1');
  if (beeld.aanvraag === null) throw new Error('Er is een aanvraag');
  return { stand: beeld.stand, vast: beeld.vast };
}

describe('R-030: na een wijziging van de inrichting ziet de consulent', () => {
  it('bij een bekendgemaakt besluit de ondertekening die de inwoner kreeg', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);
    await o.vaststellen.stelVast(TARA, 'A-1', { versie: 1, verslagversie: 1 });
    const ervoor = (await vasteDelen(o)).vast;

    veranderDeInrichting(o);

    const erna = await vasteDelen(o);
    expect(erna).toMatchObject({ stand: 'bekendgemaakt', vast: VAN_TOEN });
    expect(erna.vast).toEqual(ervoor);
    const [bekend] = o.opslag.beschikkingen;
    expect(erna.vast).toMatchObject({ namens: bekend?.inhoud.namens, mandaatbesluit: bekend?.inhoud.mandaatbesluit });
  });

  it('bij een besluit dat nog op de post moet, hetzelfde als in de brief', async () => {
    const o = opzet();
    await vastgesteldVoorDePost(o);

    veranderDeInrichting(o);

    expect(await vasteDelen(o)).toMatchObject({ stand: 'vastgesteld, nog te versturen', vast: VAN_TOEN });
    expect(await o.perPost.openBrief(FATIMA, 'M-1')).toMatchObject(VAN_TOEN);
  });

  it('zolang er niet is vastgesteld wel de inrichting van nu: daarmee wordt het besluit genomen', async () => {
    const o = opzet();
    await klaarVoorVaststellen(o);

    veranderDeInrichting(o);

    expect((await vasteDelen(o)).vast).toMatchObject(VAN_NU);
  });
});
