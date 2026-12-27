import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { EigenVerslagInzien } from './eigen-verslag-inzien.js';
import { EigenZaakInzien, type PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { VerslagReageren } from './verslag-reageren.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// Golden cases GC-084 t/m GC-088 en GC-095: reageren op het verslag en "mijn zaak" (R-014, R-015, R-016;
// besluiten-briefing-d.md punt 4, 8, 13 en 20; ADR-0029). Gemeente Vlietdorp; ID's synthetisch [A]. M-1 is van
// P-1 (Kees), toegewezen aan C-15, status in behandeling, meldingsdatum 2026-11-02. P-2 (Marieke) heeft geen rol
// bij M-1. Van V-1 zijn alle zeven onderwerpen ingevuld; met `verstrekt` is versie 1 op 2026-10-26 verstrekt aan
// P-1. (Bij GC-084, GC-086 en GC-088 noemt de case geen meldingsdatum; die speelt daar geen rol.)
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };

const onderwerp = (letter: string): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: `Synthetisch: onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: 'gesprek 2026-10-19',
});

function opzet({ verstrekt, peildatum }: { verstrekt: boolean; peildatum: string }) {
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
  opslag.zetConcept('M-1', 'V-1', LETTERS.map(onderwerp));
  if (verstrekt) {
    opslag.versies.set('V-1', [
      { versie: 1, verstrektOp: '2026-10-26T09:00:00.000Z', verstrektAan: 'P-1', onderwerpen: LETTERS.map(onderwerp) },
    ]);
  }
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async (_g, melding, persoon) => (melding === 'M-1' && persoon === 'P-1' ? ['cliënt'] : []),
    zaak: async (_g, id) =>
      id === 'M-1'
        ? {
            id,
            zaaknummer: zaaknummerBij(id),
            meldingsdatum: '2026-11-02',
            status: 'in behandeling',
            hulpvraag: null,
            eersteVerstrekking: opslag.versies.get('V-1')?.[0]?.verstrektOp ?? null,
            persoonlijkePlannen: [],
          }
        : undefined,
    meldingenAlsCliënt: async () => [],
  };
  const portaalAudit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const schrijver = {
    schrijf: async (gemeente: GemeenteId, regel: AuditRegel) => void portaalAudit.push({ gemeente, regel }),
  };
  let nu = '2026-10-28T10:00:00.000Z';
  return {
    opslag,
    portaalAudit,
    zetNu: (tijdstip: string) => void (nu = tijdstip),
    reageren: new VerslagReageren(portaal, opslag, () => nu),
    concept: new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
    eigenVerslag: new EigenVerslagInzien(portaal, opslag, schrijver),
    mijnZaak: new EigenZaakInzien(portaal, schrijver, () => kalenderdatum(peildatum)),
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

describe('reageren op het verslag en mijn zaak (golden cases GC-084 t/m GC-088 en GC-095)', () => {
  // Was V-10 (R-015).
  it('GC-084: de laatste reactie op een versie telt, voor de inwoner en voor de consulent', async () => {
    const { opslag, zetNu, reageren, concept, eigenVerslag } = opzet({ verstrekt: true, peildatum: '2026-11-16' });
    zetNu('2026-10-28T10:00:00.000Z');
    await reageren.reageren(KEES, 'M-1', { verslag: 'klopt niet' });
    const eerste = structuredClone(opslag.reacties[0]);
    const auditVoor = opslag.audit.length;

    zetNu('2026-10-29T10:00:00.000Z');
    await reageren.reageren(KEES, 'M-1', { verslag: 'klopt' });
    const bijgekomen = opslag.audit.slice(auditVoor);

    // Twee reacties van P-1 bij V-1 versie 1; de eerste is ongewijzigd.
    expect(opslag.reacties.map((r) => [r.verslag, r.versie, r.persoon, r.reactie.verslag])).toEqual([
      ['V-1', 1, 'P-1', 'klopt niet'],
      ['V-1', 1, 'P-1', 'klopt'],
    ]);
    expect(opslag.reacties[0]).toEqual(eerste);
    const laatste = { verslag: 'klopt', oplossing: 'niet opgegeven', aanvraag: 'niet opgegeven' };
    // P-1 ziet de laatste reactie bij het verslag.
    const voorDeInwoner = await eigenVerslag.inzien(KEES, 'M-1');
    expect(voorDeInwoner).toMatchObject({ verslag: 'V-1', versie: 1, reactie: laatste });
    // C-15 ziet bij V-1 versie 1 dezelfde laatste reactie.
    const consulent = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
    const versie = (await concept.inzien(consulent, 'M-1')).versies.find((v) => v.versie === 1);
    expect(versie?.reactie).toMatchObject(laatste);
    // Bij de tweede reactie precies één auditregel.
    expect(bijgekomen).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'reageren',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'reageren op eigen zaak',
        },
      },
    ]);
  });

  // Was V-11 (R-014, R-016).
  it('GC-085: voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk', async () => {
    const { opslag, portaalAudit, mijnZaak } = opzet({ verstrekt: false, peildatum: '2026-11-16' });
    // Het concept van V-1 is helemaal ingevuld, maar niet verstrekt.
    expect(opslag.concepten.get('V-1')?.onderwerpen).toHaveLength(7);

    const zaak = await mijnZaak.inzien(KEES, 'M-1');

    expect(zaak.onderzoekstermijn.einddatum).toBe('2026-12-14');
    expect(zaak.verslagVerstrekt).toBe(false);
    expect(JSON.stringify(zaak)).not.toContain('V-1');
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: false, reden: null });
    expect(portaalAudit).toEqual([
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
  });

  // Was V-12 (R-015).
  it('GC-086: een andere inwoner (P-2) kan niet reageren op het verslag: 404, niets bewaard', async () => {
    const { opslag, reageren } = opzet({ verstrekt: true, peildatum: '2026-11-16' });

    const weigering = await fout(reageren.reageren(MARIEKE, 'M-1', { verslag: 'klopt' }));

    expect(String(statusVoorWeigering(weigering))).toBe('404');
    // Zonder gegevens van M-1, V-1 of P-1.
    const tekst = `${(weigering as Error).message} ${JSON.stringify(weigering)}`;
    for (const gegeven of ['M-1', 'V-1', 'P-1']) expect(tekst).not.toContain(gegeven);
    expect(opslag.reacties.filter((r) => r.verslag === 'V-1' && r.versie === 1)).toEqual([]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-2',
          actortype: 'persoon',
          handeling: 'reageren geweigerd',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'reageren op eigen zaak',
        },
      },
    ]);
  });

  // Was V-13 (R-015, R-014).
  it('GC-087: zonder verstrekt verslag kan P-1 niet reageren: 404, geen reactie, geen verslag te lezen', async () => {
    const { opslag, reageren, eigenVerslag } = opzet({ verstrekt: false, peildatum: '2026-11-16' });

    const weigering = await fout(reageren.reageren(KEES, 'M-1', { verslag: 'klopt' }));
    const bijReageren = [...opslag.audit];

    expect(String(statusVoorWeigering(weigering))).toBe('404');
    // Zonder gegevens van het concept.
    expect(`${(weigering as Error).message} ${JSON.stringify(weigering)}`).not.toContain('Synthetisch');
    expect(opslag.reacties.filter((r) => r.verslag === 'V-1')).toEqual([]);
    expect(bijReageren).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'reageren geweigerd',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'reageren op eigen zaak',
        },
      },
    ]);
    // P-1 kan in het portaal geen verslag bij M-1 lezen.
    expect(String(statusVoorWeigering(await fout(eigenVerslag.inzien(KEES, 'M-1'))))).toBe('404');
  });

  // Was V-14 (R-015).
  it('GC-088: reageren zonder te zeggen of het verslag klopt: 422, geen reactie, reageren geweigerd', async () => {
    const { opslag, reageren } = opzet({ verstrekt: true, peildatum: '2026-11-16' });

    const weigering = await fout(reageren.reageren(KEES, 'M-1', { oplossing: 'eens' }));

    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as Error).message).toContain('antwoord over het verslag ontbreekt');
    expect(opslag.reacties.filter((r) => r.verslag === 'V-1' && r.versie === 1)).toEqual([]);
    expect(opslag.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'reageren geweigerd',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'reageren op eigen zaak',
        },
      },
    ]);
  });

  // Was V-21 (R-016).
  it('GC-095: de onderzoekstermijn is voorbij zonder verstrekt verslag: aanvragen is mogelijk', async () => {
    const { portaalAudit, mijnZaak } = opzet({ verstrekt: false, peildatum: '2026-12-15' });

    const zaak = await mijnZaak.inzien(KEES, 'M-1');

    expect(zaak.onderzoekstermijn.einddatum).toBe('2026-12-14');
    expect(zaak.aanvragenMogelijk).toEqual({ mogelijk: true, reden: 'onderzoekstermijn voorbij' });
    expect(zaak.verslagVerstrekt).toBe(false);
    expect(portaalAudit).toEqual([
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
  });
});
