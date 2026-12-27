import { beforeEach, describe, expect, it } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Systeemstand, Weigerreden } from '../domain/betaling.js';
import { centen } from '../domain/centen.js';
import type { Besluitkern } from '../domain/inkomensbesluit.js';
import { leesRekeningnummer } from '../domain/rekeningnummer.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BETALING_VELDEN, BijstandBetalen, zetBetalingKlaar } from './bijstand-betalen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { bijstandsaanvraag, GeheugenInkomenswerk, REKENING_VAN_NORA } from './geheugen-inkomenswerk.testhulp.js';
import { GeenInkomensrol, type Inkomensmedewerker } from './inkomensmedewerker.js';

// R-069 Een toekenning klaarzetten en vrijgeven (docs/context/inkomen/regels.md; V-I11). Synthetische ID's, en een rekeningnummer uit de documentatie.

const GEMEENTEN = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', GEMEENTEN);
const NU = '2027-03-01T10:00:00.000Z';
const KENMERK = '0a1b2c3d00004000800000000000000f';
const UUID = '0A1B2C3D-0000-4000-8000-00000000000F';
const TOEKENNING = { soort: 'toekenning', bedrag: centen(19_600) } as Besluitkern;

const wie = (id: string, ...rollen: string[]): Inkomensmedewerker => ({ id, gemeente: VLIETDORP, rollen });
const UDO = wie('u-udo', 'uitkeringsadministrateur');
/** Ines mag van haar rollen ook vrijgeven, maar stelde dit besluit vast (V-I11). */
const INES = wie('u-ines', 'inkomensbesluitvormer', 'uitkeringsadministrateur');
const IVO = wie('u-ivo', 'inkomensconsulent', 'uitkeringsadministrateur');

const OP_HET_SCHERM = {
  kenmerk: KENMERK,
  naam: 'Nora Synthetisch',
  rekeningnummer: 'NL91ABNA0417164300',
  bedrag: 19_600,
  rekening: 1,
  stand: 'klaargezet',
  weigerreden: null,
  pogingen: 0,
  opnieuwVanaf: null,
  uiterlijk: '2027-04-12',
  dringend: false,
  eerderBetaald: false,
  afTeHandelen: false,
  houdtTegen: null,
};

let opslag: GeheugenInkomenswerk;
let betalen: BijstandBetalen;
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);

const zetKlaar = (kern: Besluitkern) =>
  opslag.binnen(VLIETDORP, async (o) => {
    const aanvraag = bijstandsaanvraag('IA-1');
    await o.vergrendelAanvraag('IA-1');
    return zetBetalingKlaar(o, aanvraag, { kern }, { volgnummer: 1, actor: 'u-ines', tijdstip: NU, uuid: UUID });
  });

beforeEach(async () => {
  opslag = new GeheugenInkomenswerk();
  opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1') }];
  opslag.personen['p-nora'] = { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-06-15' };
  const bij = { aanvraag: 'IA-1', volgnummer: 1, tijdstip: NU };
  opslag.aanbiedingen = [
    { ...bij, versie: 1, actor: 'u-ivo', ondertekening: { functie: 'Synthetisch', mandaatbesluit: 'Synthetisch' } },
  ];
  opslag.besluiten = [
    { ...bij, versie: 1, actor: 'u-ines', programmaversie: 'proef', rol: 'inkomensbesluitvormer' } as never,
  ];
  const op = kalenderdatum('2027-03-01');
  opslag.bekendmakingen = [
    { ...bij, actor: 'u-ines', kanaal: 'portaal', bekendgemaaktOp: op, bezwaarTot: kalenderdatum('2027-04-12') },
  ];
  betalen = new BijstandBetalen(opslag, () => NU);
});

describe('klaarzetten', () => {
  it('geeft een toekenning precies één opdracht, met een kopie van bedrag, naam en rekeningnummer', async () => {
    expect(await zetKlaar(TOEKENNING)).toBe(KENMERK);
    expect(opslag.betaalopdrachten).toEqual([
      {
        kenmerk: KENMERK,
        aanvraag: 'IA-1',
        besluit: 1,
        bedrag: 19_600,
        naam: 'Nora Synthetisch',
        rekeningnummer: REKENING_VAN_NORA,
        vervangt: null,
        actor: 'u-ines',
        tijdstip: NU,
      },
    ]);
    await expect(zetKlaar(TOEKENNING)).rejects.toThrow('een tweede betaalopdracht');
  });

  describe('na een herstel is het besluit opnieuw genomen (ADR-0049)', () => {
    const LATER = '2027-03-05T10:00:00.000Z';
    const NIEUW = { volgnummer: 1, actor: 'u-ines', tijdstip: LATER, uuid: '1a1b2c3d-0000-4000-8000-00000000000f' };
    const opnieuw = () =>
      opslag.binnen(VLIETDORP, async (o) => {
        await o.vergrendelAanvraag('IA-1');
        return zetBetalingKlaar(
          o,
          bijstandsaanvraag('IA-1'),
          { kern: { ...TOEKENNING, bedrag: centen(12_000) } as never },
          NIEUW,
        );
      });

    beforeEach(async () => {
      await zetKlaar(TOEKENNING);
      opslag.vrijgaven = [{ kenmerk: KENMERK, rekening: 1, actor: 'u-udo', tijdstip: NU }];
      opslag.bekendmakingen = opslag.bekendmakingen.map((b) => ({ ...b, tijdstip: LATER }));
    });

    it('een opdracht die nooit is aangeboden, geldt niet meer; de nieuwe vraagt een nieuwe vrijgave', async () => {
      await expect(betalen.geefVrij(UDO, KENMERK, 1)).rejects.toEqual(new InkomensstandPastNiet('besluit ontbreekt'));
      expect(await opnieuw()).toBe('1a1b2c3d00004000800000000000000f');
      expect((await betalen.lijst(UDO)).betalingen).toMatchObject([
        { bedrag: 12_000, stand: 'klaargezet', eerderBetaald: false },
      ]);
    });

    it('V-I21: is ze al aangeboden, dan komt er geen tweede', async () => {
      const pogingen = [{ nummer: 1, tijdstip: NU, nietBekend: false }];
      opslag.betaalverloop[KENMERK] = { pogingen, systeemstand: null, weigerreden: null };
      expect(await opnieuw()).toBeNull();
      expect(opslag.betaalopdrachten).toHaveLength(1);
    });
  });

  it('geeft een afwijzing geen opdracht', async () => {
    expect(await zetKlaar({ soort: 'afwijzing', grond: 'draagkracht' } as Besluitkern)).toBeNull();
    expect(opslag.betaalopdrachten).toEqual([]);
  });
});

describe('vrijgeven', () => {
  beforeEach(() => zetKlaar(TOEKENNING));

  it('de uitkeringsadministrateur ziet alleen wat een betaling nodig heeft, met een auditregel per opdracht', async () => {
    const { betalingen: lijst } = await betalen.lijst(UDO);
    expect(lijst).toEqual([OP_HET_SCHERM]);
    expect(Object.keys(lijst[0] ?? {}).sort()).toEqual([...BETALING_VELDEN].sort());
    expect(audit()).toEqual([['u-udo', 'raadplegen', 'inkomensbetaling', KENMERK, 'bijstand betalen']]);
  });

  it('zonder de rol is er geen lijst, en in een andere gemeente is ze leeg', async () => {
    await expect(betalen.lijst(wie('u-ivo', 'inkomensconsulent'))).rejects.toBeInstanceOf(GeenInkomensrol);
    expect((await betalen.lijst({ ...UDO, gemeente: parseGemeente('heuvelstad', GEMEENTEN) })).betalingen).toEqual([]);
  });

  it('een derde persoon geeft vrij, één keer, en de audit noemt geen bedrag of rekening', async () => {
    expect(await betalen.geefVrij(UDO, KENMERK, 1)).toEqual({ ...OP_HET_SCHERM, stand: 'vrijgegeven' });
    expect(opslag.vrijgaven).toEqual([{ kenmerk: KENMERK, rekening: 1, actor: 'u-udo', tijdstip: NU }]);
    await expect(betalen.geefVrij(UDO, KENMERK, 1)).rejects.toEqual(new InkomensstandPastNiet('al vrijgegeven'));
    expect(audit().map((r) => r[1])).toEqual(['vrijgeven', 'vrijgeven geweigerd']);
    expect(JSON.stringify(opslag.audit)).not.toMatch(/19.?600|ABNA|Nora/);
  });

  it('V-I11 wie voorbereidde of vaststelde geeft niet vrij, wat de rollen ook zijn', async () => {
    for (const medewerker of [INES, IVO]) {
      expect((await betalen.lijst(medewerker)).betalingen).toMatchObject([{ houdtTegen: 'eigen zaak' }]);
      await expect(betalen.geefVrij(medewerker, KENMERK, 1)).rejects.toEqual(new InkomensinvoerGeweigerd('eigen zaak'));
      expect(audit().at(-1)).toEqual([
        medewerker.id,
        'vrijgeven geweigerd',
        'inkomensbetaling',
        KENMERK,
        'bijstand betalen',
      ]);
    }
    expect(opslag.vrijgaven).toEqual([]);
  });

  it('een nieuw rekeningnummer laat de vrijgave vervallen; wie het vastlegde, geeft niet vrij', async () => {
    await betalen.geefVrij(UDO, KENMERK, 1);
    const rekeningnummer = leesRekeningnummer('NL20INGB0001234567');
    if (rekeningnummer === null) throw new Error('Synthetisch nummer klopt niet');
    opslag.betaalrekeningen = [{ kenmerk: KENMERK, volgnummer: 2, rekeningnummer, actor: 'u-iris' }];
    expect((await betalen.lijst(UDO)).betalingen).toMatchObject([{ stand: 'klaargezet', rekening: 2, rekeningnummer }]);
    await expect(betalen.geefVrij(UDO, KENMERK, 1)).rejects.toEqual(
      new InkomensstandPastNiet('rekeningnummer veranderd'),
    );
    await expect(betalen.geefVrij(wie('u-iris', 'uitkeringsadministrateur'), KENMERK, 2)).rejects.toEqual(
      new InkomensinvoerGeweigerd('eigen zaak'),
    );
    expect(await betalen.geefVrij(UDO, KENMERK, 2)).toMatchObject({ stand: 'vrijgegeven' });
  });

  it('zonder besluit, na een herstel, is er niets vrij te geven', async () => {
    opslag.bekendmakingen = [];
    await expect(betalen.geefVrij(UDO, KENMERK, 1)).rejects.toEqual(new InkomensstandPastNiet('besluit ontbreekt'));
  });

  it('een kenmerk dat niet bestaat, een andere gemeente en een andere rol geven hetzelfde antwoord', async () => {
    const pogingen: [Inkomensmedewerker, string][] = [
      [UDO, 'f'.repeat(32)],
      [{ ...UDO, gemeente: parseGemeente('heuvelstad', GEMEENTEN) }, KENMERK],
      [wie('u-daan', 'consulent'), KENMERK],
    ];
    for (const [medewerker, kenmerk] of pogingen) {
      await expect(betalen.geefVrij(medewerker, kenmerk, 1)).rejects.toEqual(new InkomensaanvraagNietGevonden());
      expect(audit().at(-1)?.slice(0, 4)).toEqual([medewerker.id, 'vrijgeven geweigerd', 'inkomensbetaling', kenmerk]);
    }
  });
});

describe('na het aanbieden (ADR-0049)', () => {
  /** Poging 1 op woensdag 3 maart; bij navragen kende het financiële systeem de opdracht niet. */
  const nietBekend = { nummer: 1, tijdstip: '2027-03-03T10:00:00.000Z', nietBekend: true };
  let nu: string;
  beforeEach(async () => {
    nu = '2027-03-04T09:00:00.000Z';
    betalen = new BijstandBetalen(opslag, () => nu);
    await zetKlaar(TOEKENNING);
    await betalen.geefVrij(UDO, KENMERK, 1);
    opslag.betaalverloop = { [KENMERK]: { pogingen: [nietBekend], systeemstand: null, weigerreden: null } };
    opslag.audit = [];
  });

  it('V-I9 een mens besluit de opdracht nog één keer aan te bieden, met een auditregel', async () => {
    expect((await betalen.lijst(UDO)).betalingen).toMatchObject([
      { stand: 'onbekend', pogingen: 1, opnieuwVanaf: '2027-03-04' },
    ]);
    const na = await betalen.biedOpnieuwAan(UDO, KENMERK, 1);
    expect(na).toMatchObject({ stand: 'onbekend', pogingen: 1, opnieuwVanaf: null });
    expect(opslag.betaalbeslissingen).toEqual([{ kenmerk: KENMERK, poging: 1, actor: 'u-udo', tijdstip: nu }]);
    await expect(betalen.biedOpnieuwAan(UDO, KENMERK, 1)).rejects.toEqual(
      new InkomensstandPastNiet('niet opnieuw aan te bieden'),
    );
    expect(audit().map((r) => r[1])).toEqual([
      'raadplegen',
      'opnieuw laten aanbieden',
      'opnieuw laten aanbieden geweigerd',
    ]);
  });

  it('niet op de dag van de poging, en niet met het nummer van een andere poging', async () => {
    nu = '2027-03-03T16:00:00.000Z';
    await expect(betalen.biedOpnieuwAan(UDO, KENMERK, 1)).rejects.toEqual(
      new InkomensstandPastNiet('nog te vroeg om opnieuw aan te bieden'),
    );
    nu = '2027-03-04T09:00:00.000Z';
    await expect(betalen.biedOpnieuwAan(UDO, KENMERK, 2)).rejects.toEqual(
      new InkomensstandPastNiet('niet opnieuw aan te bieden'),
    );
    expect(opslag.betaalbeslissingen).toEqual([]);
  });

  it('nooit zolang er niet is nagevraagd, en nooit als het financiële systeem haar kent', async () => {
    const standen = [
      { pogingen: [], systeemstand: null },
      { pogingen: [{ ...nietBekend, nietBekend: false }], systeemstand: null },
      ...(['aangenomen', 'uitgevoerd', 'geweigerd', 'teruggeboekt'] as const).map((systeemstand) => ({
        pogingen: [nietBekend],
        systeemstand,
      })),
    ];
    for (const verloop of standen) {
      opslag.betaalverloop = { [KENMERK]: { ...verloop, weigerreden: null } };
      await expect(betalen.biedOpnieuwAan(UDO, KENMERK, 1)).rejects.toEqual(
        new InkomensstandPastNiet('niet opnieuw aan te bieden'),
      );
    }
  });

  it('wie voorbereidde of vaststelde beslist ook hier niet, en een andere rol ziet niets', async () => {
    for (const medewerker of [INES, IVO]) {
      await expect(betalen.biedOpnieuwAan(medewerker, KENMERK, 1)).rejects.toEqual(
        new InkomensinvoerGeweigerd('eigen zaak'),
      );
    }
    await expect(betalen.biedOpnieuwAan(wie('u-daan', 'consulent'), KENMERK, 1)).rejects.toEqual(
      new InkomensaanvraagNietGevonden(),
    );
  });

  it('wat is uitgevoerd staat niet meer in de lijst; wat is geweigerd wel, met de reden', async () => {
    opslag.betaalverloop = { [KENMERK]: { pogingen: [nietBekend], systeemstand: 'uitgevoerd', weigerreden: null } };
    expect((await betalen.lijst(UDO)).betalingen).toEqual([]);
    opslag.betaalverloop = {
      [KENMERK]: { pogingen: [nietBekend], systeemstand: 'geweigerd', weigerreden: 'rekeningnummer' },
    };
    expect((await betalen.lijst(UDO)).betalingen).toMatchObject([
      { stand: 'geweigerd', weigerreden: 'rekeningnummer' },
    ]);
    nu = '2027-04-05T09:00:00.000Z';
    expect((await betalen.lijst(UDO)).betalingen).toMatchObject([{ dringend: true, uiterlijk: '2027-04-12' }]);
  });
});

describe('V-I29: buiten het systeem betaald (F8)', () => {
  const HANDELING = 'buiten het systeem betaald vastleggen';
  const invoer = { betaaldOp: kalenderdatum('2027-03-05'), toelichting: 'Spoedbetaling via de kas, bon in de map.' };
  const legVast = (medewerker = UDO, anders: Partial<typeof invoer> = {}) =>
    betalen.legBuitenHetSysteemBetaaldVast(medewerker, KENMERK, { ...invoer, ...anders });
  const nu = '2027-03-08T09:00:00.000Z';
  const verloopt = (systeemstand: Systeemstand | null, weigerreden: Weigerreden | null = null) => {
    const pogingen = [{ nummer: 1, tijdstip: '2027-03-03T10:00:00.000Z', nietBekend: false }];
    opslag.betaalverloop = { [KENMERK]: { pogingen, systeemstand, weigerreden } };
  };

  beforeEach(async () => {
    betalen = new BijstandBetalen(opslag, () => nu);
    await zetKlaar(TOEKENNING);
    verloopt('geweigerd', 'anders');
    opslag.audit = [];
  });

  it('de uitkeringsadministrateur legt vast wanneer en hoe er is betaald; daarna staat ze niet meer in de lijst', async () => {
    expect((await betalen.lijst(UDO)).betalingen).toMatchObject([{ stand: 'geweigerd', afTeHandelen: true }]);
    const na = await legVast();
    expect(na).toMatchObject({ stand: 'buiten het systeem betaald', afTeHandelen: false, dringend: false });
    expect(Object.keys(na).sort()).toEqual([...BETALING_VELDEN].sort());
    expect(opslag.betaalafhandelingen).toEqual([{ ...invoer, kenmerk: KENMERK, actor: 'u-udo', tijdstip: nu }]);
    expect((await betalen.lijst(UDO)).betalingen).toEqual([]);
    // De toelichting is vrije tekst over een inwoner: nooit in de audit.
    expect(audit()).toEqual([
      ['u-udo', 'raadplegen', 'inkomensbetaling', KENMERK, 'bijstand betalen'],
      ['u-udo', HANDELING, 'inkomensbetaling', KENMERK, 'bijstand betalen'],
    ]);
    await expect(legVast()).rejects.toEqual(new InkomensstandPastNiet('betaling niet af te handelen'));
    expect(opslag.betaalafhandelingen).toHaveLength(1);
  });

  it('niet door wie bij de toekenning betrokken was, en voor een andere rol bestaat ze niet', async () => {
    for (const medewerker of [INES, IVO]) {
      await expect(legVast(medewerker)).rejects.toEqual(new InkomensinvoerGeweigerd('eigen zaak'));
    }
    await expect(legVast(wie('u-daan', 'consulent'))).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(opslag.betaalafhandelingen).toEqual([]);
    expect(audit().map((r) => r[1])).toEqual(Array(3).fill(`${HANDELING} geweigerd`));
  });

  it('alleen als het financiële systeem haar weigerde en er geen vervangende betaling kan komen', async () => {
    for (const [stand, reden] of [
      [null, null],
      ['aangenomen', null],
      ['uitgevoerd', null],
      ['teruggeboekt', null],
      ['geweigerd', 'rekeningnummer'],
    ] as const) {
      verloopt(stand, reden);
      await expect(legVast()).rejects.toEqual(new InkomensstandPastNiet('betaling niet af te handelen'));
    }
  });

  it('met een toelichting, en een dag tussen het besluit en vandaag', async () => {
    for (const [anders, reden] of [
      [{ toelichting: '  ' }, 'geen toelichting'],
      [{ toelichting: 'x'.repeat(2_001) }, 'toelichting te lang'],
      [{ betaaldOp: kalenderdatum('2027-03-09') }, 'datum in de toekomst'],
      [{ betaaldOp: kalenderdatum('2027-02-28') }, 'betaald vóór het besluit'],
    ] as const) {
      await expect(legVast(UDO, anders)).rejects.toEqual(new InkomensinvoerGeweigerd(reden));
    }
    expect(opslag.betaalafhandelingen).toEqual([]);
  });
});

describe('de aansluiting (F4)', () => {
  it('geeft aantallen en totalen van een maand, zonder naam of kenmerk, met één auditregel', async () => {
    opslag.betaalverlopen = [
      {
        bedrag: centen(19_600),
        vrijgegevenOp: '2027-02-15T10:00:00.000Z',
        pogingen: 1,
        antwoorden: [{ stand: 'uitgevoerd', ontvangenOp: '2027-02-16T10:00:00.000Z' }],
        betaaldOp: null,
      },
    ];
    const NIETS = { aantal: 0, totaal: 0 };
    const EEN = { aantal: 1, totaal: 19_600 };
    expect(await betalen.aansluiting(UDO, kalenderdatum('2027-02-20'))).toEqual({
      maand: '2027-02-01',
      nogBezig: false,
      dagen: [
        { dag: '2027-02-15', vrijgegeven: EEN, aangenomen: NIETS, uitgevoerd: NIETS, teruggeboekt: NIETS },
        { dag: '2027-02-16', vrijgegeven: NIETS, aangenomen: NIETS, uitgevoerd: EEN, teruggeboekt: NIETS },
      ],
      totaal: { vrijgegeven: EEN, aangenomen: NIETS, uitgevoerd: EEN, teruggeboekt: NIETS },
      verschil: [],
      buitenHetSysteem: NIETS,
    });
    expect(audit()).toEqual([['u-udo', 'raadplegen', 'inkomensaansluiting', '2027-02', 'bijstand betalen']]);
  });

  it('gaat zonder maand over deze maand, die nog loopt', async () => {
    expect(await betalen.aansluiting(UDO)).toMatchObject({ maand: '2027-03-01', nogBezig: true, dagen: [] });
  });

  it('vraagt de rol', async () => {
    await expect(betalen.aansluiting(wie('u-ivo', 'inkomensconsulent'))).rejects.toBeInstanceOf(GeenInkomensrol);
    expect(audit()).toEqual([]);
  });
});
