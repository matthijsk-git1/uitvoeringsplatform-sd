import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TESTINWONERS } from '../../api/src/personen/adapters/testinwoners';
import { App } from './App';

// Een nep-BFF: per methode en pad een antwoord. Alles gaat via de BFF van het portaal (ADR-0026);
// het portaal ziet nooit een token of een BSN.
type Route = (init?: RequestInit) => { status: number; lichaam?: unknown; headers?: Record<string, string> };
let routes: Record<string, Route>;
let verzoeken: { methode: string; pad: string; headers: Headers; lichaam?: string }[];

beforeEach(() => {
  verzoeken = [];
  routes = {
    'GET /auth/ik': () => ({ status: 401 }),
    'GET /auth/gemeenten': () => ({
      status: 200,
      lichaam: [
        { id: 'vlietdorp', naam: 'Vlietdorp' },
        { id: 'heuvelstad', naam: 'Heuvelstad' },
      ],
    }),
  };
  vi.stubGlobal('fetch', async (pad: string, init?: RequestInit) => {
    const methode = init?.method ?? 'GET';
    verzoeken.push({
      methode,
      pad,
      headers: new Headers(init?.headers),
      ...(typeof init?.body === 'string' ? { lichaam: init.body } : {}),
    });
    const route = routes[`${methode} ${pad.split('?')[0]}`];
    if (!route) return new Response(null, { status: 404 });
    const { status, lichaam, headers } = route(init);
    return new Response(lichaam === undefined ? null : JSON.stringify(lichaam), {
      status,
      headers: { 'content-type': 'application/json', ...headers },
    });
  });
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ingelogd = () => {
  routes['GET /auth/ik'] = () => ({ status: 200, lichaam: { gemeente: 'vlietdorp', rollen: ['inwoner'] } });
};

// De eigen gegevens zoals de BFF ze geeft: de testinwoner Kees uit de tabel van de API (een persoon uit de testset
// van RvIG, B-030), zonder BSN.
const { voornamen, achternaam, geboortedatum, straat, huisnummer, postcode, woonplaats } = TESTINWONERS.kees;
const kees = {
  voornamen,
  achternaam,
  geboortedatum,
  adres: { straat, huisnummer, postcode, woonplaats },
  herkomst: 'brp',
};

const ingediend = {
  id: 'M-1',
  domein: 'wmo',
  status: 'nieuw',
  meldingsdatum: '2026-11-07',
  bevestiging: {
    regel: 'R-008',
    meldingsdatum: '2026-11-07',
    onderzoek: {
      einddatum: '2026-12-21',
      uitleg:
        'Het onderzoek moet uiterlijk op 21 december 2026 klaar zijn: zes weken na de melding van 7 november 2026 valt op een zaterdag, daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1).',
    },
    persoonlijkPlan: {
      totEnMet: '2026-11-16',
      uitleg:
        'U kunt een persoonlijk plan indienen, in elk geval tot en met 16 november 2026. Dat plan wordt bij het onderzoek betrokken (Wmo 2015, art. 2.3.2 lid 2).',
    },
    cliëntondersteuning: {
      uitleg:
        'U en uw mantelzorger kunnen gratis hulp krijgen van een cliëntondersteuner (Wmo 2015, art. 2.3.2 lid 3).',
    },
    bronnen: ['B-001', 'B-006'],
  },
};

describe('startscherm (niet ingelogd)', () => {
  it('toont de gemeenten als links naar het inloggen bij die gemeente', async () => {
    render(<App />);

    const links = await screen.findAllByRole('link', { name: /^Inloggen bij / });
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/auth/inloggen/vlietdorp', '/auth/inloggen/heuvelstad']);
    expect(screen.queryByRole('button', { name: 'Uitloggen' })).toBeNull();
  });

  it('na een geweigerde inlog (geen inwoner): een eigen melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=geweigerd');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('Het portaal is voor inwoners');
  });

  it('na een mislukte inlog: een melding', async () => {
    window.history.replaceState({}, '', '/?inloggen=mislukt');
    render(<App />);

    expect((await screen.findByRole('status')).textContent).toContain('Inloggen is niet gelukt');
  });
});

describe('melden (P1) en de ontvangstbevestiging (P2)', () => {
  beforeEach(() => {
    ingelogd();
    window.history.replaceState({}, '', '/melden');
    routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 200, lichaam: kees });
    routes['POST /api/portaal/meldingen'] = () => ({ status: 201, lichaam: ingediend });
  });

  const volgende = () => fireEvent.click(screen.getByRole('button', { name: 'Volgende stap' }));

  it('stap 1: de eigen gegevens uit de BRP, met de herkomst en waarom, niet te wijzigen', async () => {
    render(<App />);

    expect(await screen.findByText('Kees de Hoop')).toBeTruthy();
    expect(screen.getByText('Stap 1 van 3')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Uw gegevens');
    expect(screen.getByText(/komen uit de Basisregistratie Personen/).textContent).toContain('niet wijzigen');
    expect(screen.getByText('19 april 1967')).toBeTruthy();
    expect(screen.getByText("Groenewegje 135, 2515LR 's-Gravenhage")).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('een lege hulpvraag: een foutmelding bij het veld, en geen volgende stap', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();

    volgende();

    const veld = screen.getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' });
    expect(veld.getAttribute('aria-invalid')).toBe('true');
    expect(veld.getAttribute('aria-describedby')).toContain('hulpvraag-fout');
    expect(screen.getByText('Beschrijf waar u hulp bij nodig heeft.')).toBeTruthy();
    expect(screen.getByText('Stap 2 van 3')).toBeTruthy();
  });

  it('nakijken, wijzigen en versturen: een melding voor zichzelf, met de CSRF-header en zonder BSN', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: hulp bij het huishouden' } });
    volgende();

    expect(screen.getByText('Stap 3 van 3')).toBeTruthy();
    expect(screen.getByText('Synthetisch: hulp bij het huishouden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Wijzigen uw hulpvraag' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '  Synthetisch: hulp bij het koken  ' } });
    volgende();
    expect(screen.getByText('Synthetisch: hulp bij het koken')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));

    expect(await screen.findByRole('heading', { name: 'Uw melding is ontvangen' })).toBeTruthy();
    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/portaal/meldingen');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({
      hulpvraag: 'Synthetisch: hulp bij het koken',
      melding: { voor: 'zichzelf' },
      instemmingPortaal: false,
    });
    expect(post?.lichaam).not.toMatch(/\d{9}/);
  });

  it('instemming met berichten via het portaal: standaard uit; alleen als de inwoner het aanvinkt (Awb 2:8)', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();

    const vakje = screen.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via dit portaal' });
    expect((vakje as HTMLInputElement).checked).toBe(false);
    fireEvent.click(vakje);
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));
    await screen.findByRole('heading', { name: 'Uw melding is ontvangen' });

    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(JSON.parse(post?.lichaam ?? '')).toMatchObject({ instemmingPortaal: true });
  });

  it('de bevestiging: meldingsdatum, uiterste datum, persoonlijk plan en cliëntondersteuning (R-008)', async () => {
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));
    await screen.findByRole('heading', { name: 'Uw melding is ontvangen' });

    expect(screen.getByText('7 november 2026')).toBeTruthy();
    expect(screen.getByText('21 december 2026')).toBeTruthy();
    expect(screen.getByText('16 november 2026')).toBeTruthy();
    expect(screen.getByText(/een persoonlijk plan indienen, in elk geval tot en met 16 november 2026/)).toBeTruthy();
    expect(screen.getByText(/U en uw mantelzorger kunnen gratis hulp/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe('/meldingen/M-1');
  });

  it('lukt versturen niet, dan een melding en blijft het antwoord staan', async () => {
    routes['POST /api/portaal/meldingen'] = () => ({ status: 422 });
    render(<App />);
    await screen.findByText('Kees de Hoop');
    volgende();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch' } });
    volgende();
    fireEvent.click(screen.getByRole('button', { name: 'Melding versturen' }));

    expect((await screen.findByRole('alert')).textContent).toContain('kon niet worden verstuurd');
    expect(screen.getByText('Synthetisch')).toBeTruthy();
  });

  it('kent de BRP de inwoner niet, dan geen melding via het portaal', async () => {
    routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 404 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('niet gevonden in de Basisregistratie');
    expect(screen.queryByRole('button', { name: 'Volgende stap' })).toBeNull();
  });
});

describe('mijn zaken (P3)', () => {
  beforeEach(() => ingelogd());

  it('de eigen meldingen met status en uiterste datum, en een link naar melden', async () => {
    routes['GET /api/portaal/meldingen'] = () => ({
      status: 200,
      lichaam: [
        {
          id: 'M-2',
          meldingsdatum: '2026-11-07',
          status: 'nieuw',
          onderzoekstermijn: { einddatum: '2026-12-21', uitleg: 'x' },
        },
        {
          id: 'M-1',
          meldingsdatum: '2026-10-20',
          status: 'in behandeling',
          onderzoekstermijn: { einddatum: '2026-12-01', uitleg: 'y' },
        },
      ],
    });
    render(<App />);

    const lijst = await screen.findByRole('list', { name: 'Uw meldingen' });
    const links = within(lijst).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Melding van 7 november 2026', '/meldingen/M-2'],
      ['Melding van 20 oktober 2026', '/meldingen/M-1'],
    ]);
    expect(within(lijst).getByText('in behandeling')).toBeTruthy();
    expect(within(lijst).getByText('1 december 2026')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Een nieuwe melding doen' }).getAttribute('href')).toBe('/melden');
  });

  it('nog geen meldingen', async () => {
    routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    expect(await screen.findByText('U heeft nog geen meldingen.')).toBeTruthy();
  });

  it('één melding: status, termijn met uitleg en hulpvraag; zonder verstrekt verslag geen link (ADR-0028)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-10-20',
        status: 'in behandeling',
        onderzoekstermijn: {
          einddatum: '2026-12-01',
          uitleg: 'Het onderzoek moet uiterlijk op 1 december 2026 klaar zijn.',
        },
        hulpvraag: 'Synthetische hulpvraag',
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Melding van 20 oktober 2026' })).toBeTruthy();
    expect(screen.getByText('Het onderzoek moet uiterlijk op 1 december 2026 klaar zijn.')).toBeTruthy();
    expect(screen.getByText('Synthetische hulpvraag')).toBeTruthy();
    expect(screen.getByText('Er is nog geen verslag.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Bekijk het verslag van het onderzoek' })).toBeNull();
  });

  it('documenten die de consulent deelde: een link om op te halen, met soort, onderwerp, type en grootte (R-018)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-10-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2026-12-01', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
      },
    });
    routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({
      status: 200,
      lichaam: [
        {
          id: 'DOC-3',
          soort: 'offerte',
          onderwerp: 'traplift',
          mediatype: 'application/pdf',
          grootte: 122_880,
          gedeeldOp: '2026-10-30T10:00:00.000Z',
        },
      ],
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Offerte: traplift' });
    expect(link.getAttribute('href')).toBe('/api/portaal/meldingen/M-1/documenten/DOC-3');
    expect(link.parentElement?.textContent).toContain('(PDF, 120 kB, gedeeld op 30 oktober 2026)');
  });

  it('persoonlijk plan: de datum, wat al binnen is, en indienen met de CSRF-header (R-020, R-VB3)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-11-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
      },
    });
    routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = () => ({
      status: 201,
      lichaam: { melding: 'M-1', document: 'DOC-1', ontvangenOp: '2026-12-01T09:00:00.000Z' },
    });
    render(<App />);

    expect(
      await screen.findByText(/in elk geval tot en met 27 november 2026; ook daarna nemen we uw plan aan/),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Plan versturen' }));
    expect(screen.getByText('Kies eerst een bestand.')).toBeTruthy();

    const veld = screen.getByLabelText('Kies uw plan');
    const bestand = new File(['%PDF-1.7 synthetisch'], 'plan.pdf', { type: 'application/pdf' });
    fireEvent.change(veld, { target: { files: [bestand] } });
    fireEvent.click(screen.getByRole('button', { name: 'Plan versturen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw persoonlijk plan is verstuurd.');
    expect(screen.getByText('Uw persoonlijk plan is ontvangen op 1 december 2026.')).toBeTruthy();
    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({ inhoud: btoa('%PDF-1.7 synthetisch') });
  });

  it('persoonlijk plan: een bestand van het verkeerde type geeft een foutmelding bij het veld', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-11-20',
        status: 'nieuw',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
      },
    });
    routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = () => ({ status: 422 });
    render(<App />);
    await screen.findByRole('button', { name: 'Plan versturen' });

    fireEvent.change(screen.getByLabelText('Kies uw plan'), {
      target: { files: [new File(['MZ'], 'plan.exe', { type: 'application/octet-stream' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Plan versturen' }));

    expect(await screen.findByText('Alleen PDF, JPEG of PNG, hoogstens 5 MB.')).toBeTruthy();
    expect(screen.getByLabelText('Kies uw plan').getAttribute('aria-invalid')).toBe('true');
  });

  it('berichten: de ontvangstbevestiging als bericht, en het bericht zelf met de datums (R-021, GC-051)', async () => {
    window.history.replaceState({}, '', '/berichten');
    routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        { id: 'B-M-1', melding: 'M-1', soort: 'ontvangstbevestiging', toegankelijkOp: '2026-11-20T13:00:00.000Z' },
      ],
    });
    routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Ontvangstbevestiging van 20 november 2026' });
    expect(link.getAttribute('href')).toBe('/berichten/B-M-1');
    cleanup();

    window.history.replaceState({}, '', '/berichten/B-M-1');
    routes['GET /api/portaal/berichten/B-M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'B-M-1',
        melding: 'M-1',
        soort: 'ontvangstbevestiging',
        toegankelijkOp: '2026-11-20T13:00:00.000Z',
        inhoud: {
          meldingsdatum: '2026-11-20',
          onderzoek: { einddatum: '2027-01-04', uitleg: 'Onderzoek uitleg.' },
          persoonlijkPlan: { totEnMet: '2026-11-27', uitleg: 'Plan uitleg.' },
          cliëntondersteuning: { uitleg: 'Ondersteuning uitleg.' },
        },
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw melding is ontvangen' })).toBeTruthy();
    expect(screen.getByText('4 januari 2027')).toBeTruthy();
    expect(screen.getByText('27 november 2026')).toBeTruthy();
  });

  it('kennisgeving per e-mail: opslaan met de CSRF-header; aanmelden zonder geldig adres geeft een foutmelding', async () => {
    window.history.replaceState({}, '', '/berichten');
    routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    let antwoord = { status: 422 } as { status: number; lichaam?: unknown };
    routes['PUT /api/portaal/kennisgeving'] = () => antwoord;
    render(<App />);
    await screen.findByText('Er zijn nog geen berichten.');

    fireEvent.click(await screen.findByRole('button', { name: 'Opslaan' }));
    expect(await screen.findByText('Vul een geldig e-mailadres in, of vink de e-mail uit.')).toBeTruthy();

    antwoord = {
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    };
    fireEvent.change(screen.getByLabelText('Uw e-mailadres'), { target: { value: 'kees.dehoop@example.org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw voorkeur is opgeslagen.');
    const put = verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(put?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });

  // KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel een bericht en een melding bij de voorkeur.
  it('na een herstel: het bericht in de lijst en het bericht zelf, zonder melding', async () => {
    window.history.replaceState({}, '', '/berichten');
    routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        {
          id: 'B-HERSTEL-1',
          melding: null,
          soort: 'voorkeur opnieuw instellen',
          toegankelijkOp: '2026-11-14T10:00:00.000Z',
        },
      ],
    });
    routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: true },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Uw keuze voor e-mail van 14 november 2026' });
    expect(link.getAttribute('href')).toBe('/berichten/B-HERSTEL-1');
    cleanup();

    const tekst =
      'We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. ' +
      'Stel die opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". ' +
      'Tot u dat doet, sturen we u geen e-mail als er een nieuw bericht voor u klaarstaat.';
    window.history.replaceState({}, '', '/berichten/B-HERSTEL-1');
    routes['GET /api/portaal/berichten/B-HERSTEL-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'B-HERSTEL-1',
        melding: null,
        soort: 'voorkeur opnieuw instellen',
        toegankelijkOp: '2026-11-14T10:00:00.000Z',
        inhoud: { tekst },
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Stel uw keuze voor e-mail opnieuw in' })).toBeTruthy();
    expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Bekijk uw melding' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Naar uw keuze voor e-mail' }).getAttribute('href')).toBe(
      '/berichten#kennisgeving',
    );
  });

  it('na een herstel: een melding bij de keuze voor e-mail, tot die is opgeslagen', async () => {
    window.history.replaceState({}, '', '/berichten');
    routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: true },
    });
    routes['PUT /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    expect(await screen.findByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw voorkeur is opgeslagen.');
    expect(screen.queryByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeNull();
    const put = verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });

  it('nog geen gedeelde documenten: een zin, geen lijst', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-10-20',
        status: 'nieuw',
        onderzoekstermijn: { einddatum: '2026-12-01', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
      },
    });
    routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    expect(await screen.findByText('Er zijn nog geen documenten met u gedeeld.')).toBeTruthy();
  });

  it('een melding met een verstrekt verslag: een link naar het verslag', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-09-28',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2026-11-09', uitleg: 'Synthetische uitleg.' },
        hulpvraag: 'Synthetische hulpvraag',
        verslagVerstrekt: true,
        aanvragenMogelijk: { mogelijk: true, reden: 'onderzoek uitgevoerd' },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
      },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Bekijk het verslag van het onderzoek' });
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/verslag');
    expect(screen.getByText('U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).')).toBeTruthy();
  });

  it('het verslag: de versie, de dag van verstrekken en de zeven onderwerpen, met niet van toepassing en reden (GC-065)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    const onderwerp = (letter: string) => ({
      letter,
      wettekst: `wettekst ${letter};`,
      stand: letter === 'd' ? 'niet van toepassing' : 'ingevuld',
      inhoud: letter === 'd' ? null : `Synthetisch onderwerp ${letter}`,
      nietVanToepassingReden: letter === 'd' ? 'Geen mantelzorger' : null,
      herkomst: 'gesprek 2026-10-19',
    });
    routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
      status: 200,
      lichaam: {
        melding: 'M-1',
        verslag: 'V-1',
        versie: 2,
        verstrektOp: '2026-10-26T09:00:00.000Z',
        onderwerpen: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(onderwerp),
        reactie: null,
        correctieverzoeken: [],
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' })).toBeTruthy();
    // De versie (plan-werkplek-zaak-en-verslag.md, "Portaal: één regel erbij"): na een correctie ziet de inwoner zo
    // dat er iets is veranderd.
    const waarde = (begrip: string) =>
      screen.getAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;
    expect(waarde('Versie')).toBe('2');
    expect(waarde('Met u gedeeld op')).toBe('26 oktober 2026');
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent)
        .filter((t) => t?.startsWith('Onderwerp')),
    ).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((l) => `Onderwerp ${l}`));
    expect(screen.getByText('Synthetisch onderwerp a')).toBeTruthy();
    expect(screen.getByText('Niet van toepassing: Geen mantelzorger')).toBeTruthy();
  });

  it('reageren: alleen "klopt het verslag?" is verplicht; de reactie gaat met de CSRF-header naar de API (R-015)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
      status: 200,
      lichaam: {
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        verstrektOp: '2026-10-26T09:00:00.000Z',
        onderwerpen: [],
        reactie: null,
        correctieverzoeken: [],
      },
    });
    routes['POST /api/portaal/meldingen/M-1/verslag/reactie'] = () => ({
      status: 201,
      lichaam: {
        reactie: {
          verslag: 'klopt',
          oplossing: 'niet eens',
          aanvraag: 'niet opgegeven',
          tijdstip: '2026-10-28T10:00:00.000Z',
        },
      },
    });
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });

    fireEvent.click(screen.getByRole('button', { name: 'Reactie versturen' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Geef aan of het verslag klopt.');

    fireEvent.click(screen.getByRole('radio', { name: 'Ja, het verslag klopt' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Nee, ik ben het niet eens' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reactie versturen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw reactie is opgeslagen.');
    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({ verslag: 'klopt', oplossing: 'niet eens' });
  });

  it('correctie vragen: een tekst is verplicht; het verzoek gaat met de CSRF-header naar de API (R-017, GC-058)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
      status: 200,
      lichaam: {
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        verstrektOp: '2026-10-26T09:00:00.000Z',
        onderwerpen: [],
        reactie: null,
        correctieverzoeken: [],
      },
    });
    routes['POST /api/portaal/meldingen/M-1/verslag/correcties'] = () => ({
      status: 201,
      lichaam: {
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        correctieverzoek: 'CV-1',
        status: 'open',
        ingediendOp: '2026-10-28T10:00:00.000Z',
      },
    });
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });

    fireEvent.click(screen.getByRole('button', { name: 'Correctie vragen' }));
    const veld = screen.getByRole('textbox', { name: 'Wat moet er anders in het verslag?' });
    expect(veld.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Schrijf op wat er anders moet.')).toBeTruthy();
    expect(verzoeken.some((v) => v.methode === 'POST')).toBe(false);

    fireEvent.change(veld, { target: { value: ' Ik woon niet alleen, ik woon samen. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Correctie vragen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw correctieverzoek is verstuurd.');
    const post = verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({ tekst: 'Ik woon niet alleen, ik woon samen.' });
    const link = screen.getByRole('link', { name: 'Uw correctieverzoek van 28 oktober 2026' });
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/correcties/CV-1');
    expect(link.parentElement?.textContent).toContain('open, de consulent bekijkt uw verzoek');
  });

  it('een correctieverzoek dat niet is overgenomen: de eigen tekst, de status en de volledige uitleg (GC-061)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/correcties/CV-1');
    routes['GET /api/portaal/meldingen/M-1/verslag/correcties/CV-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'CV-1',
        melding: 'M-1',
        versie: 1,
        tekst: 'Die algemene voorziening past niet bij mij',
        ingediendOp: '2026-10-28T10:00:00.000Z',
        status: 'niet overgenomen',
        uitleg: 'Dit is een professionele afweging, geen feitelijke fout.',
        nieuweVersie: null,
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw correctieverzoek' })).toBeTruthy();
    expect(screen.getByText('Die algemene voorziening past niet bij mij')).toBeTruthy();
    expect(screen.getByText('niet overgenomen, met uitleg')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Uitleg van de consulent' })).toBeTruthy();
    expect(screen.getByText('Dit is een professionele afweging, geen feitelijke fout.')).toBeTruthy();
  });

  it('een correctieverzoek dat niet van u is of niet bestaat: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/correcties/CV-9');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Dit correctieverzoek kunt u niet bekijken.');
  });

  it('geen verstrekt verslag of niet van u: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Er is nog geen verslag dat u kunt bekijken.');
  });

  it('een melding die niet van u is of niet bestaat: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-9');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Deze melding is niet gevonden.');
  });

  it('uitloggen: met de CSRF-header, daarna naar de uitlog-URL van de realm', async () => {
    routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: [] });
    routes['POST /auth/uitloggen'] = () => ({ status: 200, lichaam: { uitlogUrl: 'http://kc/logout' } });
    const navigeer = vi.fn();
    render(<App navigeer={navigeer} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uitloggen' }));

    await vi.waitFor(() => expect(navigeer).toHaveBeenCalledWith('http://kc/logout'));
    expect(verzoeken.find((v) => v.pad === '/auth/uitloggen')?.headers.get('X-Werkplek')).toBe('1');
  });
});

// ADR-0033, aanvulling 2026-11-14 (besluit Matthijs 2026-12-04): bij een 503 omdat de melding even bezet is, toont het
// portaal een eigen tekst, zoals de werkplek. Er is niets opgeslagen; met Retry-After staat erbij wanneer het opnieuw kan.
describe('even bezet (503)', () => {
  beforeEach(() => ingelogd());

  const verslag = () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
      status: 200,
      lichaam: {
        melding: 'M-1',
        verslag: 'V-1',
        versie: 1,
        verstrektOp: '2026-10-26T09:00:00.000Z',
        onderwerpen: [],
        reactie: null,
        correctieverzoeken: [],
      },
    });
  };
  const bezet = (seconden?: string) => () => ({
    status: 503,
    ...(seconden === undefined ? {} : { headers: { 'retry-after': seconden } }),
  });

  it('reageren: niet opgeslagen, opnieuw over het aantal seconden uit Retry-After', async () => {
    verslag();
    routes['POST /api/portaal/meldingen/M-1/verslag/reactie'] = bezet('2');
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });

    fireEvent.click(screen.getByRole('radio', { name: 'Ja, het verslag klopt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reactie versturen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Uw melding is even bezet. Uw reactie is niet opgeslagen; probeer het over 2 seconden opnieuw.',
    );
    expect(screen.getByRole('radio', { name: 'Ja, het verslag klopt' })).toHaveProperty('checked', true);
  });

  it('correctie vragen: niet verstuurd, de tekst blijft staan', async () => {
    verslag();
    routes['POST /api/portaal/meldingen/M-1/verslag/correcties'] = bezet('1');
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });

    const veld = screen.getByRole('textbox', { name: 'Wat moet er anders in het verslag?' });
    fireEvent.change(veld, { target: { value: 'Ik woon samen.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Correctie vragen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Uw melding is even bezet. Uw correctieverzoek is niet verstuurd; probeer het over 1 seconde opnieuw.',
    );
    expect(veld).toHaveProperty('value', 'Ik woon samen.');
  });

  it('persoonlijk plan: niet verstuurd; zonder Retry-After "zo opnieuw"', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        meldingsdatum: '2026-11-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
      },
    });
    routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: [] });
    routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = bezet();
    render(<App />);
    await screen.findByRole('button', { name: 'Plan versturen' });

    fireEvent.change(screen.getByLabelText('Kies uw plan'), {
      target: { files: [new File(['%PDF-1.7 synthetisch'], 'plan.pdf', { type: 'application/pdf' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Plan versturen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Uw melding is even bezet. Uw plan is niet verstuurd; probeer het zo opnieuw.',
    );
    expect(screen.queryByText(/Uw persoonlijk plan is ontvangen op/)).toBeNull();
  });
});
