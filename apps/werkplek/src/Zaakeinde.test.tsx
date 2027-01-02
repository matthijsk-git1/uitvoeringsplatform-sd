import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { SLUITREDENEN } from './bff/zaakeinde';
import { gebruikNepBff, ok } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import { afgerond } from './voorbeelden/afgerond';
import { doorgestuurdeAanvraag, geslotenAanvraag, zonderAanvraag as nogGeenAanvraag } from './voorbeelden/beschikking';
import { besluitWachtOpVaststellen } from './voorbeelden/besluit';
import { doorstuurbrief, sluitbrief } from './voorbeelden/eindebrief';
import { besluitvormer } from './voorbeelden/ik';
import { inOnderzoek } from './voorbeelden/zaakkop';
import {
  doorgestuurdeMelding,
  geslotenMelding,
  meldingInBehandeling,
  meldingMetAanvraag,
  meldingMetOudVerslag,
} from './voorbeelden/melding';
import {
  alVastgesteld,
  besluitAangeboden,
  doorgestuurd,
  gesloten,
  metAanvraag,
  zonderAanvraag,
} from './voorbeelden/zaakeinde';
import {
  doorgestuurdMetBericht,
  geslotenMetBrief,
  geslotenNaOverlijden,
  weerOpen,
} from './voorbeelden/zaakeindehandelingen';

// Een zaak doorsturen, sluiten zonder besluit en weer openen (R-091 en R-092; ADR-0055), op de schermen van de consulent.

const bff = gebruikNepBff();
const EINDE = 'GET /api/meldingen/M-2/einde';
const DOORSTUREN = 'POST /api/meldingen/M-2/doorsturen';
const SLUITEN = 'POST /api/meldingen/M-2/sluiten';
const HEROPENEN = 'POST /api/meldingen/M-2/heropenen';
const BRIEF = 'POST /api/meldingen/M-2/einde/brief';

function open(pad = '/meldingen/M-2/einde') {
  window.history.replaceState({}, '', pad);
  render(<App />);
}
const verzoekenNaar = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert = (status: number, reden: string) => () => ({ status, lichaam: { message: 'een zin', reden } });
const metFocus = () => document.activeElement?.id;

beforeEach(() => bff.ingelogd());

describe('doorsturen (R-091)', () => {
  const KAART = 'Melding doorsturen';
  const NAAM = 'Naam van de gemeente of instantie';
  const DAG = 'Dag waarop je doorstuurde';
  const WAAROM = 'Waarom stuurde je door?';
  function vulIn() {
    kies('Een andere gemeente');
    vul(NAAM, ' Gemeente Heuvelstad ');
    vul(DAG, '2026-11-19');
    vul(WAAROM, ' U woont in Heuvelstad. ');
  }

  it('zegt vooraf wanneer je het wel en niet doet, en zet niets klaar', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    open();
    const blok = await kaart(KAART);
    expect(blok.textContent).toMatch(/Gaat duidelijk een andere gemeente of instantie hierover\?/);
    expect(blok.textContent).toMatch(/Stuur alleen de melding zelf, niet de rest van het dossier\./);
    expect(blok.textContent).toMatch(/Twijfel je.*zeg dat de inwoner een aanvraag kan doen/);
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    expect(screen.getByRole('link', { name: 'Doorsturen of sluiten' }).getAttribute('aria-current')).toBe('page');
  });

  it('met een aanvraag wijst het scherm op afwijzen', async () => {
    bff.routes[EINDE] = ok(metAanvraag);
    open();
    expect((await kaart('Aanvraag doorsturen')).textContent).toMatch(/wijs de aanvraag af\. Daartegen kan/);
  });

  it('eerst een bevestiging met het gevolg, dan vastleggen en de stand opnieuw', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    bff.routes[DOORSTUREN] = () => {
      bff.routes[EINDE] = ok(doorgestuurd);
      return ok(doorgestuurdMetBericht)();
    };
    open();
    await kaart(KAART);
    vulIn();
    klik('Doorsturen vastleggen');
    const vraag = await screen.findByRole('region', { name: 'Heb je de melding doorgestuurd?' });
    expect(vraag.textContent).toMatch(
      /op 19 november 2026 doorstuurde naar Gemeente Heuvelstad\..*niet worden teruggedraaid/,
    );
    expect(verzoekenNaar(DOORSTUREN)).toHaveLength(0);

    klik('Ja, leg het doorsturen vast');
    await uitkomstMetFocus('Vastgelegd: de melding is doorgestuurd op 19 november 2026.');
    expect(verzoekenNaar(DOORSTUREN)[0]?.body).toEqual({
      soort: 'andere gemeente',
      naar: 'Gemeente Heuvelstad',
      dag: '2026-11-19',
      reden: 'U woont in Heuvelstad.',
    });
    const blok = await kaart('Doorgestuurd');
    expect(blok.textContent).toMatch(/Gemeente Heuvelstad \(andere gemeente\)/);
    expect(blok.textContent).toMatch(/als bericht in Mijn Wmo/);
    for (const weg of [KAART, 'Zaak sluiten zonder besluit', 'Bevestiging afdrukken'])
      expect(screen.queryByRole('region', { name: weg })).toBeNull();
  });

  it('wat ontbreekt, staat bij het veld en krijgt de focus', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    open();
    await kaart(KAART);
    const stappen: [string, string, () => void][] = [
      ['doorsturen-soort-keuze', 'Kies naar wie je doorstuurde.', () => kies('Een andere instantie')],
      ['doorsturen-naar', 'Vul de naam van de gemeente of instantie in.', () => vul(NAAM, 'Synthetisch')],
      ['doorsturen-dag', 'Vul de dag in waarop je doorstuurde.', () => vul(DAG, '2026-11-19')],
      ['doorsturen-reden', 'Vul in waarom je doorstuurde.', () => vul(WAAROM, 'Synthetisch')],
    ];
    for (const [veld, tekst, doe] of stappen) {
      klik('Doorsturen vastleggen');
      expect(screen.getByText(tekst)).toBeDefined();
      expect(metFocus()).toBe(veld);
      doe();
    }
    klik('Doorsturen vastleggen');
    expect(screen.queryByText('Vul in waarom je doorstuurde.')).toBeNull();
    klik('Annuleren');
    expect(metFocus()).toBe('doorsturen-knop');
    expect(verzoekenNaar(DOORSTUREN)).toHaveLength(0);
  });

  it.each([
    ['dag van doorsturen in de toekomst', 'doorsturen-dag', /De dag ligt in de toekomst/],
    ['dag van doorsturen voor de ontvangst', 'doorsturen-dag', /nog niet ontvangen/],
    ['naam van de ontvanger te lang', 'doorsturen-naar', /hoogstens 200 tekens/],
    ['reden te lang', 'doorsturen-reden', /hoogstens 2\.000 tekens/],
  ])('422 %s staat bij het veld', async (reden, veld, tekst) => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    bff.routes[DOORSTUREN] = weigert(422, reden);
    open();
    await kaart(KAART);
    vulIn();
    klik('Doorsturen vastleggen');
    klik('Ja, leg het doorsturen vast');
    expect(await screen.findByText(tekst)).toBeDefined();
    await waitFor(() => expect(metFocus()).toBe(veld));
  });

  it('ligt het besluit intussen bij een ander, dan haalt het scherm de stand opnieuw op', async () => {
    bff.routes[EINDE] = ok(metAanvraag);
    bff.routes[DOORSTUREN] = () => {
      bff.routes[EINDE] = ok(besluitAangeboden);
      return weigert(409, 'besluit aangeboden')();
    };
    open();
    await kaart('Aanvraag doorsturen');
    vulIn();
    klik('Doorsturen vastleggen');
    klik('Ja, leg het doorsturen vast');
    await uitkomstMetFocus('Het doorsturen is niet vastgelegd. Het besluit ligt bij een ander.');
    expect((await kaart('Aanvraag doorsturen')).textContent).toMatch(/Doorsturen kan dan niet/);
    expect(screen.queryByLabelText(NAAM)).toBeNull();
    expect(screen.getByRole('region', { name: 'Zaak sluiten zonder besluit' })).toBeDefined();
  });

  it('een storing: de invoer blijft staan', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    bff.routes[DOORSTUREN] = () => ({ status: 500 });
    open();
    await kaart(KAART);
    vulIn();
    klik('Doorsturen vastleggen');
    klik('Ja, leg het doorsturen vast');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het doorsturen is niet vastgelegd. Probeer het opnieuw.',
    );
    expect((screen.getByLabelText(WAAROM) as HTMLTextAreaElement).value).toBe(' U woont in Heuvelstad. ');
  });
});

describe('sluiten en weer openen (R-092)', () => {
  const KAART = 'Zaak sluiten zonder besluit';
  const ANDERE = 'Zaaknummer van de zaak die doorloopt';

  it('zonder aanvraag vier redenen, met een aanvraag twee', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    open();
    const blok = await kaart(KAART);
    expect(within(blok).getAllByRole('radio')).toHaveLength(SLUITREDENEN.length);
    expect(blok.textContent).toMatch(/kan vanaf 25 december 2026, zes weken na het verslag\./);
  });

  it('met een aanvraag blijven er twee over, en wijst het scherm op intrekken', async () => {
    bff.routes[EINDE] = ok(metAanvraag);
    open();
    const blok = await kaart(KAART);
    expect(within(blok).getAllByRole('radio')).toHaveLength(2);
    expect(blok.textContent).toMatch(/leg dan bij het besluit vast dat hij de aanvraag intrekt/);
  });

  it('geen aanvraag gedaan: na de bevestiging gesloten, met een brief en de weg terug', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    bff.routes[SLUITEN] = () => {
      bff.routes[EINDE] = ok(gesloten);
      return ok(geslotenMetBrief)();
    };
    bff.routes[BRIEF] = ok(sluitbrief);
    open();
    await kaart(KAART);
    kies('De inwoner deed geen aanvraag');
    klik('Zaak sluiten');
    expect((await screen.findByRole('region', { name: 'Wil je de zaak sluiten?' })).textContent).toMatch(
      /Reden: de inwoner deed geen aanvraag\..*De inwoner krijgt een bevestiging.*later weer openen/,
    );
    klik('Ja, sluit de zaak');
    await uitkomstMetFocus('De zaak is gesloten. Druk de bevestiging hieronder af en verstuur haar per post.');
    expect(verzoekenNaar(SLUITEN)[0]?.body).toEqual({ reden: 'geen aanvraag gedaan' });

    expect((await kaart('De zaak is gesloten')).textContent).toMatch(
      /Gesloten op 28 december 2026 door Fatima Bouzid\. Reden: de inwoner deed geen aanvraag\./,
    );
    const eerder = within(await kaart('Eerder gesloten en geopend')).getAllByRole('listitem');
    expect(eerder.map((r) => r.textContent)).toEqual([
      'Gesloten op 20 november 2026 door Fatima Bouzid. Reden: de inwoner wil niet verder. De inwoner liet dit weten op 19 november 2026, per telefoon.',
      'Weer geopend op 23 november 2026 door Fatima Bouzid.',
    ]);
    klik('Brief openen');
    const brief = await screen.findByRole('article', { name: 'Uw zaak is gesloten' });
    expect(brief.textContent).toMatch(/sloot de gemeente de zaak over uw melding van 2 november 2026\./);
    expect(brief.textContent).toMatch(/U krijgt er geen besluit over\./);
  });

  it('niet verder willen vraagt de dag en de manier', async () => {
    bff.routes[EINDE] = ok(zonderAanvraag);
    bff.routes[SLUITEN] = ok(geslotenMetBrief);
    open();
    await kaart(KAART);
    klik('Zaak sluiten');
    expect(screen.getByText('Kies waarom je de zaak sluit.')).toBeDefined();
    expect(metFocus()).toBe('sluiten-reden-keuze');
    kies('De inwoner wil niet verder');
    klik('Zaak sluiten');
    expect(metFocus()).toBe('sluiten-dag');
    vul('Dag waarop de inwoner dit liet weten', '2026-11-19');
    klik('Zaak sluiten');
    expect(metFocus()).toBe('sluiten-weg-keuze');
    kies('Per telefoon');
    klik('Zaak sluiten');
    klik('Ja, sluit de zaak');
    await uitkomstMetFocus('De zaak is gesloten.');
    expect(verzoekenNaar(SLUITEN)[0]?.body).toEqual({
      reden: 'cliënt wil niet verder',
      dag: '2026-11-19',
      weg: 'telefoon',
    });
  });

  it('dubbel vraagt het nummer; klopt dat niet, dan staat het bij het veld', async () => {
    bff.routes[EINDE] = ok(metAanvraag);
    bff.routes[SLUITEN] = weigert(422, 'andere zaak niet gevonden');
    open();
    await kaart(KAART);
    kies('Er loopt al een zaak over hetzelfde');
    klik('Zaak sluiten');
    expect(metFocus()).toBe('sluiten-andere-zaak');
    vul(ANDERE, ' 2026-000009 ');
    klik('Zaak sluiten');
    klik('Ja, sluit de zaak');
    expect(await screen.findByText(/^Met dit nummer is geen andere zaak van deze inwoner gevonden/)).toBeDefined();
    expect(verzoekenNaar(SLUITEN)[0]?.body).toEqual({ reden: 'dubbel', andereZaak: '2026-000009' });
    expect((screen.getByLabelText(ANDERE) as HTMLInputElement).value).toBe(' 2026-000009 ');
  });

  it('na een overlijden gaat er niets uit, en dat staat er vooraf', async () => {
    bff.routes[EINDE] = ok(metAanvraag);
    bff.routes[SLUITEN] = ok(geslotenNaOverlijden);
    open();
    await kaart(KAART);
    kies('De inwoner is overleden');
    klik('Zaak sluiten');
    expect(screen.getByText(/Er gaat niets meer naar de inwoner: geen bericht, geen brief/)).toBeDefined();
    klik('Ja, sluit de zaak');
    await uitkomstMetFocus('De zaak is gesloten. Er gaat niets meer naar de inwoner.');
  });

  it('weer openen: eerst een bevestiging die zegt dat de termijnen niet opschuiven', async () => {
    bff.routes[EINDE] = ok(gesloten);
    bff.routes[HEROPENEN] = () => {
      bff.routes[EINDE] = ok(zonderAanvraag);
      return ok(weerOpen)();
    };
    open();
    await kaart('De zaak is gesloten');
    klik('Zaak weer openen');
    expect(screen.getByText(/De termijnen schuiven niet op/)).toBeDefined();
    klik('Ja, open de zaak');
    await uitkomstMetFocus('De zaak is weer open en staat in je werkvoorraad.');
    expect(await kaart(KAART)).toBeDefined();
  });

  it('was de zaak al open, dan zegt het scherm dat', async () => {
    bff.routes[EINDE] = ok(gesloten);
    bff.routes[HEROPENEN] = weigert(409, 'zaak niet gesloten');
    open();
    await kaart('De zaak is gesloten');
    klik('Zaak weer openen');
    klik('Ja, open de zaak');
    await uitkomstMetFocus('De zaak is niet geopend. De zaak is al weer open.');
  });

  it('is het besluit al vastgesteld, dan zegt het scherm waarom er niets kan', async () => {
    bff.routes[EINDE] = ok(alVastgesteld);
    open();
    expect((await kaart('Doorsturen of sluiten kan niet')).textContent).toMatch(/Het besluit is al vastgesteld\./);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('de brief bij doorsturen noemt naar wie en waarom', async () => {
    const { doorsturing } = doorgestuurd;
    bff.routes[EINDE] = ok({ ...doorgestuurd, doorsturing: doorsturing && { ...doorsturing, kanaal: 'post' } });
    bff.routes[BRIEF] = ok(doorstuurbrief);
    open();
    await kaart('Doorgestuurd');
    klik('Brief openen');
    const brief = await screen.findByRole('article', { name: 'Uw melding is doorgestuurd' });
    expect(brief.textContent).toMatch(/op 19 november 2026 doorgestuurd naar Gemeente Heuvelstad\./);
    expect(brief.textContent).toMatch(/U woont sinds 1 november in Heuvelstad\./);
  });

  it.each([
    [404, 'Deze melding is niet gevonden of niet aan jou toegewezen.'],
    [500, 'De gegevens konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('bij %i staat er wat er mis is', async (status, tekst) => {
    bff.routes[EINDE] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });
});

describe('waar je het verder ziet', () => {
  const ZAAK = 'GET /api/meldingen/M-2';

  it('een lopende zaak linkt ernaar; de link naar intrekken staat er alleen met een aanvraag', async () => {
    bff.routes[ZAAK] = ok(meldingInBehandeling);
    open('/meldingen/M-2');
    const blok = await kaart('Minder vaak nodig');
    expect(within(blok).getAllByRole('link')).toHaveLength(1);
    expect(within(blok).getByRole('link', { name: 'Doorsturen of sluiten' }).getAttribute('href')).toMatch(
      /^\/meldingen\/[^/]+\/einde$/,
    );
  });

  it('een gesloten zaak zegt dat bovenaan, zonder termijn en zonder minder gebruikte handelingen', async () => {
    bff.routes[ZAAK] = ok(geslotenMelding);
    open('/meldingen/M-2');
    expect(await screen.findByText(/^Deze zaak is gesloten op 28 december 2026, zonder besluit\./)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' })).toBeDefined();
    expect(screen.getByText('Er loopt geen termijn zolang de zaak gesloten is.')).toBeDefined();
    expect((await kaart('Zaakverloop')).textContent).toMatch(/28 december 2026Zaak gesloten/);
    expect(screen.queryByRole('region', { name: 'Minder vaak nodig' })).toBeNull();
  });

  it('een doorgestuurde zaak ook', async () => {
    bff.routes[ZAAK] = ok(doorgestuurdeMelding);
    open('/meldingen/M-2');
    expect(await screen.findByText(/^Deze zaak is doorgestuurd op 20 november 2026\./)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Bekijk waarheen en waarom' })).toBeDefined();
  });

  it('was het verslag oud toen de aanvraag kwam, dan vraagt de zaak het na te gaan', async () => {
    bff.routes[ZAAK] = ok(meldingMetOudVerslag);
    open('/meldingen/M-2');
    expect(await screen.findByText(/was het verslag ouder dan een half jaar\./)).toBeDefined();
  });

  it('anders staat dat er niet', async () => {
    bff.routes[ZAAK] = ok(meldingMetAanvraag);
    open('/meldingen/M-2');
    await kaart('Zaakverloop');
    expect(screen.queryByText(/ouder dan een half jaar/)).toBeNull();
  });

  it('de lijst Afgerond noemt alle vier de manieren', async () => {
    bff.routes['GET /api/werkvoorraad/afgerond'] = ok(afgerond);
    open('/afgerond');
    await screen.findByRole('table');
    for (const wijze of ['besluit bekendgemaakt', 'aanvraag ingetrokken', 'doorgestuurd', 'zaak gesloten'])
      expect(screen.getByRole('cell', { name: wijze })).toBeDefined();
  });

  it.each([
    [geslotenAanvraag, /^De zaak is gesloten\. Er komt geen besluit, tenzij/, 'Bekijk waarom, of open de zaak weer'],
    [doorgestuurdeAanvraag, /^De aanvraag is doorgestuurd\. Er komt geen besluit\./, 'Bekijk waarheen en waarom'],
  ])('op het scherm van het besluit valt niets meer in te vullen', async (beschikking, tekst, link) => {
    bff.routes['GET /api/meldingen/M-6/beschikking'] = ok(beschikking);
    open('/meldingen/M-6/besluit');
    expect(await screen.findByText(tekst)).toBeDefined();
    expect(screen.getByRole('link', { name: link }).getAttribute('href')).toBe('/meldingen/M-6/einde');
    expect(screen.queryByLabelText('Motivering')).toBeNull();
    expect(screen.queryByText('Uiterste beslisdatum')).toBeNull();
  });

  it('een aanvraag registreren opent een gesloten zaak', async () => {
    bff.routes['GET /api/meldingen/M-6/beschikking'] = ok({
      ...nogGeenAanvraag,
      zaakkop: { ...inOnderzoek, status: 'gesloten', termijnstatus: null },
    });
    open('/meldingen/M-6/besluit');
    expect(await screen.findByText(/Registreer je een aanvraag, dan gaat ze vanzelf weer open\./)).toBeDefined();
    expect(screen.getByRole('region', { name: 'Aanvraag registreren' })).toBeDefined();
  });

  it('bij een doorgestuurde zaak zonder aanvraag staat er geen formulier', async () => {
    bff.routes['GET /api/meldingen/M-6/beschikking'] = ok({
      ...nogGeenAanvraag,
      zaakkop: { ...inOnderzoek, status: 'afgerond', termijnstatus: null },
    });
    open('/meldingen/M-6/besluit');
    expect(await screen.findByText(/^Deze zaak is doorgestuurd\. Een aanvraag kan hier niet meer\./)).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Aanvraag registreren' })).toBeNull();
  });

  it('de besluitvormer leest dat de zaak intussen dicht is', async () => {
    bff.ingelogd(besluitvormer);
    bff.routes['GET /api/besluiten/A-1'] = ok(besluitWachtOpVaststellen);
    bff.routes['POST /api/besluiten/A-1/vaststellen'] = weigert(409, 'zaak gesloten');
    open('/besluiten/A-1');
    fireEvent.click(await screen.findByRole('button', { name: /^Vaststellen/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Ja/ }));
    expect(await screen.findByText(/^De consulent sloot de zaak\./)).toBeDefined();
  });
});
