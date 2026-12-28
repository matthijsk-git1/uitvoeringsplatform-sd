import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import type { Jeugdzaak } from './bff/jeugd';
import { gebruikNepBff, ok } from './test/nep-bff';
import { jeugdconsulent } from './voorbeelden/ik';
import {
  jeugdzaakInBehandeling,
  jeugdzaakMetAndereOuder,
  jeugdzaakToewijzingAfgekeurd,
  jeugdzaakToewijzingWacht,
} from './voorbeelden/jeugdzaak';

// Een knop die een formulier opent, verdwijnt daarbij. De focus gaat dan naar het formulier, en niet verloren
// (WCAG 2.4.3; AUD-056).
const bff = gebruikNepBff();

describe('een formulier openen in de aanvraag voor jeugdhulp', () => {
  it.each<[string, Jeugdzaak, string]>([
    ['Woonplaats vastleggen', jeugdzaakInBehandeling, 'Woonplaats van het kind'],
    ['Uitkomst over de andere ouder vastleggen', jeugdzaakMetAndereOuder, 'Uitkomst over de andere ouder'],
    ['Ouder blokkeren', jeugdzaakInBehandeling, 'Ouder blokkeren'],
    ['Toewijzing opnieuw versturen', jeugdzaakToewijzingAfgekeurd, 'Toewijzing opnieuw versturen'],
    ['Toewijzing zelf afronden', jeugdzaakToewijzingWacht, 'Toewijzing zelf afronden'],
    ['Taak afhandelen: Toewijzing afgekeurd', jeugdzaakToewijzingAfgekeurd, 'Taak afhandelen: Toewijzing afgekeurd'],
  ])('%s: de focus staat op het formulier', async (knop, zaak, formulier) => {
    bff.ingelogd(jeugdconsulent);
    bff.routes['GET /api/jeugd/aanvragen/JA-1'] = ok(zaak);
    window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1');
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: knop }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('form', { name: formulier })));
  });
});
