import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Kaart } from './Kaart';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Kaart', () => {
  it('is een gebied met de kop als naam', () => {
    render(
      <Kaart titel="Hulpvraag">
        <p>Synthetisch: hulp bij het huishouden.</p>
      </Kaart>,
    );

    const gebied = screen.getByRole('region', { name: 'Hulpvraag' });
    expect(within(gebied).getByRole('heading', { level: 2, name: 'Hulpvraag' })).toBeDefined();
  });

  it('met een ander kopniveau', () => {
    render(
      <Kaart titel="Taken" kopniveau={3}>
        <p>Geen taken.</p>
      </Kaart>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Taken' })).toBeDefined();
  });

  it('met een anker: het ID staat op het gebied, de naam blijft de kop', () => {
    render(
      <Kaart titel="E-mail" id="kennisgeving">
        <p>Synthetisch.</p>
      </Kaart>,
    );

    expect(screen.getByRole('region', { name: 'E-mail' }).id).toBe('kennisgeving');
  });
});
