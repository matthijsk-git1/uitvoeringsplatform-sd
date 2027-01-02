import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Jeugddocument } from './bff/jeugddocumenten';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { jeugdconsulent } from './voorbeelden/ik';
import { halveBeoordeling, legeBeoordeling, volledigeBeoordeling } from './voorbeelden/jeugdbeoordeling';
import { geenJeugddocumenten, jeugddocumenten } from './voorbeelden/jeugddocumenten';
import {
  jeugdzaak,
  jeugdzaakBijnaTwaalfZonderPortaal,
  jeugdzaakGeblokkeerd,
  jeugdzaakInBehandeling,
  jeugdzaakInOnderzoek,
  jeugdzaakMetAndereOuder,
  jeugdzaakMetBezwaar,
  jeugdzaakZonderBezwaar,
} from './voorbeelden/jeugdzaak';

// Een aanvraag voor jeugdhulp behandelen (R-039, R-040 en R-042 van jeugd): de andere ouder, een blokkade, de beoordeling en
// de documenten. Wat mag en wat er openstaat, beslist de API; hier wat het scherm vraagt, stuurt en toont.

const bff = gebruikNepBff();

const PAD = '/api/jeugd/aanvragen/JA-1';
const ZAAK = `GET ${PAD}`;
const ANDERE_OUDER = `POST ${PAD}/andere-ouder`;
const BLOKKADE = `POST ${PAD}/blokkade`;
const OPHEFFEN = `POST ${PAD}/blokkade/opheffen`;
const BEOORDELING = `GET ${PAD}/beoordeling`;
const OPSLAAN = `PUT ${PAD}/beoordeling`;
const DOCUMENTEN = `GET ${PAD}/documenten`;
const TOEVOEGEN = `POST ${PAD}/documenten`;
const VRIJGEVEN = `POST ${PAD}/documenten/JD-2/vrijgeven`;

const open = (adres = '/jeugd/aanvragen/JA-1') => {
  window.history.replaceState({}, '', adres);
  render(<App />);
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
const kies = (groep: string, keuze: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: groep })).getByRole('radio', { name: keuze }));

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('de andere ouder met gezag (R-040)', () => {
  const VASTLEGGEN = 'Uitkomst over de andere ouder vastleggen';

  it('eenhoofdig gezag: wat de bron zei, en niets om vast te leggen', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    open();

    expect(await screen.findByText(/^Eén ouder heeft het gezag \(8 februari 2027/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
    expect(screen.queryByText(/kan pas worden vastgesteld/)).toBeNull();
  });

  it('V-J25: het gezag is in onderzoek: wat de bron zei, en wat dat betekent voor de ouder en het besluit', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInOnderzoek);
    open();

    expect(await screen.findByText(/^Eén ouder heeft het gezag \(16 februari 2027/)).toBeTruthy();
    expect(screen.getByText(/^Dit gezag is volgens de bron in onderzoek\./)).toBeTruthy();
  });

  it('nog niet opgepakt: het gezag staat er, zonder knoppen om iets vast te leggen', async () => {
    bff.routes[ZAAK] = ok({ ...jeugdzaakMetAndereOuder, stand: jeugdzaak.stand });
    open();

    expect(await screen.findByText(/nog niets vastgelegd over de andere ouder/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ouder blokkeren' })).toBeNull();
  });

  it('vastleggen: uitkomst, dag en manier, daarna de aanvraag opnieuw', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakMetAndereOuder);
    bff.routes[ANDERE_OUDER] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakZonderBezwaar);
      return { status: 200, lichaam: { id: 'JA-1', uitkomst: 'geen bezwaar gebleken' } };
    };
    open();
    await klik(VASTLEGGEN);
    kies('Uitkomst', 'Geen bezwaar gebleken');
    fireEvent.change(screen.getByLabelText('Dag van het contact'), { target: { value: '2027-02-18' } });
    kies('Hoe was het contact?', 'Telefoon');
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect(await screen.findByText('De uitkomst over de andere ouder is vastgelegd.')).toBeTruthy();
    const lijst = await screen.findByRole('list', { name: /^Vastgelegd over de andere ouder/ });
    expect(within(lijst).getByText('Geen bezwaar gebleken (telefoon)')).toBeTruthy();
    expect(screen.queryByText(/kan pas worden vastgesteld/)).toBeNull();
    expect(verstuurd(ANDERE_OUDER)[0]?.body).toEqual({
      uitkomst: 'geen bezwaar gebleken',
      dag: '2027-02-18',
      manier: 'telefoon',
    });
    expect(verstuurd(ANDERE_OUDER)[0]?.headers.get('x-werkplek')).toBe('1');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
  });

  it('bezwaar: een taak, wat het besluit tegenhoudt, en elke eerdere uitkomst', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakMetBezwaar);
    open();

    expect(await screen.findByText('Houdt het besluit tegen: andere ouder.')).toBeTruthy();
    // De taak en wat er tegenhoudt zijn hetzelfde punt: het staat er één keer.
    const blok = screen.getByRole('region', { name: 'Eerst nodig' }).textContent;
    expect(blok).toMatch(/De andere ouder heeft bezwaar\. Het besluit kan pas/);
    expect(blok?.match(/andere ouder\./g)).toHaveLength(1);
    const lijst = screen.getByRole('list', { name: /de nieuwste eerst/ });
    expect(
      within(lijst)
        .getAllByRole('listitem')
        .map((l) => l.textContent),
    ).toEqual(['Bezwaar (gesprek)16 februari 2027', 'Niet bereikt (telefoon)11 februari 2027']);
  });

  it.each([
    ['uitkomst ontbreekt', 'Kies een uitkomst.'],
    ['dag voor de aanvraag', 'De dag ligt voor de aanvraag. Contact van daarvoor ging niet over deze aanvraag.'],
    ['manier ontbreekt', 'Kies hoe het contact was.'],
  ])('een weigering van de API (422, %s) staat bij het veld, en het formulier blijft open', async (reden, tekst) => {
    bff.routes[ZAAK] = ok(jeugdzaakMetAndereOuder);
    bff.routes[ANDERE_OUDER] = geweigerd(422, reden);
    open();
    await klik(VASTLEGGEN);
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/^De uitkomst is niet vastgelegd/);
    expect(document.activeElement?.closest('form')).toBe(
      screen.getByRole('form', { name: 'Uitkomst over de andere ouder' }),
    );
    expect(verstuurd(ZAAK)).toHaveLength(1);
  });

  it('even bezet (503): na hoeveel seconden, en wat is ingevuld blijft staan', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakMetAndereOuder);
    bff.routes[ANDERE_OUDER] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    open();
    await klik(VASTLEGGEN);
    kies('Uitkomst', 'Niet bereikt');
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De uitkomst is niet vastgelegd: de aanvraag is even bezet. Probeer het over 2 seconden opnieuw.',
    );
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Niet bereikt' }).checked).toBe(true);
  });

  it('annuleren stuurt niets en zet de focus terug op de knop', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakMetAndereOuder);
    open();
    await klik(VASTLEGGEN);
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: VASTLEGGEN })));
    expect(verstuurd(ANDERE_OUDER)).toEqual([]);
  });

  it('intussen herverdeeld (404): dat staat er, en de aanvraag is weg', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakMetAndereOuder);
    bff.routes[ANDERE_OUDER] = () => {
      bff.routes[ZAAK] = () => ({ status: 404 });
      return { status: 404 };
    };
    open();
    await klik(VASTLEGGEN);
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect(
      await screen.findByText('Deze aanvraag is niet (meer) aan jou toegewezen. De uitkomst is niet vastgelegd.'),
    ).toBeTruthy();
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet gevonden of niet aan jou toegewezen/);
    expect(screen.queryByText(String(jeugdzaak.hulpvraag))).toBeNull();
  });
});

describe('hoe het besluit de ouder straks bereikt (AUD-002, AUD-004)', () => {
  const kaart = async () => {
    const aanvraag = (await screen.findByRole('region', { name: 'Aanvraag' })).textContent;
    return `${screen.queryByRole('region', { name: 'Eerst nodig' })?.textContent ?? ''} ${aanvraag ?? ''}`;
  };
  const PER_POST = /Het besluit gaat daarom per post/;
  const TWAALF = /Vanaf die dag ziet de ouder de aanvraag niet meer in het portaal/;

  it('nog vóór het oppakken: de ouder stemde niet in met het portaal, en het kind wordt binnenkort twaalf', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakBijnaTwaalfZonderPortaal);
    open();

    const tekst = await kaart();
    expect(tekst).toMatch(/Informatie: kind wordt twaalf\. Het kind wordt twaalf op 15 maart 2027\./);
    expect(tekst).toMatch(/Berichten via het portaalnee/);
    expect(tekst).toMatch(PER_POST);
    expect(tekst).toMatch(TWAALF);
  });

  it('ingestemd, en het kind wordt binnenkort twaalf: vanaf die dag gaat het besluit per post', async () => {
    bff.routes[ZAAK] = ok({ ...jeugdzaakBijnaTwaalfZonderPortaal, instemmingPortaal: true });
    open();

    const tekst = await kaart();
    expect(tekst).not.toMatch(PER_POST);
    expect(tekst).toMatch(/niet meer in het portaal, en gaat het besluit per post\./);
  });

  it('ingestemd en nog lang geen twaalf: geen waarschuwing, en geen verjaardag', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    open();

    const tekst = await kaart();
    expect(tekst).not.toMatch(/wordt twaalf/);
    expect(tekst).toMatch(/Berichten via het portaalja/);
    expect(tekst).not.toMatch(PER_POST);
    expect(tekst).not.toMatch(TWAALF);
  });

  it.each(['vastgesteld, nog te versturen', 'bekendgemaakt'] as const)(
    '%s: niets meer te waarschuwen',
    async (besluit) => {
      bff.routes[ZAAK] = ok({ ...jeugdzaakBijnaTwaalfZonderPortaal, besluit });
      open();

      const tekst = await kaart();
      expect(tekst).not.toMatch(PER_POST);
      expect(tekst).not.toMatch(TWAALF);
    },
  );
});

// Wat het besluit tegenhoudt, stond verspreid over drie kaarten (AUD-060).
describe('het blok Eerst nodig', () => {
  const punten = async () =>
    [...(await screen.findByRole('region', { name: 'Eerst nodig' })).querySelectorAll('strong')].map(
      (punt) => punt.textContent,
    );

  it('de woonplaats, de andere ouder en het gezag houden het besluit tegen, elk één keer en met de knop erbij', async () => {
    bff.routes[ZAAK] = ok({
      ...jeugdzaakMetAndereOuder,
      gezag: { ...jeugdzaakMetAndereOuder.gezag, inOnderzoek: true },
    });
    open();
    expect(await punten()).toEqual([
      'Houdt het besluit tegen: woonplaats van het kind.',
      'Houdt het besluit tegen: gezag in onderzoek.',
      'Houdt het besluit tegen: andere ouder.',
    ]);
    expect(screen.getAllByRole('button', { name: 'Woonplaats vastleggen' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Uitkomst over de andere ouder vastleggen' })).toHaveLength(1);
  });

  it('na het besluit houdt het gezag niets meer tegen, maar de ouder kan nog steeds niets', async () => {
    bff.routes[ZAAK] = ok({
      ...jeugdzaakInBehandeling,
      besluit: 'bekendgemaakt',
      gezag: { ...jeugdzaakInBehandeling.gezag, inOnderzoek: true },
    });
    open();
    expect(await punten()).toEqual(['Aandacht: gezag in onderzoek.']);
    expect(screen.queryByText(/kan het besluit niet worden vastgesteld/)).toBeNull();
  });

  it('niet voor jou, of het nummer bestaat niet: geen blok en geen tabbladen', async () => {
    bff.routes[ZAAK] = () => ({ status: 404 });
    open();
    await screen.findByRole('alert');
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Onderdelen van de zaak' })).toBeNull();
  });
});

describe('een blokkade voor de ouder (R-039)', () => {
  it('blokkeren met een reden uit de lijst; daarna staat erbij sinds wanneer', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    bff.routes[BLOKKADE] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakGeblokkeerd);
      return { status: 200, lichaam: { id: 'JA-1', geblokkeerd: true } };
    };
    open();
    await klik('Ouder blokkeren');
    kies('Reden', 'Uitspraak nog niet in de bron');
    fireEvent.click(screen.getByRole('button', { name: 'Blokkeren' }));

    expect(await screen.findByText(/^De ouder is geblokkeerd\./)).toBeTruthy();
    expect(await screen.findByText('Aandacht: ouder geblokkeerd.')).toBeTruthy();
    expect(verstuurd(BLOKKADE)[0]?.body).toEqual({ reden: 'uitspraak nog niet in de bron' });
    // Het kind is twaalf: de taak zegt wat dat voor de ouder betekent.
    const blok = screen.getByRole('region', { name: 'Eerst nodig' }).textContent;
    expect(blok).toMatch(/geblokkeerd sinds 12 februari 2027.*Reden: uitspraak nog niet in de bron\./);
    expect(blok).toMatch(/Aandacht: kind twaalf geworden.*Is er nog geen besluit, dan gaat het straks per post/);
  });

  it('zonder reden: de API weigert (422) en dat staat bij het veld', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    bff.routes[BLOKKADE] = geweigerd(422, 'reden ontbreekt');
    open();
    await klik('Ouder blokkeren');
    fireEvent.click(screen.getByRole('button', { name: 'Blokkeren' }));

    expect(await screen.findByText('Kies een reden.')).toBeTruthy();
  });

  it('opheffen: eerst bevestigen, zonder body', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakGeblokkeerd);
    bff.routes[OPHEFFEN] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
      return { status: 200, lichaam: { id: 'JA-1', geblokkeerd: false } };
    };
    open();
    await klik('Blokkade opheffen');
    expect(verstuurd(OPHEFFEN)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ja, opheffen' }));

    expect(await screen.findByText('De blokkade is opgeheven. De gezagsbron beslist weer.')).toBeTruthy();
    expect(verstuurd(OPHEFFEN).map((v) => v.body)).toEqual([undefined]);
    expect(await screen.findByRole('button', { name: 'Ouder blokkeren' })).toBeTruthy();
  });

  it('al opgeheven in een ander scherm (409): dat staat er, en de aanvraag wordt opnieuw opgehaald', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakGeblokkeerd);
    bff.routes[OPHEFFEN] = geweigerd(409, 'geen blokkade');
    open();
    await klik('Blokkade opheffen');
    fireEvent.click(screen.getByRole('button', { name: 'Ja, opheffen' }));

    expect(await screen.findByText('De blokkade is niet opgeheven. Er was geen blokkade meer.')).toBeTruthy();
    expect(verstuurd(ZAAK)).toHaveLength(2);
  });
});

describe('de beoordeling (R-042)', () => {
  const openen = async () => {
    open('/jeugd/aanvragen/JA-1/beoordeling');
    await screen.findByRole('form', { name: 'Beoordeling' });
  };
  const vul = (veld: string, waarde: string) =>
    fireEvent.change(screen.getByRole('textbox', { name: veld }), { target: { value: waarde } });

  it('nog leeg: alle delen, wat er ontbreekt en het doel; openen slaat niets op', async () => {
    bff.routes[BEOORDELING] = ok(legeBeoordeling);
    await openen();

    expect(screen.getAllByRole('textbox')).toHaveLength(7);
    expect(screen.getByText(/^Er is nog niets opgeslagen\./)).toBeTruthy();
    expect(screen.getByText(/^Nog niet ingevuld: hulpvraag, problemen, nodige hulp naar aard en omvang/)).toBeTruthy();
    expect(screen.getByText('Doel: jeugdhulp beoordelen.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.methode)).toEqual(['GET']);
  });

  it('onvolledig opslaan: met de versie die je zag, en daarna de nieuwe versie', async () => {
    bff.routes[BEOORDELING] = ok(legeBeoordeling);
    bff.routes[OPSLAAN] = ok(halveBeoordeling);
    await openen();
    vul('Hulpvraag', halveBeoordeling.hulpvraag);
    vul('Problemen', halveBeoordeling.problemen);
    await klik('Beoordeling opslaan');

    expect(await screen.findByText('De beoordeling is opgeslagen als versie 1.')).toBeTruthy();
    expect(screen.getByText(/^Versie 1, opgeslagen op 15 februari 2027/)).toBeTruthy();
    expect(verstuurd(OPSLAAN)[0]?.body).toEqual({
      versie: 0,
      hulpvraag: halveBeoordeling.hulpvraag,
      problemen: halveBeoordeling.problemen,
      nodigeHulp: '',
      eigenMogelijkheden: '',
      andereWet: '',
      betrokkenheidKind: '',
      verantwoordelijke: '',
    });
    // De tweede keer met de versie die nu op het scherm staat.
    bff.routes[OPSLAAN] = ok(volledigeBeoordeling);
    await klik('Beoordeling opslaan');
    expect(await screen.findByText('De beoordeling is opgeslagen als versie 2.')).toBeTruthy();
    expect(verstuurd(OPSLAAN)[1]?.body).toMatchObject({ versie: 1 });
    expect(screen.queryByText(/^Nog niet ingevuld/)).toBeNull();
  });

  it('een ander scherm sloeg intussen op (409): niets kwijt, en wat je kunt doen', async () => {
    bff.routes[BEOORDELING] = ok(halveBeoordeling);
    bff.routes[OPSLAAN] = geweigerd(409, 'beoordeling veranderd');
    await openen();
    vul('Nodige hulp', 'Begeleiding thuis. (synthetisch)');
    await klik('Beoordeling opslaan');

    expect(await screen.findByText(/intussen in een ander scherm opgeslagen/)).toBeTruthy();
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Nodige hulp' }).value).toBe(
      'Begeleiding thuis. (synthetisch)',
    );
  });

  it.each([
    ['verantwoordelijke met een nummer', 'Verantwoordelijke', 'jeugdprofessional 123', /zonder cijfers/],
    ['tekst te lang', 'Andere wet', 'a'.repeat(4001), /langer dan 4000 tekens/],
  ])('een weigering van de API (422, %s) staat bij het veld', async (reden, veld, waarde, tekst) => {
    bff.routes[BEOORDELING] = ok(volledigeBeoordeling);
    bff.routes[OPSLAAN] = geweigerd(422, reden);
    await openen();
    vul(veld, waarde);
    await klik('Beoordeling opslaan');

    expect(await screen.findByText(tekst)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: veld })));
  });

  it('niet van jou (404) en niet op te halen (500): elk een eigen zin, zonder formulier', async () => {
    bff.routes[BEOORDELING] = () => ({ status: 404 });
    open('/jeugd/aanvragen/JA-1/beoordeling');
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet gevonden of niet aan jou toegewezen/);
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('de documenten (R-042)', () => {
  const openen = async () => {
    open('/jeugd/aanvragen/JA-1/documenten');
    await screen.findByRole('region', { name: 'Document toevoegen' });
  };
  const pdf = () =>
    new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'school.pdf', { type: 'application/pdf' });

  it('de lijst: soort met een nummer, en of de ouder het ziet; ophalen is een gewone link', async () => {
    bff.routes[DOCUMENTEN] = ok(jeugddocumenten);
    await openen();

    const tabel = screen.getByRole('table', { name: 'Documenten bij aanvraag 2026-000041' });
    expect(
      within(tabel)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell').map(celtekst)),
    ).toEqual([
      ['1. Informatie van school', '12 februari 2027', 'PDF, 240\u00a0kB', 'ja, sinds 13 februari 2027', ''],
      ['2. Verslag van een hulpverlener', '15 februari 2027', 'PDF, 1,5\u00a0MB', 'nee', 'Vrijgeven'],
    ]);
    const link = within(tabel).getByRole('link', { name: '1. Informatie van school' });
    expect(link.getAttribute('href')).toBe(`${PAD}/documenten/JD-1`);
    expect(link.hasAttribute('download')).toBe(true);
  });

  it('toevoegen: alleen de soort en de inhoud, geen bestandsnaam', async () => {
    bff.routes[DOCUMENTEN] = ok(geenJeugddocumenten);
    const nieuw: Jeugddocument = { ...(jeugddocumenten.documenten[0] as Jeugddocument), vrijgegevenOp: null };
    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: nieuw });
    await openen();
    expect(screen.getByText('Er zijn nog geen documenten bij deze aanvraag.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [pdf()] } });
    kies('Soort', 'Informatie van school');
    await klik('Document toevoegen');

    expect(await screen.findByText(/^Het document is toegevoegd\. De ouder ziet het pas/)).toBeTruthy();
    expect(verstuurd(TOEVOEGEN)[0]?.body).toEqual({ soort: 'informatie van school', inhoud: 'JVBERi0=' });
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('link', { name: '1. Informatie van school' })),
    );
  });

  it('waarschuwt bij vertrek zolang er een bestand is gekozen dat nog niet is toegevoegd (AUD-021)', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    bff.routes[DOCUMENTEN] = ok(geenJeugddocumenten);
    bff.routes[TOEVOEGEN] = () => ({ status: 500 });
    await openen();
    expect(vraagt()).toBe(false);
    fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [pdf()] } });
    kies('Soort', 'Informatie van school');
    await klik('Document toevoegen');
    await screen.findByRole('alert');
    expect(vraagt()).toBe(true);

    bff.routes[TOEVOEGEN] = () => ({ status: 201, lichaam: { ...jeugddocumenten.documenten[0], vrijgegevenOp: null } });
    await klik('Document toevoegen');
    await screen.findByText(/^Het document is toegevoegd/);
    expect(vraagt()).toBe(false);
  });

  it('zonder bestand en soort gaat er niets naar de API', async () => {
    bff.routes[DOCUMENTEN] = ok(geenJeugddocumenten);
    await openen();
    await klik('Document toevoegen');

    expect(await screen.findByText('Kies een bestand.')).toBeTruthy();
    expect(screen.getByText('Kies de soort.')).toBeTruthy();
    expect(verstuurd(TOEVOEGEN)).toEqual([]);
  });

  it('vrijgeven: na bevestigen, en daarna ziet de ouder het', async () => {
    bff.routes[DOCUMENTEN] = ok(jeugddocumenten);
    bff.routes[VRIJGEVEN] = ok({ ...jeugddocumenten.documenten[1], vrijgegevenOp: '2027-02-17T10:00:00.000Z' });
    await openen();
    await klik('Vrijgeven: 2. Verslag van een hulpverlener');
    expect(verstuurd(VRIJGEVEN)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));

    expect(
      await screen.findByText('Het document "2. Verslag van een hulpverlener" is vrijgegeven aan de ouder.'),
    ).toBeTruthy();
    expect(screen.getByText(/ja, sinds 17 februari 2027/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Vrijgeven/ })).toBeNull();
  });

  it('na een herverdeling nog niet opgepakt (409): eerst oppakken, niet "al vrijgegeven"', async () => {
    bff.routes[DOCUMENTEN] = ok(jeugddocumenten);
    bff.routes[VRIJGEVEN] = geweigerd(409, 'nog niet opgepakt');
    bff.routes[TOEVOEGEN] = geweigerd(409, 'nog niet opgepakt');
    await openen();
    await klik('Vrijgeven: 2. Verslag van een hulpverlener');
    fireEvent.click(screen.getByRole('button', { name: 'Ja, vrijgeven' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het document is niet vrijgegeven. Pak de aanvraag eerst op.',
    );

    fireEvent.change(screen.getByLabelText('Bestand'), { target: { files: [pdf()] } });
    kies('Soort', 'Ander stuk');
    await klik('Document toevoegen');
    expect(await screen.findByText('Het document is niet toegevoegd. Pak de aanvraag eerst op.')).toBeTruthy();
  });
});
