import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Bevestiging } from './Bevestiging';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam, focus en wat de knoppen doen.

afterEach(cleanup);

const vraag = (bezig = false, onJa = vi.fn(), onAnnuleren = vi.fn()) =>
  render(
    <Bevestiging
      kop="Vrijgeven aan de inwoner"
      niveau={3}
      ja="Ja, vrijgeven"
      bezig={bezig}
      onJa={onJa}
      onAnnuleren={onAnnuleren}
    >
      Vrijgeven kan niet worden teruggedraaid.
    </Bevestiging>,
  );

describe('Bevestiging', () => {
  it('is een gebied met de vraag als naam, en de focus staat op de vraag', () => {
    vraag();

    const gebied = screen.getByRole('region', { name: 'Vrijgeven aan de inwoner' });
    const kop = within(gebied).getByRole('heading', { level: 3, name: 'Vrijgeven aan de inwoner' });
    expect(document.activeElement).toBe(kop);
    expect(within(gebied).getByText('Vrijgeven kan niet worden teruggedraaid.')).toBeDefined();
  });

  it('ja en annuleren roepen elk hun eigen handeling aan', () => {
    const onJa = vi.fn();
    const onAnnuleren = vi.fn();
    vraag(false, onJa, onAnnuleren);

    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(onJa).toHaveBeenCalledTimes(1);
    expect(onAnnuleren).toHaveBeenCalledTimes(1);
  });

  it('terwijl het bezig is, kunnen beide knoppen niet, en een klik doet niets', () => {
    const onJa = vi.fn();
    const onAnnuleren = vi.fn();
    vraag(true, onJa, onAnnuleren);

    // NL Design System schakelt de knop uit met aria-disabled; de bevestiging negeert de klik zelf.
    const knoppen = [
      screen.getByRole('button', { name: 'Ja, vrijgeven' }),
      screen.getByRole('button', { name: 'Annuleren' }),
    ];
    for (const knop of knoppen) {
      expect(knop.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(knop);
    }
    expect(onJa).not.toHaveBeenCalled();
    expect(onAnnuleren).not.toHaveBeenCalled();
  });
});
