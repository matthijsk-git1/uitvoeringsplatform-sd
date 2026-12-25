import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import type { Kennisgevingvoorkeur } from '../../kennisgeving/domain/voorkeur.js';
import { type Bericht, Berichten, type Berichttransacties } from './berichten.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import { MeldingIndienen } from './melding-indienen.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import type { BrpPersoon } from '../../personen/application/brp.js';
import {
  KEES_GEGEVENS,
  MARIEKE_GEGEVENS,
  TESTBSN_A,
  TESTBSN_ANDERE_GEMEENTE,
  TESTBSN_B,
} from '../../testhulp/bsn.testhulp.js';

// GC-051 verwachting 1 en randgevallen bij berichten in het portaal (R-021; ADR-0031). GC-051 blijft in
// wacht-op-plan tot ook de kennisgeving per e-mail (verwachting 2) gebouwd is. Gemeente Vlietdorp; ID's
// synthetisch [A]. Kees de Hoop is P-1 (`BSN-A`), Marieke P-2 (`BSN-B`); beide bekend bij de gemeente.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN_A = parseBsn(TESTBSN_A);
const BSN_B = parseBsn(TESTBSN_B);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_A };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_B };
const ONTVANGEN = '2026-11-20T13:00:00.000Z';

const persoon = (id: string, bsn: typeof BSN_A, gegevens: BrpPersoon) => ({
  id,
  bsn,
  bsnHerkomst: 'H-0',
  ...gegevens,
  gegevensHerkomst: 'H-0',
});

function opzet() {
  const zaken = new GeheugenZaakopslag();
  zaken.personen = [persoon('P-1', BSN_A, KEES_GEGEVENS), persoon('P-2', BSN_B, MARIEKE_GEGEVENS)];
  const volgende = volgnummers('M-1', 'H-1', '1', 'M-2', 'H-2', '2', 'M-3', 'H-3', '3');
  const melden = new MeldingIndienen(
    zaken,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => ONTVANGEN,
    'standaard',
  );
  const voorkeuren: { persoon: string; voorkeur: Kennisgevingvoorkeur; tijdstip: string }[] = [];
  const bezet = { voorkeur: false };
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  // Markeringen van een herstel (KG9): het volgnummer van de laatste voorkeur toen, of null.
  const markeringen: { persoon: string; voorkeur: number | null }[] = [];
  const laatsteVoorkeur = (p: string): number | null => {
    const i = voorkeuren.findLastIndex((v) => v.persoon === p);
    return i === -1 ? null : i;
  };
  // Berichten bij een verstrekte versie (R-014, R-021) en de laatste versie per verslag.
  const verslagberichten: Bericht[] = [];
  const laatsteVersies = new Map<string, number>();
  const alle = (): Bericht[] => [...zaken.berichten, ...verslagberichten];
  const transacties: Berichttransacties = {
    binnen: async (gemeente, werk) =>
      werk({
        berichtenVan: async (p) =>
          alle()
            .filter((b) => b.persoon === p)
            .reverse(),
        bericht: async (id) => alle().find((b) => b.id === id),
        laatsteVersie: async (verslag) => laatsteVersies.get(verslag),
        voorkeur: async (p) => voorkeuren.filter((v) => v.persoon === p).at(-1)?.voorkeur,
        vergrendelVoorkeur: async () => {
          if (bezet.voorkeur) throw new MeldingBezet();
        },
        voegVoorkeurToe: async (p, voorkeur, tijdstip) => void voorkeuren.push({ persoon: p, voorkeur, tijdstip }),
        moetOpnieuwInstellen: async (p) =>
          markeringen.some((m) => m.persoon === p && m.voorkeur === laatsteVoorkeur(p)),
        schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
      }),
  };
  const personen: Record<string, string> = { [TESTBSN_A]: 'P-1', [TESTBSN_B]: 'P-2' };
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => personen[bsn],
    rollenBij: async () => [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  return {
    zaken,
    verslagberichten,
    laatsteVersies,
    melden,
    voorkeuren,
    bezet,
    markeringen,
    laatsteVoorkeur,
    audit,
    berichten: new Berichten(portaal, transacties, () => '2026-11-21T10:00:00.000Z'),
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

describe('berichten in het portaal (GC-051 verwachting 1; R-021)', () => {
  it('GC-051 (1): P-1 meldt voor zichzelf met instemming: de ontvangstbevestiging van M-1 staat als bericht voor P-1', async () => {
    const t = opzet();

    await t.melden.indienen(KEES, {
      hulpvraag: 'Synthetisch: ik krijg het huishouden niet meer rond.',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
    const lijst = await t.berichten.lijst(KEES);
    const bericht = await t.berichten.inzien(KEES, 'B-1');

    expect(lijst).toEqual([{ id: 'B-1', melding: 'M-1', soort: 'ontvangstbevestiging', toegankelijkOp: ONTVANGEN }]);
    expect(bericht.inhoud).toMatchObject({
      meldingsdatum: '2026-11-20',
      onderzoek: { einddatum: '2027-01-04' },
      persoonlijkPlan: { totEnMet: '2026-11-27' },
    });
    expect(JSON.stringify(bericht)).not.toContain('huishouden');
    // Een eigen ID, niet afgeleid van de melding: de link in de kennisgeving noemt het (KG11).
    expect(lijst[0]?.id).not.toContain('M-1');
    expect(t.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.doel])).toEqual([
      ['P-1', 'raadplegen', 'bericht', 'eigen zaak volgen'],
      ['P-1', 'raadplegen', 'bericht', 'eigen zaak volgen'],
    ]);
  });
});

describe('berichten: randgevallen (R-021; B-007 art. 2:8)', () => {
  it('zonder instemming geen bericht; een eerdere instemming telt wel', async () => {
    const t = opzet();

    const zonder = await t.melden.indienen(KEES, { hulpvraag: 'Synthetisch', melding: { voor: 'zichzelf' } });
    expect(t.zaken.berichten).toEqual([]);
    const met = await t.melden.indienen(KEES, {
      hulpvraag: 'Synthetisch',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
    const later = await t.melden.indienen(KEES, { hulpvraag: 'Synthetisch', melding: { voor: 'zichzelf' } });

    expect(t.zaken.berichten.map((b) => b.melding)).toEqual([met.id, later.id]);
    expect(t.zaken.berichten.map((b) => b.melding)).not.toContain(zonder.id);
  });

  it('een bericht van een ander: 404 met raadplegen geweigerd', async () => {
    const t = opzet();
    await t.melden.indienen(KEES, { hulpvraag: 'Synthetisch', melding: { voor: 'zichzelf' }, instemmingPortaal: true });

    expect(statusVoorWeigering(await fout(t.berichten.inzien(MARIEKE, 'B-1')))).toBe(404);
    expect(await t.berichten.lijst(MARIEKE)).toEqual([]);
    expect(t.audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objectId])).toEqual([
      ['P-2', 'persoon', 'raadplegen geweigerd', 'B-1'],
    ]);
  });

  it('een inwoner zonder persoon in de gemeente: 404, de auditregel noemt de inlog met actortype inlog', async () => {
    const t = opzet();
    await t.melden.indienen(KEES, { hulpvraag: 'Synthetisch', melding: { voor: 'zichzelf' }, instemmingPortaal: true });
    const onbekend = {
      id: 'u-onbekend',
      gemeente: vlietdorp,
      rollen: ['inwoner'],
      bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE),
    };

    expect(statusVoorWeigering(await fout(t.berichten.inzien(onbekend, 'B-1')))).toBe(404);
    expect(t.audit.map((a) => [a.regel.actor, a.regel.actortype, a.regel.handeling, a.regel.objectId])).toEqual([
      ['u-onbekend', 'inlog', 'raadplegen geweigerd', 'B-1'],
    ]);
  });

  it('de voorkeur: zonder rij de wettelijke standaard; instellen met een auditregel, zonder het adres erin', async () => {
    const t = opzet();

    expect(await t.berichten.voorkeur(KEES)).toEqual({ adres: null, wilKennisgeving: true, opnieuwInstellen: false });
    await t.berichten.stelIn(KEES, { adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    expect(await t.berichten.voorkeur(KEES)).toEqual({
      adres: 'kees.dehoop@example.org',
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    await t.berichten.stelIn(KEES, { adres: 'kees.dehoop@example.org', wilKennisgeving: false });

    expect(t.voorkeuren.map((v) => v.voorkeur.wilKennisgeving)).toEqual([true, false]);
    expect(JSON.stringify(t.audit)).not.toContain('example.org');
    expect(t.audit.map((a) => [a.regel.handeling, a.regel.objecttype])).toEqual([
      ['raadplegen', 'kennisgeving'],
      ['kennisgeving instellen', 'kennisgeving'],
      ['raadplegen', 'kennisgeving'],
      ['kennisgeving instellen', 'kennisgeving'],
    ]);
  });

  it('een kennisgeving willen zonder geldig adres: 422 met een auditregel; een onbekende inwoner: 404', async () => {
    const t = opzet();

    expect(statusVoorWeigering(await fout(t.berichten.stelIn(KEES, { wilKennisgeving: true })))).toBe(422);
    expect(t.voorkeuren).toEqual([]);
    const onbekend = { ...KEES, bsn: parseBsn(TESTBSN_ANDERE_GEMEENTE) };
    expect(statusVoorWeigering(await fout(t.berichten.voorkeur(onbekend)))).toBe(404);
  });

  it('legt een ander verzoek de voorkeur te lang vast, dan is het bezet: niets opgeslagen, wel een auditregel (ADR-0033)', async () => {
    const t = opzet();
    t.bezet.voorkeur = true;

    expect(await fout(t.berichten.stelIn(KEES, { wilKennisgeving: false }))).toBeInstanceOf(MeldingBezet);
    expect(t.voorkeuren).toEqual([]);
    expect(t.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId])).toEqual([
      ['kennisgeving instellen bezet', 'kennisgeving', 'P-1'],
    ]);
  });

  // KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel moet de voorkeur opnieuw worden ingesteld.
  it('na een herstel: de voorkeur geeft opnieuwInstellen; na opnieuw instellen niet meer', async () => {
    const t = opzet();
    await t.berichten.stelIn(KEES, { adres: 'oud@example.org', wilKennisgeving: true });
    t.markeringen.push({ persoon: 'P-1', voorkeur: t.laatsteVoorkeur('P-1') });

    expect(await t.berichten.voorkeur(KEES)).toEqual({
      adres: 'oud@example.org',
      wilKennisgeving: true,
      opnieuwInstellen: true,
    });
    expect(await t.berichten.voorkeur(MARIEKE)).toMatchObject({ opnieuwInstellen: false });

    // Dezelfde keuze nog eens opslaan telt ook: de inwoner heeft hem nagekeken.
    expect(await t.berichten.stelIn(KEES, { adres: 'oud@example.org', wilKennisgeving: true })).toEqual({
      adres: 'oud@example.org',
      wilKennisgeving: true,
      opnieuwInstellen: false,
    });
    expect(await t.berichten.voorkeur(KEES)).toMatchObject({ opnieuwInstellen: false });
  });

  it('na een herstel zonder voorkeur: opnieuwInstellen, en afmelden telt als opnieuw ingesteld', async () => {
    const t = opzet();
    t.markeringen.push({ persoon: 'P-1', voorkeur: null });

    expect(await t.berichten.voorkeur(KEES)).toEqual({ adres: null, wilKennisgeving: true, opnieuwInstellen: true });
    await t.berichten.stelIn(KEES, { wilKennisgeving: false });
    expect(await t.berichten.voorkeur(KEES)).toEqual({ adres: null, wilKennisgeving: false, opnieuwInstellen: false });
  });

  it('een geweigerde voorkeur (422) laat de markering staan', async () => {
    const t = opzet();
    t.markeringen.push({ persoon: 'P-1', voorkeur: null });

    expect(statusVoorWeigering(await fout(t.berichten.stelIn(KEES, { wilKennisgeving: true })))).toBe(422);
    expect(await t.berichten.voorkeur(KEES)).toMatchObject({ opnieuwInstellen: true });
  });
});

describe('een bericht bij het verslag openen (R-014, R-021; V-KG5, V-KG6)', () => {
  const verslagbericht = (id: string, versie: number, verstrektOp: string): Bericht => ({
    id,
    persoon: 'P-1',
    melding: 'M-1',
    soort: 'verslag',
    inhoud: { verslag: 'V-1', versie, verstrektOp },
    toegankelijkOp: verstrektOp,
  });

  it('versie 1 zonder latere versie: het bericht noemt versie en dag, nieuwereVersie is false', async () => {
    const t = opzet();
    t.verslagberichten.push(verslagbericht('B-a', 1, '2027-01-12T10:00:00.000Z'));
    t.laatsteVersies.set('V-1', 1);

    const bericht = await t.berichten.inzien(KEES, 'B-a');

    expect(bericht).toEqual({
      id: 'B-a',
      melding: 'M-1',
      soort: 'verslag',
      inhoud: { verslag: 'V-1', versie: 1, verstrektOp: '2027-01-12T10:00:00.000Z' },
      toegankelijkOp: '2027-01-12T10:00:00.000Z',
      nieuwereVersie: false,
    });
    expect(t.audit.map((a) => [a.regel.handeling, a.regel.objecttype, a.regel.objectId])).toEqual([
      ['raadplegen', 'bericht', 'B-a'],
    ]);
  });

  it('V-KG6: het bericht over versie 1 blijft zoals het was en zegt dat er een nieuwere versie is', async () => {
    const t = opzet();
    t.verslagberichten.push(verslagbericht('B-a', 1, '2027-01-12T10:00:00.000Z'));
    t.verslagberichten.push(verslagbericht('B-b', 2, '2027-01-19T14:00:00.000Z'));
    t.laatsteVersies.set('V-1', 2);

    const eerste = await t.berichten.inzien(KEES, 'B-a');
    const tweede = await t.berichten.inzien(KEES, 'B-b');

    expect(eerste.inhoud).toEqual({ verslag: 'V-1', versie: 1, verstrektOp: '2027-01-12T10:00:00.000Z' });
    expect(eerste.nieuwereVersie).toBe(true);
    expect(tweede.nieuwereVersie).toBe(false);
  });

  it('een ander kan het bericht bij het verslag niet openen: 404 met raadplegen geweigerd', async () => {
    const t = opzet();
    t.verslagberichten.push(verslagbericht('B-a', 1, '2027-01-12T10:00:00.000Z'));

    expect(statusVoorWeigering(await fout(t.berichten.inzien(MARIEKE, 'B-a')))).toBe(404);
    expect(t.audit.map((a) => a.regel.handeling)).toEqual(['raadplegen geweigerd']);
  });

  it('een ontvangstbevestiging krijgt geen nieuwereVersie', async () => {
    const t = opzet();
    await t.melden.indienen(KEES, {
      hulpvraag: 'Synthetisch: hulp bij het huishouden.',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });

    expect(await t.berichten.inzien(KEES, 'B-1')).not.toHaveProperty('nieuwereVersie');
  });
});
