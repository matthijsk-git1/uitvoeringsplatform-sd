import { describe, expect, it } from 'vitest';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../raadplegingen/domain/raadpleging.js';
import { type Bewaarcategorie, bewaringVanZaak, type Vastleggingsspoor } from '../domain/bewaartermijn.js';
import type { Vernietigingsverklaring } from '../domain/vernietigen.js';
import { plaatsOpDeLijst } from '../domain/vernietigingslijst.js';
import type { ZaakVoorBewaring } from './bewaring-afleiden.js';
import {
  type AuditregelVanVernietigen,
  type OordeelMetTijdstip,
  Vernietigen,
  type Vernietigopslag,
  type Vernietigtransacties,
} from './vernietigen.js';

// R-036 Vernietigen en de verklaring. De cases GC-184 tot en met GC-188, GC-190, GC-191, GC-227 en GC-252
// (docs/context/archief/).
// Alle ID's zijn verzonnen.

const vlietdorp = 'vlietdorp' as GemeenteId;
const SYSTEEM = 'uitvoeringsplatform sociaal domein';

const VERSTREKT: Bewaarcategorie = {
  nummer: '8.1.1',
  omschrijving: 'Wmo-voorziening verstrekt',
  bewaartermijnJaren: 15,
  grondslag: 'Wmo 2015 art. 5.3.4',
  resultaat: 'verstrekt',
};

const spoor = (tijdstip: string, handeling: string): Vastleggingsspoor => ({
  tijdstip,
  handeling,
  actortype: 'medewerker',
  objecttype: 'melding',
  doel: 'besluit nemen',
});

interface Zaak {
  team: string;
  zaak: ZaakVoorBewaring;
  objectsleutels: string[];
  personen: string[];
}

/** Een zaak zoals die van Kees in GC-184: bekendgemaakt op 15 februari 2027, daarna niets meer vastgelegd. */
const afgerond = (personen: string[], anders: Partial<Zaak> = {}): Zaak => ({
  team: 'T-1',
  zaak: {
    afhandeling: { status: 'afgerond', bekendgemaaktOp: kalenderdatum('2027-02-15') },
    toegekendTot: kalenderdatum('2028-02-29'),
    sporen: [spoor('2027-01-11T09:00:00+01:00', 'melden'), spoor('2027-02-15T11:00:00+01:00', 'vaststellen')],
  },
  objectsleutels: [],
  personen,
  ...anders,
});

const lopend = (personen: string[]): Zaak => ({
  team: 'T-1',
  zaak: {
    afhandeling: { status: 'in behandeling', bekendgemaaktOp: null },
    toegekendTot: null,
    sporen: [spoor('2041-12-01T09:00:00+01:00', 'melden')],
  },
  objectsleutels: [],
  personen,
});

interface Auditregel {
  handeling: string;
  zaak: string;
}

/**
 * Een opslag in het geheugen. Schrijven zonder lock op de melding is een fout in de use case (ADR-0033), en een
 * tweede verklaring voor dezelfde zaak ook.
 */
class Geheugen implements Vernietigtransacties {
  readonly zaken = new Map<string, Zaak>();
  readonly teamleiders = new Set(['T-1']);
  readonly oordelen: (OordeelMetTijdstip & { zaak: string })[] = [];
  readonly verklaringen: Vernietigingsverklaring[] = [];
  readonly teVernietigen: { zaak: string; objectsleutel: string }[] = [];
  readonly personen = new Set<string>();
  readonly metContactmoment = new Set<string>();
  readonly audit: Auditregel[] = [];
  /** De auditregels zoals de use case ze schrijft; `audit` is er de korte vorm van. */
  readonly regels: AuditregelVanVernietigen[] = [];
  categorieen: Bewaarcategorie[] = [VERSTREKT];
  bezet = new Set<string>();

  voegToe(id: string, zaak: Zaak): void {
    this.zaken.set(id, zaak);
    for (const persoon of zaak.personen) this.personen.add(persoon);
  }

  akkoord(zaak: string, tijdstip: string, laatsteWijziging = '2027-02-15'): void {
    this.oordeel(zaak, tijdstip, { laatsteWijziging: kalenderdatum(laatsteWijziging) });
  }

  oordeel(zaak: string, tijdstip: string, anders: Partial<OordeelMetTijdstip> = {}): void {
    this.oordelen.push({
      zaak,
      volgnummer: this.oordelen.length + 1,
      oordeel: 'akkoord',
      dag: kalenderdatum(datumInNederland(tijdstip)),
      tijdstip,
      door: 'TL-1',
      laatsteWijziging: kalenderdatum('2027-02-15'),
      einddatum: null,
      ...anders,
    });
  }

  async binnen<T>(_gemeente: GemeenteId, werk: (opslag: Vernietigopslag) => Promise<T>): Promise<T> {
    const vergrendeld = new Set<string>();
    const metLock = (zaak: string) => {
      if (!vergrendeld.has(zaak)) throw new Error('Schrijven zonder lock op de melding');
    };
    const opslag: Vernietigopslag = {
      categorieen: async () => this.categorieen,
      kandidaten: async () =>
        [...this.zaken]
          .filter(([, z]) => z.zaak.afhandeling.status === 'afgerond' && z.zaak.afhandeling.bekendgemaaktOp !== null)
          .map(([melding, z]) => ({ melding, bekendgemaaktOp: z.zaak.afhandeling.bekendgemaaktOp as Kalenderdatum })),
      zakenMetAkkoord: async () => {
        const laatste = new Map<string, OordeelMetTijdstip>();
        for (const o of this.oordelen) laatste.set(o.zaak, o);
        return [...laatste]
          .filter(([zaak, o]) => o.oordeel === 'akkoord' && !this.verklaringen.some((v) => v.zaak === zaak))
          .map(([zaak]) => zaak);
      },
      vergrendelMelding: async (id) => {
        if (this.bezet.has(id)) throw new MeldingBezet();
        vergrendeld.add(id);
        const zaak = this.zaken.get(id);
        return zaak && { team: zaak.team };
      },
      heeftVerklaring: async (zaak) => this.verklaringen.some((v) => v.zaak === zaak),
      heeftTeamleider: async (team) => this.teamleiders.has(team),
      zaak: async (melding) => this.zaken.get(melding)?.zaak,
      oordelen: async (melding) => this.oordelen.filter((o) => o.zaak === melding),
      objectsleutels: async (melding) => this.zaken.get(melding)?.objectsleutels ?? [],
      stand: async () => '0039-vernietiger',
      legVerklaringVast: async (verklaring, sleutels) => {
        metLock(verklaring.zaak);
        if (this.verklaringen.some((v) => v.zaak === verklaring.zaak)) throw new Error('Een tweede verklaring');
        this.verklaringen.push(verklaring);
        for (const objectsleutel of sleutels) this.teVernietigen.push({ zaak: verklaring.zaak, objectsleutel });
      },
      verwijderZaak: async (melding) => {
        metLock(melding);
        const zaak = this.zaken.get(melding);
        if (zaak === undefined) throw new Error('De zaak is er niet');
        this.zaken.delete(melding);
        let personen = 0;
        for (const persoon of zaak.personen) {
          const elders = [...this.zaken.values()].some((z) => z.personen.includes(persoon));
          if (elders || this.metContactmoment.has(persoon)) continue;
          this.personen.delete(persoon);
          personen += 1;
        }
        return { personen };
      },
      schrijfAudit: async (regel) => {
        this.regels.push(regel);
        this.audit.push({ handeling: regel.handeling, zaak: regel.zaak });
      },
    };
    return werk(opslag);
  }
}

/** Dinsdag 18 februari 2042: de vroegste dag van de zaken van 2027 (15 februari 2042) is voorbij. */
function opstelling(nu = '2042-02-18T10:00:00+01:00') {
  const geheugen = new Geheugen();
  const klok = { nu };
  const vernietigen = new Vernietigen(geheugen, () => klok.nu, SYSTEEM);
  const voerUit = () => vernietigen.ronde(vlietdorp, { voerUit: true });
  const proef = () => vernietigen.ronde(vlietdorp, { voerUit: false });
  return { geheugen, klok, vernietigen, voerUit, proef };
}

describe('R-036 vernietigen', () => {
  it('GC-186: M-1 met akkoord gaat weg, met één verklaring zonder persoonsgegevens, de objectsleutel en één auditregel', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1'], { objectsleutels: ['sleutel-d1'] }));
    geheugen.voegToe('M-3', lopend(['P-1']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag).toEqual({
      gemeente: 'vlietdorp',
      uitgevoerd: true,
      vernietigd: ['M-1'],
      geweigerd: [],
      bezet: [],
      uitgesteld: 0,
      documenten: 1,
      personen: 0,
    });
    expect([...geheugen.zaken.keys()]).toEqual(['M-3']);
    expect(geheugen.verklaringen).toEqual([
      {
        zaak: 'M-1',
        domein: 'wmo',
        categorie: '8.1.1',
        omschrijving: 'Wmo-voorziening verstrekt',
        bewaartermijnJaren: 15,
        bewaartermijnWeken: null,
        grondslag: 'Wmo 2015 art. 5.3.4',
        laatsteWijziging: '2027-02-15',
        vroegsteDag: '2042-02-15',
        aanleiding: 'termijn verstreken',
        akkoordDoor: 'TL-1',
        akkoordOp: '2042-02-17T09:00:00+01:00',
        vernietigdOp: '2042-02-18T10:00:00+01:00',
        systeem: SYSTEEM,
        versie: '0039-vernietiger',
        wijze: 'verwijderd uit de database en de objectopslag, met alle versies',
        aantalDocumenten: 1,
      },
    ]);
    expect(geheugen.teVernietigen).toEqual([{ zaak: 'M-1', objectsleutel: 'sleutel-d1' }]);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen', zaak: 'M-1' }]);
    // P-1 blijft met M-3: die ziet hij nog in het portaal, M-1 niet meer.
    expect([...geheugen.personen]).toEqual(['P-1']);
    expect(geheugen.zaken.get('M-3')?.personen).toEqual(['P-1']);
  });

  it('GC-184: op de lijst zonder oordeel: niet vernietigd, één auditregel van beheer met de reden, geen verklaring', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));

    const verslag = await voerUit();

    expect(verslag.vernietigd).toEqual([]);
    // De reden staat in de uitvoer van het commando, niet in de audit (R-036).
    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'geen akkoord', zonderTeamleider: false }]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
    expect(geheugen.regels).toEqual([
      {
        handeling: 'vernietigen geweigerd',
        actortype: 'beheer',
        objecttype: 'melding',
        zaak: 'M-1',
        doel: 'bewaartermijn bewaken',
      },
    ]);
    expect(geheugen.verklaringen).toEqual([]);
  });

  it('GC-185: opnieuw versturen op 2042-02-18 na het akkoord: vroegste dag 2057-02-18, `niet aan de beurt`, niets weg', async () => {
    const { geheugen, voerUit } = opstelling('2042-02-19T10:00:00+01:00');
    const zaak = afgerond(['P-1']);
    const sporen = [...zaak.zaak.sporen, spoor('2042-02-18T10:00:00+01:00', 'opnieuw versturen')];
    geheugen.voegToe('M-1', { ...zaak, zaak: { ...zaak.zaak, sporen } });
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(bewaringVanZaak(zaak.zaak.afhandeling, sporen, [VERSTREKT], kalenderdatum('2042-02-19'))).toMatchObject({
      laatsteWijziging: '2042-02-18',
      vroegsteDagVanVernietigen: '2057-02-18',
    });
    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'niet aan de beurt', zonderTeamleider: false }]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen geweigerd', zaak: 'M-1' }]);
    expect(geheugen.verklaringen).toEqual([]);
  });

  it('GC-227: een akkoord terwijl de toekenning nog loopt tot en met 2047-06-30: `toekenning loopt nog`, niets weg', async () => {
    const { geheugen, voerUit } = opstelling('2042-02-18T10:00:00+01:00');
    const zaak = afgerond(['P-1']);
    geheugen.voegToe('M-1', { ...zaak, zaak: { ...zaak.zaak, toegekendTot: kalenderdatum('2047-06-30') } });
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag.vernietigd).toEqual([]);
    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'toekenning loopt nog', zonderTeamleider: false }]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen geweigerd', zaak: 'M-1' }]);
    expect(geheugen.verklaringen).toEqual([]);
  });

  it('GC-252: een akkoord van tijdens de toekenning geeft de dag erna `geen akkoord`; pas een nieuw akkoord telt', async () => {
    const { geheugen, klok, voerUit } = opstelling('2047-07-01T10:00:00+02:00');
    const zaak = afgerond(['P-1']);
    geheugen.voegToe('M-1', { ...zaak, zaak: { ...zaak.zaak, toegekendTot: kalenderdatum('2047-06-30') } });
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const eerste = await voerUit();

    expect(eerste.vernietigd).toEqual([]);
    expect(eerste.geweigerd).toEqual([{ zaak: 'M-1', reden: 'geen akkoord', zonderTeamleider: false }]);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen geweigerd', zaak: 'M-1' }]);
    const { afhandeling, sporen, toegekendTot } = geheugen.zaken.get('M-1')?.zaak ?? zaak.zaak;
    const dag = kalenderdatum('2047-07-01');
    const bewaring = bewaringVanZaak(afhandeling, sporen, [VERSTREKT], dag);
    expect(plaatsOpDeLijst(bewaring, toegekendTot, geheugen.oordelen, dag)).toMatchObject({
      stand: 'wacht op controle',
    });

    geheugen.akkoord('M-1', '2047-07-01T11:00:00+02:00');
    klok.nu = '2047-07-01T12:00:00+02:00';

    expect((await voerUit()).vernietigd).toHaveLength(1);
    expect(geheugen.zaken.has('M-1')).toBe(false);
  });

  it('een vastlegging na het akkoord op dezelfde dag laat het akkoord ook vervallen (GC-185)', async () => {
    const { geheugen, voerUit } = opstelling();
    const zaak = afgerond(['P-1']);
    geheugen.voegToe('M-1', {
      ...zaak,
      zaak: { ...zaak.zaak, sporen: [...zaak.zaak.sporen, spoor('2042-02-17T14:00:00+01:00', 'document toevoegen')] },
    });
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'niet aan de beurt', zonderTeamleider: false }]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
  });

  it('een akkoord van morgen op de klok van het commando telt niet: de klok van nu beslist', async () => {
    const { geheugen, voerUit } = opstelling('2042-02-16T10:00:00+01:00');
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag.vernietigd).toEqual([]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
  });

  it('op de vroegste dag zelf gaat er niets weg, ook niet met een akkoord (2042-02-15)', async () => {
    const { geheugen, voerUit } = opstelling('2042-02-15T23:30:00+01:00');
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.akkoord('M-1', '2042-02-14T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag.vernietigd).toEqual([]);
    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'niet aan de beurt', zonderTeamleider: false }]);
    expect(geheugen.zaken.has('M-1')).toBe(true);
  });

  it('een lopende zaak en een zaak waarvan de termijn nog loopt: overgeslagen, zonder auditregel', async () => {
    const { geheugen, voerUit } = opstelling('2030-01-10T10:00:00+01:00');
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.voegToe('M-3', lopend(['P-1']));

    const verslag = await voerUit();

    expect(verslag).toMatchObject({ vernietigd: [], geweigerd: [], bezet: [] });
    expect(geheugen.audit).toEqual([]);
    expect(geheugen.zaken.size).toBe(2);
  });

  it('uitgezonderd: overgeslagen, zonder auditregel', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.oordeel('M-1', '2042-02-17T09:00:00+01:00', {
      oordeel: 'uitzondering',
      einddatum: kalenderdatum('2043-02-17'),
    });

    const verslag = await voerUit();

    expect(verslag).toMatchObject({ vernietigd: [], geweigerd: [] });
    expect(geheugen.audit).toEqual([]);
  });

  it('een zaak van een team zonder teamleider: geweigerd, en het verslag zegt dat niemand haar kan beoordelen', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1'], { team: 'T-9' }));

    const verslag = await voerUit();

    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'geen akkoord', zonderTeamleider: true }]);
  });

  it('GC-187: de persoon gaat mee met zijn laatste zaak; wie nog een melding heeft, blijft', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.voegToe('M-2', afgerond(['P-2']));
    geheugen.voegToe('M-3', lopend(['P-1']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');
    geheugen.akkoord('M-2', '2042-02-17T09:05:00+01:00');

    const verslag = await voerUit();

    expect(verslag.vernietigd).toEqual(['M-1', 'M-2']);
    expect(verslag.personen).toBe(1);
    expect([...geheugen.personen]).toEqual(['P-1']);
    expect([...geheugen.zaken.keys()]).toEqual(['M-3']);
  });

  it('een persoon met een contactmoment blijft (GC-187)', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-2', afgerond(['P-2']));
    geheugen.metContactmoment.add('P-2');
    geheugen.akkoord('M-2', '2042-02-17T09:00:00+01:00');

    const verslag = await voerUit();

    expect(verslag).toMatchObject({ vernietigd: ['M-2'], personen: 0 });
    expect([...geheugen.personen]).toEqual(['P-2']);
  });

  it('GC-191: een tweede run na de eerste doet niets: één verklaring en één auditregel `vernietigen`', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    await voerUit();
    const tweede = await voerUit();

    expect(tweede).toMatchObject({ vernietigd: [], geweigerd: [], bezet: [] });
    expect(geheugen.verklaringen).toHaveLength(1);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen', zaak: 'M-1' }]);
  });

  it('GC-188: de auditregels over M-1 blijven; er komt precies één regel `vernietigen` van `beheer` bij', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    await voerUit();

    // Het commando kan geen auditregel veranderen of verwijderen: de poort heeft daar geen methode voor, en in de
    // database heeft de rol vernietiger dat recht niet (vernietigen.integratie.test.ts, GC-186 en GC-188).
    expect(geheugen.regels).toEqual([
      {
        handeling: 'vernietigen',
        actortype: 'beheer',
        objecttype: 'melding',
        zaak: 'M-1',
        doel: 'bewaartermijn bewaken',
      },
    ]);
  });

  it('GC-190: het commando voor Vlietdorp vernietigt M-1 en laat M-9 in Heuvelstad ongemoeid', async () => {
    const vlietdorpGeheugen = new Geheugen();
    const heuvelstadGeheugen = new Geheugen();
    vlietdorpGeheugen.voegToe('M-1', afgerond(['P-1'], { objectsleutels: ['sleutel-d1'] }));
    vlietdorpGeheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');
    heuvelstadGeheugen.voegToe('M-9', afgerond(['P-3'], { objectsleutels: ['sleutel-d9'] }));
    heuvelstadGeheugen.akkoord('M-9', '2042-02-17T09:00:00+01:00');
    const gevraagd: GemeenteId[] = [];
    const perGemeente: Vernietigtransacties = {
      binnen: (gemeente, werk) => {
        gevraagd.push(gemeente);
        return (gemeente === vlietdorp ? vlietdorpGeheugen : heuvelstadGeheugen).binnen(gemeente, werk);
      },
    };

    const verslag = await new Vernietigen(perGemeente, () => '2042-02-18T10:00:00+01:00', SYSTEEM).ronde(vlietdorp, {
      voerUit: true,
    });

    expect(verslag.vernietigd).toEqual(['M-1']);
    expect(new Set(gevraagd)).toEqual(new Set([vlietdorp]));
    expect([...heuvelstadGeheugen.zaken.keys()]).toEqual(['M-9']);
    expect(heuvelstadGeheugen.zaken.get('M-9')?.objectsleutels).toEqual(['sleutel-d9']);
    expect(heuvelstadGeheugen.audit).toEqual([]);
    expect(heuvelstadGeheugen.verklaringen).toEqual([]);
    expect(heuvelstadGeheugen.teVernietigen).toEqual([]);
  });

  it('een zaak die even bezet is: niets weg, een auditregel `vernietigen bezet`, en de andere zaken gaan door', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.voegToe('M-2', afgerond(['P-2']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');
    geheugen.akkoord('M-2', '2042-02-17T09:05:00+01:00');
    geheugen.bezet.add('M-1');

    const verslag = await voerUit();

    expect(verslag).toMatchObject({ vernietigd: ['M-2'], bezet: ['M-1'] });
    expect(geheugen.zaken.has('M-1')).toBe(true);
    expect(geheugen.audit).toEqual([
      { handeling: 'vernietigen bezet', zaak: 'M-1' },
      { handeling: 'vernietigen', zaak: 'M-2' },
    ]);
  });

  it('zonder categorieën in het selectiebesluit gaat er niets weg', async () => {
    const { geheugen, voerUit } = opstelling();
    geheugen.categorieen = [];
    geheugen.voegToe('M-1', afgerond(['P-1']));

    const verslag = await voerUit();

    expect(verslag).toMatchObject({ vernietigd: [], geweigerd: [] });
    expect(geheugen.zaken.has('M-1')).toBe(true);
  });
});

describe('R-036 alleen de genoemde zaken', () => {
  it('een genoemde zaak gaat weg; een andere met akkoord blijft, zonder auditregel', async () => {
    const { geheugen, vernietigen } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.voegToe('M-2', afgerond(['P-2']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');
    geheugen.akkoord('M-2', '2042-02-17T09:05:00+01:00');

    const verslag = await vernietigen.ronde(vlietdorp, { voerUit: true, zaken: ['M-2', 'M-2'] });

    expect(verslag.vernietigd).toEqual(['M-2']);
    expect([...geheugen.zaken.keys()]).toEqual(['M-1']);
    expect(geheugen.audit).toEqual([{ handeling: 'vernietigen', zaak: 'M-2' }]);
  });

  it('een zaak noemen maakt haar niet eerder aan de beurt: zonder akkoord geweigerd, lopend overgeslagen', async () => {
    const { geheugen, vernietigen } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1']));
    geheugen.voegToe('M-3', lopend(['P-1']));

    const verslag = await vernietigen.ronde(vlietdorp, { voerUit: true, zaken: ['M-1', 'M-3', 'M-bestaat-niet'] });

    expect(verslag.vernietigd).toEqual([]);
    expect(verslag.geweigerd).toEqual([{ zaak: 'M-1', reden: 'geen akkoord', zonderTeamleider: false }]);
    expect(geheugen.zaken.size).toBe(2);
  });
});

describe('R-036 een grens per run (dreigingsmodel VN-D1)', () => {
  it('boven de grens blijft de rest liggen, en het verslag zegt hoeveel; een volgende run gaat verder', async () => {
    const { geheugen, vernietigen } = opstelling();
    for (const n of [1, 2, 3]) {
      geheugen.voegToe(`M-${n}`, afgerond([`P-${n}`]));
      geheugen.akkoord(`M-${n}`, '2042-02-17T09:00:00+01:00');
    }

    const eerste = await vernietigen.ronde(vlietdorp, { voerUit: true, hoogstens: 2 });
    const tweede = await vernietigen.ronde(vlietdorp, { voerUit: true, hoogstens: 2 });

    expect(eerste).toMatchObject({ vernietigd: ['M-1', 'M-2'], uitgesteld: 1 });
    expect(tweede).toMatchObject({ vernietigd: ['M-3'], uitgesteld: 0 });
    expect(geheugen.zaken.size).toBe(0);
  });
});

describe('R-036 de zaken met een akkoord eerst', () => {
  it('zaken zonder akkoord vóór de grens houden een zaak met akkoord niet tegen', async () => {
    const { geheugen, vernietigen } = opstelling();
    for (const n of [1, 2, 3]) geheugen.voegToe(`M-${n}`, afgerond([`P-${n}`]));
    geheugen.voegToe('M-4', afgerond(['P-4']));
    geheugen.akkoord('M-4', '2042-02-17T09:00:00+01:00');

    const eerste = await vernietigen.ronde(vlietdorp, { voerUit: true, hoogstens: 2 });

    expect(eerste).toMatchObject({ vernietigd: ['M-4'], uitgesteld: 2 });
    expect(eerste.geweigerd.map((g) => g.zaak)).toEqual(['M-1']);
    expect(geheugen.zaken.has('M-4')).toBe(false);
  });
});

describe('R-036 zonder `voerUit` verandert er niets', () => {
  it('toont wat een echte run zou doen, en schrijft per bekeken zaak alleen `raadplegen`', async () => {
    const { geheugen, proef } = opstelling();
    geheugen.voegToe('M-1', afgerond(['P-1'], { objectsleutels: ['sleutel-d1'] }));
    geheugen.voegToe('M-2', afgerond(['P-2']));
    geheugen.akkoord('M-1', '2042-02-17T09:00:00+01:00');

    const verslag = await proef();

    expect(verslag).toEqual({
      gemeente: 'vlietdorp',
      uitgevoerd: false,
      vernietigd: ['M-1'],
      geweigerd: [{ zaak: 'M-2', reden: 'geen akkoord', zonderTeamleider: false }],
      bezet: [],
      uitgesteld: 0,
      documenten: 1,
      personen: 0,
    });
    expect(geheugen.zaken.size).toBe(2);
    expect(geheugen.verklaringen).toEqual([]);
    expect(geheugen.teVernietigen).toEqual([]);
    expect([...geheugen.personen].sort()).toEqual(['P-1', 'P-2']);
    expect(geheugen.audit).toEqual([
      { handeling: 'raadplegen', zaak: 'M-1' },
      { handeling: 'raadplegen', zaak: 'M-2' },
    ]);
  });
});
