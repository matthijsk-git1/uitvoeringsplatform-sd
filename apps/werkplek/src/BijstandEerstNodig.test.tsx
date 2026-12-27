import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Bijstandszaak } from './bff/inkomen';
import { BijstandEerstNodig } from './BijstandEerstNodig';
import { aanvullingVerstreken } from './voorbeelden/bijstandsaanvulling';
import {
  bijstandszaakBesloten,
  bijstandszaakInBehandeling,
  bijstandszaakNogTeVersturen,
  bijstandszaakWachtOpStukken,
} from './voorbeelden/bijstandszaak';

// Het blok "Eerst nodig" bij een aanvraag voor bijzondere bijstand (AUD-060; R-062, R-063 en R-068 tot en met R-071 van inkomen).

const punten = (zaak: Bijstandszaak) => {
  render(<BijstandEerstNodig zaak={zaak} />);
  return screen.queryAllByRole('listitem').map((li) => ({
    kop: li.querySelector('strong')?.textContent,
    naar: within(li).queryByRole('link')?.getAttribute('href') ?? null,
  }));
};
const BESLUIT = '/bijstand/aanvragen/IA-1/besluit';
afterEach(cleanup);

describe('eerst nodig bij bijzondere bijstand', () => {
  it('speelt er niets, dan staat er niets', () => {
    expect(punten(bijstandszaakInBehandeling)).toEqual([]);
  });

  it.each<[string, Bijstandszaak, string, string | null]>([
    ['wachten op stukken', bijstandszaakWachtOpStukken, 'Informatie: wacht op stukken.', null],
    [
      'stukken die niet kwamen',
      { ...bijstandszaakInBehandeling, aanvulling: aanvullingVerstreken },
      'Aandacht: gevraagde stukken kwamen niet.',
      BESLUIT,
    ],
    [
      'een teruggestuurd besluit',
      { ...bijstandszaakInBehandeling, besluit: 'teruggestuurd' },
      'Houdt het besluit tegen: besluit teruggestuurd.',
      BESLUIT,
    ],
    [
      'een brief die nog op de post moet',
      bijstandszaakNogTeVersturen,
      'Houdt de bekendmaking tegen: brief nog niet verstuurd.',
      BESLUIT,
    ],
    [
      'een betaling die terugkwam (R-069)',
      { ...bijstandszaakBesloten, rekeningnummerNodig: true },
      'Houdt de betaling tegen: ander rekeningnummer nodig.',
      '/bijstand/aanvragen/IA-1/betaling',
    ],
    [
      'een wijziging na het besluit (R-070)',
      { ...bijstandszaakBesloten, vervolgNodig: true },
      'Aandacht: wijziging na het besluit.',
      '/bijstand/aanvragen/IA-1/vervolg',
    ],
    [
      'een dossier dat dicht kan (R-071)',
      { ...bijstandszaakBesloten, sluitenNodig: true },
      'Informatie: dossier te sluiten.',
      '/bijstand/aanvragen/IA-1/dossier',
    ],
  ])('%s', (_, zaak, kop, naar) => {
    expect(punten(zaak)).toEqual([{ kop, naar }]);
  });

  it('kwamen de stukken niet maar is er al besloten, dan is er niets meer te doen', () => {
    expect(punten({ ...bijstandszaakBesloten, aanvulling: aanvullingVerstreken })).toEqual([]);
  });
});
