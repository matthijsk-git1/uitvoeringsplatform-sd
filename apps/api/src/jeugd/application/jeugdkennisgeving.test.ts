import { beforeEach, describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  Kennisgever,
  type Kennisgevingsbron,
  type Mail,
  type NieuwePoging,
  type Voorkeursrij,
} from '../../kennisgeving/application/kennisgever.js';
import { type Gezagsaanwijzing, NagebootsteGezagsbron } from '../../personen/adapters/nagebootste-gezagsbron.js';
import { TESTINWONERS, TESTKINDEREN } from '../../personen/adapters/testinwoners.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { openTaken } from '../domain/taken.js';
import { JEUGDBERICHTSOORTEN, type Jeugdberichtsoort } from './jeugdbericht.js';
import { type BerichtOmTeToetsen, magNogZien, tekstBij } from './jeugdkennisgeving.js';
import type { Bevoegdheidsvaststelling } from './jeugdopslag.js';

// R-037, R-039 en R-043 De mail bij een bericht van Jeugd (docs/context/jeugd/regels.md; ADR-0031, aanvulling 2026-12-22), met de
// concept-cases V-J14 en V-J15 uit docs/context/jeugd/wacht-op-plan/. De cases noemen verzonnen personen; hier spelen Karolien
// en Kyona uit de testset (B-030). De kennisgever zelf is die van de Wmo; `kennisgever.test.ts` toetst wat voor beide geldt.
const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp']);
const { karolien, karel } = TESTINWONERS;
const { kyona } = TESTKINDEREN;
const ADRES = 'karolien@example.org';
// Maandag 2027-03-15 om 11:00 Nederlandse tijd: het besluit is bekendgemaakt.
const BEKENDGEMAAKT = '2027-03-15T10:00:00.000Z';
const EEN_MINUUT_LATER = '2027-03-15T10:01:00.000Z';
const BEZWAAR_TOT = kalenderdatum('2027-04-26');

let gezag: Gezagsaanwijzing | undefined;
let geblokkeerd: boolean;
let voorkeur: Voorkeursrij | undefined;
let vaststellingen: Bevoegdheidsvaststelling[];
let pogingen: NieuwePoging[];
let audit: AuditRegel[];
let mails: Mail[];
let kennisgever: Kennisgever;
/** De kennisgever met ervoor een domein waarvan de opslag het niet doet. */
let naastKapotDomein: Kennisgever;

beforeEach(() => {
  gezag = undefined;
  geblokkeerd = false;
  voorkeur = { id: 'V-1', adres: ADRES, wilKennisgeving: true };
  vaststellingen = [];
  pogingen = [];
  audit = [];
  mails = [];
  const gezagsbron = new NagebootsteGezagsbron(async () => (gezag ? [gezag] : []));
  const bericht = (): BerichtOmTeToetsen => ({
    aanvraag: 'JA-1',
    ouder: 'p-karolien',
    bsnOuder: parseBsn(karolien.bsn),
    jeugdige: 'p-kyona',
    bsnJeugdige: parseBsn(kyona.bsn),
    geboortedatum: kyona.geboortedatum,
    geblokkeerd,
  });
  const bron: Kennisgevingsbron = {
    objecttype: 'jeugdbericht',
    plek: 'het portaal',
    openBerichten: async () => [
      {
        id: 'bericht-1',
        persoon: 'p-karolien',
        toegankelijkOp: BEKENDGEMAAKT,
        tekst: () => tekstBij('besluit', BEZWAAR_TOT),
      },
    ],
    metSlot: async (_gemeente, _bericht, werk) =>
      werk({
        pogingen: async () => pogingen,
        voorkeur: async () => voorkeur,
        moetOpnieuwInstellen: async () => false,
        magNog: async (_id, nu) =>
          magNogZien(
            gezagsbron,
            { voegVaststellingToe: async (v) => void vaststellingen.push(v) },
            VLIETDORP,
            bericht(),
            nu,
            () => String(vaststellingen.length + 1),
          ),
        voegPogingToe: async (poging) => void pogingen.push(poging),
        schrijfAudit: async (regel) => void audit.push(regel),
      }),
  };
  const mailer = { verstuur: async (mail: Mail) => void mails.push(mail) };
  const kapot: Kennisgevingsbron = {
    objecttype: 'bericht',
    plek: 'Mijn Wmo',
    openBerichten: async () => Promise.reject(new Error('kapot')),
    metSlot: async () => undefined,
  };
  const maak = (...bronnen: Kennisgevingsbron[]) =>
    new Kennisgever(bronnen, mailer, () => 'Vlietdorp', 'https://portaal.example');
  kennisgever = maak(bron);
  naastKapotDomein = maak(kapot, bron);
});

const zeg = (antwoord: Gezagsaanwijzing['antwoord'], ...dragers: string[]) => {
  gezag = { kind: kyona.persoonslijst, antwoord, gezagsdragers: dragers, inOnderzoek: false };
};
/** De taken van de consulent die uit deze vaststellingen volgen. */
const taken = () =>
  openTaken({
    andereOuderNodig: false,
    laatsteUitkomst: undefined,
    leeftijd: 7,
    toetsen: vaststellingen.map((v) => ({
      handeling: 'mailen' as const,
      antwoord: v.antwoord,
      uitkomst: v.uitkomst,
      tijdstip: v.tijdstip,
    })),
    teruggestuurd: false,
    opnieuwAanbieden: false,
    teVersturen: false,
    bekendgemaakt: true,
    toewijzing: null,
    afgesloten: [],
  });

describe('de mail bij een bericht van Jeugd (ADR-0031, aanvulling 2026-12-22)', () => {
  it('V-J14: na het bekendmaken gaat er één mail, met de termijn voor bezwaar en een link naar het bericht', async () => {
    const verslag = await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    expect(verslag).toEqual({ verstuurd: 1, mislukt: 0, nietVerstuurd: 0, teLaat: [], onverwacht: [] });
    expect(mails).toHaveLength(1);
    expect(mails[0]?.aan).toBe(ADRES);
    expect(mails[0]?.onderwerp).toBe('Er staat een bericht voor u klaar bij gemeente Vlietdorp');
    expect(mails[0]?.tekst).toContain('Een besluit van de gemeente op een aanvraag van u.');
    expect(mails[0]?.tekst).toContain('Bezwaar maken kan tot en met 26 april 2027 (Awb, art. 6:7 en 6:8).');
    expect(mails[0]?.tekst).toContain('https://portaal.example/berichten/bericht-1');
    expect(vaststellingen.map((v) => [v.handeling, v.aanvraag, v.uitkomst])).toEqual([['mailen', 'JA-1', 'bevoegd']]);
    expect(audit.map((r) => [r.actor, r.objecttype, r.objectId])).toEqual([
      ['kennisgever', 'jeugdbericht', 'bericht-1'],
    ]);
    expect(taken()).toEqual([]);

    await kennisgever.ronde(VLIETDORP, '2027-03-15T10:10:00.000Z');
    expect(mails).toHaveLength(1);
  });

  it('V-J15: eindigt het gezag vlak voor de mail, dan gaat er geen mail, ook later niet, en krijgt de consulent één taak', async () => {
    zeg('eenhoofdig ouderlijk gezag', karel.persoonslijst);
    await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    // Het gezag is terug: een afgeronde kennisgeving blijft afgerond.
    gezag = undefined;
    await kennisgever.ronde(VLIETDORP, '2027-03-15T11:00:00.000Z');

    expect(mails).toEqual([]);
    expect(pogingen.map((p) => [p.uitkomst, p.reden])).toEqual([['niet verstuurd', 'niet meer bevoegd']]);
    expect(vaststellingen.map((v) => v.uitkomst)).toEqual(['niet bevoegd']);
    expect(taken()).toEqual(['bevoegdheid veranderd']);
  });

  it('V-J25: is het gezag in onderzoek, dan gaat er geen mail en krijgt de consulent een taak', async () => {
    gezag = {
      kind: kyona.persoonslijst,
      antwoord: 'eenhoofdig ouderlijk gezag',
      gezagsdragers: [karolien.persoonslijst],
      inOnderzoek: true,
    };
    await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    expect(mails).toEqual([]);
    expect(pogingen.map((p) => p.reden)).toEqual(['niet meer bevoegd']);
    expect(vaststellingen.map((v) => [v.inOnderzoek, v.uitkomst])).toEqual([[true, 'niet bevoegd']]);
    expect(taken()).toEqual(['bevoegdheid veranderd']);
  });

  it('een blokkade houdt de mail tegen, ook als de bron de ouder nog noemt', async () => {
    geblokkeerd = true;
    await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    expect(mails).toEqual([]);
    expect(pogingen.map((p) => p.reden)).toEqual(['niet meer bevoegd']);
  });

  it('is het kind intussen twaalf, dan gaat er geen mail (JB6)', async () => {
    await kennisgever.ronde(VLIETDORP, `${Number(kyona.geboortedatum.slice(0, 4)) + 13}-01-04T10:00:00.000Z`);
    expect(mails).toEqual([]);
    expect(vaststellingen.map((v) => v.uitkomst)).toEqual(['niet ondersteund']);
  });

  it('zwijgt de bron, dan nu geen mail en later opnieuw; zegt ze dan dat het mag, dan gaat hij alsnog', async () => {
    zeg('niet bereikbaar');
    const eerste = await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    expect(eerste).toMatchObject({ verstuurd: 0, mislukt: 1 });
    expect(pogingen.map((p) => [p.uitkomst, p.reden])).toEqual([['mislukt', 'gezagsbron']]);
    expect(taken()).toEqual([]);

    gezag = undefined;
    // Binnen vijf minuten vraagt ze het niet opnieuw.
    await kennisgever.ronde(VLIETDORP, '2027-03-15T10:03:00.000Z');
    expect(vaststellingen).toHaveLength(1);
    await kennisgever.ronde(VLIETDORP, '2027-03-15T10:07:00.000Z');
    expect(mails).toHaveLength(1);
    expect(pogingen.map((p) => p.uitkomst)).toEqual(['mislukt', 'verstuurd']);
  });

  it('wil de ouder geen e-mail, dan vraagt de kennisgever ook niets aan de bron', async () => {
    voorkeur = { id: 'V-2', adres: ADRES, wilKennisgeving: false };
    await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    expect(pogingen.map((p) => p.reden)).toEqual(['afgemeld']);
    expect(vaststellingen).toEqual([]);
  });

  it('een fout bij het ene domein houdt de mail van het andere niet tegen, en de ronde meldt haar wel', async () => {
    await expect(naastKapotDomein.ronde(VLIETDORP, EEN_MINUUT_LATER)).rejects.toThrow('kapot');
    expect(mails).toHaveLength(1);
  });

  const ZONDER_TERMIJN = new Set<Jeugdberichtsoort>(['aanvraag ingetrokken', 'doorgestuurd', 'zaak gesloten']);

  it('de mail noemt geen kind, geen nummer en niet dat het om jeugdhulp gaat', () => {
    for (const soort of JEUGDBERICHTSOORTEN) {
      const { watHetIs, watHetBetekent, termijn } = tekstBij(soort, BEZWAAR_TOT);
      const tekst = `${watHetIs} ${watHetBetekent} ${termijn ?? ''}`;
      expect(tekst, soort).not.toMatch(/jeugd|kind|zoon|dochter|ouder|gezag|JA-|Wmo/i);
      // R-049: de bevestiging van een intrekking heeft geen termijn, en de mail zegt niet dat er is ingetrokken.
      // Zo ook bij doorsturen en sluiten (R-095, R-096).
      if (ZONDER_TERMIJN.has(soort)) expect(tekst).not.toMatch(/ingetrokken|intrek|doorgestuurd|gesloten|2027/);
      else expect(tekst, soort).toContain('26 april 2027');
    }
    for (const soort of ZONDER_TERMIJN) expect(tekstBij(soort, null)).toEqual(tekstBij(soort, BEZWAAR_TOT));
    expect(() => tekstBij('besluit', null)).toThrow(/zonder de datum/);
  });

  it('een BSN komt in geen vaststelling, poging, auditregel of mail', async () => {
    await kennisgever.ronde(VLIETDORP, EEN_MINUUT_LATER);
    const alles = JSON.stringify({ vaststellingen, pogingen, audit, mails });
    for (const bsn of [karolien.bsn, kyona.bsn]) expect(alles).not.toContain(bsn);
  });
});
