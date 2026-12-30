import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { STAPPEN, ligtIn, type Stapgegevens, vatSamen, WACHT_OP_PER_STAP } from './stap.js';
import { wachtOp } from './wacht-op.js';

// R-083 Waar een melding ligt en hoelang (docs/context/wmo-melding/regels.md; ADR-0053).

const d = kalenderdatum;
const PEILDATUM = d('2027-03-31');
const binnen: Stapgegevens = {
  afgerond: false,
  toegewezen: false,
  ontvangenOp: d('2027-02-01'),
  eersteConsulentOp: null,
  zonderConsulentSinds: null,
  verslagOp: null,
  aanvraagOp: null,
  besluitWachtOp: null,
  aanbiedingOp: null,
  teVersturenSinds: null,
  openTaakSinds: null,
  wachtOpAanbiederSinds: null,
};
const toegewezen: Stapgegevens = { ...binnen, toegewezen: true, eersteConsulentOp: d('2027-02-03') };
const verstrekt: Stapgegevens = { ...toegewezen, verslagOp: d('2027-03-01') };
const metAanvraag: Stapgegevens = { ...verstrekt, aanvraagOp: d('2027-03-10') };
const afgerond: Stapgegevens = { ...metAanvraag, afgerond: true, aanbiedingOp: d('2027-03-20') };

const ligt = (zaak: Stapgegevens) => {
  const plek = ligtIn(zaak, PEILDATUM);
  return plek && [plek.stap, plek.dagen];
};

describe('ligtIn (R-083)', () => {
  it('GC-292: van binnenkomst tot vaststellen, geteld vanaf het begin van de stap', () => {
    const ontvangen: Stapgegevens = { ...binnen, ontvangenOp: d('2027-02-01') };
    expect(ligt(ontvangen)).toEqual(['toewijzen', 58]);
    const consulent: Stapgegevens = { ...ontvangen, toegewezen: true, eersteConsulentOp: d('2027-02-03') };
    expect(ligt(consulent)).toEqual(['onderzoek', 56]);
    const verslag: Stapgegevens = { ...consulent, verslagOp: d('2027-03-01') };
    expect(ligt(verslag)).toEqual(['aanvraag', 30]);
    const aanvraag: Stapgegevens = { ...verslag, aanvraagOp: d('2027-03-10') };
    expect(ligt(aanvraag)).toEqual(['voorbereiden', 21]);
    const toets: Stapgegevens = { ...aanvraag, besluitWachtOp: 'toetser', aanbiedingOp: d('2027-03-20') };
    expect(ligt(toets)).toEqual(['toetsen', 11]);
    expect(ligt({ ...toets, besluitWachtOp: 'besluitvormer', aanbiedingOp: d('2027-03-24') })).toEqual([
      'vaststellen',
      7,
    ]);
  });

  it('GC-293: een andere consulent zet de teller niet terug, een taak en terugsturen wel', () => {
    expect(ligt({ ...toegewezen, openTaakSinds: d('2027-02-20') })).toEqual(['onderzoek', 56]);
    expect(ligt({ ...toegewezen, toegewezen: false, zonderConsulentSinds: d('2027-03-21') })).toEqual([
      'toewijzen',
      10,
    ]);
    expect(ligt({ ...toegewezen, verslagOp: d('2027-03-01'), openTaakSinds: d('2027-03-15') })).toEqual(['taak', 16]);
    expect(ligt({ ...verstrekt, verslagOp: d('2027-03-18') })).toEqual(['aanvraag', 13]);
    expect(ligt({ ...metAanvraag, aanbiedingOp: d('2027-03-25') })).toEqual(['voorbereiden', 6]);
    expect(ligt({ ...metAanvraag, aanbiedingOp: d('2027-03-20') })).toEqual(['voorbereiden', 11]);
  });

  it('GC-294: na het vaststellen: de brief, de aanbieder, een taak, en dan nergens meer', () => {
    expect(ligt({ ...metAanvraag, aanbiedingOp: d('2027-03-20'), teVersturenSinds: d('2027-03-22') })).toEqual([
      'versturen',
      9,
    ]);
    expect(ligt({ ...afgerond, wachtOpAanbiederSinds: d('2027-03-24') })).toEqual(['antwoord', 7]);
    expect(ligt({ ...afgerond, openTaakSinds: d('2027-03-26') })).toEqual(['taak', 5]);
    expect(ligt({ ...afgerond, wachtOpAanbiederSinds: d('2027-03-29') })).toEqual(['antwoord', 2]);
    expect(ligt(afgerond)).toBeNull();
  });

  it('nog nooit een consulent: vanaf de ontvangst, ook in een ander team', () => {
    expect(ligt({ ...binnen, zonderConsulentSinds: d('2027-03-21') })).toEqual(['toewijzen', 58]);
  });

  it('een demomelding zonder geschiedenis van toewijzen: vanaf de ontvangst', () => {
    expect(ligt({ ...toegewezen, eersteConsulentOp: null })).toEqual(['onderzoek', 58]);
  });

  it('een peildatum vóór het begin van de stap geeft geen dagen onder nul', () => {
    expect(ligtIn(toegewezen, d('2027-01-01'))?.dagen).toBe(0);
  });

  it('zegt bij elke lopende melding hetzelfde als "Wacht op" (R-004)', () => {
    const janee = [false, true];
    const dag = (ja: boolean) => (ja ? d('2027-03-01') : null);
    for (const heeftConsulent of janee)
      for (const verslag of janee)
        for (const aanvraag of janee)
          for (const taak of janee)
            for (const besluitWachtOp of [null, 'toetser', 'besluitvormer'] as const) {
              if (besluitWachtOp !== null && !aanvraag) continue;
              const plek = ligtIn(
                {
                  ...binnen,
                  toegewezen: heeftConsulent,
                  verslagOp: dag(verslag),
                  aanvraagOp: dag(aanvraag),
                  besluitWachtOp,
                  aanbiedingOp: dag(besluitWachtOp !== null),
                  openTaakSinds: dag(taak),
                },
                PEILDATUM,
              );
              expect(plek && WACHT_OP_PER_STAP[plek.stap]).toBe(
                wachtOp({
                  toegewezen: heeftConsulent,
                  openTaak: taak,
                  verslagVerstrekt: verslag,
                  aanvraag,
                  besluitWachtOp,
                }),
              );
            }
  });
});

describe('vatSamen (R-083)', () => {
  it('telt per stap, noemt de langst wachtende, en laat toetsen weg als de gemeente niet toetst en er niets in ligt', () => {
    const plekken = [
      { stap: 'onderzoek', dagen: 30 },
      { stap: 'onderzoek', dagen: 58 },
      { stap: 'toewijzen', dagen: 0 },
    ] as const;
    const met = vatSamen(plekken, true);
    expect(met.map((s) => s.stap)).toEqual([...STAPPEN]);
    expect(met.filter((s) => s.aantal > 0)).toEqual([
      { stap: 'toewijzen', wachtOp: 'teamleider', aantal: 1, langstWachtend: 0 },
      { stap: 'onderzoek', wachtOp: 'consulent', aantal: 2, langstWachtend: 58 },
    ]);
    expect(met.find((s) => s.stap === 'toetsen')).toEqual({
      stap: 'toetsen',
      wachtOp: 'toetser',
      aantal: 0,
      langstWachtend: null,
    });
    expect(vatSamen(plekken, false).map((s) => s.stap)).not.toContain('toetsen');
    expect(vatSamen([{ stap: 'toetsen', dagen: 3 }], false).map((s) => s.stap)).toContain('toetsen');
  });
});
