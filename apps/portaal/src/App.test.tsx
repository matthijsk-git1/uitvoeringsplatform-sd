import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import { geenMeldingen } from './voorbeelden/eigen-meldingen';

// De kop van het portaal: uitloggen.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('uitloggen: met de CSRF-header, daarna naar de uitlog-URL van de realm', async () => {
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: geenMeldingen });
    bff.routes['POST /auth/uitloggen'] = () => ({ status: 200, lichaam: { uitlogUrl: 'http://kc/logout' } });
    const navigeer = vi.fn();
    render(<App navigeer={navigeer} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Uitloggen' }));

    await vi.waitFor(() => expect(navigeer).toHaveBeenCalledWith('http://kc/logout'));
    expect(bff.verzoeken.find((v) => v.pad === '/auth/uitloggen')?.headers.get('X-Werkplek')).toBe('1');
  });
});
