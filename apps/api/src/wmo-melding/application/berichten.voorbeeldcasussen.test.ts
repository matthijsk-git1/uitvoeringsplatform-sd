import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { KEES_GEGEVENS, MARIEKE_GEGEVENS, TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import { statusVoorWeigering } from '../adapters/http/werkvoorraad.controller.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { uiterlijk } from '../../kennisgeving/domain/kennisgeving.js';
import { tekstVoor } from '../domain/kennisgeving.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { LETTERS, type Onderwerp } from '../domain/verslag.js';
import { type Bericht, Berichten, type Berichttransacties } from './berichten.js';
import { ContactmomentRegistreren, ContactmomentVastleggen } from './contactmoment.js';
import { CorrectieVerwerken } from './correctie-afhandelen.js';
import type { PortaalLezer } from './eigen-zaak-inzien.js';
import { GeheugenVerslagopslag } from './geheugen-verslagopslag.testhulp.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import {
  Kennisgever,
  type Kennisgevingsbron,
  type Mail,
  type NieuwePoging,
  type OpenBericht,
  type Voorkeursrij,
} from '../../kennisgeving/application/kennisgever.js';
import { MeldingIndienen } from './melding-indienen.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import { ConceptInzien } from './verslag-opstellen.js';
import { VerslagVerstrekken } from './verslag-verstrekken.js';
import type { NieuwVerslagbericht } from './verslagopslag.js';

// Concept-cases bij berichten en de kennisgeving (R-008, R-019, R-021; ADR-0031): V-30 t/m V-34 en V-KG3, V-KG4,
// V-KG6 en V-KG7, met hun GC-nummer. Gemeente Vlietdorp; ID's synthetisch [A]. Kees de Hoop is P-1 (`BSN-A`),
// Marieke Zaal P-2 (`BSN-B`); beide bekend bij de gemeente. Fatima is C-15, de collega C-20. Tijden in UTC:
// 14:00 Nederlandse tijd in november is 13:00 UTC (wintertijd). De opzet volgt berichten.test.ts, kennisgever.test.ts
// en contactmoment.test.ts: de echte use cases met de geheugenopslag, de berichten van de zaakopslag en die bij het
// verslag samen in één lijst, zoals de adapter ze leest.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN_A = parseBsn(TESTBSN_A);
const BSN_B = parseBsn(TESTBSN_B);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_A };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_B };
const C15 = { id: 'C-15', gemeente: vlietdorp, rollen: ['consulent'] };
const C20 = { id: 'C-20', gemeente: vlietdorp, rollen: ['consulent'] };
// Vrijdag 2026-11-20 14:00 en maandag 2026-11-23 09:00 Nederlandse tijd.
const VRIJDAG = '2026-11-20T13:00:00.000Z';
const MAANDAG = '2026-11-23T08:00:00.000Z';
const PORTAAL_URL = 'https://portaal.example';

const jaNee = (ja: boolean): 'ja' | 'nee' => (ja ? 'ja' : 'nee');

function opzet(...ids: string[]) {
  const zaken = new GeheugenZaakopslag();
  zaken.personen = [
    { id: 'P-1', bsn: BSN_A, bsnHerkomst: 'H-0', ...KEES_GEGEVENS, gegevensHerkomst: 'H-0' },
    { id: 'P-2', bsn: BSN_B, bsnHerkomst: 'H-0', ...MARIEKE_GEGEVENS, gegevensHerkomst: 'H-0' },
  ];
  const volgende = volgnummers(...ids);
  let nu = VRIJDAG;
  const klok = () => nu;
  const koppelen = new PersoonKoppelen(new GesimuleerdeBrp({}), volgende);

  // Elke keuze voor de kennisgeving is een rij; de laatste telt (R-021).
  const voorkeuren: (Voorkeursrij & { persoon: string })[] = [];
  // Berichten bij een verstrekte versie van het verslag (R-014, R-021) en de laatste versie per verslag.
  const verslagberichten: Bericht[] = [];
  const laatsteVersies = new Map<string, number>();
  const alle = (): Bericht[] => [...zaken.berichten, ...verslagberichten];
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const pogingen: NieuwePoging[] = [];
  const mails: Mail[] = [];

  const berichttransacties: Berichttransacties = {
    binnen: async (gemeente, werk) =>
      werk({
        berichtenVan: async (p) =>
          alle()
            .filter((b) => b.persoon === p)
            .reverse(),
        bericht: async (id) => alle().find((b) => b.id === id),
        laatsteVersie: async (verslag) => laatsteVersies.get(verslag),
        voorkeur: async (p) => voorkeuren.filter((v) => v.persoon === p).at(-1),
        vergrendelVoorkeur: async () => {},
        voegVoorkeurToe: async (p, voorkeur) =>
          void voorkeuren.push({ id: `VK-${voorkeuren.length + 1}`, persoon: p, ...voorkeur }),
        moetOpnieuwInstellen: async () => false,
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

  const kennisgevingsbron: Kennisgevingsbron = {
    objecttype: 'bericht',
    plek: 'Mijn Wmo',
    openBerichten: async (_g, tot) =>
      alle()
        .filter((b) => b.toegankelijkOp <= tot)
        .map((b): OpenBericht => {
          if (b.soort === 'verslag') {
            const { versie } = b.inhoud as { versie: number };
            return {
              id: b.id,
              persoon: b.persoon,
              toegankelijkOp: b.toegankelijkOp,
              tekst: () => tekstVoor({ soort: 'verslag', versie }),
            };
          }
          const inhoud = b.inhoud as { onderzoek: { einddatum: string }; persoonlijkPlan: { totEnMet: string } };
          return {
            id: b.id,
            persoon: b.persoon,
            toegankelijkOp: b.toegankelijkOp,
            // Zoals de opslag: de datums uit de momentopname (migratie 0024).
            tekst: () =>
              tekstVoor({
                soort: 'ontvangstbevestiging',
                onderzoekTot: kalenderdatum(inhoud.onderzoek.einddatum),
                planTot: kalenderdatum(inhoud.persoonlijkPlan.totEnMet),
              }),
          };
        }),
    metSlot: async (gemeente, _bericht, werk) =>
      werk({
        pogingen: async (b) => pogingen.filter((p) => p.bericht === b),
        voorkeur: async (p) => voorkeuren.filter((v) => v.persoon === p).at(-1),
        moetOpnieuwInstellen: async () => false,
        voegPogingToe: async (p) => void pogingen.push(p),
        schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
      }),
  };
  const mailer = { verstuur: async (mail: Mail) => void mails.push(mail) };

  return {
    zaken,
    zet: (tijdstip: string) => void (nu = tijdstip),
    voorkeuren,
    verslagberichten,
    laatsteVersies,
    audit,
    pogingen,
    mails,
    melden: new MeldingIndienen(zaken, koppelen, volgende, klok),
    vastleggen: new ContactmomentVastleggen(zaken, klok, volgende),
    registreren: new ContactmomentRegistreren(zaken, koppelen, volgende, klok, async () => {}),
    berichten: new Berichten(portaal, berichttransacties, klok),
    kennisgever: new Kennisgever([kennisgevingsbron], mailer, () => 'Vlietdorp', PORTAAL_URL),
  };
}

/**
 * Het bericht bij een verstrekte versie zoals de inwoner het leest (R-014, R-021): met het verslag, de versie en het
 * tijdstip van verstrekken als inhoud, zoals in berichten.test.ts.
 */
const alsBericht = (b: NieuwVerslagbericht): Bericht => ({
  id: b.id,
  persoon: b.persoon,
  melding: b.melding,
  soort: 'verslag',
  inhoud: { verslag: b.verslag, versie: b.versie, verstrektOp: b.toegankelijkOp },
  toegankelijkOp: b.toegankelijkOp,
});

/** Een volledig verslag V-1 bij M-1 van P-1, toegewezen aan C-15; P-1 stemde in met berichten via het portaal. */
function verslagopzet() {
  const opslag = new GeheugenVerslagopslag();
  opslag.meldingen = [
    {
      id: 'M-1',
      zaaknummer: '2027-000001',
      meldingsdatum: '2026-12-28',
      toegewezenAan: 'C-15',
      status: 'in behandeling',
      team: 'T-V1',
    },
  ];
  opslag.cliënten.set('M-1', 'P-1');
  opslag.instemmingen.add('P-1');
  return opslag;
}

const onderwerpen = (a: string): Onderwerp[] =>
  LETTERS.map((letter) => ({
    letter,
    inhoud: letter === 'a' ? a : `Synthetisch: onderwerp ${letter}`,
    nietVanToepassingReden: null,
    herkomst: 'gesprek 2027-01-05',
  }));

async function fout(belofte: Promise<unknown>): Promise<unknown> {
  try {
    await belofte;
  } catch (f) {
    return f;
  }
  throw new Error('Verwachtte een weigering');
}

/** P-1 meldt voor zichzelf met instemming; het bericht krijgt het ID uit de case (in productie willekeurig, KG11). */
async function meldMetBericht(t: ReturnType<typeof opzet>, id: string) {
  await t.melden.indienen(KEES, {
    hulpvraag: 'Synthetisch: ik krijg het huishouden niet meer rond.',
    melding: { voor: 'zichzelf' },
    instemmingPortaal: true,
  });
  expect(t.zaken.berichten).toHaveLength(1);
  t.zaken.berichten = t.zaken.berichten.map((b) => ({ ...b, id }));
}

describe('berichten en de kennisgeving (concept-cases; R-008, R-019, R-021; ADR-0031)', () => {
  // Was V-30 (R-021, R-008).
  it('GC-104: P-1 opent BER-1, de ontvangstbevestiging van M-1, met de datums en zonder hulpvraag', async () => {
    const t = opzet('M-1', 'H-1', 'willekeurig');
    t.zet(VRIJDAG);
    await meldMetBericht(t, 'BER-1');
    t.zet('2026-11-23T09:00:00.000Z');

    const bericht = await t.berichten.inzien(KEES, 'BER-1');

    expect(bericht).toMatchObject({
      id: 'BER-1',
      soort: 'ontvangstbevestiging',
      melding: 'M-1',
      toegankelijkOp: VRIJDAG,
    });
    expect(bericht.inhoud).toMatchObject({
      meldingsdatum: '2026-11-20',
      onderzoek: { einddatum: '2027-01-04' },
      persoonlijkPlan: { totEnMet: '2026-11-27' },
    });
    // Geen hulpvraag en de persoon niet genoemd.
    expect(bericht).not.toHaveProperty('persoon');
    for (const geheim of ['huishouden', 'P-1', 'Kees', 'de Hoop', TESTBSN_A]) {
      expect(JSON.stringify(bericht)).not.toContain(geheim);
    }
    expect(t.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'bericht',
          objectId: 'BER-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });

  // Was V-31 (R-021, R-005).
  it('GC-105: P-2 opent BER-1 van P-1: 404 zonder gegevens, één regel raadplegen geweigerd', async () => {
    const t = opzet('M-1', 'H-1', 'willekeurig');
    await meldMetBericht(t, 'BER-1');
    expect(t.zaken.instemmingen.map((i) => i.persoon)).toEqual(['P-1']);

    const weigering = await fout(t.berichten.inzien(MARIEKE, 'BER-1'));

    expect(String(statusVoorWeigering(weigering))).toBe('404');
    for (const geheim of ['BER-1', 'M-1', 'P-1']) {
      expect(`${String(weigering)} ${JSON.stringify(weigering)}`).not.toContain(geheim);
    }
    expect(t.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-2',
          actortype: 'persoon',
          handeling: 'raadplegen geweigerd',
          objecttype: 'bericht',
          objectId: 'BER-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });

  // Was V-32 (R-021, R-005).
  it('GC-106: P-1 stelt de kennisgeving in op p1@example.org: de laatste keuze, één auditregel zonder adres', async () => {
    const t = opzet();
    t.zet('2026-11-16T09:00:00.000Z');

    await t.berichten.stelIn(KEES, { adres: 'p1@example.org', wilKennisgeving: true });

    const laatste = t.voorkeuren.filter((v) => v.persoon === 'P-1').at(-1);
    expect([jaNee(laatste?.wilKennisgeving ?? false), laatste?.adres]).toEqual(['ja', 'p1@example.org']);
    expect(t.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'kennisgeving instellen',
        objecttype: 'kennisgeving',
        objectId: 'P-1',
        doel: 'eigen zaak volgen',
      },
    ]);

    // P-1 ziet daarna die keuze terug.
    const gezien = await t.berichten.voorkeur(KEES);
    expect([jaNee(gezien.wilKennisgeving), gezien.adres]).toEqual(['ja', 'p1@example.org']);
    expect(JSON.stringify(t.audit)).not.toContain('p1@example.org');
  });

  // Was V-33 (R-021, R-005).
  it('GC-107: een kennisgeving willen zonder adres: 422, de vorige keuze blijft de laatste, één regel geweigerd', async () => {
    const t = opzet();
    t.zet('2026-11-16T09:00:00.000Z');
    t.voorkeuren.push({ id: 'VK-1', persoon: 'P-1', adres: 'p1@example.org', wilKennisgeving: true });

    const weigering = await fout(t.berichten.stelIn(KEES, { wilKennisgeving: true }));

    expect(String(statusVoorWeigering(weigering))).toBe('422');
    expect(weigering).toMatchObject({ fout: 'een kennisgeving vraagt een e-mailadres' });
    const laatste = t.voorkeuren.filter((v) => v.persoon === 'P-1').at(-1);
    expect(t.voorkeuren).toHaveLength(1);
    expect([jaNee(laatste?.wilKennisgeving ?? false), laatste?.adres]).toEqual(['ja', 'p1@example.org']);
    expect(t.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'P-1',
        actortype: 'persoon',
        handeling: 'kennisgeving instellen geweigerd',
        objecttype: 'kennisgeving',
        objectId: 'P-1',
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  // Was V-34 (R-021, R-005).
  it('GC-108: P-1 is afgemeld: BER-1 staat er, één poging niet verstuurd met reden afgemeld, geen e-mail', async () => {
    const t = opzet('M-1', 'H-1', 'willekeurig');
    t.voorkeuren.push({ id: 'VK-1', persoon: 'P-1', adres: 'p1@example.org', wilKennisgeving: false });
    t.zet(VRIJDAG);
    await meldMetBericht(t, 'BER-1');

    // Om 15:00 Nederlandse tijd een ronde voor Vlietdorp.
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T14:00:00.000Z')).toMatchObject({ nietVerstuurd: 1 });

    expect(t.mails).toEqual([]);
    expect(t.pogingen).toEqual([
      {
        bericht: 'BER-1',
        tijdstip: '2026-11-20T14:00:00.000Z',
        uitkomst: 'niet verstuurd',
        reden: 'afgemeld',
        voorkeur: 'VK-1',
      },
    ]);
    expect(t.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'kennisgever',
        actortype: 'systeem',
        handeling: 'kennisgeving niet sturen',
        objecttype: 'bericht',
        objectId: 'BER-1',
        doel: 'kennisgeving sturen',
      },
    ]);
    expect(JSON.stringify([t.audit, t.zaken.audit])).not.toContain('p1@example.org');

    // Een volgende ronde doet niets meer met BER-1.
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T15:00:00.000Z')).toEqual({
      verstuurd: 0,
      mislukt: 0,
      nietVerstuurd: 0,
      teLaat: [],
      onverwacht: [],
    });
    expect(t.pogingen).toHaveLength(1);

    // BER-1 staat bij de berichten van P-1: afmelden gaat over de e-mail, niet over het portaal.
    expect((await t.berichten.lijst(KEES)).map((b) => [b.id, b.soort])).toEqual([['BER-1', 'ontvangstbevestiging']]);
  });

  // Was V-KG3 (R-019, R-021, R-008; besluit 10).
  it('GC-120: K-1 van 2026-11-20 geregistreerd als M-1 op 2026-11-23: een bericht zonder eigen auditregel, en de kennisgeving', async () => {
    const t = opzet('K-1', 'M-1', 'H-1', 'H-2', 'willekeurig-1');
    // P-1 stemde eerder, bij een melding in het portaal, in met berichten via het portaal.
    t.zaken.instemmingen.push({ persoon: 'P-1', tijdstip: '2026-11-01T09:00:00.000Z' });
    t.voorkeuren.push({ id: 'VK-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.zet(VRIJDAG);
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_A });
    t.zet(MAANDAG);

    const geregistreerd = await t.registreren.registreer(C20, 'K-1');

    // 1. De meldingsdatum is die van het contactmoment, zoals GC-034.
    expect([geregistreerd.melding, geregistreerd.meldingsdatum]).toEqual(['M-1', '2026-11-20']);
    // 2. Het bericht is toegankelijk op het moment van registreren, met de datums van de bevestiging.
    const [bericht] = t.zaken.berichten;
    expect(bericht).toMatchObject({
      persoon: 'P-1',
      melding: 'M-1',
      soort: 'ontvangstbevestiging',
      inhoud: geregistreerd.bevestiging,
      toegankelijkOp: MAANDAG,
    });
    expect(meldingsdatumUit(bericht!.toegankelijkOp)).toBe('2026-11-23');
    expect(bericht!.inhoud.onderzoek.einddatum).toBe('2027-01-04');
    expect(bericht!.inhoud.persoonlijkPlan.totEnMet).toBe('2026-11-27');
    // 3. Een eigen ID, niet afgeleid van de melding (KG11).
    expect(bericht!.id).not.toContain('M-1');
    // 4. Het bericht hoort bij de handeling: geen eigen auditregel, zoals bij melding indienen.
    expect(t.zaken.audit.map((a) => a.regel.handeling)).toEqual([
      'contactmoment vastleggen',
      'koppelen',
      'registreren als melding',
    ]);
    expect(t.zaken.audit.filter((a) => a.regel.objecttype === 'bericht')).toEqual([]);
    const portaalmelding = opzet('M-9', 'H-9', 'willekeurig-9');
    await portaalmelding.melden.indienen(KEES, {
      hulpvraag: 'Synthetisch: hulp bij het huishouden.',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
    expect(portaalmelding.zaken.berichten).toHaveLength(1);
    expect(portaalmelding.zaken.audit.map((a) => a.regel.handeling)).toContain('melding indienen');
    expect(portaalmelding.zaken.audit.filter((a) => a.regel.objecttype === 'bericht')).toEqual([]);

    // 5. Binnen 48 uur na het registreren de kennisgeving per e-mail.
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-23T08:01:00.000Z')).toMatchObject({ verstuurd: 1 });
    expect(t.mails.map((m) => m.aan)).toEqual(['kees.dehoop@example.org']);
    expect(uiterlijk(bericht!.toegankelijkOp)).toBe('2026-11-25T08:00:00.000Z');
    expect(t.pogingen[0]!.tijdstip <= uiterlijk(bericht!.toegankelijkOp)).toBe(true);
  });

  // Was V-KG4 (R-019, R-021; besluit 10).
  it('GC-121: K-2 van Marieke zonder instemming geregistreerd als M-2: meldingsdatum 2026-11-20, geen bericht en geen kennisgeving', async () => {
    const t = opzet('K-2', 'M-2', 'H-1', 'H-2', 'willekeurig-2');
    t.zet(VRIJDAG);
    await t.vastleggen.vastleggen(C15, { kanaal: 'telefoon', onderwerp: 'algemene voorziening', bsn: BSN_B });
    t.zet(MAANDAG);

    const geregistreerd = await t.registreren.registreer(C20, 'K-2');

    expect([geregistreerd.melding, geregistreerd.meldingsdatum]).toEqual(['M-2', '2026-11-20']);
    expect(t.zaken.meldingen.map((m) => [m.id, m.meldingsdatum])).toEqual([['M-2', '2026-11-20']]);
    // Dezelfde auditregels als GC-034.
    expect(t.zaken.audit.map((a) => [a.regel.actor, a.regel.handeling, a.regel.objecttype, a.regel.doel])).toEqual([
      ['C-15', 'contactmoment vastleggen', 'contactmoment', 'contact vastleggen'],
      ['koppelen', 'koppelen', 'persoon', 'persoon koppelen'],
      ['C-20', 'registreren als melding', 'melding', 'melding ontvangen'],
    ]);
    // Geen bericht, dus geen kennisgeving; registreren vraagt ook niet om instemming.
    expect(t.zaken.berichten).toEqual([]);
    expect(t.zaken.instemmingen).toEqual([]);
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-23T08:01:00.000Z')).toEqual({
      verstuurd: 0,
      mislukt: 0,
      nietVerstuurd: 0,
      teLaat: [],
      onverwacht: [],
    });
    expect(t.mails).toEqual([]);
  });

  // Was V-KG6 (R-017, R-014, R-021).
  it('GC-122: C-15 verwerkt CV-1 op 2027-01-19: versie 2, versie 1 vervangen, CV-1 verwerkt, een tweede bericht verslag', async () => {
    const opslag = verslagopzet();
    opslag.zetConcept('M-1', 'V-1', onderwerpen('Synthetisch: P-1 woont alleen.'));
    // Versie 1 is op 2027-01-12 om 11:00 verstrekt, met bericht B-a.
    const versie1 = {
      versie: 1,
      verstrektOp: '2027-01-12T10:00:00.000Z',
      verstrektAan: 'P-1',
      onderwerpen: onderwerpen('Synthetisch: P-1 woont alleen.'),
    };
    opslag.versies.set('V-1', [versie1]);
    opslag.berichten = [
      { id: 'B-a', persoon: 'P-1', melding: 'M-1', verslag: 'V-1', versie: 1, toegankelijkOp: versie1.verstrektOp },
    ];
    opslag.correctieverzoeken = [
      {
        id: 'CV-1',
        verslag: 'V-1',
        versie: 1,
        persoon: 'P-1',
        tekst: 'Synthetisch: ik woon niet alleen.',
        ingediendOp: '2027-01-14T10:00:00.000Z',
        afhandeling: null,
      },
    ];
    opslag.taken = [{ melding: 'M-1', correctieverzoek: 'CV-1', afgehandeld: null }];
    // Dinsdag 2027-01-19 om 15:00 Nederlandse tijd; het ID van het bericht wordt B-b.
    const verwerken = new CorrectieVerwerken(
      opslag,
      () => '2027-01-19T14:00:00.000Z',
      () => 'b',
    );

    const verwerkt = await verwerken.verwerken(
      C15,
      'M-1',
      'CV-1',
      onderwerpen('Synthetisch: P-1 woont samen.').map((o) => ({ letter: o.letter, inhoud: o.inhoud ?? undefined })),
      opslag.bijgewerktVan('M-1'),
    );
    const naCorrigeren = opslag.audit.map((a) => [
      a.regel.actor,
      a.regel.handeling,
      a.regel.objecttype,
      a.regel.objectId,
    ]);

    // 1. Versie 2 verstrekt aan P-1; versie 1 vervangen en ongewijzigd; CV-1 verwerkt.
    expect(verwerkt).toMatchObject({ verslag: 'V-1', versie: 2, verstrektAan: 'P-1', status: 'verwerkt' });
    expect(meldingsdatumUit(verwerkt.verstrektOp)).toBe('2027-01-19');
    const concept = await new ConceptInzien(opslag, () => kalenderdatum('2027-01-20')).inzien(C15, 'M-1');
    expect(concept.versies.map((v) => [v.versie, v.status])).toEqual([
      [1, 'vervangen'],
      [2, 'verstrekt'],
    ]);
    expect(concept.versies[0]?.correctieverzoeken).toEqual([
      expect.objectContaining({ id: 'CV-1', status: 'verwerkt', nieuweVersie: 2 }),
    ]);
    expect(opslag.versies.get('V-1')?.[0]).toEqual(versie1);
    // 2. Een tweede bericht B-b bij versie 2, toegankelijk bij verwerken; B-a verwijst nog naar versie 1.
    expect(opslag.berichten).toEqual([
      {
        id: 'B-a',
        persoon: 'P-1',
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        toegankelijkOp: '2027-01-12T10:00:00.000Z',
      },
      {
        id: 'B-b',
        persoon: 'P-1',
        melding: 'M-1',
        verslag: 'V-1',
        versie: 2,
        toegankelijkOp: '2027-01-19T14:00:00.000Z',
      },
    ]);
    // 3. Eén auditregel corrigeren op V-1; het bericht krijgt geen eigen auditregel.
    expect(naCorrigeren).toEqual([['C-15', 'corrigeren', 'verslag', 'V-1']]);

    // 4. De kennisgeving bij B-b uiterlijk 2027-01-21 om 15:00: een nieuwe versie die de vorige vervangt, geen termijn.
    const t = opzet();
    t.voorkeuren.push({ id: 'VK-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.verslagberichten.push(...opslag.berichten.map(alsBericht));
    t.laatsteVersies.set('V-1', 2);
    // B-a had zijn kennisgeving al bij versie 1.
    t.pogingen.push({
      bericht: 'B-a',
      tijdstip: '2027-01-12T10:01:00.000Z',
      uitkomst: 'verstuurd',
      reden: null,
      voorkeur: 'VK-1',
    });
    await t.kennisgever.ronde(vlietdorp, '2027-01-19T14:01:00.000Z');
    expect(uiterlijk('2027-01-19T14:00:00.000Z')).toBe('2027-01-21T14:00:00.000Z');
    expect(t.pogingen.map((p) => [p.bericht, p.uitkomst])).toEqual([
      ['B-a', 'verstuurd'],
      ['B-b', 'verstuurd'],
    ]);
    expect(t.pogingen[1]!.tijdstip <= '2027-01-21T14:00:00.000Z').toBe(true);
    const regels = t.mails[0]!.tekst.split('\n');
    expect(regels).toContain(
      'Wat het is: Een nieuwe versie van het verslag van het onderzoek, na uw verzoek om correctie.',
    );
    expect(regels.some((r) => r.startsWith('Wat het betekent: Deze versie vervangt de vorige.'))).toBe(true);
    expect(regels.some((r) => r.startsWith('Termijn:'))).toBe(false);
    expect(regels).toContain('https://portaal.example/berichten/B-b');

    // 5. en 6. B-b noemt versie 2; B-a noemt nog versie 1 van 2027-01-12 en dat er een nieuwere versie is.
    const bb = await t.berichten.inzien(KEES, 'B-b');
    const ba = await t.berichten.inzien(KEES, 'B-a');
    expect([bb.soort, bb.inhoud, bb.nieuwereVersie]).toEqual([
      'verslag',
      { verslag: 'V-1', versie: 2, verstrektOp: '2027-01-19T14:00:00.000Z' },
      false,
    ]);
    expect([ba.soort, ba.inhoud, ba.nieuwereVersie]).toEqual([
      'verslag',
      { verslag: 'V-1', versie: 1, verstrektOp: '2027-01-12T10:00:00.000Z' },
      true,
    ]);
  });

  // Was V-KG7 (R-021, R-014).
  it('GC-123: P-1 is afgemeld: verstrekken op 2027-01-12 lukt, het bericht verslag staat er, geen mail maar niet verstuurd met reden afgemeld', async () => {
    const opslag = verslagopzet();
    opslag.zetConcept('M-1', 'V-1', onderwerpen('Synthetisch: P-1 woont alleen.'));
    const t = opzet();
    t.voorkeuren.push({ id: 'VK-2', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: false });
    // Dinsdag 2027-01-12 om 11:00 Nederlandse tijd.
    const verstrekken = new VerslagVerstrekken(
      opslag,
      () => '2027-01-12T10:00:00.000Z',
      () => 'v1',
    );

    // 1. Verstrekken lukt: de voorkeur voor de kennisgeving is geen voorwaarde.
    const verstrekt = await verstrekken.verstrekken(C15, 'M-1', opslag.bijgewerktVan('M-1'));
    expect(verstrekt).toMatchObject({ verslag: 'V-1', versie: 1, verstrektAan: 'P-1' });
    expect(opslag.audit.map((a) => a.regel.handeling)).toEqual(['verstrekken']);

    // 2. Het bericht verslag staat voor P-1 in het portaal, toegankelijk bij verstrekken.
    t.verslagberichten.push(...opslag.berichten.map(alsBericht));
    t.laatsteVersies.set('V-1', 1);
    expect((await t.berichten.lijst(KEES)).map((b) => [b.id, b.soort, b.toegankelijkOp])).toEqual([
      ['B-v1', 'verslag', '2027-01-12T10:00:00.000Z'],
    ]);
    expect(meldingsdatumUit(t.verslagberichten[0]!.toegankelijkOp)).toBe('2027-01-12');
    t.audit.length = 0;

    // 3. Geen mail; één poging niet verstuurd met de reden afgemeld, met een auditregel; daarna niets meer.
    expect(await t.kennisgever.ronde(vlietdorp, '2027-01-12T10:01:00.000Z')).toMatchObject({ nietVerstuurd: 1 });
    expect(t.mails).toEqual([]);
    expect(t.pogingen.map((p) => [p.bericht, p.uitkomst, p.reden, p.voorkeur])).toEqual([
      ['B-v1', 'niet verstuurd', 'afgemeld', 'VK-2'],
    ]);
    expect(t.audit.map((a) => a.regel)).toEqual([
      {
        actor: 'kennisgever',
        actortype: 'systeem',
        handeling: 'kennisgeving niet sturen',
        objecttype: 'bericht',
        objectId: 'B-v1',
        doel: 'kennisgeving sturen',
      },
    ]);
    expect(await t.kennisgever.ronde(vlietdorp, '2027-01-12T11:00:00.000Z')).toMatchObject({ nietVerstuurd: 0 });
    expect(t.pogingen).toHaveLength(1);
    // 4. Het adres staat niet in de audit.
    expect(JSON.stringify([t.audit, opslag.audit])).not.toContain('kees.dehoop');
  });
});
