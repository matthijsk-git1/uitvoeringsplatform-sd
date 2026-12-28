import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { AlAfgehandeld, CorrectieNietOvernemen, CorrectieVerwerken } from './correctie-afhandelen.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { AlVerstrekt, VerslagVerstrekken } from './verslag-verstrekken.js';
import type { Verslagopslag } from './verslagopslag.js';

// ADR-0033: twee schrijvers tegelijk op één melding. De tweede wacht op de lock, ziet daarna wat de eerste
// deed en weigert met een auditregel: al verstrekt of al afgehandeld (409). Twee verschillende correcties
// krijgen elk een eigen versie. Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1 en toegewezen aan
// C-15; V-1 is het verslag.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const NU = '2026-11-13T10:00:00.000Z';

const onderwerpen = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek 2026-10-19',
  }));
const invoer = (a: string) =>
  onderwerpen(a).map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined, herkomst: o.herkomst ?? undefined }));

function opzet(): GeheugenVerslagopslag {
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
  opslag.zetConcept('M-1', 'V-1', onderwerpen('Synthetisch: P-1 woont alleen.'));
  return opslag;
}

/** Versie 1 verstrekt, met open correctieverzoeken en hun taken. */
function metVerzoeken(opslag: GeheugenVerslagopslag, ...ids: string[]): void {
  opslag.versies.set('V-1', [
    {
      versie: 1,
      verstrektOp: '2026-10-26T09:00:00.000Z',
      verstrektAan: 'P-1',
      onderwerpen: onderwerpen('Synthetisch: P-1 woont alleen.'),
    },
  ]);
  for (const id of ids) {
    opslag.correctieverzoeken.push({
      id,
      verslag: 'V-1',
      versie: 1,
      persoon: 'P-1',
      tekst: `Synthetisch: correctie ${id}`,
      ingediendOp: '2026-10-28T10:00:00.000Z',
      afhandeling: null,
    });
    opslag.taken.push({ melding: 'M-1', correctieverzoek: id, afgehandeld: null });
  }
}

const handelingen = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel.handeling);

/** De uitkomst van elke poging: wat lukte, of de naam van de weigering. */
const uitkomsten = (pogingen: Promise<unknown>[]) =>
  Promise.allSettled(pogingen).then((r) =>
    r.map((u) => (u.status === 'fulfilled' ? 'gelukt' : u.reason instanceof Error ? u.reason.name : 'onbekend')),
  );

describe('gelijktijdig op één melding (ADR-0033)', () => {
  it('twee keer verstrekken tegelijk: één versie 1, de tweede 409 met een auditregel', async () => {
    const opslag = opzet();
    const verstrekken = new VerslagVerstrekken(opslag, () => NU);

    const uitkomst = await uitkomsten([
      verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')),
      verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')),
    ]);

    expect(uitkomst.sort()).toEqual(['AlVerstrekt', 'gelukt']);
    expect(opslag.versies.get('V-1')?.map((v) => v.versie)).toEqual([1]);
    expect(handelingen(opslag).sort()).toEqual(['verstrekken', 'verstrekken geweigerd']);
    expect(new AlVerstrekt().name).toBe('AlVerstrekt');
  });

  it('hetzelfde correctieverzoek twee keer verwerken tegelijk: één nieuwe versie, de tweede 409', async () => {
    const opslag = opzet();
    metVerzoeken(opslag, 'CV-1');
    const verwerken = new CorrectieVerwerken(opslag, () => NU);
    const nieuw = invoer('Synthetisch: P-1 woont samen.');

    const uitkomst = await uitkomsten([
      verwerken.verwerken(C15, 'M-1', 'CV-1', nieuw, opslag.bijgewerktVan('M-1')),
      verwerken.verwerken(C15, 'M-1', 'CV-1', nieuw, opslag.bijgewerktVan('M-1')),
    ]);

    expect(uitkomst.sort()).toEqual(['AlAfgehandeld', 'gelukt']);
    expect(opslag.versies.get('V-1')?.map((v) => v.versie)).toEqual([1, 2]);
    expect(handelingen(opslag).sort()).toEqual(['corrigeren', 'corrigeren geweigerd']);
  });

  it('verwerken en niet overnemen tegelijk: één afhandeling, de tweede 409 met een auditregel', async () => {
    const opslag = opzet();
    metVerzoeken(opslag, 'CV-1');
    const verwerken = new CorrectieVerwerken(opslag, () => NU);
    const nietOvernemen = new CorrectieNietOvernemen(opslag, () => NU);

    const uitkomst = await uitkomsten([
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('Synthetisch: P-1 woont samen.'), opslag.bijgewerktVan('M-1')),
      nietOvernemen.nietOvernemen(C15, 'M-1', 'CV-1', { uitleg: 'Synthetisch: klopt al.' }),
    ]);

    expect(uitkomst).toEqual(['gelukt', 'AlAfgehandeld']);
    expect(opslag.correctieverzoeken[0]?.afhandeling?.uitkomst).toBe('verwerkt');
    expect(opslag.versies.get('V-1')?.map((v) => v.versie)).toEqual([1, 2]);
    expect(handelingen(opslag)).toEqual(['corrigeren', 'correctie afhandelen geweigerd']);
    expect(new AlAfgehandeld().name).toBe('AlAfgehandeld');
  });

  it('twee verschillende correctieverzoeken tegelijk, met hetzelfde concept gezien: de tweede 409 (B5); daarna versie 3', async () => {
    const opslag = opzet();
    metVerzoeken(opslag, 'CV-1', 'CV-2');
    const verwerken = new CorrectieVerwerken(opslag, () => NU);
    const gezien = opslag.bijgewerktVan('M-1');

    const uitkomst = await uitkomsten([
      verwerken.verwerken(C15, 'M-1', 'CV-1', invoer('Synthetisch: P-1 woont samen.'), gezien),
      verwerken.verwerken(C15, 'M-1', 'CV-2', invoer('Synthetisch: P-1 woont samen met een kat.'), gezien),
    ]);

    expect(uitkomst).toEqual(['gelukt', 'ConceptVeranderd']);
    expect(opslag.versies.get('V-1')?.map((v) => v.versie)).toEqual([1, 2]);
    expect(opslag.correctieverzoeken[1]?.afhandeling).toBeNull();
    expect(handelingen(opslag)).toEqual(['corrigeren', 'corrigeren geweigerd']);

    // Met het concept zoals het nu is (opnieuw opgehaald), wordt het tweede verzoek versie 3.
    const derde = await verwerken.verwerken(
      C15,
      'M-1',
      'CV-2',
      invoer('Synthetisch: P-1 woont samen met een kat.'),
      opslag.bijgewerktVan('M-1'),
    );
    expect(derde.versie).toBe(3);
  });
});

describe('de geheugenopslag bewaakt de lock (ADR-0033)', () => {
  it('weigert schrijven zonder lock op de melding', async () => {
    const opslag = opzet();
    metVerzoeken(opslag, 'CV-1');
    const versie = { versie: 2, verstrektOp: NU, verstrektAan: 'P-1' };
    const afhandeling = {
      uitkomst: 'niet overgenomen',
      nieuweVersie: null,
      uitleg: 'Synthetisch: klopt al.',
      door: 'C-15',
      tijdstip: NU,
    } as const;
    const pogingen: ((o: Verslagopslag) => Promise<unknown>)[] = [
      (o) => o.bewaarConcept('V-1', NU, 'C-15', onderwerpen('Synthetisch: anders.')),
      (o) => o.voegVersieToe('V-1', versie, 'C-15', onderwerpen('Synthetisch: anders.')),
      (o) => o.handelCorrectieverzoekAf('CV-1', 'V-1', afhandeling),
      (o) => o.maakVerslag('V-2', 'M-1'),
      (o) => o.voegCorrectietaakToe('M-1', 'CV-1'),
      (o) =>
        o.voegReactieToe('V-1', 1, 'P-1', { verslag: 'klopt', oplossing: 'eens', aanvraag: 'ziet af', tijdstip: NU }),
    ];
    for (const poging of pogingen) {
      await expect(opslag.binnen(vlietdorp, poging)).rejects.toThrow(/zonder lock/);
    }
    await expect(
      opslag.binnen(vlietdorp, async (o) => {
        await o.vergrendelMelding('M-1');
        await o.handelCorrectieverzoekAf('CV-1', 'V-1', afhandeling);
      }),
    ).resolves.toBeUndefined();
  });

  it('een tweede transactie wacht tot de eerste klaar is', async () => {
    const opslag = opzet();
    const volgorde: string[] = [];
    let laatEersteGaan = (): void => undefined;
    const poort = new Promise<void>((los) => {
      laatEersteGaan = los;
    });
    const eerste = opslag.binnen(vlietdorp, async (o) => {
      await o.vergrendelMelding('M-1');
      volgorde.push('eerste heeft de lock');
      await poort;
      volgorde.push('eerste klaar');
    });
    const tweede = opslag.binnen(vlietdorp, async (o) => {
      await o.vergrendelMelding('M-1');
      volgorde.push('tweede heeft de lock');
    });
    await new Promise((los) => setTimeout(los, 10));
    expect(volgorde).toEqual(['eerste heeft de lock']);
    laatEersteGaan();
    await Promise.all([eerste, tweede]);
    expect(volgorde).toEqual(['eerste heeft de lock', 'eerste klaar', 'tweede heeft de lock']);
  });
});
