import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { EigenVerslagInzien } from './eigen-verslag-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import { MeldingInzien, MeldingNietGevonden } from './melding-inzien.js';
import { NietVerstrekt } from './niet-verstrekt.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { VERSTREKT_VELDEN, VerslagVerstrekken, ZaakGesloten } from './verslag-verstrekken.js';
import { TESTBSN_A, TESTBSN_ANDERE_GEMEENTE, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';

// Golden cases GC-054 t/m GC-056 en GC-063 t/m GC-066: verstrekken, de termijn en het verslag in het
// portaal (R-013, R-014; besluiten-briefing-d.md; ADR-0028). Gemeente Vlietdorp; ID's synthetisch [A].
// M-1 is van P-1 (Kees de Hoop), meldingsdatum 2026-09-28, toegewezen aan C-15. [A] P-1 heeft ingestemd
// met berichten via het portaal: zonder die instemming weigert verstrekken (punt 18, B-007 art. 2:8).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };

const vol = (letter: string): Onderwerp => ({
  letter: letter as Onderwerp['letter'],
  inhoud: `Synthetisch: uitkomst onderwerp ${letter}`,
  nietVanToepassingReden: null,
  herkomst: 'gesprek 2026-10-19',
});

function opzet(onderwerpen: readonly Onderwerp[] = LETTERS.map(vol), nu = '2026-10-26T09:00:00.000Z') {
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
  opslag.zetConcept('M-1', 'V-1', onderwerpen);
  return {
    opslag,
    verstrekken: new VerslagVerstrekken(opslag, () => nu),
    concept: new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')),
  };
}

/** Melding inzien voor de consulent, met de eerste verstrekking uit dezelfde opslag (R-013). */
function inzien(opslag: GeheugenVerslagopslag) {
  return new MeldingInzien(
    {
      signaalgrenzen: async () => [],
      toegewezenAan: async () => opslag.meldingen,
      haal: async (_g, id) => opslag.meldingen.find((m) => m.id === id),
      bijTeams: async () => opslag.meldingen,
    },
    { schrijf: async () => undefined },
    () => kalenderdatum('2026-11-16'),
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

/** Het verslag in het portaal; P-1 is cliënt, P-2 (Marieke) deed de melding namens P-1. */
function portaal(opslag: GeheugenVerslagopslag) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const rollen: Record<string, ('cliënt' | 'melder namens')[]> = { 'P-1': ['cliënt'], 'P-2': ['melder namens'] };
  const eigen = new EigenVerslagInzien(
    {
      persoonMetBsn: async (_g, bsn) => personen[bsn],
      rollenBij: async (_g, _m, persoon) => rollen[persoon] ?? [],
      zaak: async () => undefined,
      meldingenAlsCliënt: async () => [],
    },
    opslag,
    { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
  );
  return { audit, eigen };
}

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

const regels = (opslag: GeheugenVerslagopslag) => opslag.audit.map((a) => a.regel);

describe('verstrekken, de termijn en het verslag in het portaal (golden cases D1b)', () => {
  it('GC-054: een volledig verslag verstrekken: V-1 versie 1 verstrekt aan P-1 op 2026-10-26', async () => {
    const { opslag, verstrekken, concept } = opzet();

    const verstrekt = await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));

    expect(verstrekt).toEqual({
      verslag: 'V-1',
      versie: 1,
      verstrektOp: '2026-10-26T09:00:00.000Z',
      verstrektAan: 'P-1',
    });
    // ADR-0024 P6: de vaste velden van het antwoord.
    expect(Object.keys(verstrekt).sort()).toEqual([...VERSTREKT_VELDEN].sort());
    const gelezen = await concept.inzien(C15, 'M-1');
    expect(gelezen.status).toBe('verstrekt');
    expect(gelezen.versies).toEqual([
      {
        versie: 1,
        status: 'verstrekt',
        verstrektOp: '2026-10-26T09:00:00.000Z',
        verstrektAan: 'P-1',
        reactie: null,
        correctieverzoeken: [],
      },
    ]);
    expect((await inzien(opslag).inzien(C15, 'M-1')).onderzoek.dag).toBe('2026-10-26');
    // De melding blijft in behandeling; er is niets ondertekend en er is geen aanvraag ontstaan.
    expect(opslag.meldingen[0]?.status).toBe('in behandeling');
    expect(regels(opslag)[0]).toEqual({
      actor: 'C-15',
      actortype: 'medewerker',
      handeling: 'verstrekken',
      objecttype: 'verslag',
      objectId: 'V-1',
      doel: 'onderzoek',
    });
    expect(regels(opslag).filter((r) => r.handeling === 'verstrekken')).toHaveLength(1);
  });

  it('van een gesloten zaak is het verslag niet te verstrekken: 409 (R-092 van wmo-aanvraag)', async () => {
    const { opslag, verstrekken } = opzet();
    opslag.meldingen = opslag.meldingen.map((m) => ({ ...m, gesloten: true }));

    const weigering = await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));

    expect(weigering).toBeInstanceOf(ZaakGesloten);
    expect(statusVoorWeigering(weigering)).toBe(409);
    expect(opslag.versies.get('V-1')).toBeUndefined();
    expect(regels(opslag)).toMatchObject([{ handeling: 'verstrekken geweigerd', objecttype: 'melding' }]);
  });

  it('GC-055: een leeg onderwerp d: 422 met alleen de letter, V-1 blijft concept, verstrekken geweigerd', async () => {
    const { opslag, verstrekken, concept } = opzet(LETTERS.filter((l) => l !== 'd').map(vol));

    const weigering = await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));

    expect(weigering).toBeInstanceOf(OngeldigeInvoer);
    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect((weigering as OngeldigeInvoer).fout).toBe('onderwerp d leeg');
    // Besluit 1 (2026-11-14): de reden en de lege letters als veld, naast de zin (ADR-0028, aanvulling).
    expect(weigering).toBeInstanceOf(NietVerstrekt);
    expect((weigering as NietVerstrekt).weigering).toEqual({ reden: 'leeg onderwerp', leeg: ['d'] });
    for (const iets of ['V-1', 'P-1', 'M-1', 'Synthetisch']) expect(String(weigering)).not.toContain(iets);
    expect(opslag.versies.get('V-1')).toBeUndefined();
    expect(regels(opslag)).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'verstrekken geweigerd',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'onderzoek',
      },
    ]);
    const gelezen = await concept.inzien(C15, 'M-1');
    expect(gelezen.status).toBe('concept');
    expect(gelezen.versies).toEqual([]);
    expect(regels(opslag).filter((r) => r.handeling === 'verstrekken')).toEqual([]);
  });

  it('GC-056: onderwerp d niet van toepassing met een reden: V-1 verstrekt aan P-1 op 2026-10-26, d blijft zo', async () => {
    const d: Onderwerp = {
      letter: 'd',
      inhoud: null,
      nietVanToepassingReden: 'P-1 heeft geen mantelzorger',
      herkomst: 'gesprek 2026-10-19',
    };
    const { opslag, verstrekken, concept } = opzet(LETTERS.map((l) => (l === 'd' ? d : vol(l))));

    const verstrekt = await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    // De regels van deze handeling; lezen hieronder schrijft terecht eigen regels.
    const naVerstrekken = regels(opslag);

    expect(verstrekt).toMatchObject({ verslag: 'V-1', versie: 1, verstrektAan: 'P-1' });
    expect(verstrekt.verstrektOp.slice(0, 10)).toBe('2026-10-26');
    expect((await concept.inzien(C15, 'M-1')).versies.map((v) => v.status)).toEqual(['verstrekt']);
    const versie = opslag.versies.get('V-1')?.[0];
    expect(versie?.onderwerpen.find((o) => o.letter === 'd')).toEqual(d);
    const { eigen } = portaal(opslag);
    const gezien = await eigen.inzien(KEES, 'M-1');
    expect(gezien.onderwerpen.find((o) => o.letter === 'd')).toMatchObject({
      stand: 'niet van toepassing',
      nietVanToepassingReden: 'P-1 heeft geen mantelzorger',
    });
    expect(naVerstrekken).toEqual([
      {
        actor: 'C-15',
        actortype: 'medewerker',
        handeling: 'verstrekken',
        objecttype: 'verslag',
        objectId: 'V-1',
        doel: 'onderzoek',
      },
    ]);
  });

  it('GC-063: verstrekt op de laatste dag 2026-11-09: onderzoek uitgevoerd, binnen de termijn ja', async () => {
    const { opslag, verstrekken } = opzet(LETTERS.map(vol), '2026-11-09T15:00:00.000Z');

    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    const m1 = await inzien(opslag).inzien(C15, 'M-1');

    expect(m1.id).toBe('M-1');
    expect(m1.onderzoek).toEqual({ uitgevoerdOp: '2026-11-09T15:00:00.000Z', dag: '2026-11-09', binnenTermijn: 'ja' });
    expect(m1.einddatum).toBe('2026-11-09');
  });

  it('GC-064: verstrekt een dag na de termijn, op 2026-11-10: binnen de termijn nee; het einde blijft 2026-11-09', async () => {
    const { opslag, verstrekken } = opzet(LETTERS.map(vol), '2026-11-10T09:00:00.000Z');

    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    const m1 = await inzien(opslag).inzien(C15, 'M-1');

    expect(m1.id).toBe('M-1');
    expect(m1.onderzoek).toMatchObject({ dag: '2026-11-10', binnenTermijn: 'nee' });
    expect(m1.einddatum).toBe('2026-11-09');
  });

  it('GC-065: P-1 bekijkt het eigen verslag: V-1 versie 1 met de zeven onderwerpen, verstrekt op 2026-10-26', async () => {
    const { opslag, verstrekken } = opzet();
    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    const { audit, eigen } = portaal(opslag);

    const verslag = await eigen.inzien(KEES, 'M-1');

    expect(verslag).toMatchObject({ melding: 'M-1', verslag: 'V-1', versie: 1 });
    expect(verslag.verstrektOp.slice(0, 10)).toBe('2026-10-26');
    expect(verslag.onderwerpen.map((o) => o.letter)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(verslag.onderwerpen.every((o) => o.stand === 'ingevuld')).toBe(true);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });

  it('GC-066: P-2 deed de melding namens P-1 en ziet het verslag niet: 404, raadplegen geweigerd', async () => {
    const { opslag, verstrekken } = opzet();
    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    const { audit, eigen } = portaal(opslag);

    const weigering = await fout(eigen.inzien(MARIEKE, 'M-1'));

    expect(weigering).toBeInstanceOf(MeldingNietGevonden);
    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const iets of ['V-1', 'M-1', 'P-1', 'Synthetisch']) expect(String(weigering)).not.toContain(iets);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-2',
          actortype: 'persoon',
          handeling: 'raadplegen geweigerd',
          objecttype: 'verslag',
          objectId: 'V-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });
});

describe('verstrekken: randgevallen (R-014, ADR-0028)', () => {
  it('V-KG5: verstrekken maakt een bericht verslag voor de cliënt, toegankelijk bij verstrekken; geen eigen auditregel', async () => {
    const { opslag } = opzet(LETTERS.map(vol), '2027-01-12T10:00:00.000Z');
    const verstrekken = new VerslagVerstrekken(
      opslag,
      () => '2027-01-12T10:00:00.000Z',
      () => 'eigen-id',
    );

    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));

    expect(opslag.berichten).toEqual([
      {
        id: 'B-eigen-id',
        persoon: 'P-1',
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        toegankelijkOp: '2027-01-12T10:00:00.000Z',
      },
    ]);
    expect(regels(opslag).map((r) => r.handeling)).toEqual(['verstrekken']);
  });

  it('een weigering maakt geen bericht: zonder instemming, al verstrekt of zonder toegang', async () => {
    const { opslag, verstrekken } = opzet();
    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));
    await fout(
      verstrekken.verstrekken(
        { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] },
        'M-1',
        opslag.bijgewerktVan('M-1'),
      ),
    );
    expect(opslag.berichten).toHaveLength(1);

    const zonder = opzet();
    zonder.opslag.instemmingen.clear();
    await fout(zonder.verstrekken.verstrekken(C15, 'M-1', zonder.opslag.bijgewerktVan('M-1')));
    expect(zonder.opslag.berichten).toHaveLength(0);
  });

  it('zonder instemming van de cliënt met het portaal: 422, niets verstrekt (Awb 2:8)', async () => {
    const { opslag, verstrekken } = opzet();
    opslag.instemmingen.clear();

    const weigering = await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));

    expect(statusVoorWeigering(weigering)).toBe(422);
    expect((weigering as OngeldigeInvoer).fout).toBe('verstrekken per post is nog niet mogelijk');
    expect((weigering as NietVerstrekt).weigering).toEqual({ reden: 'geen instemming' });
    expect(opslag.versies.size).toBe(0);
    expect(regels(opslag).map((r) => r.handeling)).toEqual(['verstrekken geweigerd']);
  });

  it('al verstrekt: 409; een nieuwe versie hoort bij een correctie (D2)', async () => {
    const { opslag, verstrekken } = opzet();
    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));

    const nogEens = await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));
    expect(statusVoorWeigering(nogEens)).toBe(409);
    expect(nogEens).not.toBeInstanceOf(NietVerstrekt);
    expect(opslag.versies.get('V-1')).toHaveLength(1);
  });

  it('zonder toewijzing 404; zonder verslag 422; eerst de toegang', async () => {
    const { opslag, verstrekken } = opzet();
    const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
    const zonderToegang = await fout(verstrekken.verstrekken(C20, 'M-1', opslag.bijgewerktVan('M-1')));
    expect(statusVoorWeigering(zonderToegang)).toBe(404);
    // Een weigering van toegang krijgt geen reden: die zou verraden wat er achter de 404 zit.
    expect(zonderToegang).not.toBeInstanceOf(NietVerstrekt);
    opslag.verslagen.clear();
    const zonderVerslag = await fout(verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1')));
    expect(statusVoorWeigering(zonderVerslag)).toBe(422);
    expect((zonderVerslag as NietVerstrekt).weigering).toEqual({ reden: 'geen verslag' });
    expect(String(zonderVerslag)).toContain('er is nog geen verslag');
    expect(regels(opslag).map((r) => [r.handeling, r.objecttype])).toEqual([
      ['verstrekken geweigerd', 'melding'],
      ['verstrekken geweigerd', 'melding'],
    ]);
  });

  it('een concept is in het portaal nooit zichtbaar: 404 voor de cliënt, met een auditregel', async () => {
    const { opslag } = opzet();
    const { audit, eigen } = portaal(opslag);

    expect(statusVoorWeigering(await fout(eigen.inzien(KEES, 'M-1')))).toBe(404);
    expect(audit.map((a) => [a.regel.handeling, a.regel.objecttype])).toEqual([['raadplegen geweigerd', 'verslag']]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const { opslag, verstrekken } = opzet();
    await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    const { audit, eigen } = portaal(opslag);
    const onbekend = {
      id: 'u-onbekend',
      gemeente: vlietdorp,
      rollen: ['inwoner'],
      bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE),
    };

    expect(statusVoorWeigering(await fout(eigen.inzien(onbekend, 'M-1')))).toBe(404);
    expect(audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'raadplegen geweigerd', 'V-1'],
    ]);
  });
});
