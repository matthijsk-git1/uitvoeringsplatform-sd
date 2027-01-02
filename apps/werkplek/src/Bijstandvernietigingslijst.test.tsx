import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { nietsUitgezonderd, uitgezonderdeDossiers } from './voorbeelden/bijstandsuitzonderingen';
import { dossiersTeVernietigen, nietsTeVernietigen, noraAkkoord } from './voorbeelden/bijstandsvernietiging';
import { inkomensconsulent, inkomensteamleider } from './voorbeelden/ik';

// De vernietigingslijst van bijzondere bijstand (R-073 van inkomen, V-I31). De regels toetst de API; hier wat de inkomensteamleider ziet en verstuurt.

const bff = gebruikNepBff();

const LIJST = 'GET /api/inkomen/vernietigingslijst';
const UITGEZONDERD = 'GET /api/inkomen/vernietigingslijst/uitgezonderd';
const AKKOORD = 'POST /api/inkomen/vernietigingslijst/IA-4/akkoord';
const UITZONDEREN = 'POST /api/inkomen/vernietigingslijst/IA-4/uitzonderen';
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);

const open = async (lijst: object = dossiersTeVernietigen) => {
  bff.routes[LIJST] = ok(lijst);
  window.history.replaceState({}, '', '/bijstand/vernietigingslijst');
  render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'Vernietigingslijst bijzondere bijstand' });
};
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));
const rijen = () =>
  within(screen.getByRole('table', { name: /^Vernietigingslijst/ }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));
const opent = async (naam: RegExp) => {
  await open();
  await screen.findByRole('table');
  klik(naam);
};

beforeEach(() => {
  bff.ingelogd(inkomensteamleider);
  bff.routes[UITGEZONDERD] = ok(nietsUitgezonderd);
});

describe('de lijst', () => {
  it('toont per dossier de vaste velden, zonder inwoner en zonder link', async () => {
    await open();
    const tabel = await screen.findByRole('table');
    expect(rijen()).toEqual([
      [
        '2032-000009',
        '8.2 Uitkering of inkomensvoorziening geweigerdSelectielijst gemeenten 2020, 8.2',
        '1 maart 2032',
        '1 maart 2037',
        'Akkoord',
        'Uitzonderen',
      ],
      [
        '2027-000004',
        '8.1 Uitkering of inkomensvoorziening verstrektSelectielijst gemeenten 2020, 8.1',
        '22 april 2027',
        '22 april 2037',
        'Wacht op controle',
        'Akkoord gevenUitzonderen',
      ],
      [
        '2027-000007',
        '8.1 Uitkering of inkomensvoorziening verstrektSelectielijst gemeenten 2020, 8.1',
        '6 mei 2027',
        '6 mei 2037',
        'Wacht op controle',
        'Akkoord gevenUitzonderen',
      ],
    ]);
    expect(within(tabel).queryAllByRole('link')).toEqual([]);
    expect(screen.getByText('Doel: bewaartermijn inkomen bewaken.')).toBeTruthy();
    const links = within(screen.getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Teamwerkvoorraad',
      'Aanvraag op papier aannemen',
      'Vernietigingslijst',
    ]);
  });

  it('filtert op de controle en zoekt op zaaknummer, zonder nieuwe raadpleging', async () => {
    await open();
    await screen.findByRole('table');
    fireEvent.change(screen.getByRole('combobox', { name: 'Controle' }), { target: { value: 'akkoord' } });
    expect(rijen().map((r) => r[0])).toEqual(['2032-000009']);
    expect(screen.getByText(/^1 van 3 dossiers/)).toBeTruthy();
    klik('Alles wissen');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2027-7' } });
    expect(rijen().map((r) => r[0])).toEqual(['2027-000007']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '1999' } });
    expect(screen.getByText(/^Geen dossiers met deze filters/)).toBeTruthy();
    expect(lichamen(LIJST)).toHaveLength(1);
  });

  it('zegt het als er niets op staat, en als de lijst niet komt', async () => {
    await open(nietsTeVernietigen);
    expect(await screen.findByText('Er staan geen dossiers van jouw team op de vernietigingslijst.')).toBeTruthy();
  });

  it('een storing geeft een melding', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    window.history.replaceState({}, '', '/bijstand/vernietigingslijst');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });

  it('is er niet voor een consulent', async () => {
    bff.ingelogd(inkomensconsulent);
    window.history.replaceState({}, '', '/bijstand/vernietigingslijst');
    render(<App />);
    await screen.findByRole('navigation', { name: 'Werkplek' });
    expect(screen.queryByRole('heading', { level: 1, name: /^Vernietigingslijst/ })).toBeNull();
    expect(lichamen(LIJST)).toEqual([]);
  });
});

describe('akkoord geven (V-I31)', () => {
  const NORA = /^Akkoord geven op het vernietigen van dossier 2027-000004/;

  it('vraagt eerst of er bezwaar loopt, en verstuurt niets zonder die verklaring', async () => {
    await opent(NORA);
    klik('Akkoord vastleggen');
    expect(screen.getByText('Ga dit eerst na, en vink het dan aan.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('checkbox')));
    expect(lichamen(AKKOORD)).toEqual([]);
  });

  it('verstuurt de verklaring; het dossier houdt zijn plaats en de lijst wordt niet opnieuw geraadpleegd', async () => {
    bff.routes[AKKOORD] = ok(noraAkkoord[0]!);
    await opent(NORA);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ik heb nagegaan dat er geen bezwaar of beroep loopt' }));
    klik('Akkoord vastleggen');
    const melding = await screen.findByText(/^Akkoord op het vernietigen van dossier 2027-000004 is vastgelegd/);
    await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
    expect(lichamen(AKKOORD)).toEqual([{ geenBezwaar: true }]);
    expect(rijen()[1]?.slice(4)).toEqual(['Akkoord', 'Uitzonderen']);
    expect(lichamen(LIJST)).toHaveLength(1);
  });

  it('ging het dossier intussen open, dan zegt het scherm dat en blijft alles staan', async () => {
    bff.routes[AKKOORD] = geweigerd(409, 'niet op de lijst');
    await opent(NORA);
    fireEvent.click(screen.getByRole('checkbox'));
    klik('Akkoord vastleggen');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Er is geen akkoord vastgelegd.*staat niet meer op de vernietigingslijst/,
    );
    expect(screen.getByRole('checkbox')).toBeTruthy();
  });

  it('annuleren sluit het formulier en zet de focus terug op de knop', async () => {
    await opent(NORA);
    klik('Annuleren');
    expect(screen.queryByRole('checkbox')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: NORA })));
  });

  it('zolang een formulier open staat, doen de andere knoppen niets', async () => {
    await opent(NORA);
    klik(/^Uitzonderen: dossier 2027-000007/);
    expect(screen.getByRole('checkbox')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
  });
});

describe('uitzonderen (V-I31)', () => {
  const NORA = /^Uitzonderen: dossier 2027-000004/;
  const vulIn = (reden: string, dag: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Reden' }), { target: { value: reden } });
    fireEvent.change(screen.getByLabelText('Laatste dag'), { target: { value: dag } });
  };

  it('vraagt een reden en een laatste dag', async () => {
    await opent(NORA);
    klik('Dossier uitzonderen');
    expect(screen.getByText('Schrijf waarom het dossier langer moet blijven.')).toBeTruthy();
    expect(screen.getByText('Vul in tot en met welke dag het dossier blijft.')).toBeTruthy();
    vulIn('x'.repeat(501), '2038-01-01');
    klik('Dossier uitzonderen');
    expect(screen.getByText('De reden heeft hoogstens 500 tekens.')).toBeTruthy();
    expect(lichamen(UITZONDEREN)).toEqual([]);
  });

  it('haalt het dossier van de lijst en zegt tot wanneer', async () => {
    bff.routes[UITZONDEREN] = ok({ id: 'IA-4', uitgezonderdTotEnMet: '2038-01-31' });
    await opent(NORA);
    vulIn(' Er loopt nog een klacht. ', '2038-01-31');
    klik('Dossier uitzonderen');
    expect(await screen.findByText(/^Dossier 2027-000004 blijft tot en met 31 januari 2038/)).toBeTruthy();
    expect(lichamen(UITZONDEREN)).toEqual([{ reden: 'Er loopt nog een klacht.', einddatum: '2038-01-31' }]);
    expect(rijen().map((r) => r[0])).toEqual(['2032-000009', '2027-000007']);
    // Alleen het overzicht eronder komt opnieuw op.
    await waitFor(() => expect(lichamen(UITGEZONDERD)).toHaveLength(2));
    expect(lichamen(LIJST)).toHaveLength(1);
  });

  it('zet een fout van de API bij het veld', async () => {
    bff.routes[UITZONDEREN] = geweigerd(422, 'einddatum niet in de toekomst');
    await opent(NORA);
    vulIn('Er loopt nog een klacht.', '2020-01-31');
    klik('Dossier uitzonderen');
    expect(await screen.findByText('Kies een dag na vandaag.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Reden' }) as HTMLTextAreaElement).value).toBe(
      'Er loopt nog een klacht.',
    );
  });

  it('zegt bij een dossier met akkoord dat het akkoord vervalt', async () => {
    await opent(/^Uitzonderen: dossier 2032-000009/);
    expect(screen.getByText(/Je akkoord vervalt\./)).toBeTruthy();
  });
});

describe('de uitgezonderde dossiers (V-I35)', () => {
  const WIJZIGEN = 'POST /api/inkomen/vernietigingslijst/IA-5/uitzonderen';
  const KNOP = 'Andere laatste dag kiezen voor dossier 2027-000005';
  const overzicht = () => screen.findByRole('table', { name: /^Uitgezonderd van vernietigen/ });
  const openMet = async (uitgezonderd: Route) => {
    bff.routes[UITGEZONDERD] = uitgezonderd;
    await open();
    await screen.findByRole('table', { name: /^Vernietigingslijst/ });
  };

  it('toont tot wanneer, waarom en wie het vastlegde, zonder link', async () => {
    await openMet(ok(uitgezonderdeDossiers));
    const tabel = await overzicht();
    const cellen = within(tabel)
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell').map(celtekst));
    expect(cellen).toEqual([
      [
        '2027-000005Gesloten op 15 februari 2027',
        '30 juni 2037',
        'Er loopt nog een klacht over de behandeling. Die is naar verwachting in juni klaar.',
        'Imke Synthetisch23 maart 2037',
        'Andere laatste dag',
      ],
      [
        '2027-000002Gesloten op 20 januari 2027',
        '31 januari 2038',
        'Nodig voor een onderzoek van de rekenkamer.',
        'Naam onbekend2 februari 2037',
        'Andere laatste dag',
      ],
    ]);
    expect(within(tabel).queryAllByRole('link')).toEqual([]);
  });

  it('zegt het als er geen is, ook als de lijst erboven leeg is', async () => {
    await open(nietsTeVernietigen);
    expect(await screen.findByText('Er is nu geen dossier van jouw team uitgezonderd.')).toBeTruthy();
  });

  it('een storing in het overzicht laat de lijst staan', async () => {
    await openMet(() => ({ status: 500 }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/uitgezonderde dossiers konden niet/);
    expect(rijen()).toHaveLength(3);
  });

  it('wijzigt de laatste dag met een eigen reden, en noemt de uitzondering die er stond', async () => {
    bff.routes[WIJZIGEN] = ok({ id: 'IA-5', uitgezonderdTotEnMet: '2037-04-30' });
    await openMet(ok(uitgezonderdeDossiers));
    await overzicht();
    klik(KNOP);
    const dag = screen.getByLabelText<HTMLInputElement>('Laatste dag');
    expect(dag.value).toBe('2037-06-30');
    klik('Laatste dag wijzigen');
    expect(screen.getByText('Schrijf waarom de laatste dag verandert.')).toBeTruthy();
    expect(lichamen(WIJZIGEN)).toEqual([]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Reden' }), { target: { value: ' De klacht is klaar. ' } });
    fireEvent.change(dag, { target: { value: '2037-04-30' } });
    klik('Laatste dag wijzigen');
    const melding = await screen.findByText(/^Dossier 2027-000005 blijft tot en met 30 april 2037/);
    await waitFor(() => expect(document.activeElement?.contains(melding)).toBe(true));
    expect(lichamen(WIJZIGEN)).toEqual([{ reden: 'De klacht is klaar.', einddatum: '2037-04-30', vervangt: 12 }]);
    await waitFor(() => expect(lichamen(UITGEZONDERD)).toHaveLength(2));
    expect(lichamen(LIJST)).toHaveLength(1);
    expect(screen.queryByRole('textbox', { name: 'Reden' })).toBeNull();
  });

  it('wijzigde een ander haar intussen, dan zegt het scherm dat en blijft alles staan', async () => {
    bff.routes[WIJZIGEN] = geweigerd(409, 'uitzondering geldt niet meer');
    await openMet(ok(uitgezonderdeDossiers));
    await overzicht();
    klik(KNOP);
    fireEvent.change(screen.getByRole('textbox', { name: 'Reden' }), { target: { value: 'De klacht is klaar.' } });
    klik('Laatste dag wijzigen');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /De laatste dag is niet gewijzigd.*intussen gewijzigd of voorbij/,
    );
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Reden' }).value).toBe('De klacht is klaar.');
  });

  it('één formulier tegelijk op het hele scherm; annuleren zet de focus terug', async () => {
    await openMet(ok(uitgezonderdeDossiers));
    await overzicht();
    klik(KNOP);
    klik(/^Uitzonderen: dossier 2027-000004/);
    klik('Andere laatste dag kiezen voor dossier 2027-000002');
    expect(screen.getAllByRole('textbox', { name: 'Reden' })).toHaveLength(1);
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: KNOP })));
  });
});
