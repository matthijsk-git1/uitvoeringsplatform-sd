import { afterAll, beforeAll, expect, it } from 'vitest';
import { BeschikkingVoorbereiden } from '../../application/beschikking-voorbereiden.js';
import { ToewijzingBijBekendmaken } from '../../application/toewijzing-bij-bekendmaken.js';
import { CONCEPT, FATIMA, KEES, opzet } from '../../application/vaststellen.testhulp.js';
import { IwmoBerichten } from './iwmo-berichten.js';
import { IwmoXsd } from './xsd.js';

// R-028 en R-031 (AUD-024): de proef bij het aanbieden, met de echte XML en de XSD van iWmo 3.2 (B-056).

let xsd: IwmoXsd;
beforeAll(() => {
  xsd = IwmoXsd.laad();
});
afterAll(() => xsd?.sluit());

async function biedAan(straat: string) {
  const o = opzet();
  const { bsn, ...inDeBrp } = KEES;
  const brp = {
    bevraag: async (_gemeente: string, nummer: string) => (nummer === bsn ? { ...inDeBrp, straat } : undefined),
  };
  const voorbereiden = new BeschikkingVoorbereiden(
    o.opslag,
    () => o.klok.nu,
    new ToewijzingBijBekendmaken(() => 'TW-1', brp, new IwmoBerichten(xsd)),
  );
  await voorbereiden.opslaan(FATIMA, 'M-1', CONCEPT, null);
  o.opslag.audit = [];
  const uitkomst = await voorbereiden
    .aanbieden(FATIMA, 'M-1', { versie: 1, verslagversie: 1 })
    .catch((f: unknown) => f);
  return { uitkomst, o };
}

it('GC-220: een straatnaam van 24 tekens past in het bericht aan de aanbieder; met 25 tekens weigert het aanbieden', async () => {
  // 1. (a)
  const past = await biedAan('S'.repeat(24));
  expect(past.uitkomst).toMatchObject({ stand: 'wacht op toets' });
  expect(past.o.opslag.toewijzingen).toEqual([]);
  expect(past.o.opslag.uitgaand).toEqual([]);

  // 2. (b)
  const teLang = await biedAan('S'.repeat(25));
  expect(teLang.uitkomst).toMatchObject({ reden: 'bericht niet geldig' });
  expect(teLang.o.opslag.aanbiedingen).toEqual([]);
  expect(teLang.o.regels()).toEqual([
    {
      actor: 'C-15',
      actortype: 'medewerker',
      handeling: 'beschikking voorbereiden geweigerd',
      objecttype: 'beschikking',
      objectId: 'A-1',
      doel: 'besluit voorbereiden',
    },
  ]);
});
