import { describe, expect, it } from 'vitest';
import { BeschikkingGeweigerd } from './dossier.js';
import { CONCEPT, FATIMA, fout, opzet } from './vaststellen.testhulp.js';

// AUD-024 (R-028, R-031; ADR-0038, aanvulling 2026-12-24): bij het aanbieden maakt het systeem een proef van het bericht aan de
// aanbieder. Wat daar niet in past, ziet de consulent dus vóór de toets, en niet pas de besluitvormer.

const AANBIEDEN = { versie: 1, verslagversie: 1 };
const GEWEIGERD = 'C-15: beschikking voorbereiden geweigerd beschikking A-1 (besluit voorbereiden)';

async function metConcept(concept: object = CONCEPT) {
  const o = opzet();
  await o.voorbereiden.opslaan(FATIMA, 'M-1', concept, null);
  o.opslag.audit = [];
  return o;
}

type Opzet = ReturnType<typeof opzet>;

describe('R-028 aanbieden met een proef van het bericht aan de aanbieder', () => {
  it.each([
    [
      'het bericht past niet in het formaat, zoals bij een straatnaam van 25 tekens',
      (o: Opzet) => {
        o.formaat.weiger = true;
      },
      'bericht niet geldig',
    ],
    ['de cliënt heeft geen BSN', (o: Opzet) => o.opslag.bsns.clear(), 'cliënt zonder BSN'],
    [
      'de BRP kent de cliënt niet',
      (o: Opzet) => {
        o.brp.personen = { vlietdorp: {} };
      },
      'cliënt niet in de BRP',
    ],
    ['de voorziening heeft geen product', (o: Opzet) => o.opslag.producten.clear(), 'gemeente niet ingesteld'],
    [
      'de gemeente heeft geen gemeentecode',
      (o: Opzet) => {
        if (o.opslag.instelling) o.opslag.instelling = { ...o.opslag.instelling, gemeentecode: null };
      },
      'gemeente niet ingesteld',
    ],
  ] as const)('%s: geweigerd met een vaste reden en een auditregel', async (_naam, breek, reden) => {
    const o = await metConcept();
    breek(o);

    const antwoord = await fout(o.voorbereiden.aanbieden(FATIMA, 'M-1', AANBIEDEN));

    expect(antwoord).toBeInstanceOf(BeschikkingGeweigerd);
    expect(antwoord).toMatchObject({ reden });
    expect(o.opslag.aanbiedingen).toEqual([]);
    expect(o.audit()).toEqual([GEWEIGERD]);
  });

  it('het bericht past: aangeboden, en van de proef blijft niets staan', async () => {
    const o = await metConcept();

    const na = await o.voorbereiden.aanbieden(FATIMA, 'M-1', AANBIEDEN);

    expect(na).toMatchObject({ stand: 'wacht op toets' });
    expect(o.opslag.toewijzingen).toEqual([]);
    expect(o.opslag.uitgaand).toEqual([]);
    expect(o.opslag.laatsteBerichtidentificatie).toBe(0);
    expect(o.audit()).toEqual(['C-15: beschikking voorbereiden beschikking A-1 (besluit voorbereiden)']);
  });

  it('niet via het berichtenverkeer: geen proef, ook als het bericht niet zou passen', async () => {
    const o = await metConcept({
      ...CONCEPT,
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden: past niet in het bericht.',
    });
    o.formaat.weiger = true;
    o.opslag.bsns.clear();

    expect(await o.voorbereiden.aanbieden(FATIMA, 'M-1', AANBIEDEN)).toMatchObject({ stand: 'wacht op toets' });
    expect(o.formaat.gemaakt).toEqual([]);
  });
});
