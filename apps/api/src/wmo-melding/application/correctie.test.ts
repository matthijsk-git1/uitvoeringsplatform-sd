import { describe, expect, it } from 'vitest';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import {
  CorrectieNietOvernemen,
  CorrectieVerwerken,
  NIET_OVERGENOMEN_VELDEN,
  VERWERKT_VELDEN,
} from './correctie-afhandelen.js';
import { CorrectieInzien, CorrectieVragen } from './correctie-vragen.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingInzien } from './melding-inzien.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-058 t/m GC-061: correctie vragen, verwerken, niet overnemen en de afhandeling zien
// (R-017; besluiten-briefing-d.md punt 8, 11, 12, 16 en 20; ADR-0029). Gemeente Vlietdorp; ID's synthetisch
// [A]. M-1 is van P-1 (Kees), toegewezen aan C-15, status in behandeling. V-1 versie 1 is op 2026-10-26
// verstrekt aan P-1; in onderwerp a staat dat P-1 alleen woont, in onderwerp e de conclusie over een
// algemene voorziening.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const VERSTREKT = '2026-10-26T09:00:00.000Z';

const onderwerpen = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud:
      letter === 'a'
        ? a
        : letter === 'e'
          ? 'Synthetisch: een algemene voorziening kan helpen.'
          : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek 2026-10-19',
  }));
const invoer = (a: string) =>
  onderwerpen(a).map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined, herkomst: o.herkomst ?? undefined }));

function opzet(nu: string) {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.zetConcept('M-1', 'V-1', onderwerpen('P-1 woont alleen.'));
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: VERSTREKT, verstrektAan: 'P-1', onderwerpen: onderwerpen('P-1 woont alleen.') },
  ]);
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => (bsn === TESTBSN_A ? 'P-1' : undefined),
    rollenBij: async (_g, melding, persoon) => (melding === 'M-1' && persoon === 'P-1' ? ['cliënt'] : []),
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  const inzienAudit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const melding = new MeldingInzien(
    {
      signaalgrenzen: async () => [],
      toegewezenAan: async () => opslag.meldingen,
      haal: async (_g, id) => opslag.meldingen.find((m) => m.id === id),
      bijTeams: async () => opslag.meldingen,
    },
    { schrijf: async (gemeente, regel) => void inzienAudit.push({ gemeente, regel }) },
    () => kalenderdatum('2026-11-16'),
    {
      inhoud: async () => ({
        cliënt: null,
        reactietijden: [],
        correctietijden: [],
        documenttijden: [],
        hulpvraag: null,
        eersteVerstrekking: opslag.versies.get('V-1')?.[0]?.verstrektOp ?? null,
        toewijzingen: [],
        taken: opslag.taken.map((t) => ({
          id: `taak-${t.correctieverzoek}`,
          soort: 'correctieverzoek' as const,
          correctieverzoek: t.correctieverzoek,
          afgehandeld: t.afgehandeld,
        })),
      }),
    },
  );
  return {
    opslag,
    vragen: new CorrectieVragen(
      portaal,
      opslag,
      () => nu,
      () => 'CV-1',
    ),
    inzien: new CorrectieInzien(portaal, opslag),
    verwerken: new CorrectieVerwerken(opslag, () => nu),
    nietOvernemen: new CorrectieNietOvernemen(opslag, () => nu),
    concept: new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
    melding,
  };
}

/** Een open correctieverzoek CV-1 bij V-1 versie 1, met een taak, zoals na GC-058. */
function metOpenVerzoek(opslag: GeheugenVerslagopslag, tekst: string): void {
  opslag.correctieverzoeken = [
    {
      id: 'CV-1',
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      tekst,
      ingediendOp: '2026-10-28T10:00:00.000Z',
      afhandeling: null,
    },
  ];
  opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
}

const regels = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel);

describe('correctie van het verslag (golden cases GC-058 t/m GC-061)', () => {
  it('GC-058: P-1 vraagt een correctie; CV-1 open bij V-1 versie 1, een taak open voor C-15, het verslag blijft', async () => {
    const t = opzet('2026-10-28T10:00:00.000Z');

    const gevraagd = await t.vragen.vragen(KEES, 'M-1', { tekst: 'Ik woon niet alleen, ik woon samen.' });
    const naVragen = regels(t.opslag);

    expect(gevraagd).toMatchObject({
      melding: 'M-1',
      verslag: 'V-1',
      versie: 1,
      correctieverzoek: 'CV-1',
      status: 'open',
    });
    expect(t.opslag.correctieverzoeken).toEqual([
      expect.objectContaining({
        id: 'CV-1',
        verslag: 'V-1',
        versie: 1,
        persoon: 'P-1',
        tekst: 'Ik woon niet alleen, ik woon samen.',
        afhandeling: null,
      }),
    ]);
    const { taken } = await t.melding.inzien(C15, 'M-1');
    expect(taken).toEqual([
      {
        id: 'taak-CV-1',
        soort: 'correctieverzoek',
        correctieverzoek: 'CV-1',
        retourbericht: null,
        status: 'open',
        eigenaar: 'C-15',
      },
    ]);
    const versie = (await t.concept.inzien(C15, 'M-1')).versies;
    expect(versie.map((v) => [v.versie, v.status])).toEqual([[1, 'verstrekt']]);
    expect(t.opslag.versies.get('V-1')?.[0]?.onderwerpen).toEqual(onderwerpen('P-1 woont alleen.'));
    expect(naVragen).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'correctie vragen',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  it('GC-059: C-15 past onderwerp a aan op 2026-10-30; versie 2 verstrekt, versie 1 vervangen, CV-1 verwerkt', async () => {
    const t = opzet('2026-10-30T10:00:00.000Z');
    metOpenVerzoek(t.opslag, 'Ik woon niet alleen, ik woon samen.');

    const verwerkt = await t.verwerken.verwerken(
      C15,
      'M-1',
      'CV-1',
      invoer('P-1 woont samen.'),
      t.opslag.bijgewerktVan('M-1'),
    );
    const naCorrigeren = regels(t.opslag);

    expect(verwerkt).toMatchObject({ verslag: 'V-1', versie: 2, verstrektAan: 'P-1', status: 'verwerkt' });
    // ADR-0024 P6: de vaste velden van het antwoord.
    expect(Object.keys(verwerkt).sort()).toEqual([...VERWERKT_VELDEN].sort());
    expect(meldingsdatumUit(verwerkt.verstrektOp)).toBe('2026-10-30');
    const [v1, v2] = t.opslag.versies.get('V-1') ?? [];
    expect(v2?.onderwerpen.find((o) => o.letter === 'a')?.inhoud).toBe('P-1 woont samen.');
    expect(v1?.onderwerpen).toEqual(onderwerpen('P-1 woont alleen.'));
    expect(v1?.verstrektOp).toBe(VERSTREKT);
    const concept = await t.concept.inzien(C15, 'M-1');
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([
      [1, 'vervangen'],
      [2, 'verstrekt'],
    ]);
    expect(concept.versies[0]?.correctieverzoeken).toEqual([
      expect.objectContaining({ id: 'CV-1', status: 'verwerkt', nieuweVersie: 2 }),
    ]);
    const detail = await t.melding.inzien(C15, 'M-1');
    expect(detail.taken.map((x) => [x.correctieverzoek, x.status])).toEqual([['CV-1', 'afgehandeld']]);
    // Het onderzoek blijft uitgevoerd op de eerste verstrekking.
    expect(detail.onderzoek.dag).toBe('2026-10-26');
    expect(naCorrigeren).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'corrigeren',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'onderzoek',
      },
    ]);
  });

  it('GC-060: C-15 neemt CV-1 niet over, met uitleg; V-1 versie 1 blijft verstrekt, de taak is afgehandeld', async () => {
    const t = opzet('2026-10-30T10:00:00.000Z');
    metOpenVerzoek(t.opslag, 'Die algemene voorziening past niet bij mij');
    const uitleg =
      'Dit is een professionele afweging, geen feitelijke fout. Uw bezwaar staat in dit verzoek en hoort bij het verslag.';

    const afgehandeld = await t.nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg });
    const naAfhandelen = regels(t.opslag);

    expect(afgehandeld).toEqual({ correctieverzoek: 'CV-1', status: 'niet overgenomen', uitleg });
    expect(Object.keys(afgehandeld).sort()).toEqual([...NIET_OVERGENOMEN_VELDEN].sort());
    expect(t.opslag.versies.get('V-1')).toHaveLength(1);
    expect(t.opslag.versies.get('V-1')?.[0]?.onderwerpen).toEqual(onderwerpen('P-1 woont alleen.'));
    const concept = await t.concept.inzien(C15, 'M-1');
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([[1, 'verstrekt']]);
    expect(concept.versies[0]?.correctieverzoeken).toEqual([
      expect.objectContaining({ id: 'CV-1', status: 'niet overgenomen', uitleg }),
    ]);
    const { taken } = await t.melding.inzien(C15, 'M-1');
    expect(taken.map((x) => [x.correctieverzoek, x.status, x.eigenaar])).toEqual([['CV-1', 'afgehandeld', 'C-15']]);
    expect(naAfhandelen).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'correctie afhandelen',
        objecttype: 'correctieverzoek',
        objectId: 'CV-1',
        doel: 'onderzoek',
      },
    ]);
  });

  it('GC-061: P-1 opent CV-1: de eigen tekst, niet overgenomen en de volledige uitleg van C-15; geen taak', async () => {
    const t = opzet('2026-11-02T10:00:00.000Z');
    metOpenVerzoek(t.opslag, 'Die algemene voorziening past niet bij mij');
    const uitleg =
      'Dit is een professionele afweging, geen feitelijke fout. Uw bezwaar staat in dit verzoek en hoort bij het verslag.';
    await t.nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg });
    t.opslag.audit = [];

    const gezien = await t.inzien.inzien(KEES, 'M-1', 'CV-1');

    expect(gezien).toEqual({
      id: 'CV-1',
      melding: 'M-1',
      versie: 1,
      tekst: 'Die algemene voorziening past niet bij mij',
      ingediendOp: '2026-10-28T10:00:00.000Z',
      status: 'niet overgenomen',
      uitleg,
      nieuweVersie: null,
    });
    expect(JSON.stringify(gezien)).not.toContain('taak');
    // De uitleg is van C-15; het interne ID van de consulent staat niet in het antwoord.
    expect(t.opslag.correctieverzoeken[0]?.afhandeling?.door).toBe('C-15');
    expect(JSON.stringify(gezien)).not.toContain('C-15');
    expect(regels(t.opslag)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'correctieverzoek',
        objectId: 'CV-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });
});
