import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOELEN } from '../../autorisatie/domain/doel.js';
import { DOELEN_PER_ROL } from '../../autorisatie/domain/rol-doel.js';
import {
  type Auditspoor,
  DOEL_TEKST,
  datumInNederland,
  isGetoond,
  MEDEWERKERSROLLEN,
  rolInLijst,
  samenvatten,
  tekstVoorDoel,
  watGebeurde,
} from './raadpleging.js';

const P1 = 'persoon-1';
const INLOG = 'inlog-1';
const ZELF = { persoon: P1, inlog: INLOG };
const M1 = { id: 'M-1', meldingsdatum: '2026-11-02' };

function spoor(deel: Partial<Auditspoor>): Auditspoor {
  return {
    tijdstip: '2026-11-18T10:00:00Z',
    actor: 'C-15',
    actortype: 'medewerker',
    handeling: 'raadplegen',
    doel: 'onderzoek',
    objecttype: 'melding',
    melding: M1,
    rolInZaak: 'cliënt',
    ...deel,
  };
}

describe('R-024 welke rol de inwoner ziet (WZ1 B, WZ9)', () => {
  it('elk doel van een medewerker hoort bij precies één rol, anders is de rol niet af te leiden (ADR-0036)', () => {
    const doelen = MEDEWERKERSROLLEN.flatMap((rol) => [...DOELEN_PER_ROL[rol]]);
    expect(new Set(doelen).size).toBe(doelen.length);
  });

  it.each([
    ['onderzoek', 'consulent'],
    ['besluit voorbereiden', 'consulent'],
    ['persoon koppelen', 'consulent'],
    ['contact vastleggen', 'consulent'],
    ['melding ontvangen', 'consulent'],
    ['termijnen bewaken', 'teamleider'],
    ['werk verdelen', 'teamleider'],
    ['besluit toetsen', 'toetser'],
    ['besluit nemen', 'besluitvormer'],
    ['bijstand beoordelen', 'inkomensconsulent'],
    ['inkomen werk verdelen', 'inkomensteamleider'],
    ['bewaartermijn inkomen bewaken', 'inkomensteamleider'],
    ['inkomensbesluit nemen', 'inkomensbesluitvormer'],
    ['bijstand betalen', 'uitkeringsadministrateur'],
    ['jeugdhulp beoordelen', 'jeugdconsulent'],
    ['jeugd werk verdelen', 'jeugdteamleider'],
    ['jeugdbesluit nemen', 'jeugdbesluitvormer'],
  ] as const)('een medewerker met doel %s is %s', (doel, rol) => {
    expect(rolInLijst(spoor({ doel }))).toBe(rol);
  });

  it('een medewerker met een doel dat bij geen rol past: overig', () => {
    expect(rolInLijst(spoor({ doel: 'levering door aanbieder' }))).toBe('overig');
    expect(rolInLijst(spoor({ doel: 'melding inzien' }))).toBe('overig');
  });

  it('de systeemactor is automatisch, beheer is beheer', () => {
    expect(rolInLijst(spoor({ actortype: 'systeem', actor: 'verdelen', doel: 'werk verdelen' }))).toBe('automatisch');
    expect(rolInLijst(spoor({ actortype: 'beheer', actor: 'beheer_vlietdorp', doel: 'herstel uit x' }))).toBe('beheer');
  });

  it('een andere persoon die meldde, is de melder namens (WZ10 A)', () => {
    expect(
      rolInLijst(spoor({ actortype: 'persoon', actor: 'persoon-2', handeling: 'melding indienen', doel: 'melden' })),
    ).toBe('melder namens');
    expect(rolInLijst(spoor({ actortype: 'persoon', actor: 'persoon-2', doel: 'eigen zaak volgen' }))).toBe('overig');
  });
});

describe('R-024 wat er niet getoond wordt (WZ4, WZ5, WZ7, WZ10)', () => {
  it('een gewone raadpleging door een medewerker wordt getoond', () => {
    expect(isGetoond(spoor({}), ZELF)).toBe(true);
  });

  it.each(['raadplegen geweigerd', 'verstrekken bezet', 'taak afhandelen geweigerd'])(
    '%s niet (WZ4 A)',
    (handeling) => {
      expect(isGetoond(spoor({ handeling }), ZELF)).toBe(false);
    },
  );

  it('de eigen handelingen niet, als persoon of als inlog (WZ5 A)', () => {
    expect(isGetoond(spoor({ actortype: 'persoon', actor: P1, doel: 'eigen zaak volgen' }), ZELF)).toBe(false);
    expect(isGetoond(spoor({ actortype: 'inlog', actor: INLOG, doel: 'eigen zaak volgen' }), ZELF)).toBe(false);
    expect(
      isGetoond(spoor({ actortype: 'persoon', actor: P1, handeling: 'melding indienen', doel: 'melden' }), ZELF),
    ).toBe(false);
  });

  it('dezelfde ID als medewerker is geen eigen handeling: het actortype telt mee', () => {
    expect(isGetoond(spoor({ actortype: 'medewerker', actor: P1 }), ZELF)).toBe(true);
  });

  it('zonder persoon telt alleen de inlog als eigen', () => {
    expect(isGetoond(spoor({ actortype: 'inlog', actor: INLOG }), { persoon: null, inlog: INLOG })).toBe(false);
    expect(isGetoond(spoor({ actortype: 'persoon', actor: P1 }), { persoon: null, inlog: INLOG })).toBe(true);
  });

  it('de back-up en het herstel van de hele database niet (WZ7 B)', () => {
    expect(isGetoond(spoor({ actortype: 'beheer', objecttype: 'database', melding: null }), ZELF)).toBe(false);
  });

  it('een regel per persoon van een herstel wel (WZ7)', () => {
    expect(
      isGetoond(
        spoor({
          actortype: 'beheer',
          objecttype: 'bericht',
          handeling: 'voorkeur opnieuw instellen gevraagd',
          melding: null,
          rolInZaak: null,
        }),
        ZELF,
      ),
    ).toBe(true);
  });

  it('een melding waarin de inwoner alleen melder namens is niet (WZ10 A)', () => {
    expect(isGetoond(spoor({ rolInZaak: 'melder namens' }), ZELF)).toBe(false);
  });
});

describe('R-024 bekeken of vastgelegd (WZ3 B)', () => {
  it.each([
    ['raadplegen', 'bekeken'],
    ['toevoegen', 'vastgelegd'],
    ['verstrekken', 'vastgelegd'],
    ['toewijzen', 'vastgelegd'],
    ['koppelen', 'vastgelegd'],
    ['melding indienen', 'vastgelegd'],
    // Een proef bewaart niets (R-067 van inkomen); het narekenen wijzigt de berekening niet.
    ['proefberekenen', 'bekeken'],
    ['narekenen geeft iets anders', 'bekeken'],
    ['brief openen', 'bekeken'],
    // De brief over een ingetrokken aanvraag jeugdhulp (R-049 van jeugd): hij laat zien wat al vastligt.
    ['intrekkingsbrief openen', 'bekeken'],
    ['reactiebrief openen', 'bekeken'],
    ['aanvulbrief openen', 'bekeken'],
    ['eindebrief openen', 'bekeken'],
    ['stand geweigerd', 'vastgelegd'],
  ] as const)('%s is %s', (handeling, wat) => {
    expect(watGebeurde(handeling)).toBe(wat);
  });

  it('elke handeling in de code die een brief opent, is bekeken (#687)', () => {
    const src = join(import.meta.dirname, '../..');
    const handelingen = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((pad) => pad.endsWith('.ts') && !pad.endsWith('.test.ts') && !pad.startsWith('raadplegingen'))
      .flatMap((pad) => [...readFileSync(join(src, pad), 'utf8').matchAll(/'([a-z ]*brief openen)'/g)])
      .map(([, handeling]) => handeling ?? '');
    expect(new Set(handelingen).size).toBeGreaterThan(3);
    for (const handeling of new Set(handelingen)) expect(watGebeurde(handeling), handeling).toBe('bekeken');
  });
});

describe('R-024 de doelen in gewone taal (WZ9)', () => {
  it('elk doel uit de gesloten lijst heeft een tekst', () => {
    for (const { code } of DOELEN) expect(DOEL_TEKST[code], code).toMatch(/\S/);
  });

  it('de teksten zoals vastgesteld bij WZ9 (Matthijs, 2026-12-07)', () => {
    expect(tekstVoorDoel('onderzoek')).toBe('het onderzoek naar uw situatie');
    expect(tekstVoorDoel('termijnen bewaken')).toBe('bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud');
    expect(tekstVoorDoel('werk verdelen')).toBe('uw melding aan een consulent toewijzen');
    expect(tekstVoorDoel('persoon koppelen')).toBe('vaststellen wie u bent, met uw BSN');
    expect(tekstVoorDoel('kennisgeving sturen')).toBe('u per e-mail laten weten dat er een bericht voor u klaarstaat');
    expect(tekstVoorDoel('melden')).toBe('een melding namens u doen');
  });

  it('de beheerscripts: het herstel per persoon, en de back-up', () => {
    expect(tekstVoorDoel('herstel uit vlietdorp.dump, stand 0024-x')).toBe('gegevens terugzetten uit een reservekopie');
    expect(tekstVoorDoel('back-up naar vlietdorp.dump, stand 0024-x')).toBe('een reservekopie maken van alle gegevens');
  });

  it('een doel dat het scherm niet kent: overig', () => {
    expect(tekstVoorDoel('melding inzien')).toBe('overig');
    expect(tekstVoorDoel('')).toBe('overig');
  });
});

describe('R-024 de datum in Nederlandse tijd', () => {
  it('na middernacht in Nederland is het de volgende dag', () => {
    expect(datumInNederland('2026-11-17T23:30:00Z')).toBe('2026-11-18');
    expect(datumInNederland('2026-07-17T22:30:00Z')).toBe('2026-07-18');
    expect(datumInNederland('2026-11-17T22:30:00Z')).toBe('2026-11-17');
  });
});

describe('R-024 per dag samengevat (WZ2 C), zoals GC-070', () => {
  const sporen: Auditspoor[] = [
    // 2 november: melden (eigen), koppelen (systeem) en verdelen (systeem)
    spoor({
      tijdstip: '2026-11-02T09:00:00Z',
      actortype: 'persoon',
      actor: P1,
      handeling: 'melding indienen',
      doel: 'melden',
    }),
    spoor({
      tijdstip: '2026-11-02T09:00:01Z',
      actortype: 'systeem',
      actor: 'koppelen',
      objecttype: 'persoon',
      handeling: 'raadplegen',
      doel: 'persoon koppelen',
      melding: null,
      rolInZaak: null,
    }),
    spoor({
      tijdstip: '2026-11-02T09:00:02Z',
      actortype: 'systeem',
      actor: 'koppelen',
      objecttype: 'persoon',
      handeling: 'persoon aanmaken',
      doel: 'persoon koppelen',
      melding: null,
      rolInZaak: null,
    }),
    spoor({
      tijdstip: '2026-11-02T09:00:03Z',
      actortype: 'systeem',
      actor: 'koppelen',
      objecttype: 'persoon',
      handeling: 'koppelen',
      doel: 'persoon koppelen',
      melding: null,
      rolInZaak: null,
    }),
    spoor({
      tijdstip: '2026-11-02T09:00:04Z',
      actortype: 'systeem',
      actor: 'verdelen',
      handeling: 'toewijzen',
      doel: 'werk verdelen',
    }),
    // 3 november: mijn zaken (eigen)
    spoor({ tijdstip: '2026-11-03T08:00:00Z', actortype: 'persoon', actor: P1, doel: 'eigen zaak volgen' }),
    // 16 november: teamwerkvoorraad
    spoor({ tijdstip: '2026-11-16T10:00:00Z', actor: 'TL-1', doel: 'termijnen bewaken' }),
    // 17 november: een weigering
    spoor({ tijdstip: '2026-11-17T10:00:00Z', actor: 'C-20', handeling: 'raadplegen geweigerd' }),
    // 18 november: twee keer de werkvoorraad en één keer de zaak
    spoor({ tijdstip: '2026-11-18T08:00:00Z' }),
    spoor({ tijdstip: '2026-11-18T09:00:00Z' }),
    spoor({ tijdstip: '2026-11-18T09:01:00Z' }),
  ];

  it('geeft de regels van GC-070, de nieuwste dag eerst', () => {
    expect(samenvatten(sporen, ZELF)).toEqual([
      {
        datum: '2026-11-18',
        rol: 'consulent',
        wat: 'bekeken',
        doel: 'het onderzoek naar uw situatie',
        aantal: 3,
        meldingsdatum: '2026-11-02',
      },
      {
        datum: '2026-11-16',
        rol: 'teamleider',
        wat: 'bekeken',
        doel: 'bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud',
        aantal: 1,
        meldingsdatum: '2026-11-02',
      },
      {
        datum: '2026-11-02',
        rol: 'automatisch',
        wat: 'vastgelegd',
        doel: 'uw melding aan een consulent toewijzen',
        aantal: 1,
        meldingsdatum: '2026-11-02',
      },
      {
        datum: '2026-11-02',
        rol: 'automatisch',
        wat: 'vastgelegd',
        doel: 'vaststellen wie u bent, met uw BSN',
        aantal: 2,
        meldingsdatum: null,
      },
      {
        datum: '2026-11-02',
        rol: 'automatisch',
        wat: 'bekeken',
        doel: 'vaststellen wie u bent, met uw BSN',
        aantal: 1,
        meldingsdatum: null,
      },
    ]);
  });

  it('twee meldingen op dezelfde dag blijven apart', () => {
    const tweede = { id: 'M-2', meldingsdatum: '2026-11-02' };
    expect(samenvatten([spoor({}), spoor({ melding: tweede })], ZELF)).toHaveLength(2);
  });

  it('geeft geen ID, actor, objecttype of tijdstip terug', () => {
    for (const regel of samenvatten(sporen, ZELF)) {
      expect(Object.keys(regel).sort()).toEqual(['aantal', 'datum', 'doel', 'meldingsdatum', 'rol', 'wat']);
    }
  });

  it('een lege audit geeft een lege lijst', () => {
    expect(samenvatten([], ZELF)).toEqual([]);
  });
});

// Concept-case GC-170 (docs/context/wmo-aanvraag/golden-cases/): de verstrekking aan de aanbieder (R-031, K6).
describe('R-024 en R-031: de verstrekking aan de aanbieder (GC-170)', () => {
  const verstrekking = spoor({
    tijdstip: '2027-02-15T10:01:00Z',
    actor: 'ketenverzender',
    actortype: 'systeem',
    handeling: 'verstrekken aan aanbieder',
    doel: 'levering door aanbieder',
    objecttype: 'uitgaand bericht',
    melding: { id: 'M-1', meldingsdatum: '2027-01-11' },
    aanbieder: 'Nagebootste aanbieder Vlietdorp',
  });

  it('GC-170: automatisch, verstrekt, het doel in gewone taal en de naam van de aanbieder; geen tijd of kenmerk', () => {
    // De auditregel van de verzender draagt het doel van de verstrekking; de inwoner leest het in gewone taal.
    expect(verstrekking).toMatchObject({ actor: 'ketenverzender', doel: 'levering door aanbieder' });

    const regels = samenvatten([verstrekking], ZELF);

    expect(regels).toEqual([
      {
        datum: '2027-02-15',
        rol: 'automatisch',
        wat: 'verstrekt',
        doel: 'uw gegevens aan de zorgaanbieder geven die de voorziening levert',
        aantal: 1,
        meldingsdatum: '2027-01-11',
        aanbieder: 'Nagebootste aanbieder Vlietdorp',
      },
    ]);
    expect(JSON.stringify(regels)).not.toMatch(/ketenverzender|10:01|uitgaand bericht|M-1/);
  });

  it('een poging die mislukte (transportfout) is geen verstrekking en staat er niet', () => {
    const mislukt = { ...verstrekking, handeling: 'verstrekken aan aanbieder mislukt' };
    expect(samenvatten([mislukt], ZELF)).toEqual([]);
    expect(isGetoond(mislukt, ZELF)).toBe(false);
  });

  it('het begin van een poging staat er niet naast de verstrekking zelf (AUD-044)', () => {
    const begonnen = { ...verstrekking, handeling: 'verstrekken aan aanbieder begonnen' };
    expect(samenvatten([begonnen, verstrekking], ZELF)).toEqual(samenvatten([verstrekking], ZELF));
  });

  it('de toewijzing en het retourbericht zijn vastgelegd, automatisch, zonder de naam van de aanbieder', () => {
    const toewijzen = { ...verstrekking, handeling: 'toewijzen', objecttype: 'toewijzing' };
    const retour = { ...verstrekking, handeling: 'retourbericht verwerken', tijdstip: '2027-02-15T12:00:00Z' };

    const regels = samenvatten([toewijzen, retour], ZELF);

    expect(regels).toHaveLength(1);
    expect(regels[0]).toMatchObject({ rol: 'automatisch', wat: 'vastgelegd', aantal: 2 });
    expect(regels[0]).not.toHaveProperty('aanbieder');
  });

  it('opnieuw versturen door de consulent (R-033) staat er als vastgelegd door de consulent', () => {
    const opnieuw = spoor({
      handeling: 'opnieuw versturen',
      doel: 'besluit voorbereiden',
      objecttype: 'toewijzing',
      aanbieder: 'Nagebootste aanbieder Vlietdorp',
    });
    const [regel] = samenvatten([opnieuw], ZELF);
    expect(regel).toMatchObject({ rol: 'consulent', wat: 'vastgelegd' });
    expect(regel).not.toHaveProperty('aanbieder');
  });
});

describe('R-024 bewaren en vernietigen (R-035 en R-036 van archief)', () => {
  const DOEL = 'bewaartermijn bewaken';
  const TEKST = 'nagaan of de bewaartermijn van uw gegevens voorbij is, zonder de inhoud';

  it('de teamleider die de vernietigingslijst bekijkt en akkoord geeft: bekeken en vastgelegd, met het doel in gewone taal', () => {
    const regels = samenvatten(
      [
        spoor({ tijdstip: '2042-02-17T09:00:00+01:00', actor: 'T-1', doel: DOEL }),
        spoor({ tijdstip: '2042-02-17T09:05:00+01:00', actor: 'T-1', doel: DOEL, handeling: 'akkoord op vernietigen' }),
      ],
      ZELF,
    );

    expect(regels.map((r) => [r.datum, r.rol, r.wat, r.doel, r.aantal])).toEqual([
      ['2042-02-17', 'teamleider', 'vastgelegd', TEKST, 1],
      ['2042-02-17', 'teamleider', 'bekeken', TEKST, 1],
    ]);
  });

  it('een uitzondering is ook vastgelegd; een geweigerd of bezet oordeel staat er niet', () => {
    const regels = samenvatten(
      [
        spoor({ actor: 'T-1', doel: DOEL, handeling: 'uitzonderen van vernietigen' }),
        spoor({ actor: 'T-2', doel: DOEL, handeling: 'akkoord op vernietigen geweigerd' }),
        spoor({ actor: 'T-1', doel: DOEL, handeling: 'akkoord op vernietigen bezet' }),
      ],
      ZELF,
    );

    expect(regels.map((r) => [r.rol, r.wat, r.aantal])).toEqual([['teamleider', 'vastgelegd', 1]]);
  });

  it('de proef van het beheercommando: beheer, bekeken; een weigering of een bezette zaak staat er niet', () => {
    const beheer = { actor: 'vernietiger_vlietdorp', actortype: 'beheer', doel: DOEL };
    const regels = samenvatten(
      [
        spoor({ ...beheer }),
        spoor({ ...beheer, handeling: 'vernietigen geweigerd' }),
        spoor({ ...beheer, handeling: 'vernietigen bezet' }),
      ],
      ZELF,
    );

    expect(regels.map((r) => [r.rol, r.wat, r.doel, r.aantal])).toEqual([['beheer', 'bekeken', TEKST, 1]]);
  });
});

describe('R-024 de regels van bijzondere bijstand (R-072 van inkomen, V-I36)', () => {
  const VAN_NORA = { id: 'IA-1', datum: '2027-02-08' };
  const bijstand = (deel: Partial<Auditspoor>): Auditspoor =>
    spoor({
      tijdstip: '2027-02-10T09:00:00Z',
      doel: 'bijstand beoordelen',
      objecttype: 'inkomensaanvraag',
      melding: null,
      rolInZaak: null,
      bijstandsaanvraag: VAN_NORA,
      ...deel,
    });

  it('V-I36: bij de aanvraag staat haar datum, en geen melding of ID', () => {
    const regels = samenvatten(
      [
        bijstand({}),
        bijstand({ tijdstip: '2027-02-10T09:30:00Z' }),
        bijstand({ handeling: 'proefberekenen', objecttype: 'inkomensberekening', tijdstip: '2027-02-10T10:00:00Z' }),
        bijstand({ handeling: 'vastleggen', objecttype: 'inkomensberekening', tijdstip: '2027-02-10T10:05:00Z' }),
        bijstand({ handeling: 'raadplegen geweigerd', actor: 'IC-2' }),
      ],
      ZELF,
    );
    const vast = {
      datum: '2027-02-10',
      rol: 'inkomensconsulent',
      doel: 'een aanvraag voor bijzondere bijstand beoordelen',
      meldingsdatum: null,
      bijstandsaanvraagdatum: '2027-02-08',
    };
    expect(regels).toEqual([
      { ...vast, wat: 'vastgelegd', aantal: 1 },
      { ...vast, wat: 'bekeken', aantal: 3 },
    ]);
    expect(JSON.stringify(regels)).not.toMatch(/IA-1|IC-2|C-15/);
  });

  it('V-I36: een betaling die het financiële systeem weigert, is geen geweigerde toegang en staat er wel', () => {
    const betaler = {
      actor: 'betaler',
      actortype: 'systeem',
      doel: 'bijstand betalen',
      objecttype: 'inkomensbetaling',
    };
    expect(isGetoond(bijstand({ ...betaler, handeling: 'stand geweigerd' }), ZELF)).toBe(true);
    expect(isGetoond(bijstand({ ...betaler, handeling: 'vrijgeven geweigerd' }), ZELF)).toBe(false);
    const [regel] = samenvatten([bijstand({ ...betaler, handeling: 'stand geweigerd' })], ZELF);
    expect(regel).toMatchObject({ rol: 'automatisch', wat: 'vastgelegd', doel: 'bijzondere bijstand betalen' });
  });

  it('twee aanvragen op dezelfde dag blijven apart, en de regels van de Wmo krijgen het veld niet', () => {
    const regels = samenvatten(
      [bijstand({}), bijstand({ bijstandsaanvraag: { id: 'IA-2', datum: '2027-02-08' } }), spoor({})],
      ZELF,
    );
    expect(regels.map((r) => r.bijstandsaanvraagdatum)).toEqual(['2027-02-08', '2027-02-08', undefined]);
    expect(regels[2]).not.toHaveProperty('bijstandsaanvraagdatum');
  });
});

// Concept-case V-J26 (docs/context/jeugd/wacht-op-plan/): de aanvraag jeugdhulp die de ouder zelf deed (R-039 van jeugd).
describe('R-024 en R-039 van jeugd: jeugdhulp voor een kind (V-J26)', () => {
  const KAI = { id: 'JA-1', datum: '2027-02-08', voornaam: 'Kai' };
  const jeugd = (deel: Partial<Auditspoor>) =>
    spoor({
      tijdstip: '2027-02-10T09:00:00Z',
      actor: 'JC-1',
      doel: 'jeugdhulp beoordelen',
      objecttype: 'jeugdaanvraag',
      melding: null,
      rolInZaak: null,
      jeugdaanvraag: KAI,
      ...deel,
    });

  it('de voornaam van het kind en de dag van de aanvraag, zonder nummer', () => {
    const regels = samenvatten([jeugd({}), jeugd({ tijdstip: '2027-02-10T10:00:00Z' })], ZELF);
    expect(regels).toEqual([
      {
        datum: '2027-02-10',
        rol: 'jeugdconsulent',
        wat: 'bekeken',
        doel: 'een aanvraag voor jeugdhulp beoordelen',
        aantal: 2,
        meldingsdatum: null,
        jeugdaanvraagdatum: '2027-02-08',
        voornaam: 'Kai',
      },
    ]);
    expect(JSON.stringify(regels)).not.toContain('JA-1');
  });

  it('twee aanvragen blijven apart, ook voor hetzelfde kind op dezelfde dag', () => {
    expect(samenvatten([jeugd({}), jeugd({ jeugdaanvraag: { ...KAI, id: 'JA-2' } })], ZELF)).toHaveLength(2);
  });

  it('een bericht dat is tegengehouden, staat er niet: er kreeg niemand iets', () => {
    const verzending = jeugd({
      actor: 'ketenverzender',
      actortype: 'systeem',
      doel: 'jeugdhulp laten leveren',
      objecttype: 'jeugduitgaandbericht',
      aanbieder: 'Nagebootste aanbieder',
    });
    const tegengehouden = { ...verzending, handeling: 'verstrekken aan aanbieder tegengehouden' };
    const verstrekt = { ...verzending, handeling: 'verstrekken aan aanbieder' };
    expect(isGetoond(tegengehouden, ZELF)).toBe(false);
    expect(samenvatten([tegengehouden, tegengehouden, verstrekt], ZELF)).toMatchObject([
      { rol: 'automatisch', wat: 'verstrekt', aantal: 1, aanbieder: 'Nagebootste aanbieder', voornaam: 'Kai' },
    ]);
  });

  it.each(['persoon', 'inlog'])('wat een ander (%s) in het portaal over een kind deed, ziet niemand', (actortype) => {
    // Zo schrijft `kinderen-tonen.ts` dat een ouder zijn kinderen bekeek: met het kind als object. Logt het kind in, dan zou het dat zien.
    for (const doel of ['jeugd zaak volgen', 'jeugdhulp aanvragen']) {
      const regel = jeugd({ actortype, actor: 'P-ouder', objecttype: 'persoon', doel });
      expect(isGetoond(regel, ZELF), doel).toBe(false);
      expect(isGetoond({ ...regel, actortype: 'medewerker' }, ZELF), doel).toBe(true);
    }
  });
});
