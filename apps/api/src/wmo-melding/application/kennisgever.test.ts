import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { GesimuleerdeBrp } from '../../personen/adapters/gesimuleerde-brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { uiterlijk } from '../../kennisgeving/domain/kennisgeving.js';
import { tekstVoor } from '../domain/kennisgeving.js';
import { GeheugenZaakopslag, volgnummers } from './geheugen-zaakopslag.testhulp.js';
import {
  KENNISGEVER,
  Kennisgever,
  type Kennisgevingsbron,
  type Mail,
  type OpenBericht,
  type NieuwePoging,
  type Voorkeursrij,
} from '../../kennisgeving/application/kennisgever.js';
import { MeldingIndienen } from './melding-indienen.js';
import { DoelNietToegestaan, type eisDoel } from '../../autorisatie/domain/rol-doel.js';
import { PersoonKoppelen } from './persoon-koppelen.js';
import { KEES_GEGEVENS, TESTBSN_A } from '../../testhulp/bsn.testhulp.js';

// GC-051 verwachting 2 en randgevallen bij de kennisgeving per e-mail (R-021; B-007 art. 2:10 lid 1;
// ADR-0031). Gemeente Vlietdorp; ID's synthetisch [A]. Kees de Hoop is P-1 (`BSN-A`).
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const BSN_A = parseBsn(TESTBSN_A);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: BSN_A };
// Vrijdag 2026-11-20 14:00 Nederlandse tijd.
const ONTVANGEN = '2026-11-20T13:00:00.000Z';
const PORTAAL_URL = 'https://portaal.example';

function opzet(mailserver: 'werkt' | 'weg' = 'werkt', ontvangen = ONTVANGEN) {
  const zaken = new GeheugenZaakopslag();
  zaken.personen = [
    {
      id: 'P-1',
      bsn: BSN_A,
      bsnHerkomst: 'H-0',
      ...KEES_GEGEVENS,
      gegevensHerkomst: 'H-0',
    },
  ];
  const volgende = volgnummers('M-1', 'H-1', '1', 'M-2', 'H-2', '2');
  const melden = new MeldingIndienen(
    zaken,
    new PersoonKoppelen(new GesimuleerdeBrp({}), volgende),
    volgende,
    () => ontvangen,
    'standaard',
  );
  const voorkeuren: (Voorkeursrij & { persoon: string })[] = [];
  const pogingen: NieuwePoging[] = [];
  // Markeringen van een herstel (KG9): de laatste voorkeur op het moment van het herstel, of null.
  const markeringen: { persoon: string; voorkeur: string | null }[] = [];
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const mails: Mail[] = [];
  const bezet = new Set<string>();
  /** Kapot: het vastleggen van de poging mislukt, nadat de mail weg is. */
  const vastleggen = { kapot: false };
  // Berichten bij een verstrekte versie van het verslag (R-014, R-021), zoals de opslag ze geeft (migratie 0025).
  const verslagberichten: OpenBericht[] = [];
  const transacties: Kennisgevingsbron = {
    objecttype: 'bericht',
    plek: 'Mijn Wmo',
    openBerichten: async (_g, nu) => [
      ...zaken.berichten
        .filter((b) => b.toegankelijkOp <= nu)
        .map((b) => ({
          id: b.id,
          persoon: b.persoon,
          toegankelijkOp: b.toegankelijkOp,
          // Zoals de opslag: de datums uit de momentopname (migratie 0024).
          tekst: () =>
            tekstVoor({
              soort: b.soort,
              onderzoekTot: b.inhoud.onderzoek.einddatum,
              planTot: b.inhoud.persoonlijkPlan.totEnMet,
            }),
        })),
      ...verslagberichten.filter((b) => b.toegankelijkOp <= nu),
    ],
    metSlot: async (gemeente, bericht, werk) =>
      bezet.has(bericht)
        ? undefined
        : werk({
            pogingen: async (b) => pogingen.filter((p) => p.bericht === b),
            voorkeur: async (p) => voorkeuren.filter((v) => v.persoon === p).at(-1),
            moetOpnieuwInstellen: async (p) => {
              const laatste = voorkeuren.filter((v) => v.persoon === p).at(-1)?.id ?? null;
              return markeringen.some((m) => m.persoon === p && m.voorkeur === laatste);
            },
            voegPogingToe: async (p) => {
              if (vastleggen.kapot) throw new Error('commit mislukt');
              pogingen.push(p);
            },
            schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
          }),
  };
  const mailer = {
    verstuur: async (mail: Mail) => {
      if (mailserver === 'weg') throw new Error(`550 geen bezorging aan ${mail.aan}`);
      mails.push(mail);
    },
  };
  const kennisgever = new Kennisgever([transacties], mailer, () => 'Vlietdorp', PORTAAL_URL);
  const meldMetInstemming = () =>
    melden.indienen(KEES, {
      hulpvraag: 'Synthetisch: ik krijg het huishouden niet meer rond.',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: true,
    });
  return {
    zaken,
    verslagberichten,
    voorkeuren,
    pogingen,
    markeringen,
    audit,
    mails,
    bezet,
    vastleggen,
    kennisgever,
    meldMetInstemming,
  };
}

describe('de kennisgeving per e-mail (GC-051 verwachting 2; R-021)', () => {
  it('GC-051: de ontvangstbevestiging van M-1 is toegankelijk; binnen 48 klokuren een e-mail op kees.dehoop@example.org', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    expect(t.zaken.berichten.map((b) => [b.id, b.melding, b.toegankelijkOp])).toEqual([['B-1', 'M-1', ONTVANGEN]]);

    const verslag = await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');

    expect(verslag).toEqual({ verstuurd: 1, mislukt: 0, nietVerstuurd: 0, teLaat: [], onverwacht: [] });
    expect(t.mails).toEqual([
      {
        aan: 'kees.dehoop@example.org',
        onderwerp: 'Er staat een bericht voor u klaar bij gemeente Vlietdorp',
        // De link gaat naar het bericht zelf (B-007 art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05).
        tekst: expect.stringContaining('https://portaal.example/berichten/B-1\n'),
      },
    ]);
    // Uiterlijk zondag 2026-11-22 14:00, niet maandag: de 48 uur lopen door het weekend.
    expect(uiterlijk(ONTVANGEN)).toBe('2026-11-22T13:00:00.000Z');
    expect(t.pogingen).toEqual([
      { bericht: 'B-1', tijdstip: '2026-11-20T13:01:00.000Z', uitkomst: 'verstuurd', reden: null, voorkeur: 'V-1' },
    ]);
    expect(t.pogingen[0]!.tijdstip <= uiterlijk(ONTVANGEN)).toBe(true);
    expect(t.audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'kennisgever',
          actortype: 'systeem',
          handeling: 'kennisgeving sturen',
          objecttype: 'bericht',
          objectId: 'B-1',
          doel: 'kennisgeving sturen',
        },
      },
    ]);
  });

  it('na elk bericht een hartslag, ook als de mail niet lukt (ADR-0031, aanvulling 2026-12-05)', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    await t.meldMetInstemming();
    const mailsBijHartslag: number[] = [];

    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z', async () => {
      mailsBijHartslag.push(t.mails.length);
    });

    expect(mailsBijHartslag).toEqual([1, 2]);
  });

  it('de mail zegt niets over de zaak: geen hulpvraag, melding, naam of datum', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');

    const { onderwerp, tekst } = t.mails[0]!;
    for (const geheim of ['huishouden', 'M-1', 'Kees', 'de Hoop', '2026', 'Wmo-melding']) {
      expect(`${onderwerp}\n${tekst}`).not.toContain(geheim);
    }
  });

  describe('vanaf 2027-01-01 (B-007 art. 2:10 lid 2; besluit 15, optie b; concept V-KG1)', () => {
    // V-KG1: de melding bereikt Vlietdorp op vrijdag 2027-01-08 om 10:00 Nederlandse tijd (09:00 UTC).
    const IN_2027 = '2027-01-08T09:00:00.000Z';

    it('V-KG1: de mail noemt wat het bericht is, het einde van het onderzoek en de plangelegenheid, met de link', async () => {
      const t = opzet('werkt', IN_2027);
      t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
      await t.meldMetInstemming();
      const bevestiging = t.zaken.berichten[0]!.inhoud;

      await t.kennisgever.ronde(vlietdorp, '2027-01-08T09:01:00.000Z');

      const { onderwerp, tekst } = t.mails[0]!;
      const regels = tekst.split('\n');
      expect(onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
      expect(regels).toContain('Wat het is: Bevestiging dat wij uw melding voor ondersteuning hebben ontvangen.');
      // De datums uit de momentopname (R-008), niet opnieuw berekend.
      expect([bevestiging.onderzoek.einddatum, bevestiging.persoonlijkPlan.totEnMet]).toEqual([
        '2027-02-19',
        '2027-01-15',
      ]);
      expect(regels).toContain(
        'Wat het betekent: De gemeente onderzoekt uw situatie. Dat onderzoek is uiterlijk op 19 februari 2027 klaar ' +
          '(Wmo 2015, art. 2.3.2 lid 1).',
      );
      expect(regels).toContain(
        'Termijn: U kunt een persoonlijk plan indienen, in elk geval tot en met 15 januari 2027 ' +
          '(Wmo 2015, art. 2.3.2 lid 2).',
      );
      expect(regels).toContain('https://portaal.example/berichten/B-1');
      for (const geheim of ['huishouden', 'M-1', 'Kees', 'de Hoop'])
        expect(`${onderwerp}\n${tekst}`).not.toContain(geheim);
    });

    it('de peildatum is de dag van de kennisgeving in Nederlandse tijd: 00:30 op 1 januari is al 2027', async () => {
      const t = opzet('werkt', '2026-12-31T22:00:00.000Z');
      t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
      await t.meldMetInstemming();

      await t.kennisgever.ronde(vlietdorp, '2026-12-31T22:30:00.000Z');
      await t.kennisgever.ronde(vlietdorp, '2026-12-31T23:30:00.000Z');

      // Eén mail: in de eerste ronde, nog in 2026 (23:30 Nederlandse tijd); dus zonder de soort.
      expect(t.mails).toHaveLength(1);
      expect(t.mails[0]!.tekst).not.toContain('Wat het is:');

      const later = opzet('werkt', '2026-12-31T22:00:00.000Z');
      later.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
      await later.meldMetInstemming();
      await later.kennisgever.ronde(vlietdorp, '2026-12-31T23:30:00.000Z');
      // 00:30 Nederlandse tijd op 2027-01-01: wel de soort, ook bij een bericht van 2026.
      expect(later.mails[0]!.tekst).toContain('Wat het is: Bevestiging dat wij uw melding voor ondersteuning');
    });
  });

  describe('het bericht bij het verslag (R-014, R-021; V-KG5, V-KG7)', () => {
    // V-KG5: C-15 verstrekt V-1 op dinsdag 2027-01-12 om 11:00 Nederlandse tijd (10:00 UTC).
    const VERSTREKT = '2027-01-12T10:00:00.000Z';
    const verslagbericht = (versie: number): OpenBericht => ({
      id: `B-v${versie}`,
      persoon: 'P-1',
      toegankelijkOp: VERSTREKT,
      tekst: () => tekstVoor({ soort: 'verslag', versie }),
    });

    it('V-KG5: een mail met wat het is en wat het betekent, zonder termijn, met de link naar het bericht', async () => {
      const t = opzet();
      t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
      t.verslagberichten.push(verslagbericht(1));

      await t.kennisgever.ronde(vlietdorp, '2027-01-12T10:01:00.000Z');

      expect(t.mails).toHaveLength(1);
      const { aan, tekst } = t.mails[0]!;
      const regels = tekst.split('\n');
      expect(aan).toBe('kees.dehoop@example.org');
      expect(regels).toContain(
        'Wat het is: Het verslag van het onderzoek naar uw situatie (Wmo 2015, art. 2.3.2 lid 8).',
      );
      expect(regels.some((r) => r.startsWith('Termijn:'))).toBe(false);
      expect(regels).toContain('https://portaal.example/berichten/B-v1');
      expect(t.audit.map((a) => a.regel.handeling)).toEqual(['kennisgeving sturen']);
    });

    it('V-KG7: afgemeld: het bericht staat er, maar geen mail; "niet verstuurd" met de reden afgemeld', async () => {
      const t = opzet();
      t.voorkeuren.push({ id: 'V-2', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: false });
      t.verslagberichten.push(verslagbericht(1));

      expect(await t.kennisgever.ronde(vlietdorp, '2027-01-12T10:01:00.000Z')).toMatchObject({ nietVerstuurd: 1 });
      expect(t.mails).toEqual([]);
      expect(t.pogingen).toEqual([
        {
          bericht: 'B-v1',
          tijdstip: '2027-01-12T10:01:00.000Z',
          uitkomst: 'niet verstuurd',
          reden: 'afgemeld',
          voorkeur: 'V-2',
        },
      ]);
      expect(t.audit.map((a) => a.regel.handeling)).toEqual(['kennisgeving niet sturen']);
    });
  });

  it('een tweede ronde stuurt niet nog eens', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:30:00.000Z')).toEqual({
      verstuurd: 0,
      mislukt: 0,
      nietVerstuurd: 0,
      teLaat: [],
      onverwacht: [],
    });
    expect(t.mails).toHaveLength(1);
  });

  it('niet vóór het bericht toegankelijk is', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();

    await t.kennisgever.ronde(vlietdorp, '2026-11-20T12:59:00.000Z');
    expect(t.mails).toEqual([]);
  });

  it('afgemeld: geen mail, een poging "niet verstuurd" met de reden en de voorkeur', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.voorkeuren.push({ id: 'V-2', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: false });
    await t.meldMetInstemming();

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z')).toMatchObject({ nietVerstuurd: 1 });
    expect(t.mails).toEqual([]);
    expect(t.pogingen).toEqual([
      {
        bericht: 'B-1',
        tijdstip: '2026-11-20T13:01:00.000Z',
        uitkomst: 'niet verstuurd',
        reden: 'afgemeld',
        voorkeur: 'V-2',
      },
    ]);
    expect(t.audit.map((a) => a.regel.handeling)).toEqual(['kennisgeving niet sturen']);
  });

  // KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel geen mail tot de voorkeur opnieuw is ingesteld.
  it('na een herstel gemarkeerd: geen mail, "niet verstuurd" met reden opnieuw instellen en de voorkeur', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.markeringen.push({ persoon: 'P-1', voorkeur: 'V-1' });
    await t.meldMetInstemming();

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z')).toMatchObject({ nietVerstuurd: 1 });
    expect(t.mails).toEqual([]);
    expect(t.pogingen).toEqual([
      {
        bericht: 'B-1',
        tijdstip: '2026-11-20T13:01:00.000Z',
        uitkomst: 'niet verstuurd',
        reden: 'opnieuw instellen',
        voorkeur: 'V-1',
      },
    ]);
    expect(t.audit.map((a) => a.regel.handeling)).toEqual(['kennisgeving niet sturen']);
  });

  it('na een herstel gemarkeerd zonder voorkeur: ook geen mail', async () => {
    const t = opzet();
    t.markeringen.push({ persoon: 'P-1', voorkeur: null });
    await t.meldMetInstemming();

    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');
    expect(t.pogingen.map((p) => [p.uitkomst, p.reden, p.voorkeur])).toEqual([
      ['niet verstuurd', 'opnieuw instellen', null],
    ]);
  });

  it('na het opnieuw instellen van de voorkeur mailt de kennisgever weer, bij een nieuw bericht', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'oud@example.org', wilKennisgeving: true });
    t.markeringen.push({ persoon: 'P-1', voorkeur: 'V-1' });
    await t.meldMetInstemming();
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');
    expect(t.mails).toEqual([]);

    // Zoals PUT /portaal/kennisgeving: een nieuwe voorkeur, die is nu de laatste.
    t.voorkeuren.push({ id: 'V-2', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:30:00.000Z')).toMatchObject({ verstuurd: 1 });
    expect(t.mails.map((m) => m.aan)).toEqual(['kees.dehoop@example.org']);
  });

  it('een markering bij een andere persoon raakt Kees niet', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.markeringen.push({ persoon: 'P-9', voorkeur: 'V-1' });
    await t.meldMetInstemming();

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z')).toMatchObject({ verstuurd: 1 });
  });

  it('nooit een adres opgegeven: geen mail, "niet verstuurd" met reden geen adres, en daarna niet meer', async () => {
    const t = opzet();
    await t.meldMetInstemming();

    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T14:00:00.000Z');

    expect(t.mails).toEqual([]);
    expect(t.pogingen).toEqual([
      {
        bericht: 'B-1',
        tijdstip: '2026-11-20T13:01:00.000Z',
        uitkomst: 'niet verstuurd',
        reden: 'geen adres',
        voorkeur: null,
      },
    ]);
  });

  it('de mailserver weigert: "mislukt" zonder de fout, opnieuw na 5 minuten', async () => {
    const t = opzet('weg');
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();

    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:05:59.000Z');
    await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:06:00.000Z');

    expect(t.pogingen.map((p) => [p.tijdstip, p.uitkomst, p.reden, p.voorkeur])).toEqual([
      ['2026-11-20T13:01:00.000Z', 'mislukt', 'mailserver', 'V-1'],
      ['2026-11-20T13:06:00.000Z', 'mislukt', 'mailserver', 'V-1'],
    ]);
    expect(t.audit.map((a) => a.regel.handeling)).toEqual([
      'kennisgeving sturen mislukt',
      'kennisgeving sturen mislukt',
    ]);
    expect(JSON.stringify([t.pogingen, t.audit])).not.toContain('kees.dehoop');
  });

  it('na de 48 uur nog steeds mislukt: opnieuw proberen en het bericht melden als te laat', async () => {
    const t = opzet('weg');
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-22T13:00:00.000Z')).toMatchObject({
      mislukt: 1,
      teLaat: [],
      onverwacht: [],
    });
    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-22T13:05:00.000Z')).toMatchObject({
      mislukt: 1,
      teLaat: ['B-1'],
    });
  });

  it('AUD-043: van één bericht is de tekst niet te maken; het volgende krijgt in dezelfde ronde zijn mail', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    const bericht = (id: string, tekst: OpenBericht['tekst']) => ({
      id,
      persoon: 'P-1',
      toegankelijkOp: ONTVANGEN,
      tekst,
    });
    t.verslagberichten.push(
      bericht('B-kapot', () => {
        throw new RangeError('datum buiten de feestdagentabel');
      }),
      bericht('B-heel', () => tekstVoor({ soort: 'verslag', versie: 1 })),
    );

    const verslag = await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');

    expect(verslag).toMatchObject({ verstuurd: 1, mislukt: 0, teLaat: [] });
    expect(verslag.onverwacht).toMatchObject([{ bericht: 'B-kapot', fout: { name: 'RangeError' } }]);
    expect(t.pogingen.map((p) => p.bericht)).toEqual(['B-heel']);

    // Na de 48 uur meldt de ronde het ook als te laat, zoals bij een mailserver die weigert.
    const later = await t.kennisgever.ronde(vlietdorp, '2026-11-23T13:01:00.000Z');
    expect(later.teLaat).toEqual(['B-kapot']);
  });

  it('AUD-043: de mail is weg en het vastleggen mislukt: de volgende ronde legt alleen vast, zonder tweede mail', async () => {
    const t = opzet();
    await t.meldMetInstemming();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    t.vastleggen.kapot = true;
    const eerste = await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z');
    expect(eerste.onverwacht).toHaveLength(1);
    expect(t.mails).toHaveLength(1);
    expect(t.pogingen).toEqual([]);

    t.vastleggen.kapot = false;
    const tweede = await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:02:00.000Z');

    expect(tweede).toMatchObject({ verstuurd: 1, onverwacht: [] });
    expect(t.mails).toHaveLength(1);
    // Het tijdstip van de mail, niet dat van het vastleggen.
    expect(t.pogingen).toMatchObject([{ uitkomst: 'verstuurd', tijdstip: '2026-11-20T13:01:00.000Z' }]);
  });

  it('heeft een andere kennisgever het slot, dan doet deze niets met dat bericht', async () => {
    const t = opzet();
    t.voorkeuren.push({ id: 'V-1', persoon: 'P-1', adres: 'kees.dehoop@example.org', wilKennisgeving: true });
    await t.meldMetInstemming();
    t.bezet.add('B-1');

    expect(await t.kennisgever.ronde(vlietdorp, '2026-11-20T13:01:00.000Z')).toEqual({
      verstuurd: 0,
      mislukt: 0,
      nietVerstuurd: 0,
      teLaat: [],
      onverwacht: [],
    });
    expect(t.mails).toEqual([]);
    expect(t.pogingen).toEqual([]);
  });
});

describe('de systeemactor kennisgever eist zijn doel (R-005)', () => {
  const geenTransacties: Kennisgevingsbron = {
    objecttype: 'bericht',
    plek: 'Mijn Wmo',
    openBerichten: async () => [],
    metSlot: async () => undefined,
  };
  const geenMail = { verstuur: async () => {} };

  it('bij het opstarten: kennisgeving sturen, voor de vaste actor; gooit de eis, dan start hij niet', () => {
    const gevraagd: Parameters<typeof eisDoel>[] = [];
    new Kennisgever(
      [geenTransacties],
      geenMail,
      () => 'Vlietdorp',
      PORTAAL_URL,
      (actor, doel) => {
        gevraagd.push([actor, doel]);
        return 'systeem';
      },
    );
    expect(gevraagd).toEqual([[KENNISGEVER, 'kennisgeving sturen']]);

    const weiger = () => {
      throw new DoelNietToegestaan(KENNISGEVER, 'kennisgeving sturen');
    };
    expect(() => new Kennisgever([geenTransacties], geenMail, () => 'Vlietdorp', PORTAAL_URL, weiger)).toThrow(
      DoelNietToegestaan,
    );
  });
});
