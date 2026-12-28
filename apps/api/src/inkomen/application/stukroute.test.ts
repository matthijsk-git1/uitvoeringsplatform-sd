import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { InkomensdossierNietTeSluiten, InkomensdossierSluiten } from './dossier-sluiten.js';
import type { GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { StukNaBesluitToevoegen } from './stuk-na-besluit-toevoegen.js';
import { VervolgbesluitVoorbereiden } from './vervolgbesluit-voorbereiden.js';
import { INES, IVO, TERUG, VERLAAGD, Vervolgopstelling } from './vervolgopstelling.testhulp.js';

// R-070 en R-071 Een stuk na de toekenning (docs/context/inkomen/regels.md; V-I34; akkoord van Matthijs op 2026-12-28). Synthetische ID's.

const BEOORDELEN = 'bijstand beoordelen';
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
const RAAD = 'besluit van de Raad';
const past = (reden: InkomensstandPastNiet['reden']) => new InkomensstandPastNiet(reden);
const fout = (reden: InkomensinvoerGeweigerd['reden']) => new InkomensinvoerGeweigerd(reden);

let proef: Vervolgopstelling;
let opslag: GeheugenInkomenswerk;
let inhoud: GeheugenInhoudsopslag;
let stukken: StukNaBesluitToevoegen;
let sluiten: InkomensdossierSluiten;
let besluit: VervolgbesluitVoorbereiden;

const klaarzetten = (instemming?: null) => {
  proef = new Vervolgopstelling(instemming);
  ({ opslag } = proef);
  inhoud = new GeheugenInhoudsopslag();
  let teller = 0;
  stukken = new StukNaBesluitToevoegen(
    opslag,
    inhoud,
    () => proef.nu,
    () => String((teller += 1)),
  );
  sluiten = new InkomensdossierSluiten(opslag, () => proef.nu);
  besluit = new VervolgbesluitVoorbereiden(opslag, () => proef.nu);
};
const perPost = (wie: Inkomensmedewerker = IVO, bestand = PDF) => stukken.voegToe(wie, 'IA-1', RAAD, bestand);
/** Zoals `inkomensdocument-toevoegen.ts` het vastlegt. */
const uitHetPortaal = () =>
  opslag.documenten.push({
    id: `ID-${randomUUID()}`,
    aanvraag: 'IA-1',
    soort: 'bewijs van teruggave',
    mediatype: 'application/pdf',
    grootte: 1,
    sha256: 'a'.repeat(64),
    objectsleutel: 's',
    objectversie: 'v',
    door: 'p-nora',
    herkomst: 'inwoner',
    toegevoegdOp: proef.nu,
  });
const betaald = () => {
  const kenmerk = opslag.betaalopdrachten.at(-1)?.kenmerk ?? '';
  opslag.betaalverloop[kenmerk] = { pogingen: [], systeemstand: 'uitgevoerd', weigerreden: null };
};
const taken = async () => (await proef.vervolgen.inzien(IVO, 'IA-1')).taken;

beforeEach(async () => {
  klaarzetten();
  await proef.besluit();
  proef.nu = '2027-05-10T10:00:00.000Z';
  opslag.audit = [];
});

describe('een stuk per post toevoegen', () => {
  it('V-I34, punt 3: het stuk staat bij de zaak, en is een taak voor de consulent', async () => {
    const na = await perPost();
    expect(na).toMatchObject({
      vervolg: { verschil: 0 },
      feiten: [],
      stukken: [{ id: 'ID-1', soort: RAAD, herkomst: 'medewerker', toegevoegdOp: proef.nu, afgehandeld: null }],
      taken: [{ soort: 'stuk beoordelen', stuk: 'ID-1' }],
    });
    expect(opslag.documenten).toEqual([
      expect.objectContaining({ aanvraag: 'IA-1', door: 'u-ivo', mediatype: 'application/pdf' }),
    ]);
    expect(proef.audit()).toEqual([['u-ivo', 'toevoegen', 'inkomensdocument', 'ID-1', BEOORDELEN]]);

    const [regel] = await new BijstandBehandelen(opslag, inhoud, () => proef.nu).werkvoorraad(IVO);
    expect(regel).toMatchObject({ vervolgNodig: true, wachtOp: 'consulent' });
  });

  it('een bestand dat niet past, gaat niet naar de opslag', async () => {
    const tekst = new TextEncoder().encode('tekst');
    await expect(perPost(IVO, tekst)).rejects.toEqual(fout('alleen PDF, JPEG of PNG'));
    expect([inhoud.objecten.size, opslag.documenten]).toEqual([0, []]);
    expect(proef.audit()).toEqual([['u-ivo', 'toevoegen geweigerd', 'inkomensaanvraag', 'IA-1', BEOORDELEN]]);
  });

  it('alleen de consulent van de aanvraag, ook als ze tijdens het opslaan is herverdeeld', async () => {
    for (const wie of [INES, { ...IVO, id: 'u-isa' }]) {
      await expect(perPost(wie)).rejects.toEqual(new InkomensaanvraagNietGevonden());
    }
    expect(inhoud.objecten.size).toBe(0);
    const bewaar = inhoud.bewaar.bind(inhoud);
    inhoud.bewaar = (...alles) => {
      const [eerste] = opslag.toewijzingen;
      if (eerste) opslag.toewijzingen.push({ ...eerste, nummer: 2, consulent: 'u-isa' });
      return bewaar(...alles);
    };
    await expect(perPost()).rejects.toEqual(new InkomensaanvraagNietGevonden());
    expect(opslag.documenten).toEqual([]);
  });

  it('V-I34, punt 7: niet zonder toekenning', async () => {
    klaarzetten();
    await expect(perPost()).rejects.toEqual(past('geen toekenning'));
    await proef.besluit('nee');
    await expect(perPost()).rejects.toEqual(past('geen toekenning'));
  });

  it('is de database bezet, dan staat dat in de audit', async () => {
    opslag.bezet = true;
    await expect(perPost()).rejects.toBeInstanceOf(MeldingBezet);
    expect(proef.audit()).toEqual([['u-ivo', 'toevoegen bezet', 'inkomensaanvraag', 'IA-1', BEOORDELEN]]);
  });
});

describe('een stuk beoordelen', () => {
  it('V-I34, punt 5: het nieuwe feit uit het stuk maakt de taak klaar', async () => {
    await perPost();
    const bekendOp = VERLAAGD.besluit.datum;
    const feit = { nieuw: VERLAAGD, gezien: 4, vervangt: null, bekendOp, uitStuk: 'ID-1' };
    const na = await proef.vervolgen.legVast(IVO, 'IA-1', feit);
    expect(na.stukken).toMatchObject([{ afgehandeld: { feit: 5, toelichting: null, tijdstip: proef.nu } }]);
    expect(na.taken).toEqual([{ soort: 'teruggave nagaan', feit: 5 }]);
    expect(proef.audit().slice(1)).toEqual([
      ['u-ivo', 'afhandelen', 'inkomensstukafhandeling', 'ID-1', BEOORDELEN],
      ['u-ivo', 'vastleggen', 'inkomensfeit', 'IA-1/5', BEOORDELEN],
    ]);
    // Nog een keer kan niet, en dan komt er ook geen feit bij.
    const nogEens = { ...feit, gezien: 5 };
    await expect(proef.vervolgen.legVast(IVO, 'IA-1', nogEens)).rejects.toEqual(past('stuk al beoordeeld'));
    expect(opslag.feiten['IA-1']).toHaveLength(5);
  });

  it('gaat het vastleggen niet door, dan blijft de taak staan', async () => {
    await perPost();
    const oud = { nieuw: VERLAAGD, gezien: 3, vervangt: null, bekendOp: VERLAAGD.besluit.datum, uitStuk: 'ID-1' };
    await expect(proef.vervolgen.legVast(IVO, 'IA-1', oud)).rejects.toEqual(past('feiten veranderd'));
    expect(await taken()).toEqual([{ soort: 'stuk beoordelen', stuk: 'ID-1' }]);
  });

  it('V-I34, punt 5: zonder nieuw feit zegt de consulent waarom', async () => {
    await perPost();
    const af = (toelichting: string, stuk = 'ID-1') => proef.vervolgen.handelStukAf(IVO, 'IA-1', stuk, toelichting);
    await expect(af(' ')).rejects.toEqual(fout('geen toelichting'));
    await expect(af('x'.repeat(2_001))).rejects.toEqual(fout('toelichting te lang'));
    await expect(af('Synthetisch', 'ID-9')).rejects.toEqual(past('stuk al beoordeeld'));
    const na = await af(' Hetzelfde besluit als in februari. ');
    expect(na.taken).toEqual([]);
    expect(na.stukken).toMatchObject([
      { afgehandeld: { toelichting: 'Hetzelfde besluit als in februari.', feit: null, tijdstip: proef.nu } },
    ]);
    expect(proef.audit().at(-1)).toEqual(['u-ivo', 'afhandelen', 'inkomensstukafhandeling', 'ID-1', BEOORDELEN]);
    expect(JSON.stringify(opslag.audit)).not.toContain('februari');
    await expect(af('Nog een keer')).rejects.toEqual(past('stuk al beoordeeld'));
  });

  it('een stuk van vóór het besluit is geen taak', async () => {
    const [nu] = [proef.nu];
    proef.nu = '2027-02-20T10:00:00.000Z';
    uitHetPortaal();
    proef.nu = nu;
    expect(await taken()).toEqual([]);
    expect((await proef.vervolgen.inzien(IVO, 'IA-1')).stukken).toEqual([]);
  });
});

describe('V-I34, punt 4: een later besluit wacht op het stuk', () => {
  const slaOp = (versie: number, aanbieden = true) =>
    besluit.slaOp(IVO, 'IA-1', {
      volgnummer: 2,
      gezien: versie,
      feit: 6,
      bedrag: centen(22_800),
      motivering: 'Synthetisch',
      aanbieden,
    });
  const lijst = async () => (await proef.besluiten.lijst(INES)).map((b) => b.id);

  beforeEach(async () => {
    betaald();
    await proef.leg(VERLAAGD, 4);
    await proef.leg(TERUG, 5);
  });

  it('er is niets aan te bieden zolang het stuk niet is beoordeeld, en beoordelen kan dan wel', async () => {
    uitHetPortaal();
    const [taak] = await taken();
    if (taak?.soort !== 'stuk beoordelen') throw new Error('geen taak voor het stuk');
    expect((await besluit.inzien(IVO, 'IA-1')).belet).toBe('stuk nog niet beoordeeld');
    await expect(slaOp(0)).rejects.toEqual(past('stuk nog niet beoordeeld'));
    // Een feit afhandelen kan niet zolang er iets terug te vorderen is; een stuk wel, want het besluit wacht erop.
    const na = await proef.vervolgen.handelStukAf(IVO, 'IA-1', taak.stuk, 'Het bankafschrift bij de teruggave');
    expect(na.taken).toEqual([{ soort: 'terugvordering beoordelen', feit: 6 }]);
    expect(await slaOp(0)).toMatchObject({ stand: 'wacht op vaststellen', belet: null });
  });

  it('wat al ter vaststelling lag, is er niet meer tot het stuk is beoordeeld', async () => {
    await slaOp(0);
    expect(await lijst()).toEqual(['IA-1']);
    const { stukken: erbij } = await perPost();
    expect(await lijst()).toEqual([]);
    const gezien = { volgnummer: 2, versie: 1 };
    await expect(proef.besluiten.stelVast(INES, 'IA-1', gezien)).rejects.toEqual(past('onderbouwing veranderd'));
    await proef.vervolgen.handelStukAf(IVO, 'IA-1', erbij[0]?.id ?? '', 'Gaf niets nieuws');
    expect(await lijst()).toEqual(['IA-1']);
    expect(await proef.besluiten.stelVast(INES, 'IA-1', gezien)).toMatchObject({ id: 'IA-1' });
  });
});

describe('V-I34, punten 2, 4 en 6: het dossier', () => {
  const inzien = () => sluiten.inzien(IVO, 'IA-1');

  beforeEach(async () => {
    betaald();
    proef.nu = '2027-04-20T10:00:00.000Z';
    await sluiten.sluit(IVO, 'IA-1');
    proef.nu = '2027-05-10T10:00:00.000Z';
  });

  it('een stuk opent het gesloten dossier, en het sluit pas weer als het stuk is beoordeeld', async () => {
    expect((await inzien()).geslotenOp).toBe('2027-04-20T10:00:00.000Z');
    uitHetPortaal();
    expect(await inzien()).toMatchObject({ geslotenOp: null, openstaand: ['open taak'], bewaring: null });
    await expect(sluiten.sluit(IVO, 'IA-1')).rejects.toEqual(new InkomensdossierNietTeSluiten(['open taak']));

    await proef.vervolgen.handelStukAf(IVO, 'IA-1', opslag.documenten[0]?.id ?? '', 'Gaf niets nieuws');
    // Afhandelen sluit het niet: dat doet de consulent, en een maand later is het een taak.
    expect(await inzien()).toMatchObject({ geslotenOp: null, openstaand: [], sluitenVanaf: '2027-06-10' });
    proef.nu = '2027-05-11T10:00:00.000Z';
    expect((await sluiten.sluit(IVO, 'IA-1')).geslotenOp).toBe(proef.nu);
    expect(opslag.sluitingen).toHaveLength(2);
    expect((await inzien()).geslotenOp).toBe(proef.nu);
  });
});
