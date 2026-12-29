import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Controlestand } from './bff/controles';
import type { Controle } from './bff/voorstellen';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { controles, controlesAllesAan, controlesMetVoorstellen } from './voorbeelden/controles';
import { beheerder, teamleider } from './voorbeelden/ik';

// De controles op `/beheer/inrichting/controles` (R-078, ADR-0052). De beheerder zet er zelf een aan, en ziet vooraf hoeveel besluiten er vervallen.
// Uitzetten gaat met een voorstel (R-079). De API toetst alles en weigert met een vaste reden, ook als een collega eerder was.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/controles';
const TOETS = `${PAD}/toets`;

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/controles');
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const formulier = (titel = 'Toets bij de Wmo') => within(screen.getByRole('form', { name: `${titel} aanzetten` }));
const dag = () => formulier().getByLabelText<HTMLInputElement>('Gaat aan op', { exact: false, selector: 'input' });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const nakijken = (titel?: string) =>
  fireEvent.click(formulier(titel).getByRole('button', { name: 'Wijziging nakijken' }));
const posts = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === pad).map((v) => v.body);
const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));

const kijkNa = async (ingangsdag = '2026-12-15') => {
  await kaart('Toets bij de Wmo');
  fireEvent.change(dag(), { target: { value: ingangsdag } });
  nakijken();
};
const vraag = () => screen.findByRole('region', { name: /aanzetten vanaf .*\?$/ });
const metStand = (welke: Controle, stand: Partial<Controlestand>) => {
  bff.routes[`GET ${PAD}`] = ok({
    controles: controles.controles.map((c) => (c.controle === welke ? { ...c, ...stand } : c)),
  });
};

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${PAD}`] = ok(controles);
  bff.routes[`POST ${TOETS}/gevolgen`] = ok({ vervalt: 3 });
});

describe('de controles', () => {
  it('de kop, de weg terug, het doel, en per controle of ze aan staat en wat dat betekent', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Controles' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    for (const [titel, nu] of [
      ['Toets bij de Wmo', 'Staat nu uit. Een besluit van de Wmo gaat zonder toets'],
      ['Vaststellen door een ander bij de Wmo', 'Staat nu uit. Wie een besluit van de Wmo voorbereidde, mag het ook'],
      ['Alleen voor jezelf melden', 'Staat nu aan. Een inwoner mag alleen voor zichzelf melden.'],
    ] as const) {
      expect((await kaart(titel)).textContent).toContain(nu);
    }
  });

  it('alleen een controle die uit staat, is zelf aan te zetten; een die aan staat of aangaat, is uit te zetten met een voorstel', async () => {
    open();
    await kaart('Laatste wijzigingen');
    expect(screen.getAllByRole('form').map((f) => f.getAttribute('aria-label'))).toEqual([
      'Toets bij de Wmo aanzetten',
      'Vaststellen door een ander bij de Wmo aanzetten',
    ]);
    expect(screen.getByText(/Een controle uitzetten vraagt een tweede persoon/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /voorstellen/i }).map((k) => k.getAttribute('aria-label'))).toEqual([
      'Intrekken voorstellen: Vaststellen door een ander bij de Wmo op 1 januari 2027',
      'Vaststellen door een ander bij de Wmo: uitzetten voorstellen',
      'Alleen voor jezelf melden: uitzetten voorstellen',
    ]);
  });

  it('staat een controle nu aan maar gaat ze straks uit, dan is ze voor die dag weer aan te zetten', async () => {
    metStand('alleen-voor-jezelf', {
      gepland: [{ ingangsdag: '2027-02-01', aan: false, intrekken: 'direct' }],
    });
    open();
    await kaart('Alleen voor jezelf melden');
    expect(rijen('Gepland: Alleen voor jezelf melden')).toEqual([['1 februari 2027', 'Uit', 'Intrekken']]);
    expect(formulier('Alleen voor jezelf melden')).toBeTruthy();
  });

  it('wat gepland staat, en wat er veranderde: van alle controles samen, de laatste eerst', async () => {
    open();
    await kaart('Laatste wijzigingen');
    expect(rijen('Gepland: Vaststellen door een ander bij de Wmo')).toEqual([
      ['1 januari 2027', 'Aan', 'Intrekken voorstellen'],
    ]);
    const TECHNISCH = 'Technisch beheer, buiten de werkplek om';
    const ANDER = 'Vaststellen door een ander bij de Wmo';
    expect(rijen('Laatste wijzigingen')).toEqual([
      [ANDER, 'Aan', '1 januari 2027', '13 november 2026 om 15:20', 'Lotte Synthetisch'],
      [ANDER, 'Geplande wijziging ingetrokken', '1 december 2026', '12 november 2026 om 11:00', TECHNISCH],
      [ANDER, 'Uit', '10 november 2026', '10 november 2026 om 09:30', TECHNISCH],
      ['Toets bij de Wmo', 'Uit', 'Stond er al', 'Voordat het platform dit bijhield', 'Niet bekend'],
    ]);
    expect(screen.queryByText(/Oudere staan hier niet/)).toBeNull();
  });

  it('zijn er oudere wijzigingen, dan staat dat er', async () => {
    metStand('andere-vaststeller', { meer: true });
    open();
    expect(
      await screen.findByText('Per controle staan hier de laatste 3 wijzigingen. Oudere staan hier niet.'),
    ).toBeTruthy();
  });

  it('staat alles aan en is er nooit iets vastgelegd, dan is er geen formulier', async () => {
    bff.routes[`GET ${PAD}`] = ok(controlesAllesAan);
    open();
    expect((await kaart('Laatste wijzigingen')).textContent).toContain('Er is nog niets vastgelegd.');
    expect(screen.queryByRole('form')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan de controles beheren.'],
    [500, 'De controles konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder formulier', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('een controle aanzetten', () => {
  it('eerst hoeveel besluiten er vervallen, daarna pas opslaan, met de versie van het scherm', async () => {
    bff.routes[`POST ${TOETS}/aanzetten`] = ok({});
    open();
    await kijkNa();
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Toets bij de Wmo: aanzetten vanaf 15 december 2026?');
    expect(tekst).toContain('Vanaf die dag geldt: een collega toetst elk besluit van de Wmo vóór het vaststellen.');
    expect(tekst).toContain('Er wachten nu hoogstens 3 besluiten op vaststellen die zonder toets zijn aangeboden.');
    expect(tekst).toContain('Terugdraaien kan daarna alleen als een goedkeurder dat goedkeurt.');
    expect(posts(`${TOETS}/gevolgen`)).toEqual([{ ingangsdag: '2026-12-15' }]);
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);

    klik('Ja, aanzetten');
    expect(
      await screen.findByText('Vastgelegd: vanaf 15 december 2026 staat de controle “Toets bij de Wmo” aan.'),
    ).toBeTruthy();
    expect(posts(`${TOETS}/aanzetten`)).toEqual([{ ingangsdag: '2026-12-15', versie: 2 }]);
    expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD)).toHaveLength(2);
    expect(dag().value).toBe('');
  });

  it.each([
    [0, 'Er wacht nu geen besluit op vaststellen dat zonder toets is aangeboden.'],
    [1, 'Er wacht nu hoogstens 1 besluit op vaststellen dat zonder toets is aangeboden.'],
  ])('bij %s besluiten', async (vervalt, tekst) => {
    bff.routes[`POST ${TOETS}/gevolgen`] = ok({ vervalt });
    open();
    await kijkNa();
    expect((await vraag()).textContent).toContain(tekst);
  });

  it('bij een andere controle staat er wat dat doet met wat er al loopt, en wat er al gepland staat', async () => {
    metStand('andere-vaststeller', {
      gepland: [
        { ingangsdag: '2027-01-01', aan: false, intrekken: 'direct' },
        { ingangsdag: '2027-02-01', aan: true, intrekken: 'voorstel' },
      ],
    });
    bff.routes[`POST ${PAD}/andere-vaststeller/gevolgen`] = ok({ vervalt: 0 });
    const TITEL = 'Vaststellen door een ander bij de Wmo';
    open();
    await kaart(TITEL);
    fireEvent.change(formulier(TITEL).getByLabelText('Gaat aan op', { exact: false, selector: 'input' }), {
      target: { value: '2027-01-01' },
    });
    nakijken(TITEL);
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Dat geldt ook voor besluiten die dan al klaarliggen.');
    expect(tekst).toContain('Wat er al voor deze dag gepland staat, vervalt.');
    expect(tekst).toContain('Op 1 februari 2027 gaat daarna in wat er al gepland staat: aan.');
    expect(tekst).not.toContain('zonder toets');
  });

  it('zonder dag: er gaat niets naar de API, en de focus gaat naar de dag', async () => {
    open();
    await kijkNa('');
    expect(await formulier().findByText('Vul een bestaande dag in.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    // Het andere formulier zegt niets.
    expect(screen.getAllByText('Vul een bestaande dag in.')).toHaveLength(1);
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.'],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.'],
  ])('bij het nakijken geweigerd met "%s": in woorden bij de dag', async (reden, tekst) => {
    bff.routes[`POST ${TOETS}/gevolgen`] = geweigerd(422, reden);
    open();
    await kijkNa();
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);
  });

  it('was een collega eerder (409), dan staat de nieuwe stand er, met de melding en zonder open vraag', async () => {
    bff.routes[`POST ${TOETS}/aanzetten`] = geweigerd(409, 'intussen gewijzigd');
    open();
    await kijkNa();
    await vraag();
    metStand('toets', { gepland: [{ ingangsdag: '2027-03-01', aan: true, intrekken: 'voorstel' }], versie: 6 });
    klik('Ja, aanzetten');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect(rijen('Gepland: Toets bij de Wmo')).toEqual([['1 maart 2027', 'Aan', 'Intrekken voorstellen']]);
    expect(screen.queryByRole('button', { name: 'Ja, aanzetten' })).toBeNull();
    // De dag blijft staan, en de volgende poging stuurt de nieuwe versie mee.
    expect(dag().value).toBe('2026-12-15');
    bff.routes[`POST ${TOETS}/aanzetten`] = ok({});
    nakijken();
    await vraag();
    klik('Ja, aanzetten');
    await screen.findByText(/^Vastgelegd:/);
    expect(posts(`${TOETS}/aanzetten`).at(-1)).toEqual({ ingangsdag: '2026-12-15', versie: 6 });
  });

  it('annuleren wijzigt niets, en een andere dag sluit de vraag', async () => {
    open();
    await kijkNa();
    await vraag();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(dag()));
    nakijken();
    await vraag();
    fireEvent.change(dag(), { target: { value: '2026-12-16' } });
    expect(screen.queryByRole('button', { name: 'Ja, aanzetten' })).toBeNull();
    expect(posts(`${TOETS}/aanzetten`)).toEqual([]);
  });
});

describe('voorstellen om een controle uit te zetten (R-079)', () => {
  const JEZELF = `${PAD}/alleen-voor-jezelf`;
  const TITEL = 'Alleen voor jezelf melden';
  const WAAROM = 'Inwoners melden vaak voor een familielid.';
  const voorstelformulier = () => within(screen.getByRole('form', { name: `${TITEL} uitzetten voorstellen` }));
  const vulIn = (label: string, waarde: string, selector: string) =>
    fireEvent.change(voorstelformulier().getByLabelText(label, { exact: false, selector }), {
      target: { value: waarde },
    });
  const openFormulier = async () => {
    open();
    await kaart(TITEL);
    klik(`${TITEL}: uitzetten voorstellen`);
  };
  const kijkVoorstelNa = async (waarom = WAAROM) => {
    await openFormulier();
    vulIn('Gaat uit op', '2026-12-15', 'input');
    vulIn('Waarom', waarom, 'textarea');
    klik('Voorstel nakijken');
  };
  beforeEach(() => {
    bff.routes[`POST ${JEZELF}/voorstellen/gevolgen`] = ok({ vervalt: 0, eenPersoon: false, weerAan: null });
    bff.routes[`POST ${JEZELF}/voorstellen`] = ok({});
  });

  it('eerst de gevolgen, dan pas het voorstel, met de reden en de versie van het scherm; er staat dat er nog niets verandert', async () => {
    await kijkVoorstelNa();
    const tekst = (await screen.findByRole('region', { name: /voorstellen\?$/ })).textContent;
    expect(tekst).toContain(`${TITEL}: uitzetten vanaf 15 december 2026 voorstellen?`);
    expect(tekst).toContain('Vanaf 15 december 2026 geldt: een inwoner mag ook voor iemand anders melden.');
    expect(tekst).toContain('Het systeem toetst niet of iemand voor een ander mag melden.');
    expect(tekst).toContain('Er verandert pas iets als een goedkeurder dit goedkeurt.');
    expect(posts(`${JEZELF}/voorstellen/gevolgen`)).toEqual([{ soort: 'uitzetten', ingangsdag: '2026-12-15' }]);
    expect(posts(`${JEZELF}/voorstellen`)).toEqual([]);

    klik('Ja, voorstellen');
    expect(await screen.findByText(/^Voorgesteld voor “Alleen voor jezelf melden”: uitzetten vanaf 15/)).toBeTruthy();
    expect(posts(`${JEZELF}/voorstellen`)).toEqual([
      { soort: 'uitzetten', ingangsdag: '2026-12-15', waarom: WAAROM, versie: 0 },
    ]);
    expect(screen.queryByRole('form', { name: /uitzetten voorstellen/ })).toBeNull();
  });

  it('zonder dag en zonder reden gaat er niets naar de API', async () => {
    await openFormulier();
    klik('Voorstel nakijken');
    expect(await voorstelformulier().findByText('Vul een bestaande dag in.')).toBeTruthy();
    expect(voorstelformulier().getByText('Vul een reden in.')).toBeTruthy();
    vulIn('Gaat uit op', '2026-12-15', 'input');
    klik('Voorstel nakijken');
    await waitFor(() => expect(document.activeElement?.tagName).toBe('TEXTAREA'));
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
    klik('Annuleren');
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe(`${TITEL}: uitzetten voorstellen`),
    );
  });

  it('deed een collega net een voorstel, dan staat dat er, met de melding en zonder formulier', async () => {
    bff.routes[`POST ${JEZELF}/voorstellen`] = geweigerd(422, 'al een voorstel');
    await kijkVoorstelNa();
    await screen.findByRole('region', { name: /voorstellen\?$/ });
    const open_ = controlesMetVoorstellen.controles[0]?.voorstel ?? null;
    metStand('alleen-voor-jezelf', { voorstel: open_ && { ...open_, controle: 'alleen-voor-jezelf' } });
    klik('Ja, voorstellen');
    expect((await screen.findByRole('alert')).textContent).toContain('Er staat al een voorstel open');
    expect(screen.queryByRole('form', { name: /uitzetten voorstellen/ })).toBeNull();
    expect(screen.getByRole('button', { name: `Voorstel voor ${TITEL} intrekken` })).toBeTruthy();
  });

  it('een geplande "aan" intrekken gaat ook met een voorstel: de dag staat vast', async () => {
    const ANDER = `${PAD}/andere-vaststeller/voorstellen`;
    bff.routes[`POST ${ANDER}/gevolgen`] = ok({ vervalt: 0, eenPersoon: true, weerAan: null });
    bff.routes[`POST ${ANDER}`] = ok({});
    open();
    await kaart('Vaststellen door een ander bij de Wmo');
    klik('Intrekken voorstellen: Vaststellen door een ander bij de Wmo op 1 januari 2027');
    const vorm = within(screen.getByRole('form', { name: /niet aanzetten voorstellen/ }));
    expect(vorm.queryByLabelText('Gaat uit op', { exact: false })).toBeNull();
    fireEvent.change(vorm.getByLabelText('Waarom', { exact: false }), { target: { value: WAAROM } });
    klik('Voorstel nakijken');
    const tekst = (await screen.findByRole('region', { name: /voorstellen\?$/ })).textContent;
    expect(tekst).toContain('één persoon kan dan in zijn eentje een besluit van de Wmo voorbereiden en vaststellen');
    klik('Ja, voorstellen');
    await screen.findByText(/^Voorgesteld voor/);
    expect(posts(ANDER)).toEqual([{ soort: 'intrekken', ingangsdag: '2027-01-01', waarom: WAAROM, versie: 5 }]);
  });

  describe('met voorstellen', () => {
    beforeEach(() => {
      bff.routes[`GET ${PAD}`] = ok(controlesMetVoorstellen);
    });

    it('wat er wacht, wat er met het laatste voorstel gebeurde, en wie het goedkeurde', async () => {
      open();
      const wacht = (await kaart('Toets bij de Wmo')).textContent;
      expect(wacht).toContain('Voorstel: uitzetten vanaf 4 januari 2027. Wacht op goedkeuring.');
      expect(wacht).toContain('Voorgesteld door Bram Synthetisch op 13 november 2026 om 15:20: De proef');
      expect(screen.queryByRole('button', { name: 'Toets bij de Wmo: uitzetten voorstellen' })).toBeNull();
      expect((await kaart(TITEL)).textContent).toContain(
        'Afgewezen door Gijs Synthetisch op 10 november 2026 om 10:00.Reden: Eerst afspreken hoe we nagaan wie er meldt.',
      );
      expect(rijen('Laatste wijzigingen')[0]?.at(-1)).toBe('Gijs Synthetisch, op voorstel van Lotte Synthetisch');
    });

    it('een open voorstel intrekken, na een vraag', async () => {
      bff.routes['POST /api/beheer/voorstellen/7/intrekken'] = ok({});
      open();
      await kaart('Toets bij de Wmo');
      klik('Voorstel voor Toets bij de Wmo intrekken');
      klik('Ja, intrekken');
      expect(await screen.findByText('Het voorstel voor “Toets bij de Wmo” is ingetrokken.')).toBeTruthy();
      expect(posts('/api/beheer/voorstellen/7/intrekken')).toEqual([{}]);
    });

    it('is het intussen goedgekeurd, dan staat dat er', async () => {
      bff.routes['POST /api/beheer/voorstellen/7/intrekken'] = geweigerd(422, 'al afgehandeld');
      open();
      await kaart('Toets bij de Wmo');
      klik('Voorstel voor Toets bij de Wmo intrekken');
      klik('Ja, intrekken');
      expect((await screen.findByRole('alert')).textContent).toContain(
        'Een collega handelde dit voorstel intussen af.',
      );
      expect(bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD)).toHaveLength(2);
    });

    it('een goedgekeurde "uit" die nog moet ingaan, trekt de beheerder zelf in', async () => {
      const ANDER = 'Vaststellen door een ander bij de Wmo';
      bff.routes[`POST ${PAD}/andere-vaststeller/intrekken`] = ok({});
      open();
      await kaart(ANDER);
      klik(`Intrekken: ${ANDER} op 1 februari 2027`);
      klik('Ja, intrekken');
      expect(await screen.findByText(`De controle “${ANDER}” gaat op 1 februari 2027 niet uit.`)).toBeTruthy();
      expect(posts(`${PAD}/andere-vaststeller/intrekken`)).toEqual([{ ingangsdag: '2027-02-01', versie: 4 }]);
    });
  });
});
