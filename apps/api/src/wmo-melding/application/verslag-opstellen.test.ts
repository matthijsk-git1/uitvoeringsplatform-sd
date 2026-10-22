import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import type { Onderwerp } from '../domain/verslag.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { MeldingGegevens } from './poorten.js';
import { ConceptBijwerken, ConceptInzien } from './verslag-opstellen.js';
import type { OpgeslagenConcept, Verslagopslag, Verslagtransacties } from './verslagopslag.js';

// R-012: het concept van het verslag (ADR-0028). Synthetische gegevens [A].
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
const NU = '2026-10-19T12:00:00.000Z';

class GeheugenVerslagopslag implements Verslagtransacties {
  meldingen: MeldingGegevens[] = [
    { id: 'M-1', meldingsdatum: '2026-09-28', toegewezenAan: 'C-15', status: 'in behandeling', team: 'T-V1' },
  ];
  verslagen = new Map<string, string>();
  concepten = new Map<string, OpgeslagenConcept>();
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    const opslag: Verslagopslag = {
      haalMelding: async (id) => this.meldingen.find((m) => m.id === id),
      verslagVan: async (melding) => this.verslagen.get(melding),
      maakVerslag: async (nieuwId, melding) => {
        if (!this.verslagen.has(melding)) this.verslagen.set(melding, nieuwId);
        return this.verslagen.get(melding) ?? nieuwId;
      },
      concept: async (verslag) => this.concepten.get(verslag),
      bewaarConcept: async (verslag, bijgewerkt, bijgewerktDoor, onderwerpen) =>
        void this.concepten.set(verslag, { verslag, bijgewerkt, bijgewerktDoor, onderwerpen }),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    return werk(opslag);
  }
}

function opzet() {
  const opslag = new GeheugenVerslagopslag();
  return {
    opslag,
    inzien: new ConceptInzien(opslag),
    bijwerken: new ConceptBijwerken(
      opslag,
      () => NU,
      () => 'V-1',
    ),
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

const handelingen = (opslag: GeheugenVerslagopslag) =>
  opslag.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId, a.regel.doel]);

describe('R-012 het concept van het verslag', () => {
  it('nog geen verslag: de zeven onderwerpen met wettekst, leeg, zonder auditregel', async () => {
    const { opslag, inzien } = opzet();

    const concept = await inzien.inzien(C15, 'M-1');

    expect(concept.verslag).toBeNull();
    expect(concept.onderwerpen.map((o) => o.letter)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(concept.onderwerpen[0]?.wettekst).toBe('de behoeften, persoonskenmerken en de voorkeuren van de cliënt;');
    expect(concept.onderwerpen.every((o) => o.inhoud === null && o.nietVanToepassingReden === null)).toBe(true);
    expect(opslag.audit).toEqual([]);
  });

  it('bijwerken maakt het verslag aan, vervangt het hele concept en schrijft één auditregel', async () => {
    const { opslag, inzien, bijwerken } = opzet();

    await bijwerken.bijwerken(C15, 'M-1', [
      { letter: 'a', inhoud: 'Synthetisch: woont alleen', herkomst: 'gesprek 2026-10-19' },
      { letter: 'b', inhoud: 'Synthetisch: eerste versie' },
    ]);
    const tweede = await bijwerken.bijwerken(C15, 'M-1', [
      { letter: 'd', nietVanToepassing: { reden: 'Geen mantelzorger' }, herkomst: 'gesprek 2026-10-19' },
    ]);

    expect(tweede.verslag).toBe('V-1');
    const per = Object.fromEntries(tweede.onderwerpen.map((o) => [o.letter, o]));
    expect(per['a']?.inhoud).toBeNull();
    expect(per['b']?.inhoud).toBeNull();
    expect(per['d']).toMatchObject({ nietVanToepassingReden: 'Geen mantelzorger', herkomst: 'gesprek 2026-10-19' });
    expect((await inzien.inzien(C15, 'M-1')).onderwerpen).toEqual(tweede.onderwerpen);
    expect(handelingen(opslag)).toEqual([
      ['verslag bijwerken', 'verslag', 'V-1', 'onderzoek'],
      ['verslag bijwerken', 'verslag', 'V-1', 'onderzoek'],
      ['raadplegen', 'verslag', 'V-1', 'onderzoek'],
    ]);
  });

  it('een consulent zonder toewijzing: 404 met een auditregel op de melding, bij lezen en bijwerken', async () => {
    const { opslag, inzien, bijwerken } = opzet();

    const lezen = await fout(inzien.inzien(C20, 'M-1'));
    const schrijven = await fout(bijwerken.bijwerken(C20, 'M-1', [{ letter: 'a', inhoud: 'x' }]));

    expect(lezen).toBeInstanceOf(MeldingNietGevonden);
    expect(statusVoorWeigering(schrijven)).toBe(404);
    expect(opslag.verslagen.size).toBe(0);
    expect(handelingen(opslag)).toEqual([
      ['raadplegen geweigerd', 'melding', 'M-1', 'onderzoek'],
      ['verslag bijwerken geweigerd', 'melding', 'M-1', 'onderzoek'],
    ]);
  });

  it('een invoerfout: 422, niets bewaard, een auditregel; eerst de toegang, dan de invoer', async () => {
    const { opslag, bijwerken } = opzet();

    const ongeldig = await fout(bijwerken.bijwerken(C15, 'M-1', [{ letter: 'h', inhoud: 'x' }]));
    const zonderToegang = await fout(bijwerken.bijwerken(C20, 'M-1', [{ letter: 'h', inhoud: 'x' }]));

    expect(statusVoorWeigering(ongeldig)).toBe(422);
    expect(String(ongeldig)).not.toContain('M-1');
    expect(statusVoorWeigering(zonderToegang)).toBe(404);
    expect(opslag.concepten.size).toBe(0);
    expect(handelingen(opslag).map((h) => h[0])).toEqual([
      'verslag bijwerken geweigerd',
      'verslag bijwerken geweigerd',
    ]);
  });

  it('bewaart altijd precies zeven onderwerpen', async () => {
    const { opslag, bijwerken } = opzet();

    await bijwerken.bijwerken(C15, 'M-1', [{ letter: 'g', inhoud: 'Synthetisch: geen eigen bijdrage' }]);

    const bewaard: readonly Onderwerp[] = opslag.concepten.get('V-1')?.onderwerpen ?? [];
    expect(bewaard.map((o) => o.letter)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(opslag.concepten.get('V-1')).toMatchObject({ bijgewerkt: NU, bijgewerktDoor: 'C-15' });
  });
});
