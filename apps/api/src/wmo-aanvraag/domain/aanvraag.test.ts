import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../wmo-melding/domain/kalenderdatum.js';
import { aanvragenMogelijkOp, bevestigOntvangstAanvraag, toetsRegistratie } from './aanvraag.js';

const dag = kalenderdatum;
// Melding van 2027-01-11: de onderzoekstermijn eindigt op 2027-02-22 (R-001).
const EINDE = dag('2027-02-22');

describe('R-025 de aanvraag', () => {
  describe('R-016 op de aanvraagdatum (B-001 art. 2.3.2 lid 9)', () => {
    it('het onderzoek telt vanaf de dag van de verstrekking, niet eerder', () => {
      expect(aanvragenMogelijkOp(dag('2027-01-31'), dag('2027-02-01'), EINDE)).toEqual({
        mogelijk: false,
        reden: null,
      });
      expect(aanvragenMogelijkOp(dag('2027-02-01'), dag('2027-02-01'), EINDE)).toEqual({
        mogelijk: true,
        reden: 'onderzoek uitgevoerd',
      });
    });

    it('zonder verslag pas de dag na het einde van de onderzoekstermijn', () => {
      expect(aanvragenMogelijkOp(EINDE, null, EINDE).mogelijk).toBe(false);
      expect(aanvragenMogelijkOp(dag('2027-02-23'), null, EINDE)).toEqual({
        mogelijk: true,
        reden: 'onderzoekstermijn voorbij',
      });
    });

    it('een verslag van na de aanvraagdatum telt niet; een verstreken onderzoekstermijn wel (GC-132)', () => {
      expect(aanvragenMogelijkOp(dag('2027-02-23'), dag('2027-03-02'), EINDE)).toEqual({
        mogelijk: true,
        reden: 'onderzoekstermijn voorbij',
      });
    });
  });

  describe('registreren door de consulent', () => {
    const peildatum = dag('2027-02-10');
    const invoer = { voorziening: ' begeleiding ', weg: 'balie', dagVanOntvangst: '2027-02-08' };

    it('een voorziening, een weg uit de lijst en een dag van ontvangst', () => {
      expect(toetsRegistratie(invoer, peildatum)).toEqual({
        geldig: true,
        registratie: { voorziening: 'begeleiding', weg: 'balie', dagVanOntvangst: '2027-02-08' },
      });
    });

    it.each(['post', 'e-mail', 'balie'])('de weg %s mag; het portaal is geen weg om te registreren', (weg) => {
      expect(toetsRegistratie({ ...invoer, weg }, peildatum).geldig).toBe(true);
      expect(toetsRegistratie({ ...invoer, weg: 'portaal' }, peildatum)).toEqual({
        geldig: false,
        fout: 'onbekende weg',
      });
    });

    it('de dag van ontvangst ligt niet na de peildatum (GC-134)', () => {
      expect(toetsRegistratie({ ...invoer, dagVanOntvangst: '2027-02-10' }, peildatum).geldig).toBe(true);
      expect(toetsRegistratie({ ...invoer, dagVanOntvangst: '2027-02-11' }, peildatum)).toEqual({
        geldig: false,
        fout: 'dag van ontvangst in de toekomst',
      });
    });

    it.each(['8 februari 2027', '2027-02-30', '', undefined])('geen kalenderdatum (%s)', (dagVanOntvangst) => {
      expect(toetsRegistratie({ ...invoer, dagVanOntvangst }, peildatum)).toEqual({
        geldig: false,
        fout: 'dag van ontvangst ontbreekt of is geen datum',
      });
    });
  });

  it('de ontvangstbevestiging noemt de voorziening en de uiterste datum van de beslissing, met de bronnen (GC-129)', () => {
    const bevestiging = bevestigOntvangstAanvraag({
      aanvraagdatum: dag('2027-02-08'),
      ontvangenOp: '2027-02-08T09:15:00.000Z',
      weg: 'portaal',
      voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    });

    expect(bevestiging).toEqual({
      regel: 'R-025',
      aanvraagdatum: '2027-02-08',
      ontvangenOp: '2027-02-08T09:15:00.000Z',
      weg: 'portaal',
      voorziening: { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
      beslistermijn: {
        einddatum: '2027-02-22',
        uitleg:
          'De gemeente beslist uiterlijk op 22 februari 2027: twee weken na de aanvraag van 8 februari 2027 ' +
          '(Wmo 2015, art. 2.3.5 lid 2).',
      },
      bronnen: ['B-007', 'B-001'],
    });
  });
});
