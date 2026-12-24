import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, type Route } from './test/nep-bff';
import { correctieGevraagd } from './voorbeelden/correctie-gevraagd';
import { kees } from './voorbeelden/eigen-gegevens';
import { ingediend } from './voorbeelden/ingediend';
import { jeugdhulpAangevraagd } from './voorbeelden/jeugdhulp-aangevraagd';
import { eenKind } from './voorbeelden/kinderen';
import { reactieOpgeslagen } from './voorbeelden/reactie';
import { verslag } from './voorbeelden/verslag';

// Hetzelfde verzoek twee keer is één zaak (RG13, besluiten-golden-cases-personen.md; AUD-026). Per verzendknop: twee
// klikken terwijl het antwoord op de eerste uitblijft, geven één verzoek. Na een fout kan het gewoon opnieuw.

const bff = gebruikNepBff();

const ok =
  (lichaam: unknown, status = 200): Route =>
  () => ({ status, lichaam });
const knop = (naam: string) => screen.getByRole('button', { name: naam });
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST');

function open(adres: string) {
  window.history.replaceState({}, '', adres);
  render(<App />);
}

async function klaarOmTeMelden() {
  bff.routes['GET /api/portaal/mijn-gegevens'] = ok(kees);
  open('/melden');
  await screen.findByText('Kees de Hoop');
  fireEvent.click(knop('Volgende stap'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: hulp bij het huishouden' } });
  fireEvent.click(knop('Volgende stap'));
}

async function klaarOmJeugdhulpAanTeVragen() {
  bff.routes['GET /api/portaal/jeugd/kinderen'] = ok(eenKind);
  open('/jeugd/aanvragen');
  fireEvent.click(await screen.findByRole('radio', { name: 'Kyona (7 jaar)' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: slaapt slecht' } });
}

async function openVerslag() {
  bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = ok(verslag);
  open('/meldingen/M-1/verslag');
  await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });
}

async function klaarOmTeReageren() {
  await openVerslag();
  fireEvent.click(screen.getByRole('radio', { name: 'Ja, het verslag klopt' }));
}

async function klaarOmEenCorrectieTeVragen() {
  await openVerslag();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: ik woon samen.' } });
}

describe('twee keer klikken terwijl het antwoord uitblijft (AUD-026)', () => {
  beforeEach(() => bff.ingelogd());

  it.each([
    ['een melding', klaarOmTeMelden, 'Melding versturen', '/meldingen', ok(ingediend, 201), 'Uw melding is ontvangen'],
    [
      'een aanvraag voor jeugdhulp',
      klaarOmJeugdhulpAanTeVragen,
      'Aanvraag versturen',
      '/jeugd/aanvragen',
      ok(jeugdhulpAangevraagd, 201),
      'Uw aanvraag is ontvangen',
    ],
    [
      'een reactie op het verslag',
      klaarOmTeReageren,
      'Reactie versturen',
      '/meldingen/M-1/verslag/reactie',
      ok(reactieOpgeslagen, 201),
      'Uw reactie is opgeslagen.',
    ],
    [
      'een correctieverzoek',
      klaarOmEenCorrectieTeVragen,
      'Correctie vragen',
      '/meldingen/M-1/verslag/correcties',
      ok(correctieGevraagd, 201),
      'Uw correctieverzoek is verstuurd.',
    ],
  ])('%s: één verzoek; na een fout kan het opnieuw', async (_naam, klaar, naam, pad, gelukt, bevestiging) => {
    const route = `POST /api/portaal${pad}`;
    bff.routes[route] = () => ({ status: 500 });
    await klaar();

    fireEvent.click(knop(naam));
    fireEvent.click(knop(naam));
    expect(knop(naam).getAttribute('aria-disabled')).toBe('true');
    expect(posts()).toHaveLength(1);
    expect((await screen.findByRole('alert')).textContent).toContain('Probeer het opnieuw');

    bff.routes[route] = gelukt;
    fireEvent.click(knop(naam));
    fireEvent.click(knop(naam));
    expect(await screen.findByText(bevestiging)).toBeTruthy();
    expect(posts()).toHaveLength(2);
  });
});
