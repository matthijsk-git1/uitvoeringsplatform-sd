import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Status } from '../domain/status.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen } from './melding-indienen.js';
import { MeldingInzien } from './melding-inzien.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import type { MeldingGegevens } from './poorten.js';
import { KEES_GEGEVENS, TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-027 t/m GC-032, GC-036 en GC-050: de plantermijn en het ontvangsttijdstip (R-001,
// R-008; besluiten-briefing-b.md). Elke case loopt via de use case: van het tijdstip van ontvangst naar
// de meldingsdatum, de termijnen en de ontvangstbevestiging. De tijdstippen zijn in UTC, zoals de klok
// ze geeft; in november en maart (vóór 2027-03-28) is Nederlandse tijd UTC+1, eind april UTC+2.
// `BSN-A` is een gereserveerd testnummer zonder persoon (B-031; `testhulp/bsn.testhulp.ts`).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN_A = parseBsn(TESTBSN_A);
const kees = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_A };

/** Kees de Hoop (P-1) meldt voor zichzelf; de melding bereikt Vlietdorp op `ontvangenOp`. */
async function keesMeldt(ontvangenOp: string) {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [
    {
      id: 'P-1',
      bsn: BSN_A,
      bsnHerkomst: 'DIGID-1',
      ...KEES_GEGEVENS,
      gegevensHerkomst: 'BRP-0',
    },
  ];
  const volgende = volgnummers('M-1', 'DIGID-2');
  const melden = new MeldingIndienen(
    opslag,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => ontvangenOp,
  );
  const ingediend = await melden.indienen(kees, {
    melding: { voor: 'zichzelf' },
    hulpvraag: 'Synthetisch: door mijn beperking krijg ik het huishouden niet meer rond',
  });
  return { opslag, ingediend };
}

describe('de plantermijn en het ontvangsttijdstip (golden cases GC-027 t/m GC-032, GC-036 en GC-050)', () => {
  it('GC-027: ontvangstbevestiging bij een melding op vrijdag: onderzoek, plan, cliëntondersteuning en audit', async () => {
    const { opslag, ingediend } = await keesMeldt('2026-11-20T13:00:00.000Z'); // vrijdag 14:00
    const { bevestiging } = ingediend;

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-11-20');
    expect(bevestiging.regel).toBe('R-008');
    expect(bevestiging.onderzoek.einddatum).toBe('2027-01-04');
    expect(bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-27');
    expect(bevestiging.persoonlijkPlan.uitleg).toContain(
      'een persoonlijk plan indienen, in elk geval tot en met 27 november 2026',
    );
    expect(bevestiging.cliëntondersteuning.uitleg).toContain('gratis hulp krijgen van een cliëntondersteuner');
    expect(opslag.audit.map((a) => a.regel).filter((r) => r.handeling === 'melding indienen')).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'melding indienen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'melden',
      },
    ]);
  });

  it('GC-028: de zevende dag valt op zaterdag en schuift naar maandag 2026-11-30', async () => {
    const { ingediend } = await keesMeldt('2026-11-21T11:00:00.000Z'); // zaterdag 12:00

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-11-21');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-30');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-01-04');
  });

  it('GC-029: de zevende dag valt op zondag en schuift naar maandag 2026-11-30', async () => {
    const { ingediend } = await keesMeldt('2026-11-22T11:00:00.000Z'); // zondag 12:00

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-11-22');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-30');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-01-04');
  });

  it('GC-030: de zevende dag valt op eerste kerstdag en schuift over tweede kerstdag en zondag', async () => {
    const { ingediend } = await keesMeldt('2026-12-18T11:00:00.000Z'); // vrijdag 12:00

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-12-18');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-12-28');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-01-29');
  });

  it('GC-031: de zevende dag valt op 5 mei, gevolgd door Hemelvaart en een gelijkgestelde dag', async () => {
    const { ingediend } = await keesMeldt('2027-04-28T10:00:00.000Z'); // woensdag 12:00 (zomertijd)

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2027-04-28');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2027-05-10');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-06-09');
  });

  it('GC-032: de zevende dag valt op Goede Vrijdag, gevolgd door Pasen', async () => {
    const { ingediend } = await keesMeldt('2027-03-19T11:00:00.000Z'); // vrijdag 12:00

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2027-03-19');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2027-03-30');
    expect(ingediend.bevestiging.onderzoek.einddatum).toBe('2027-04-30');
  });

  it('GC-036: om 00:30 Nederlandse tijd is het al zaterdag, ook al is het in UTC nog vrijdag', async () => {
    const { opslag, ingediend } = await keesMeldt('2026-11-20T23:30:00.000Z'); // zaterdag 00:30

    expect(ingediend.id).toBe('M-1');
    expect(ingediend.meldingsdatum).toBe('2026-11-21');
    expect(ingediend.bevestiging.persoonlijkPlan.totEnMet).toBe('2026-11-30');
    expect(opslag.meldingen[0]?.meldingsdatum).toBe('2026-11-21');
  });

  it('GC-050: ontvangen op zondag 23:50; nadat de consulent M-1 opende, staan datum en tijdstip er nog', async () => {
    const { opslag, ingediend } = await keesMeldt('2026-11-22T22:50:00.000Z'); // zondag 23:50

    // [A] M-1 is aan C-15 toegewezen; anders mag C-15 hem niet openen (ADR-0015).
    const gelezen = (): MeldingGegevens[] =>
      opslag.meldingen.map((m) => ({
        id: m.id,
        zaaknummer: zaaknummerBij(m.id),
        meldingsdatum: m.meldingsdatum,
        toegewezenAan: 'C-15',
        status: m.status as Status,
        team: m.team,
      }));
    const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
    const inzien = new MeldingInzien(
      {
        signaalgrenzen: async () => [],
        toegewezenAan: async (_g, consulent) => gelezen().filter((m) => m.toegewezenAan === consulent),
        haal: async (_g, id) => gelezen().find((m) => m.id === id),
        bijTeams: async (_g, teams) => gelezen().filter((m) => teams.includes(m.team)),
      },
      { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
      () => kalenderdatum('2026-11-23'),
      {
        inhoud: async () => ({
          cliënt: null,
          reactietijden: [],
          correctietijden: [],
          documenttijden: [],
          hulpvraag: null,
          eersteVerstrekking: null,
          toewijzingen: [],
          taken: [],
        }),
      },
    );
    const fatima = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };

    expect(ingediend.meldingsdatum).toBe('2026-11-22');
    const geopend = await inzien.inzien(fatima, 'M-1');

    expect(geopend.meldingsdatum).toBe('2026-11-22');
    expect(opslag.meldingen).toHaveLength(1);
    expect(opslag.meldingen[0]?.meldingsdatum).toBe('2026-11-22');
    expect(opslag.meldingen[0]?.ontvangenOp).toBe('2026-11-22T22:50:00.000Z');
    expect(audit.map((a) => a.regel.handeling)).toEqual(['raadplegen']);
  });
});
