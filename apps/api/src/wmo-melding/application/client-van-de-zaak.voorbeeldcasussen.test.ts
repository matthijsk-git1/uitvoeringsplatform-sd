import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { cliëntOmTeTonen } from './client-van-de-zaak.js';
import { DocumentenBekijken } from './documenten-consulent.js';
import { GeheugenDocumentopslag } from './geheugen-documentopslag.testhulp.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-052: van wie de zaak is. Synthetische gegevens [A]; de BSN is een gereserveerd testnummer.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const M1: MeldingGegevens = {
  id: 'M-1',
  zaaknummer: '2027-000001',
  meldingsdatum: '2026-10-19',
  toegewezenAan: 'C-15',
  status: 'in behandeling',
  team: 'T-V1',
};
/** Zoals een opslag die per ongeluk meer meegeeft. */
const KEES = {
  voornamen: 'Kees',
  achternaam: 'de Hoop',
  geboortedatum: '1967-04-19',
  bsn: TESTBSN_A,
  straat: 'Synthetisch: Voorbeeldstraat',
};

function opzet() {
  const verslagen = new GeheugenVerslagopslag();
  verslagen.meldingen = [M1];
  verslagen.cliënten.set('M-1', 'P-1');
  verslagen.personen.set('P-1', KEES);
  const documenten = new GeheugenDocumentopslag();
  documenten.meldingen = [M1];
  documenten.betrokkenheden = [{ melding: 'M-1', persoon: 'P-1', rol: 'cliënt' }];
  documenten.personen.set('P-1', KEES);
  const verslag = new ConceptInzien(verslagen, () => kalenderdatum('2027-01-20'));
  const lijst = new DocumentenBekijken(documenten, documenten, () => kalenderdatum('2027-01-20'));
  return {
    openAlles: (medewerker: typeof C15) => [
      () => verslag.inzien(medewerker, 'M-1'),
      () => lijst.lijst(medewerker, 'M-1'),
    ],
    regels: () => [...verslagen.audit, ...documenten.audit].map((a) => a.regel),
  };
}

describe('R-052: alleen de consulent van de zaak ziet van wie ze is', () => {
  it('GC-245: naam en geboortedatum met een auditregel, ook zonder verslag en documenten; een ander krijgt niets', async () => {
    const { openAlles, regels } = opzet();

    for (const open of openAlles(C15)) {
      const antwoord = await open();
      expect(antwoord.cliënt).toEqual({ naam: 'Kees de Hoop', geboortedatum: '1967-04-19' });
      expect(JSON.stringify(antwoord)).not.toContain(TESTBSN_A);
      expect(JSON.stringify(antwoord)).not.toContain('Voorbeeldstraat');
    }
    const regel = { objecttype: 'melding', objectId: 'M-1', actortype: 'medewerker', doel: 'onderzoek' };
    const gezien = { ...regel, handeling: 'raadplegen', actor: 'C-15' };
    expect(regels()).toEqual([gezien, gezien]);

    for (const open of openAlles(C20)) await expect(open()).rejects.toBeInstanceOf(MeldingNietGevonden);
    const geweigerd = { ...regel, handeling: 'raadplegen geweigerd', actor: 'C-20' };
    expect(regels()).toHaveLength(4);
    expect(regels().filter((r) => r.actor === 'C-20')).toEqual([geweigerd, geweigerd]);
  });

  it.each([
    [null, null],
    [{ voornamen: null, achternaam: null, geboortedatum: null }, null],
    [{ voornamen: null, achternaam: 'Zaal', geboortedatum: null }, 'Zaal'],
  ])('onbekend blijft null, zodat het scherm dat kan zeggen: %j', (persoon, naam) => {
    expect(cliëntOmTeTonen(persoon)).toEqual({ naam, geboortedatum: null });
  });
});
