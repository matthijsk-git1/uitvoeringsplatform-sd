import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';

// Het verslag (`/meldingen/:id/verslag`), met reageren en correctie vragen.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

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
    bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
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
    bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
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
    bff.routes['POST /api/portaal/meldingen/M-1/verslag/reactie'] = () => ({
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
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({ verslag: 'klopt', oplossing: 'niet eens' });
  });

  it('correctie vragen: een tekst is verplicht; het verzoek gaat met de CSRF-header naar de API (R-017, GC-058)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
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
    bff.routes['POST /api/portaal/meldingen/M-1/verslag/correcties'] = () => ({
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
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);

    fireEvent.change(veld, { target: { value: ' Ik woon niet alleen, ik woon samen. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Correctie vragen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw correctieverzoek is verstuurd.');
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(post?.lichaam ?? '')).toEqual({ tekst: 'Ik woon niet alleen, ik woon samen.' });
    const link = screen.getByRole('link', { name: 'Uw correctieverzoek van 28 oktober 2026' });
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/correcties/CV-1');
    expect(link.parentElement?.textContent).toContain('open, de consulent bekijkt uw verzoek');
  });

  it('geen verstrekt verslag of niet van u: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Er is nog geen verslag dat u kunt bekijken.');
  });
});

// ADR-0033, aanvulling 2026-11-14 (besluit Matthijs 2026-12-04): bij een 503 omdat de melding even bezet is, toont het
// portaal een eigen tekst, zoals de werkplek. Er is niets opgeslagen; met Retry-After staat erbij wanneer het opnieuw kan.
describe('even bezet (503)', () => {
  beforeEach(() => bff.ingelogd());

  const verslag = () => {
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = () => ({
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
    bff.routes['POST /api/portaal/meldingen/M-1/verslag/reactie'] = bezet('2');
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
    bff.routes['POST /api/portaal/meldingen/M-1/verslag/correcties'] = bezet('1');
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
});
