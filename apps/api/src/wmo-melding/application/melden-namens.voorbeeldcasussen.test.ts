import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import type { NieuwePersoon } from '../../personen/application/personenopslag.js';
import { type Bsn, parseBsn } from '../../personen/domain/koppelen.js';
import { KEES_GEGEVENS, MARIEKE_GEGEVENS, TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { EigenMeldingenBekijken, type PortaalLezer } from './eigen-zaak-inzien.js';
import { EigenVerslagInzien } from './eigen-verslag-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen } from './melding-indienen.js';
import { type Inwoner } from '../../personen/application/inwoner.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { NietVerstrekt } from './niet-verstrekt.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-109 t/m GC-111: melden namens een ander, en wat daarna wel en niet bij de cliënt hoort (R-007,
// R-014; ADR-0024 P3). Gemeente Vlietdorp; ID's synthetisch [A]. Peildatum 2026-11-16 (maandag). Personen uit de
// testset van RvIG: wie in een case P-1 of P-2 is, verschilt per case en staat bij de test.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const tijdstip = '2026-11-16T09:00:00.000Z';

const inwoner = (bsn: string): Inwoner => ({
  id: `u-${bsn}`,
  gemeente: vlietdorp,
  rollen: ['inwoner'],
  bsn: parseBsn(bsn),
});

const persoon = (id: string, bsn: Bsn, herkomst: string, gegevens: BrpPersoon): NieuwePersoon => ({
  id,
  bsn,
  bsnHerkomst: herkomst,
  ...gegevens,
  gegevensHerkomst: 'BRP-0',
});

/** Melden in het portaal, met de zaakopslag in het geheugen; P-1 en P-2 zijn al bekend. */
function melden(p1: NieuwePersoon, p2: NieuwePersoon) {
  const opslag = new GeheugenZaakopslag();
  opslag.personen = [p1, p2];
  const volgende = volgnummers('M-1', 'DIGID-2', 'INVOER-1');
  const indienen = new MeldingIndienen(
    opslag,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => tijdstip,
  );
  // Het portaal leest uit dezelfde opslag: wie wie is, en wie welke rol heeft bij welke melding.
  const rollenBij = (melding: string, persoon: string) =>
    opslag.betrokkenheden.filter((b) => b.melding === melding && b.persoon === persoon).map((b) => b.rol);
  const lezer: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => opslag.personen.find((p) => p.bsn === bsn)?.id,
    rollenBij: async (_g, melding, persoon) => rollenBij(melding, persoon),
    zaak: async () => undefined,
    meldingenAlsCliënt: async (_g, persoon) =>
      opslag.meldingen
        .filter((m) => rollenBij(m.id, persoon).includes('cliënt'))
        .map(({ id, meldingsdatum, status }) => ({ id, zaaknummer: zaaknummerBij(id), meldingsdatum, status })),
  };
  return { opslag, indienen, lezer };
}

function auditschrijver() {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  return {
    audit,
    schrijver: { schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void audit.push({ gemeente, regel }) },
  };
}

const vol = (letter: string): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: `Synthetisch: uitkomst onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: 'gesprek 2026-11-16',
});

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

describe('melden namens een ander (golden cases GC-109 t/m GC-111)', () => {
  // Was V-35 (R-007). P-1 is Kees (cliënt), P-2 is Marieke (melder namens).
  it('GC-109: een melding namens een ander staat bij de zaken van de cliënt, niet bij die van de melder', async () => {
    const p1 = persoon('P-1', parseBsn(TESTBSN_A), 'BRP-1', KEES_GEGEVENS);
    const p2 = persoon('P-2', parseBsn(TESTBSN_B), 'DIGID-1', MARIEKE_GEGEVENS);
    const { opslag, indienen, lezer } = melden(p1, p2);
    await indienen.indienen(inwoner(TESTBSN_B), {
      melding: { voor: 'ander', cliënt: { bsn: parseBsn(TESTBSN_A) } },
      hulpvraag: 'Synthetische hulpvraag over P-1',
    });
    expect(opslag.betrokkenheden.map((b) => [b.melding, b.persoon, b.rol])).toEqual([
      ['M-1', 'P-2', 'melder namens'],
      ['M-1', 'P-1', 'cliënt'],
    ]);
    const { audit, schrijver } = auditschrijver();
    const lijst = new EigenMeldingenBekijken(lezer, schrijver);

    const vanP1 = await lijst.bekijk(inwoner(TESTBSN_A));
    const vanP2 = await lijst.bekijk(inwoner(TESTBSN_B));

    expect(vanP1.map((m) => [m.id, m.status])).toEqual([['M-1', 'nieuw']]);
    expect(vanP2).toEqual([]);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: 'M-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
    expect(audit.filter((a) => a.regel.actor === 'P-2')).toEqual([]);
  });

  // Was V-36 (R-014, R-007). P-1 is Kees (cliënt, ingestemd), P-2 is Marieke (melder namens).
  it('GC-110: de cliënt leest het verslag bij een melding die een ander namens hem deed; de melder namens krijgt 404', async () => {
    const opslag = new GeheugenVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2026-11-02',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    opslag.cliënten.set('M-1', 'P-1');
    opslag.instemmingen.add('P-1');
    opslag.zetConcept('M-1', 'V-1', LETTERS.map(vol));
    const verstrekt = await new VerslagVerstrekken(opslag, () => tijdstip).verstrekken(
      C15,
      'M-1',
      opslag.bijgewerktVan('M-1'),
    );
    expect(verstrekt).toMatchObject({ verslag: 'V-1', versie: 1, verstrektAan: 'P-1' });
    const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
    const rollen: Record<string, ('cliënt' | 'melder namens')[]> = { 'P-1': ['cliënt'], 'P-2': ['melder namens'] };
    const { audit, schrijver } = auditschrijver();
    const eigen = new EigenVerslagInzien(
      {
        persoonMetBsn: async (_g, bsn) => personen[bsn],
        rollenBij: async (_g, melding, persoon) => (melding === 'M-1' ? (rollen[persoon] ?? []) : []),
        zaak: async () => undefined,
        meldingenAlsCliënt: async () => [],
      },
      opslag,
      schrijver,
    );

    const weigering = await fout(eigen.inzien(inwoner(TESTBSN_B), 'M-1'));
    const verslag = await eigen.inzien(inwoner(TESTBSN_A), 'M-1');

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['V-1', 'M-1', 'P-1', 'Synthetisch']) expect(String(weigering)).not.toContain(iets);
    expect(verslag).toMatchObject({ melding: 'M-1', verslag: 'V-1', versie: 1 });
    expect(verslag.onderwerpen.map((o) => o.letter)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(verslag.verstrektOp.slice(0, 10)).toBe('2026-11-16');
    expect(audit.map((a) => a.regel)).toEqual([
      {
        actor: 'P-2',
        actortype: 'persoon',
        handeling: 'raadplegen geweigerd',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'eigen zaak volgen',
      },
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  // Was V-37 (R-007, R-014). P-1 is Kees (melder namens, stemt in), P-2 is Marieke (cliënt, nooit ingestemd).
  it('GC-111: instemmen bij een melding namens een ander geldt niet voor de cliënt: verstrekken 422 geen instemming', async () => {
    const p1 = persoon('P-1', parseBsn(TESTBSN_A), 'DIGID-1', KEES_GEGEVENS);
    const p2 = persoon('P-2', parseBsn(TESTBSN_B), 'BRP-1', MARIEKE_GEGEVENS);
    const zaken = melden(p1, p2);
    await zaken.indienen.indienen(inwoner(TESTBSN_A), {
      melding: { voor: 'ander', cliënt: { bsn: parseBsn(TESTBSN_B) } },
      hulpvraag: 'Synthetische hulpvraag over P-2',
      instemmingPortaal: true,
    });
    expect(zaken.opslag.betrokkenheden.map((b) => [b.melding, b.persoon, b.rol])).toEqual([
      ['M-1', 'P-1', 'melder namens'],
      ['M-1', 'P-2', 'cliënt'],
    ]);
    // Na het melden staat de instemming bij P-1, niet bij P-2.
    expect(zaken.opslag.instemmingen.map((i) => i.persoon)).toEqual(['P-1']);

    // Het verslag bij M-1, met de cliënt en de instemmingen zoals het melden ze vastlegde.
    const opslag = new GeheugenVerslagopslag();
    opslag.meldingen = [
      {
        id: 'M-1',
        zaaknummer: '2027-000001',
        meldingsdatum: '2026-11-16',
        toegewezenAan: 'C-15',
        status: 'in behandeling',
        team: 'T-V1',
      },
    ];
    for (const b of zaken.opslag.betrokkenheden) if (b.rol === 'cliënt') opslag.cliënten.set(b.melding, b.persoon);
    for (const i of zaken.opslag.instemmingen) opslag.instemmingen.add(i.persoon);
    opslag.zetConcept('M-1', 'V-1', LETTERS.map(vol));

    const weigering = await fout(
      new VerslagVerstrekken(opslag, () => tijdstip).verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')),
    );

    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect(weigering).toBeInstanceOf(NietVerstrekt);
    expect((weigering as NietVerstrekt).weigering).toEqual({ reden: 'geen instemming' });
    expect(String(weigering)).toContain('verstrekken per post is nog niet mogelijk');
    expect(opslag.versies.get('V-1')).toBeUndefined();
    expect(opslag.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'verstrekken geweigerd',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'onderzoek',
      },
    ]);

    // P-2 kan in het portaal geen verslag bij M-1 lezen: er is geen verstrekte versie.
    const portaal = auditschrijver();
    const eigen = new EigenVerslagInzien(zaken.lezer, opslag, portaal.schrijver);
    expect(String(statusVoorWeigering(await fout(eigen.inzien(inwoner(TESTBSN_B), 'M-1'))))).toBe('404');
  });
});
