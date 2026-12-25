import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from './correctie-afhandelen.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { NietVerstrekt } from './niet-verstrekt.js';

// Randgevallen bij het afhandelen van een correctieverzoek (R-017; ADR-0029). Gemeente Vlietdorp; ID's
// synthetisch [A]. M-1 is van P-1, toegewezen aan C-15; V-1 versie 1 is verstrekt; CV-1 staat open, met
// een taak. M-2 is van P-1 met verslag V-2 en geen verzoek.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C99 = { id: 'C-99', gemeente: vlietdorp, rollen: ['consulent'] };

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
    {
      id: 'M-2',
      zaaknummer: '2027-000002',
      meldingsdatum: '2026-09-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1').set('M-2', 'P-1');
  opslag.instemmingen.add('P-1');
  opslag.zetConcept('M-1', 'V-1', zeven('woont alleen'));
  opslag.zetConcept('M-2', 'V-2', zeven('woont alleen'));
  opslag.versies.set('V-1', [
    { versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen: zeven('woont alleen') },
  ]);
  opslag.correctieverzoeken = [
    {
      id: 'CV-1',
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      tekst: 'Ik woon niet alleen, ik woon samen.',
      ingediendOp: '2026-10-28T10:00:00.000Z',
      afhandeling: null,
    },
  ];
  opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
  const nu = () => '2026-10-30T10:00:00.000Z';
  return {
    opslag,
    verwerken: new CorrectieVerwerken(opslag, nu),
    nietOvernemen: new CorrectieNietOvernemen(opslag, nu),
  };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype]);
const ongewijzigd = (opslag: GeheugenVerslagopslag) => {
  expect(opslag.versies.get('V-1')).toHaveLength(1);
  expect(opslag.correctieverzoeken[0]?.afhandeling).toBeNull();
  expect(opslag.taken[0]?.afgehandeld).toBeNull();
};

describe('verwerken: randgevallen (R-017)', () => {
  it('zonder toewijzing, een onbekend verzoek of een verzoek bij een andere melding: 404 op de melding', async () => {
    const { opslag, verwerken } = opzet();

    expect(
      statusVoorWeigering(
        await fout(verwerken.verwerken(C99, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1'))),
      ),
    ).toBe(404);
    expect(
      statusVoorWeigering(
        await fout(verwerken.verwerken(C15, 'M-1', 'CV-9', invoer('woont samen'), opslag.bijgewerktVan('M-1'))),
      ),
    ).toBe(404);
    expect(
      statusVoorWeigering(
        await fout(verwerken.verwerken(C15, 'M-2', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-2'))),
      ),
    ).toBe(404);

    ongewijzigd(opslag);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.objectId])).toEqual([
      ['C-99', 'corrigeren geweigerd', 'melding', 'M-1'],
      ['C-15', 'corrigeren geweigerd', 'melding', 'M-1'],
      ['C-15', 'corrigeren geweigerd', 'melding', 'M-2'],
    ]);
  });

  it('zonder wijziging, met een leeg onderwerp of zonder instemming: 422; niets verandert', async () => {
    const { opslag, verwerken } = opzet();

    const zelfde = await fout(
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont alleen'), opslag.bijgewerktVan('M-1')),
    );
    const onvolledig = await fout(
      verwerken.verwerken(C15, 'M-1', 'CV-1', [{ letter: 'a', inhoud: 'woont samen' }], opslag.bijgewerktVan('M-1')),
    );
    opslag.instemmingen.clear();
    const zonderInstemming = await fout(
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1')),
    );

    expect([zelfde, onvolledig, zonderInstemming].map(statusVoorWeigering)).toEqual([422, 422, 422]);
    expect(String(zelfde)).toContain('het verslag verandert niet');
    // Besluit 1 (2026-11-14): de reden als veld, en bij een leeg onderwerp de lege letters (ADR-0028, aanvulling).
    expect([zelfde, onvolledig, zonderInstemming].map((w) => (w as NietVerstrekt).weigering)).toEqual([
      { reden: 'geen wijziging' },
      { reden: 'leeg onderwerp', leeg: ['b', 'c', 'd', 'e', 'f', 'g'] },
      { reden: 'geen instemming' },
    ]);
    expect(String(onvolledig)).toContain('onderwerp b, c, d, e, f, g leeg');
    ongewijzigd(opslag);
    expect(regels(opslag)).toEqual([
      ['corrigeren geweigerd', 'verslag'],
      ['corrigeren geweigerd', 'verslag'],
      ['corrigeren geweigerd', 'verslag'],
    ]);
  });

  // Het onderwerp als veld, behalve bij een onbekende letter (ADR-0028, aanvulling 2026-12-04, #256).
  it.each([
    ['een onbekende letter', [{ letter: 'h', inhoud: 'x' }], 'onbekend onderwerp h', { reden: 'ongeldig onderwerp' }],
    [
      'een letter dubbel',
      [...invoer('woont samen'), { letter: 'a', inhoud: 'x' }],
      'onderwerp a dubbel',
      { reden: 'ongeldig onderwerp', onderwerp: 'a' },
    ],
    [
      'niet van toepassing zonder reden',
      [...invoer('woont samen').filter((o) => o.letter !== 'c'), { letter: 'c', nietVanToepassing: { reden: ' ' } }],
      'onderwerp c: reden ontbreekt',
      { reden: 'ongeldig onderwerp', onderwerp: 'c' },
    ],
    [
      'inhoud én niet van toepassing',
      [{ letter: 'e', inhoud: 'x', nietVanToepassing: { reden: 'y' } }],
      'onderwerp e heeft inhoud én niet van toepassing',
      { reden: 'ongeldig onderwerp', onderwerp: 'e' },
    ],
  ])(
    '%s: 422 met de reden ongeldig onderwerp, zonder lege letters; één auditregel',
    async (_wat, onderwerpen, zin, veld) => {
      const { opslag, verwerken } = opzet();

      const weigering = await fout(verwerken.verwerken(C15, 'M-1', 'CV-1', onderwerpen, opslag.bijgewerktVan('M-1')));

      expect(statusVoorWeigering(weigering)).toBe(422);
      expect((weigering as NietVerstrekt).weigering).toEqual(veld);
      expect((weigering as NietVerstrekt).message).toBe(`Ongeldige invoer: ${zin}`);
      ongewijzigd(opslag);
      expect(regels(opslag)).toEqual([['corrigeren geweigerd', 'verslag']]);
    },
  );

  it('een weigering van toegang (404) of al afgehandeld (409) krijgt geen reden', async () => {
    const { opslag, verwerken } = opzet();
    const zonderToegang = await fout(
      verwerken.verwerken(C99, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1')),
    );
    await verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1'));
    const nogEens = await fout(
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen met kind'), opslag.bijgewerktVan('M-1')),
    );

    expect([zonderToegang, nogEens].map(statusVoorWeigering)).toEqual([404, 409]);
    expect(zonderToegang).not.toBeInstanceOf(NietVerstrekt);
    expect(nogEens).not.toBeInstanceOf(NietVerstrekt);
  });

  it('al afgehandeld: 409, ook voor niet overnemen; er komt geen derde versie', async () => {
    const { opslag, verwerken, nietOvernemen } = opzet();
    await verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1'));

    const nogEens = await fout(
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen met kind'), opslag.bijgewerktVan('M-1')),
    );
    const toch = await fout(nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: 'x' }));

    expect([nogEens, toch].map(statusVoorWeigering)).toEqual([409, 409]);
    expect(opslag.versies.get('V-1')?.map((v) => v.versie)).toEqual([1, 2]);
    expect(regels(opslag)).toEqual([
      ['corrigeren', 'verslag'],
      ['corrigeren geweigerd', 'verslag'],
      ['correctie afhandelen geweigerd', 'correctieverzoek'],
    ]);
  });

  it('de nieuwe versie gaat ook in het concept, zodat de consulent verder werkt vanaf wat verstrekt is', async () => {
    const { opslag, verwerken } = opzet();

    await verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1'));

    expect(opslag.concepten.get('V-1')?.onderwerpen.find((o) => o.letter === 'a')?.inhoud).toBe('woont samen');
  });
});

describe('het bericht bij een nieuwe versie (R-017, R-021; V-KG6)', () => {
  it('verwerken maakt een bericht verslag bij versie 2, voor de cliënt, toegankelijk bij verwerken', async () => {
    const { opslag } = opzet();
    const verwerken = new CorrectieVerwerken(
      opslag,
      () => '2026-10-30T10:00:00.000Z',
      () => 'eigen-id',
    );

    await verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont samen'), opslag.bijgewerktVan('M-1'));

    expect(opslag.berichten).toEqual([
      {
        id: 'B-eigen-id',
        persoon: 'P-1',
        melding: 'M-1',
        verslag: 'V-1',
        versie: 2,
        toegankelijkOp: '2026-10-30T10:00:00.000Z',
      },
    ]);
    expect(regels(opslag)).toEqual([['corrigeren', 'verslag']]);
  });

  it('niet overnemen en een geweigerd verwerken maken geen bericht (vraag 2 van het voorstel)', async () => {
    const { opslag, verwerken, nietOvernemen } = opzet();
    await fout(verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('woont alleen'), opslag.bijgewerktVan('M-1')));
    await nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: 'Synthetisch: het klopt zoals het er staat.' });

    expect(opslag.berichten).toEqual([]);
  });
});

describe('niet overnemen: randgevallen (R-017)', () => {
  it('zonder uitleg: een gewone invoerfout, zonder reden; besluit 1 gaat over verstrekken en verwerken', async () => {
    const { nietOvernemen } = opzet();

    const weigering = await fout(nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: ' ' }));

    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(weigering).not.toBeInstanceOf(NietVerstrekt);
  });

  it('zonder uitleg: 422 met een auditregel op het verzoek; de tekst van de cliënt staat niet in de fout', async () => {
    const { opslag, nietOvernemen } = opzet();

    const weigering = await fout(nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: '  ' }));

    expect(statusVoorWeigering(weigering)).toBe(422);
    expect(String(weigering)).not.toContain('woon');
    ongewijzigd(opslag);
    expect(regels(opslag)).toEqual([['correctie afhandelen geweigerd', 'correctieverzoek']]);
  });

  it('zonder toewijzing: 404 op de melding', async () => {
    const { opslag, nietOvernemen } = opzet();

    expect(statusVoorWeigering(await fout(nietOvernemen.nietOvernemen(C99, 'M-1', 'CV-1', { uitleg: 'x' })))).toBe(404);
    ongewijzigd(opslag);
    expect(regels(opslag)).toEqual([['correctie afhandelen geweigerd', 'melding']]);
  });

  it('een verzoek bij een andere melding: 404 op de melding in het pad; het verzoek blijft open (S3)', async () => {
    const { opslag, nietOvernemen } = opzet();

    const weigering = await fout(nietOvernemen.nietOvernemen(C15, 'M-2', 'CV-1', { uitleg: 'x' }));

    expect(statusVoorWeigering(weigering)).toBe(404);
    expect(String(weigering)).not.toContain('woon');
    ongewijzigd(opslag);
    expect(opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.objectId])).toEqual([
      ['C-15', 'correctie afhandelen geweigerd', 'melding', 'M-2'],
    ]);
  });
});
