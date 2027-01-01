import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Sluiting } from '../../zaakeinde/domain/sluiten.js';
import {
  bevestigDoorsturing,
  bevestigSluiting,
  DOORSTUURBEVESTIGING_VELDEN,
  SLUITBEVESTIGING_VELDEN,
} from './zaakeinde.js';

// R-091 en R-092: wat de cliënt te lezen krijgt (docs/context/wmo-aanvraag/regels.md). Synthetisch.
const d = kalenderdatum;
const MELDING = { dagtekening: d('2027-03-16'), meldingsdatum: d('2027-01-11'), aanvraagdatum: null };
const AANVRAAG = { ...MELDING, aanvraagdatum: d('2027-02-08') };
const sluiting = (s: Partial<Sluiting>): Sluiting => ({
  reden: 'geen aanvraag gedaan',
  geslotenOp: d('2027-03-16'),
  latenWeten: null,
  andereZaak: null,
  ...s,
});

describe('de bevestiging bij doorsturen (R-091)', () => {
  const doorsturing = {
    soort: 'andere gemeente',
    naar: 'Heuvelstad',
    doorgestuurdOp: d('2027-03-15'),
    reden: 'U woont in Heuvelstad.',
  } as const;

  it('noemt naar wie, wanneer, waarom, en dat het dossier niet meegaat', () => {
    const tekst = bevestigDoorsturing(doorsturing, MELDING);
    expect(Object.keys(tekst).sort()).toEqual([...DOORSTUURBEVESTIGING_VELDEN].sort());
    expect(tekst).toMatchObject({
      ...doorsturing,
      betreft: 'melding',
      ontvangenOp: '2027-01-11',
      dagtekening: '2027-03-16',
    });
    expect(tekst.gevolg).toContain('alleen uw melding door, niet de rest van uw gegevens');
    expect(tekst.daarna).toContain('Klopt dit niet');
  });

  it('gaat met een aanvraag over de aanvraag, en zegt dat er geen besluit komt', () => {
    const tekst = bevestigDoorsturing(doorsturing, AANVRAAG);
    expect(tekst).toMatchObject({ betreft: 'aanvraag', ontvangenOp: '2027-02-08' });
    expect(tekst.gevolg).toContain('geen besluit');
    expect(tekst.daarna).not.toContain('bezwaar');
  });
});

describe('de bevestiging bij sluiten (R-092)', () => {
  const bij = (s: Partial<Sluiting>, kanAanvragen = true, feiten: typeof MELDING | typeof AANVRAAG = MELDING) =>
    bevestigSluiting(sluiting(s), { ...feiten, kanAanvragen });

  it('zonder aanvraag: de reden, en dat aanvragen nog steeds kan zonder nieuwe melding', () => {
    const tekst = bij({});
    expect(Object.keys(tekst).sort()).toEqual([...SLUITBEVESTIGING_VELDEN].sort());
    expect(tekst.reden).toContain('binnen zes weken geen aanvraag');
    expect(tekst.daarna).toContain('nog steeds een aanvraag doen. U hoeft niet opnieuw te melden.');
  });

  it('wil de cliënt niet verder, dan staan de dag en de manier erbij; kan hij nog niet aanvragen, dan belooft de tekst dat niet', () => {
    const wil = { reden: 'cliënt wil niet verder', latenWeten: { dag: d('2027-03-15'), weg: 'telefoon' } } as const;
    expect(bij(wil).reden).toBe('U liet op 15 maart 2027 per telefoon weten dat u niet verder wilt.');
    expect(bij(wil, false).daarna).not.toContain('aanvraag doen');
    expect(bij(wil, false).daarna).toContain('U hoeft niet opnieuw te melden.');
  });

  it('dubbel noemt het nummer van de zaak die doorloopt, en belooft geen besluit over deze aanvraag', () => {
    const tekst = bij({ reden: 'dubbel', andereZaak: '2027-000001' }, true, AANVRAAG);
    expect(tekst.reden).toContain('zaaknummer 2027-000001');
    expect(tekst.gevolg).toBe('De gemeente doet niets meer met deze aanvraag. U krijgt er geen besluit over.');
    expect(tekst.daarna).toContain('Wij kunnen uw zaak weer openen.');
  });

  it('na een overlijden is er geen tekst', () => {
    expect(() => bij({ reden: 'overleden' })).toThrow();
  });
});
