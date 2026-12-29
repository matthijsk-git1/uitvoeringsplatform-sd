import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import { VerslagController } from '../adapters/http/verslag.controller.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { correctiestatus } from '../domain/correctie.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { taakVan } from '../domain/taak.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { ConceptVeranderd } from './concept-veranderd.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from './correctie-afhandelen.js';
import { EigenVerslagInzien } from './eigen-verslag-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import { VersieVerschillenInzien } from './versie-verschillen.js';
import { ConceptBijwerken, ConceptInzien } from './verslag-opstellen.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';

// Golden cases GC-089 t/m GC-094 (voorheen V-15 t/m V-20): de versies van het verslag en "concept veranderd"
// (R-014, R-017, besluit B5; #257, #273; ADR-0028, aanvulling 2026-12-04). Gemeente Vlietdorp; ID's synthetisch [A].
// M-1 is van P-1, toegewezen aan C-15, status in behandeling; P-1 heeft ingestemd met berichten via het portaal.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };

const zeven = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek',
  }));
const invoer = (a: string) =>
  zeven(a).map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined, herkomst: o.herkomst ?? undefined }));

function opzet() {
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
  return opslag;
}

const versie1 = { versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', verstrektAan: 'P-1' };
const versie2 = { versie: 2, verstrektOp: '2026-10-30T10:00:00.000Z', verstrektAan: 'P-1' };

/** Het concept opslaan op een tijdstip, zoals de consulent in een venster doet. */
const sla = (opslag: GeheugenVerslagopslag, tijdstip: string, a: string) =>
  new ConceptBijwerken(
    opslag,
    () => tijdstip,
    () => 'V-1',
  ).bijwerken(C15, 'M-1', invoer(a), opslag.concepten.get('V-1')?.conceptversie ?? null);

/** De route van het verslag, zoals in concept-veranderd.test.ts. */
function routes(opslag: GeheugenVerslagopslag, nu: string) {
  const klok = () => nu;
  return new VerslagController(
    new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
    new ConceptBijwerken(opslag, klok, () => 'V-1'),
    new VerslagVerstrekken(opslag, klok),
    new CorrectieVerwerken(opslag, klok),
    new CorrectieNietOvernemen(opslag, klok),
  );
}

/** Melding inzien voor de consulent, met de eerste verstrekking uit dezelfde opslag (R-013). */
function meldingInzien(opslag: GeheugenVerslagopslag, peildatum: string) {
  return new MeldingInzien(
    {
      signaalgrenzen: async () => [],
      toegewezenAan: async () => opslag.meldingen,
      haal: async (_g, id) => opslag.meldingen.find((m) => m.id === id),
      bijTeams: async () => opslag.meldingen,
    },
    { schrijf: async () => undefined },
    () => kalenderdatum(peildatum),
    {
      inhoud: async (_g, id) => {
        const verslag = opslag.verslagen.get(id);
        const eerste = verslag ? opslag.versies.get(verslag)?.[0] : undefined;
        return {
          cliënt: null,
          reactietijden: [],
          correctietijden: [],
          documenttijden: [],
          hulpvraag: null,
          eersteVerstrekking: eerste?.verstrektOp ?? null,
          toewijzingen: [],
          taken: [],
        };
      },
    },
  );
}

/** Het verslag in het portaal voor P-1 (Kees), de cliënt van M-1. */
function portaal(opslag: GeheugenVerslagopslag) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  return new EigenVerslagInzien(
    {
      persoonMetBsn: async (_g, bsn) => (bsn === TESTBSN_A ? 'P-1' : undefined),
      rollenBij: async (_g, _m, persoon) => (persoon === 'P-1' ? ['cliënt'] : []),
      zaak: async () => undefined,
      meldingenAlsCliënt: async () => [],
    },
    opslag,
    { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
  );
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenVerslagopslag, vanaf = 0) =>
  opslag.audit
    .slice(vanaf)
    .map((a) => [a.gemeente, a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.actor, a.regel.doel]);

/** Verslag V-1 met versie 1 ("woont alleen") en versie 2 ("woont samen") na correctieverzoek CV-1 (GC-059). */
function metTweeVersies() {
  const opslag = opzet();
  opslag.zetConcept('M-1', 'V-1', zeven('Synthetisch: woont samen.'));
  opslag.versies.set('V-1', [
    { ...versie1, onderwerpen: zeven('Synthetisch: woont alleen.') },
    { ...versie2, onderwerpen: zeven('Synthetisch: woont samen.') },
  ]);
  return opslag;
}

describe('de versies van het verslag en concept veranderd (golden cases GC-089 t/m GC-094)', () => {
  // Was V-15 (R-017).
  it('GC-089: C-15 ziet wat er veranderde in versie 2: onderwerp a gewijzigd, b tot en met g ongewijzigd', async () => {
    const opslag = metTweeVersies();
    const voor = structuredClone(opslag.versies.get('V-1'));

    const antwoord = await new VersieVerschillenInzien(opslag).inzien(C15, 'M-1', 2);

    expect(antwoord.verslag).toBe('V-1');
    expect([antwoord.versie, antwoord.vorigeVersie]).toEqual([2, 1]);
    expect(antwoord.onderwerpen).toEqual([
      {
        letter: 'a',
        stand: 'gewijzigd',
        vorige: { inhoud: 'Synthetisch: woont alleen.', nietVanToepassingReden: null, herkomst: 'gesprek' },
        nieuwe: { inhoud: 'Synthetisch: woont samen.', nietVanToepassingReden: null, herkomst: 'gesprek' },
      },
      { letter: 'b', stand: 'ongewijzigd' },
      { letter: 'c', stand: 'ongewijzigd' },
      { letter: 'd', stand: 'ongewijzigd' },
      { letter: 'e', stand: 'ongewijzigd' },
      { letter: 'f', stand: 'ongewijzigd' },
      { letter: 'g', stand: 'ongewijzigd' },
    ]);
    expect(opslag.versies.get('V-1')).toEqual(voor);
    expect(regels(opslag)).toEqual([[vlietdorp, 'raadplegen', 'verslag', 'V-1', 'C-15', 'onderzoek']]);
  });

  // Was V-16 (R-017).
  it('GC-090: bij de eerste versie is er niets te vergelijken: 404, raadplegen geweigerd op het verslag', async () => {
    const opslag = opzet();
    opslag.zetConcept('M-1', 'V-1', zeven('Synthetisch: woont alleen.'));
    opslag.versies.set('V-1', [{ ...versie1, onderwerpen: zeven('Synthetisch: woont alleen.') }]);
    const voor = structuredClone(opslag.versies.get('V-1'));

    const weigering = await fout(new VersieVerschillenInzien(opslag).inzien(C15, 'M-1', 1));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['V-1', 'Synthetisch'])
      expect(JSON.stringify(weigering) + String(weigering)).not.toContain(iets);
    expect(opslag.versies.get('V-1')).toEqual(voor);
    expect(regels(opslag)).toEqual([[vlietdorp, 'raadplegen geweigerd', 'verslag', 'V-1', 'C-15', 'onderzoek']]);
  });

  // Was V-17 (R-017).
  it('GC-091: een andere consulent ziet niet wat er veranderde: 404, raadplegen geweigerd op de melding', async () => {
    const opslag = metTweeVersies();

    const weigering = await fout(new VersieVerschillenInzien(opslag).inzien(C20, 'M-1', 2));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['M-1', 'V-1', 'P-1', 'Synthetisch']) {
      expect(JSON.stringify(weigering) + String(weigering)).not.toContain(iets);
    }
    expect(regels(opslag)).toEqual([[vlietdorp, 'raadplegen geweigerd', 'melding', 'M-1', 'C-20', 'onderzoek']]);
  });

  // Was V-18 (R-014).
  it('GC-092: verstrekken wat intussen elders is opgeslagen: 409 concept veranderd, verstrekken geweigerd', async () => {
    const opslag = opzet();
    await sla(opslag, '2026-10-26T09:00:00.000Z', 'Synthetisch: woont alleen.');
    const gezien = opslag.bijgewerktVan('M-1');
    await sla(opslag, '2026-10-26T09:10:00.000Z', 'Synthetisch: woont alleen, zoon komt dagelijks.');
    const voor = opslag.audit.length;

    const weigering = await fout(
      routes(opslag, '2026-10-26T09:15:00.000Z').verstrek(C15, 'M-1', { bijgewerkt: gezien }),
    );

    expect(gezien).toBe('2026-10-26T09:00:00.000Z');
    expect(weigering).toBeInstanceOf(ConflictException);
    expect(String((weigering as ConflictException).getStatus())).toBe('409');
    expect((weigering as ConflictException).getResponse()).toMatchObject({ reden: 'concept veranderd' });
    expect(opslag.versies.get('V-1') ?? []).toEqual([]);
    expect(opslag.bijgewerktVan('M-1')).toBe('2026-10-26T09:10:00.000Z');
    expect(opslag.concepten.get('V-1')?.onderwerpen).toEqual(zeven('Synthetisch: woont alleen, zoon komt dagelijks.'));
    // P-1, de cliënt van M-1, kan in het portaal geen verslag lezen.
    expect(opslag.cliënten.get('M-1')).toBe('P-1');
    const inHetPortaal = await fout(portaal(opslag).inzien(KEES, 'M-1'));
    expect(String(statusVoorWeigering(inHetPortaal))).toBe('404');
    expect(regels(opslag, voor)).toEqual([[vlietdorp, 'verstrekken geweigerd', 'verslag', 'V-1', 'C-15', 'onderzoek']]);
  });

  // Was V-19 (R-014).
  it('GC-093: na opnieuw openen verstrekt C-15 het verslag zoals het nu is: V-1 versie 1 verstrekt aan P-1', async () => {
    const opslag = opzet();
    await sla(opslag, '2026-10-26T09:00:00.000Z', 'Synthetisch: woont alleen.');
    const eerder = opslag.bijgewerktVan('M-1');
    await sla(opslag, '2026-10-26T09:10:00.000Z', 'Synthetisch: woont alleen, zoon komt dagelijks.');
    const verstrekken = new VerslagVerstrekken(opslag, () => '2026-10-26T09:20:00.000Z');
    expect(await fout(verstrekken.verstrekken(C15, 'M-1', eerder))).toBeInstanceOf(ConceptVeranderd);
    const voor = opslag.audit.length;

    const nu = opslag.bijgewerktVan('M-1');
    const verstrekt = await verstrekken.verstrekken(C15, 'M-1', nu);

    expect(nu).toBe('2026-10-26T09:10:00.000Z');
    expect(verstrekt).toMatchObject({ verslag: 'V-1', versie: 1, verstrektAan: 'P-1' });
    expect(verstrekt.verstrektOp.slice(0, 10)).toBe('2026-10-26');
    expect(opslag.versies.get('V-1')?.[0]?.onderwerpen).toEqual(
      zeven('Synthetisch: woont alleen, zoon komt dagelijks.'),
    );
    const concept = await new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')).inzien(C15, 'M-1');
    expect(concept.versies.map((v) => [v.versie, v.status, v.verstrektAan])).toEqual([[1, 'verstrekt', 'P-1']]);
    const melding = await meldingInzien(opslag, '2026-10-26').inzien(C15, 'M-1');
    expect(melding.onderzoek.dag).toBe('2026-10-26');
    const gelezen = await portaal(opslag).inzien(KEES, 'M-1');
    expect(gelezen).toMatchObject({ melding: 'M-1', verslag: 'V-1', versie: 1 });
    expect(gelezen.verstrektOp.slice(0, 10)).toBe('2026-10-26');
    expect(gelezen.onderwerpen.map((o) => [o.letter, o.inhoud])).toEqual(
      zeven('Synthetisch: woont alleen, zoon komt dagelijks.').map((o) => [o.letter, o.inhoud]),
    );
    expect(regels(opslag, voor).filter(([, handeling]) => handeling === 'verstrekken')).toEqual([
      [vlietdorp, 'verstrekken', 'verslag', 'V-1', 'C-15', 'onderzoek'],
    ]);
    // De weigering van eerder blijft staan.
    expect(regels(opslag).filter(([, handeling]) => String(handeling).startsWith('verstrekken'))).toEqual([
      [vlietdorp, 'verstrekken geweigerd', 'verslag', 'V-1', 'C-15', 'onderzoek'],
      [vlietdorp, 'verstrekken', 'verslag', 'V-1', 'C-15', 'onderzoek'],
    ]);
  });

  // Was V-20 (R-017).
  it('GC-094: CV-1 verwerken terwijl het concept elders is opgeslagen: 409 concept veranderd, corrigeren geweigerd', async () => {
    const opslag = opzet();
    opslag.zetConcept('M-1', 'V-1', zeven('Synthetisch: woont alleen.'));
    opslag.versies.set('V-1', [{ ...versie1, onderwerpen: zeven('Synthetisch: woont alleen.') }]);
    opslag.correctieverzoeken = [
      {
        id: 'CV-1',
        verslag: 'V-1',
        versie: 1,
        persoon: 'P-1',
        tekst: 'Synthetisch: ik woon niet alleen.',
        ingediendOp: '2026-10-28T10:00:00.000Z',
        afhandeling: null,
      },
    ];
    opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
    // T1: het concept na de verstrekking, zoals C-15 het op 2026-10-30 opent.
    await sla(opslag, '2026-10-27T10:00:00.000Z', 'Synthetisch: woont alleen.');
    const t1 = opslag.bijgewerktVan('M-1');
    await sla(opslag, '2026-10-30T09:00:00.000Z', 'Synthetisch: woont alleen, ander venster.');
    const voor = opslag.audit.length;

    const weigering = await fout(
      routes(opslag, '2026-10-30T10:00:00.000Z').verwerk(C15, 'M-1', 'CV-1', {
        onderwerpen: invoer('Synthetisch: woont samen.'),
        bijgewerkt: t1,
      }),
    );
    const bijVerwerken = regels(opslag, voor);

    expect(weigering).toBeInstanceOf(ConflictException);
    expect(String((weigering as ConflictException).getStatus())).toBe('409');
    expect((weigering as ConflictException).getResponse()).toMatchObject({ reden: 'concept veranderd' });
    expect(opslag.versies.get('V-1')).toEqual([{ ...versie1, onderwerpen: zeven('Synthetisch: woont alleen.') }]);
    const concept = await new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')).inzien(C15, 'M-1');
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([[1, 'verstrekt']]);
    const cv1 = opslag.correctieverzoeken.find((v) => v.id === 'CV-1');
    expect(cv1?.afhandeling).toBeNull();
    expect(correctiestatus(cv1?.afhandeling ?? null)).toBe('open');
    const taak = opslag.taken.find((t) => t.correctieverzoek === 'CV-1');
    expect(
      taakVan(
        { id: 'T-CV-1', soort: 'correctieverzoek', correctieverzoek: 'CV-1', afgehandeld: taak?.afgehandeld ?? null },
        opslag.meldingen[0]?.toegewezenAan ?? null,
      ),
    ).toMatchObject({ status: 'open', eigenaar: 'C-15' });
    expect(opslag.concepten.get('V-1')?.onderwerpen).toEqual(zeven('Synthetisch: woont alleen, ander venster.'));
    expect(await portaal(opslag).inzien(KEES, 'M-1')).toMatchObject({ verslag: 'V-1', versie: 1 });
    expect(bijVerwerken).toEqual([[vlietdorp, 'corrigeren geweigerd', 'verslag', 'V-1', 'C-15', 'onderzoek']]);
  });
});
