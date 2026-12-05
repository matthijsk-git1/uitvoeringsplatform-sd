import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';

// De berichten (`/berichten`, `/berichten/:id`) en de keuze voor de kennisgeving per e-mail.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('berichten: de ontvangstbevestiging als bericht, en het bericht zelf met de datums (R-021, GC-051)', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        { id: 'B-M-1', melding: 'M-1', soort: 'ontvangstbevestiging', toegankelijkOp: '2026-11-20T13:00:00.000Z' },
      ],
    });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Ontvangstbevestiging van 20 november 2026' });
    expect(link.getAttribute('href')).toBe('/berichten/B-M-1');
    cleanup();

    window.history.replaceState({}, '', '/berichten/B-M-1');
    bff.routes['GET /api/portaal/berichten/B-M-1'] = () => ({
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
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    let antwoord = { status: 422 } as { status: number; lichaam?: unknown };
    bff.routes['PUT /api/portaal/kennisgeving'] = () => antwoord;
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
    const put = bff.verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(put?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });

  // KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel een bericht en een melding bij de voorkeur.
  it('na een herstel: het bericht in de lijst en het bericht zelf, zonder melding', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({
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
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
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
    bff.routes['GET /api/portaal/berichten/B-HERSTEL-1'] = () => ({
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
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: true },
    });
    bff.routes['PUT /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    expect(await screen.findByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw voorkeur is opgeslagen.');
    expect(screen.queryByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeNull();
    const put = bff.verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });
});
