import { describe, expect, it, vi } from 'vitest';
import { herlaadUitDeTerugcache } from './terugcache';

function nepVenster() {
  const doel = new EventTarget();
  const reload = vi.fn();
  const venster = { addEventListener: doel.addEventListener.bind(doel), location: { reload } };
  const toon = (persisted: boolean) => doel.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
  return { venster, reload, toon };
}

describe('herlaadUitDeTerugcache (VS8)', () => {
  it('herlaadt een pagina die uit de back/forward-cache komt', () => {
    const { venster, reload, toon } = nepVenster();
    herlaadUitDeTerugcache(venster);
    toon(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('herlaadt niet bij een gewone eerste keer laden', () => {
    const { venster, reload, toon } = nepVenster();
    herlaadUitDeTerugcache(venster);
    toon(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
