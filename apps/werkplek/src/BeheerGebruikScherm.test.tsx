import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Gebruiksoverzicht } from './bff/gebruik';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, geweigerd, ok } from './test/nep-bff';
import { gebruik, gebruikNogNiets, gebruikUit } from './voorbeelden/gebruik';
import { beheerder, teamleider } from './voorbeelden/ik';

// Het gebruik van de schermen op `/beheer/inrichting/gebruik` (R-087, ADR-0054): aantallen per maand, en aan- en uitzetten met vooraf wat er gebeurt.
const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/gebruik';

const met = (stand: Gebruiksoverzicht) => {
  bff.routes[`GET ${PAD}`] = ok(stand);
};
const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/gebruik');
  render(<App />);
};
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === PAD).map((v) => v.body);
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

beforeEach(() => {
  bff.ingelogd(beheerder);
  met(gebruik);
});

describe('het gebruik van de schermen', () => {
  it('per rol de schermen en formulieren van de laatste maand, ook wat niemand gebruikte', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Gebruik van schermen' })).toBeTruthy();
    await screen.findByText('Het tellen staat aan.');
    expect(rijen('Schermen van de consulent')).toContainEqual(['Werkvoorraad', '1.240']);
    expect(rijen('Schermen van de consulent')).toContainEqual(['Mijn taken', '0']);
    expect(rijen('Formulieren van de consulent')).toEqual([
      ['Verslag', '210', '22', 'Inhoud', 'Een collega was eerder'],
      ['Besluit', '121', '47', 'Motivering', 'Een veld was leeg of klopte niet'],
      ['Contactmoment', '0', '0', '-', '-'],
    ]);
    // Te weinig teamleiders: geen tabel, wel waarom.
    expect(screen.queryByRole('table', { name: 'Schermen van de teamleider' })).toBeNull();
    expect(
      screen.getByText(/minstens 5 medewerkers.*Genoeg medewerkers: consulent\. Te weinig: teamleider, /),
    ).toBeTruthy();
  });

  it('een eerdere maand kiezen', async () => {
    open();
    fireEvent.change(await screen.findByRole('combobox', { name: 'Maand' }), { target: { value: '2026-11' } });
    expect(rijen('Formulieren van de consulent')).toEqual([
      ['Besluit', '90', '9', 'Omvang', 'Einddatum voor de ingangsdatum'],
    ]);
  });

  it('aanzetten: eerst wat dat betekent voor de medewerkers, dan pas de opdracht', async () => {
    met(gebruikUit);
    bff.routes[`POST ${PAD}`] = () => {
      met(gebruikNogNiets);
      return { status: 200, lichaam: gebruikNogNiets };
    };
    open();
    await screen.findByText('Het tellen staat uit.');
    klik('Tellen aanzetten');
    expect(screen.getByText(/vraag de ondernemingsraad of instemming nodig is/)).toBeTruthy();
    expect(posts()).toEqual([]);
    klik('Ja, aanzetten');
    expect(await screen.findByText(/^Het tellen staat aan\. De eerste aantallen/)).toBeTruthy();
    expect(screen.getByText('Er is nog niets geteld.')).toBeTruthy();
    expect(posts()).toEqual([{ tellen: true }]);
  });

  it('uitzetten zegt dat de aantallen weggaan; annuleren doet niets', async () => {
    bff.routes[`POST ${PAD}`] = () => {
      met(gebruikUit);
      return { status: 200, lichaam: gebruikUit };
    };
    open();
    await screen.findByText('Het tellen staat aan.');
    klik('Tellen uitzetten');
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Tellen uitzetten'));
    expect(posts()).toEqual([]);
    klik('Tellen uitzetten');
    expect(screen.getByText('Alle aantallen tot nu toe gaan weg. Dat is niet terug te draaien.')).toBeTruthy();
    klik('Ja, uitzetten');
    expect(await screen.findByText('Het tellen staat uit. De aantallen zijn weg.')).toBeTruthy();
    expect(posts()).toEqual([{ tellen: false }]);
    expect(screen.queryByRole('combobox', { name: 'Maand' })).toBeNull();
  });

  it('een collega was eerder: dat staat er, met de nieuwe stand', async () => {
    open();
    await screen.findByText('Het tellen staat aan.');
    met(gebruikUit);
    bff.routes[`POST ${PAD}`] = geweigerd(409, 'intussen gewijzigd');
    klik('Tellen uitzetten');
    klik('Ja, uitzetten');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega was je voor.');
    expect(screen.getByText('Het tellen staat uit.')).toBeTruthy();
  });

  it('zonder de rol beheerder vraagt het scherm niets', async () => {
    bff.ingelogd(teamleider);
    open();
    expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad === PAD)).toEqual([]);
  });
});
