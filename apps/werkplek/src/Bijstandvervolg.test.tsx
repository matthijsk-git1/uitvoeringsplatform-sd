import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  afgehandeld,
  eerstHetStuk,
  geenToekenning,
  ingetrokken,
  nogNietsVeranderd,
  nogTeVersturen,
  stukBeoordelen,
  stukkenBeoordeeld,
  terugvorderen,
  teruggaveNagaan,
} from './voorbeelden/bijstandsvervolg';
import { bijstandszaakBesloten } from './voorbeelden/bijstandszaak';
import { inkomensconsulent } from './voorbeelden/ik';

// Wat er na een toekenning bekend wordt (R-070 van inkomen; V-I8, V-I18, V-I26). De regels toetst de API; hier wat het scherm toont en verstuurt.

const bff = gebruikNepBff();

const API = '/api/inkomen/aanvragen/IA-1/vervolg';
const ADRES = '/bijstand/aanvragen/IA-1/vervolg';
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const open = async (vervolg: object) => {
  bff.routes[`GET ${API}`] = ok(vervolg);
  window.history.replaceState({}, '', ADRES);
  render(<App />);
  await screen.findByRole('heading', { level: 2, name: /^(Wat er na het besluit bekend werd|Niets vast te leggen)$/ });
};
const eerstNodig = () => screen.queryByRole('region', { name: 'Eerst nodig' });
const vul = (label: string | RegExp, waarde: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: waarde } });
const kies = (groep: string, keuze: string | RegExp) =>
  fireEvent.click(within(screen.getByRole('group', { name: groep })).getByRole('radio', { name: keuze }));
const legVast = (wat: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Iets vastleggen' }));
  kies('Wat veranderde er?', wat);
};
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
});

describe('wat er bekend werd en wat er te doen is', () => {
  it('nog niets: geen taak, en niets terug te vorderen', async () => {
    await open(nogNietsVeranderd);
    expect(screen.getByText('Nog niets.')).toBeTruthy();
    expect(eerstNodig()).toBeNull();
    expect(screen.queryByRole('link', { name: /Besluit over terugvorderen/ })).toBeNull();
  });

  it('zonder toekenning is er niets vast te leggen', async () => {
    await open(geenToekenning);
    expect(screen.getByText(/geen bijstand toegekend/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Iets vastleggen' })).toBeNull();
  });

  it('V-I8: de inwoner kreeg geld terug, dus eerst een besluit; de rest is dan nog niet af te handelen', async () => {
    await open(ingetrokken);
    const punten = within(eerstNodig()!);
    expect(punten.getByRole('link', { name: 'Besluit voorbereiden' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1/vervolgbesluit',
    );
    expect(punten.getByText(/Afhandelen kan na het besluit/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Afhandelen' })).toBeNull();
    expect(screen.getByText('De Raad betaalde op 3 mei 2027 € 228,00 terug', { exact: false })).toBeTruthy();
  });

  it('het besluit moet nog op de post', async () => {
    await open({ ...nogTeVersturen, zaakkop: { ...nogTeVersturen.zaakkop, vervolgNodig: true } });
    expect(within(eerstNodig()!).getByRole('link', { name: 'Naar het besluit' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Besluit over terugvorderen bekijken' })).toBeTruthy();
  });

  it('niet aan jou toegewezen', async () => {
    window.history.replaceState({}, '', ADRES);
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet aan jou toegewezen/);
  });

  it('van het overzicht leidt "Eerst nodig" hierheen', async () => {
    bff.routes['GET /api/inkomen/aanvragen/IA-1'] = ok({ ...bijstandszaakBesloten, vervolgNodig: true });
    window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1');
    render(<App />);
    expect((await screen.findByRole('link', { name: 'Naar de wijziging' })).getAttribute('href')).toBe(ADRES);
  });
});

describe('een taak afhandelen', () => {
  it('V-I26: met een toelichting, en daarna staat ze bij het gegeven', async () => {
    await open(teruggaveNagaan);
    klik('Afhandelen');
    const veld = screen.getByLabelText('Wat heb je gedaan?');
    await waitFor(() => expect(document.activeElement).toBe(veld));
    fireEvent.submit(screen.getByRole('form', { name: 'Afhandelen' }));
    expect(screen.getByText('Schrijf wat je hebt gedaan.')).toBeTruthy();
    bff.routes[`POST ${API}/afhandeling`] = ok(afgehandeld);
    fireEvent.change(veld, { target: { value: ' Synthetisch: nagevraagd. ' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Afhandelen' }));
    await screen.findByText('Afgehandeld.');
    expect(verstuurd(`POST ${API}/afhandeling`)).toEqual([{ feit: 5, toelichting: 'Synthetisch: nagevraagd.' }]);
    expect(eerstNodig()).toBeNull();
    expect(screen.getByText(/^Afgehandeld op 12 mei 2027/)).toBeTruthy();
  });

  it('annuleren zet de focus terug op de knop', async () => {
    await open(teruggaveNagaan);
    klik('Afhandelen');
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Afhandelen' })));
  });
});

describe('een stuk na de toekenning (V-I34)', () => {
  const STUK = `POST ${API}/stukken/ID-3/afhandeling`;
  const TOEVOEGEN = 'POST /api/inkomen/aanvragen/IA-1/documenten';

  it('is een taak, met het stuk om op te halen', async () => {
    await open(stukBeoordelen);
    const punten = within(eerstNodig()!);
    expect(punten.getByText(/beoordeel het nieuwe stuk/)).toBeTruthy();
    expect(punten.getByText(/door de inwoner gestuurd op 10 mei 2027/)).toBeTruthy();
    expect(punten.getByRole('link', { name: 'Bewijs dat de inwoner geld terugkreeg' }).getAttribute('href')).toBe(
      '/api/inkomen/aanvragen/IA-1/documenten/ID-3',
    );
    expect(screen.getByText(/Nog te beoordelen\./)).toBeTruthy();
  });

  it('vastleggen wat erin staat: het formulier kent het stuk al, en het gaat mee', async () => {
    await open(stukBeoordelen);
    klik('Vastleggen wat erin staat');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('form', { name: 'Vastleggen wat er veranderde' })),
    );
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'De inwoner kreeg geld terug' }).checked).toBe(true);
    vul('Bedrag dat de inwoner terugkreeg', '228,00');
    kies('Wie betaalde het terug?', 'De Raad');
    vul('Dag waarop de inwoner het geld kreeg', '2027-05-03');
    vul('Uit welk stuk blijkt dit?', 'afschrift van 3 mei');
    vul('Dag waarop de gemeente dit hoorde', '2027-05-10');
    bff.routes[`POST ${API}/feiten`] = ok(stukkenBeoordeeld);
    klik('Vastleggen');
    await screen.findByText(/^Vastgelegd\./);
    expect(verstuurd(`POST ${API}/feiten`)).toMatchObject([{ uitStuk: 'ID-3', nieuw: { soort: 'teruggave' } }]);
    expect(screen.getByText(/^Vastgelegd op 11 mei 2027.*De Raad betaalde/)).toBeTruthy();
    expect(screen.getByText(/^Er veranderde niets.*hetzelfde besluit als in april/)).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Vastleggen wat er veranderde' })).toBeNull();
  });

  it('er verandert niets: alleen met een toelichting', async () => {
    await open(stukBeoordelen);
    klik('Er verandert niets');
    const veld = screen.getByLabelText('Waarom verandert er niets?');
    await waitFor(() => expect(document.activeElement).toBe(veld));
    klik('Afhandelen');
    expect(screen.getByText('Schrijf waarom er niets verandert.')).toBeTruthy();
    fireEvent.change(veld, { target: { value: ' Synthetisch: al bekend. ' } });
    bff.routes[STUK] = ok({ ...nogNietsVeranderd, stukken: [] });
    klik('Afhandelen');
    await screen.findByText('Afgehandeld.');
    expect(verstuurd(STUK)).toEqual([{ toelichting: 'Synthetisch: al bekend.' }]);
  });

  it('annuleren zet de focus terug op de knop waar het begon', async () => {
    await open(stukBeoordelen);
    for (const knop of ['Vastleggen wat erin staat', 'Er verandert niets']) {
      klik(knop);
      klik('Annuleren');
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: knop })));
    }
  });

  it('punt 4: eerst het stuk, dan pas het besluit over terugvorderen', async () => {
    await open(eerstHetStuk);
    const punten = within(eerstNodig()!);
    expect(punten.getByText(/Beoordeel eerst het nieuwe stuk/)).toBeTruthy();
    expect(punten.queryByRole('link', { name: 'Besluit voorbereiden' })).toBeNull();
    expect(punten.getByRole('button', { name: 'Er verandert niets' })).toBeTruthy();
  });

  it('een stuk van de post toevoegen: wat ontbreekt staat bij de velden, en daarna is het een taak', async () => {
    await open(nogNietsVeranderd);
    klik('Stuk toevoegen');
    klik('Toevoegen');
    expect(screen.getByText('Kies een bestand.')).toBeTruthy();
    expect(screen.getByText('Kies wat voor stuk dit is.')).toBeTruthy();
    const bestand = new File(['%PDF-1.7 synthetisch'], 'stuk.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [bestand] } });
    kies('Wat is het?', 'Bewijs dat de inwoner geld terugkreeg');
    bff.routes[TOEVOEGEN] = () => ({ status: 422, lichaam: { reden: 'alleen PDF, JPEG of PNG' } });
    klik('Toevoegen');
    await screen.findByText('De inhoud van dit bestand is geen PDF, JPEG of PNG.');
    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: stukBeoordelen });
    klik('Toevoegen');
    await screen.findByText(/^Het stuk is toegevoegd\./);
    expect(verstuurd(TOEVOEGEN)[1]).toEqual({ soort: 'bewijs van teruggave', inhoud: btoa('%PDF-1.7 synthetisch') });
    expect(within(eerstNodig()!).getByText(/beoordeel het nieuwe stuk/)).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Stuk toevoegen' })).toBeNull();
  });
});

describe('vastleggen wat er veranderde', () => {
  it('een nieuw besluit van de Raad', async () => {
    await open(nogNietsVeranderd);
    legVast('De Raad nam een nieuw besluit');
    vul('Nieuwe eigen bijdrage', '196,00');
    kies('Soort toevoeging', 'Gewone toevoeging');
    kies('Staat in het besluit dat de verlaging is toegepast?', 'Ja');
    vul('Datum van het besluit', '2027-04-19');
    vul('Kenmerk van de Raad', '2 AB 1234 ');
    vul('Dag waarop de gemeente dit hoorde', '2027-05-10');
    bff.routes[`POST ${API}/feiten`] = ok(teruggaveNagaan);
    klik('Vastleggen');
    await screen.findByText(/^Vastgelegd\. Kijk bij "Eerst nodig"/);
    expect(verstuurd(`POST ${API}/feiten`)).toEqual([
      {
        gezien: 4,
        bekendOp: '2027-05-10',
        vervangt: null,
        nieuw: {
          soort: 'besluit van de Raad',
          eigenBijdrage: 19_600,
          besluit: { datum: '2027-04-19', kenmerk: '2 AB 1234', soort: 'gewone toevoeging', verlaging: true },
        },
      },
    ]);
  });

  it('een teruggave verbeteren: welk gegeven niet klopte, en nul als er niets terugkwam', async () => {
    await open(terugvorderen);
    legVast('De inwoner kreeg geld terug');
    kies('Is dit nieuw, of verbeter je iets?', /^Verbetering van: De Raad betaalde/);
    expect(screen.getByText(/toch niet, vul dan 0 in/)).toBeTruthy();
    vul('Bedrag dat de inwoner terugkreeg', '0');
    kies('Wie betaalde het terug?', 'De Raad');
    vul('Dag waarop de inwoner het geld kreeg', '2027-05-03');
    vul('Uit welk stuk blijkt dit?', 'brief van de Raad van 1 juni');
    vul('Dag waarop de gemeente dit hoorde', '2027-06-02');
    bff.routes[`POST ${API}/feiten`] = ok(teruggaveNagaan);
    klik('Vastleggen');
    await screen.findByText(/^Vastgelegd\./);
    expect(verstuurd(`POST ${API}/feiten`)).toEqual([
      {
        gezien: 6,
        bekendOp: '2027-06-02',
        vervangt: 6,
        nieuw: {
          soort: 'teruggave',
          bedrag: 0,
          betaaldDoor: 'Raad',
          stuk: 'brief van de Raad van 1 juni',
          geldtVanaf: '2027-05-03',
        },
      },
    ]);
  });

  it('een ingetrokken toevoeging', async () => {
    await open(terugvorderen);
    legVast('De toevoeging is ingetrokken');
    expect(screen.queryByLabelText(/Bedrag|eigen bijdrage$/)).toBeNull();
    kies('Waarom is de toevoeging ingetrokken?', 'Onjuiste gegevens');
    vul('Ingetrokken vanaf', '2027-05-20');
    vul('Dag waarop de gemeente dit hoorde', '2027-05-24');
    bff.routes[`POST ${API}/feiten`] = ok(ingetrokken);
    klik('Vastleggen');
    await screen.findByText(/^Vastgelegd\./);
    expect(verstuurd(`POST ${API}/feiten`)).toEqual([
      {
        gezien: 6,
        bekendOp: '2027-05-24',
        vervangt: null,
        nieuw: { soort: 'toevoeging ingetrokken', reden: 'onjuiste gegevens', geldtVanaf: '2027-05-20' },
      },
    ]);
  });

  it('wat er ontbreekt staat bij de velden, en er gaat niets weg', async () => {
    await open(terugvorderen);
    klik('Iets vastleggen');
    klik('Vastleggen');
    expect(screen.getByText('Kies wat er veranderde.')).toBeTruthy();
    kies('Wat veranderde er?', 'De inwoner kreeg geld terug');
    klik('Vastleggen');
    for (const fout of [/Kies of dit nieuw is/, /^Vul een bedrag/, /Kies wie het geld/, /Schrijf uit welk stuk/]) {
      expect(screen.getByText(fout)).toBeTruthy();
    }
    expect(screen.getAllByText('Vul een bestaande dag in.')).toHaveLength(2);
    expect(verstuurd(`POST ${API}/feiten`)).toEqual([]);
  });

  it('een weigering van de API staat bij het veld', async () => {
    await open(nogNietsVeranderd);
    legVast('De toevoeging is ingetrokken');
    kies('Waarom is de toevoeging ingetrokken?', 'Onjuiste gegevens');
    vul('Ingetrokken vanaf', '2099-01-01');
    vul('Dag waarop de gemeente dit hoorde', '2027-05-24');
    bff.routes[`POST ${API}/feiten`] = () => ({ status: 422, lichaam: { reden: 'datum in de toekomst' } });
    klik('Vastleggen');
    await screen.findByText(/ligt in de toekomst/);
    expect(document.activeElement).toBe(screen.getByLabelText('Ingetrokken vanaf'));
  });
});
