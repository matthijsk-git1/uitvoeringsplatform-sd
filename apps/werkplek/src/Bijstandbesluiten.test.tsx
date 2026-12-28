import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import {
  terVaststelling,
  terVaststellingAfwijzen,
  terVaststellingEerstReageren,
  terVaststellingEigenZaak,
  terVaststellingNietBehandelen,
  terVaststellingTerugvorderen,
} from './voorbeelden/bijstandsbesluit-ter-vaststelling';
import { bijstandsbesluiten, geenBijstandsbesluiten, metLaterBesluit } from './voorbeelden/bijstandsbesluiten';
import { inkomensbesluitvormer } from './voorbeelden/ik';

// Een besluit over bijzondere bijstand vaststellen of terugsturen (R-068 van inkomen). De regels toetst de API; hier wat de besluitvormer ziet en verstuurt.

const bff = gebruikNepBff();

const LIJST = 'GET /api/inkomen/besluiten';
const BESLUIT = `${LIJST}/IA-1`;
const VASTSTELLEN = 'POST /api/inkomen/besluiten/IA-1/vaststellen';
const TERUGSTUREN = 'POST /api/inkomen/besluiten/IA-1/terugsturen';

const open = (pad = '/bijstand/besluiten/IA-1') => {
  window.history.replaceState({}, '', pad);
  render(<App />);
};
const openMet = async (besluit: object) => {
  bff.routes[BESLUIT] = ok(besluit);
  open();
  await screen.findByRole('heading', { level: 1, name: /2027-000007/ });
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const bij = (naam: string | RegExp) =>
  screen.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent?.replace(/\s/g, ' ');
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));

beforeEach(() => {
  bff.ingelogd(inkomensbesluitvormer);
});

describe('de besluiten die op vaststellen wachten', () => {
  it('is het startscherm van de besluitvormer: zonder naam en zonder bedrag', async () => {
    bff.routes[LIJST] = ok(bijstandsbesluiten);
    open('/');
    const tabel = await screen.findByRole('table', { name: /^Besluiten over bijzondere bijstand/ });
    const [eerste] = within(tabel).getAllByRole('link');
    expect(eerste?.getAttribute('href')).toBe('/bijstand/besluiten/IA-2');
    expect(within(tabel).getByText('5 april 2027')).toBeTruthy();
    expect(tabel.textContent).not.toMatch(/Nora|€/);
    expect(screen.getByText(/inkomensbesluit nemen/)).toBeTruthy();
    const links = within(screen.getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Besluiten']);
  });

  it.each([
    ['eerder dan de beslistermijn', '2027-03-24', '24 maart 2027'],
    ['later dan de beslistermijn', '2027-05-03', '5 april 2027'],
  ])('V-I28: moet niet behandelen %s bekend zijn, dan staat de vroegste dag in de lijst', async (_, dag, tekst) => {
    bff.routes[LIJST] = ok([{ ...bijstandsbesluiten[0], beslissing: terVaststelling.beslissing, bekendTotEnMet: dag }]);
    open('/bijstand/besluiten');
    expect(within(await screen.findByRole('table')).getByText(tekst)).toBeTruthy();
  });

  it('R-070: een besluit over terugvorderen heeft geen beslistermijn', async () => {
    bff.routes[LIJST] = ok(metLaterBesluit);
    open('/bijstand/besluiten');
    const tabel = await screen.findByRole('table', { name: /^Besluiten over bijzondere bijstand/ });
    expect(within(tabel).getAllByText('geen termijn, gaat over terugvorderen')).toHaveLength(1);
  });

  it('niets te besluiten, of niet op te halen: elk een eigen tekst', async () => {
    bff.routes[LIJST] = ok(geenBijstandsbesluiten);
    open('/bijstand/besluiten');
    expect(await screen.findByText('Er wacht geen besluit op vaststellen.')).toBeTruthy();
  });

  it('niet op te halen: een fout, geen lege lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    open('/bijstand/besluiten');
    expect((await screen.findByRole('alert')).textContent).toMatch(/konden niet worden opgehaald/);
  });
});

describe('een besluit lezen (R-068)', () => {
  it('de brief met waar ze op rust: de beoordeling, de berekening en de stukken', async () => {
    await openMet(terVaststelling);
    expect(bij('Voorstel')).toBe('Toekennen: € 49,96');
    expect(bij('Inwoner')).toBe('Nora Synthetisch, 34 jaar bij de aanvraag');
    expect(bij('De noodzaak')).toBe('ja: Er is een toevoeging.');
    // Niet te laat, dus die vraag was niet aan de orde.
    expect(screen.queryByText('De uitzondering')).toBeNull();
    expect(screen.getByText('Draagkracht uit inkomen', { exact: false, selector: 'dt' })).toBeTruthy();
    const brief = within(screen.getByRole('article'));
    expect(brief.getByText(/^Op uw aanvraag van 8 februari 2027 kennen wij u/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Besluit van de Raad voor Rechtsbijstand' }).getAttribute('href')).toBe(
      '/api/inkomen/besluiten/IA-1/documenten/ID-1',
    );
  });

  it('een afwijzing zonder berekening, per post', async () => {
    await openMet(terVaststellingAfwijzen);
    expect(bij('Voorstel')).toBe('Afwijzen: de kosten zijn niet noodzakelijk');
    expect(screen.getByText(/^Er is niets berekend/)).toBeTruthy();
    expect(screen.getByText(/Na het vaststellen verstuurt de consulent de brief per post/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Vaststellen' })).toBeTruthy();
  });

  it('V-I28: niet behandelen, met de laatste dag om het bekend te maken en zonder beoordeling', async () => {
    await openMet(terVaststellingNietBehandelen);
    expect(bij('Voorstel')).toBe('Niet behandelen: bewijs van inkomen ontbreekt');
    expect(bij('Besluit uiterlijk')).toBe('24 maart 2027');
    expect(screen.getByText('Er is nog geen vraag beantwoord.')).toBeTruthy();
    expect(screen.getByText(/de gemeente beslist niet op de aanvraag zelf\.$/)).toBeTruthy();
  });

  it('V-I28: is de beslistermijn eerder om dan de vier weken, dan staat die dag er, met uitleg', async () => {
    await openMet({ ...terVaststellingNietBehandelen, bekendTotEnMet: '2027-05-03' });
    expect(bij('Besluit uiterlijk')).toBe('5 april 2027');
    expect(screen.getByText(/binnen vier weken na de laatste dag voor de stukken/).textContent).toContain(
      terVaststellingNietBehandelen.beslissing?.uitleg ?? 'geen uitleg',
    );
  });

  it('V-I8: terugvorderen, met wat er na de toekenning bekend werd en wat er hoogstens terug kan', async () => {
    bff.routes[TERUGSTUREN] = ok({ id: 'IA-1' });
    await openMet(terVaststellingTerugvorderen);
    expect(bij('Voorstel')).toBe('Terugvorderen: € 150,00 van hoogstens € 228,00');
    expect(bij('Besluit uiterlijk')).toBe('geen termijn, gaat over terugvorderen');
    expect(bij('Verschil')).toBe('€ 228,00');
    expect(bij('Hoogstens terug te vorderen')).toBe('€ 228,00');
    expect(screen.getByText(/^De Raad betaalde op 3 mei 2027/)).toBeTruthy();
    // Het eerste besluit is niet aan de orde, en er loopt geen beslistermijn.
    expect(screen.queryByRole('heading', { name: 'Beoordeling' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/beslistermijn/);
    klik('Terugsturen');
    fireEvent.change(screen.getByLabelText('Wat moet de consulent aanpassen?'), {
      target: { value: 'Weeg de schuld' },
    });
    klik('Terugsturen naar de consulent');
    expect(await screen.findByText(/biedt het daarna opnieuw aan\.$/)).toBeTruthy();
    expect(lichamen(TERUGSTUREN)).toEqual([{ volgnummer: 2, versie: 1, reden: 'Weeg de schuld' }]);
  });

  it('R-063: de besluitvormer ziet ook dat de inwoner misschien eerst mag reageren', async () => {
    await openMet(terVaststellingEerstReageren);
    expect(screen.getByText('Laat de inwoner misschien eerst reageren.')).toBeTruthy();
  });

  it('wie zelf aan de aanvraag werkte, kan niet vaststellen en niet terugsturen', async () => {
    await openMet(terVaststellingEigenZaak);
    expect(screen.getByText(/^Je werkte zelf aan deze aanvraag/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /vaststellen|terugsturen/i })).toBeNull();
  });

  it('wacht het niet meer, dan staat er waarom dat kan', async () => {
    bff.routes[BESLUIT] = () => ({ status: 404 });
    open();
    expect((await screen.findByRole('alert')).textContent).toMatch(/wacht niet \(meer\) op vaststellen/);
  });
});

describe('vaststellen', () => {
  it('na een bevestiging, voor de versie op het scherm; daarna is er niets meer te doen', async () => {
    bff.routes[VASTSTELLEN] = ok({
      id: 'IA-1',
      kenmerk: 'B-2027-000012',
      dagtekening: '2027-02-22',
      bezwaarTot: '2027-04-05',
    });
    await openMet(terVaststelling);
    klik('Vaststellen en bekendmaken');
    expect(lichamen(VASTSTELLEN)).toEqual([]);
    expect(screen.getByText(/als bericht in het portaal, met de dag van vandaag/)).toBeTruthy();
    klik('Ja, vaststellen en bekendmaken');
    expect(await screen.findByText(/kenmerk B-2027-000012.*Bezwaar kan tot en met 5 april 2027\./)).toBeTruthy();
    expect(lichamen(VASTSTELLEN)).toEqual([{ volgnummer: 1, versie: 2 }]);
    expect(lichamen(TERUGSTUREN)).toEqual([]);
    await waitFor(() => expect(document.activeElement?.id).toBe('vaststellen-bericht'));
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('button', { name: /vaststellen/i })).toBeNull();
  });

  it('per post is het daarna nog niet bekendgemaakt', async () => {
    bff.routes[VASTSTELLEN] = ok({
      id: 'IA-1',
      kenmerk: 'B-2027-000012',
      dagtekening: '2027-02-22',
      bezwaarTot: null,
    });
    await openMet(terVaststellingAfwijzen);
    klik('Vaststellen');
    klik('Ja, vaststellen');
    expect(await screen.findByText(/De consulent verstuurt het per post; pas dan begint de termijn/)).toBeTruthy();
  });

  it.each([
    [geweigerd(409, 'onderbouwing veranderd'), /niet vastgesteld\. De beoordeling, de berekening of een gegeven/],
    [geweigerd(422, 'eigen zaak'), /niet vastgesteld\. Je werkte zelf aan deze aanvraag/],
    [(() => ({ status: 404 })) as Route, /wacht niet \(meer\) op vaststellen\. Het besluit is niet vastgesteld/],
  ])('geweigerd: wat er is, en het besluit blijft staan', async (route, tekst) => {
    bff.routes[VASTSTELLEN] = route;
    await openMet(terVaststelling);
    klik('Vaststellen en bekendmaken');
    klik('Ja, vaststellen en bekendmaken');
    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    expect(screen.getByRole('article')).toBeTruthy();
  });
});

describe('terugsturen', () => {
  it('met een reden, en niet zonder', async () => {
    bff.routes[TERUGSTUREN] = ok({ id: 'IA-1' });
    await openMet(terVaststelling);
    klik('Terugsturen');
    klik('Terugsturen naar de consulent');
    expect(await screen.findByText('Schrijf wat er aan het besluit mankeert.')).toBeTruthy();
    expect(lichamen(TERUGSTUREN)).toEqual([]);
    fireEvent.change(screen.getByLabelText('Wat moet de consulent aanpassen?'), {
      target: { value: ' Schrijf ook waarom het op tijd was. ' },
    });
    klik('Terugsturen naar de consulent');
    expect(await screen.findByText(/^Het besluit is teruggestuurd naar de consulent/)).toBeTruthy();
    expect(lichamen(TERUGSTUREN)).toEqual([{ volgnummer: 1, versie: 2, reden: 'Schrijf ook waarom het op tijd was.' }]);
  });

  it('annuleren wist de reden en zet de focus terug op de knop', async () => {
    await openMet(terVaststelling);
    klik('Terugsturen');
    fireEvent.change(screen.getByLabelText('Wat moet de consulent aanpassen?'), { target: { value: 'Toch niet' } });
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement?.id).toBe('terugsturen'));
    klik('Terugsturen');
    expect((screen.getByLabelText('Wat moet de consulent aanpassen?') as HTMLTextAreaElement).value).toBe('');
  });
});
