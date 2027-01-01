import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { documenten } from './voorbeelden/documenten';
import { aanvraagWachtOpAanvulling, nogGeenAanvraag, oudeAanvraag } from './voorbeelden/aanvraag';
import { afgerondeZaak, oudeZaak, zaak } from './voorbeelden/zaak';

// Eén eigen melding (`/meldingen/:id`), met de gedeelde documenten en het persoonlijk plan.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen/M-1/aanvraag'] = () => ({ status: 200, lichaam: nogGeenAanvraag });
  });

  it('één melding: status, termijn met uitleg en hulpvraag; zonder verstrekt verslag geen link (ADR-0028)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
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
        bewaartermijn: null,
        einde: null,
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Melding van 20 oktober 2026' })).toBeTruthy();
    expect(screen.getByText('2026-000001')).toBeTruthy();
    expect(screen.getByText('Het onderzoek moet uiterlijk op 1 december 2026 klaar zijn.')).toBeTruthy();
    expect(screen.getByText('Synthetische hulpvraag')).toBeTruthy();
    expect(screen.getByText('Er is nog geen verslag.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Bekijk het verslag van het onderzoek' })).toBeNull();
  });

  it('documenten die de consulent deelde: een link om op te halen, met soort, onderwerp, type en grootte (R-018)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-10-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2026-12-01', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    bff.routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: documenten });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Offerte: traplift' });
    expect(link.getAttribute('href')).toBe('/api/portaal/meldingen/M-1/documenten/DOC-3');
    expect(link.parentElement?.textContent).toContain('(PDF, 120 kB, gedeeld op 30 oktober 2026)');
  });

  it('persoonlijk plan: de datum, wat al binnen is, en indienen met de CSRF-header (R-020, R-VB3)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-11-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    bff.routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = () => ({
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
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({
      inhoud: btoa('%PDF-1.7 synthetisch'),
      inzending: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
    });
  });

  it('persoonlijk plan: een bestand van het verkeerde type geeft een foutmelding bij het veld', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-11-20',
        status: 'nieuw',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    bff.routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = () => ({ status: 422 });
    render(<App />);
    await screen.findByRole('button', { name: 'Plan versturen' });

    fireEvent.change(screen.getByLabelText('Kies uw plan'), {
      target: { files: [new File(['MZ'], 'plan.exe', { type: 'application/octet-stream' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Plan versturen' }));

    expect(await screen.findByText('Alleen PDF, JPEG of PNG, hoogstens 5 MB.')).toBeTruthy();
    expect(screen.getByLabelText('Kies uw plan').getAttribute('aria-invalid')).toBe('true');
  });

  it('nog geen gedeelde documenten: een zin, geen lijst', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-10-20',
        status: 'nieuw',
        onderzoekstermijn: { einddatum: '2026-12-01', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    bff.routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    expect(await screen.findByText('Er zijn nog geen documenten met u gedeeld.')).toBeTruthy();
  });

  it('een melding met een verstrekt verslag: een link naar het verslag', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-09-28',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2026-11-09', uitleg: 'Synthetische uitleg.' },
        hulpvraag: 'Synthetische hulpvraag',
        verslagVerstrekt: true,
        aanvragenMogelijk: { mogelijk: true, reden: 'onderzoek uitgevoerd' },
        persoonlijkPlan: { totEnMet: '2026-10-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Bekijk het verslag van het onderzoek' });
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/verslag');
    expect(await screen.findByText('U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).')).toBeTruthy();
  });

  it('een melding die niet van u is of niet bestaat: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-9');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Deze melding is niet gevonden.');
  });
});

// ADR-0033, aanvulling 2026-11-14 (besluit Matthijs 2026-12-04): bij een 503 omdat de melding even bezet is, toont het
// portaal een eigen tekst, zoals de werkplek. Er is niets opgeslagen; met Retry-After staat erbij wanneer het opnieuw kan.
describe('even bezet (503)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen/M-1/aanvraag'] = () => ({ status: 200, lichaam: nogGeenAanvraag });
  });

  const bezet = (seconden?: string) => () => ({
    status: 503,
    ...(seconden === undefined ? {} : { headers: { 'retry-after': seconden } }),
  });

  it('persoonlijk plan: niet verstuurd; zonder Retry-After "zo opnieuw"', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'M-1',
        zaaknummer: '2026-000001',
        meldingsdatum: '2026-11-20',
        status: 'in behandeling',
        onderzoekstermijn: { einddatum: '2027-01-04', uitleg: 'x' },
        hulpvraag: null,
        verslagVerstrekt: false,
        aanvragenMogelijk: { mogelijk: false, reden: null },
        persoonlijkPlan: { totEnMet: '2026-11-27', ontvangen: [] },
        bewaartermijn: null,
        einde: null,
      },
    });
    bff.routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = bezet();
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

// R-034 van archief (docs/context/archief/regels.md), ST8: het criterium voor het bewaren, zonder datum.
describe('hoe lang de gemeente de gegevens bewaart (R-034)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/portaal/meldingen/M-1/documenten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['GET /api/portaal/meldingen/M-1/aanvraag'] = () => ({ status: 404, lichaam: {} });
  });

  it('een afgehandelde zaak: vijftien jaar na de laatste wijziging, met de grondslag, zonder datum (GC-179)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({ status: 200, lichaam: afgerondeZaak });
    render(<App />);

    const kaart = await screen.findByRole('region', { name: 'Hoe lang bewaart de gemeente uw gegevens?' });
    expect(kaart.textContent).toContain(
      'De gemeente bewaart de gegevens van deze melding 15 jaar. Die tijd telt vanaf de laatste keer dat er iets aan is veranderd. Dat staat in de wet: Wmo 2015 art. 5.3.4.',
    );
    expect(kaart.textContent).not.toMatch(/20[34]\d/);
  });

  it('een zaak die nog loopt, heeft geen categorie: er staat geen zin over bewaren (GC-176)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1');
    bff.routes['GET /api/portaal/meldingen/M-1'] = () => ({ status: 200, lichaam: zaak });
    render(<App />);

    await screen.findByRole('heading', { name: 'Melding van 20 oktober 2026' });
    expect(screen.queryByRole('region', { name: 'Hoe lang bewaart de gemeente uw gegevens?' })).toBeNull();
    expect(screen.queryByText(/bewaart de gegevens/)).toBeNull();
  });

  it('wacht de gemeente op een aanvulling, dan staat bij de aanvraag waarom er nog geen laatste dag is (R-090)', async () => {
    window.history.replaceState({}, '', `/meldingen/${zaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: zaak });
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}/aanvraag`] = () => ({
      status: 200,
      lichaam: aanvraagWachtOpAanvulling,
    });
    render(<App />);
    expect(await screen.findByText(/^De gemeente wacht op een aanvulling van de aanvraag\./)).toBeTruthy();
  });

  it('een oude zaak zonder te bepalen termijnen opent: "onbekend" met uitleg, en het plan zonder datum (#505)', async () => {
    window.history.replaceState({}, '', `/meldingen/${oudeZaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${oudeZaak.id}`] = () => ({ status: 200, lichaam: oudeZaak });
    bff.routes[`GET /api/portaal/meldingen/${oudeZaak.id}/aanvraag`] = () => ({ status: 200, lichaam: oudeAanvraag });
    render(<App />);

    await screen.findByRole('heading', { name: 'Melding van 3 mei 2010' });
    expect(screen.getByText('onbekend')).toBeTruthy();
    expect(screen.getByText(oudeZaak.onderzoekstermijn.uitleg)).toBeTruthy();
    expect(screen.getByText(/We nemen uw plan altijd aan en betrekken het bij het onderzoek\./)).toBeTruthy();
    expect(
      await screen.findByText('De uiterste datum voor het besluit is voor deze aanvraag niet te berekenen.'),
    ).toBeTruthy();
  });
});
