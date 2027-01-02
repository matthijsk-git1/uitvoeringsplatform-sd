import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import { jeugdconsulent } from './voorbeelden/ik';
import { geslotenJeugdbesluit } from './voorbeelden/jeugdbesluit';
import { jeugddoorstuurbrief, jeugdsluitbrief } from './voorbeelden/jeugdeindebrief';
import { geenGeslotenJeugdzaken, geslotenJeugdzaken } from './voorbeelden/jeugdgesloten';
import {
  jeugdzaak,
  jeugdzaakBesluitTeVersturen,
  jeugdzaakDoorgestuurd,
  jeugdzaakInBehandeling,
  jeugdzaakZonderBesluitGesloten,
} from './voorbeelden/jeugdzaak';
import {
  jeugdaanvraagDoorgestuurd,
  jeugdeindeBesluitAangeboden,
  jeugdeindeMogelijk,
  jeugdeindeNietOpgepakt,
  jeugdeindeWoontElders,
  jeugdzaakDubbelGesloten,
  jeugdzaakNaOverlijden,
} from './voorbeelden/jeugdzaakeinde';
import {
  jeugdDoorgestuurdMetBericht,
  jeugdDoorgestuurdZonderBericht,
  jeugdGeslotenMetBrief,
  jeugdGeslotenNaOverlijden,
  jeugdWeerOpen,
} from './voorbeelden/jeugdzaakeindehandelingen';

// Een aanvraag jeugdhulp doorsturen, de zaak sluiten zonder besluit en weer openen (R-095 en R-096 van jeugd; GC-322, GC-323). Wat de formulieren
// delen met de Wmo, staat in `Zaakeinde.test.tsx`.

const bff = gebruikNepBff();
const PAD = '/api/jeugd/aanvragen/JA-1';
const EINDE = `GET ${PAD}/einde`;
const DOORSTUREN = `POST ${PAD}/doorsturen`;
const SLUITEN = `POST ${PAD}/sluiten-zonder-besluit`;
const HEROPENEN = `POST ${PAD}/heropenen`;
const BRIEF = `POST ${PAD}/einde/brief`;
const GESLOTEN = 'GET /api/jeugd/werkvoorraad/gesloten';
const DOORSTUURKAART = 'Aanvraag doorsturen';
const SLUITKAART = 'Zaak sluiten zonder besluit';

function open(pad = '/jeugd/aanvragen/JA-1/einde') {
  window.history.replaceState({}, '', pad);
  render(<App />);
}
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'een zin', reden } });

async function stuurDoor(naar = 'Een andere gemeente') {
  await kaart(DOORSTUURKAART);
  kies(naar);
  vul('Naam van de gemeente of instantie', 'Gemeente Heuvelstad');
  vul('Dag waarop je doorstuurde', '2027-02-10');
  vul('Waarom stuurde je door?', 'Uw kind woont in Heuvelstad.');
  klik('Doorsturen vastleggen');
  klik('Ja, leg het doorsturen vast');
}

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('doorsturen (R-095)', () => {
  it('zegt vooraf wanneer je het doet, en dat een andere gemeente de woonplaats vraagt', async () => {
    bff.routes[EINDE] = ok(jeugdeindeMogelijk);
    open();
    const blok = await kaart(DOORSTUURKAART);
    expect(blok.textContent).toMatch(/wijs de aanvraag af\. Daartegen kan de ouder bezwaar maken/);
    expect(blok.textContent).toMatch(/pas als je bij Woonplaats van het kind vastlegde dat het daar woont/);
    expect(within(blok).getByRole('link', { name: 'Naar het overzicht' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1',
    );
    expect(document.body.textContent).not.toMatch(/inwoner|Mijn Wmo/);
    expect(screen.getByRole('link', { name: 'Doorsturen of sluiten' }).getAttribute('aria-current')).toBe('page');
  });

  it('vastleggen: de stand opnieuw, met naar wie, wanneer en waarom (GC-322)', async () => {
    bff.routes[EINDE] = ok(jeugdeindeWoontElders);
    bff.routes[DOORSTUREN] = () => {
      bff.routes[EINDE] = ok(jeugdaanvraagDoorgestuurd);
      return ok(jeugdDoorgestuurdMetBericht)();
    };
    open();
    expect((await kaart(DOORSTUURKAART)).textContent).not.toMatch(/Woonplaats/);
    await stuurDoor();
    await uitkomstMetFocus(
      'Vastgelegd: de aanvraag is doorgestuurd op 10 februari 2027. De ouder krijgt de bevestiging als bericht in het portaal.',
    );
    expect(verstuurd(DOORSTUREN).map((v) => v.body)).toEqual([
      {
        soort: 'andere gemeente',
        naar: 'Gemeente Heuvelstad',
        dag: '2027-02-10',
        reden: 'Uw kind woont in Heuvelstad.',
      },
    ]);
    expect((await kaart('Doorgestuurd')).textContent).toMatch(/Gemeente Heuvelstad \(andere gemeente\)/);
    for (const weg of [DOORSTUURKAART, SLUITKAART, 'Bevestiging afdrukken'])
      expect(screen.queryByRole('region', { name: weg })).toBeNull();
  });

  it('had de ouder niet het gezag, dan zegt het scherm dat er niets uitging', async () => {
    bff.routes[EINDE] = ok(jeugdeindeWoontElders);
    bff.routes[DOORSTUREN] = ok(jeugdDoorgestuurdZonderBericht);
    open();
    await stuurDoor();
    await uitkomstMetFocus(
      'Vastgelegd: de aanvraag is doorgestuurd op 10 februari 2027. Er ging niets naar de ouder die aanvroeg: die had toen volgens de gezagsbron niet het gezag, of was geblokkeerd.',
    );
  });

  it('woont het kind hier, dan staat dat bij de keuze', async () => {
    bff.routes[EINDE] = ok(jeugdeindeMogelijk);
    bff.routes[DOORSTUREN] = weigert(422, 'woonplaats niet in een andere gemeente');
    open();
    await stuurDoor();
    expect(await screen.findByText(/^Leg eerst bij Woonplaats van het kind vast/)).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe('doorsturen-soort-keuze'));
  });

  it.each([
    [weigert(422, 'gezagsbron niet bereikbaar'), /^Het doorsturen is niet vastgelegd\. De gezagsbron antwoordt niet\./],
    [weigert(503, ''), /^Het doorsturen is niet vastgelegd: de aanvraag is even bezet\./],
  ])('lukt het nu niet, dan blijft de invoer staan', async (antwoord, tekst) => {
    bff.routes[EINDE] = ok(jeugdeindeWoontElders);
    bff.routes[DOORSTUREN] = antwoord;
    open();
    await stuurDoor();
    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    expect((screen.getByLabelText('Waarom stuurde je door?') as HTMLTextAreaElement).value).toBe(
      'Uw kind woont in Heuvelstad.',
    );
  });

  it('ligt het besluit intussen bij een ander, dan haalt het scherm de stand opnieuw op', async () => {
    bff.routes[EINDE] = ok(jeugdeindeWoontElders);
    bff.routes[DOORSTUREN] = () => {
      bff.routes[EINDE] = ok(jeugdeindeBesluitAangeboden);
      return weigert(409, 'besluit aangeboden')();
    };
    open();
    await stuurDoor();
    await uitkomstMetFocus('Het doorsturen is niet vastgelegd. Het besluit ligt bij een ander om vast te stellen.');
    expect((await kaart(DOORSTUURKAART)).textContent).toMatch(/Doorsturen kan dan niet/);
    expect(screen.getByRole('region', { name: SLUITKAART })).toBeDefined();
  });
});

describe('sluiten en weer openen (R-096)', () => {
  const ANDERE = 'Zaaknummer van de zaak die doorloopt';

  it('dubbel: met het nummer van de andere zaak; daarna de brief en de weg terug (GC-323)', async () => {
    bff.routes[EINDE] = ok(jeugdeindeMogelijk);
    bff.routes[SLUITEN] = () => {
      bff.routes[EINDE] = ok(jeugdzaakDubbelGesloten);
      return ok(jeugdGeslotenMetBrief)();
    };
    bff.routes[BRIEF] = ok(jeugdsluitbrief);
    bff.routes[HEROPENEN] = () => {
      bff.routes[EINDE] = ok(jeugdeindeMogelijk);
      return ok(jeugdWeerOpen)();
    };
    open();
    const blok = await kaart(SLUITKAART);
    expect(within(blok).getAllByRole('radio')).toHaveLength(2);
    expect(blok.textContent).toMatch(/Wil de ouder niet verder, leg dan op het overzicht vast/);
    kies('Er loopt al een zaak over hetzelfde');
    expect(blok.textContent).toMatch(/alleen als die ouder de andere zaak ook zelf aanvroeg/);
    vul(ANDERE, ' 2026-000038 ');
    klik('Zaak sluiten');
    klik('Ja, sluit de zaak');
    await uitkomstMetFocus('De zaak is gesloten. Druk de bevestiging hieronder af en verstuur haar per post.');
    expect(verstuurd(SLUITEN).map((v) => v.body)).toEqual([{ reden: 'dubbel', andereZaak: '2026-000038' }]);

    const dicht = await kaart('De zaak is gesloten');
    expect(dicht.textContent).toMatch(
      /Gesloten op 17 februari 2027 door Jasmijn Synthetisch\. Reden: er loopt al een zaak over hetzelfde\. De zaak die doorloopt, is 2026-000038\./,
    );
    expect(within(await kaart('Eerder gesloten en geopend')).getAllByRole('listitem')).toHaveLength(2);
    klik('Brief openen');
    const brief = await screen.findByRole('article', { name: 'Uw zaak is gesloten' });
    expect(brief.textContent).toMatch(
      /Op 8 februari 2027 vroeg u ambulante jeugdhulp voor Kai Synthetisch aan\. De gemeente sloot die zaak op 17 februari 2027\. U vroeg deze jeugdhulp ook aan/,
    );

    klik('Zaak weer openen');
    expect(screen.getByText(/De ouder krijgt hier geen bericht van/)).toBeDefined();
    klik('Ja, open de zaak');
    await uitkomstMetFocus('De zaak is weer open en staat in je werkvoorraad.');
    expect(await kaart(SLUITKAART)).toBeDefined();
  });

  it('een zaak over een ander kind: bij het veld, zonder te zeggen waarom', async () => {
    bff.routes[EINDE] = ok(jeugdeindeMogelijk);
    bff.routes[SLUITEN] = weigert(422, 'andere zaak niet gevonden');
    open();
    await kaart(SLUITKAART);
    kies('Er loopt al een zaak over hetzelfde');
    vul(ANDERE, '2026-000001');
    klik('Zaak sluiten');
    klik('Ja, sluit de zaak');
    expect(await screen.findByText(/^Met dit nummer is geen andere zaak over dit kind gevonden/)).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe('sluiten-andere-zaak'));
  });

  it('na een overlijden gaat er niets meer uit, en is er geen brief', async () => {
    bff.routes[EINDE] = ok(jeugdeindeMogelijk);
    bff.routes[SLUITEN] = () => {
      bff.routes[EINDE] = ok(jeugdzaakNaOverlijden);
      return ok(jeugdGeslotenNaOverlijden)();
    };
    open();
    await kaart(SLUITKAART);
    kies('Het kind is overleden');
    klik('Zaak sluiten');
    expect(screen.getByText(/Er gaat niets meer naar de ouder: geen bericht, geen brief/)).toBeDefined();
    klik('Ja, sluit de zaak');
    await uitkomstMetFocus('De zaak is gesloten. Er gaat niets meer naar de ouder.');
    expect(verstuurd(SLUITEN).map((v) => v.body)).toEqual([{ reden: 'overleden' }]);
    expect((await kaart('De zaak is gesloten')).textContent).not.toMatch(/gezag/);
    expect(screen.queryByRole('region', { name: 'Bevestiging afdrukken' })).toBeNull();
  });

  it('heeft de ouder nu niet het gezag, dan komt de brief niet', async () => {
    bff.routes[EINDE] = ok(jeugdzaakDubbelGesloten);
    bff.routes[BRIEF] = weigert(422, 'aanvrager niet bevoegd');
    open();
    await kaart('Bevestiging afdrukken');
    klik('Brief openen');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De brief is niet geopend\. De ouder die aanvroeg heeft .*Verstuur de bevestiging nu niet\.$/,
    );
  });

  it('de brief na doorsturen noemt naar wie en waarom', async () => {
    const perPost = jeugdaanvraagDoorgestuurd.doorsturing && {
      ...jeugdaanvraagDoorgestuurd.doorsturing,
      kanaal: 'post',
    };
    bff.routes[EINDE] = ok({ ...jeugdaanvraagDoorgestuurd, doorsturing: perPost });
    bff.routes[BRIEF] = ok(jeugddoorstuurbrief);
    open();
    await kaart('Bevestiging afdrukken');
    klik('Brief openen');
    const brief = await screen.findByRole('article', { name: 'Uw aanvraag voor jeugdhulp is doorgestuurd' });
    expect(brief.textContent).toMatch(
      /op 10 februari 2027 doorgestuurd naar Gemeente Heuvelstad\.Waarom:Uw kind woont/,
    );
  });

  it.each([
    ['nog niet opgepakt', jeugdeindeNietOpgepakt, /Pak de aanvraag eerst op/],
    ['ingetrokken', { ...jeugdeindeNietOpgepakt, sluitenKanNiet: 'ingetrokken' as const }, /trok de aanvraag in/],
    ['vastgesteld', { ...jeugdeindeNietOpgepakt, sluitenKanNiet: 'al vastgesteld' as const }, /moet nog naar de ouder/],
  ])('%s: waarom het niet kan, en geen formulier', async (_naam, einde, tekst) => {
    bff.routes[EINDE] = ok(einde);
    open();
    expect((await kaart('Doorsturen of sluiten kan niet')).textContent).toMatch(tekst);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('geen toegang: hetzelfde als een nummer dat niet bestaat, zonder tabbladen', async () => {
    bff.routes[EINDE] = () => ({ status: 404 });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze aanvraag is niet gevonden of niet aan jou toegewezen.',
    );
    expect(screen.queryByRole('link', { name: 'Overzicht' })).toBeNull();
  });
});

describe('op de andere schermen', () => {
  const LINK = 'Doorsturen of sluiten zonder besluit';
  const naarEinde = (naam: string) => screen.getByRole('link', { name: naam }).getAttribute('href');

  it('de weg erheen staat onderaan de zaak, zolang er nog een besluit kan komen', async () => {
    bff.routes[`GET ${PAD}`] = ok(jeugdzaakInBehandeling);
    open('/jeugd/aanvragen/JA-1');
    await kaart('Minder vaak nodig');
    expect(naarEinde(LINK)).toBe('/jeugd/aanvragen/JA-1/einde');
  });

  it.each([
    ['nog niet opgepakt', jeugdzaak],
    ['al vastgesteld', jeugdzaakBesluitTeVersturen],
  ])('%s: geen weg erheen', async (_naam, zaak) => {
    bff.routes[`GET ${PAD}`] = ok(zaak);
    open('/jeugd/aanvragen/JA-1');
    await kaart('Minder vaak nodig');
    expect(screen.queryByRole('link', { name: LINK })).toBeNull();
  });

  it.each([
    [
      jeugdzaakZonderBesluitGesloten,
      /^Deze zaak is gesloten op 15 maart 2027 .*, zonder besluit\./,
      'of open de zaak weer',
    ],
    [
      jeugdzaakDoorgestuurd,
      /^Deze aanvraag is doorgestuurd\. Dat is vastgelegd op 15 maart 2027 .*\./,
      'Bekijk waarheen',
    ],
  ])('de zaak zegt hoe ze eindigde, zonder beslisdatum', async (zaak, tekst, link) => {
    bff.routes[`GET ${PAD}`] = ok(zaak);
    open('/jeugd/aanvragen/JA-1');
    expect(await screen.findByText(tekst)).toBeDefined();
    expect(screen.getByRole('link', { name: new RegExp(link) }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1/einde',
    );
    expect(screen.queryByText('Besluit uiterlijk')).toBeNull();
    expect(screen.getByText(/^Geen categorie: hoe lang een dossier blijft/).textContent).toMatch(/nog niet beslist/);
    expect(screen.queryByRole('region', { name: 'Minder vaak nodig' })).toBeNull();
  });

  it('bij het besluit is er niets meer te schrijven', async () => {
    bff.routes[`GET ${PAD}/besluit`] = ok(geslotenJeugdbesluit);
    open('/jeugd/aanvragen/JA-1/besluit');
    expect(await screen.findByText(/^De zaak is gesloten\. Er komt geen besluit, tenzij/)).toBeDefined();
    expect(naarEinde('Bekijk waarom, of open de zaak weer')).toBe('/jeugd/aanvragen/JA-1/einde');
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('de gesloten zaken staan onder de werkvoorraad, en worden pas na een klik geraadpleegd', async () => {
    bff.routes['GET /api/jeugd/werkvoorraad'] = ok([]);
    bff.routes[GESLOTEN] = () => ({ status: 500 });
    open('/jeugd');
    await kaart('Gesloten zonder besluit');
    expect(verstuurd(GESLOTEN)).toEqual([]);
    klik('Gesloten zaken tonen');
    expect((await screen.findByRole('alert')).textContent).toMatch(/Probeer het opnieuw/);

    bff.routes[GESLOTEN] = ok(geslotenJeugdzaken);
    klik('Gesloten zaken tonen');
    const regel = (await screen.findByRole('link', { name: '2026-000041' })).closest('tr');
    expect(regel?.textContent).toMatch(/17 februari 2027.*er loopt al een zaak over hetzelfde/);
    expect(naarEinde('2026-000041')).toBe('/jeugd/aanvragen/JA-1/einde');
    await waitFor(() => expect(document.activeElement?.id).toBe('gesloten-zonder-besluit'));
  });

  it('zijn er geen, dan staat dat er', async () => {
    bff.routes['GET /api/jeugd/werkvoorraad'] = ok([]);
    bff.routes[GESLOTEN] = ok(geenGeslotenJeugdzaken);
    open('/jeugd');
    await kaart('Gesloten zonder besluit');
    klik('Gesloten zaken tonen');
    expect(await screen.findByText(/^Er zijn geen zaken van jou/)).toBeDefined();
  });
});
