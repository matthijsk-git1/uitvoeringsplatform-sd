import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Verdeelgevolgen, Verdeeloverzicht } from './bff/verdeelregel';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerder, teamleider } from './voorbeelden/ik';
import { verdelingNogNiets, verdelingNoord, verdelingOpWijk } from './voorbeelden/verdeelregel';

// Hoe een team nieuwe meldingen verdeelt, op `/beheer/inrichting/verdeelregel/:team` (R-076, ADR-0052). Vóór het opslaan staat er wie er meedoet en
// wat er met de meldingen gebeurt; de API toetst alles en weigert met een vaste reden, ook als een collega eerder was.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/verdeelregel';
const NOORD = `${PAD}/noord`;

const open = (team = 'noord') => {
  window.history.replaceState({}, '', `/beheer/inrichting/verdeelregel/${team}`);
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const dag = () => screen.getByLabelText<HTMLInputElement>('Gaat in op', { exact: false, selector: 'input' });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: RegExp) => fireEvent.click(screen.getByRole('radio', { name: naam }));
const posts = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === pad).map((v) => v.body);
const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

const kijkNa = async (ingangsdag = '2026-12-15', keuze = /^Op aantal zaken/) => {
  await kaart('Wijzigen');
  kies(keuze);
  fireEvent.change(dag(), { target: { value: ingangsdag } });
  klik('Wijziging nakijken');
};
const vraag = () => screen.findByRole('region', { name: /verdelen vanaf .*\?$/ });
const metStand = (stand: Partial<Verdeeloverzicht>) => {
  bff.routes[`GET ${NOORD}`] = ok({ ...verdelingNoord, ...stand });
};
const metGevolgen = (gevolgen: Verdeelgevolgen, pad = NOORD) => {
  bff.routes[`POST ${pad}/gevolgen`] = ok(gevolgen);
};
const VIER: Verdeelgevolgen = {
  consulenten: { doenMee: 2, afwezig: 1, nooitIngelogd: 1 },
  meldingen: { krijgenConsulent: 3, blijvenLiggen: 1 },
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${NOORD}`] = ok(verdelingNoord);
  bff.routes[`GET ${PAD}/zuid`] = ok(verdelingOpWijk);
  bff.routes[`GET ${PAD}/oost`] = ok(verdelingNogNiets);
  metGevolgen(VIER);
});

describe('hoe een team verdeelt', () => {
  it('de kop, de weg terug, het doel, en wat er nu geldt', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Verdeelregel van Team Noord' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    expect((await kaart('Geldt nu')).textContent).toContain(
      'Niet automatisch. De teamleider wijst elke nieuwe melding toe.',
    );
  });

  it('wat gepland staat, en wat er veranderde, met wie en in Nederlandse tijd', async () => {
    open();
    await kaart('Gepland');
    expect(rijen('Gepland').map((r) => r.slice(0, 2))).toEqual([['1 januari 2027', 'Op aantal zaken']]);
    expect(rijen('Laatste wijzigingen')).toEqual([
      ['Op aantal zaken', '1 januari 2027', '13 november 2026 om 15:20', 'Bram Synthetisch'],
      ['Geplande wijziging ingetrokken', '1 december 2026', '13 november 2026 om 15:15', 'Bram Synthetisch'],
      ['Op aantal zaken', '1 december 2026', '12 november 2026 om 14:30', '1a2b3c4d-0000-4000-8000-000000000022'],
      ['Niet automatisch', '10 november 2026', '10 november 2026 om 09:30', 'Technisch beheer, buiten de werkplek om'],
      ['Op wijk', 'Stond er al', 'Voordat het platform dit bijhield', 'Niet bekend'],
    ]);
  });

  it('op wijk: dat staat er, het is niet te kiezen, en er is niets vooraf gekozen', async () => {
    open('zuid');
    expect((await kaart('Geldt nu')).textContent).toContain('Op wijk. De consulent van de wijk krijgt');
    expect((await kaart('Wijzigen')).textContent).toContain('kan alleen de leverancier dit team weer op wijk zetten');
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((r) => [r.value, r.checked])).toEqual([
      ['caseload', false],
      ['geen', false],
    ]);
  });

  it('nog niets vastgelegd', async () => {
    open('oost');
    expect((await kaart('Laatste wijzigingen')).textContent).toContain('Er is nog niets vastgelegd.');
    expect(screen.queryByRole('region', { name: 'Gepland' })).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan kiezen hoe een team verdeelt.'],
    [404, 'Dit team bestaat niet (meer), of het is geen team van de Wmo.'],
    [500, 'De verdeelregel kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder formulier', async (status, tekst) => {
    bff.routes[`GET ${NOORD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('kiezen hoe een team verdeelt', () => {
  it('eerst wie er meedoet en wat er met de meldingen gebeurt, daarna pas opslaan, met de versie van het scherm', async () => {
    bff.routes[`POST ${NOORD}`] = ok({});
    open();
    await kijkNa();
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Op aantal zaken verdelen vanaf 15 december 2026?');
    expect(tekst).toContain('Tot die dag verdeelt het team niet automatisch, daarna op aantal zaken.');
    expect(tekst).toContain('Op 1 januari 2027 gaat daarna in wat er al gepland staat.');
    expect(tekst).toContain(
      'Op die dag doen 2 consulenten mee. Van de anderen: 1 is dan afwezig en 1 logde nog nooit in.',
    );
    expect(tekst).toContain(
      'Er liggen nu 4 nieuwe meldingen zonder consulent. Wat er op die dag nog ligt, krijgt dan een consulent: nu 3 meldingen. ' +
        '1 blijft bij de teamleider.',
    );
    expect(posts(`${NOORD}/gevolgen`)).toEqual([{ soort: 'caseload', ingangsdag: '2026-12-15' }]);
    expect(posts(NOORD)).toEqual([]);

    klik('Ja, wijzigen');
    expect(
      await screen.findByText('Vastgelegd: Team Noord verdeelt vanaf 15 december 2026 op aantal zaken.'),
    ).toBeTruthy();
    expect(posts(NOORD)).toEqual([{ soort: 'caseload', ingangsdag: '2026-12-15', versie: 5 }]);
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === NOORD)).toHaveLength(2);
    expect(dag().value).toBe('');
  });

  const niemand = { doenMee: 0, afwezig: 2, nooitIngelogd: 0 };
  it.each<[string, Verdeelgevolgen, string]>([
    [
      'niemand doet mee',
      { consulenten: niemand, meldingen: { krijgenConsulent: 0, blijvenLiggen: 2 } },
      'Op die dag doet geen consulent mee, dus de teamleider wijst dan alles toe. Van de anderen: 2 zijn dan afwezig. Er liggen ' +
        'nu 2 nieuwe meldingen zonder consulent. Die wijst de teamleider toe.',
    ],
    [
      'er ligt niets',
      {
        consulenten: { doenMee: 1, afwezig: 0, nooitIngelogd: 0 },
        meldingen: { krijgenConsulent: 0, blijvenLiggen: 0 },
      },
      'Op die dag doet 1 consulent mee. Er ligt nu geen nieuwe melding zonder consulent.',
    ],
    [
      'er ligt er een',
      { consulenten: null, meldingen: { krijgenConsulent: 1, blijvenLiggen: 0 } },
      'Er ligt nu 1 nieuwe melding zonder consulent. Ligt die er dan nog, dan krijgt ze op die dag een consulent.',
    ],
  ])('%s', async (_wat, gevolgen, tekst) => {
    metGevolgen(gevolgen);
    open();
    await kijkNa();
    expect((await vraag()).textContent).toContain(tekst);
  });

  it('stoppen op een dag waar al iets gepland staat: dat vervalt', async () => {
    metGevolgen({ consulenten: null, meldingen: { krijgenConsulent: 0, blijvenLiggen: 4 } });
    metStand({ nu: 'caseload', gepland: [{ ingangsdag: '2027-01-01', soort: 'caseload' }] });
    open();
    await kijkNa('2027-01-01', /^Niet automatisch/);
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Tot die dag verdeelt het team op aantal zaken, daarna niet automatisch.');
    expect(tekst).toContain('Wat er al voor deze dag gepland staat, vervalt.');
    expect(tekst).toContain('Wat al een consulent heeft, houdt die.');
    expect(tekst).not.toContain('doet geen consulent mee');
  });

  it('zonder keuze of dag: er gaat niets naar de API, en de focus gaat naar wat ontbreekt', async () => {
    open('zuid');
    await kaart('Wijzigen');
    klik('Wijziging nakijken');
    expect(await screen.findByText('Kies hoe het team verdeelt.')).toBeTruthy();
    expect(screen.getByText('Vul een bestaande dag in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.contains(screen.getByRole('group'))).toBe(true));
    kies(/^Niet automatisch/);
    klik('Wijziging nakijken');
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.'],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.'],
  ])('bij het nakijken geweigerd met "%s": in woorden bij de dag', async (reden, tekst) => {
    bff.routes[`POST ${NOORD}/gevolgen`] = geweigerd(422, reden);
    open();
    await kijkNa();
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    expect(posts(NOORD)).toEqual([]);
  });

  it('was een collega eerder (409), dan staat de nieuwe stand er, met de melding en zonder open vraag', async () => {
    bff.routes[`POST ${NOORD}`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kijkNa();
    await vraag();
    metStand({ nu: 'caseload', gepland: [], versie: 6 });
    klik('Ja, wijzigen');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Er is niets veranderd. Een collega wijzigde dit intussen. Op deze pagina staat nu wat er geldt. Kijk of je wijziging nog ' +
        'klopt, en leg haar dan opnieuw vast.',
    );
    expect((await kaart('Geldt nu')).textContent).toContain('Op aantal zaken.');
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    // De invoer blijft staan, en de volgende poging stuurt de nieuwe versie mee.
    expect(dag().value).toBe('2026-12-15');
    bff.routes[`POST ${NOORD}`] = ok({});
    klik('Wijziging nakijken');
    await vraag();
    klik('Ja, wijzigen');
    await screen.findByText(/^Vastgelegd:/);
    expect(posts(NOORD).at(-1)).toEqual({ soort: 'caseload', ingangsdag: '2026-12-15', versie: 6 });
  });

  it('annuleren wijzigt niets, en een andere dag sluit de vraag', async () => {
    open();
    await kijkNa();
    await vraag();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    klik('Wijziging nakijken');
    await vraag();
    fireEvent.change(dag(), { target: { value: '2026-12-16' } });
    expect(screen.queryByRole('button', { name: 'Ja, wijzigen' })).toBeNull();
    expect(posts(NOORD)).toEqual([]);
  });
});

describe('een geplande keuze intrekken', () => {
  it('na de vraag, met de dag en de versie in het verzoek', async () => {
    bff.routes[`POST ${NOORD}/intrekken`] = ok({});
    open();
    await kaart('Gepland');
    klik('Wijziging van 1 januari 2027 intrekken');
    expect(await screen.findByRole('region', { name: 'Wijziging van 1 januari 2027 intrekken?' })).toBeTruthy();
    metStand({ gepland: [] });
    klik('Ja, intrekken');
    expect(await screen.findByText('De wijziging van 1 januari 2027 gaat niet door.')).toBeTruthy();
    expect(posts(`${NOORD}/intrekken`)).toEqual([{ ingangsdag: '2027-01-01', versie: 5 }]);
    expect(screen.queryByRole('region', { name: 'Gepland' })).toBeNull();
  });

  it('trok een collega haar al in (409), dan staat dat er, ook al is er niets meer gepland', async () => {
    bff.routes[`POST ${NOORD}/intrekken`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kaart('Gepland');
    klik('Wijziging van 1 januari 2027 intrekken');
    metStand({ gepland: [], versie: 6 });
    klik('Ja, intrekken');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect(screen.queryByRole('button', { name: 'Ja, intrekken' })).toBeNull();
  });
});
