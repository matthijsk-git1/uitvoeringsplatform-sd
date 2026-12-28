import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Kop } from './Kop';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Kop', () => {
  it('een banner met de titel, een navigatie met het huidige scherm en de handelingen', () => {
    render(
      <Kop
        titel="Vlietdorp · Werkplek Wmo"
        toelichting="Proof of concept"
        navigatieLabel="Werkplek"
        navigatie={[
          { tekst: 'Werkvoorraad', href: '/', huidig: true },
          { tekst: 'Contactmoment', href: '/contactmoment' },
        ]}
      >
        <button>Uitloggen</button>
      </Kop>,
    );

    const kop = screen.getByRole('banner');
    expect(within(kop).getByText('Vlietdorp · Werkplek Wmo')).toBeDefined();
    expect(within(kop).queryByRole('heading')).toBeNull();
    const navigatie = within(kop).getByRole('navigation', { name: 'Werkplek' });
    expect(within(navigatie).getByRole('link', { name: 'Werkvoorraad' }).getAttribute('aria-current')).toBe('page');
    expect(within(navigatie).getByRole('link', { name: 'Contactmoment' }).hasAttribute('aria-current')).toBe(false);
    expect(within(kop).getByRole('button', { name: 'Uitloggen' })).toBeDefined();
  });

  it('de volgorde in de HTML is die in beeld: titel, domeinen, handelingen, navigatie (WCAG 1.3.2, 2.4.3)', () => {
    render(
      <Kop
        titel="Vlietdorp · Werkplek Wmo"
        domeinen={[
          { tekst: 'Wmo', href: '/', huidig: true },
          { tekst: 'Jeugd', href: '/jeugd' },
        ]}
        navigatie={[{ tekst: 'Werkvoorraad', href: '/' }]}
      >
        <button>Uitloggen</button>
      </Kop>,
    );

    const volgorde = [...screen.getByRole('banner').querySelectorAll('p, a, button')].map((e) => e.textContent);
    expect(volgorde).toEqual(['Vlietdorp · Werkplek Wmo', 'Wmo', 'Jeugd', 'Uitloggen', 'Werkvoorraad']);
  });

  it('elk domein in een eigen navigatie, met het huidige aangewezen', () => {
    render(
      <Kop
        titel="Vlietdorp · Werkplek Jeugd"
        domeinen={[
          { tekst: 'Wmo', href: '/' },
          { tekst: 'Jeugd', href: '/jeugd', huidig: true },
          { tekst: 'Beheer', href: '/beheer' },
        ]}
      />,
    );

    const domeinen = within(screen.getByRole('navigation', { name: 'Domeinen' })).getAllByRole('link');
    expect(domeinen.map((l) => [l.textContent, l.getAttribute('href'), l.getAttribute('aria-current')])).toEqual([
      ['Wmo', '/', null],
      ['Jeugd', '/jeugd', 'true'],
      ['Beheer', '/beheer', null],
    ]);
  });

  it('met één domein valt er niets te kiezen: geen navigatie met domeinen', () => {
    render(<Kop titel="Vlietdorp · Werkplek Wmo" domeinen={[{ tekst: 'Wmo', href: '/', huidig: true }]} />);

    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('zonder links geen navigatie', () => {
    render(<Kop titel="Vlietdorp · Werkplek Wmo" />);

    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
