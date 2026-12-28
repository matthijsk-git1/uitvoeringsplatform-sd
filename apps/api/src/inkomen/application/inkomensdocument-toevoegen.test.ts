import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { MAX_DOCUMENT_BYTES } from '../../documentinhoud/domain/inhoud.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { alsBrpPersoon } from '../../personen/adapters/gesimuleerde-brp.js';
import { TESTINWONERS } from '../../personen/adapters/testinwoners.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { centen } from '../domain/centen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { InkomensdocumentToevoegen, InkomensdocumentGeweigerd } from './inkomensdocument-toevoegen.js';
import { BijstandAanvragen } from './bijstand-aanvragen.js';
import { EigenBijstandsaanvragen } from './eigen-bijstandsaanvragen.js';
import { GeheugenInkomensopslag } from './geheugen-inkomensopslag.testhulp.js';

// R-060 Het besluit van de Raad voor Rechtsbijstand bij de eigen aanvraag (docs/context/inkomen/regels.md; V-I25): met de aanvraag mee of later.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const inwoner = (account: 'karolien' | 'karel', rollen: readonly string[] = ['inwoner']): Inwoner => ({
  id: `sub-${account}`,
  gemeente: VLIETDORP,
  rollen,
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');
const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch besluit');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1]);
const RAAD = 'besluit van de Raad';
const SLEUTEL = '6f8b7f0a-0000-4000-8000-000000000009';

let nu: string;
let opslag: GeheugenInkomensopslag;
let inhoud: GeheugenInhoudsopslag;
let besluiten: InkomensdocumentToevoegen;
let aanvragen: BijstandAanvragen;
let aanvraag: string;

beforeEach(async () => {
  let teller = 0;
  const nieuwId = () => String((teller += 1));
  nu = '2027-02-08T09:15:00.000Z';
  opslag = new GeheugenInkomensopslag();
  inhoud = new GeheugenInhoudsopslag();
  const brp = { bevraag: async () => alsBrpPersoon(TESTINWONERS.karolien) };
  aanvragen = new BijstandAanvragen(opslag, brp, () => nu, nieuwId);
  besluiten = new InkomensdocumentToevoegen(opslag, inhoud, () => nu, nieuwId);
  aanvraag = await vraagAan(KAROLIEN);
  opslag.audit = [];
});

const vraagAan = async (wie: Inwoner) =>
  (
    await aanvragen.vraagAan(wie, {
      leefvorm: 'alleen',
      inkomensmaand: kalenderdatum('2027-01-01'),
      maandinkomen: centen(144_805),
      getoondeGrens: centen(826_500),
      vermogen: null,
      rekeningnummer: 'NL91ABNA0417164300',
      instemmingPortaal: true,
    })
  ).id;
const audit = () => opslag.audit.map(({ regel: r }) => [r.handeling, r.objecttype, r.objectId, r.doel]);

describe('het besluit van de Raad toevoegen', () => {
  it('V-I25: later toevoegen kan, en daarna staat het bij de aanvraag', async () => {
    nu = '2027-03-01T10:00:00.000Z';
    const ontvangen = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF);
    expect(ontvangen).toEqual({ id: expect.any(String), soort: 'besluit van de Raad', toegevoegdOp: nu });
    expect(opslag.documenten).toEqual([
      expect.objectContaining({
        id: ontvangen.id,
        aanvraag,
        mediatype: 'application/pdf',
        grootte: PDF.byteLength,
        herkomst: 'inwoner',
        door: opslag.personen[0]?.id,
      }),
    ]);
    expect(audit()).toEqual([['toevoegen', 'inkomensdocument', ontvangen.id, 'bijstand aanvragen']]);
    expect((await new EigenBijstandsaanvragen(opslag, () => nu).inzien(KAROLIEN, aanvraag)).documenten).toEqual([
      ontvangen,
    ]);
  });

  it('R-063: een ander stuk kan alleen als de gemeente erom vroeg, en staat dan bij wat er nog nodig is', async () => {
    const stuur = () => besluiten.voegToe(KAROLIEN, aanvraag, 'bewijs van inkomen', PDF);
    await expect(stuur()).rejects.toEqual(new InkomensdocumentGeweigerd('stuk niet gevraagd'));
    expect(inhoud.objecten.size).toBe(0);

    opslag.aanvulverzoeken.set(aanvraag, {
      stukken: [RAAD, 'bewijs van inkomen'],
      gevraagdOp: kalenderdatum('2027-02-10'),
      tijdstip: '2027-02-10T09:00:00.000Z',
      uiterlijk: kalenderdatum('2027-02-24'),
    });
    nu = '2027-02-15T10:00:00.000Z';
    expect((await stuur()).soort).toBe('bewijs van inkomen');
    const zaken = new EigenBijstandsaanvragen(opslag, () => nu);
    expect(await zaken.inzien(KAROLIEN, aanvraag)).toMatchObject({
      beslissing: { staatStil: true },
      aanvulling: {
        uiterlijk: '2027-02-24',
        stukken: [
          { soort: RAAD, ontvangenOp: null },
          { soort: 'bewijs van inkomen', ontvangenOp: '2027-02-15', uitleg: expect.stringContaining('januari 2027') },
        ],
      },
    });
    expect((await zaken.bekijk(KAROLIEN))[0]?.beslissing.staatStil).toBe(true);
  });

  it('een tweede bestand komt ernaast; het eerste blijft staan', async () => {
    const eerste = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, JPEG);
    const tweede = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF);
    expect(opslag.documenten.map((d) => d.id)).toEqual([eerste.id, tweede.id]);
  });

  it('V-I34, punten 1, 3 en 7: na een toekenning een nieuw besluit of een bewijs van teruggave, na een ander besluit niets', async () => {
    const eigen = new EigenBijstandsaanvragen(opslag, () => nu);
    const besluit = (soort: string) => opslag.besluiten.set(aanvraag, [{ volgnummer: 1, kern: { soort } } as never]);
    const stuur = (soort: Parameters<InkomensdocumentToevoegen['voegToe']>[2]) =>
      besluiten.voegToe(KAROLIEN, aanvraag, soort, PDF);
    const teruggave = 'bewijs van teruggave';
    await expect(stuur(teruggave)).rejects.toEqual(new InkomensdocumentGeweigerd('stuk niet gevraagd'));
    expect((await eigen.inzien(KAROLIEN, aanvraag)).stukkenNaBesluit).toBeNull();

    besluit('toekenning');
    expect((await eigen.inzien(KAROLIEN, aanvraag)).stukkenNaBesluit).toEqual([RAAD, teruggave]);
    await stuur(RAAD);
    await stuur(teruggave);
    await expect(stuur('bewijs van inkomen')).rejects.toEqual(new InkomensdocumentGeweigerd('stuk niet gevraagd'));
    expect(opslag.documenten.map((d) => d.soort)).toEqual([RAAD, teruggave]);

    for (const soort of ['afwijzing', 'niet behandelen']) {
      besluit(soort);
      expect((await eigen.inzien(KAROLIEN, aanvraag)).stukkenNaBesluit).toEqual([]);
      await expect(stuur(RAAD)).rejects.toEqual(new InkomensdocumentGeweigerd('stuk past niet bij dit besluit'));
    }
    expect([opslag.documenten.length, inhoud.objecten.size]).toEqual([2, 2]);
  });

  it('V-I34, punt 7: is er tijdens het opslaan een afwijzing bekendgemaakt, dan komt het stuk er niet bij', async () => {
    const bewaar = inhoud.bewaar.bind(inhoud);
    inhoud.bewaar = (...alles) => {
      opslag.besluiten.set(aanvraag, [{ volgnummer: 1, kern: { soort: 'afwijzing' } } as never]);
      return bewaar(...alles);
    };
    await expect(besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF)).rejects.toEqual(
      new InkomensdocumentGeweigerd('stuk past niet bij dit besluit'),
    );
    expect(opslag.documenten).toEqual([]);
    expect(audit().map(([handeling]) => handeling)).toEqual(['toevoegen geweigerd']);
  });

  it('dezelfde inzending krijgt ook na een besluit het antwoord van de eerste keer', async () => {
    const eerste = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL);
    opslag.besluiten.set(aanvraag, [{ volgnummer: 1, kern: { soort: 'afwijzing' } } as never]);
    expect(await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL)).toEqual(eerste);
  });

  it.each([
    ['een leeg bestand', new Uint8Array(), 'het document is leeg'],
    ['een ander soort bestand', new TextEncoder().encode('tekst'), 'alleen PDF, JPEG of PNG'],
    ['meer dan 5 MB', new Uint8Array(MAX_DOCUMENT_BYTES + 1), 'het document is groter dan 5 MB'],
  ] as const)('weigert %s, met een auditregel en zonder iets te bewaren', async (_, bestand, reden) => {
    await expect(besluiten.voegToe(KAROLIEN, aanvraag, RAAD, bestand)).rejects.toEqual(
      new InkomensdocumentGeweigerd(reden),
    );
    expect([inhoud.objecten.size, opslag.documenten]).toEqual([0, []]);
    expect(audit()).toEqual([['toevoegen geweigerd', 'inkomensaanvraag', aanvraag, 'bijstand aanvragen']]);
  });

  it('de aanvraag van een ander en een nummer dat niet bestaat geven hetzelfde antwoord, en er gaat niets naar de opslag', async () => {
    await vraagAan(KAREL);
    opslag.audit = [];
    for (const [wie, nummer] of [
      [KAREL, aanvraag],
      [KAROLIEN, 'IA-bestaat-niet'],
    ] as const) {
      await expect(besluiten.voegToe(wie, nummer, RAAD, PDF)).rejects.toEqual(new InkomensaanvraagNietGevonden());
    }
    expect(inhoud.objecten.size).toBe(0);
    expect(audit().map(([handeling]) => handeling)).toEqual(['toevoegen geweigerd', 'toevoegen geweigerd']);
    await expect(
      besluiten.voegToe(inwoner('karel', ['inkomensconsulent']), aanvraag, RAAD, PDF),
    ).rejects.toBeInstanceOf(GeenInwoner);
  });

  it('dezelfde sleutel met hetzelfde bestand is één document; met een ander bestand 409 (ADR-0046)', async () => {
    const eerste = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL);
    expect(await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL)).toEqual(eerste);
    await expect(besluiten.voegToe(KAROLIEN, aanvraag, RAAD, JPEG, SLEUTEL)).rejects.toBeInstanceOf(
      InzendingAlOntvangen,
    );
    expect([opslag.documenten.length, inhoud.objecten.size]).toEqual([1, 1]);
    expect(audit().map(([handeling, , id]) => [handeling, id])).toEqual([
      ['toevoegen', eerste.id],
      ['toevoegen herhaald', eerste.id],
      ['toevoegen geweigerd', eerste.id],
    ]);
  });

  it('de sleutel van een ander koppelt zijn document niet aan dit verzoek', async () => {
    const { id } = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL);
    const vanKarel = await vraagAan(KAREL);
    opslag.audit = [];
    await expect(besluiten.voegToe(KAREL, vanKarel, RAAD, PDF, SLEUTEL)).rejects.toBeInstanceOf(InzendingAlOntvangen);
    expect(audit()).toEqual([['toevoegen geweigerd', 'inkomensaanvraag', vanKarel, 'bijstand aanvragen']]);
    expect(JSON.stringify(opslag.audit)).not.toContain(id);
  });

  it('twee gelijke verzoeken tegelijk: de tweede krijgt het document van de eerste', async () => {
    const eerste = await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL);
    opslag.zietInzendingenPasNaBotsing = true;
    expect(await besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF, SLEUTEL)).toEqual(eerste);
    expect(opslag.documenten).toHaveLength(1);
  });

  it('is de database bezet, dan staat dat in de audit', async () => {
    opslag.bezet = true;
    await expect(besluiten.voegToe(KAROLIEN, aanvraag, RAAD, PDF)).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit()).toEqual([['toevoegen bezet', 'inkomensaanvraag', aanvraag, 'bijstand aanvragen']]);
  });
});
