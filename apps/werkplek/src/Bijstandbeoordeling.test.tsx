import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { berekeningBijAanvraagSchema } from './bff/bijstandsbeoordeling';
import {
  draagkrachtVeranderd,
  nogGeenBerekening,
  vastgelegdeBerekening,
  verouderdeBerekening,
} from './voorbeelden/berekening-bij-aanvraag';
import { aanvullingCompleet, aanvullingPerPost, aanvullingWacht } from './voorbeelden/bijstandsaanvulling';
import {
  beoordelingAfwijzen,
  beoordelingBuitenDeRoute,
  beoordelingKlaar,
  beoordelingMetGemiddelde,
  beoordelingMetMelding,
  beoordelingMetPartner,
  beoordelingMetRaadsbesluit,
  beoordelingNaPapier,
  beoordelingPartnerStemdeIn,
  beoordelingTeLaat,
  beoordelingVastgesteld,
  legeBeoordeling,
} from './voorbeelden/bijstandsbeoordeling';
import {
  bijstandszaak,
  bijstandszaakBesloten,
  bijstandszaakBuitenDeRoute,
  bijstandszaakInBehandeling,
  bijstandszaakOpPapier,
  bijstandszaakStukkenPerPost,
  bijstandszaakWachtOpStukken,
} from './voorbeelden/bijstandszaak';
import { kopBekendgemaakt } from './voorbeelden/bijstandszaakkop';
import { inkomensconsulent } from './voorbeelden/ik';
import {
  proefAllesZelfDragen,
  proefAnderePeriode,
  proefDeelZelfDragen,
  proefEerdereKostenNodig,
  proefLopendePeriode,
  proefMetAndereKosten,
  proefOnderDeDrempel,
  proefOpVerzoekVerlaagd,
  proefVoorEenStel,
  proefZonderParameters,
} from './voorbeelden/proefberekening';

// Beoordelen, rekenen en om stukken vragen (R-060, R-061 en R-063 tot en met R-067 van inkomen). De regels zelf toetst de API; hier wat het scherm vraagt,
// stuurt en toont, en dat het nooit iets invult of verstuurt wat de consulent niet zag.

const bff = gebruikNepBff();

const API = '/api/inkomen/aanvragen/IA-1';
const ZAAK = `GET ${API}`;
const BEOORDELING = `GET ${API}/beoordeling`;
const OPSLAAN = `PUT ${API}/beoordeling`;
const FEITEN = `POST ${API}/feiten`;
const RAADSBESLUIT = `POST ${API}/raadsbesluit`;
const MELDING = `POST ${API}/melding`;
const BEREKENING = `GET ${API}/berekening`;
const PROEF = `POST ${API}/proefberekening`;
const VASTLEGGEN = `POST ${API}/berekening`;
const AANVULLING = `POST ${API}/aanvulling`;
const ONTVANGST = `POST ${API}/ontvangst`;

const open = (deel = '') => {
  window.history.replaceState({}, '', `/bijstand/aanvragen/IA-1${deel}`);
  render(<App />);
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const bij = (naam: string | RegExp) =>
  screen.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent?.replace(/\s/g, ' ');
const formulier = (naam: string) => within(screen.getByRole('form', { name: naam }));
type Vak = ReturnType<typeof within>;
const vul = (f: Vak, label: string | RegExp, waarde: string) =>
  fireEvent.change(f.getByLabelText(label), { target: { value: waarde } });
const kies = (f: Vak, groep: string | RegExp, keuze: string | RegExp) =>
  fireEvent.click(within(f.getByRole('group', { name: groep })).getByRole('radio', { name: keuze }));
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));

/** Houdt elk antwoord op deze methode tegen tot de test het loslaat. */
function houdVast(methode: string): (() => void)[] {
  const wachtend: (() => void)[] = [];
  const echt = globalThis.fetch;
  vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
    const antwoord = await echt(...args);
    if (args[1]?.method === methode) await new Promise<void>((r) => wachtend.push(r));
    return antwoord;
  });
  return wachtend;
}

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
  bff.routes[ZAAK] = ok(bijstandszaakInBehandeling);
  bff.routes[BEOORDELING] = ok(legeBeoordeling);
  bff.routes[BEREKENING] = ok(nogGeenBerekening);
});

describe('de vragen (R-063)', () => {
  const VRAGEN = 'De vragen van de beoordeling';

  it('begint met één vraag zonder antwoord; de volgende komt na een ja', async () => {
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    const f = formulier(VRAGEN);
    expect(f.getAllByRole('group')).toHaveLength(1);
    expect(f.queryByRole('radio', { checked: true })).toBeNull();
    kies(f, /Doen de kosten zich voor/, 'Ja');
    expect(f.getAllByRole('group')).toHaveLength(2);
    expect(f.getAllByRole('radio', { checked: true })).toHaveLength(1);
  });

  it('opslaan: de versie die het scherm toonde, onvolledig mag, en de focus gaat naar het bericht', async () => {
    bff.routes[OPSLAAN] = ok({ ...legeBeoordeling, versie: 1, opgeslagenOp: '2027-02-16T14:05:00.000Z' });
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    kies(formulier(VRAGEN), /Doen de kosten zich voor/, 'Ja');
    klik('Beoordeling opslaan');
    expect(await screen.findByText('De beoordeling is opgeslagen als versie 1.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.id).toBe('vragen-bericht'));
    const OPEN = { antwoord: null, toelichting: '' };
    expect(lichamen(OPSLAAN)).toEqual([
      {
        versie: 0,
        kosten: { antwoord: 'ja', toelichting: '' },
        noodzaak: OPEN,
        omstandigheden: OPEN,
        uitzondering: OPEN,
      },
    ]);
  });

  it('tijdens het opslaan verandert een antwoord niet: het zou stil verdwijnen', async () => {
    bff.routes[OPSLAAN] = ok({ ...legeBeoordeling, versie: 1, opgeslagenOp: '2027-02-16T14:05:00.000Z' });
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    const nee = () =>
      within(formulier(VRAGEN).getByRole('group', { name: /Doen de kosten zich voor/ })).getByRole('radio', {
        name: 'Nee',
      }) as HTMLInputElement;
    const wachtend = houdVast('PUT');
    klik('Beoordeling opslaan');
    await waitFor(() => expect(wachtend).toHaveLength(1));
    fireEvent.click(nee());
    expect(nee().checked).toBe(false);
    wachtend[0]?.();
    expect(await screen.findByText('De beoordeling is opgeslagen als versie 1.')).toBeTruthy();
    fireEvent.click(nee());
    expect(nee().checked).toBe(true);
  });

  it('een nee zonder toelichting: de fout staat bij die vraag, en er gaat niets weg', async () => {
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    kies(formulier(VRAGEN), /Doen de kosten zich voor/, 'Nee');
    klik('Beoordeling opslaan');
    expect(await screen.findByText('Schrijf in de toelichting waarom.')).toBeTruthy();
    expect(lichamen(OPSLAAN)).toEqual([]);
  });

  it('een ander scherm was eerder (409): wat hier staat, blijft staan', async () => {
    bff.routes[OPSLAAN] = geweigerd(409, 'beoordeling veranderd');
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    kies(formulier(VRAGEN), /Doen de kosten zich voor/, 'Nee');
    vul(formulier(VRAGEN), 'Toelichting bij de kosten', 'Er is geen eigen bijdrage.');
    klik('Beoordeling opslaan');
    expect((await screen.findByRole('alert')).textContent).toMatch(/in een ander scherm opgeslagen/);
    expect(screen.getByDisplayValue('Er is geen eigen bijdrage.')).toBeTruthy();
  });

  it('een vraag die door een nee vervalt, gaat zonder antwoord mee; de toelichting blijft bewaard', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingKlaar);
    bff.routes[OPSLAAN] = ok(beoordelingAfwijzen);
    open('/beoordeling');
    await screen.findByRole('form', { name: VRAGEN });
    kies(formulier(VRAGEN), /Doen de kosten zich voor/, 'Nee');
    vul(formulier(VRAGEN), 'Toelichting bij de kosten', 'Geen eigen bijdrage.');
    klik('Beoordeling opslaan');
    expect(await screen.findByText(/voorstel om af te wijzen, vanwege de noodzaak/)).toBeTruthy();
    expect(lichamen(OPSLAAN)).toEqual([
      expect.objectContaining({
        versie: 2,
        kosten: { antwoord: 'nee', toelichting: 'Geen eigen bijdrage.' },
        noodzaak: { antwoord: null, toelichting: 'Er is een toevoeging.' },
      }),
    ]);
  });

  it('V-I13: te laat aangevraagd geeft een extra vraag, en is niet vanzelf een afwijzing', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingTeLaat);
    open('/beoordeling');
    expect(await screen.findByRole('group', { name: /Vragen de omstandigheden toch een uitzondering/ })).toBeTruthy();
    expect(screen.getByText(/De inwoner was te laat\. Dat kon tot en met 5 januari 2027/)).toBeTruthy();
    expect(screen.queryByText(/voorstel om af te wijzen/)).toBeNull();
    expect(screen.getByText(/Wacht er niet op met beslissen/)).toBeTruthy();
  });

  it('alles ja: een link naar de berekening', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingKlaar);
    open('/beoordeling');
    expect((await screen.findByRole('link', { name: 'Naar de berekening' })).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1/berekening',
    );
  });

  it('V-I16: buiten de route zijn er geen vragen, wel de gegevens', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingBuitenDeRoute);
    open('/beoordeling');
    expect(await screen.findByText('Aandacht: deze aanvraag past niet in de route.')).toBeTruthy();
    expect(screen.queryByRole('form', { name: VRAGEN })).toBeNull();
    expect(bij('Met wie de inwoner woont')).toMatch(/partner.*Vastgelegd door een medewerker/);
  });
});

describe('het besluit van de Raad (R-064)', () => {
  const FORMULIER = 'Besluit van de Raad overnemen';

  it('overnemen: leeg wijst het elk veld aan; ingevuld gaat het met het laatste volgnummer mee', async () => {
    bff.routes[RAADSBESLUIT] = ok(beoordelingMetRaadsbesluit);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: 'Besluit overnemen' }));
    const f = formulier(FORMULIER);
    fireEvent.click(f.getByRole('button', { name: 'Overnemen' }));
    expect(await f.findByText('Kies de soort toevoeging.')).toBeTruthy();
    expect(f.getAllByText('Vul een bestaande dag in.')).toHaveLength(2);
    expect(document.activeElement?.id).toBe('raad-bedrag');
    expect(lichamen(RAADSBESLUIT)).toEqual([]);

    vul(f, 'Eigen bijdrage', '424,00');
    kies(f, 'Soort toevoeging', 'Gewone toevoeging');
    kies(f, /verlaging is toegepast/, 'Ja');
    vul(f, 'Datum van het besluit', '2027-02-02');
    vul(f, /advocaat het besluit ontving/, '2027-02-04');
    vul(f, 'Kenmerk van de Raad', 'SYN-0001');
    vul(f, 'Dag waarop de gemeente het besluit ontving', '2027-02-10');
    fireEvent.click(f.getByRole('button', { name: 'Overnemen' }));
    expect(await screen.findByText('Het besluit van de Raad is overgenomen.')).toBeTruthy();
    expect(lichamen(RAADSBESLUIT)).toEqual([
      {
        gezien: 3,
        bekendOp: '2027-02-10',
        vervangt: null,
        eigenBijdrage: 42_400,
        besluit: {
          datum: '2027-02-02',
          kenmerk: 'SYN-0001',
          soort: 'gewone toevoeging',
          verlaging: true,
          ontvangenDoorAdvocaat: '2027-02-04',
        },
      },
    ]);
    expect(bij('Eigen bijdrage')).toBe('€ 424,00');
    expect(screen.getByText(/tot en met 16 maart 2027 om een nieuw besluit vragen/)).toBeTruthy();
  });

  it('opnieuw overnemen vraagt of het een verbetering of een nieuw besluit is', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingKlaar);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: 'Besluit opnieuw overnemen' }));
    fireEvent.click(formulier(FORMULIER).getByRole('button', { name: 'Overnemen' }));
    expect(await screen.findByText('Kies waarom je het opnieuw overneemt.')).toBeTruthy();
    fireEvent.click(formulier(FORMULIER).getByRole('button', { name: 'Annuleren' }));
    await waitFor(() => expect(document.activeElement?.id).toBe('raadsbesluit-vastleggen'));
  });
});

describe('de gegevens van de inwoner (R-065)', () => {
  it('het inkomen naar het gemiddelde van drie maanden: vanaf de eerste, en het vervangt het oude', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingKlaar);
    bff.routes[FEITEN] = ok(beoordelingMetGemiddelde);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: 'Inkomen verbeteren' }));
    const f = formulier('Inkomen verbeteren');
    kies(f, 'Welk inkomen telt?', 'Het gemiddelde van november 2026 tot en met januari 2027');
    vul(f, 'Netto inkomen per maand, met vakantietoeslag', '1650');
    vul(f, /te weten kwam/, '2027-02-15');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    expect(await screen.findByText(/is vastgelegd\. Wat er stond, blijft bewaard/)).toBeTruthy();
    expect(lichamen(FEITEN)).toEqual([
      {
        gezien: 4,
        bekendOp: '2027-02-15',
        vervangt: 2,
        geldtVanaf: '2026-11-01',
        waarde: { soort: 'inkomen', bedrag: 165_000, overDrieMaanden: true },
      },
    ]);
    expect(bij('Inkomen per maand')).toMatch(/€ 1\.650,00, gemiddeld over november 2026 tot en met januari 2027/);
    expect(screen.getByText(/€\s1\.800,00 in januari 2027\. Opgegeven door de inwoner/)).toBeTruthy();
  });

  it('het vermogen: een bedrag alleen als het boven de grens ligt', async () => {
    bff.routes[FEITEN] = geweigerd(422, 'grens gewijzigd');
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: 'Vermogen verbeteren' }));
    const f = formulier('Vermogen verbeteren');
    kies(f, 'Hoeveel vermogen was er?', /^Niet meer dan/);
    expect(f.queryByLabelText('Vermogen')).toBeNull();
    vul(f, /te weten kwam/, '2027-02-15');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet vastgelegd/);
    expect(lichamen(FEITEN)).toEqual([
      expect.objectContaining({ waarde: { soort: 'vermogen', getoondeGrens: 826_500, bedrag: null } }),
    ]);
  });
});

describe('een eerdere melding (R-060, V-I24)', () => {
  it('vastleggen: de dag en waar dat uit blijkt', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingTeLaat);
    bff.routes[MELDING] = ok(beoordelingMetMelding);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: 'Eerdere melding vastleggen' }));
    const f = formulier('Eerdere melding vastleggen');
    vul(f, 'Dag van de melding', '2026-12-28');
    vul(f, 'Waar blijkt dat uit?', 'Telefoonnotitie');
    const wachtend = houdVast('POST');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    await waitFor(() => expect(wachtend).toHaveLength(1));
    // Wat je na de knop nog typt, gaat niet mee; het veld neemt het dan ook niet aan.
    vul(f, 'Waar blijkt dat uit?', 'Te laat getypt');
    expect((f.getByLabelText('Waar blijkt dat uit?') as HTMLTextAreaElement).value).toBe('Telefoonnotitie');
    wachtend[0]?.();
    expect(await screen.findByText(/De inwoner was op tijd/)).toBeTruthy();
    expect(bij('Eerder gemeld op')).toBe('28 december 2026');
    expect(lichamen(MELDING)).toEqual([{ gemeldOp: '2026-12-28', reden: 'Telefoonnotitie' }]);
  });
});

describe('de berekening (R-065 tot en met R-067)', () => {
  const rekenen = async () => {
    open('/berekening');
    fireEvent.click(await screen.findByRole('button', { name: 'Rekenen' }));
  };

  it('V-I3: op proef de stappen, en pas na de knop ligt precies dat bedrag vast', async () => {
    bff.routes[PROEF] = ok(proefDeelZelfDragen);
    bff.routes[VASTLEGGEN] = ok(vastgelegdeBerekening);
    await rekenen();
    const proef = within(await screen.findByRole('region', { name: 'Proefberekening' }));
    await waitFor(() => expect(document.activeElement?.id).toBe('proefberekening'));
    const rij = (naam: string | RegExp) =>
      proef.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent?.replace(/\s/g, ' ');
    expect(rij(/^Vrijgesteld: 120% van de norm van/)).toBe('€ 1.737,66');
    expect(rij('Inkomen daarboven')).toBe('€ 62,34');
    expect(rij(/^Draagkracht uit inkomen: 50% daarvan over 12 maanden/)).toBe('€ 374,04');
    expect(rij(/^Draagkracht van 1 februari 2027 tot en met 31 januari 2028/)).toBe('€ 374,04');
    expect(proef.getByText(/voorstel om €\s49,96 toe te kennen/)).toBeTruthy();
    expect(lichamen(VASTLEGGEN)).toEqual([]);

    klik('Deze berekening vastleggen');
    expect(await screen.findByText('De berekening is vastgelegd als nummer 1.')).toBeTruthy();
    expect(lichamen(VASTLEGGEN)).toEqual([
      { andereKosten: [], eerdereKosten: null, verlaging: null, gezien: 0, bijstand: 4_996 },
    ]);
    expect(screen.queryByRole('region', { name: 'Proefberekening' })).toBeNull();
  });

  it('andere invoer: de proef verdwijnt, dus een oud bedrag is niet vast te leggen', async () => {
    bff.routes[PROEF] = ok(proefDeelZelfDragen);
    await rekenen();
    await screen.findByRole('region', { name: 'Proefberekening' });
    klik('Andere kosten toevoegen');
    expect(screen.queryByRole('button', { name: 'Deze berekening vastleggen' })).toBeNull();

    klik('Rekenen');
    expect(await screen.findByText('Vul een bedrag in, bijvoorbeeld 1.448,05.')).toBeTruthy();
    expect(lichamen(PROEF)).toHaveLength(1);

    bff.routes[PROEF] = ok(proefMetAndereKosten);
    const f = formulier('Rekenen');
    vul(f, 'Bedrag', '74,04');
    vul(f, 'Waar blijkt dat uit?', 'nota van een bril');
    klik('Rekenen');
    expect(await screen.findByText(/voorstel om €\s124,00 toe te kennen/)).toBeTruthy();
    expect(lichamen(PROEF)[1]).toEqual({
      andereKosten: [{ bedrag: 7_404, herkomst: 'nota van een bril' }],
      eerdereKosten: null,
      verlaging: null,
    });
  });

  it('tijdens het rekenen en het vastleggen verandert de invoer niet: de uitkomst hoort bij wat er staat', async () => {
    bff.routes[PROEF] = ok(proefDeelZelfDragen);
    bff.routes[VASTLEGGEN] = ok(vastgelegdeBerekening);
    open('/berekening');
    await screen.findByRole('button', { name: 'Rekenen' });
    klik('Andere kosten toevoegen');
    const f = formulier('Rekenen');
    vul(f, 'Bedrag', '10,00');
    vul(f, 'Waar blijkt dat uit?', 'Nota');
    const wachtend = houdVast('POST');
    const probeerTeWijzigen = () => {
      klik('Andere kosten toevoegen');
      klik('Andere kosten 1 weghalen');
      vul(f, 'Bedrag', '99,00');
      expect(f.getAllByRole('group')).toHaveLength(1);
      expect((f.getByLabelText('Bedrag') as HTMLInputElement).value).toBe('10,00');
    };

    klik('Rekenen');
    await waitFor(() => expect(wachtend).toHaveLength(1));
    probeerTeWijzigen();
    wachtend[0]?.();
    await screen.findByRole('region', { name: 'Proefberekening' });

    klik('Deze berekening vastleggen');
    await waitFor(() => expect(wachtend).toHaveLength(2));
    probeerTeWijzigen();
    wachtend[1]?.();
    expect(await screen.findByText('De berekening is vastgelegd als nummer 1.')).toBeTruthy();
    const kosten = [{ bedrag: 1_000, herkomst: 'Nota' }];
    expect(lichamen(VASTLEGGEN)).toEqual([
      { andereKosten: kosten, eerdereKosten: null, verlaging: null, gezien: 0, bijstand: 4_996 },
    ]);
  });

  it('V-I5: onder de drempel vraagt het scherm eerst de eerdere kosten; weigeren kan, en hoeft niet', async () => {
    bff.routes[PROEF] = ok(proefEerdereKostenNodig);
    await rekenen();
    expect(await screen.findByText(/niet boven het drempelbedrag van €\s181,00 uit\. Vul de eerdere/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deze berekening vastleggen' })).toBeNull();

    bff.routes[PROEF] = ok(proefOnderDeDrempel);
    const f = within(screen.getByRole('group', { name: 'Eerdere noodzakelijke kosten' }));
    vul(f, 'Bedrag', '50');
    vul(f, 'Waar blijkt dat uit?', 'nota van een verhuizing');
    klik('Rekenen');
    expect(await screen.findByText(/De gemeente kan daarom weigeren; dat hoeft niet/)).toBeTruthy();
    expect(lichamen(PROEF)[1]).toEqual({
      andereKosten: [],
      eerdereKosten: { bedrag: 5_000, herkomst: 'nota van een verhuizing' },
      verlaging: null,
    });
  });

  it('V-I22: loopt er een draagkrachtperiode, dan telt wat daarvan over is; op verzoek de lagere draagkracht van nu', async () => {
    bff.routes[PROEF] = ok(proefLopendePeriode);
    await rekenen();
    const proef = within(await screen.findByRole('region', { name: 'Proefberekening' }));
    const rij = (naam: string | RegExp) =>
      proef.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent?.replace(/\s/g, ' ');
    expect(rij('Draagkracht met de gegevens van nu')).toBe('€ 374,04');
    expect(rij(/^Draagkracht van 1 januari 2027 tot en met 31 december 2027, vastgesteld bij een eerder/)).toBe(
      '€ 600,00',
    );
    expect(rij('Al verbruikt door eerdere besluiten')).toBe('€ 424,00');
    expect(rij('Draagkracht die nog over is')).toBe('€ 176,00');

    bff.routes[PROEF] = ok(proefOpVerzoekVerlaagd);
    vul(formulier('Rekenen'), 'Waarom vraagt de inwoner om een lagere draagkracht?', 'Verdient minder sinds januari ');
    expect(screen.queryByRole('region', { name: 'Proefberekening' })).toBeNull();
    klik('Rekenen');
    expect(await screen.findByText('Op verzoek verlaagd: Verdient minder sinds januari')).toBeTruthy();
    expect(lichamen(PROEF)).toEqual([
      { andereKosten: [], eerdereKosten: null, verlaging: null },
      { andereKosten: [], eerdereKosten: null, verlaging: 'Verdient minder sinds januari' },
    ]);
  });

  it('V-I22: een ander besluit verbruikte daarna draagkracht: het scherm zegt hoeveel er nog over is, en waar het bleef', async () => {
    bff.routes[BEREKENING] = ok(draagkrachtVeranderd);
    open('/berekening');
    expect(await screen.findByText(/verbruikte een ander besluit draagkracht.*nog €\s50,00 over/)).toBeTruthy();
    const [eigen, ander] = screen.getAllByRole('link', { name: 'aanvraag 2027-000003' });
    expect(eigen?.getAttribute('href')).toBe('/bijstand/aanvragen/IA-3');
    expect(ander?.closest('li')?.textContent).toMatch(/74,00 bij aanvraag 2027-000003: nota van een bril/);
  });

  it('een draagkracht boven de kosten: een voorstel om af te wijzen vanwege de draagkracht', async () => {
    bff.routes[PROEF] = ok(proefAllesZelfDragen);
    await rekenen();
    expect(await screen.findByText(/voorstel om af te wijzen, vanwege de draagkracht/)).toBeTruthy();
  });

  it('V-I19: zonder beleid van de gemeente geen bedrag, wel wat er ontbreekt', async () => {
    bff.routes[PROEF] = ok(proefZonderParameters);
    await rekenen();
    expect(await screen.findByText(/nog niet vastgelegd: vrijgesteld percentage, draagkrachtpercentage/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deze berekening vastleggen' })).toBeNull();
  });

  it('er kwam intussen iets anders uit (409): niets vastgelegd, en de reden', async () => {
    bff.routes[PROEF] = ok(proefDeelZelfDragen);
    bff.routes[VASTLEGGEN] = geweigerd(409, 'uitkomst veranderd');
    await rekenen();
    fireEvent.click(await screen.findByRole('button', { name: 'Deze berekening vastleggen' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Er komt nu een ander bedrag uit/);
  });

  it('een verouderde berekening zegt dat, en blijft staan', async () => {
    bff.routes[BEREKENING] = ok(verouderdeBerekening);
    open('/berekening');
    expect(await screen.findByText('Deze berekening is verouderd.')).toBeTruthy();
    expect(screen.getByText(/voorstel om €\s49,96 toe te kennen/)).toBeTruthy();
  });

  it('een onbekend veld in het antwoord is een fout, geen half scherm', () => {
    expect(berekeningBijAanvraagSchema.safeParse({ ...nogGeenBerekening, extra: 1 }).success).toBe(false);
  });
});

describe('wat een aanvraag op papier niet zei (R-097)', () => {
  it('staat er als nog niet bekend, en is voor het eerst vast te leggen', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingNaPapier);
    bff.routes[FEITEN] = ok(legeBeoordeling);
    open('/beoordeling');
    await screen.findByRole('button', { name: 'Leefvorm vastleggen' });
    expect(bij('Inkomen per maand')).toContain('Overgenomen uit de aanvraag op papier.');
    expect(bij('Vermogen')).toContain('nog niet bekend');
    expect(screen.getByRole('button', { name: 'Inkomen verbeteren' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vermogen vastleggen' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Leefvorm vastleggen' }));
    const f = formulier('Leefvorm vastleggen');
    fireEvent.click(f.getByRole('radio', { name: 'Woont alleen' }));
    vul(f, 'Dag waarop de gemeente dit te weten kwam', '2027-02-20');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    await waitFor(() => expect(lichamen(FEITEN)).toHaveLength(1));
    expect(lichamen(FEITEN)).toEqual([
      {
        gezien: 1,
        bekendOp: '2027-02-20',
        vervangt: null,
        geldtVanaf: '2027-02-08',
        waarde: { soort: 'leefvorm', leefvorm: 'alleen' },
      },
    ]);
    expect(await screen.findByText('Met wie de inwoner woont is vastgelegd.')).toBeTruthy();
  });
});

describe('een partner bij de aanvraag (R-098 en R-099)', () => {
  const KNOP = 'Antwoord van de partner vastleggen';
  it('het antwoord ontbreekt: de consulent legt vast wat de partner tekende, en vult niets in', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingMetPartner);
    bff.routes[FEITEN] = ok(beoordelingPartnerStemdeIn);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: KNOP }));
    expect(bij('Toestemming van de partner')).toContain('nog niet bekend');
    const f = formulier(KNOP);
    expect(f.queryByRole('radio', { checked: true })).toBeNull();
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    expect(lichamen(FEITEN)).toEqual([]);
    kies(f, 'Wat schreef de partner?', 'De partner is het eens met de aanvraag');
    vul(f, /te weten kwam/, '2027-02-12');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    await waitFor(() =>
      expect(lichamen(FEITEN)).toEqual([
        {
          gezien: 3,
          bekendOp: '2027-02-12',
          vervangt: null,
          geldtVanaf: '2027-02-12',
          waarde: { soort: 'toestemming partner', toestemming: 'ja' },
        },
      ]),
    );
  });

  it('een ander antwoord komt naast het eerste, en vervangt het niet', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingPartnerStemdeIn);
    bff.routes[FEITEN] = ok(beoordelingPartnerStemdeIn);
    open('/beoordeling');
    fireEvent.click(await screen.findByRole('button', { name: KNOP }));
    expect(bij('Toestemming van de partner')).toContain('Door de partner zelf geantwoord in het portaal');
    kies(formulier(KNOP), 'Wat schreef de partner?', 'De partner is het niet eens met de aanvraag');
    vul(formulier(KNOP), /te weten kwam/, '2027-02-15');
    fireEvent.click(formulier(KNOP).getByRole('button', { name: 'Vastleggen' }));
    await waitFor(() =>
      expect(lichamen(FEITEN)).toEqual([
        expect.objectContaining({ vervangt: null, waarde: { soort: 'toestemming partner', toestemming: 'nee' } }),
      ]),
    );
  });

  it('V-I40: de berekening noemt de norm voor een stel, en dat inkomen en vermogen van beiden zijn', async () => {
    bff.routes[PROEF] = ok(proefVoorEenStel);
    open('/berekening');
    fireEvent.click(await screen.findByRole('button', { name: 'Rekenen' }));
    await screen.findByRole('region', { name: 'Proefberekening' });
    expect(bij('Inkomen per maand van de inwoner en de partner samen')).toBe('€ 2.500,00');
    expect(bij(/^Vrijgesteld: 120% van de norm van €\s2\.068,63/)).toBe('€ 2.482,356');
    expect(bij('Vermogen van de inwoner en de partner samen')).toBe('niet meer dan € 16.530,00');
    expect(screen.getByText(/voorstel om €\s390,14 toe te kennen/)).toBeTruthy();
  });

  it('heeft een van beiden al een andere periode, dan is er niet gerekend', async () => {
    bff.routes[PROEF] = ok(proefAnderePeriode);
    open('/berekening');
    fireEvent.click(await screen.findByRole('button', { name: 'Rekenen' }));
    expect(await screen.findByText(/heeft al een draagkrachtperiode die nog loopt/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Deze berekening vastleggen' })).toBeNull();
  });
});

describe('om stukken vragen (R-061 en R-063)', () => {
  it('één keer, met de stukken en een laatste dag; daarna staat de termijn stil', async () => {
    bff.routes[ZAAK] = ok({ ...bijstandszaakInBehandeling, documenten: [] });
    bff.routes[AANVULLING] = () => {
      bff.routes[ZAAK] = ok(bijstandszaakWachtOpStukken);
      return { status: 200, lichaam: aanvullingWacht };
    };
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Om stukken vragen' }));
    const f = formulier('Om stukken vragen');
    fireEvent.click(f.getByRole('button', { name: 'Vraag versturen' }));
    expect(await f.findByText('Vul een bestaande dag in.')).toBeTruthy();
    vul(f, 'Laatste dag om ze te sturen', '2027-03-15');
    fireEvent.click(f.getByRole('button', { name: 'Vraag versturen' }));
    expect(await screen.findByText(/staat in het portaal van de inwoner/)).toBeTruthy();
    expect(lichamen(AANVULLING)).toEqual([
      { stukken: ['besluit van de Raad', 'bewijs van inkomen'], uiterlijk: '2027-03-15' },
    ]);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Om stukken vragen' })).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Brief aan de inwoner' })).toBeNull();
  });

  it('na een aanvraag op papier: ook om een opgave van wat de brief niet zei, en van niets anders (R-097)', async () => {
    bff.routes[ZAAK] = ok({ ...bijstandszaakOpPapier, ontbrekendeOpgaven: ['opgave vermogen'] });
    bff.routes[AANVULLING] = () => ({ status: 200, lichaam: aanvullingPerPost });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Om stukken vragen' }));
    const f = formulier('Om stukken vragen');
    expect(f.getAllByRole<HTMLInputElement>('checkbox').map((v) => [v.parentElement?.textContent, v.checked])).toEqual([
      ['Besluit van de Raad voor Rechtsbijstand', true],
      ['Bewijs van inkomen', true],
      ['Nota van de advocaat', false],
      ['Opgave van het vermogen', true],
    ]);
    vul(f, 'Laatste dag om ze te sturen', '2027-03-15');
    fireEvent.click(f.getByRole('button', { name: 'Vraag versturen' }));
    await waitFor(() => expect(lichamen(AANVULLING)).toHaveLength(1));
    expect(lichamen(AANVULLING)[0]).toMatchObject({
      stukken: ['besluit van de Raad', 'bewijs van inkomen', 'opgave vermogen'],
    });
  });

  it('per post: de brief is af te drukken, en noemt de stukken en de laatste dag', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakStukkenPerPost);
    const print = vi.fn();
    vi.stubGlobal('print', print);
    open();
    const brief = within(await screen.findByRole('article', { name: /vraagt om stukken/ }));
    expect(brief.getByText(/tot en met 15 maart 2027/)).toBeTruthy();
    expect(brief.getAllByRole('listitem')).toHaveLength(aanvullingPerPost.brief.stukken.length);
    klik('Brief afdrukken');
    expect(print).toHaveBeenCalledOnce();
  });

  it('een stuk dat per post kwam: de dag vastleggen, bij dat stuk', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakStukkenPerPost);
    bff.routes[ONTVANGST] = ok(aanvullingCompleet);
    open();
    const naam = /^Ontvangst vastleggen: .*besluit van de raad/i;
    fireEvent.click(await screen.findByRole('button', { name: naam }));
    const f = within(screen.getByRole('form', { name: naam }));
    vul(f, /per post of aan de balie/, '2027-02-22');
    fireEvent.click(f.getByRole('button', { name: 'Vastleggen' }));
    expect(await screen.findByText(/is ontvangen op 22 februari 2027/)).toBeTruthy();
    expect(lichamen(ONTVANGST)).toEqual([{ soort: 'besluit van de Raad', ontvangenOp: '2027-02-22' }]);
  });

  it.each([
    ['nog niet opgepakt', bijstandszaak],
    ['buiten de route', bijstandszaakBuitenDeRoute],
  ])('%s: er is niets te vragen', async (_, zaak) => {
    bff.routes[ZAAK] = ok(zaak);
    open();
    await screen.findByText('Nora Synthetisch');
    expect(screen.queryByRole('button', { name: 'Om stukken vragen' })).toBeNull();
  });
});

describe('zonder toegang', () => {
  it.each([
    ['/beoordeling', BEOORDELING],
    ['/berekening', BEREKENING],
  ])('%s: niet gevonden of niet toegewezen is dezelfde zin', async (deel, route) => {
    bff.routes[route] = () => ({ status: 404 });
    open(deel);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze aanvraag is niet gevonden of niet aan jou toegewezen.',
    );
  });
});

describe('het besluit is vastgesteld: alleen nog te lezen (R-068 en R-070)', () => {
  const knoppen = () =>
    within(screen.getByRole('main'))
      .queryAllByRole('button')
      .map((k) => k.textContent);

  it('de beoordeling toont de antwoorden, zonder formulier of knop, en wijst naar wat er na het besluit komt', async () => {
    bff.routes[BEOORDELING] = ok(beoordelingVastgesteld);
    open('/beoordeling');
    await screen.findByText('Het besluit is vastgesteld.');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(knoppen()).toEqual(['Meer over dit doel']);
    expect(screen.getByText('1. Doen de kosten zich voor?').nextElementSibling?.textContent).toMatch(/^Ja/);
    const melding = screen.getByText('Het besluit is vastgesteld.').parentElement!;
    expect(within(melding).getByRole('link', { name: 'Na het besluit' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1/vervolg',
    );
  });

  it('ook als de brief nog op de post moet', async () => {
    bff.routes[BEOORDELING] = ok({
      ...beoordelingVastgesteld,
      zaakkop: { ...kopBekendgemaakt, besluit: 'vastgesteld, nog te versturen' },
    });
    open('/beoordeling');
    await screen.findByText('Het besluit is vastgesteld.');
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('de berekening is er alleen om na te kijken, en heet niet meer verouderd', async () => {
    bff.routes[BEREKENING] = ok({ ...verouderdeBerekening, zaakkop: kopBekendgemaakt });
    open('/berekening');
    await screen.findByText('Het besluit is vastgesteld.');
    expect(screen.getByRole('heading', { name: 'Vastgelegde berekening' })).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByText('Deze berekening is verouderd.')).toBeNull();
  });

  it('op het overzicht is er niet meer om stukken te vragen, en geen ontvangst vast te leggen', async () => {
    bff.routes[ZAAK] = ok(bijstandszaakBesloten);
    open();
    await screen.findByText('Het besluit is bekendgemaakt.');
    expect(screen.queryByRole('button', { name: 'Om stukken vragen' })).toBeNull();
    cleanup();
    bff.routes[ZAAK] = ok({ ...bijstandszaakBesloten, aanvulling: aanvullingWacht });
    open();
    await screen.findByRole('heading', { name: 'Ontbrekende stukken' });
    expect(screen.queryByRole('button', { name: /^Ontvangst vastleggen/ })).toBeNull();
  });
});
