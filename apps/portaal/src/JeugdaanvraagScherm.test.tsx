import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { jeugdaanvraag } from './voorbeelden/jeugdaanvraag';

// Eén eigen aanvraag voor jeugdhulp (`/jeugd/aanvragen/:id`, R-039).

const bff = gebruikNepBff();
const AANVRAAG = `GET /api/portaal/jeugd/aanvragen/${jeugdaanvraag.id}`;

function opAanvraag(status: number, lichaam?: unknown) {
  window.history.replaceState({}, '', `/jeugd/aanvragen/${jeugdaanvraag.id}`);
  bff.routes[AANVRAAG] = () => ({ status, ...(lichaam === undefined ? {} : { lichaam }) });
  render(<App />);
}

describe('mijn aanvraag voor jeugdhulp (R-039)', () => {
  beforeEach(() => bff.ingelogd());

  it('voor wie, wat, de hulpvraag, de uiterste datum en waar de ouder terecht kan', async () => {
    opAanvraag(200, jeugdaanvraag);

    expect(await screen.findByRole('heading', { level: 1, name: 'Jeugdhulp voor Kyona' })).toBeTruthy();
    for (const tekst of [
      'ambulante jeugdhulp',
      '16 november 2026',
      '11 januari 2027',
      'ja',
      jeugdaanvraag.hulpvraag,
      jeugdaanvraag.beslissing.uitleg,
      jeugdaanvraag.vertrouwenspersoon.uitleg,
      jeugdaanvraag.acuteNood.uitleg,
    ]) {
      expect(screen.getByText(tekst)).toBeTruthy();
    }
  });

  it('een termijn die niet te bepalen is: "onbekend" (ADR-0015)', async () => {
    opAanvraag(200, { ...jeugdaanvraag, beslissing: { einddatum: null, uitleg: 'Niet te berekenen.' } });

    expect(await screen.findByText('onbekend')).toBeTruthy();
  });

  it('bestaat niet of mag nu niet (404): één antwoord, zonder reden', async () => {
    opAanvraag(404);

    expect(await screen.findByRole('heading', { level: 1, name: 'Aanvraag niet gevonden' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/U kunt deze aanvraag nu niet bekijken/);
    expect(screen.queryByText(/gezag/)).toBeNull();
  });

  it('een fout bij het ophalen', async () => {
    opAanvraag(500);

    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});
