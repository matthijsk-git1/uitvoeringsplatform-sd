import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { schrijfAanvulbrief } from '../domain/aanvulbrief.js';
import { centen } from '../domain/centen.js';
import type { Inkomensdocumentsoort } from '../domain/document.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { AANVULLING_VELDEN } from './aanvulling-lezen.js';
import { BijstandAanvullen } from './bijstand-aanvullen.js';
import { BijstandBehandelen } from './bijstand-behandelen.js';
import { BijstandBeoordelen } from './bijstand-beoordelen.js';
import { InkomensinvoerGeweigerd, InkomensstandPastNiet } from './inkomensfouten.js';
import { bijstandsaanvraag, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';
import { InkomenswerkVerdelen } from './inkomenswerk-verdelen.js';

// R-061 en R-063 Om aanvulling vragen (docs/context/inkomen/regels.md; V-I25): Nora vroeg aan op 25 januari 2027, Ivo vraagt op 27 januari. Synthetische ID's.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
const wie = (id: string, rol: string): Inkomensmedewerker => ({ id, gemeente: VLIETDORP, rollen: [rol] });
const IVO = wie('u-ivo', 'inkomensconsulent');
const IMRE = wie('u-imre', 'inkomensconsulent');
const TESSA = wie('u-tessa', 'inkomensteamleider');
const RAAD = 'besluit van de Raad';
const UITERLIJK = kalenderdatum('2027-02-10');

let nu: string;
let opslag: GeheugenInkomenswerk;
let aanvullen: BijstandAanvullen;
let zaken: BijstandBehandelen;
let beoordelen: BijstandBeoordelen;

beforeEach(() => {
  nu = '2027-01-27T10:00:00.000Z';
  opslag = new GeheugenInkomenswerk();
  aanvullen = new BijstandAanvullen(
    opslag,
    () => nu,
    () => 'bericht-1',
  );
  zaken = new BijstandBehandelen(opslag, new GeheugenInhoudsopslag(), () => nu);
  beoordelen = new BijstandBeoordelen(opslag, () => nu);
  zetKlaar();
});

/** IA-1 ligt bij Ivo, en hij pakte haar op. */
function zetKlaar(anders: Parameters<typeof bijstandsaanvraag>[1] = {}) {
  opslag.aanvragen = [
    {
      gemeente: 'vlietdorp',
      aanvraag: bijstandsaanvraag('IA-1', {
        datumVanOntvangst: kalenderdatum('2027-01-25'),
        ontvangenOp: '2027-01-25T09:15:00.000Z',
        instemmingPortaalOp: '2027-01-25T09:15:00.000Z',
        ...anders,
      }),
    },
  ];
  opslag.toewijzingen = [
    {
      aanvraag: 'IA-1',
      nummer: 1,
      consulent: 'u-ivo',
      reden: null,
      toelichting: null,
      actor: 'u-tessa',
      tijdstip: '2027-01-26T09:00:00.000Z',
    },
  ];
  opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
}

const vraag = (stukken: readonly Inkomensdocumentsoort[] = [RAAD], uiterlijk = UITERLIJK, consulent = IVO) =>
  aanvullen.vraag(consulent, 'IA-1', { stukken, uiterlijk });
const ontvangen = (soort: Inkomensdocumentsoort, ontvangenOp: string) =>
  aanvullen.legOntvangstVast(IVO, 'IA-1', { soort, ontvangenOp: kalenderdatum(ontvangenOp) });
const beslissing = async () => (await zaken.inzien(IVO, 'IA-1')).beslissing;
const audit = () => opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
/** Nora voegt het stuk in het portaal toe. */
const uitHetPortaal = (soort: Inkomensdocumentsoort) =>
  opslag.documenten.push({
    id: `ID-${opslag.documenten.length + 1}`,
    aanvraag: 'IA-1',
    soort,
    mediatype: 'application/pdf',
    grootte: 1,
    sha256: '0'.repeat(64),
    objectsleutel: 's',
    objectversie: 'v',
    door: 'p-nora',
    herkomst: 'inwoner',
    toegevoegdOp: nu,
  });

describe('om aanvulling vragen (R-063)', () => {
  it('V-I25: de brief staat in het portaal, de termijn staat stil, en na het besluit is het 30 maart', async () => {
    const gevraagd = await vraag();
    const brief = schrijfAanvulbrief(
      { stukken: [RAAD], gevraagdOp: kalenderdatum('2027-01-27'), uiterlijk: UITERLIJK },
      kalenderdatum('2027-01-25'),
    );
    expect(gevraagd).toEqual({
      gevraagdOp: '2027-01-27',
      uiterlijk: '2027-02-10',
      stand: 'wacht',
      stukken: [{ soort: RAAD, ontvangenOp: null }],
      viaPortaal: true,
      brief,
    });
    expect(Object.keys(gevraagd).sort()).toEqual([...AANVULLING_VELDEN].sort());
    expect(opslag.berichten).toEqual([
      { id: 'bericht-1', aanvraag: 'IA-1', soort: 'aanvulling gevraagd', inhoud: brief, toegankelijkOp: nu },
    ]);
    expect(audit()).toEqual([['u-ivo', 'opvragen', 'inkomensaanvulling', 'IA-1', 'bijstand beoordelen']]);

    nu = '2027-02-01T10:00:00.000Z';
    expect(await beslissing()).toMatchObject({ staatStil: true });

    nu = '2027-02-04T10:00:00.000Z';
    uitHetPortaal(RAAD);
    nu = '2027-02-22T10:00:00.000Z';
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({
      beslissing: { einddatum: '2027-03-30', staatStil: false },
      aanvulling: { stand: 'compleet', stukken: [{ soort: RAAD, ontvangenOp: '2027-02-04' }] },
    });
    expect((await zaken.werkvoorraad(IVO))[0]?.beslissing.einddatum).toBe('2027-03-30');
  });

  it('de teamleider ziet dezelfde datum', async () => {
    opslag.teams = [
      { gemeente: 'vlietdorp', id: 'inkomen', naam: 'Team Inkomen', leiders: ['u-tessa'], consulenten: ['u-ivo'] },
    ];
    await vraag();
    nu = '2027-02-20T10:00:00.000Z';
    const [team] = await new InkomenswerkVerdelen(opslag, () => nu).teams(TESSA);
    expect(team?.aanvragen[0]?.beslissing).toMatchObject({ einddatum: '2027-04-05', staatStil: false });
  });

  it('zonder instemming komt er geen bericht: de consulent stuurt de brief per post (B-007 art. 2:8)', async () => {
    zetKlaar({ instemmingPortaalOp: null });
    expect(await vraag()).toMatchObject({ viaPortaal: false, brief: { uiterlijk: '2027-02-10' } });
    expect(opslag.berichten).toEqual([]);
  });

  it('kan maar één keer', async () => {
    await vraag();
    await expect(vraag(['bewijs van inkomen'])).rejects.toEqual(new InkomensstandPastNiet('aanvulling al gevraagd'));
    expect(opslag.aanvulverzoeken).toHaveLength(1);
    expect(opslag.berichten).toHaveLength(1);
    expect(audit().at(-1)?.[1]).toBe('opvragen geweigerd');
  });

  it('een invoerfout zegt de reden, en er is niets gevraagd', async () => {
    await expect(vraag([])).rejects.toEqual(new InkomensinvoerGeweigerd('geen stuk gekozen'));
    await expect(vraag([RAAD], kalenderdatum('2027-01-27'))).rejects.toEqual(
      new InkomensinvoerGeweigerd('uiterste dag niet na vandaag'),
    );
    expect([opslag.aanvulverzoeken, opslag.berichten]).toEqual([[], []]);
  });

  it('om een besluit van de Raad dat al is overgenomen, vraagt het systeem niet nog eens', async () => {
    await neemBesluitOver(2);
    await expect(vraag()).rejects.toEqual(new InkomensinvoerGeweigerd('stuk is er al'));
    expect((await vraag(['bewijs van inkomen'])).stand).toBe('wacht');
  });

  it('V-I16: buiten de route vraagt het systeem niets', async () => {
    zetKlaar({ buitenDeRoute: ['niet alleenstaand'] });
    await expect(vraag()).rejects.toEqual(new InkomensstandPastNiet('buiten de route'));
  });

  it('alleen de consulent van de aanvraag, en pas na het oppakken', async () => {
    await expect(vraag([RAAD], UITERLIJK, IMRE)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    await expect(vraag([RAAD], UITERLIJK, TESSA)).rejects.toBeInstanceOf(InkomensaanvraagNietGevonden);
    opslag.oppakkingen = [];
    await expect(vraag()).rejects.toEqual(new InkomensstandPastNiet('nog niet opgepakt'));
    opslag.bezet = true;
    await expect(vraag()).rejects.toBeInstanceOf(MeldingBezet);
    expect(audit().map(([, handeling]) => handeling)).toEqual([
      'opvragen geweigerd',
      'opvragen geweigerd',
      'opvragen geweigerd',
      'opvragen bezet',
    ]);
  });
});

/** Ivo neemt over wat in het besluit staat, zonder dat Nora het in het portaal toevoegde. */
const neemBesluitOver = (dagInJanuari: number, gezien = 3) =>
  beoordelen.legRaadsbesluitVast(IVO, 'IA-1', {
    gezien,
    bekendOp: kalenderdatum(nu.slice(0, 10)),
    vervangt: null,
    eigenBijdrage: centen(19_600),
    besluit: {
      datum: kalenderdatum(`2027-01-0${dagInJanuari}`),
      kenmerk: '4AB1234',
      soort: 'gewone toevoeging',
      verlaging: true,
      ontvangenDoorAdvocaat: null,
    },
  });

describe('een stuk dat niet via het portaal komt', () => {
  it('telt op de dag waarop de gemeente het ontving, ook als de consulent het later vastlegt', async () => {
    await vraag();
    nu = '2027-02-08T10:00:00.000Z';
    expect(await ontvangen(RAAD, '2027-02-04')).toMatchObject({
      stand: 'compleet',
      stukken: [{ soort: RAAD, ontvangenOp: '2027-02-04' }],
    });
    expect((await beslissing()).einddatum).toBe('2027-03-30');
    expect(audit()[1]).toEqual(['u-ivo', 'ontvangst vastleggen', 'inkomensaanvulling', 'IA-1', 'bijstand beoordelen']);
  });

  it('nog een keer verandert niets; een eerdere dag telt wel, want dan was het er al', async () => {
    await vraag();
    nu = '2027-02-08T10:00:00.000Z';
    await ontvangen(RAAD, '2027-02-04');
    const na = opslag.audit.length;
    expect((await ontvangen(RAAD, '2027-02-05')).stukken).toEqual([{ soort: RAAD, ontvangenOp: '2027-02-04' }]);
    expect([opslag.audit.length, opslag.ontvangsten.length]).toEqual([na, 1]);
    expect((await ontvangen(RAAD, '2027-02-02')).stukken).toEqual([{ soort: RAAD, ontvangenOp: '2027-02-02' }]);
  });

  it.each([
    ['bewijs van inkomen', '2027-02-04', 'stuk niet gevraagd'],
    [RAAD, '2027-02-09', 'datum in de toekomst'],
    [RAAD, '2027-01-26', 'ontvangen vóór de vraag'],
  ] as const)('%s op %s: %s', async (soort, dag, reden) => {
    await vraag();
    nu = '2027-02-08T10:00:00.000Z';
    await expect(ontvangen(soort, dag)).rejects.toEqual(new InkomensinvoerGeweigerd(reden));
  });

  it('zonder vraag is er niets om vast te leggen', async () => {
    await expect(ontvangen(RAAD, '2027-01-27')).rejects.toEqual(new InkomensinvoerGeweigerd('stuk niet gevraagd'));
  });

  it('neemt de consulent het besluit van de Raad over, dan was het er ook', async () => {
    await vraag();
    nu = '2027-02-04T10:00:00.000Z';
    await neemBesluitOver(2);
    nu = '2027-02-22T10:00:00.000Z';
    expect(await zaken.inzien(IVO, 'IA-1')).toMatchObject({
      beslissing: { einddatum: '2027-03-30' },
      aanvulling: { stand: 'compleet' },
    });
  });
});
