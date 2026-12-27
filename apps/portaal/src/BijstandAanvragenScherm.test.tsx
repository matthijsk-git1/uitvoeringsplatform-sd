import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { beschrijvingVan } from './test/beschrijving';
import { gebruikNepBff } from './test/nep-bff';
import { bijstandAangevraagd, bijstandAangevraagdBijMedewerker } from './voorbeelden/bijstand-aangevraagd';
import {
  bijstandsformulier,
  bijstandsformulierVolgendeMaand,
  geenBijstandsformulier,
} from './voorbeelden/bijstandsformulier';

// Bijzondere bijstand aanvragen (`/bijstand/aanvragen`, R-060 tot en met R-062 van inkomen).

const bff = gebruikNepBff();
const FORMULIER = 'GET /api/portaal/inkomen/formulier';
const AANVRAGEN = 'POST /api/portaal/inkomen/aanvragen';
const VOORKEUR = 'PUT /api/portaal/kennisgeving';
const IBAN = 'NL91 ABNA 0417 1643 00';

function opAanvragen(formulier: unknown = bijstandsformulier) {
  window.history.replaceState({}, '', '/bijstand/aanvragen');
  bff.routes[FORMULIER] = () => ({ status: 200, lichaam: formulier });
  render(<App />);
}

const verstuur = () => fireEvent.click(screen.getByRole('button', { name: 'Aanvraag versturen' }));
const typ = (naam: string | RegExp, waarde: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: naam }), { target: { value: waarde } });
const vermogensvraag = () => screen.getByRole('group', { name: /^Is uw vermogen nu meer dan/ });
const kiesVermogen = (antwoord: 'Ja' | 'Nee') =>
  fireEvent.click(within(vermogensvraag()).getByRole('radio', { name: antwoord }));
const instemming = () =>
  screen.findByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' });

async function vulIn() {
  fireEvent.click(await screen.findByRole('radio', { name: 'Ik woon alleen' }));
  typ(/^Wat was uw inkomen in/, '1.448,05');
  kiesVermogen('Nee');
  typ('Op welk rekeningnummer wilt u het geld krijgen?', ` ${IBAN} `);
}
async function vulInEnVerstuur() {
  await vulIn();
  verstuur();
}

const verstuurd = () =>
  bff.verzoeken
    .filter((v) => `${v.methode} ${v.pad}` === AANVRAGEN)
    .map((v) => JSON.parse(v.lichaam ?? '{}') as unknown);
const ontvangen = () => screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' });

describe('bijzondere bijstand aanvragen (R-060)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: bijstandAangevraagd });
  });

  it('V-I1: de vier vragen, en daarna de ontvangstbevestiging met de uiterste beslisdatum', async () => {
    opAanvragen();
    await vulIn();
    expect(screen.getByRole('textbox', { name: 'Wat was uw inkomen in januari 2027?' })).toBeTruthy();
    expect(vermogensvraag().textContent?.replace(/\s/g, ' ')).toContain('meer dan € 8.265,00?');
    // Bij nee vraagt het formulier geen bedrag (B-020 art. 5 lid 1 onder c).
    expect(screen.queryByRole('textbox', { name: 'Hoe hoog is uw vermogen?' })).toBeNull();

    verstuur();

    await ontvangen();
    expect(screen.getByText('Zaaknummer').nextElementSibling?.textContent).toBe('2027-000007');
    expect(screen.getByText('Ontvangen op').nextElementSibling?.textContent).toBe('8 februari 2027');
    expect(screen.getByText('Beslissing uiterlijk op').nextElementSibling?.textContent).toBe('5 april 2027');
    expect(screen.getByText(bijstandAangevraagd.ontvangstbevestiging.beslissing.uitleg)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Besluit versturen' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
    expect(verstuurd()).toEqual([
      {
        leefvorm: 'alleen',
        inkomensmaand: '2027-01-01',
        maandinkomen: 144_805,
        getoondeGrens: 826_500,
        vermogen: null,
        rekeningnummer: IBAN,
        instemmingPortaal: false,
        inzending: expect.stringMatching(/^[0-9a-f-]{36}$/),
      },
    ]);
    expect(bff.verzoeken.find((v) => v.methode === 'POST')?.headers.get('X-Werkplek')).toBe('1');
  });

  it('V-I16: wie samenwoont, kan gewoon aanvragen en krijgt geen afwijzing', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: bijstandAangevraagdBijMedewerker });
    opAanvragen();
    await vulIn();
    fireEvent.click(screen.getByRole('radio', { name: 'Met mijn partner' }));
    verstuur();

    await ontvangen();
    expect(screen.getByText(/^Een medewerker van de gemeente behandelt uw aanvraag/)).toBeTruthy();
    expect(screen.queryByText(/afgewezen|afwijzing/i)).toBeNull();
    expect(verstuurd()).toMatchObject([{ leefvorm: 'met partner' }]);
  });

  it('meer vermogen dan de grens: dan pas het bedrag, en dat moet boven de grens liggen', async () => {
    opAanvragen();
    await vulIn();
    kiesVermogen('Ja');
    typ('Hoe hoog is uw vermogen?', '8265');
    verstuur();
    const veld = screen.getByRole('textbox', { name: 'Hoe hoog is uw vermogen?' });
    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(beschrijvingVan(veld).replace(/\s/g, ' ')).toContain('Dit is niet meer dan € 8.265,00.');
    expect(verstuurd()).toEqual([]);

    typ('Hoe hoog is uw vermogen?', '8265,01');
    verstuur();
    await ontvangen();
    expect(verstuurd()).toMatchObject([{ vermogen: 826_501 }]);
  });

  it('zonder antwoorden: een fout bij elk veld, de focus op het eerste, en geen verzoek', async () => {
    opAanvragen();
    const eerste = await screen.findByRole('radio', { name: 'Ik woon alleen' });
    verstuur();

    await waitFor(() => expect(document.activeElement).toBe(eerste));
    expect(beschrijvingVan(screen.getByRole('group', { name: 'Met wie woont u?' }))).toContain('Kies met wie u woont.');
    expect(beschrijvingVan(screen.getByRole('textbox', { name: /^Wat was uw inkomen/ }))).toContain(
      'Vul een bedrag in',
    );
    expect(beschrijvingVan(vermogensvraag())).toContain('Kies ja of nee.');
    expect(beschrijvingVan(screen.getByRole('textbox', { name: /^Op welk rekeningnummer/ }))).toContain('(IBAN)');
    expect(verstuurd()).toEqual([]);
  });

  it('een rekeningnummer dat de API weigert: de fout bij het veld met de focus, tot het verandert', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 422, lichaam: { reden: 'geen geldig rekeningnummer' } });
    opAanvragen();
    await vulInEnVerstuur();

    const veld = screen.getByRole('textbox', { name: /^Op welk rekeningnummer/ });
    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(beschrijvingVan(veld)).toContain('Vul een rekeningnummer (IBAN) in dat klopt');
    expect(screen.queryByRole('alert')).toBeNull();

    typ(/^Op welk rekeningnummer/, 'NL02 ABNA 0123 4567 89');
    expect(veld.getAttribute('aria-invalid')).not.toBe('true');
  });

  it('intussen een nieuwe maand: het formulier vraagt het inkomen opnieuw, en de rest blijft staan', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 422, lichaam: { reden: 'andere maand' } });
    opAanvragen();
    await vulIn();
    bff.routes[FORMULIER] = () => ({ status: 200, lichaam: bijstandsformulierVolgendeMaand });
    verstuur();

    expect((await screen.findByRole('alert')).textContent).toMatch(/is een vraag veranderd/);
    const inkomen = screen.getByRole<HTMLInputElement>('textbox', { name: 'Wat was uw inkomen in februari 2027?' });
    expect(inkomen.value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(inkomen));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Ik woon alleen' }).checked).toBe(true);

    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: bijstandAangevraagd });
    typ(/^Wat was uw inkomen/, '1500');
    kiesVermogen('Nee');
    verstuur();
    await ontvangen();
    expect(verstuurd().at(-1)).toMatchObject({ inkomensmaand: '2027-02-01', maandinkomen: 150_000 });
  });

  it('intussen een andere vermogensgrens: alleen die vraag opnieuw', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 422, lichaam: { reden: 'grens gewijzigd' } });
    opAanvragen();
    await vulIn();
    bff.routes[FORMULIER] = () => ({
      status: 200,
      lichaam: { formulier: { ...bijstandsformulier.formulier, vermogensgrens: 900_000 } },
    });
    verstuur();

    await screen.findByRole('alert');
    expect(vermogensvraag().textContent?.replace(/\s/g, ' ')).toContain('meer dan € 9.000,00?');
    await waitFor(() => expect(vermogensvraag().contains(document.activeElement)).toBe(true));
    expect(within(vermogensvraag()).queryByRole('radio', { checked: true })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: /^Wat was uw inkomen/ }).value).toBe('1.448,05');
  });

  it.each([
    [409, { reden: 'al ontvangen' }, /^Uw aanvraag was al ontvangen/],
    [503, undefined, /^Het portaal is even bezet\. Uw aanvraag is niet verstuurd; probeer het zo opnieuw\.$/],
    [500, undefined, /^Uw aanvraag kon niet worden verstuurd/],
  ])(
    'een fout bij het versturen (%i): een melding, en wat is ingevuld blijft staan',
    async (status, lichaam, tekst) => {
      bff.routes[AANVRAGEN] = () => ({ status, ...(lichaam === undefined ? {} : { lichaam }) });
      opAanvragen();
      await vulInEnVerstuur();

      expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
      expect(screen.getByRole<HTMLInputElement>('textbox', { name: /^Wat was uw inkomen/ }).value).toBe('1.448,05');
    },
  );

  it('kan aanvragen in deze gemeente niet: geen formulier, wel waar de inwoner terecht kan', async () => {
    opAanvragen(geenBijstandsformulier);

    expect((await screen.findByRole('status')).textContent).toMatch(/Neem contact op met de gemeente/);
    expect(screen.queryByRole('button', { name: 'Aanvraag versturen' })).toBeNull();
  });

  it('blijkt dat pas bij het versturen, dan staat er hetzelfde, met de focus op de kop', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 422, lichaam: { reden: 'gemeente niet ingesteld' } });
    opAanvragen();
    await vulInEnVerstuur();

    expect((await screen.findByRole('status')).textContent).toMatch(/Neem contact op met de gemeente/);
    // De focus verschuift in een effect na het tekenen: het bericht staat er dan al.
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Bijzondere bijstand aanvragen'));
  });

  it('het formulier kon niet worden opgehaald: een fout, en niet "u kunt niet aanvragen"', async () => {
    window.history.replaceState({}, '', '/bijstand/aanvragen');
    bff.routes[FORMULIER] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('berichten over de aanvraag via het portaal (Awb art. 2:8; R-021)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: bijstandAangevraagd });
  });

  it('wat er zonder instemming gebeurt, staat vóór de keuze; het adres gaat na de aanvraag naar de voorkeur', async () => {
    bff.routes[VOORKEUR] = () => ({
      status: 200,
      lichaam: { adres: 'nora@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    });
    opAanvragen();
    const vakje = await instemming();
    expect(beschrijvingVan(vakje)).toMatch(/Zonder uw instemming krijgt u het besluit per post/);
    expect(screen.queryByRole('textbox', { name: 'E-mailadres (niet verplicht)' })).toBeNull();
    fireEvent.click(vakje);
    await screen.findByRole('textbox', { name: 'E-mailadres (niet verplicht)' });
    typ('E-mailadres (niet verplicht)', 'nora@example.org');
    await vulInEnVerstuur();

    await ontvangen();
    expect(verstuurd()).toMatchObject([{ instemmingPortaal: true }]);
    // Het adres staat niet in de aanvraag: Inkomen leest de voorkeur alleen (ADR-0050).
    expect(JSON.stringify(verstuurd())).not.toContain('nora@example.org');
    const schrijven = bff.verzoeken.filter((v) => v.methode !== 'GET');
    expect(schrijven.map((v) => `${v.methode} ${v.pad}`)).toEqual([AANVRAGEN, VOORKEUR]);
    expect(JSON.parse(schrijven[1]?.lichaam ?? '{}')).toEqual({ adres: 'nora@example.org', wilKennisgeving: true });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is het adres niet opgeslagen, dan is de aanvraag er wel en wijst het portaal naar Berichten', async () => {
    bff.routes[VOORKEUR] = () => ({ status: 500 });
    opAanvragen();
    fireEvent.click(await instemming());
    await screen.findByRole('textbox', { name: 'E-mailadres (niet verplicht)' });
    typ('E-mailadres (niet verplicht)', 'nora@example.org');
    await vulInEnVerstuur();

    await ontvangen();
    const melding = screen.getByRole('alert');
    expect(melding.textContent).toMatch(/e-mailadres kon niet worden opgeslagen.+Uw aanvraag is wel ontvangen/);
    expect(within(melding).getByRole('link', { name: 'Berichten' }).getAttribute('href')).toBe(
      '/berichten#kennisgeving',
    );
  });

  it('een adres dat niet klopt: de fout bij het veld, vóór er iets is verstuurd', async () => {
    opAanvragen();
    fireEvent.click(await instemming());
    const veld = await screen.findByRole('textbox', { name: 'E-mailadres (niet verplicht)' });
    typ('E-mailadres (niet verplicht)', 'nora@');
    await vulInEnVerstuur();

    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(beschrijvingVan(veld)).toContain('Vul een geldig e-mailadres in, of laat het veld leeg.');
    expect(verstuurd()).toEqual([]);
  });

  it('wie al koos voor of tegen de mail, krijgt de vraag niet', async () => {
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: false, opnieuwInstellen: false },
    });
    opAanvragen();
    fireEvent.click(await instemming());
    expect(screen.queryByRole('textbox', { name: 'E-mailadres (niet verplicht)' })).toBeNull();
  });
});
