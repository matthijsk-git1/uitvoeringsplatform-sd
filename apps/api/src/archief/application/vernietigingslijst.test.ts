import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import { GeenTeamleider } from '../../wmo-melding/application/teamwerkvoorraad-bekijken.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../raadplegingen/domain/raadpleging.js';
import type { Teamrol } from '../../wmo-melding/domain/team.js';
import type { Bewaarcategorie, Vastleggingsspoor } from '../domain/bewaartermijn.js';
import type { Vernietigingsoordeel } from '../domain/vernietigingslijst.js';
import type { ZaakVoorBewaring } from './bewaring-afleiden.js';
import {
  type NieuwOordeel,
  OngeldigeUitzondering,
  OordeelNietMogelijk,
  UITGEZONDERDE_ZAAK_VELDEN,
  VERNIETIGINGSLIJST_VELDEN,
  VernietigingOordelen,
  VernietigingslijstBekijken,
  type Vernietigingslijstopslag,
  type Vernietigingslijsttransacties,
} from './vernietigingslijst.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

// R-035 De vernietigingslijst en de controle. De cases GC-175, GC-180 tot en met GC-183, GC-185,
// GC-267 en GC-268 (docs/context/archief/). Alle ID's zijn verzonnen.

const vlietdorp = 'vlietdorp' as GemeenteId;
const TARA: Medewerker = { id: 'TL-1', gemeente: vlietdorp, rollen: ['teamleider'] };
const ANDERE_TEAMLEIDER: Medewerker = { id: 'TL-2', gemeente: vlietdorp, rollen: ['teamleider'] };
const FATIMA: Medewerker = { id: 'C-1', gemeente: vlietdorp, rollen: ['consulent'] };

const VERSTREKT: Bewaarcategorie = {
  nummer: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijnJaren: 15,
  grondslag: 'Wmo 2015 art. 5.3.4',
  resultaat: 'verstrekt',
};

const spoor = (tijdstip: string, handeling: string, doel = 'besluit nemen'): Vastleggingsspoor => ({
  tijdstip,
  handeling,
  actortype: 'medewerker',
  objecttype: 'melding',
  doel,
});

interface Zaak {
  team: string;
  zaak: ZaakVoorBewaring;
}

/** De zaak van Kees zoals in GC-180: bekendgemaakt op 15 februari 2027, daarna niets meer vastgelegd. */
const m1 = (team = 'T-1'): Zaak => ({
  team,
  zaak: {
    afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2027-02-15') },
    toegekendTot: kalenderdatum('2028-02-29'),
    sporen: [spoor('2027-01-11T09:00:00+01:00', 'melden'), spoor('2027-02-15T11:00:00+01:00', 'vaststellen')],
  },
});

/** Een opslag in het geheugen. Een oordeel zonder lock op de melding is een fout in de use case (ADR-0033). */
class Geheugen implements Vernietigingslijsttransacties {
  readonly zaken = new Map<string, Zaak>();
  readonly leden: { team: string; medewerker: string; rol: Teamrol }[] = [
    { team: 'T-1', medewerker: 'TL-1', rol: 'teamleider' },
    { team: 'T-2', medewerker: 'TL-2', rol: 'teamleider' },
    { team: 'T-1', medewerker: 'C-1', rol: 'consulent' },
  ];
  readonly oordelen: (NieuwOordeel & { volgnummer: number })[] = [];
  readonly audit: AuditRegel[] = [];
  categorieen: Bewaarcategorie[] = [VERSTREKT];
  zakenGelezen = 0;
  /** Hoe vaak de lijst zaken ophaalde. */
  keren = 0;
  bezet = false;
  readonly namen: Record<string, string> = { 'TL-1': 'Tara Synthetisch' };

  async binnen<T>(_gemeente: GemeenteId, werk: (opslag: Vernietigingslijstopslag) => Promise<T>): Promise<T> {
    const vergrendeld = new Set<string>();
    const opslag: Vernietigingslijstopslag = {
      teamsAlsTeamleider: async (medewerker) =>
        this.leden.filter((l) => l.medewerker === medewerker && l.rol === 'teamleider').map((l) => l.team),
      kandidaten: async (teams) =>
        [...this.zaken]
          .filter(([, z]) => teams.includes(z.team) && z.zaak.afhandeling.bekendgemaaktOp !== null)
          .map(([melding, z]) => ({
            melding,
            zaaknummer: zaaknummerBij(melding),
            bekendgemaaktOp: z.zaak.afhandeling.bekendgemaaktOp!,
          })),
      categorieen: async () => this.categorieen,
      vergrendelMelding: async (id) => {
        if (this.bezet) throw new MeldingBezet();
        vergrendeld.add(id);
        const zaak = this.zaken.get(id);
        return zaak && { team: zaak.team, zaaknummer: zaaknummerBij(id) };
      },
      teamrollenVan: async (team, medewerker) =>
        this.leden.filter((l) => l.team === team && l.medewerker === medewerker).map((l) => l.rol),
      zaken: async (meldingen) => {
        this.zakenGelezen += meldingen.length;
        this.keren += 1;
        return new Map(meldingen.flatMap((m) => (this.zaken.has(m) ? [[m, this.zaken.get(m)!.zaak]] : [])));
      },
      oordelen: async (meldingen) =>
        new Map(
          meldingen.map((m) => [
            m,
            this.oordelen
              .filter((o) => o.zaak === m)
              .map((o): Vernietigingsoordeel => ({
                volgnummer: o.volgnummer,
                oordeel: o.oordeel,
                dag: kalenderdatum(datumInNederland(o.tijdstip)),
                door: o.door,
                laatsteWijziging: o.laatsteWijziging,
                einddatum: o.einddatum,
              })),
          ]),
        ),
      uitzonderingen: async (volgnummers) =>
        new Map(
          this.oordelen.flatMap((o) =>
            volgnummers.includes(o.volgnummer) && o.reden !== null
              ? [[o.volgnummer, { reden: o.reden, door: this.namen[o.door] ?? null }] as const]
              : [],
          ),
        ),
      voegOordeelToe: async (oordeel) => {
        if (!vergrendeld.has(oordeel.zaak)) throw new Error('Een oordeel zonder lock op de melding');
        this.oordelen.push({ ...oordeel, volgnummer: this.oordelen.length + 1 });
      },
      schrijfAudit: async (regel) => {
        this.audit.push(regel);
      },
    };
    return werk(opslag);
  }
}

function opstelling(nu = '2042-02-17T09:00:00+01:00') {
  const geheugen = new Geheugen();
  geheugen.zaken.set('M-1', m1());
  const klok = { nu };
  const lijst = new VernietigingslijstBekijken(geheugen, () => kalenderdatum(datumInNederland(klok.nu)));
  const oordelen = new VernietigingOordelen(geheugen, () => klok.nu);
  return { geheugen, klok, lijst, oordelen };
}

const M1_OP_DE_LIJST = {
  zaak: 'M-1',
  zaaknummer: '2027-000001',
  categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
  grondslag: 'Wmo 2015 art. 5.3.4',
  laatsteWijziging: '2027-02-15',
  vroegsteDagVanVernietigen: '2042-02-15',
  toegekendTot: '2028-02-29',
  stand: 'wacht op controle',
};

describe('R-035 de vernietigingslijst bekijken', () => {
  it('GC-180: met peildatum 2042-02-15 staat M-1 niet op de lijst, met 2042-02-16 wel, met `wacht op controle`', async () => {
    const { geheugen, lijst } = opstelling();

    expect((await lijst.voor(TARA, kalenderdatum('2042-02-15'))).zaken).toEqual([]);
    // Niemand zet M-1 op de lijst: er is geen auditregel en geen oordeel voor het ontstaan van de lijst.
    expect(geheugen.audit).toEqual([]);
    expect(geheugen.oordelen).toEqual([]);
    const { peildatum, zaken } = await lijst.voor(TARA, kalenderdatum('2042-02-16'));
    expect(peildatum).toBe('2042-02-16');
    expect(zaken.map((z) => [z.zaak, z.stand])).toEqual([['M-1', 'wacht op controle']]);
    expect(zaken).toEqual([M1_OP_DE_LIJST]);
  });

  it('GC-181: Tara ziet M-1 met vaste velden zonder inhoud en één auditregel `raadplegen`; de teamleider van T-2 niets', async () => {
    const { geheugen, lijst } = opstelling();

    const { zaken } = await lijst.voor(TARA);

    expect(zaken).toEqual([
      {
        zaak: 'M-1',
        zaaknummer: '2027-000001',
        categorie: { nummer: '8.1.1', omschrijving: 'Wmo-voorziening verstrekt' },
        grondslag: 'Wmo 2015 art. 5.3.4',
        laatsteWijziging: '2027-02-15',
        vroegsteDagVanVernietigen: '2042-02-15',
        toegekendTot: '2028-02-29',
        stand: 'wacht op controle',
      },
    ]);
    // Alleen de vaste velden: geen naam, geen BSN en geen tekst uit de zaak (ADR-0024 P6).
    for (const regel of zaken) expect(Object.keys(regel).sort()).toEqual([...VERNIETIGINGSLIJST_VELDEN].sort());
    expect(geheugen.audit).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'bewaartermijn bewaken',
      },
    ]);

    expect(geheugen.leden).toContainEqual({ team: 'T-2', medewerker: ANDERE_TEAMLEIDER.id, rol: 'teamleider' });
    expect((await lijst.voor(ANDERE_TEAMLEIDER)).zaken).toEqual([]);
    expect(geheugen.audit).toHaveLength(1);
  });

  it('GC-175: laatste wijziging 2028-02-29: vroegste dag 2043-03-01, op de lijst met peildatum 2043-03-02 en niet eerder', async () => {
    const { geheugen, lijst } = opstelling();
    geheugen.zaken.set('M-2', {
      team: 'T-1',
      zaak: {
        afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2028-02-29') },
        toegekendTot: null,
        sporen: [spoor('2028-02-29T11:00:00+01:00', 'vaststellen')],
      },
    });
    const m2Op = async (peildatum: string) =>
      (await lijst.voor(TARA, kalenderdatum(peildatum))).zaken.filter((z) => z.zaak === 'M-2');

    expect(await m2Op('2043-03-01')).toEqual([]);
    expect(await m2Op('2043-03-02')).toEqual([
      {
        ...M1_OP_DE_LIJST,
        zaak: 'M-2',
        zaaknummer: '2027-000002',
        laatsteWijziging: '2028-02-29',
        vroegsteDagVanVernietigen: '2043-03-01',
        toegekendTot: null,
      },
    ]);
  });

  it('een melding die nog loopt, staat er ook vijftien jaar later niet op (GC-176)', async () => {
    const { geheugen, lijst } = opstelling();
    geheugen.zaken.set('M-3', {
      team: 'T-1',
      zaak: {
        afhandeling: { status: 'in behandeling', bekendgemaaktOp: null },
        toegekendTot: null,
        sporen: [spoor('2027-02-01T09:00:00+01:00', 'verstrekken')],
      },
    });

    const { zaken } = await lijst.voor(TARA, kalenderdatum('2043-06-01'));

    expect(zaken.map((z) => z.zaak)).toEqual(['M-1']);
  });

  it('GC-226: een toekenning tot en met 2047-06-30 houdt M-1 van de lijst; op 2047-07-01 staat ze erop, met die datum', async () => {
    const { geheugen, klok, lijst, oordelen } = opstelling('2042-02-17T09:00:00+01:00');
    const zaak = m1();
    geheugen.zaken.set('M-1', { ...zaak, zaak: { ...zaak.zaak, toegekendTot: kalenderdatum('2047-06-30') } });

    // 1. Voorbij de vroegste dag, en de toekenning loopt nog.
    expect((await lijst.voor(TARA)).zaken).toEqual([]);
    expect(geheugen.audit).toEqual([]);
    // 2.
    await expect(oordelen.geefAkkoord(TARA, 'M-1')).rejects.toMatchObject({ reden: 'niet op de lijst' });
    expect(geheugen.oordelen).toEqual([]);
    expect(geheugen.audit.map((r) => r.handeling)).toEqual(['akkoord op vernietigen geweigerd']);
    // 3.
    klok.nu = '2047-06-30T12:00:00+02:00';
    expect((await lijst.voor(TARA)).zaken).toEqual([]);
    klok.nu = '2047-07-01T12:00:00+02:00';
    expect((await lijst.voor(TARA)).zaken).toEqual([
      { ...M1_OP_DE_LIJST, vroegsteDagVanVernietigen: '2042-02-15', toegekendTot: '2047-06-30' },
    ]);
  });

  it('zonder de rol teamleider: geweigerd zonder auditregel (403)', async () => {
    const { geheugen, lijst } = opstelling();

    await expect(lijst.voor(FATIMA)).rejects.toBeInstanceOf(GeenTeamleider);
    expect(geheugen.audit).toEqual([]);
  });

  it('wat het langst aan de beurt is staat bovenaan; een zaak die niet aan de beurt kan zijn, wordt niet gelezen', async () => {
    const { geheugen, lijst } = opstelling();
    geheugen.zaken.set('M-0', {
      team: 'T-1',
      zaak: {
        afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2026-12-01') },
        toegekendTot: null,
        sporen: [spoor('2026-12-01T10:00:00+01:00', 'vaststellen')],
      },
    });
    geheugen.zaken.set('M-9', {
      team: 'T-1',
      zaak: {
        afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2030-06-03') },
        toegekendTot: null,
        sporen: [spoor('2030-06-03T10:00:00+02:00', 'vaststellen')],
      },
    });

    const { zaken } = await lijst.voor(TARA);

    expect(zaken.map((z) => z.zaak)).toEqual(['M-0', 'M-1']);
    expect(geheugen.zakenGelezen).toBe(2);
  });

  it('AUD-089: duizenden zaken kosten een handvol opdrachten aan de database, en geen opdracht per zaak', async () => {
    const { geheugen, lijst } = opstelling();
    geheugen.zaken.clear();
    for (let n = 1; n <= 1200; n += 1) geheugen.zaken.set(`M-${n}`, m1());

    const { zaken } = await lijst.voor(TARA);

    expect(zaken).toHaveLength(1200);
    expect(geheugen.audit.map((regel) => regel.objectId).sort()).toEqual([...geheugen.zaken.keys()].sort());
    expect(geheugen.keren).toBe(3);
  });

  it('een gemeente zonder categorie heeft een lege lijst (ST4)', async () => {
    const { geheugen, lijst } = opstelling();
    geheugen.categorieen = [];

    expect((await lijst.voor(TARA)).zaken).toEqual([]);
  });
});

describe('R-035 akkoord geven', () => {
  it('Tara geeft akkoord: een oordeel met de laatste wijziging van dat moment, een auditregel, en de stand akkoord', async () => {
    const { geheugen, lijst, oordelen } = opstelling();

    expect(await oordelen.geefAkkoord(TARA, 'M-1')).toEqual({ ...M1_OP_DE_LIJST, stand: 'akkoord' });

    expect(geheugen.oordelen).toEqual([
      {
        volgnummer: 1,
        zaak: 'M-1',
        oordeel: 'akkoord',
        reden: null,
        einddatum: null,
        door: 'TL-1',
        tijdstip: '2042-02-17T09:00:00+01:00',
        laatsteWijziging: '2027-02-15',
      },
    ]);
    expect(geheugen.audit.map((r) => `${r.actor} ${r.handeling} ${r.objecttype} ${r.objectId} ${r.doel}`)).toEqual([
      'TL-1 akkoord op vernietigen melding M-1 bewaartermijn bewaken',
    ]);
    expect((await lijst.voor(TARA)).zaken).toEqual([{ ...M1_OP_DE_LIJST, stand: 'akkoord' }]);
  });

  it('een tweede akkoord op dezelfde zaak: 409 al akkoord, met een auditregel en zonder tweede oordeel', async () => {
    const { geheugen, oordelen } = opstelling();
    await oordelen.geefAkkoord(TARA, 'M-1');

    await expect(oordelen.geefAkkoord(TARA, 'M-1')).rejects.toMatchObject({ reden: 'al akkoord' });

    expect(geheugen.oordelen).toHaveLength(1);
    expect(geheugen.audit.at(-1)?.handeling).toBe('akkoord op vernietigen geweigerd');
  });

  it('een zaak die nog niet aan de beurt is: 409 niet op de lijst, met een auditregel', async () => {
    const { geheugen, oordelen } = opstelling('2042-02-15T12:00:00+01:00');

    await expect(oordelen.geefAkkoord(TARA, 'M-1')).rejects.toBeInstanceOf(OordeelNietMogelijk);
    await expect(oordelen.geefAkkoord(TARA, 'M-1')).rejects.toMatchObject({ reden: 'niet op de lijst' });

    expect(geheugen.oordelen).toEqual([]);
    expect(geheugen.audit.map((r) => r.handeling)).toEqual([
      'akkoord op vernietigen geweigerd',
      'akkoord op vernietigen geweigerd',
    ]);
  });

  it('wie geen teamleider van het team is, of een zaak die niet bestaat: 404 met een auditregel', async () => {
    const { geheugen, oordelen } = opstelling();

    await expect(oordelen.geefAkkoord(ANDERE_TEAMLEIDER, 'M-1')).rejects.toBeInstanceOf(MeldingNietGevonden);
    await expect(oordelen.geefAkkoord(TARA, 'M-bestaat-niet')).rejects.toBeInstanceOf(MeldingNietGevonden);

    expect(geheugen.oordelen).toEqual([]);
    expect(geheugen.audit.map((r) => `${r.actor} ${r.handeling} ${r.objectId}`)).toEqual([
      'TL-2 akkoord op vernietigen geweigerd M-1',
      'TL-1 akkoord op vernietigen geweigerd M-bestaat-niet',
    ]);
  });

  it('zonder de rol teamleider: 403 zonder auditregel', async () => {
    const { geheugen, oordelen } = opstelling();

    await expect(oordelen.geefAkkoord(FATIMA, 'M-1')).rejects.toBeInstanceOf(GeenTeamleider);
    await expect(oordelen.zonderUit(FATIMA, 'M-1', {})).rejects.toBeInstanceOf(GeenTeamleider);
    expect(geheugen.audit).toEqual([]);
  });

  it('na een nieuwe vastlegging op 2042-02-18 is het akkoord vervallen en staat M-1 niet meer op de lijst (GC-185)', async () => {
    const { geheugen, klok, lijst, oordelen } = opstelling();
    await oordelen.geefAkkoord(TARA, 'M-1');
    const zaak = geheugen.zaken.get('M-1')!;
    geheugen.zaken.set('M-1', {
      ...zaak,
      zaak: { ...zaak.zaak, sporen: [...zaak.zaak.sporen, spoor('2042-02-18T10:00:00+01:00', 'opnieuw versturen')] },
    });
    klok.nu = '2042-02-19T09:00:00+01:00';

    expect((await lijst.voor(TARA)).zaken).toEqual([]);
    // Vijftien jaar later staat ze er weer, zonder akkoord: laatste wijziging 2042-02-18, vroegste dag 2057-02-18.
    expect((await lijst.voor(TARA, kalenderdatum('2057-02-19'))).zaken).toEqual([
      {
        ...M1_OP_DE_LIJST,
        laatsteWijziging: '2042-02-18',
        vroegsteDagVanVernietigen: '2057-02-18',
        stand: 'wacht op controle',
      },
    ]);
  });

  it('het akkoord zelf is geen vastlegging: de zaak blijft op de lijst met dezelfde vroegste dag', async () => {
    const { geheugen, klok, lijst, oordelen } = opstelling();
    await oordelen.geefAkkoord(TARA, 'M-1');
    // Zoals de database de auditregel van het akkoord bij de zaak teruggeeft.
    const zaak = geheugen.zaken.get('M-1')!;
    geheugen.zaken.set('M-1', {
      ...zaak,
      zaak: {
        ...zaak.zaak,
        sporen: [
          ...zaak.zaak.sporen,
          spoor('2042-02-17T09:00:00+01:00', 'akkoord op vernietigen', 'bewaartermijn bewaken'),
        ],
      },
    });
    klok.nu = '2042-02-18T09:00:00+01:00';

    expect((await lijst.voor(TARA)).zaken).toEqual([{ ...M1_OP_DE_LIJST, stand: 'akkoord' }]);
  });

  it('de melding is bezet: een auditregel in een eigen transactie, en de fout gaat door (ADR-0033)', async () => {
    const { geheugen, oordelen } = opstelling();
    geheugen.bezet = true;

    await expect(oordelen.geefAkkoord(TARA, 'M-1')).rejects.toBeInstanceOf(MeldingBezet);

    expect(geheugen.audit.map((r) => r.handeling)).toEqual(['akkoord op vernietigen bezet']);
  });
});

describe('R-035 uitzonderen', () => {
  it('zonder reden, zonder einddatum en met de einddatum 2042-02-14: alle drie geweigerd, elk met een auditregel (GC-182)', async () => {
    const { geheugen, lijst, oordelen } = opstelling();

    await expect(oordelen.zonderUit(TARA, 'M-1', { einddatum: kalenderdatum('2043-02-16') })).rejects.toMatchObject({
      reden: 'reden ontbreekt',
    });
    await expect(oordelen.zonderUit(TARA, 'M-1', { reden: 'Synthetische reden' })).rejects.toMatchObject({
      reden: 'einddatum ontbreekt',
    });
    const metVerleden = oordelen.zonderUit(TARA, 'M-1', {
      reden: 'Synthetische reden',
      einddatum: kalenderdatum('2042-02-14'),
    });
    await expect(metVerleden).rejects.toBeInstanceOf(OngeldigeUitzondering);
    await expect(metVerleden).rejects.toMatchObject({ reden: 'einddatum niet in de toekomst' });

    expect(geheugen.audit.map((r) => r.handeling)).toEqual(Array(3).fill('uitzonderen van vernietigen geweigerd'));
    // M-1 staat nog op de lijst, zonder oordeel.
    expect(geheugen.oordelen).toEqual([]);
    expect((await lijst.voor(TARA)).zaken).toEqual([M1_OP_DE_LIJST]);
  });

  it('GC-183: M-1 uitgezonderd op 2042-02-17 tot en met 2043-02-16: niet op de lijst op 2043-02-16, wel op 2043-02-17', async () => {
    const { geheugen, lijst, oordelen } = opstelling();

    await oordelen.zonderUit(TARA, 'M-1', { reden: ' Synthetische reden ', einddatum: kalenderdatum('2043-02-16') });

    expect(geheugen.oordelen).toMatchObject([
      { oordeel: 'uitzondering', reden: 'Synthetische reden', einddatum: '2043-02-16', laatsteWijziging: '2027-02-15' },
    ]);
    expect(geheugen.audit.map((r) => r.handeling)).toEqual(['uitzonderen van vernietigen']);
    expect((await lijst.voor(TARA, kalenderdatum('2043-02-16'))).zaken).toEqual([]);
    expect((await lijst.voor(TARA, kalenderdatum('2043-02-17'))).zaken).toEqual([M1_OP_DE_LIJST]);
  });

  it('de laatste wijziging van M-1 is na het uitzonderen nog 2027-02-15 (GC-183)', async () => {
    const { lijst, oordelen } = opstelling();
    await oordelen.zonderUit(TARA, 'M-1', { reden: 'Synthetische reden', einddatum: kalenderdatum('2043-02-16') });

    const [regel] = (await lijst.voor(TARA, kalenderdatum('2043-02-17'))).zaken;

    expect(regel?.laatsteWijziging).toBe('2027-02-15');
  });

  it('uitzonderen mag ook na een akkoord: het laatste oordeel telt', async () => {
    const { lijst, oordelen } = opstelling();
    await oordelen.geefAkkoord(TARA, 'M-1');

    await oordelen.zonderUit(TARA, 'M-1', { reden: 'Synthetische reden', einddatum: kalenderdatum('2042-03-01') });

    expect((await lijst.voor(TARA)).zaken).toEqual([]);
  });

  it('een zaak die al is uitgezonderd, staat niet op de lijst: 409 met een auditregel', async () => {
    const { geheugen, oordelen } = opstelling();
    const invoer = { reden: 'Synthetische reden', einddatum: kalenderdatum('2043-02-16') };
    await oordelen.zonderUit(TARA, 'M-1', invoer);

    await expect(oordelen.zonderUit(TARA, 'M-1', invoer)).rejects.toMatchObject({ reden: 'niet op de lijst' });

    expect(geheugen.oordelen).toHaveLength(1);
    expect(geheugen.audit.at(-1)?.handeling).toBe('uitzonderen van vernietigen geweigerd');
  });
});

describe('R-035 de uitgezonderde zaken', () => {
  const EERST = { reden: 'Er loopt een klacht', einddatum: kalenderdatum('2042-06-30') };
  const GELDT_NIET = { reden: 'uitzondering geldt niet meer' };

  /** M-1 is op 2042-02-17 uitgezonderd tot en met 2042-06-30; het is nu 2042-03-03. */
  async function uitgezonderd() {
    const proef = opstelling();
    await proef.oordelen.zonderUit(TARA, 'M-1', EERST);
    proef.geheugen.audit.length = 0;
    proef.klok.nu = '2042-03-03T09:00:00+01:00';
    return proef;
  }

  it('GC-267: wat, tot wanneer, waarom en door wie, met één auditregel; alleen voor het eigen team en zolang de uitzondering geldt', async () => {
    const { geheugen, lijst, oordelen } = await uitgezonderd();

    expect((await lijst.voor(TARA)).zaken).toEqual([]);
    const { peildatum, zaken } = await lijst.uitgezonderd(TARA);

    expect(peildatum).toBe('2042-03-03');
    expect(zaken).toEqual([
      {
        zaak: 'M-1',
        zaaknummer: '2027-000001',
        laatsteWijziging: '2027-02-15',
        uitgezonderdTotEnMet: '2042-06-30',
        reden: 'Er loopt een klacht',
        door: 'Tara Synthetisch',
        vastgelegdOp: '2042-02-17',
        uitzondering: 1,
      },
    ]);
    for (const zaak of zaken) expect(Object.keys(zaak).sort()).toEqual([...UITGEZONDERDE_ZAAK_VELDEN].sort());
    expect(geheugen.audit).toEqual([
      {
        actor: 'TL-1',
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: 'M-1',
        doel: 'bewaartermijn bewaken',
      },
    ]);

    // De teamleider van een ander team en een consulent zien niets, zonder auditregel.
    geheugen.audit.length = 0;
    expect((await lijst.uitgezonderd(ANDERE_TEAMLEIDER)).zaken).toEqual([]);
    await expect(lijst.uitgezonderd(FATIMA)).rejects.toBeInstanceOf(GeenTeamleider);
    expect(geheugen.audit).toEqual([]);

    // Tot en met de einddatum in het overzicht, de dag erna weer op de lijst.
    const opDag = async (dag: string) => [
      (await lijst.uitgezonderd(TARA, kalenderdatum(dag))).zaken.map((z) => z.zaak),
      (await lijst.voor(TARA, kalenderdatum(dag))).zaken.map((z) => z.zaak),
    ];
    expect(await opDag('2042-02-16')).toEqual([[], ['M-1']]);
    expect(await opDag('2042-06-30')).toEqual([['M-1'], []]);
    expect(await opDag('2042-07-01')).toEqual([[], ['M-1']]);

    // Na een vastlegging begint de termijn opnieuw: niet op de lijst en niet in het overzicht.
    const zaak = geheugen.zaken.get('M-1')!;
    geheugen.zaken.set('M-1', {
      ...zaak,
      zaak: { ...zaak.zaak, sporen: [...zaak.zaak.sporen, spoor('2042-03-02T10:00:00+01:00', 'opnieuw versturen')] },
    });
    expect(await opDag('2042-03-03')).toEqual([[], []]);
    await expect(oordelen.zonderUit(TARA, 'M-1', { ...EERST, vervangt: 1 })).rejects.toMatchObject(GELDT_NIET);
  });

  it('zonder naam van de medewerker blijft `door` leeg; wat het eerst terugkomt, staat eerst', async () => {
    const { geheugen, lijst, oordelen } = await uitgezonderd();
    geheugen.zaken.set('M-2', m1());
    delete geheugen.namen['TL-1'];
    await oordelen.zonderUit(TARA, 'M-2', { reden: 'Synthetisch', einddatum: kalenderdatum('2042-04-30') });

    expect((await lijst.uitgezonderd(TARA)).zaken.map((z) => [z.zaak, z.door])).toEqual([
      ['M-2', null],
      ['M-1', null],
    ]);
  });

  it('leest alleen de zaken met een geldende uitzondering, niet elke zaak voorbij de termijn', async () => {
    const { geheugen, lijst } = await uitgezonderd();
    for (let n = 2; n <= 1200; n += 1) geheugen.zaken.set(`M-${n}`, m1());
    geheugen.zakenGelezen = 0;

    expect((await lijst.uitgezonderd(TARA)).zaken).toHaveLength(1);
    expect(geheugen.zakenGelezen).toBe(1);
  });

  it('GC-268: een andere einddatum is een nieuw oordeel met een eigen reden; anders geweigerd, zonder nieuw oordeel', async () => {
    const { geheugen, klok, lijst, oordelen } = await uitgezonderd();
    const wijzig = (invoer: object, wie = TARA) => oordelen.zonderUit(wie, 'M-1', { ...EERST, vervangt: 1, ...invoer });

    // Zonder reden, met een dag die niet na vandaag ligt, of door een teamleider van een ander team: geen nieuw oordeel.
    await expect(wijzig({ reden: ' ' })).rejects.toMatchObject({ reden: 'reden ontbreekt' });
    await expect(wijzig({ einddatum: kalenderdatum('2042-03-03') })).rejects.toMatchObject({
      reden: 'einddatum niet in de toekomst',
    });
    await expect(wijzig({}, ANDERE_TEAMLEIDER)).rejects.toBeInstanceOf(MeldingNietGevonden);
    expect(geheugen.oordelen).toHaveLength(1);
    expect(geheugen.audit.map((r) => `${r.actor} ${r.handeling}`)).toEqual([
      'TL-1 uitzonderen van vernietigen geweigerd',
      'TL-1 uitzonderen van vernietigen geweigerd',
      'TL-2 uitzonderen van vernietigen geweigerd',
    ]);

    geheugen.audit.length = 0;
    await wijzig({ reden: ' De klacht is bijna klaar ', einddatum: kalenderdatum('2042-04-30') });

    expect(geheugen.oordelen.map((o) => [o.oordeel, o.reden, o.einddatum, o.laatsteWijziging])).toEqual([
      ['uitzondering', 'Er loopt een klacht', '2042-06-30', '2027-02-15'],
      ['uitzondering', 'De klacht is bijna klaar', '2042-04-30', '2027-02-15'],
    ]);
    expect(geheugen.audit.map((r) => r.handeling)).toEqual(['uitzonderen van vernietigen']);
    expect((await lijst.uitgezonderd(TARA)).zaken).toMatchObject([
      {
        uitgezonderdTotEnMet: '2042-04-30',
        reden: 'De klacht is bijna klaar',
        vastgelegdOp: '2042-03-03',
        uitzondering: 2,
      },
    ]);

    // Een wijziging van wat intussen is vervangen of voorbij is, gaat niet door, met een auditregel.
    geheugen.audit.length = 0;
    await expect(wijzig({})).rejects.toMatchObject({ reden: 'uitzondering geldt niet meer' });
    klok.nu = '2042-05-01T09:00:00+02:00';
    await expect(wijzig({ vervangt: 2 })).rejects.toMatchObject({ reden: 'uitzondering geldt niet meer' });
    expect(geheugen.oordelen).toHaveLength(2);
    expect(geheugen.audit.map((r) => r.handeling)).toEqual(Array(2).fill('uitzonderen van vernietigen geweigerd'));

    // De dag na de nieuwe einddatum staat M-1 weer op de lijst, zonder akkoord.
    expect((await lijst.uitgezonderd(TARA)).zaken).toEqual([]);
    expect((await lijst.voor(TARA)).zaken).toEqual([{ ...M1_OP_DE_LIJST, stand: 'wacht op controle' }]);
  });
});
