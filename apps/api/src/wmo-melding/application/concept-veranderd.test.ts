import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { VerslagController } from '../adapters/http/verslag.controller.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { ConceptVeranderd, zelfdeBijgewerkt } from './concept-veranderd.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from './correctie-afhandelen.js';
import { CONCEPT_BIJGEWERKT, GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { ConceptBijwerken, ConceptInzien } from './verslag-opstellen.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// Besluit B5 (docs/ontwerp/plan-achterstand-in-sporen.md, #257; ADR-0028, aanvulling 2026-12-04): verstrekken en
// verwerken met het `bijgewerkt` van het concept zoals de consulent het zag. Is het concept daarna opgeslagen, in een
// ander tabblad of door een collega na herverdelen, dan 409 met de reden `concept veranderd`, één auditregel van de
// weigering, en verandert er niets (dreigingsmodel verslag T2 en T4). Gemeente Vlietdorp; ID's synthetisch [A].
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const NU = '2026-10-30T10:00:00.000Z';
/** Het tijdstip waarop een ander tabblad het concept opsloeg. */
const ELDERS = '2026-10-29T16:00:00.000Z';

const zeven = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: null,
  }));
const invoer = (a: string) => zeven(a).map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined }));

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
  opslag.zetConcept('M-1', 'V-1', zeven('woont alleen'));
  return opslag;
}

/** Versie 1 verstrekt, met een open correctieverzoek CV-1. */
function metVerzoek(opslag: GeheugenVerslagopslag): void {
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen: zeven('woont alleen') },
  ]);
  opslag.correctieverzoeken = [
    {
      id: 'CV-1',
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      tekst: 'Ik woon niet alleen.',
      ingediendOp: '2026-10-28T10:00:00.000Z',
      afhandeling: null,
    },
  ];
  opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
}

/** Een ander tabblad slaat het concept op, zonder dat de inhoud verandert. */
const elders = (opslag: GeheugenVerslagopslag) =>
  new ConceptBijwerken(
    opslag,
    () => ELDERS,
    () => 'V-1',
  ).bijwerken(C15, 'M-1', invoer('woont alleen'), 1);

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const handelingen = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel.handeling);

describe('zelfdeBijgewerkt', () => {
  it('hetzelfde moment, ook in een andere schrijfwijze; null alleen als er ook geen concept is', () => {
    expect(zelfdeBijgewerkt('2026-10-19T12:00:00.000Z', '2026-10-19T12:00:00.000Z')).toBe(true);
    expect(zelfdeBijgewerkt('2026-10-19T14:00:00+02:00', '2026-10-19T12:00:00.000Z')).toBe(true);
    expect(zelfdeBijgewerkt('2026-10-19T12:00:00.001Z', '2026-10-19T12:00:00.000Z')).toBe(false);
    expect(zelfdeBijgewerkt(null, undefined)).toBe(true);
    expect(zelfdeBijgewerkt(null, '2026-10-19T12:00:00.000Z')).toBe(false);
    expect(zelfdeBijgewerkt('2026-10-19T12:00:00.000Z', undefined)).toBe(false);
    expect(zelfdeBijgewerkt('geen tijdstip', '2026-10-19T12:00:00.000Z')).toBe(false);
  });
});

describe('verstrekken met bijgewerkt als voorwaarde (B5)', () => {
  it('na opslaan in een ander tabblad: 409 concept veranderd, verstrekken geweigerd, geen versie', async () => {
    const opslag = opzet();
    const zag = opslag.bijgewerktVan('M-1');
    await elders(opslag);
    const voor = opslag.audit.length;

    const weigering = await fout(new VerslagVerstrekken(opslag, () => NU).verstrekken(C15, 'M-1', zag));

    expect(weigering).toBeInstanceOf(ConceptVeranderd);
    expect(opslag.versies.get('V-1') ?? []).toEqual([]);
    expect(handelingen(opslag).slice(voor)).toEqual(['verstrekken geweigerd']);
    expect(opslag.audit.at(-1)?.regel).toMatchObject({ objecttype: 'verslag', objectId: 'V-1', doel: 'onderzoek' });
  });

  it('niets gezien (null) terwijl er een concept is: 409; met het concept zoals het nu is: verstrekt', async () => {
    const opslag = opzet();
    const verstrekken = new VerslagVerstrekken(opslag, () => NU);

    expect(await fout(verstrekken.verstrekken(C15, 'M-1', null))).toBeInstanceOf(ConceptVeranderd);
    expect((await verstrekken.verstrekken(C15, 'M-1', CONCEPT_BIJGEWERKT)).versie).toBe(1);
    expect(handelingen(opslag)).toEqual(['verstrekken geweigerd', 'verstrekken']);
  });

  it('al verstrekt gaat voor: 409 zonder reden, ook met een oud bijgewerkt', async () => {
    const opslag = opzet();
    const verstrekken = new VerslagVerstrekken(opslag, () => NU);
    await verstrekken.verstrekken(C15, 'M-1', CONCEPT_BIJGEWERKT);

    expect(((await fout(verstrekken.verstrekken(C15, 'M-1', null))) as Error).name).toBe('AlVerstrekt');
  });
});

describe('verwerken met bijgewerkt als voorwaarde (B5)', () => {
  it('na opslaan in een ander tabblad: 409 concept veranderd, corrigeren geweigerd, niets verwerkt', async () => {
    const opslag = opzet();
    metVerzoek(opslag);
    const zag = opslag.bijgewerktVan('M-1');
    await elders(opslag);
    const voor = opslag.audit.length;

    const weigering = await fout(
      new CorrectieVerwerken(opslag, () => NU).verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), zag),
    );

    expect(weigering).toBeInstanceOf(ConceptVeranderd);
    expect(opslag.versies.get('V-1')).toHaveLength(1);
    expect(opslag.correctieverzoeken[0]?.afhandeling).toBeNull();
    expect(opslag.taken[0]?.afgehandeld).toBeNull();
    expect(opslag.bijgewerktVan('M-1')).toBe(ELDERS);
    expect(handelingen(opslag).slice(voor)).toEqual(['corrigeren geweigerd']);
  });

  it('na verwerken is het concept bijgewerkt op het tijdstip van de nieuwe versie (de werkplek rekent daarop)', async () => {
    const opslag = opzet();
    metVerzoek(opslag);

    const verwerkt = await new CorrectieVerwerken(opslag, () => NU).verwerken(
      C15,
      'M-1',
      'CV-1',
      invoer('woont samen'),
      opslag.bijgewerktVan('M-1'),
    );

    expect(opslag.bijgewerktVan('M-1')).toBe(verwerkt.verstrektOp);
  });

  it('al afgehandeld gaat voor: 409 zonder reden; niet overnemen vraagt geen bijgewerkt', async () => {
    const opslag = opzet();
    metVerzoek(opslag);
    await new CorrectieNietOvernemen(opslag, () => NU).nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: 'Synthetisch.' });

    const weigering = await fout(
      new CorrectieVerwerken(opslag, () => NU).verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), null),
    );
    expect((weigering as Error).name).toBe('AlAfgehandeld');
  });
});

describe('de route: 409 met de reden als veld, en zonder bijgewerkt 400 (ADR-0028, aanvulling 2026-12-04)', () => {
  function controller(opslag: GeheugenVerslagopslag) {
    const nu = () => NU;
    return new VerslagController(
      new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
      new ConceptBijwerken(opslag, nu, () => 'V-1'),
      new VerslagVerstrekken(opslag, nu),
      new CorrectieVerwerken(opslag, nu),
      new CorrectieNietOvernemen(opslag, nu),
    );
  }

  it('verstrekken en verwerken: 409 met message, error, statusCode en reden', async () => {
    const opslag = opzet();
    const routes = controller(opslag);
    const verstrekt = await fout(routes.verstrek(C15, 'M-1', { bijgewerkt: '2026-10-01T00:00:00.000Z' }));
    await routes.verstrek(C15, 'M-1', { bijgewerkt: CONCEPT_BIJGEWERKT });
    metVerzoek(opslag);
    const verwerkt = await fout(
      routes.verwerk(C15, 'M-1', 'CV-1', { onderwerpen: invoer('woont samen'), bijgewerkt: null }),
    );

    for (const weigering of [verstrekt, verwerkt]) {
      expect(weigering).toBeInstanceOf(ConflictException);
      expect((weigering as ConflictException).getResponse()).toEqual({
        message: 'Het concept is intussen opgeslagen',
        error: 'Conflict',
        statusCode: 409,
        reden: 'concept veranderd',
      });
    }
  });

  it('zonder bijgewerkt, of met een veld te veel: 400 en niets in de audit', async () => {
    const opslag = opzet();
    const routes = controller(opslag);

    const weigeringen = [
      await fout(routes.verstrek(C15, 'M-1', undefined)),
      await fout(routes.verstrek(C15, 'M-1', { bijgewerkt: CONCEPT_BIJGEWERKT, extra: 1 })),
      await fout(routes.verwerk(C15, 'M-1', 'CV-1', { onderwerpen: invoer('woont samen') })),
    ];

    expect(weigeringen.map((w) => (w as { getStatus?: () => number }).getStatus?.())).toEqual([400, 400, 400]);
    expect(opslag.audit).toEqual([]);
  });
});
