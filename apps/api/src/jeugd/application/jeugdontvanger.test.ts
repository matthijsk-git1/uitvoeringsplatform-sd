import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { TESTBSN_A } from '../../testhulp/bsn.testhulp.js';
import type { Verzoekbericht } from '../domain/verzoek.js';
import {
  Jeugdontvanger,
  type AntwoordOpVerzoek,
  type OntvangenBericht,
  type Ontvangstopslag,
  type Verzoekformaat,
} from './jeugdontvanger.js';

// R-110: ontvangen is bewaren en antwoorden, hoogstens één keer per bericht (GC-350 punt 1 en 7, GC-351). De echte XML staat in `adapters/ijw`.

const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const NU = '2027-02-03T23:30:00+01:00';
const VERZOEK: Verzoekbericht = {
  afzender: '00000001',
  ontvanger: '0518',
  identificatie: '77',
  dagtekening: '2027-02-02',
  kind: { bsn: TESTBSN_A, geboortedatum: '2018-05-01' },
  gezagsdragerBekend: null,
  producten: [
    {
      referentie: 'DB-77',
      categorie: '45',
      code: 'VJ45',
      ingangsdatum: kalenderdatum('2027-02-08'),
      einddatum: null,
      omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
      budget: null,
      verwijzer: { type: 'huisarts', naam: 'Huisarts Proef', code: null },
      commentaar: null,
    },
  ],
};

/** In plaats van XML: JSON van een verzoek, `kapot:` ervoor als het niet geldig is. */
const FORMAAT: Verzoekformaat = {
  leesVerzoekbericht: (inhoud) => (inhoud.startsWith('{') ? (JSON.parse(inhoud) as Verzoekbericht) : null),
  kenmerkVan: (inhoud) =>
    inhoud.startsWith('kapot:') ? (JSON.parse(inhoud.slice('kapot:'.length)) as Verzoekbericht) : undefined,
  maakAntwoordOpVerzoek: (antwoord) => JSON.stringify(antwoord),
};

let wachtend: { id: string; inhoud: string }[];
let ontvangen: OntvangenBericht[];
let antwoorden: (AntwoordOpVerzoek & { readonly bij: string })[];
let audit: AuditRegel[];
let bewarenMislukt: boolean;
let bevestigenMislukt: boolean;
let volgnummer = 0;

const opslag: Ontvangstopslag = {
  eerder: async (k) =>
    ontvangen
      .filter((o) => o.kenmerk.afzender === k.afzender && o.kenmerk.identificatie === k.identificatie)
      .map((o) => o.kenmerk.dagtekening),
  gemeentecode: async () => '0518',
  kentAanbieder: async (code) => code === '00000001',
  volgendeBerichtidentificatie: async () => '41',
  voegOntvangenToe: async (bericht) => {
    if (bewarenMislukt) throw new Error('database weg');
    ontvangen.push(bericht);
  },
  zetAntwoordKlaar: async ({ ontvangen: bij, inhoud }) => {
    antwoorden.push({ ...(JSON.parse(inhoud) as AntwoordOpVerzoek), bij });
  },
  schrijfAudit: async (regel) => {
    audit.push(regel);
  },
};

const ontvanger = () =>
  new Jeugdontvanger(
    {
      wachtend: async () => [...wachtend],
      bevestig: async (_, id) => {
        if (bevestigenMislukt) throw new Error('bron weg');
        wachtend = wachtend.filter((b) => b.id !== id);
      },
    },
    { metSlot: async (_gemeente, _kenmerk, werk) => werk(opslag) },
    FORMAAT,
    () => String((volgnummer += 1)),
  );

const stuur = (bericht: Verzoekbericht | string) => {
  wachtend.push({ id: `w${wachtend.length}`, inhoud: typeof bericht === 'string' ? bericht : JSON.stringify(bericht) });
};
const ronde = () => ontvanger().ronde(VLIETDORP, NU);

beforeEach(() => {
  wachtend = [];
  ontvangen = [];
  antwoorden = [];
  audit = [];
  bewarenMislukt = false;
  bevestigenMislukt = false;
  volgnummer = 0;
});

describe('een verzoek ontvangen (R-110)', () => {
  it('bewaart een goed verzoek en zet een antwoord zonder codes klaar, met de dag van nu', async () => {
    stuur(VERZOEK);
    expect(await ronde()).toMatchObject({ goedgekeurd: 1, afgekeurd: 0, dubbel: 0, onleesbaar: 0, mislukt: [] });
    expect(ontvangen).toEqual([
      expect.objectContaining({ inhoud: JSON.stringify(VERZOEK), retourcodes: [], ontvangenOp: NU }),
    ]);
    expect(antwoorden).toEqual([
      {
        bij: ontvangen[0]?.id,
        afzender: '00000001',
        ontvanger: '0518',
        identificatie: '77',
        dagtekening: '2027-02-02',
        identificatieRetour: '41',
        dagtekeningRetour: '2027-02-03',
        retourcodes: [],
      },
    ]);
    expect(wachtend).toEqual([]);
  });

  it('schrijft één auditregel van de systeemactor, zonder iets uit het bericht', async () => {
    stuur(VERZOEK);
    await ronde();
    expect(audit).toEqual([
      {
        actor: 'ketenverzender',
        actortype: 'systeem',
        handeling: 'verzoek ontvangen',
        objecttype: 'jeugdontvangenbericht',
        objectId: ontvangen[0]?.id,
        doel: 'verzoek om jeugdhulp ontvangen',
      },
    ]);
  });

  it('doet niets met hetzelfde bericht, ook niet in dezelfde ronde', async () => {
    stuur(VERZOEK);
    stuur(VERZOEK);
    expect(await ronde()).toMatchObject({ goedgekeurd: 1, dubbel: 1 });
    expect([ontvangen.length, antwoorden.length, audit.length, wachtend.length]).toEqual([1, 1, 1, 0]);
  });

  it('keurt een ander bericht met dezelfde identificatie af met 9056', async () => {
    stuur(VERZOEK);
    stuur({ ...VERZOEK, dagtekening: '2027-02-03' });
    expect(await ronde()).toMatchObject({ goedgekeurd: 1, afgekeurd: 1 });
    expect(antwoorden.map((a) => a.retourcodes)).toEqual([[], ['9056']]);
  });

  it.each([
    ['past niet in het formaat', `kapot:${JSON.stringify(VERZOEK)}`],
    ['is voor een andere gemeente', JSON.stringify({ ...VERZOEK, ontvanger: '0599' })],
    ['komt van een onbekende afzender', JSON.stringify({ ...VERZOEK, afzender: '00000099' })],
  ])('keurt een bericht af dat %s, en bewaart de inhoud niet', async (_, inhoud) => {
    stuur(inhoud);
    expect(await ronde()).toMatchObject({ goedgekeurd: 0, afgekeurd: 1 });
    expect(ontvangen).toEqual([expect.objectContaining({ inhoud: null, retourcodes: ['0001'] })]);
    expect(antwoorden).toEqual([expect.objectContaining({ retourcodes: ['0001'] })]);
    expect(audit.map((a) => a.handeling)).toEqual(['verzoek afgekeurd']);
  });

  it.each([
    ['waarvan de afzender niet te lezen is', 'geen bericht'],
    ['dat te groot is', JSON.stringify({ ...VERZOEK, vulling: 'x'.repeat(1_000_000) })],
  ])('telt een bericht %s, zonder antwoord', async (_, inhoud) => {
    stuur(inhoud);
    expect(await ronde()).toMatchObject({ onleesbaar: 1, goedgekeurd: 0 });
    expect([ontvangen, antwoorden, audit, wachtend]).toEqual([[], [], [], []]);
  });

  it('laat een bericht staan dat niet kon worden bewaard', async () => {
    stuur(VERZOEK);
    bewarenMislukt = true;
    expect(await ronde()).toMatchObject({ goedgekeurd: 0, mislukt: [{ bericht: 'w0' }] });
    expect(wachtend).toHaveLength(1);
    bewarenMislukt = false;
    expect(await ronde()).toMatchObject({ goedgekeurd: 1, mislukt: [] });
  });

  it('geeft geen tweede antwoord als alleen het bevestigen misging', async () => {
    stuur(VERZOEK);
    bevestigenMislukt = true;
    await ronde();
    bevestigenMislukt = false;
    expect(await ronde()).toMatchObject({ goedgekeurd: 0, dubbel: 1 });
    expect(antwoorden).toHaveLength(1);
  });
});
