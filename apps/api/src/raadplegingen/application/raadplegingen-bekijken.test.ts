import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { Auditspoor } from '../domain/raadpleging.js';
import type { PortaalLezer } from '../../wmo-melding/application/eigen-zaak-inzien.js';
import { WmoRaadplegingen } from '../../wmo-melding/application/wmo-raadplegingen.js';
import { GeenInwoner } from '../../personen/application/inwoner.js';
import {
  RAADPLEGING_VELD_BIJ_BIJSTAND,
  RAADPLEGING_VELDEN_BIJ_JEUGDHULP,
  RAADPLEGINGEN_VELDEN,
  RaadplegingenBekijken,
  type Raadplegingenbron,
} from './raadplegingen-bekijken.js';

// R-024 (ADR-0036). Kees is P-1 en bekend bij de gemeente; Marieke niet. Gemeente Vlietdorp; ID's synthetisch.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const KEES = { id: 'u-kees', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_A) };
const MARIEKE = { id: 'u-marieke', gemeente: vlietdorp, rollen: ['inwoner'], bsn: parseBsn(TESTBSN_B) };

const spoor = (deel: Partial<Auditspoor>): Auditspoor => ({
  tijdstip: '2026-11-18T10:00:00Z',
  actor: 'C-15',
  actortype: 'medewerker',
  handeling: 'raadplegen',
  doel: 'onderzoek',
  objecttype: 'melding',
  melding: { id: 'M-1', meldingsdatum: '2026-11-02' },
  rolInZaak: 'cliënt',
  ...deel,
});

function opzet(sporen: Auditspoor[]) {
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const gevraagd: string[] = [];
  const portaal: PortaalLezer = {
    persoonMetBsn: async (_g, bsn) => (bsn === TESTBSN_A ? 'P-1' : undefined),
    rollenBij: async () => [],
    zaak: async () => undefined,
    meldingenAlsCliënt: async () => [],
  };
  const bekijken = new RaadplegingenBekijken(
    new WmoRaadplegingen(portaal, {
      binnen: async (gemeente, werk) =>
        werk({
          sporenVan: async (persoon) => {
            gevraagd.push(persoon);
            return sporen;
          },
          schrijfAudit: async (regel) => void audit.push({ gemeente, regel }),
        }),
    }),
  );
  return { bekijken, audit, gevraagd };
}

describe('R-024 wie zag mijn gegevens: de use case', () => {
  it('geeft de regels per dag samengevat, met één auditregel per opvraging', async () => {
    const { bekijken, audit, gevraagd } = opzet([spoor({}), spoor({ tijdstip: '2026-11-18T11:00:00Z' })]);
    expect(await bekijken.bekijk(KEES)).toEqual([
      {
        datum: '2026-11-18',
        rol: 'consulent',
        wat: 'bekeken',
        doel: 'het onderzoek naar uw situatie',
        aantal: 2,
        meldingsdatum: '2026-11-02',
      },
    ]);
    expect(gevraagd).toEqual(['P-1']);
    expect(audit).toEqual([
      {
        gemeente: vlietdorp,
        regel: {
          actor: 'P-1',
          actortype: 'persoon',
          handeling: 'raadplegen',
          objecttype: 'raadplegingen',
          objectId: 'P-1',
          doel: 'eigen zaak volgen',
        },
      },
    ]);
  });

  it('de eigen regels als inlog tellen als eigen (WZ5 A)', async () => {
    const { bekijken } = opzet([spoor({ actortype: 'inlog', actor: 'u-kees', doel: 'eigen zaak volgen' })]);
    expect(await bekijken.bekijk(KEES)).toEqual([]);
  });

  it('zonder persoon in de gemeente: een lege lijst, niets geraadpleegd en geen auditregel', async () => {
    const { bekijken, audit, gevraagd } = opzet([spoor({})]);
    expect(await bekijken.bekijk(MARIEKE)).toEqual([]);
    expect(gevraagd).toEqual([]);
    expect(audit).toEqual([]);
  });

  it.each([[['consulent']], [['teamleider']], [[]]])('zonder de rol inwoner (%j): GeenInwoner', async (rollen) => {
    const { bekijken, audit } = opzet([spoor({})]);
    await expect(bekijken.bekijk({ ...KEES, rollen })).rejects.toBeInstanceOf(GeenInwoner);
    expect(audit).toEqual([]);
  });

  it('geeft precies de vaste velden terug, ook als de opslag meer meegeeft', async () => {
    const meer = { ...spoor({}), naam: 'Fatima', team: 'Team Noord', bsn: TESTBSN_A } as Auditspoor;
    const { bekijken } = opzet([meer]);
    const [regel] = await bekijken.bekijk(KEES);
    expect(Object.keys(regel ?? {}).sort()).toEqual([...RAADPLEGINGEN_VELDEN].sort());
    expect(RAADPLEGINGEN_VELDEN).toEqual(['datum', 'rol', 'wat', 'doel', 'aantal', 'meldingsdatum']);
    expect(JSON.stringify(regel)).not.toMatch(/Fatima|Team Noord|C-15|M-1|T10:00/);
  });
});

// De golden cases van R-024 (GC-070 tot en met GC-074): de sporen zoals de adapter ze per persoon vindt, de use case
// erop. Tijden in UTC; in november is Nederland UTC+1, dus 09:00Z is 10:00 in Nederland.
describe('R-024 wie zag mijn gegevens: de golden cases', () => {
  const P1 = 'P-1';
  const P2 = 'P-2';
  const M1 = { id: 'M-1', meldingsdatum: '2026-11-02' };
  const M2 = { id: 'M-2', meldingsdatum: '2026-11-04' };

  const systeem = (deel: Partial<Auditspoor>) => spoor({ actortype: 'systeem', ...deel });
  // Het koppelen gaat over de persoon zelf (objecttype `persoon`); de adapter vindt het alleen bij die persoon.
  const koppelen = (tijdstip: string, handeling: string) =>
    systeem({
      tijdstip,
      actor: 'koppelen',
      handeling,
      objecttype: 'persoon',
      doel: 'persoon koppelen',
      melding: null,
      rolInZaak: null,
    });

  /** GC-070 Gegeven: Kees meldt op 2 november, TL-1 kijkt op 16 november, C-15 drie keer op 18 november. */
  const gc070: Auditspoor[] = [
    spoor({
      tijdstip: '2026-11-02T09:00:00Z',
      actortype: 'persoon',
      actor: P1,
      handeling: 'melding indienen',
      doel: 'melden',
      melding: M1,
    }),
    koppelen('2026-11-02T09:00:00Z', 'raadplegen'),
    koppelen('2026-11-02T09:00:00Z', 'persoon aanmaken'),
    koppelen('2026-11-02T09:00:00Z', 'koppelen'),
    systeem({
      tijdstip: '2026-11-02T09:01:00Z',
      actor: 'verdelen',
      handeling: 'toewijzen',
      doel: 'werk verdelen',
      melding: M1,
    }),
    spoor({
      tijdstip: '2026-11-03T09:00:00Z',
      actortype: 'persoon',
      actor: P1,
      doel: 'eigen zaak volgen',
      melding: M1,
    }),
    spoor({ tijdstip: '2026-11-16T08:00:00Z', actor: 'TL-1', doel: 'termijnen bewaken', melding: M1 }),
    spoor({ tijdstip: '2026-11-18T08:00:00Z', melding: M1 }),
    spoor({ tijdstip: '2026-11-18T09:00:00Z', melding: M1 }),
    spoor({ tijdstip: '2026-11-18T10:00:00Z', melding: M1 }),
  ];

  const regel = (
    datum: string,
    rol: string,
    wat: string,
    aantal: number,
    doel: string,
    meldingsdatum: string | null,
  ) => ({ datum, rol, wat, doel, aantal, meldingsdatum });

  /** Zoals de use case het doet, met de sporen per persoon en de BSN's van Kees en Marieke. */
  function bekijkMet(sporenPerPersoon: Record<string, Auditspoor[]>) {
    const audit: AuditRegel[] = [];
    const portaal: PortaalLezer = {
      persoonMetBsn: async (_g, bsn) => (bsn === TESTBSN_A ? P1 : bsn === TESTBSN_B ? P2 : undefined),
      rollenBij: async () => [],
      zaak: async () => undefined,
      meldingenAlsCliënt: async () => [],
    };
    const bekijken = new RaadplegingenBekijken(
      new WmoRaadplegingen(portaal, {
        binnen: async (_gemeente, werk) =>
          werk({
            sporenVan: async (persoon) => sporenPerPersoon[persoon] ?? [],
            schrijfAudit: async (r) => void audit.push(r),
          }),
      }),
    );
    return { bekijken, audit };
  }

  it('GC-070: de cliënt ziet per dag wie zijn gegevens zag, in welke rol en waarvoor', async () => {
    const { bekijken, audit } = bekijkMet({ [P1]: gc070 });
    const regels = await bekijken.bekijk(KEES);

    expect(regels.slice(0, 3)).toEqual([
      regel('2026-11-18', 'consulent', 'bekeken', 3, 'het onderzoek naar uw situatie', '2026-11-02'),
      regel(
        '2026-11-16',
        'teamleider',
        'bekeken',
        1,
        'bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud',
        '2026-11-02',
      ),
      regel('2026-11-02', 'automatisch', 'vastgelegd', 1, 'uw melding aan een consulent toewijzen', '2026-11-02'),
    ]);
    // Het koppelen gebeurt in één transactie, met één tijdstip; de volgorde van die twee regels is vrij.
    expect(regels.slice(3)).toHaveLength(2);
    expect(regels.slice(3)).toEqual(
      expect.arrayContaining([
        regel('2026-11-02', 'automatisch', 'vastgelegd', 2, 'vaststellen wie u bent, met uw BSN', null),
        regel('2026-11-02', 'automatisch', 'bekeken', 1, 'vaststellen wie u bent, met uw BSN', null),
      ]),
    );
    // Geen naam, ID, team of tijdstip; het melden en "Mijn zaken" van 2026-11-03 staan er niet.
    expect(JSON.stringify(regels)).not.toMatch(/C-15|TL-1|P-1|M-1|T\d\d:/);
    expect(regels.some((r) => r.datum === '2026-11-03')).toBe(false);
    expect(audit).toEqual([
      {
        actor: P1,
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'raadplegingen',
        objectId: P1,
        doel: 'eigen zaak volgen',
      },
    ]);
  });

  it('GC-071: bij een melding namens ziet de cliënt de raadplegingen van de zaak, de melder niet', async () => {
    // Wat de adapter per persoon vindt: bij Kees is hij cliënt van M-2, bij Marieke is zij melder namens.
    const bijM2 = (rolInZaak: 'cliënt' | 'melder namens'): Auditspoor[] => [
      spoor({
        tijdstip: '2026-11-04T09:00:00Z',
        actortype: 'persoon',
        actor: P2,
        handeling: 'melding indienen',
        doel: 'melden',
        melding: M2,
        rolInZaak,
      }),
      systeem({
        tijdstip: '2026-11-04T09:01:00Z',
        actor: 'verdelen',
        handeling: 'toewijzen',
        doel: 'werk verdelen',
        melding: M2,
        rolInZaak,
      }),
      spoor({ tijdstip: '2026-11-18T08:00:00Z', melding: M2, rolInZaak }),
    ];
    const { bekijken, audit } = bekijkMet({
      [P1]: [...bijM2('cliënt'), koppelen('2026-11-04T09:00:00Z', 'koppelen')],
      [P2]: [...bijM2('melder namens'), koppelen('2026-11-04T09:00:00Z', 'koppelen')],
    });

    const vanKees = await bekijken.bekijk(KEES);
    expect(vanKees.slice(0, 2)).toEqual([
      regel('2026-11-18', 'consulent', 'bekeken', 1, 'het onderzoek naar uw situatie', '2026-11-04'),
      regel('2026-11-04', 'automatisch', 'vastgelegd', 1, 'uw melding aan een consulent toewijzen', '2026-11-04'),
    ]);
    // De laatste twee vallen op hetzelfde moment; hun volgorde is vrij.
    expect(vanKees.slice(2)).toHaveLength(2);
    expect(vanKees.slice(2)).toEqual(
      expect.arrayContaining([
        regel('2026-11-04', 'melder namens', 'vastgelegd', 1, 'een melding namens u doen', '2026-11-04'),
        regel('2026-11-04', 'automatisch', 'vastgelegd', 1, 'vaststellen wie u bent, met uw BSN', null),
      ]),
    );

    expect(await bekijken.bekijk(MARIEKE)).toEqual([
      regel('2026-11-04', 'automatisch', 'vastgelegd', 1, 'vaststellen wie u bent, met uw BSN', null),
    ]);
    expect(JSON.stringify(vanKees)).not.toMatch(/Marieke|Zaal|P-2/);
    expect(audit.map((r) => r.objectId)).toEqual([P1, P2]);
  });

  it('GC-072: een geweigerde poging staat niet in de lijst', async () => {
    const weigering = spoor({ tijdstip: '2026-11-17T09:00:00Z', actor: 'C-20', handeling: 'raadplegen geweigerd' });
    const sporen = [...gc070, weigering];
    const { bekijken, audit } = bekijkMet({ [P1]: sporen });

    const regels = await bekijken.bekijk(KEES);
    expect(regels.some((r) => r.datum === '2026-11-17')).toBe(false);
    expect(regels).toEqual(await bekijkMet({ [P1]: gc070 }).bekijken.bekijk(KEES));
    // De regel `raadplegen geweigerd` blijft staan: de use case schrijft alleen zijn eigen regel erbij.
    expect(sporen).toContain(weigering);
    expect(audit.map((r) => r.handeling)).toEqual(['raadplegen']);
  });

  it('GC-073: het verslag en een document staan in de lijst, ook van vóór het scherm', async () => {
    const op19 = (tijdstip: string, handeling: string, objecttype: string) =>
      spoor({ tijdstip, handeling, objecttype, melding: M1 });
    const { bekijken } = bekijkMet({
      [P1]: [
        ...gc070,
        op19('2026-11-19T08:00:00Z', 'toevoegen', 'document'),
        op19('2026-11-19T09:00:00Z', 'verslag bijwerken', 'verslag'),
        op19('2026-11-19T10:00:00Z', 'verstrekken', 'verslag'),
      ],
    });

    const regels = await bekijken.bekijk(KEES);
    expect(regels[0]).toEqual(
      regel('2026-11-19', 'consulent', 'vastgelegd', 3, 'het onderzoek naar uw situatie', '2026-11-02'),
    );
    expect(regels.slice(1)).toEqual(await bekijkMet({ [P1]: gc070 }).bekijken.bekijk(KEES));
    expect(JSON.stringify(regels)).not.toMatch(/D-1|V-1|offerte|document|verslag/);
  });

  it('GC-074: een back-up van de hele database staat niet als regel in de lijst', async () => {
    const backUp = spoor({
      tijdstip: '2026-11-10T09:00:00Z',
      actortype: 'beheer',
      actor: 'beheer_vlietdorp',
      objecttype: 'database',
      doel: 'back-up naar vlietdorp.dump',
      melding: null,
      rolInZaak: null,
    });
    const { bekijken } = bekijkMet({ [P1]: [...gc070, backUp] });

    const regels = await bekijken.bekijk(KEES);
    expect(regels.some((r) => r.datum === '2026-11-10')).toBe(false);
    expect(regels).toEqual(await bekijkMet({ [P1]: gc070 }).bekijken.bekijk(KEES));
  });
});

// V-I36 (docs/context/inkomen/wacht-op-plan/): de regels van de Wmo en van bijzondere bijstand in één lijst.
describe('R-024 en R-072 van inkomen: meer dan één domein in de lijst', () => {
  const vanInkomen = (deel: Partial<Auditspoor> = {}) =>
    spoor({
      tijdstip: '2027-02-10T09:00:00Z',
      actor: 'IC-1',
      doel: 'bijstand beoordelen',
      objecttype: 'inkomensaanvraag',
      melding: null,
      rolInZaak: null,
      bijstandsaanvraag: { id: 'IA-1', datum: '2027-02-08' },
      ...deel,
    });
  const bron = (domein: Raadplegingenbron['domein'], sporen: readonly Auditspoor[] | undefined): Raadplegingenbron => ({
    domein,
    lees: async () => sporen && { persoon: 'P-1', sporen },
  });

  it('V-I36: door elkaar, de nieuwste dag eerst, met de melding of de aanvraag erbij', async () => {
    const bekijken = new RaadplegingenBekijken(
      bron('wmo', [spoor({ tijdstip: '2027-02-09T09:00:00Z' }), spoor({ tijdstip: '2027-02-24T09:00:00Z' })]),
      bron('inkomen', [vanInkomen()]),
    );
    const regels = await bekijken.bekijk(KEES);
    expect(regels.map((r) => [r.datum, r.rol, r.meldingsdatum, r.bijstandsaanvraagdatum])).toEqual([
      ['2027-02-24', 'consulent', '2026-11-02', undefined],
      ['2027-02-10', 'inkomensconsulent', null, '2027-02-08'],
      ['2027-02-09', 'consulent', '2026-11-02', undefined],
    ]);
    expect(Object.keys(regels[1] ?? {}).sort()).toEqual(
      [...RAADPLEGINGEN_VELDEN, RAADPLEGING_VELD_BIJ_BIJSTAND].sort(),
    );
    expect(JSON.stringify(regels)).not.toMatch(/IA-1|IC-1|P-1|T09/);
  });

  it('V-J26: bij jeugdhulp komen alleen de dag van de aanvraag en de voornaam van het kind erbij', async () => {
    const vanJeugd = {
      ...spoor({
        actor: 'JC-1',
        doel: 'jeugdhulp beoordelen',
        objecttype: 'jeugdaanvraag',
        melding: null,
        rolInZaak: null,
      }),
      jeugdaanvraag: { id: 'JA-1', datum: '2026-11-10', voornaam: 'Kai', jeugdige: 'P-kai' },
    };
    const regels = await new RaadplegingenBekijken(bron('wmo', [spoor({})]), bron('jeugd', [vanJeugd])).bekijk(KEES);
    expect(regels).toHaveLength(2);
    const jeugd = regels.find((r) => r.rol === 'jeugdconsulent');
    expect(jeugd).toMatchObject({ jeugdaanvraagdatum: '2026-11-10', voornaam: 'Kai', meldingsdatum: null });
    expect(Object.keys(jeugd ?? {}).sort()).toEqual(
      [...RAADPLEGINGEN_VELDEN, ...RAADPLEGING_VELDEN_BIJ_JEUGDHULP].sort(),
    );
    expect(JSON.stringify(regels)).not.toMatch(/JA-1|JC-1|P-kai/);
  });

  it('V-I36: wat de inwoner zelf bij zijn aanvraag deed, staat er niet, ook niet als de Wmo hem niet kent', async () => {
    const eigen = vanInkomen({ actor: 'P-1', actortype: 'persoon', doel: 'bijstand zaak volgen' });
    const bekijken = new RaadplegingenBekijken(bron('wmo', undefined), bron('inkomen', [eigen, vanInkomen()]));
    expect(await bekijken.bekijk(KEES)).toHaveLength(1);
  });

  it('V-I36: lukt het lezen van één domein niet, dan is er geen lijst', async () => {
    const stuk: Raadplegingenbron = { domein: 'inkomen', lees: () => Promise.reject(new Error('geen verbinding')) };
    const bekijken = new RaadplegingenBekijken(bron('wmo', [spoor({})]), stuk);
    await expect(bekijken.bekijk(KEES)).rejects.toThrow('geen verbinding');
  });
});
