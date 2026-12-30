import { beforeEach, describe, expect, it } from 'vitest';
import { type Vernietigingsverklaring, WIJZE } from '../../archief/domain/vernietigen.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Inkomenscategorie } from '../domain/bewaring.js';
import type { Inkomensoordeel } from '../domain/vernietigingslijst.js';
import {
  InkomensdossiersVernietigen,
  type InkomensVernietigopslag,
  type InkomensVernietigtransacties,
} from './vernietigen.js';
import type { GeslotenZaak } from './vernietigingslijstopslag.js';

// R-073 Dossiers bijzondere bijstand vernietigen (docs/context/inkomen/regels.md; ADR-0041, aanvulling 2026-12-27; V-I32). Synthetische ID's.

const VLIETDORP = 'vlietdorp' as GemeenteId;
const SYSTEEM = 'proef';
const GESLOTEN = '2027-03-22T10:00:00.000Z';
const AKKOORD_OP = '2037-03-23T10:00:00.000Z';
const NU = '2037-03-24T10:00:00.000Z';
const categorie = { omschrijving: 'Synthetisch', grondslag: 'Synthetisch' };
const CATEGORIEEN: readonly Inkomenscategorie[] = [
  { ...categorie, nummer: '8.1', resultaat: 'verstrekt', termijn: { jaren: 10 } },
  { ...categorie, nummer: '8.4.1', resultaat: 'afgebroken', termijn: { weken: 6 } },
];
const dossier = (id: string, over: Partial<GeslotenZaak> = {}): GeslotenZaak => ({
  id,
  zaaknummer: `2027-${id}`,
  geslotenOp: GESLOTEN,
  eersteBesluit: 'toekenning',
  teruggevorderd: false,
  bezwaarTot: kalenderdatum('2027-04-05'),
  ...over,
});

type Auditregel = Parameters<InkomensVernietigopslag['schrijfAudit']>[0];

/** Een opslag in het geheugen. Toetsen of vastleggen zonder lock op het dossier is een fout in de use case, en verwijderen zonder verklaring ook. */
class Geheugen implements InkomensVernietigtransacties {
  dossiers: GeslotenZaak[] = [];
  open = new Set<string>();
  oordelen: (Inkomensoordeel & { readonly aanvraag: string })[] = [];
  teamleiders = new Set(['inkomen']);
  bezet = new Set<string>();
  verklaringen: Vernietigingsverklaring[] = [];
  objecten: string[] = [];
  audit: Auditregel[] = [];

  geefAkkoord(aanvraag: string): void {
    const volgnummer = this.oordelen.length + 1;
    const dag = kalenderdatum('2037-03-23');
    this.oordelen.push({ aanvraag, volgnummer, oordeel: 'akkoord', dag, geslotenOp: GESLOTEN, einddatum: null });
  }
  regels = () => this.audit.map((r) => [r.handeling, r.objectId]);

  async binnen<T>(_gemeente: GemeenteId, werk: (opslag: InkomensVernietigopslag) => Promise<T>): Promise<T> {
    const vast = new Set<string>();
    const eis = (id: string) => {
      if (!vast.has(id)) throw new Error(`geen lock op ${id}`);
    };
    const gesloten = () => this.dossiers.filter((d) => !this.open.has(d.id));
    return werk({
      bewaarcategorieen: async () => CATEGORIEEN,
      geslotenZaken: async () => gesloten(),
      geslotenZaak: async (id) => {
        eis(id);
        return gesloten().find((d) => d.id === id);
      },
      vernietigingsoordelen: async (aanvragen) =>
        new Map(aanvragen.map((a) => [a, this.oordelen.filter((o) => o.aanvraag === a)])),
      dossiersMetAkkoord: async () =>
        this.dossiers.map((d) => d.id).filter((id) => this.oordelen.some((o) => o.aanvraag === id)),
      vergrendelDossier: async (id) => {
        if (this.bezet.has(id)) throw new MeldingBezet();
        vast.add(id);
        return this.dossiers.some((d) => d.id === id) ? { team: 'inkomen' } : undefined;
      },
      heeftTeamleider: async (team) => this.teamleiders.has(team),
      akkoordgever: async () => ({ door: 'u-tessa', tijdstip: AKKOORD_OP }),
      objectsleutels: async (id) => [`${id}-a`, `${id}-b`],
      stand: async () => '0114-proef',
      legVerklaringVast: async (verklaring, sleutels) => {
        eis(verklaring.zaak);
        this.verklaringen.push(verklaring);
        this.objecten.push(...sleutels);
      },
      verwijderDossier: async (id) => {
        if (!this.verklaringen.some((v) => v.zaak === id)) throw new Error('eerst de verklaring');
        this.dossiers = this.dossiers.filter((d) => d.id !== id);
        return { personen: 1 };
      },
      schrijfAudit: async (regel) => void this.audit.push(regel),
    });
  }
}

let opslag: Geheugen;
let vernietigen: InkomensdossiersVernietigen;
beforeEach(() => {
  opslag = new Geheugen();
  opslag.dossiers = [dossier('IA-1')];
  vernietigen = new InkomensdossiersVernietigen(opslag, () => NU, SYSTEEM);
});

describe('een dossier vernietigen (R-073)', () => {
  it('V-I32, punt 1: met een akkoord gaat het weg, met een verklaring en een auditregel met het eigen doel', async () => {
    opslag.geefAkkoord('IA-1');
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true })).toEqual({
      gemeente: VLIETDORP,
      uitgevoerd: true,
      vernietigd: ['IA-1'],
      geweigerd: [],
      bezet: [],
      uitgesteld: 0,
      documenten: 2,
      personen: 1,
    });
    expect(opslag.dossiers).toEqual([]);
    expect(opslag.objecten).toEqual(['IA-1-a', 'IA-1-b']);
    expect(opslag.verklaringen).toEqual([
      {
        zaak: 'IA-1',
        domein: 'inkomen',
        categorie: '8.1',
        omschrijving: 'Synthetisch',
        bewaartermijnJaren: 10,
        bewaartermijnWeken: null,
        grondslag: 'Synthetisch',
        laatsteWijziging: '2027-03-22',
        vroegsteDag: '2037-03-22',
        aanleiding: 'termijn verstreken',
        akkoordDoor: 'u-tessa',
        akkoordOp: AKKOORD_OP,
        vernietigdOp: NU,
        systeem: SYSTEEM,
        versie: '0114-proef',
        wijze: WIJZE,
        aantalDocumenten: 2,
      },
    ]);
    expect(opslag.audit).toEqual([
      {
        handeling: 'vernietigen',
        actortype: 'beheer',
        objecttype: 'inkomensaanvraag',
        objectId: 'IA-1',
        doel: 'bewaartermijn inkomen bewaken',
      },
    ]);
  });

  it('een afgebroken aanvraag heeft een termijn in weken', async () => {
    opslag.dossiers = [dossier('IA-1', { eersteBesluit: 'niet behandelen' })];
    opslag.geefAkkoord('IA-1');
    await vernietigen.ronde(VLIETDORP, { voerUit: true });
    expect(opslag.verklaringen).toMatchObject([
      { categorie: '8.4.1', bewaartermijnJaren: null, bewaartermijnWeken: 6 },
    ]);
  });

  it('V-I32, punt 2: als proef verandert er niets, en staat er een auditregel dat er gekeken is', async () => {
    opslag.geefAkkoord('IA-1');
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: false })).toMatchObject({
      uitgevoerd: false,
      vernietigd: ['IA-1'],
      documenten: 2,
      personen: 0,
    });
    expect(opslag.dossiers).toHaveLength(1);
    expect([opslag.verklaringen, opslag.objecten]).toEqual([[], []]);
    expect(opslag.regels()).toEqual([['raadplegen', 'IA-1']]);
  });

  it('V-I32, punt 3: zonder akkoord weigert het, en zegt het als het team geen teamleider heeft', async () => {
    const zonderTeamleider = (is: boolean) => ({
      vernietigd: [],
      geweigerd: [{ zaak: 'IA-1', reden: 'geen akkoord', zonderTeamleider: is }],
    });
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true })).toMatchObject(zonderTeamleider(false));
    opslag.teamleiders.clear();
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true })).toMatchObject(zonderTeamleider(true));
    expect(opslag.dossiers).toHaveLength(1);
    expect(opslag.regels()).toEqual([
      ['vernietigen geweigerd', 'IA-1'],
      ['vernietigen geweigerd', 'IA-1'],
    ]);
  });

  it('V-I32, punt 4: ging het na het akkoord open, of is er teruggevorderd, dan blijft het staan', async () => {
    opslag.dossiers = [dossier('IA-1'), dossier('IA-2', { teruggevorderd: true })];
    opslag.open.add('IA-1');
    opslag.geefAkkoord('IA-1');
    opslag.geefAkkoord('IA-2');
    const { vernietigd, geweigerd } = await vernietigen.ronde(VLIETDORP, { voerUit: true });
    expect(vernietigd).toEqual([]);
    expect(geweigerd.map((g) => [g.zaak, g.reden, g.zonderTeamleider])).toEqual([
      ['IA-1', 'niet aan de beurt', false],
      ['IA-2', 'terugvordering', false],
    ]);
    expect(opslag.verklaringen).toEqual([]);
  });

  it('een dossier dat bezet is, gaat mee met een volgende run; de rest gaat door', async () => {
    opslag.dossiers = [dossier('IA-1'), dossier('IA-2')];
    opslag.geefAkkoord('IA-1');
    opslag.geefAkkoord('IA-2');
    opslag.bezet.add('IA-1');
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true })).toMatchObject({
      vernietigd: ['IA-2'],
      bezet: ['IA-1'],
    });
    expect(opslag.regels()).toEqual([
      ['vernietigen bezet', 'IA-1'],
      ['vernietigen', 'IA-2'],
    ]);
  });

  it('met zaken alleen die, en een nummer van een ander domein doet niets', async () => {
    opslag.dossiers = [dossier('IA-1'), dossier('IA-2')];
    opslag.geefAkkoord('IA-1');
    opslag.geefAkkoord('IA-2');
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true, zaken: ['M-1', 'IA-2'] })).toMatchObject({
      vernietigd: ['IA-2'],
      geweigerd: [],
    });
    expect(opslag.dossiers.map((d) => d.id)).toEqual(['IA-1']);
    expect(opslag.regels()).toEqual([['vernietigen', 'IA-2']]);
  });

  it('een dossier waarvan de termijn loopt, komt niet aan de beurt en geeft geen auditregel', async () => {
    opslag.dossiers = [dossier('IA-1', { geslotenOp: '2036-01-01T10:00:00.000Z' })];
    expect(await vernietigen.ronde(VLIETDORP, { voerUit: true })).toMatchObject({ vernietigd: [], geweigerd: [] });
    expect(opslag.audit).toEqual([]);
  });
});
