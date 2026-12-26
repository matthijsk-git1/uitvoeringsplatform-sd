import { describe, expect, it } from 'vitest';
import { paginaMet, paginaVan, pastBijZoekterm, telPer, zoeksleutel } from './lijst';

const regels = Array.from({ length: 31 }, (_, i) => ({ id: `M-${i}`, soort: i % 2 === 0 ? 'even' : 'oneven' }));

describe('bladeren door een lijst', () => {
  it('geeft 15 regels per pagina, en op de laatste wat over is', () => {
    expect(paginaVan(regels, 0).regels).toHaveLength(15);
    expect(paginaVan(regels, 2)).toMatchObject({ regels: [{ id: 'M-30' }], nummer: 2, totaal: 31 });
  });

  it.each([
    [7, 2],
    [-1, 0],
  ])('vraagt iemand pagina %i, dan komt pagina %i die er wel is', (gevraagd, nummer) => {
    expect(paginaVan(regels, gevraagd).nummer).toBe(nummer);
  });

  it('een lege lijst heeft één lege pagina', () => {
    expect(paginaVan([], 3)).toEqual({ regels: [], nummer: 0, totaal: 0 });
  });

  it('zegt op welke pagina een regel staat', () => {
    expect(paginaMet(regels, 'M-14')).toBe(0);
    expect(paginaMet(regels, 'M-15')).toBe(1);
    expect(paginaMet(regels, 'M-99')).toBeUndefined();
  });
});

it('telt per waarde, en nul voor een waarde die er niet is', () => {
  const aantal = telPer(regels, (r) => r.soort);
  expect([aantal('even'), aantal('oneven'), aantal('anders')]).toEqual([16, 15, 0]);
});

it.each(['2026-000550', '2026000550', '2026 000550', '2026-550', '550'])('zoekt %s in 2026-000550', (tekst) => {
  expect(pastBijZoekterm('2026-000550', zoeksleutel(tekst))).toBe(true);
  expect(pastBijZoekterm('2026-000551', zoeksleutel(tekst))).toBe(false);
});
