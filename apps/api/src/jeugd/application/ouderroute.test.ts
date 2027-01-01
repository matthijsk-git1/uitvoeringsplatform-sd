import { beforeEach, describe, expect, it } from 'vitest';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../../personen/adapters/gesimuleerde-brp.js';
import { type Gezagsaanwijzing, NagebootsteGezagsbron } from '../../personen/adapters/nagebootste-gezagsbron.js';
import { TESTINWONERS, TESTKINDEREN } from '../../personen/adapters/testinwoners.js';
import type { Gezagsbron } from '../../personen/application/gezagsbron.js';
import { GeenInwoner, type Inwoner } from '../../personen/application/inwoner.js';
import type { NieuwePersoon } from '../../personen/application/personenopslag.js';
import { GEZAGSANTWOORDEN } from '../../personen/domain/gezag.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { HmacKindsleutels } from '../adapters/kindsleutel.js';
import type { Jeugdbesluit } from '../domain/besluit.js';
import { EIGEN_JEUGDAANVRAAG_VELDEN, EigenJeugdaanvragen } from './eigen-jeugdaanvragen.js';
import { GeheugenJeugdopslag } from './geheugen-jeugdopslag.testhulp.js';
import type { Jeugddocument } from './jeugddocument.js';
import { JeugddocumentenVoorDeOuder } from './jeugddocumenten-ouder.js';
import { JEUGDBERICHT_IN_DE_LIJST_VELDEN, Jeugdberichten } from './jeugdberichten.js';
import { JeugdInstemmen } from './jeugd-instemmen.js';
import { JeugdaanvraagGeweigerd, JeugdhulpAanvragen } from './jeugdhulp-aanvragen.js';
import type { Jeugdspoor } from './jeugdopslag.js';
import { Jeugdraadplegingen } from './jeugdraadplegingen.js';
import { KinderenToetsen, NietBeschikbaar } from './kinderen-toetsen.js';
import { KIND_VELDEN, KinderenTonen } from './kinderen-tonen.js';

// R-037 tot en met R-039 De route van de ouder (docs/context/jeugd/regels.md), met de concept-cases V-J1, V-J3, V-J4, V-J5,
// V-J7, V-J8 en V-J23 uit docs/context/jeugd/wacht-op-plan/. De cases noemen verzonnen personen; hier spelen de personen uit
// de testset (B-030): Karolien heeft het gezag over Kyona, Karel niet.
const namen = ['vlietdorp', 'heuvelstad'];
const VLIETDORP = parseGemeente('vlietdorp', namen);
const HEUVELSTAD = parseGemeente('heuvelstad', namen);
const KYONA = TESTKINDEREN.kyona;
const KIND = KYONA.persoonslijst;
const HULPVRAAG = 'Kyona slaapt slecht MERKWOORD';

const inwoner = (account: 'karolien' | 'karel', gemeente = VLIETDORP): Inwoner => ({
  id: `sub-${account}`,
  gemeente,
  rollen: ['inwoner'],
  bsn: parseBsn(TESTINWONERS[account].bsn),
});
const KAROLIEN = inwoner('karolien');
const KAREL = inwoner('karel');

let opslag: GeheugenJeugdopslag;
let aanwijzing: Gezagsaanwijzing | undefined;
let nu: string;
let teller: number;
let toets: KinderenToetsen;
let kinderen: KinderenTonen;
let aanvragen: JeugdhulpAanvragen;
let eigen: EigenJeugdaanvragen;
let instemmen: JeugdInstemmen;
let terwijlDeBronNadenkt: () => void;
let inhoud: GeheugenInhoudsopslag;
let documenten: JeugddocumentenVoorDeOuder;
let berichten: Jeugdberichten;
let raadplegingen: Jeugdraadplegingen;

const drager = (...accounts: ('karolien' | 'karel')[]) => accounts.map((a) => TESTINWONERS[a].persoonslijst);
const zeg = (antwoord: Gezagsaanwijzing['antwoord'], ...accounts: ('karolien' | 'karel')[]) => {
  aanwijzing = { kind: KIND, antwoord, gezagsdragers: drager(...accounts), inOnderzoek: false };
};
const persoonsrij = (id: string, wie: 'karolien' | 'karel' | 'kyona'): NieuwePersoon => {
  const p = wie === 'kyona' ? KYONA : TESTINWONERS[wie];
  return {
    id,
    bsn: parseBsn(p.bsn),
    bsnHerkomst: 'h',
    voornamen: p.voornamen,
    achternaam: p.achternaam,
    geboortedatum: p.geboortedatum,
    straat: null,
    huisnummer: p.huisnummer,
    postcode: p.postcode,
    woonplaats: null,
    gegevensHerkomst: 'h',
  };
};

beforeEach(() => {
  opslag = new GeheugenJeugdopslag();
  aanwijzing = undefined;
  nu = '2027-02-08T09:00:00.000Z';
  teller = 0;
  terwijlDeBronNadenkt = () => undefined;
  const nagebootst = new NagebootsteGezagsbron(async (gemeente) =>
    aanwijzing !== undefined && gemeente === VLIETDORP ? [aanwijzing] : [],
  );
  const buitenTransactie = async <T>(vraag: () => Promise<T>): Promise<T> => {
    expect(opslag.inTransactie, 'de bron wordt buiten een transactie gevraagd').toBe(false);
    const antwoord = await vraag();
    terwijlDeBronNadenkt();
    return antwoord;
  };
  const bron: Gezagsbron = {
    naam: nagebootst.naam,
    gezagOver: (g, kind) => buitenTransactie(() => nagebootst.gezagOver(g, kind)),
    kinderenVan: (g, ouder) => buitenTransactie(() => nagebootst.kinderenVan(g, ouder)),
  };
  const brp = new GesimuleerdeBrp(SYNTHETISCHE_BRP);
  const sleutels = new HmacKindsleutels('een synthetisch geheim van genoeg tekens');
  const nieuwId = () => String((teller += 1));
  toets = new KinderenToetsen(bron, brp, opslag, nieuwId);
  kinderen = new KinderenTonen(toets, opslag, sleutels, () => nu);
  aanvragen = new JeugdhulpAanvragen(toets, opslag, sleutels, brp, () => nu, nieuwId);
  eigen = new EigenJeugdaanvragen(toets, opslag, () => nu);
  instemmen = new JeugdInstemmen(toets, opslag, () => nu);
  inhoud = new GeheugenInhoudsopslag();
  documenten = new JeugddocumentenVoorDeOuder(toets, opslag, inhoud, () => nu);
  berichten = new Jeugdberichten(toets, opslag, () => nu);
  raadplegingen = new Jeugdraadplegingen(toets, opslag, () => nu);
});

const sleutelVanKyona = async (): Promise<string> => (await kinderen.toon(KAROLIEN))[0]?.sleutel ?? '';
const invoer = (kind: string) => ({
  kind,
  voorziening: 'jeugdhulp-ambulant',
  hulpvraag: HULPVRAAG,
  instemmingPortaal: true,
});
/** Karolien vraagt aan; daarna een lege audit en geen vaststellingen, zodat een test alleen het vervolg ziet. */
async function aangevraagd(): Promise<{ id: string; zaaknummer: string; ouder: string; jeugdige: string }> {
  const { id, zaaknummer } = await aanvragen.vraagAan(KAROLIEN, invoer(await sleutelVanKyona()));
  const wie = (bsn: string) => opslag.personen.find((p) => p.bsn === bsn)?.id ?? '';
  opslag.audit = [];
  opslag.vaststellingen = [];
  return { id, zaaknummer, ouder: wie(KAROLIEN.bsn), jeugdige: wie(KYONA.bsn) };
}
const regels = () => opslag.audit.map(({ regel }) => regel);
const uitkomsten = () => opslag.vaststellingen.map((v) => [v.handeling, v.antwoord, v.uitkomst]);

describe('de toets bij een handeling van de gemeente (R-039, R-043)', () => {
  it('na de twaalfde verjaardag is het portaal dicht, maar mag de gemeente nog beslissen en versturen (AUD-002)', async () => {
    const { id } = await aangevraagd();
    nu = '2031-04-01T09:00:00.000Z';
    await expect(eigen.inzien(KAROLIEN, id)).rejects.toEqual(new NietBeschikbaar());
    for (const handeling of ['vaststellen', 'brief openen'] as const) {
      const aanvrager = await toets.vanDeAanvrager(VLIETDORP, id, handeling, nu);
      expect(aanvrager?.bevoegdheid).toEqual({ regel: 'R-039', uitkomst: 'bevoegd', andereOuderNodig: false });
      await opslag.binnen(VLIETDORP, async (o) => aanvrager?.legVast(o));
    }
    expect(uitkomsten()).toEqual([
      ['raadplegen', 'eenhoofdig ouderlijk gezag', 'niet ondersteund'],
      ['vaststellen', 'eenhoofdig ouderlijk gezag', 'bevoegd'],
      ['brief openen', 'eenhoofdig ouderlijk gezag', 'bevoegd'],
    ]);
  });
});

describe('de berichten (R-037, R-043)', () => {
  const audit = () => regels().map((r) => [r.handeling, r.objecttype, r.objectId, r.doel, r.namens]);
  const DOEL = 'jeugd zaak volgen';

  it('de ontvangstbevestiging staat als bericht klaar bij wie instemde, precies zoals op het scherm', async () => {
    const { id, ouder, jeugdige } = await aangevraagd();
    const [bericht] = await berichten.lijst(KAROLIEN);
    expect(Object.keys(bericht ?? {})).toEqual(JEUGDBERICHT_IN_DE_LIJST_VELDEN);
    expect(bericht).toMatchObject({ aanvraag: id, soort: 'ontvangstbevestiging', toegankelijkOp: nu });
    const heel = await berichten.inzien(KAROLIEN, bericht?.id ?? '');
    expect(heel).toMatchObject({ ...bericht, inhoud: { datumVanOntvangst: '2027-02-08' } });
    expect(ouder).not.toBe('');
    expect(Object.keys(heel)).not.toContain('persoon');
    expect(audit()).toEqual([1, 2].map(() => ['raadplegen', 'jeugdbericht', bericht?.id, DOEL, jeugdige]));
    // De link in de mail verraadt niets over de aanvraag.
    expect(bericht?.id).not.toBe(id);
  });

  it('zonder instemming is er geen bericht', async () => {
    await aanvragen.vraagAan(KAROLIEN, { ...invoer(await sleutelVanKyona()), instemmingPortaal: false });
    expect(opslag.berichten).toEqual([]);
    expect(await berichten.lijst(KAROLIEN)).toEqual([]);
  });

  it('een bericht van een ander, en een bericht dat niet bestaat: hetzelfde antwoord', async () => {
    await aangevraagd();
    const id = opslag.berichten[0]?.id ?? '';
    opslag.personen.push(persoonsrij('P-karel', 'karel'));
    zeg('gezamenlijk ouderlijk gezag', 'karolien', 'karel');
    const fouten = [];
    for (const welk of [id, 'bestaat-niet']) fouten.push(await berichten.inzien(KAREL, welk).catch((f: unknown) => f));
    expect(fouten).toEqual([new NietBeschikbaar(), new NietBeschikbaar()]);
    expect(regels().map((r) => [r.handeling, r.objectId])).toEqual([
      ['raadplegen geweigerd', id],
      ['raadplegen geweigerd', 'bestaat-niet'],
    ]);
    expect(await berichten.lijst(KAREL)).toEqual([]);
    expect([await berichten.kent(VLIETDORP, id), await berichten.kent(VLIETDORP, 'bestaat-niet')]).toEqual([
      true,
      false,
    ]);
  });

  it.each(['niet bereikbaar', 'voogdij'] as const)(
    'V-J15: zegt de bron daarna "%s", dan is het bericht weg uit de lijst en doet de oude link niets',
    async (antwoord) => {
      const { jeugdige } = await aangevraagd();
      const id = opslag.berichten[0]?.id ?? '';
      zeg(antwoord);
      expect(await berichten.lijst(KAROLIEN)).toEqual([]);
      await expect(berichten.inzien(KAROLIEN, id)).rejects.toEqual(new NietBeschikbaar());
      const geweigerd = ['raadplegen geweigerd', 'jeugdbericht', id, DOEL, jeugdige];
      expect(audit()).toEqual([geweigerd, geweigerd]);
      expect(opslag.vaststellingen.map((v) => v.handeling)).toEqual(['raadplegen', 'raadplegen']);
    },
  );

  it('een medewerker is geen ouder', async () => {
    const medewerker = { ...KAROLIEN, rollen: ['jeugdconsulent'] };
    await expect(berichten.lijst(medewerker)).rejects.toBeInstanceOf(GeenInwoner);
    await expect(berichten.inzien(medewerker, 'x')).rejects.toBeInstanceOf(GeenInwoner);
  });

  it('een bekendgemaakt besluit staat bij de eigen aanvraag, met het bericht', async () => {
    const { id, ouder } = await aangevraagd();
    const besluit = { dagtekening: '2027-03-15', bezwaarTot: '2027-04-26' } as Jeugdbesluit;
    const basis = { aanvraag: id, persoon: ouder, toegankelijkOp: '2027-03-15T10:00:00.000Z' };
    opslag.berichten.push({ ...basis, id: 'JB-2', soort: 'besluit', inhoud: besluit });
    const verwacht = { besluit: { dagtekening: '2027-03-15', bericht: 'JB-2' } };
    expect(await eigen.bekijk(KAROLIEN)).toMatchObject([verwacht]);
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject(verwacht);
    expect((await berichten.lijst(KAROLIEN)).map((b) => b.soort)).toEqual(['besluit', 'ontvangstbevestiging']);
  });
});

describe('wie zag mijn gegevens (R-024 van wmo-melding; V-J26)', () => {
  const DOEL = 'jeugd zaak volgen';
  const spoor = (aanvraag: string, deel: Partial<Jeugdspoor> = {}): Jeugdspoor => ({
    aanvraag,
    tijdstip: '2027-02-10T09:00:00.000Z',
    actor: 'JC-1',
    actortype: 'medewerker',
    handeling: 'raadplegen',
    doel: 'jeugdhulp beoordelen',
    objecttype: 'jeugdaanvraag',
    aanbieder: null,
    ...deel,
  });
  const audit = () => regels().map((r) => [r.handeling, r.objecttype, r.objectId, r.doel, r.actor, r.namens]);

  it('V-J26: de regels bij de eigen aanvraag, met de voornaam en de dag; één verse toets en één auditregel per kind', async () => {
    const { id, ouder, jeugdige } = await aangevraagd();
    const verstrekt = { objecttype: 'jeugduitgaandbericht', aanbieder: 'Nagebootste aanbieder' };
    opslag.sporen = [spoor(id), spoor(id, verstrekt), spoor('JA-van-een-ander')];
    const jeugdaanvraag = { id, datum: '2027-02-08', voornaam: KYONA.voornamen };
    const gedeeld = { melding: null, rolInZaak: null, jeugdaanvraag };
    const { aanvraag, ...basis } = spoor(id);
    expect(aanvraag).toBe(id);
    expect(await raadplegingen.lees(KAROLIEN)).toEqual({
      persoon: ouder,
      sporen: [
        { ...basis, ...gedeeld },
        { ...basis, ...verstrekt, ...gedeeld },
      ],
    });
    expect(audit()).toEqual([['raadplegen', 'jeugdraadplegingen', ouder, DOEL, ouder, jeugdige]]);
    expect(opslag.vaststellingen).toMatchObject([
      { ouder, jeugdige, aanvraag: null, handeling: 'raadplegen', uitkomst: 'bevoegd', tijdstip: nu },
    ]);
  });

  it('V-J26: twee aanvragen voor hetzelfde kind: allebei, met één toets en één auditregel', async () => {
    const eerste = await aangevraagd();
    nu = '2027-02-20T09:00:00.000Z';
    const tweede = await aangevraagd();
    opslag.sporen = [spoor(eerste.id), spoor(tweede.id)];
    const gelezen = await raadplegingen.lees(KAROLIEN);
    expect(gelezen?.sporen.map((s) => s.jeugdaanvraag?.datum)).toEqual(['2027-02-08', '2027-02-20']);
    expect(audit()).toHaveLength(1);
    expect(opslag.vaststellingen).toHaveLength(1);
  });

  it.each([
    ['het gezag ging over naar de andere ouder', () => zeg('eenhoofdig ouderlijk gezag', 'karel')],
    ['de gezagsbron antwoordt niet', () => zeg('niet bereikbaar')],
    ['er is een voogd', () => zeg('voogdij')],
    [
      'het gezag is in onderzoek',
      () => {
        zeg('eenhoofdig ouderlijk gezag', 'karolien');
        aanwijzing = aanwijzing && { ...aanwijzing, inOnderzoek: true };
      },
    ],
    ['het kind is twaalf', () => (nu = '2031-04-01T09:00:00.000Z')],
    [
      'er is een blokkade',
      () => {
        const wie = (bsn: string) => opslag.personen.find((p) => p.bsn === bsn)?.id ?? '';
        opslag.blokkades = [[wie(KAROLIEN.bsn), wie(KYONA.bsn)]];
      },
    ],
  ])('V-J26: %s: geen regels en geen fout, wel een auditregel van de weigering', async (_, gebeurt) => {
    const { id, ouder, jeugdige } = await aangevraagd();
    opslag.sporen = [spoor(id)];
    gebeurt();
    expect(await raadplegingen.lees(KAROLIEN)).toEqual({ persoon: ouder, sporen: [] });
    expect(audit()).toEqual([['raadplegen geweigerd', 'jeugdraadplegingen', ouder, DOEL, ouder, jeugdige]]);
    expect(opslag.vaststellingen).toHaveLength(1);
    expect(uitkomsten()[0]?.[2]).not.toBe('bevoegd');
  });

  it('V-J26: de andere ouder met gezag, een ouder zonder gezag en het kind zelf krijgen niets', async () => {
    const { id, jeugdige } = await aangevraagd();
    opslag.sporen = [spoor(id)];
    opslag.personen.push(persoonsrij('P-karel', 'karel'));
    zeg('gezamenlijk ouderlijk gezag', 'karolien', 'karel');
    expect(await raadplegingen.lees(KAREL)).toEqual({ persoon: 'P-karel', sporen: [] });
    zeg('eenhoofdig ouderlijk gezag', 'karolien');
    expect(await raadplegingen.lees(KAREL)).toEqual({ persoon: 'P-karel', sporen: [] });
    const kyona = { ...KAROLIEN, id: 'sub-kyona', bsn: parseBsn(KYONA.bsn) };
    expect(await raadplegingen.lees(kyona)).toEqual({ persoon: jeugdige, sporen: [] });
    // Zonder eigen aanvraag wordt de gezagsbron niet gevraagd, en is er niets geraadpleegd.
    expect(audit()).toEqual([]);
    expect(opslag.vaststellingen).toEqual([]);
  });

  it('wie de gemeente niet kent: niets gelezen; een medewerker is geen ouder', async () => {
    expect(await raadplegingen.lees(KAREL)).toBeUndefined();
    await expect(raadplegingen.lees({ ...KAROLIEN, rollen: ['jeugdconsulent'] })).rejects.toBeInstanceOf(GeenInwoner);
    expect(regels()).toEqual([]);
  });
});

describe('een gedeeld document (R-042)', () => {
  const PDF = new TextEncoder().encode('%PDF-1.7 synthetisch');
  const document = async (aanvraag: string, id: string, vrijgegevenOp: string | null): Promise<Jeugddocument> => {
    const bewaard = await inhoud.bewaar(VLIETDORP, PDF);
    return {
      id,
      aanvraag,
      soort: 'informatie van school',
      mediatype: 'application/pdf',
      grootte: bewaard.grootte,
      sha256: bewaard.sha256,
      objectsleutel: bewaard.sleutel,
      objectversie: bewaard.versie,
      toegevoegdOp: '2027-03-01T09:00:00.000Z',
      vrijgegevenOp,
    };
  };
  /** Eén vrijgegeven document en één dat de ouder niet mag zien. */
  async function metDocumenten(): Promise<{ id: string; jeugdige: string }> {
    const { id, jeugdige } = await aangevraagd();
    opslag.documenten = [await document(id, 'JD-1', '2027-03-02T09:00:00.000Z'), await document(id, 'JD-2', null)];
    return { id, jeugdige };
  }
  const audit = () => regels().map((r) => [r.handeling, r.objecttype, r.objectId, r.namens]);

  it('de aanvrager ziet en krijgt alleen wat is vrijgegeven', async () => {
    const { id, jeugdige } = await metDocumenten();
    expect(await documenten.lijst(KAROLIEN, id)).toEqual([
      {
        id: 'JD-1',
        soort: 'informatie van school',
        mediatype: 'application/pdf',
        grootte: PDF.byteLength,
        gedeeldOp: '2027-03-02T09:00:00.000Z',
      },
    ]);
    expect((await documenten.haal(KAROLIEN, id, 'JD-1')).inhoud).toEqual(PDF);
    await expect(documenten.haal(KAROLIEN, id, 'JD-2')).rejects.toThrow(NietBeschikbaar);
    await expect(documenten.haal(KAROLIEN, id, 'JD-3')).rejects.toThrow(NietBeschikbaar);

    expect(inhoud.gehaald).toEqual(['obj-1']);
    expect(audit()).toEqual([
      ['raadplegen', 'jeugddocument', 'JD-1', jeugdige],
      ['raadplegen', 'jeugddocument', 'JD-1', jeugdige],
      ['raadplegen geweigerd', 'jeugddocument', 'JD-2', jeugdige],
      ['raadplegen geweigerd', 'jeugdaanvraag', id, jeugdige],
    ]);
  });

  it('V-J24: het gezag eindigt tussen de lijst en de download: geen byte, en hetzelfde antwoord als "bestaat niet"', async () => {
    const { id, jeugdige } = await metDocumenten();
    expect(await documenten.lijst(KAROLIEN, id)).toHaveLength(1);

    zeg('eenhoofdig ouderlijk gezag', 'karel');
    const weigering = await documenten.haal(KAROLIEN, id, 'JD-1').catch((f: unknown) => f);
    expect(weigering).toBeInstanceOf(NietBeschikbaar);
    expect(weigering).toEqual(await documenten.haal(KAROLIEN, id, 'JD-bestaat-niet').catch((f: unknown) => f));
    expect(inhoud.gehaald).toEqual([]);
    expect(audit().slice(0, 2)).toEqual([
      ['raadplegen', 'jeugddocument', 'JD-1', jeugdige],
      ['raadplegen geweigerd', 'jeugddocument', 'JD-1', jeugdige],
    ]);
    expect(uitkomsten().map(([, , uitkomst]) => uitkomst)).toEqual(['bevoegd', 'niet bevoegd', 'niet bevoegd']);
  });

  it('een blokkade, een stille bron en een ouder die niet aanvroeg: geen lijst en geen inhoud', async () => {
    const { id, jeugdige } = await metDocumenten();
    const dicht = async (wie = KAROLIEN) => {
      await expect(documenten.lijst(wie, id)).rejects.toThrow(NietBeschikbaar);
      await expect(documenten.haal(wie, id, 'JD-1')).rejects.toThrow(NietBeschikbaar);
    };
    zeg('niet bereikbaar');
    await dicht();
    // Karel heeft nu ook gezag, maar deed deze aanvraag niet.
    zeg('gezamenlijk ouderlijk gezag', 'karolien', 'karel');
    await dicht(KAREL);
    opslag.blokkades = [[opslag.personen.find((p) => p.bsn === KAROLIEN.bsn)?.id ?? '', jeugdige]];
    await dicht();
    expect(inhoud.gehaald).toEqual([]);
  });

  it('een medewerker is hier geen ouder', async () => {
    const medewerker = { ...KAROLIEN, rollen: ['jeugdconsulent'] };
    await expect(documenten.lijst(medewerker, 'JA-1')).rejects.toThrow(GeenInwoner);
    await expect(documenten.haal(medewerker, 'JA-1', 'JD-1')).rejects.toThrow(GeenInwoner);
  });
});

describe('een blokkade (V-J6)', () => {
  it('Karolien krijgt op elke route hetzelfde als bij iets dat niet bestaat, terwijl de bron haar nog noemt', async () => {
    const { id, ouder, jeugdige } = await aangevraagd();
    const sleutel = await sleutelVanKyona();
    opslag.blokkades = [[ouder, jeugdige]];
    opslag.vaststellingen = [];

    expect(await kinderen.toon(KAROLIEN)).toEqual([]);
    expect(await eigen.bekijk(KAROLIEN)).toEqual([]);
    const weigering = await eigen.inzien(KAROLIEN, id).catch((f: unknown) => f);
    expect(weigering).toEqual(await eigen.inzien(KAROLIEN, 'JA-bestaat-niet').catch((f: unknown) => f));
    expect(String(weigering)).not.toMatch(/blok/i);
    await expect(aanvragen.vraagAan(KAROLIEN, invoer(sleutel))).rejects.toThrow(NietBeschikbaar);

    expect(new Set(uitkomsten().map(([, antwoord, uitkomst]) => `${antwoord}: ${uitkomst}`))).toEqual(
      new Set(['eenhoofdig ouderlijk gezag: niet bevoegd']),
    );
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it('na het opheffen mag ze weer, en een blokkade voor Karel zegt niets over haar', async () => {
    const { id, jeugdige } = await aangevraagd();
    opslag.blokkades = [['p-karel', jeugdige]];

    expect((await eigen.inzien(KAROLIEN, id)).voornaam).toBe('Kyona');
  });
});

describe('de kinderen van een ouder', () => {
  it('Karolien ziet Kyona met voornaam en leeftijd, en verder niets', async () => {
    const [kind, ...rest] = await kinderen.toon(KAROLIEN);

    expect(rest).toEqual([]);
    expect(kind).toEqual({ sleutel: expect.any(String), voornaam: 'Kyona', leeftijd: 7 });
    expect(Object.keys(kind ?? {}).sort()).toEqual([...KIND_VELDEN].sort());
  });

  it('kijken legt niemand vast in de administratie; wel één auditregel met de inlog', async () => {
    await kinderen.toon(KAROLIEN);

    expect(opslag.personen).toEqual([]);
    expect(opslag.vaststellingen).toEqual([]);
    expect(regels()).toEqual([
      {
        actor: 'sub-karolien',
        actortype: 'inlog',
        handeling: 'kinderen raadplegen',
        objecttype: 'inlog',
        objectId: 'sub-karolien',
        doel: 'jeugd zaak volgen',
      },
    ]);
  });

  it('Karel, een andere gemeente en een bron die zwijgt geven dezelfde lege lijst (V-J5, V-J23, V-J4)', async () => {
    expect(await kinderen.toon(KAREL)).toEqual([]);
    expect(await kinderen.toon(inwoner('karolien', HEUVELSTAD))).toEqual([]);
    zeg('niet bereikbaar', 'karolien');
    expect(await kinderen.toon(KAROLIEN)).toEqual([]);
  });

  it('vanaf de twaalfde verjaardag niet meer (V-J8)', async () => {
    nu = '2031-03-31T09:00:00.000Z';
    expect(await kinderen.toon(KAROLIEN)).toHaveLength(1);
    nu = '2031-04-01T09:00:00.000Z';
    expect(await kinderen.toon(KAROLIEN)).toEqual([]);
  });

  it('kent de gemeente beiden al, dan ook een regel namens het kind en de vaststelling', async () => {
    const { ouder, jeugdige } = await aangevraagd();
    await kinderen.toon(KAROLIEN);

    expect(regels()[1]).toEqual({
      actor: ouder,
      actortype: 'persoon',
      handeling: 'raadplegen',
      objecttype: 'persoon',
      objectId: jeugdige,
      doel: 'jeugd zaak volgen',
      namens: jeugdige,
    });
    expect(uitkomsten()).toEqual([['kinderen tonen', 'eenhoofdig ouderlijk gezag', 'bevoegd']]);
  });

  it('zonder de rol inwoner: niets gevraagd en niets geschreven', async () => {
    await expect(kinderen.toon({ ...KAROLIEN, rollen: ['consulent'] })).rejects.toBeInstanceOf(GeenInwoner);
    expect(opslag.audit).toEqual([]);
  });
});

describe('jeugdhulp aanvragen', () => {
  it('V-J1: Karolien vraagt aan; aanvraag, betrokkenen, vaststelling en audit in één keer', async () => {
    const sleutel = await sleutelVanKyona();
    opslag.audit = [];
    const antwoord = await aanvragen.vraagAan(KAROLIEN, invoer(sleutel));

    expect(antwoord.ontvangstbevestiging).toMatchObject({
      datumVanOntvangst: '2027-02-08',
      beslissing: { einddatum: '2027-04-05' },
    });
    expect(opslag.aanvragen).toEqual([
      {
        id: antwoord.id,
        team: 'team-jeugd',
        ontvangenOp: nu,
        datumVanOntvangst: '2027-02-08',
        voorziening: 'jeugdhulp-ambulant',
        hulpvraag: HULPVRAAG,
        instemmingPortaalOp: nu,
      },
    ]);
    const id = (bsn: string) => opslag.personen.find((p) => p.bsn === bsn)?.id;
    expect(opslag.betrokkenheden.map(({ rol, persoon }) => [rol, persoon])).toEqual([
      ['jeugdige', id(KYONA.bsn)],
      ['aanvrager', id(KAROLIEN.bsn)],
    ]);
    expect(opslag.betrokkenheden.map((b) => opslag.herkomsten.get(b.koppelherkomst))).toEqual(['brp', 'digid']);
    expect(opslag.vaststellingen).toEqual([
      {
        id: expect.stringMatching(/^JV-/),
        ouder: id(KAROLIEN.bsn),
        jeugdige: id(KYONA.bsn),
        aanvraag: antwoord.id,
        handeling: 'aanvragen',
        bron: 'nagebootste gezagsbron',
        antwoord: 'eenhoofdig ouderlijk gezag',
        inOnderzoek: false,
        uitkomst: 'bevoegd',
        tijdstip: nu,
      },
    ]);
    expect(regels().at(-1)).toEqual({
      actor: id(KAROLIEN.bsn),
      actortype: 'persoon',
      handeling: 'aanvragen',
      objecttype: 'jeugdaanvraag',
      objectId: antwoord.id,
      doel: 'jeugdhulp aanvragen',
      namens: id(KYONA.bsn),
    });
  });

  it('zonder instemming staat er geen instemming', async () => {
    await aanvragen.vraagAan(KAROLIEN, { ...invoer(await sleutelVanKyona()), instemmingPortaal: false });
    expect(opslag.aanvragen[0]?.instemmingPortaalOp).toBeNull();
  });

  it('de datum van ontvangst is de dag in Nederlandse tijd', async () => {
    nu = '2027-02-08T23:30:00.000Z';
    await aanvragen.vraagAan(KAROLIEN, invoer(await sleutelVanKyona()));
    expect(opslag.aanvragen[0]?.datumVanOntvangst).toBe('2027-02-09');
  });

  it('JG-I8: het antwoord is hetzelfde als de gemeente beiden al kent, en er komt geen persoon bij', async () => {
    const zonder = await aanvragen.vraagAan(KAROLIEN, invoer(await sleutelVanKyona()));
    opslag = Object.assign(opslag, new GeheugenJeugdopslag());
    opslag.personen = [persoonsrij('P-wmo', 'karolien'), persoonsrij('P-kind', 'kyona')];
    const met = await aanvragen.vraagAan(KAROLIEN, invoer(await sleutelVanKyona()));

    expect(Object.keys(met).sort()).toEqual(Object.keys(zonder).sort());
    expect(met.ontvangstbevestiging).toEqual(zonder.ontvangstbevestiging);
    expect(met.id).toMatch(/^JA-/);
    expect(opslag.personen).toHaveLength(2);
    expect(opslag.betrokkenheden.map((b) => b.persoon)).toEqual(['P-kind', 'P-wmo']);
  });

  it('maakt een ander dezelfde persoon tegelijk aan, dan slaagt de tweede poging met die persoon (RG2)', async () => {
    opslag.tegelijkAangemaakt = persoonsrij('P-wmo', 'karolien');
    await aanvragen.vraagAan(KAROLIEN, invoer(await sleutelVanKyona()));

    expect(opslag.aanvragen).toHaveLength(1);
    expect(opslag.betrokkenheden.find((b) => b.rol === 'aanvrager')?.persoon).toBe('P-wmo');
  });

  const ANTWOORDEN: readonly (readonly [Gezagsaanwijzing['antwoord'], readonly ('karolien' | 'karel')[], boolean])[] = [
    ['eenhoofdig ouderlijk gezag', ['karolien'], true],
    ['gezamenlijk ouderlijk gezag', ['karolien', 'karel'], true],
    ['gezamenlijk gezag', ['karolien'], false],
    ['voogdij', ['karolien'], false],
    ['niet te bepalen', [], false],
    ['tijdelijk geen gezag', [], false],
    ['eenhoofdig ouderlijk gezag', ['karel'], false],
    ['niet bereikbaar', ['karolien'], false],
  ];

  it.each(ANTWOORDEN)('V-J3, V-J4: zegt de bron nu "%s" bij %j, dan mag het: %s', async (antwoord, bij, mag) => {
    const sleutel = await sleutelVanKyona();
    zeg(antwoord, ...bij);
    const poging = aanvragen.vraagAan(KAROLIEN, invoer(sleutel));

    if (mag) await expect(poging).resolves.toBeDefined();
    else await expect(poging).rejects.toBeInstanceOf(NietBeschikbaar);
    expect(opslag.aanvragen).toHaveLength(mag ? 1 : 0);
    expect(opslag.personen).toHaveLength(mag ? 2 : 0);
    if (!mag) expect(regels().at(-1)?.handeling).toBe('aanvragen geweigerd');
  });

  it('V-J25: is het gezag in onderzoek, dan mag het niet, ook al noemt de bron deze ouder; daarna weer wel', async () => {
    const sleutel = await sleutelVanKyona();
    zeg('eenhoofdig ouderlijk gezag', 'karolien');
    const { id } = await aanvragen.vraagAan(KAROLIEN, invoer(sleutel));
    aanwijzing = { ...aanwijzing!, inOnderzoek: true };

    await expect(eigen.inzien(KAROLIEN, id)).rejects.toBeInstanceOf(NietBeschikbaar);
    await expect(aanvragen.vraagAan(KAROLIEN, invoer(sleutel))).rejects.toBeInstanceOf(NietBeschikbaar);
    expect(await kinderen.toon(KAROLIEN)).toEqual([]);
    expect(opslag.vaststellingen.at(-1)).toMatchObject({
      antwoord: 'eenhoofdig ouderlijk gezag',
      inOnderzoek: true,
      uitkomst: 'niet bevoegd',
    });

    aanwijzing = { ...aanwijzing!, inOnderzoek: false };
    await expect(eigen.inzien(KAROLIEN, id)).resolves.toMatchObject({ id });
  });

  it('de tabel hierboven noemt elk antwoord van de bron', () => {
    expect(new Set(ANTWOORDEN.map(([a]) => a))).toEqual(new Set([...GEZAGSANTWOORDEN, 'niet bereikbaar']));
  });

  it('JG-S2: Karel met de sleutel van Karolien, of een verzonnen sleutel: hetzelfde en niets opgeslagen', async () => {
    const sleutel = await sleutelVanKyona();
    const fouten = [];
    for (const [wie, kind] of [
      [KAREL, sleutel],
      [KAREL, 'verzonnen'],
      [KAROLIEN, 'verzonnen'],
    ] as const) {
      fouten.push(await aanvragen.vraagAan(wie, invoer(kind)).catch((f: unknown) => f));
    }

    expect(fouten).toEqual([new NietBeschikbaar(), new NietBeschikbaar(), new NietBeschikbaar()]);
    expect(opslag.aanvragen).toEqual([]);
    expect(opslag.personen).toEqual([]);
  });

  it('V-J4, V-J7: na een eerdere aanvraag legt een weigering vast wat de bron zei, namens het kind', async () => {
    const sleutel = await sleutelVanKyona();
    const { ouder, jeugdige } = await aangevraagd();
    zeg('niet bereikbaar', 'karolien');
    await expect(aanvragen.vraagAan(KAROLIEN, invoer(sleutel))).rejects.toBeInstanceOf(NietBeschikbaar);
    zeg('eenhoofdig ouderlijk gezag', 'karel');
    await expect(aanvragen.vraagAan(KAROLIEN, invoer(sleutel))).rejects.toBeInstanceOf(NietBeschikbaar);

    expect(uitkomsten()).toEqual([
      ['aanvragen', 'bron niet bereikbaar', 'bron niet bereikbaar'],
      ['aanvragen', 'eenhoofdig ouderlijk gezag', 'niet bevoegd'],
    ]);
    expect(regels().map((r) => [r.actor, r.handeling, r.namens])).toEqual([
      [ouder, 'aanvragen geweigerd', jeugdige],
      [ouder, 'aanvragen geweigerd', jeugdige],
    ]);
    expect(opslag.aanvragen).toHaveLength(1);
  });

  it('een voorziening buiten de lijst en een gemeente zonder Jeugdteam: geweigerd met een reden, niets opgeslagen', async () => {
    const sleutel = await sleutelVanKyona();
    await expect(aanvragen.vraagAan(KAROLIEN, { ...invoer(sleutel), voorziening: 'verblijf' })).rejects.toEqual(
      new JeugdaanvraagGeweigerd('onbekende voorziening'),
    );
    opslag.team = undefined;
    await expect(aanvragen.vraagAan(KAROLIEN, invoer(sleutel))).rejects.toEqual(
      new JeugdaanvraagGeweigerd('gemeente niet ingesteld'),
    );

    expect(opslag.aanvragen).toEqual([]);
    expect(opslag.personen).toEqual([]);
    expect(regels().map((r) => r.handeling)).toEqual([
      'kinderen raadplegen',
      'aanvragen geweigerd',
      'aanvragen geweigerd',
    ]);
  });
});

describe('dezelfde aanvraag nog een keer (GC-206; RG13, ADR-0046)', () => {
  const INZENDING = '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11';
  const inzendingVan = async (anders: Partial<Parameters<JeugdhulpAanvragen['vraagAan']>[1]> = {}) => ({
    ...invoer(await sleutelVanKyona()),
    inzending: INZENDING,
    ...anders,
  });
  const stand = () =>
    structuredClone({
      aanvragen: opslag.aanvragen,
      betrokkenheden: opslag.betrokkenheden,
      berichten: opslag.berichten,
      personen: opslag.personen,
    });
  async function verzonden() {
    const eerste = await aanvragen.vraagAan(KAROLIEN, await inzendingVan());
    const wie = (bsn: string) => opslag.personen.find((p) => p.bsn === bsn)?.id ?? '';
    return { eerste, ouder: wie(KAROLIEN.bsn), jeugdige: wie(KYONA.bsn), nadien: stand() };
  }
  const leegDeSporen = () => {
    opslag.audit = [];
    opslag.vaststellingen = [];
  };

  it('GC-206: hetzelfde antwoord en geen tweede aanvraag of bericht; de toets en de herhaling zijn vastgelegd; anders geweigerd', async () => {
    const { eerste, ouder, jeugdige, nadien } = await verzonden();
    expect(eerste.ontvangstbevestiging.beslissing.uitleg).toContain('de aanvraag van 8 februari 2027');
    const opnieuw = await inzendingVan();
    const gewijzigd = await inzendingVan({ hulpvraag: 'Synthetisch: iets anders' });
    leegDeSporen();
    nu = '2027-02-09T09:00:00.000Z';

    expect(await aanvragen.vraagAan(KAROLIEN, opnieuw)).toEqual(eerste);

    expect(stand()).toEqual(nadien);
    expect(opslag.vaststellingen).toMatchObject([{ aanvraag: eerste.id, handeling: 'aanvragen', uitkomst: 'bevoegd' }]);
    expect(regels()).toEqual([
      {
        actor: ouder,
        actortype: 'persoon',
        handeling: 'aanvragen herhaald',
        objecttype: 'jeugdaanvraag',
        objectId: eerste.id,
        doel: 'jeugdhulp aanvragen',
        namens: jeugdige,
      },
    ]);

    // Wat Karolien verandert, komt er niet in: ze krijgt een weigering, en de aanvraag blijft zoals ze was.
    leegDeSporen();
    await expect(aanvragen.vraagAan(KAROLIEN, gewijzigd)).rejects.toMatchObject({ reden: 'al ontvangen' });
    expect(stand()).toEqual(nadien);
    expect(regels()).toMatchObject([{ handeling: 'aanvragen geweigerd', objectId: eerste.id }]);
  });

  it.each([
    ['een andere hulpvraag', { hulpvraag: 'Synthetisch: iets anders' }],
    ['een andere keuze voor berichten', { instemmingPortaal: false }],
  ])('%s: geweigerd, niets gewijzigd, en een auditregel op de bestaande aanvraag', async (_naam, anders) => {
    const { eerste, ouder, jeugdige, nadien } = await verzonden();
    const gewijzigd = await inzendingVan(anders);
    leegDeSporen();

    await expect(aanvragen.vraagAan(KAROLIEN, gewijzigd)).rejects.toBeInstanceOf(InzendingAlOntvangen);

    expect(stand()).toEqual(nadien);
    expect(regels()).toMatchObject([
      { actor: ouder, handeling: 'aanvragen geweigerd', objectId: eerste.id, namens: jeugdige },
    ]);
  });

  it('later alsnog instemmen verandert niet wat er is ingezonden', async () => {
    const eerste = await aanvragen.vraagAan(KAROLIEN, await inzendingVan({ instemmingPortaal: false }));
    await instemmen.stemIn(KAROLIEN, eerste.id);
    expect(await aanvragen.vraagAan(KAROLIEN, await inzendingVan({ instemmingPortaal: false }))).toEqual(eerste);
  });

  it('de sleutel van een andere ouder: dezelfde weigering, en de audit noemt die aanvraag niet', async () => {
    const { eerste, nadien } = await verzonden();
    zeg('gezamenlijk ouderlijk gezag', 'karolien', 'karel');
    const eigen = await aanvragen.vraagAan(KAROLIEN, await inzendingVan({ hulpvraag: 'x' })).catch((f: unknown) => f);
    const kind = (await kinderen.toon(KAREL))[0]?.sleutel ?? '';
    const vanKarel = await inzendingVan({ kind });
    leegDeSporen();

    const vreemd = await aanvragen.vraagAan(KAREL, vanKarel).catch((f: unknown) => f);

    expect(vreemd).toBeInstanceOf(InzendingAlOntvangen);
    expect(vreemd).toEqual(eigen);
    expect(stand()).toEqual(nadien);
    expect(regels()).toMatchObject([{ handeling: 'aanvragen geweigerd' }]);
    expect(JSON.stringify([opslag.audit, opslag.vaststellingen])).not.toContain(eerste.id);
  });

  it('is de ouder intussen niet meer bevoegd, dan krijgt hij ook de eerste bevestiging niet meer', async () => {
    await verzonden();
    const opnieuw = await inzendingVan();
    zeg('eenhoofdig ouderlijk gezag', 'karel');
    await expect(aanvragen.vraagAan(KAROLIEN, opnieuw)).rejects.toEqual(new NietBeschikbaar());
  });

  it('een andere sleutel, of geen sleutel: een nieuwe aanvraag', async () => {
    await verzonden();
    await aanvragen.vraagAan(KAROLIEN, await inzendingVan({ inzending: '9b1d7c34-52aa-4f0e-8d0c-6f3f0f1d2c22' }));
    await aanvragen.vraagAan(KAROLIEN, await inzendingVan({ inzending: undefined }));
    expect(opslag.aanvragen).toHaveLength(3);
  });

  it('twee keer tegelijk: de verliezer vindt de aanvraag van de winnaar', async () => {
    const { eerste, nadien } = await verzonden();
    opslag.zietInzendingenPasNaBotsing = true;
    expect(await aanvragen.vraagAan(KAROLIEN, await inzendingVan())).toEqual(eerste);
    expect(stand()).toEqual(nadien);
  });
});

describe('het e-mailadres bij de eerste aanvraag (GC-233; R-021 van wmo-melding, ADR-0031)', () => {
  const ADRES = 'karolien@voorbeeld.example';
  const metAdres = async (
    emailadres?: string,
    anders: Partial<Parameters<JeugdhulpAanvragen['vraagAan']>[1]> = {},
  ) => ({
    ...invoer(await sleutelVanKyona()),
    inzending: '3f2c1a90-7c55-4c1e-9a53-0d8f1f6f2b11',
    emailadres,
    ...anders,
  });
  const ouderId = () => opslag.personen.find((p) => p.bsn === KAROLIEN.bsn)?.id;

  it('het adres staat er samen met de aanvraag, voor de ouder en niet voor het kind; de audit noemt het niet', async () => {
    await aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES));

    expect(opslag.voorkeuren).toEqual([{ persoon: ouderId(), adres: ADRES, wilKennisgeving: true, tijdstip: nu }]);
    expect(regels().filter((r) => r.objecttype === 'kennisgeving')).toEqual([
      {
        actor: ouderId(),
        actortype: 'persoon',
        handeling: 'kennisgeving instellen',
        objecttype: 'kennisgeving',
        objectId: ouderId(),
        doel: 'eigen zaak volgen',
      },
    ]);
    expect(JSON.stringify(opslag.audit)).not.toContain(ADRES);
  });

  it('een eerdere keuze, ook bij de Wmo gemaakt, blijft gelden', async () => {
    opslag.personen = [persoonsrij('P-K', 'karolien')];
    opslag.voorkeuren = [{ persoon: 'P-K', adres: null, wilKennisgeving: false, tijdstip: '2027-01-01T09:00:00.000Z' }];
    const eerste = await aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES));
    // Het adres telde niet mee, dus ook niet bij een herhaling (ADR-0046).
    expect(await aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES))).toEqual(eerste);
    expect(opslag.voorkeuren).toHaveLength(1);
    expect(opslag.aanvragen).toHaveLength(1);
    expect(regels().map((r) => r.handeling)).not.toContain('kennisgeving instellen');
  });

  it('een ongeldig adres, of een adres zonder instemming: er ontstaat geen aanvraag', async () => {
    await expect(aanvragen.vraagAan(KAROLIEN, await metAdres('karolien@'))).rejects.toMatchObject({
      name: 'OngeldigEmailadres',
      reden: 'geen geldig e-mailadres',
    });
    expect(regels().at(-1)).toMatchObject({ handeling: 'aanvragen geweigerd' });
    await expect(aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES, { instemmingPortaal: false }))).rejects.toThrow(
      'instemming',
    );
    expect([opslag.aanvragen, opslag.voorkeuren]).toEqual([[], []]);
  });

  it('is de voorkeur bezet, dan ontstaat er geen aanvraag, met één auditregel en de vaststelling (ADR-0033, V-J5)', async () => {
    opslag.personen = [persoonsrij('P-K', 'karolien'), persoonsrij('P-Y', 'kyona')];
    const invoerMetAdres = await metAdres(ADRES);
    opslag.voorkeurBezet = true;
    const [vooraf, vaststellingen] = [regels().length, opslag.vaststellingen.length];

    await expect(aanvragen.vraagAan(KAROLIEN, invoerMetAdres)).rejects.toBeInstanceOf(MeldingBezet);

    expect([opslag.aanvragen, opslag.voorkeuren]).toEqual([[], []]);
    expect(regels().slice(vooraf)).toEqual([
      expect.objectContaining({ actor: 'P-K', handeling: 'aanvragen bezet', objectId: 'P-K', namens: 'P-Y' }),
    ]);
    expect(opslag.vaststellingen.slice(vaststellingen)).toEqual([
      expect.objectContaining({ aanvraag: null, handeling: 'aanvragen', uitkomst: 'bevoegd' }),
    ]);
  });

  it('dezelfde inzending: hetzelfde adres is een herhaling, een ander adres is iets anders (ADR-0046)', async () => {
    const eerste = await aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES));
    expect(await aanvragen.vraagAan(KAROLIEN, await metAdres(ADRES))).toEqual(eerste);
    await expect(aanvragen.vraagAan(KAROLIEN, await metAdres('ander@voorbeeld.example'))).rejects.toBeInstanceOf(
      InzendingAlOntvangen,
    );
    expect(opslag.voorkeuren).toHaveLength(1);
  });
});

describe('de eigen aanvragen', () => {
  it('Karolien ziet haar aanvraag in de lijst en in het geheel', async () => {
    const { id, zaaknummer, ouder, jeugdige } = await aangevraagd();

    expect(await eigen.bekijk(KAROLIEN)).toEqual([
      {
        id,
        zaaknummer,
        voornaam: 'Kyona',
        voorziening: 'ambulante jeugdhulp',
        datumVanOntvangst: '2027-02-08',
        beslissing: { einddatum: '2027-04-05', uitleg: expect.stringContaining('5 april 2027'), staatStil: false },
        besluit: null,
        intrekking: null,
        einde: null,
      },
    ]);
    const heel = await eigen.inzien(KAROLIEN, id);
    expect(heel).toMatchObject({ id, hulpvraag: HULPVRAAG, instemmingPortaal: true });
    expect(Object.keys(heel).sort()).toEqual([...EIGEN_JEUGDAANVRAAG_VELDEN].sort());
    expect(regels()).toEqual(
      [1, 2].map(() => ({
        actor: ouder,
        actortype: 'persoon',
        handeling: 'raadplegen',
        objecttype: 'jeugdaanvraag',
        objectId: id,
        doel: 'jeugd zaak volgen',
        namens: jeugdige,
      })),
    );
  });

  it('een besluit per post: pas na de verzending ziet de ouder dat het er is, en niet wat erin staat', async () => {
    const { id } = await aangevraagd();
    opslag.verzondenBesluiten.set(id, { dagtekening: '2027-03-15', verzondenOp: '2027-03-17' });
    const besluit = { dagtekening: '2027-03-15', bericht: null, verzondenOp: '2027-03-17' };
    expect(await eigen.bekijk(KAROLIEN)).toMatchObject([{ id, besluit }]);
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({ id, besluit });
  });

  it('wie niets aanvroeg, krijgt een lege lijst zonder dat de bron iets gevraagd wordt', async () => {
    expect(await eigen.bekijk(KAREL)).toEqual([]);
    expect(opslag.audit).toEqual([]);
  });

  it('V-J5: Karel krijgt op het echte nummer hetzelfde als op een nummer dat niet bestaat', async () => {
    const { id, jeugdige } = await aangevraagd();
    opslag.personen.push(persoonsrij('P-karel', 'karel'));
    const echt = await eigen.inzien(KAREL, id).catch((f: unknown) => f);
    const verzonnen = await eigen.inzien(KAREL, 'JA-bestaat-niet').catch((f: unknown) => f);

    expect(echt).toEqual(new NietBeschikbaar());
    expect(verzonnen).toEqual(echt);
    expect(regels().map((r) => [r.actor, r.handeling, r.objectId, r.namens])).toEqual([
      ['P-karel', 'raadplegen geweigerd', id, jeugdige],
      ['P-karel', 'raadplegen geweigerd', 'JA-bestaat-niet', undefined],
    ]);
    expect(uitkomsten()).toEqual([['raadplegen', 'eenhoofdig ouderlijk gezag', 'niet bevoegd']]);
  });

  it('[P] een andere ouder met gezag die niet aanvroeg, ziet de aanvraag in deze stap niet', async () => {
    const { id } = await aangevraagd();
    zeg('gezamenlijk ouderlijk gezag', 'karolien', 'karel');

    await expect(eigen.inzien(KAREL, id)).rejects.toBeInstanceOf(NietBeschikbaar);
    await expect(eigen.inzien(KAROLIEN, id)).resolves.toMatchObject({ id });
  });

  it.each(['niet bereikbaar', 'eenhoofdig ouderlijk gezag'] as const)(
    'V-J4, V-J7: zegt de bron daarna "%s" bij Karel, dan ziet Karolien niets meer',
    async (antwoord) => {
      const { id, ouder } = await aangevraagd();
      zeg(antwoord, 'karel');

      expect(await eigen.bekijk(KAROLIEN)).toEqual([]);
      await expect(eigen.inzien(KAROLIEN, id)).rejects.toEqual(new NietBeschikbaar());
      expect(regels().map((r) => [r.actor, r.handeling])).toEqual([
        [ouder, 'raadplegen geweigerd'],
        [ouder, 'raadplegen geweigerd'],
      ]);
      expect(opslag.vaststellingen).toHaveLength(2);
    },
  );

  it('V-J23: hetzelfde nummer in een andere gemeente bestaat daar niet', async () => {
    const { id } = await aangevraagd();
    const daar = new GeheugenJeugdopslag();
    const toets = new KinderenToetsen(
      new NagebootsteGezagsbron(),
      new GesimuleerdeBrp(SYNTHETISCHE_BRP),
      daar,
      () => 'x',
    );
    const poging = new EigenJeugdaanvragen(toets, daar, () => nu).inzien(inwoner('karolien', HEUVELSTAD), id);

    await expect(poging).rejects.toBeInstanceOf(NietBeschikbaar);
    expect(daar.audit.map(({ gemeente, regel }) => [gemeente, regel.handeling])).toEqual([
      [HEUVELSTAD, 'raadplegen geweigerd'],
    ]);
    expect(regels()).toEqual([]);
  });

  it('een jeugdige die zelf is ingelogd, is geen ouder: niet beschikbaar, zonder vaststelling', async () => {
    const { id } = await aangevraagd();
    const kyona: Inwoner = { ...KAROLIEN, id: 'sub-kyona', bsn: parseBsn(KYONA.bsn) };

    await expect(eigen.inzien(kyona, id)).rejects.toBeInstanceOf(NietBeschikbaar);
    expect(opslag.vaststellingen).toEqual([]);
    expect(regels()).toHaveLength(1);
  });
});

describe('de aanvrager bij een handeling van de gemeente (R-043)', () => {
  it('legt vast wat de bron zei, of de uitkomst onder de lock als die anders is', async () => {
    const { id } = await aangevraagd();
    const aanvrager = await toets.vanDeAanvrager(VLIETDORP, id, 'brief openen', nu);
    expect(aanvrager?.bevoegdheid.uitkomst).toBe('bevoegd');
    await opslag.binnen(VLIETDORP, async (o) => {
      await aanvrager?.legVast(o);
      await aanvrager?.legVast(o, 'niet bevoegd');
    });
    expect(uitkomsten()).toEqual([
      ['brief openen', 'eenhoofdig ouderlijk gezag', 'bevoegd'],
      ['brief openen', 'eenhoofdig ouderlijk gezag', 'niet bevoegd'],
    ]);
  });
});

describe('wat nergens terechtkomt', () => {
  it('JG-I9: geen hulpvraag, naam of BSN in een auditregel, vaststelling of fout', async () => {
    const sleutel = await sleutelVanKyona();
    const { id } = await aanvragen.vraagAan(KAROLIEN, invoer(sleutel));
    await eigen.inzien(KAROLIEN, id);
    const fout = await aanvragen.vraagAan(KAREL, invoer(sleutel)).catch((f: unknown) => String(f));

    const alles = JSON.stringify([opslag.audit, opslag.vaststellingen, fout]);
    for (const geheim of ['MERKWOORD', KYONA.bsn, KAROLIEN.bsn, KAREL.bsn, 'Kyona', 'Kozijn', 'Kornelissen']) {
      expect(alles).not.toContain(geheim);
    }
  });
});

describe('later alsnog instemmen met berichten via het portaal (R-037; AUD-004)', () => {
  const zonderInstemming = async () => {
    const wie = await aangevraagd();
    opslag.aanvragen = opslag.aanvragen.map((a) => ({ ...a, instemmingPortaalOp: null }));
    opslag.berichten = [];
    nu = '2027-02-10T09:00:00.000Z';
    return wie;
  };
  const geweigerd = (id: string) => ({
    handeling: 'instemmen met het portaal geweigerd',
    objecttype: 'jeugdaanvraag',
    objectId: id,
    doel: 'jeugdhulp aanvragen',
  });

  it('GC-202: de ouder die aanvroeg stemt tot het vaststellen alsnog in, na een verse toets van het gezag', async () => {
    const { id, ouder, jeugdige } = await zonderInstemming();
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({ instemmingPortaal: false, kanNogInstemmen: true });
    opslag.audit = [];
    opslag.vaststellingen = [];

    // 4. Zonder gezag, met een stille bron, vanaf twaalf jaar en voor de andere ouder bestaat de aanvraag niet.
    const dicht = async (wie: Inwoner, uitkomst: string) => {
      await expect(instemmen.stemIn(wie, id)).rejects.toEqual(new NietBeschikbaar());
      expect(regels()).toMatchObject([geweigerd(id)]);
      expect(opslag.vaststellingen.map((v) => v.uitkomst)).toEqual(uitkomst === '' ? [] : [uitkomst]);
      expect(opslag.instemmingen).toEqual([]);
      opslag.audit = [];
      opslag.vaststellingen = [];
    };
    zeg('eenhoofdig ouderlijk gezag', 'karel');
    await dicht(KAROLIEN, 'niet bevoegd');
    await dicht(KAREL, '');
    zeg('niet bereikbaar');
    await dicht(KAROLIEN, 'bron niet bereikbaar');
    aanwijzing = undefined;
    nu = '2031-04-01T09:00:00.000Z';
    await dicht(KAROLIEN, 'niet ondersteund');

    // 1. Op 2027-02-10 stemt Karolien in.
    nu = '2027-02-10T09:00:00.000Z';
    await instemmen.stemIn(KAROLIEN, id);
    expect(opslag.instemmingen).toEqual([{ aanvraag: id, ouder, tijdstip: '2027-02-10T09:00:00.000Z' }]);
    expect(opslag.vaststellingen).toMatchObject([{ aanvraag: id, handeling: 'instemmen', uitkomst: 'bevoegd' }]);
    expect(regels()).toEqual([
      {
        actor: ouder,
        actortype: 'persoon',
        handeling: 'instemmen met het portaal',
        objecttype: 'jeugdaanvraag',
        objectId: id,
        doel: 'jeugdhulp aanvragen',
        namens: jeugdige,
      },
    ]);
    expect(opslag.berichten).toEqual([]);
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({ instemmingPortaal: true, kanNogInstemmen: false });
    opslag.audit = [];

    // 2. Een tweede keer verandert er niets.
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toMatchObject({ reden: 'al ingestemd' });
    expect(regels()).toMatchObject([{ ...geweigerd(id), handeling: 'instemmen met het portaal geweigerd' }]);
    expect(opslag.instemmingen).toHaveLength(1);

    // 3. Staat het besluit vast, dan gaat het per post.
    opslag.instemmingen = [];
    opslag.vastgesteld.add(id);
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({ instemmingPortaal: false, kanNogInstemmen: false });
    opslag.audit = [];
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toMatchObject({ reden: 'al vastgesteld' });
    expect(regels()).toMatchObject([geweigerd(id)]);
    expect(opslag.instemmingen).toEqual([]);
  });

  it('een ingetrokken aanvraag (R-049): de ouder ziet de dag en de bevestiging, en instemmen kan niet meer', async () => {
    const { id, ouder } = await zonderInstemming();
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({ intrekking: null });
    opslag.ingetrokken.set(id, '2027-02-09');
    const zonderBericht = { intrekking: { ingetrokkenOp: '2027-02-09', bericht: null }, kanNogInstemmen: false };
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject(zonderBericht);
    opslag.audit = [];
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toMatchObject({ reden: 'ingetrokken' });
    expect(regels()).toMatchObject([geweigerd(id)]);
    expect(opslag.instemmingen).toEqual([]);

    opslag.berichten.push({
      id: 'bericht-in',
      aanvraag: id,
      persoon: ouder,
      soort: 'aanvraag ingetrokken',
      inhoud: {} as never,
      toegankelijkOp: nu,
    });
    expect(await eigen.bekijk(KAROLIEN)).toMatchObject([
      { besluit: null, intrekking: { ingetrokkenOp: '2027-02-09', bericht: 'bericht-in' } },
    ]);
  });

  it.each([
    ['doorgestuurd', 'doorgestuurd', 'doorgestuurd'],
    ['gesloten', 'zaak gesloten', 'zaak gesloten'],
  ] as const)('een zaak die is %s (R-095, R-096): de dag en het bericht van die keer', async (soort, bij, reden) => {
    const { id, ouder } = await zonderInstemming();
    opslag.einden.set(id, { soort, op: '2027-02-09T23:30:00.000Z' });
    const bericht = { aanvraag: id, persoon: ouder, soort: bij, inhoud: {} as never };
    // Een bericht van een eerdere keer hoort er niet bij: na een overlijden gaat er geen uit.
    opslag.berichten.push({ ...bericht, id: 'bericht-eerder', toegankelijkOp: '2027-02-08T12:00:00.000Z' });
    expect(await eigen.inzien(KAROLIEN, id)).toMatchObject({
      einde: { soort, op: '2027-02-10', bericht: null },
      kanNogInstemmen: false,
    });
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toMatchObject({ reden });
    expect(opslag.instemmingen).toEqual([]);

    opslag.berichten.push({ ...bericht, id: 'bericht-nu', toegankelijkOp: '2027-02-09T23:30:00.000Z' });
    expect(await eigen.bekijk(KAROLIEN)).toMatchObject([{ einde: { soort, op: '2027-02-10', bericht: 'bericht-nu' } }]);
  });

  it('een blokkade, een andere gemeente en een onbekend nummer: hetzelfde antwoord', async () => {
    const { id, ouder, jeugdige } = await zonderInstemming();
    await expect(instemmen.stemIn(KAROLIEN, 'JA-onbekend')).rejects.toEqual(new NietBeschikbaar());
    await expect(instemmen.stemIn(inwoner('karolien', HEUVELSTAD), 'JA-onbekend')).rejects.toEqual(
      new NietBeschikbaar(),
    );
    opslag.blokkades = [[ouder, jeugdige]];
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toEqual(new NietBeschikbaar());
    expect(regels().map((r) => r.handeling)).toEqual(Array(3).fill('instemmen met het portaal geweigerd'));
    expect(opslag.instemmingen).toEqual([]);
  });

  it('een blokkade terwijl de bron nadenkt, telt mee: niets ingestemd, en de toets zegt niet bevoegd (V-J6)', async () => {
    const { id, ouder, jeugdige } = await zonderInstemming();
    terwijlDeBronNadenkt = () => void (opslag.blokkades = [[ouder, jeugdige]]);
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toEqual(new NietBeschikbaar());
    expect(opslag.instemmingen).toEqual([]);
    expect(uitkomsten()).toEqual([['instemmen', 'eenhoofdig ouderlijk gezag', 'niet bevoegd']]);
    expect(regels()).toMatchObject([geweigerd(id)]);
    // Eerst de aanvraag, dan de ouder en het kind: dezelfde volgorde als het werk van de gemeente.
    expect(opslag.sloten).toEqual([`aanvraag:${id}`, `blokkade:${ouder}:${jeugdige}`]);
  });

  it('zonder de rol inwoner niet, en dan is er ook niets getoetst', async () => {
    const { id } = await zonderInstemming();
    await expect(instemmen.stemIn({ ...KAROLIEN, rollen: ['jeugdconsulent'] }, id)).rejects.toBeInstanceOf(GeenInwoner);
    expect(opslag.vaststellingen).toEqual([]);
  });

  it('de aanvraag is even bezet: een eigen auditregel, en niets veranderd', async () => {
    const { id } = await zonderInstemming();
    opslag.bezet.add(id);
    await expect(instemmen.stemIn(KAROLIEN, id)).rejects.toBeInstanceOf(MeldingBezet);
    expect(regels()).toMatchObject([{ handeling: 'instemmen met het portaal bezet', objectId: id }]);
    expect(opslag.instemmingen).toEqual([]);
  });
});
