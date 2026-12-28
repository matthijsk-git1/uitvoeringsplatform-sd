import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { parseGemeente } from '../../../gemeente/gemeente.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from '../../application/correctie-afhandelen.js';
import { CONCEPT_BIJGEWERKT, GeheugenVerslagopslag } from '../../application/geheugen-verslagopslag.testhulp.js';
import { ConceptBijwerken, ConceptInzien } from '../../application/verslag-opstellen.js';
import { VerslagVerstrekken } from '../../application/verslag-verstrekken.js';
import { LETTERS, type Onderwerp } from '../../domain/verslag.js';
import { VerslagController } from './verslag.controller.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';

// De vorm van een weigering bij verstrekken en verwerken (R-014, R-017; ADR-0028, aanvulling 2026-11-14;
// besluit 1 van Matthijs). Een 422 heeft naast `message` het veld `reden`, en bij een leeg onderwerp `leeg`;
// `message` blijft zoals hij was. 404 en 409 veranderen niet. De controller met de echte use cases op een
// opslag in het geheugen. Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van P-1, toegewezen aan C-15.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };

const onderwerp = (letter: string, a = 'woont alleen'): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: null,
});
/** Het concept zoals de consulent het zag (besluit B5): dat van `zetConcept`. */
const GEZIEN = { bijgewerkt: CONCEPT_BIJGEWERKT };
const body = (a: string) => ({
  onderwerpen: LETTERS.map((l) => ({ letter: l, inhoud: onderwerp(l, a).inhoud })),
  ...GEZIEN,
});

function opzet(letters: readonly string[] = LETTERS) {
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
  opslag.zetConcept(
    'M-1',
    'V-1',
    letters.map((l) => onderwerp(l)),
  );
  const nu = () => '2026-10-26T09:00:00.000Z';
  const controller = new VerslagController(
    new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
    new ConceptBijwerken(opslag, nu, () => 'V-NIEUW'),
    new VerslagVerstrekken(opslag, nu),
    new CorrectieVerwerken(opslag, nu),
    new CorrectieNietOvernemen(opslag, nu),
  );
  return { opslag, controller };
}

/** M-1 met versie 1 verstrekt en een open correctieverzoek CV-1. */
async function metCorrectie() {
  const t = opzet();
  await t.controller.verstrek(C15, 'M-1', GEZIEN);
  t.opslag.correctieverzoeken = [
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
  t.opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
  t.opslag.audit.length = 0;
  return t;
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

/** Het antwoord zoals NestJS het als JSON stuurt. */
function antwoord(uitzondering: unknown): unknown {
  if (!(uitzondering instanceof Error) || !('getResponse' in uitzondering)) throw new Error('Geen HttpException');
  return (uitzondering as UnprocessableEntityException).getResponse();
}

const vierTweeTwee = (message: string, veld: object) => ({
  message,
  error: 'Unprocessable Entity',
  statusCode: 422,
  ...veld,
});

const regels = (opslag: GeheugenVerslagopslag) =>
  opslag.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.objectId]);

describe('verstrekken: 422 met reden (R-014; ADR-0028, aanvulling 2026-11-14)', () => {
  it('een leeg onderwerp: reden leeg onderwerp en de lege letters; message zoals voorheen', async () => {
    const { opslag, controller } = opzet(LETTERS.filter((l) => l !== 'd' && l !== 'g'));

    const weigering = await fout(controller.verstrek(C15, 'M-1', GEZIEN));

    expect(weigering).toBeInstanceOf(UnprocessableEntityException);
    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: onderwerp d, g leeg', { reden: 'leeg onderwerp', leeg: ['d', 'g'] }),
    );
    // De zin zonder het nieuwe veld is precies wat een 422 zonder reden geeft (achterwaarts verenigbaar).
    const zonderVeld = { ...(antwoord(weigering) as Record<string, unknown>) };
    delete zonderVeld['reden'];
    delete zonderVeld['leeg'];
    expect(zonderVeld).toEqual(new UnprocessableEntityException('Ongeldige invoer: onderwerp d, g leeg').getResponse());
    expect(regels(opslag)).toEqual([['C-15', 'verstrekken geweigerd', 'verslag', 'V-1']]);
  });

  it('zonder instemming met het portaal: reden geen instemming, zonder leeg', async () => {
    const { opslag, controller } = opzet();
    opslag.instemmingen.clear();

    const weigering = await fout(controller.verstrek(C15, 'M-1', GEZIEN));

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: verstrekken per post is nog niet mogelijk', { reden: 'geen instemming' }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'verstrekken geweigerd', 'verslag', 'V-1']]);
  });

  it('zonder verslag: reden geen verslag; de auditregel op de melding', async () => {
    const { opslag, controller } = opzet();
    opslag.verslagen.clear();

    const weigering = await fout(controller.verstrek(C15, 'M-1', GEZIEN));

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: er is nog geen verslag', { reden: 'geen verslag' }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'verstrekken geweigerd', 'melding', 'M-1']]);
  });

  it('zonder toewijzing: een kale 404, ook met een leeg onderwerp; geen reden die iets verraadt', async () => {
    const { opslag, controller } = opzet(['a']);

    const weigering = await fout(controller.verstrek(C20, 'M-1', GEZIEN));

    expect(weigering).toBeInstanceOf(NotFoundException);
    expect(antwoord(weigering)).toEqual({ message: 'Not Found', statusCode: 404 });
    expect(regels(opslag)).toEqual([['C-20', 'verstrekken geweigerd', 'melding', 'M-1']]);
  });

  it('al verstrekt: 409 zoals voorheen, zonder reden', async () => {
    const { opslag, controller } = opzet();
    await controller.verstrek(C15, 'M-1', GEZIEN);

    const weigering = await fout(controller.verstrek(C15, 'M-1', GEZIEN));

    expect(weigering).toBeInstanceOf(ConflictException);
    expect(antwoord(weigering)).toEqual({ message: 'Het verslag is al verstrekt', error: 'Conflict', statusCode: 409 });
    expect(regels(opslag).at(-1)).toEqual(['C-15', 'verstrekken geweigerd', 'verslag', 'V-1']);
  });
});

describe('verwerken: 422 met reden (R-017; ADR-0028, aanvulling 2026-11-14)', () => {
  it('zonder wijziging: reden geen wijziging', async () => {
    const { opslag, controller } = await metCorrectie();

    const weigering = await fout(controller.verwerk(C15, 'M-1', 'CV-1', body('woont alleen')));

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: het verslag verandert niet; neem de correctie dan niet over, met uitleg', {
        reden: 'geen wijziging',
      }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'corrigeren geweigerd', 'verslag', 'V-1']]);
  });

  it('een leeg onderwerp: reden leeg onderwerp met de lege letters', async () => {
    const { opslag, controller } = await metCorrectie();

    const weigering = await fout(
      controller.verwerk(C15, 'M-1', 'CV-1', { onderwerpen: [{ letter: 'a', inhoud: 'woont samen' }], ...GEZIEN }),
    );

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: onderwerp b, c, d, e, f, g leeg', {
        reden: 'leeg onderwerp',
        leeg: ['b', 'c', 'd', 'e', 'f', 'g'],
      }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'corrigeren geweigerd', 'verslag', 'V-1']]);
  });

  it('een ongeldig onderwerp: reden ongeldig onderwerp, zonder leeg', async () => {
    const { opslag, controller } = await metCorrectie();

    const weigering = await fout(
      controller.verwerk(C15, 'M-1', 'CV-1', { onderwerpen: [{ letter: 'h', inhoud: 'Synthetisch' }], ...GEZIEN }),
    );

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: onbekend onderwerp h', { reden: 'ongeldig onderwerp' }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'corrigeren geweigerd', 'verslag', 'V-1']]);
  });

  it('een onderwerp dat niet klopt: de letter in het veld onderwerp (ADR-0028, aanvulling 2026-12-04)', async () => {
    const { opslag, controller } = await metCorrectie();

    const weigering = await fout(
      controller.verwerk(C15, 'M-1', 'CV-1', {
        onderwerpen: [{ letter: 'd', nietVanToepassing: { reden: '' } }],
        ...GEZIEN,
      }),
    );

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: onderwerp d: reden ontbreekt', { reden: 'ongeldig onderwerp', onderwerp: 'd' }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'corrigeren geweigerd', 'verslag', 'V-1']]);
  });

  it('zonder instemming met het portaal: reden geen instemming', async () => {
    const { opslag, controller } = await metCorrectie();
    opslag.instemmingen.clear();

    const weigering = await fout(controller.verwerk(C15, 'M-1', 'CV-1', body('woont samen')));

    expect(antwoord(weigering)).toEqual(
      vierTweeTwee('Ongeldige invoer: verstrekken per post is nog niet mogelijk', { reden: 'geen instemming' }),
    );
    expect(regels(opslag)).toEqual([['C-15', 'corrigeren geweigerd', 'verslag', 'V-1']]);
  });

  it('zonder toewijzing of een onbekend verzoek: een kale 404; al afgehandeld: 409 zonder reden', async () => {
    const { opslag, controller } = await metCorrectie();

    const collega = await fout(controller.verwerk(C20, 'M-1', 'CV-1', body('')));
    const onbekend = await fout(controller.verwerk(C15, 'M-1', 'CV-9', body('woont samen')));
    await controller.verwerk(C15, 'M-1', 'CV-1', body('woont samen'));
    const nogEens = await fout(controller.verwerk(C15, 'M-1', 'CV-1', body('woont samen met kind')));

    expect([collega, onbekend].map(antwoord)).toEqual([
      { message: 'Not Found', statusCode: 404 },
      { message: 'Not Found', statusCode: 404 },
    ]);
    expect(antwoord(nogEens)).toEqual({
      message: 'Het correctieverzoek is al afgehandeld',
      error: 'Conflict',
      statusCode: 409,
    });
    expect(regels(opslag)).toEqual([
      ['C-20', 'corrigeren geweigerd', 'melding', 'M-1'],
      ['C-15', 'corrigeren geweigerd', 'melding', 'M-1'],
      ['C-15', 'corrigeren', 'verslag', 'V-1'],
      ['C-15', 'corrigeren geweigerd', 'verslag', 'V-1'],
    ]);
  });
});

describe('andere routes van het verslag: een 422 zonder reden (besluit 1 gaat over verstrekken en verwerken)', () => {
  it('bijwerken vereist de bewerkte versie en weigert een verouderde eerste opslag', async () => {
    const { controller } = await metCorrectie();
    const leeg = { onderwerpen: [] };
    expect(antwoord(await fout(controller.bijwerken(C15, 'M-1', leeg)))).toMatchObject({ statusCode: 400 });
    expect(antwoord(await fout(controller.bijwerken(C15, 'M-1', { ...leeg, conceptversie: null })))).toMatchObject({
      statusCode: 409,
      reden: 'concept veranderd',
    });
  });

  it('het concept bijwerken met een onbekende letter en niet overnemen zonder uitleg', async () => {
    const { controller } = await metCorrectie();

    const bijwerken = await fout(
      controller.bijwerken(C15, 'M-1', { conceptversie: 1, onderwerpen: [{ letter: 'h', inhoud: 'x' }] }),
    );
    const nietOvernemen = await fout(controller.neemNietOver(C15, 'M-1', 'CV-1', { uitleg: ' ' }));

    expect(antwoord(bijwerken)).toEqual(
      new UnprocessableEntityException('Ongeldige invoer: onbekend onderwerp h').getResponse(),
    );
    expect(antwoord(nietOvernemen)).toEqual(
      new UnprocessableEntityException('Ongeldige invoer: uitleg ontbreekt').getResponse(),
    );
  });
});
