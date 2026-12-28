import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { BuitenFeestdagentabel } from '../../kalender/domain/feestdagen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bevestigOntvangst } from '../domain/ontvangstbevestiging.js';
import { EigenMeldingenBekijken, EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// #505: lezen werkt ook als een termijn niet te bepalen is, omdat de feestdagentabel het jaar niet dekt (ADR-0015,
// aanvulling 2026-12-22). De termijn is dan onbekend; er wordt niets gegokt. Datums en ID's synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const ONBEKEND = 'De uiterste datum van het onderzoek is voor deze melding niet te berekenen.';

function opzet(meldingsdatums: Record<string, string>, eersteVerstrekking: string | null = null) {
  const audit: AuditRegel[] = [];
  const schrijver = { schrijf: async (_g: unknown, regel: AuditRegel) => void audit.push(regel) };
  const lezer: PortaalLezer = {
    persoonMetBsn: async () => 'P-1',
    rollenBij: async () => ['cliënt'],
    zaak: async (_g, id) => ({
      id,
      zaaknummer: zaaknummerBij(id),
      meldingsdatum: meldingsdatums[id] ?? '',
      status: 'afgerond',
      hulpvraag: null,
      eersteVerstrekking,
      persoonlijkePlannen: [],
    }),
    meldingenAlsCliënt: async () =>
      Object.entries(meldingsdatums).map(([id, meldingsdatum]) => ({
        id,
        zaaknummer: zaaknummerBij(id),
        meldingsdatum,
        status: 'afgerond',
      })),
  };
  return {
    audit,
    lijst: new EigenMeldingenBekijken(lezer, schrijver),
    zaak: new EigenZaakInzien(lezer, schrijver, () => kalenderdatum('2026-12-21')),
  };
}

describe('#505 mijn zaken met een datum buiten de feestdagentabel', () => {
  it('één oude melding laat de lijst staan: haar termijn is onbekend, die van de andere niet', async () => {
    const { lijst, audit } = opzet({ 'M-2': '2026-11-02', 'M-1': '2010-05-03' });

    const meldingen = await lijst.bekijk(KEES);

    expect(meldingen.map((m) => [m.id, m.onderzoekstermijn.einddatum])).toEqual([
      ['M-2', '2026-12-14'],
      ['M-1', null],
    ]);
    expect(meldingen[1]?.onderzoekstermijn.uitleg).toBe(ONBEKEND);
    expect(audit.map((r) => [r.handeling, r.objectId])).toEqual([
      ['raadplegen', 'M-2'],
      ['raadplegen', 'M-1'],
    ]);
  });

  it('een oude zaak opent: de onderzoekstermijn en het einde van de plangelegenheid zijn onbekend', async () => {
    const zaak = await opzet({ 'M-1': '2010-05-03' }, '2010-06-01T09:00:00.000Z').zaak.inzien(KEES, 'M-1');

    expect(zaak.onderzoekstermijn).toEqual({ einddatum: null, uitleg: ONBEKEND });
    expect(zaak.persoonlijkPlan).toEqual({ totEnMet: null, ontvangen: [] });
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: true, reden: 'onderzoek uitgevoerd' });
  });

  it('zonder verslag en zonder einde van de termijn zegt het portaal niet dat aanvragen kan (R-016)', async () => {
    const zaak = await opzet({ 'M-1': '2010-05-03' }).zaak.inzien(KEES, 'M-1');

    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: false, reden: null });
  });

  it('elke termijn apart: is alleen het onderzoek niet te bepalen, dan blijft de plangelegenheid staan', async () => {
    const zaak = await opzet({ 'M-1': '2028-12-01' }).zaak.inzien(KEES, 'M-1');

    expect(zaak.onderzoekstermijn.einddatum).toBeNull();
    expect(zaak.persoonlijkPlan.totEnMet).toBe('2028-12-08');
  });
});

describe('#505 melden gokt niet', () => {
  it('de ontvangstbevestiging eist een datum: buiten de tabel een fout, vanaf 18 november 2028', () => {
    expect(bevestigOntvangst(kalenderdatum('2028-11-17')).onderzoek.einddatum).toBe('2028-12-29');
    expect(() => bevestigOntvangst(kalenderdatum('2028-11-18'))).toThrow(BuitenFeestdagentabel);
  });
});
