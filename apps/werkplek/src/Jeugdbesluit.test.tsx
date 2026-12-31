import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { jeugdbesluitvormer, jeugdconsulent } from './voorbeelden/ik';
import {
  aangebodenJeugdbesluit,
  aangepastNaTerugsturenJeugdbesluit,
  bekendgemaaktJeugdbesluit,
  conceptJeugdbesluit,
  jeugdbesluitZonderOndertekening,
  leegJeugdbesluit,
  opnieuwAanTeBiedenJeugdbesluit,
  andereProductcodeJeugdbesluit,
  perPostVerstuurdJeugdbesluit,
  gestopteAanbiederJeugdbesluit,
  teruggestuurdJeugdbesluit,
  teVersturenJeugdbesluit,
} from './voorbeelden/jeugdbesluit';
import { jeugdbesluitBrief } from './voorbeelden/jeugdbesluit-brief';
import { jeugdbesluitBekendgemaakt, jeugdbesluitVastgesteldVoorPost } from './voorbeelden/jeugdbesluit-vastgesteld';
import { jeugdbesluitVerzonden } from './voorbeelden/jeugdbesluit-verzonden';
import {
  terVaststelling,
  terVaststellingMetBezwaar,
  terVaststellingNaTwaalf,
  terVaststellingPerPost,
  terVaststellingZonderBericht,
} from './voorbeelden/jeugdbesluit-ter-vaststelling';
import { geenJeugdbesluiten, jeugdbesluiten } from './voorbeelden/jeugdbesluiten';
import {
  jeugdzaak,
  jeugdzaakBesluitTeruggestuurd,
  jeugdzaakBesluitTeVersturen,
  jeugdzaakInAndereGemeente,
  jeugdzaakInBehandeling,
  jeugdzaakMetWoonplaats,
  jeugdzaakNaHetBesluit,
  jeugdzaakToewijzingAfgekeurd,
  jeugdzaakToewijzingAfgerond,
  jeugdzaakToewijzingOpnieuw,
  jeugdzaakToewijzingUitkomstOnbekend,
  jeugdzaakToewijzingWacht,
  jeugdzaakZonderBericht,
} from './voorbeelden/jeugdzaak';

// Het besluit op een aanvraag voor jeugdhulp (R-043 en R-047 van jeugd): de woonplaats, het concept, aanbieden, vaststellen en de
// taken daarna. Wat mag, wat ontbreekt en wat in de weg staat, beslist de API; hier wat het scherm vraagt, stuurt en toont.

const bff = gebruikNepBff();

const PAD = '/api/jeugd/aanvragen/JA-1';
const ZAAK = `GET ${PAD}`;
const WOONPLAATS = `POST ${PAD}/woonplaats`;
const AFHANDELEN = `POST ${PAD}/taken/afhandelen`;
const AFRONDEN = `POST ${PAD}/toewijzing/zelf-afronden`;
const ZELF_AFRONDEN = 'Toewijzing zelf afronden';
const BESLUIT = `GET ${PAD}/besluit`;
const OPSLAAN = `PUT ${PAD}/besluit`;
const AANBIEDEN = `POST ${PAD}/besluit/aanbieden`;
const LIJST = 'GET /api/jeugd/besluiten';
const EEN = 'GET /api/jeugd/besluiten/JA-1';
const VASTSTELLEN = 'POST /api/jeugd/besluiten/JA-1/vaststellen';
const TERUGSTUREN = 'POST /api/jeugd/besluiten/JA-1/terugsturen';

const open = (adres: string) => {
  window.history.replaceState({}, '', adres);
  render(<App />);
};
const geweigerd =
  (status: number, reden: string, extra: object = {}): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden, ...extra } });
const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
const eerstNodig = async () => screen.findByRole('region', { name: 'Eerst nodig' });
const kies = (groep: string, keuze: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: groep })).getByRole('radio', { name: keuze }));
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const alarm = async () => (await screen.findByRole('alert')).textContent;

describe('de woonplaats van het kind (R-047)', () => {
  const OPENEN = 'Woonplaats vastleggen';
  const zaak = () => open('/jeugd/aanvragen/JA-1');
  beforeEach(() => bff.ingelogd(jeugdconsulent));

  it('nog niet vastgelegd: dat staat er, met een knop zodra de aanvraag is opgepakt', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    zaak();

    expect(await screen.findByText(/^Er is nog niet vastgelegd in welke gemeente het kind/)).toBeTruthy();
    expect(screen.getByRole('button', { name: OPENEN })).toBeTruthy();
  });

  it('nog niet opgepakt: geen knop', async () => {
    bff.routes[ZAAK] = ok(jeugdzaak);
    zaak();
    await screen.findByText(/^Er is nog niet vastgelegd in welke gemeente het kind/);

    expect(screen.queryByRole('button', { name: OPENEN })).toBeNull();
  });

  it('vastleggen: uitkomst en grond, daarna de aanvraag opnieuw', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    bff.routes[WOONPLAATS] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakMetWoonplaats);
      return { status: 200, lichaam: { id: 'JA-1', uitkomst: 'in deze gemeente' } };
    };
    zaak();
    await klik(OPENEN);
    kies('Waar heeft het kind zijn woonplaats?', 'In deze gemeente');
    kies('Waarop rust dat?', 'Het woonadres van het kind');
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect(await screen.findByText('De woonplaats van het kind is vastgelegd.')).toBeTruthy();
    expect(verstuurd(WOONPLAATS)[0]?.body).toEqual({ uitkomst: 'in deze gemeente', grond: 'woonadres' });
    expect(await screen.findByRole('button', { name: 'Woonplaats opnieuw vastleggen' })).toBeTruthy();
    expect(screen.queryByText(/kan het besluit niet worden aangeboden/)).toBeNull();
  });

  it('zonder grond (422): de fout staat bij het veld', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    bff.routes[WOONPLAATS] = geweigerd(422, 'grond ontbreekt');
    zaak();
    await klik(OPENEN);
    fireEvent.click(screen.getByRole('button', { name: 'Vastleggen' }));

    expect(await screen.findByText('Kies waarop dat rust.')).toBeTruthy();
    expect(await alarm()).toMatch(/^De woonplaats is niet vastgelegd/);
  });

  it('een andere gemeente: dat houdt het besluit tegen', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInAndereGemeente);
    zaak();

    expect(await screen.findByText(/^Het kind heeft zijn woonplaats in een andere gemeente\./)).toBeTruthy();
  });
});

describe('de taken na het besluit (R-039, R-043)', () => {
  beforeEach(() => bff.ingelogd(jeugdconsulent));

  it('de consulent sluit een taak af die een oordeel vraagt; de andere blijft staan', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaHetBesluit);
    bff.routes[AFHANDELEN] = () => {
      bff.routes[ZAAK] = ok({ ...jeugdzaakNaHetBesluit, taken: ['bevoegdheid veranderd'] });
      return { status: 200, lichaam: { id: 'JA-1', taak: 'bekendmaking aan de andere ouder' } };
    };
    open('/jeugd/aanvragen/JA-1');
    expect((await screen.findAllByRole('button', { name: /^Taak afhandelen/ })).length).toBe(2);
    await klik('Taak afhandelen: Bekendmaking aan de andere ouder');

    expect(await screen.findByText('De taak "Bekendmaking aan de andere ouder" is afgehandeld.')).toBeTruthy();
    expect(verstuurd(AFHANDELEN)[0]?.body).toEqual({ taak: 'bekendmaking aan de andere ouder' });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Taak afhandelen/ })).toHaveLength(1));
    // Na het bekendmaken verandert de woonplaats niet meer.
    expect(screen.queryByRole('button', { name: /^Woonplaats/ })).toBeNull();
  });

  it('teruggestuurd: een taak met een link naar het besluit, die niemand met de hand dichtdoet (GC-232)', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakBesluitTeruggestuurd);
    open('/jeugd/aanvragen/JA-1');
    expect(await screen.findByText('Houdt het besluit tegen: besluit teruggestuurd.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Naar het besluit' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1/besluit',
    );
    expect(screen.queryByRole('button', { name: /^Taak afhandelen/ })).toBeNull();
  });

  it('al afgehandeld (409): dat zegt het scherm, en het haalt de aanvraag opnieuw op', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaHetBesluit);
    bff.routes[AFHANDELEN] = geweigerd(409, 'taak staat niet open');
    open('/jeugd/aanvragen/JA-1');
    await klik('Taak afhandelen: Bevoegdheid veranderd');

    expect(await screen.findByText(/De taak was al afgehandeld of is niet meer nodig\.$/)).toBeTruthy();
    expect(verstuurd(ZAAK)).toHaveLength(2);
  });
});

describe('de toewijzing aan de aanbieder (R-044, R-045)', () => {
  const OPNIEUW = `POST ${PAD}/toewijzing/opnieuw-versturen`;
  const OPENEN = 'Toewijzing opnieuw versturen';
  const KLAARZETTEN = 'Nieuw bericht klaarzetten';
  const zaak = () => open('/jeugd/aanvragen/JA-1');
  const berichten = async () =>
    within(await screen.findByRole('list', { name: 'Berichten naar de aanbieder' }))
      .getAllByRole('listitem')
      .map((regel) => regel.textContent);
  beforeEach(() => bff.ingelogd(jeugdconsulent));

  it('voor het besluit is er geen toewijzing te zien', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
    zaak();
    await screen.findByText('Hulpvraag');
    expect(screen.queryByText('Toewijzing aan de aanbieder')).toBeNull();
  });

  it('geaccepteerd: dat staat er, en dat het systeem niet weet of de hulp is begonnen', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakNaHetBesluit);
    zaak();
    expect(await screen.findByText('De aanbieder heeft de toewijzing geaccepteerd.')).toBeTruthy();
    expect(screen.getByText('Of de hulp is begonnen, weet dit systeem niet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: OPENEN })).toBeNull();
  });

  it('afgekeurd: de taak zegt waarom; opnieuw versturen zet een nieuw bericht klaar met hetzelfde nummer', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingAfgekeurd);
    bff.routes[OPNIEUW] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakToewijzingOpnieuw);
      return { status: 200, lichaam: { id: 'JA-1', stand: 'klaargezet' } };
    };
    zaak();
    expect(await screen.findByText('Houdt de toewijzing tegen: toewijzing afgekeurd.')).toBeTruthy();
    expect(await berichten()).toEqual([
      'Toewijzingsbericht van 22 februari 2027 om 11:00: afgekeurd door de aanbieder (retourcode 0001).',
    ]);
    await klik(OPENEN);
    await klik(KLAARZETTEN);

    expect(await screen.findByText(/^Er staat een nieuw bericht voor de aanbieder klaar/)).toBeTruthy();
    expect(verstuurd(OPNIEUW).map((v) => v.body)).toEqual([{ telefoon: '' }]);
    expect((await berichten())[0]).toBe(
      'Opnieuw verstuurd van 23 februari 2027 om 10:30: staat klaar om te versturen.',
    );
    expect(screen.queryByRole('button', { name: OPENEN })).toBeNull();
  });

  it.each([
    [422, 'geen Nederlands telefoonnummer', {}, /Kijk bij het veld wat er mis is\.$/],
    [
      422,
      'onvolledig',
      { ontbreekt: ['ouder niet in de BRP'] },
      /^Er is geen nieuw bericht gemaakt\. De BRP kent de ouder/,
    ],
  ])('geweigerd (%i, %s): waarom, en het formulier blijft open', async (status, reden, extra, tekst) => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingAfgekeurd);
    bff.routes[OPNIEUW] = geweigerd(status, reden, extra);
    zaak();
    await klik(OPENEN);
    vul('Telefoonnummer van de ouder (optioneel)', ' 112 ');
    await klik(KLAARZETTEN);

    expect(await alarm()).toMatch(tekst);
    expect(verstuurd(OPNIEUW)[0]?.body).toEqual({ telefoon: '112' });
    expect(screen.getByRole('button', { name: KLAARZETTEN })).toBeTruthy();
  });

  it('intussen al opnieuw verstuurd (409): dat zegt het scherm, en het haalt de aanvraag opnieuw op', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingAfgekeurd);
    bff.routes[OPNIEUW] = geweigerd(409, 'bericht nog niet verzonden');
    zaak();
    await klik(OPENEN);
    await klik(KLAARZETTEN);

    expect(await screen.findByText(/Er staat al een bericht klaar\. Het systeem verstuurt het zelf\.$/)).toBeTruthy();
    expect(verstuurd(ZAAK)).toHaveLength(2);
  });

  it('het gezag klopt niet meer: het bericht wacht, en opnieuw versturen kan niet', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    zaak();
    expect(await screen.findByText('Houdt de toewijzing tegen: toewijzing wacht op het gezag.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: OPENEN })).toBeNull();
    // De taak is niet weg te zetten zolang het bericht wacht (AUD-027); de toewijzing zelf afronden kan wel.
    expect(screen.getByText(/verstuurt het systeem het bericht zelf en verdwijnt deze taak\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Taak afhandelen/ })).toBeNull();
    expect(screen.getByRole('button', { name: ZELF_AFRONDEN })).toBeTruthy();
  });

  it('zelf afronden: het scherm zegt vooraf dat het niet terug kan, en toont daarna de uitkomst en de toelichting', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    bff.routes[AFRONDEN] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakToewijzingAfgerond);
      return { status: 200, lichaam: { id: 'JA-1', stand: 'ingetrokken' } };
    };
    zaak();
    await klik(ZELF_AFRONDEN);
    expect(
      screen.getByText(/^Het bericht gaat daarna nooit meer naar de aanbieder.* Dit kun je niet terugdraaien\.$/),
    ).toBeTruthy();
    kies('Hoe gaat het verder met de hulp?', 'Hulp op een andere manier toegewezen');
    vul('Toelichting', ' Telefonisch geregeld. ');
    await klik('Ja, zelf afronden');

    expect(await screen.findByText('De toewijzing is afgerond. Het bericht is ingetrokken.')).toBeTruthy();
    expect(verstuurd(AFRONDEN)[0]?.body).toEqual({
      uitkomst: 'hulp op een andere manier toegewezen',
      toelichting: 'Telefonisch geregeld.',
    });
    expect(await screen.findByText('Het bericht is ingetrokken en gaat niet meer naar de aanbieder.')).toBeTruthy();
    expect(screen.getByText('Hulp op een andere manier toegewezen, vastgelegd op 1 maart 2027 om 14:05')).toBeTruthy();
    expect(screen.getByText(/^De voogd en de aanbieder spraken telefonisch af/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: ZELF_AFRONDEN })).toBeNull();
  });

  it('AUD-044: van een poging is niet bekend of het bericht aankwam; wie zelf afrondt, leest dat de aanbieder het kan hebben', async () => {
    const WAARSCHUWING = /De aanbieder kan het bericht al hebben/;
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingUitkomstOnbekend);
    bff.routes[AFRONDEN] = () => {
      const [bericht] = jeugdzaakToewijzingUitkomstOnbekend.toewijzing?.berichten ?? [];
      const { toewijzing } = jeugdzaakToewijzingAfgerond;
      if (!bericht || !toewijzing) throw new Error('voorbeeld zonder bericht');
      bff.routes[ZAAK] = ok({
        ...jeugdzaakToewijzingAfgerond,
        toewijzing: { ...toewijzing, berichten: [{ ...bericht, stand: 'ingetrokken' }] },
      });
      return { status: 200, lichaam: { id: 'JA-1', stand: 'ingetrokken' } };
    };
    zaak();
    const POGING =
      'Op 22 februari 2027 om 11:01 begon een poging om dit bericht te versturen. Het is niet bekend of het toen aankwam.';
    expect(await berichten()).toEqual([
      `Toewijzingsbericht van 22 februari 2027 om 11:00: staat klaar om te versturen. ${POGING}`,
    ]);
    await klik(ZELF_AFRONDEN);
    expect(screen.getByText(WAARSCHUWING)).toBeTruthy();
    kies('Hoe gaat het verder met de hulp?', 'Anders');
    vul('Toelichting', 'Gebeld.');
    await klik('Ja, zelf afronden');

    // Na het intrekken zegt het scherm niet dat het bericht niet is verstuurd: dat weet niemand.
    expect(await screen.findByText('De toewijzing is afgerond. Het bericht is ingetrokken.')).toBeTruthy();
    await waitFor(async () =>
      expect(await berichten()).toEqual([`Toewijzingsbericht van 22 februari 2027 om 11:00: ingetrokken. ${POGING}`]),
    );
  });

  it('zonder zo een poging staat die waarschuwing er niet', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    zaak();
    await klik(ZELF_AFRONDEN);
    expect(screen.queryByText(/De aanbieder kan het bericht al hebben/)).toBeNull();
  });

  it('zelf afronden zonder toelichting (422): de fout staat bij het veld en de focus ook', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    bff.routes[AFRONDEN] = geweigerd(422, 'toelichting ontbreekt');
    zaak();
    await klik(ZELF_AFRONDEN);
    kies('Hoe gaat het verder met de hulp?', 'Anders');
    await klik('Ja, zelf afronden');

    expect(await screen.findByText('Schrijf kort hoe het is geregeld.')).toBeTruthy();
    expect(await alarm()).toMatch(/^De toewijzing is niet afgerond/);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Toelichting')));
  });

  it('zelf afronden terwijl het bericht net weg is (409): dat zegt het scherm', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    bff.routes[AFRONDEN] = geweigerd(409, 'bericht al verzonden');
    zaak();
    await klik(ZELF_AFRONDEN);
    await klik('Ja, zelf afronden');

    expect(
      await screen.findByText(
        'De toewijzing is niet afgerond. De aanbieder heeft het bericht al; het is niet meer in te trekken.',
      ),
    ).toBeTruthy();
    expect(verstuurd(ZAAK)).toHaveLength(2);
  });

  it('een afgekeurde toewijzing niet opnieuw versturen: de taak sluit met een uitkomst (R-045, AUD-028)', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingAfgekeurd);
    bff.routes[AFHANDELEN] = ok({ id: 'JA-1', taak: 'toewijzing: afgekeurd' });
    zaak();
    await klik('Taak afhandelen: Toewijzing afgekeurd');
    kies('Hoe gaat het verder met de hulp?', 'Hulp gaat niet door');
    vul('Toelichting', 'De ouder ziet ervan af.');
    fireEvent.click(
      within(screen.getByRole('form', { name: 'Taak afhandelen: Toewijzing afgekeurd' })).getByRole('button', {
        name: 'Taak afhandelen',
      }),
    );
    expect(await screen.findByText('De taak "Toewijzing afgekeurd" is afgehandeld.')).toBeTruthy();
    expect(verstuurd(AFHANDELEN)[0]?.body).toEqual({
      taak: 'toewijzing: afgekeurd',
      uitkomst: 'hulp gaat niet door',
      toelichting: 'De ouder ziet ervan af.',
    });
  });

  it('annuleren sluit het formulier en zet de focus terug op de knop', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakToewijzingWacht);
    zaak();
    await klik(ZELF_AFRONDEN);
    await klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: ZELF_AFRONDEN })));
    expect(verstuurd(AFRONDEN)).toEqual([]);
  });

  it('zonder bericht: de reden staat er, en de consulent sluit de taak af als de aanbieder het weet', async () => {
    const taak = 'toewijzing: niet via het berichtenverkeer';
    bff.routes[ZAAK] = ok(jeugdzaakZonderBericht);
    bff.routes[AFHANDELEN] = ok({ id: 'JA-1', taak });
    zaak();
    expect(await screen.findByText('Het adres moet geheim blijven. (synthetisch)')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Berichten naar de aanbieder' })).toBeNull();
    await klik('Taak afhandelen: Aanbieder zelf laten weten');
    kies('Hoe gaat het verder met de hulp?', 'Hulp op een andere manier toegewezen');
    vul('Toelichting', 'De aanbieder is gebeld.');
    await klik('Taak afhandelen');
    expect(await screen.findByText('De taak "Aanbieder zelf laten weten" is afgehandeld.')).toBeTruthy();
    expect(verstuurd(AFHANDELEN)[0]?.body).toEqual({
      taak,
      uitkomst: 'hulp op een andere manier toegewezen',
      toelichting: 'De aanbieder is gebeld.',
    });
  });
});

describe('het besluit voorbereiden (R-043)', () => {
  const besluit = () => open('/jeugd/aanvragen/JA-1/besluit');
  beforeEach(() => bff.ingelogd(jeugdconsulent));

  it('nog niets opgeslagen: wat ontbreekt en wat in de weg staat, en geen knop om aan te bieden', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    besluit();

    expect(
      await screen.findByText(
        'Nog niet ingevuld: betrokkenheid van het kind, verantwoordelijke, aanbieder, ingangsdatum, einddatum, omvang, motivering.',
      ),
    ).toBeTruthy();
    const eerst = await eerstNodig();
    expect(within(eerst).getByText('Houdt het besluit tegen: beoordeling niet volledig.')).toBeTruthy();
    expect(within(eerst).getByRole('link', { name: 'Naar de beoordeling' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1/beoordeling',
    );
    expect(eerst.textContent).toContain('Er is nog niet vastgelegd in welke gemeente');
    expect(within(eerst).getByRole('link', { name: 'Naar het overzicht' }).getAttribute('href')).toBe(
      '/jeugd/aanvragen/JA-1',
    );
    expect(screen.queryByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeNull();
    expect(screen.getByText(/Doel: jeugdhulp beoordelen/)).toBeTruthy();
  });

  it('opslaan: de versie die het scherm toonde en wat is ingevuld', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    bff.routes[OPSLAAN] = ok({ ...conceptJeugdbesluit, versie: 1 });
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    kies('Wat besluit de gemeente?', 'Toekennen');
    vul('Aanbieder', 'jeugdhulp-de-vlinder');
    vul('Ingangsdatum', '2027-03-08');
    vul('Omvang: volume', ' 2 ');
    vul('Omvang: eenheid', 'uur');
    await klik('Concept opslaan');

    expect(await screen.findByText('Het concept is opgeslagen als versie 1.')).toBeTruthy();
    expect(verstuurd(OPSLAAN)[0]?.body).toEqual({
      versie: 0,
      uitkomst: 'toekenning',
      aanbieder: 'jeugdhulp-de-vlinder',
      ingangsdatum: '2027-03-08',
      einddatum: '',
      motivering: '',
      omvang: { volume: 2, eenheid: 'uur', frequentie: '' },
      telefoonOuder: '',
      nietViaBerichtenverkeer: false,
      redenNietViaBerichtenverkeer: '',
    });
    expect(verstuurd(OPSLAAN)[0]?.headers.get('x-werkplek')).toBe('1');
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeTruthy();
  });

  it('geen bericht naar de aanbieder: de reden gaat mee, en een fout in het telefoonnummer staat bij het veld', async () => {
    const TELEFOON = 'Telefoonnummer van de ouder voor de aanbieder (optioneel)';
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[OPSLAAN] = geweigerd(422, 'geen Nederlands telefoonnummer');
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    vul(TELEFOON, '112');
    vul('Reden om geen bericht naar de aanbieder te sturen (optioneel)', 'Synthetische reden');
    await klik('Concept opslaan');

    expect(await screen.findByText(/^Vul een Nederlands telefoonnummer in/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(TELEFOON)));
    expect(verstuurd(OPSLAAN)[0]?.body).toMatchObject({
      telefoonOuder: '112',
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden',
    });
  });

  it('een volume dat geen getal is, gaat niet naar de API', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    kies('Wat besluit de gemeente?', 'Toekennen');
    vul('Omvang: volume', 'twee');
    await klik('Concept opslaan');

    expect(await screen.findByText('Vul een heel getal in van 1 tot en met 9999.')).toBeTruthy();
    expect(verstuurd(OPSLAAN)).toEqual([]);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Omvang: volume')));
  });

  it('een fout van de API (422) staat bij het veld, en wat is ingevuld blijft staan', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[OPSLAAN] = geweigerd(422, 'einddatum voor de ingangsdatum');
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    vul('Einddatum', '2027-01-01');
    await klik('Concept opslaan');

    expect(await screen.findByText('De einddatum ligt voor de ingangsdatum.')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Einddatum').value).toBe('2027-01-01');
  });

  it('een ingangsdatum vóór 2015: de uitleg bij het veld; een vreemd jaartal valt al bij het invullen op (GC-219)', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[OPSLAAN] = geweigerd(422, 'ingangsdatum voor 2015');
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    vul('Ingangsdatum', '2072-03-08');
    expect(screen.getByText(/^De ingangsdatum, 8 maart 2072, ligt meer dan een jaar na de aanvraag/)).toBeTruthy();
    vul('Ingangsdatum', '0027-03-08');
    await klik('Concept opslaan');

    expect(await screen.findByText(/^Deze dag ligt vóór 2015/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Ingangsdatum')));
  });

  it('intussen veranderd (409): wat hier is geschreven blijft staan', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[OPSLAAN] = geweigerd(409, 'concept veranderd');
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    vul('Motivering', 'Mijn nieuwe tekst');
    await klik('Concept opslaan');

    expect(
      await screen.findByText(/^Het concept is niet opgeslagen\. Het concept is intussen veranderd\./),
    ).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>('Motivering').value).toBe('Mijn nieuwe tekst');
  });

  it('na een gewijzigde ondertekening: waarom het weer hier ligt, en opnieuw aanbieden kan (GC-214)', async () => {
    bff.routes[BESLUIT] = ok(opnieuwAanTeBiedenJeugdbesluit);
    besluit();
    expect(within(await eerstNodig()).getByText('Houdt het besluit tegen: aanbieding vervallen.')).toBeTruthy();
    expect((await eerstNodig()).textContent).toContain(
      'De gemeente wijzigde na het aanbieden wie het besluit ondertekent.',
    );
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeTruthy();
  });

  it('na een andere productcode van de aanbieder: waarom het weer hier ligt, en opnieuw aanbieden kan (GC-262)', async () => {
    bff.routes[BESLUIT] = ok(andereProductcodeJeugdbesluit);
    besluit();
    expect(within(await eerstNodig()).getByText('Houdt het besluit tegen: aanbieding vervallen.')).toBeTruthy();
    expect((await eerstNodig()).textContent).toContain(
      'De gemeente wijzigde na het aanbieden het product van deze aanbieder.',
    );
    expect(screen.getByText(/^Het concept wacht niet meer op vaststellen\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeTruthy();
  });

  it('een gestopte aanbieder: waarom het weer hier ligt, tot wanneer het nog kan, en de fout bij het aanbieden (GC-249)', async () => {
    bff.routes[BESLUIT] = ok(gestopteAanbiederJeugdbesluit);
    bff.routes[AANBIEDEN] = geweigerd(422, 'product beëindigd');
    besluit();
    const eerst = await eerstNodig();
    expect(eerst.textContent).toContain('De aanbieder of het product stopt vóór de ingangsdatum.');
    fireEvent.click(within(eerst).getByRole('button', { name: 'Naar de aanbieder' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Aanbieder')));
    const keuzes = within(screen.getByLabelText('Aanbieder')).getAllByRole('option');
    expect(keuzes.map((k) => k.textContent)).toEqual(
      expect.arrayContaining([
        'Jeugdhulp De Vlinder (synthetisch), tot en met 28 februari 2027',
        'Jeugdhulp Het Kompas (synthetisch)',
      ]),
    );

    await klik('Aanbieden om vast te stellen');
    const [veldfout] = await screen.findAllByText(/^De aanbieder of het product stopt vóór deze dag\./);
    expect(veldfout).toBeTruthy();
    expect(screen.getByLabelText('Ingangsdatum').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeTruthy();
  });

  it('een aanbieder met een product dat later ingaat: de dag staat in de lijst, en de fout bij de ingangsdatum (GC-266)', async () => {
    const [vlinder, kompas] = conceptJeugdbesluit.aanbieders;
    if (vlinder === undefined || kompas === undefined) throw new Error('geen aanbieders');
    bff.routes[BESLUIT] = ok({
      ...conceptJeugdbesluit,
      aanbieders: [{ ...vlinder, eersteDag: '2027-04-01', laatsteDag: '2027-12-31' }, kompas],
    });
    bff.routes[AANBIEDEN] = geweigerd(422, 'product nog niet ingegaan');
    besluit();
    expect(
      await screen.findByRole('option', {
        name: 'Jeugdhulp De Vlinder (synthetisch), vanaf 1 april 2027, tot en met 31 december 2027',
      }),
    ).toBeTruthy();
    await klik('Aanbieden om vast te stellen');
    expect((await screen.findAllByText(/^Het product van deze aanbieder gaat pas later in\./)).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByLabelText('Ingangsdatum').getAttribute('aria-invalid')).toBe('true');
  });

  it('teruggestuurd: de reden staat er, ook na het opslaan, tot er opnieuw is aangeboden (GC-232)', async () => {
    bff.routes[BESLUIT] = ok(teruggestuurdJeugdbesluit);
    bff.routes[OPSLAAN] = ok(aangepastNaTerugsturenJeugdbesluit);
    bff.routes[AANBIEDEN] = ok({ ...aangebodenJeugdbesluit, versie: 3 });
    besluit();
    expect(await screen.findByText(/^De jeugdbesluitvormer stuurde het besluit terug\./)).toBeTruthy();
    expect(screen.getByText(/^Houdt het besluit tegen: teruggestuurd op 19 februari 2027/)).toBeTruthy();
    expect(screen.getByText(/^Leg uit waarom twee uur per week genoeg is\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Motivering'), { target: { value: 'Uitgelegd. (synthetisch)' } });
    await klik('Concept opslaan');
    expect(await screen.findByText(/^Het concept is opgeslagen en nog niet aangeboden\./)).toBeTruthy();
    expect(screen.getByText(/^Leg uit waarom twee uur per week genoeg is\./)).toBeTruthy();

    await klik('Aanbieden om vast te stellen');
    await waitFor(() => expect(screen.queryByText(/teruggestuurd op/)).toBeNull());
  });

  it('geen functie of mandaatbesluit voor Jeugd: dat staat er al vóór het aanbieden, en waarom het niet kan (GC-225)', async () => {
    bff.routes[BESLUIT] = ok(jeugdbesluitZonderOndertekening);
    bff.routes[AANBIEDEN] = geweigerd(422, 'gemeente niet ingesteld');
    besluit();
    const eerst = await eerstNodig();
    const waarom =
      'Voor Jeugd is in deze gemeente nog niet ingesteld wie namens het college besluit, of met welk mandaatbesluit.';
    expect(eerst.textContent).toContain(`${waarom} Zo kan het besluit niet worden aangeboden.`);
    expect(screen.getAllByText(/[Nn]og niet ingesteld\. Aanbieden en vaststellen kunnen dan niet\.$/)).toHaveLength(2);

    await klik('Aanbieden om vast te stellen');
    expect(await screen.findByText(`Het besluit is niet aangeboden. ${waarom}`)).toBeTruthy();
  });

  it('aanbieden: met de versie, en daarna wacht het op een ander', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[AANBIEDEN] = ok(aangebodenJeugdbesluit);
    besluit();
    await klik('Aanbieden om vast te stellen');

    expect(await screen.findByText(/^Het besluit is aangeboden\. Een ander stelt het vast/)).toBeTruthy();
    expect(verstuurd(AANBIEDEN)[0]?.body).toEqual({ versie: 2 });
    expect(screen.queryByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeNull();
  });

  it('met wijzigingen op het scherm: eerst opslaan, er gaat niets naar de API', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    besluit();
    await screen.findByRole('form', { name: 'Besluit' });
    vul('Motivering', 'Anders');
    await klik('Aanbieden om vast te stellen');

    expect(await screen.findByText(/Sla het concept eerst op\.$/)).toBeTruthy();
    expect(verstuurd(AANBIEDEN)).toEqual([]);
  });

  it.each([
    ['onvolledig', { ontbreekt: ['betrokkenheid van het kind'] }, /Nog niet ingevuld: betrokkenheid van het kind\.$/],
    [
      'onvolledig',
      { ontbreekt: ['contactgegeven van de ouder'] },
      /aangeboden\. De ouder deelt volgens de BRP geen adres met het kind\. .* vul het in\.$/,
    ],
    [
      'woonplaats in een andere gemeente',
      {},
      /in een andere gemeente\. Toekennen kan dan niet; afwijzen op die grond wel\.$/,
    ],
  ])('aanbieden geweigerd (422, %s): waarom', async (reden, extra, tekst) => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[AANBIEDEN] = geweigerd(422, reden, extra);
    besluit();
    await klik('Aanbieden om vast te stellen');

    expect((await screen.findByText(tekst)).textContent).toMatch(/^Het besluit is niet aangeboden/);
  });

  it('bekendgemaakt: het besluit om te lezen, zonder formulier', async () => {
    bff.routes[BESLUIT] = ok(bekendgemaaktJeugdbesluit);
    besluit();

    expect(await screen.findByText(/^Op uw aanvraag van 8 februari 2027 kennen wij/)).toBeTruthy();
    expect(screen.getByText('5 april 2027')).toBeTruthy();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('niet van jou (404): dezelfde zin als bij een nummer dat niet bestaat', async () => {
    bff.routes[BESLUIT] = () => ({ status: 404 });
    besluit();

    expect(await alarm()).toBe('Deze aanvraag is niet gevonden of niet aan jou toegewezen.');
  });
});

describe('een besluit per post versturen (R-043)', () => {
  const BRIEF = `POST ${PAD}/besluit/brief`;
  const VERZENDING = `POST ${PAD}/besluit/verzending`;
  const DAG = 'Dag waarop de brief is verstuurd';
  const VASTLEGGEN = 'Verzending vastleggen';
  const JA = 'Ja, het besluit is verstuurd';
  beforeEach(() => {
    bff.ingelogd(jeugdconsulent);
    bff.routes[BESLUIT] = ok(teVersturenJeugdbesluit);
    bff.routes[BRIEF] = ok(jeugdbesluitBrief);
  });
  const besluit = () => open('/jeugd/aanvragen/JA-1/besluit');

  it('vastgesteld: niets meer te bewerken, en nog geen brief op het scherm', async () => {
    besluit();

    expect(await screen.findByRole('button', { name: 'Brief openen' })).toBeTruthy();
    expect(screen.queryByRole('form', { name: 'Besluit' })).toBeNull();
    expect(screen.queryByText(jeugdbesluitBrief.motivering)).toBeNull();
    expect(verstuurd(BRIEF)).toEqual([]);
  });

  it('de brief: aan wie, de tekst en hoe bezwaar kan, zonder adres en zonder laatste dag; afdrukken kan', async () => {
    let afgedrukt = 0;
    window.print = () => void (afgedrukt += 1);
    besluit();
    await klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Besluit op uw aanvraag voor jeugdhulp' });
    expect(brief.textContent).toMatch(/Olga Synthetisch/);
    expect(brief.textContent).toMatch(/22 februari 2027/);
    expect(brief.textContent).toContain(jeugdbesluitBrief.motivering);
    expect(brief.textContent).toMatch(/binnen zes weken na de dag waarop dit besluit is bekendgemaakt/);
    expect(brief.textContent).not.toMatch(/Bezwaar kan tot en met/);
    expect(screen.getByText(/^In de brief staat geen adres/)).toBeTruthy();
    await klik('Brief afdrukken');
    expect(afgedrukt).toBe(1);
  });

  it.each([
    ['aanvrager niet bevoegd', /geen gezag over het kind/],
    ['gezagsbron niet bereikbaar', /De gezagsbron antwoordt niet/],
  ])('geen brief (422, %s): waarom', async (reden, tekst) => {
    bff.routes[BRIEF] = geweigerd(422, reden);
    besluit();
    await klik('Brief openen');

    const melding = await screen.findByText(tekst);
    expect(melding.textContent).toMatch(/^De brief is niet geopend\./);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('de verzending: de dag, dan bevestigen, en daarna het bekendgemaakte besluit met de laatste dag voor bezwaar', async () => {
    besluit();
    await screen.findByRole('button', { name: 'Brief openen' });
    vul(DAG, '2027-02-23');
    await klik(VASTLEGGEN);
    expect(verstuurd(VERZENDING)).toEqual([]);
    expect(screen.getByText(/Dit kan niet worden teruggedraaid\./)).toBeTruthy();
    bff.routes[VERZENDING] = () => {
      bff.routes[BESLUIT] = ok(perPostVerstuurdJeugdbesluit);
      return { status: 200, lichaam: jeugdbesluitVerzonden };
    };
    await klik(JA);

    expect(await screen.findByText(/^Vastgelegd: het besluit is verstuurd op 23 februari 2027/)).toBeTruthy();
    expect(screen.getByText('Per post verstuurd op').nextElementSibling?.textContent).toBe('23 februari 2027');
    expect(screen.getByText('Bezwaar kan tot en met').nextElementSibling?.textContent).toBe('6 april 2027');
    expect(verstuurd(VERZENDING)[0]?.body).toEqual({ dag: '2027-02-23' });
    expect(await screen.findByText(/^Op uw aanvraag van 8 februari 2027 kennen wij/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
  });

  it('zonder dag: een melding bij het veld, en er gaat niets naar de API', async () => {
    besluit();
    await screen.findByRole('button', { name: 'Brief openen' });
    await klik(VASTLEGGEN);

    expect(await screen.findByText('Vul de dag in waarop de brief op de post ging.')).toBeTruthy();
    expect(verstuurd(VERZENDING)).toEqual([]);
  });

  it.each([
    ['verzenddag in de toekomst', 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.'],
    ['verzenddag voor het vaststellen', 'Op die dag was het besluit nog niet vastgesteld.'],
    ['brief nog niet geopend', 'Op die dag was de brief nog niet geopend. Open de brief eerst, en druk hem dan af.'],
  ])('geweigerd (422, %s): bij het veld', async (reden, tekst) => {
    bff.routes[VERZENDING] = geweigerd(422, reden);
    besluit();
    await screen.findByRole('button', { name: 'Brief openen' });
    vul(DAG, '2027-02-23');
    await klik(VASTLEGGEN);
    await klik(JA);

    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(screen.getByLabelText(DAG).getAttribute('aria-invalid')).toBe('true');
  });

  it('intussen al verstuurd (409): dat staat er, en het scherm toont wat er nu geldt', async () => {
    bff.routes[VERZENDING] = () => {
      bff.routes[BESLUIT] = ok(perPostVerstuurdJeugdbesluit);
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'al bekendgemaakt' } };
    };
    besluit();
    await screen.findByRole('button', { name: 'Brief openen' });
    vul(DAG, '2027-02-23');
    await klik(VASTLEGGEN);
    await klik(JA);

    expect(
      await screen.findByText(/^De verzending is niet vastgelegd\..*al vastgesteld en bekendgemaakt/),
    ).toBeTruthy();
    expect(await screen.findByText(/^Op uw aanvraag van 8 februari 2027 kennen wij/)).toBeTruthy();
  });

  it('op de aanvraag: een taak met een link naar het besluit, en niets meer te wijzigen aan de woonplaats', async () => {
    bff.routes[ZAAK] = ok(jeugdzaakBesluitTeVersturen);
    open('/jeugd/aanvragen/JA-1');

    expect(await screen.findByText('Houdt de bekendmaking tegen: besluit versturen.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Taak afhandelen: Besluit versturen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Woonplaats vastleggen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Woonplaats wijzigen' })).toBeNull();
  });
});

describe('vaststellen en bekendmaken (R-043)', () => {
  const VRAAG = 'Vaststellen en bekendmaken';
  const JA = 'Ja, vaststellen en bekendmaken';
  const een = () => open('/jeugd/besluiten/JA-1');
  beforeEach(() => bff.ingelogd(jeugdbesluitvormer));

  it('de lijst is het startscherm van de jeugdbesluitvormer, met een link per aanvraag en zonder naam van het kind', async () => {
    bff.routes[LIJST] = ok(jeugdbesluiten);
    open('/');

    const link = await screen.findByRole('link', { name: '2026-000041' });
    expect(link.getAttribute('href')).toBe('/jeugd/besluiten/JA-1');
    expect(document.body.textContent).not.toMatch(/Kai/);
    expect(screen.getByText(/Doel: jeugdbesluit nemen/)).toBeTruthy();
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Besluiten' })).toBeTruthy();
  });

  it('een lege lijst', async () => {
    bff.routes[LIJST] = ok(geenJeugdbesluiten);
    open('/jeugd/besluiten');
    expect(await screen.findByText('Er wacht geen besluit op vaststellen.')).toBeTruthy();
  });

  it('een lijst die niet is op te halen, is een fout en geen lege lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    open('/jeugd/besluiten');
    expect(await alarm()).toMatch(/konden niet worden opgehaald/);
    expect(screen.queryByText('Er wacht geen besluit op vaststellen.')).toBeNull();
  });

  it('een jeugdconsulent heeft dit scherm niet, en er gaat niets naar de API', async () => {
    bff.ingelogd(jeugdconsulent);
    een();

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(verstuurd(EEN)).toEqual([]);
  });

  it('eerst lezen, dan bevestigen, dan pas vaststellen met de versies die het scherm toonde', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = ok(jeugdbesluitBekendgemaakt);
    een();
    expect(await screen.findByText('Jeugdhulp De Vlinder (synthetisch)')).toBeTruthy();
    expect(screen.getByText('Een oma helpt op woensdag. (synthetisch)')).toBeTruthy();
    expect(screen.getByText('Geen bezwaar gebleken (telefoon)')).toBeTruthy();
    await klik(VRAAG);
    expect(verstuurd(VASTSTELLEN)).toEqual([]);
    await klik(JA);

    expect((await screen.findByText(/^Het besluit is vastgesteld en bekendgemaakt/)).textContent).toMatch(
      /22 februari 2027.*5 april 2027/,
    );
    expect(verstuurd(VASTSTELLEN)[0]?.body).toEqual({
      versie: 2,
      beoordelingsversie: terVaststelling.beoordelingsversie,
    });
    expect(verstuurd(EEN)).toHaveLength(1);
  });

  it('zonder bericht aan de aanbieder: de besluitvormer leest de reden, en de vraag belooft geen bericht', async () => {
    bff.routes[EEN] = ok(terVaststellingZonderBericht);
    een();
    expect(
      await screen.findByText(/^Zonder bericht\. Reden van de consulent: Het adres moet geheim blijven/),
    ).toBeTruthy();
    await klik(VRAAG);
    expect(screen.queryByText(/De toewijzing gaat daarna naar de aanbieder/)).toBeNull();
    expect(screen.getByText(/Dit kan niet worden teruggedraaid\./)).toBeTruthy();
  });

  it('per post: de besluitvormer leest dat vooraf, en vaststellen maakt nog niets bekend', async () => {
    bff.routes[EEN] = ok(terVaststellingPerPost);
    bff.routes[VASTSTELLEN] = ok(jeugdbesluitVastgesteldVoorPost);
    een();
    expect(await screen.findByText(/^De ouder stemde niet in met berichten via het portaal\./)).toBeTruthy();
    await klik('Vaststellen');
    expect(screen.getByText(/^De consulent verstuurt het besluit daarna per post/)).toBeTruthy();
    expect(screen.queryByText(/als bericht in het portaal/)).toBeNull();
    await klik('Ja, vaststellen');

    const melding = (await screen.findByText(/^Het besluit is vastgesteld, met als dagtekening/)).textContent;
    expect(melding).toMatch(/22 februari 2027\. De consulent verstuurt het per post/);
    expect(melding).not.toMatch(/bekendgemaakt/);
  });

  it('is het kind twaalf, dan leest de besluitvormer dat het daarom per post gaat, en vaststellen kan', async () => {
    bff.routes[EEN] = ok(terVaststellingNaTwaalf);
    een();
    expect(
      await screen.findByText(/^Het kind is twaalf of ouder\..*verstuurt de consulent het besluit per post/),
    ).toBeTruthy();
    expect(screen.queryByText(/stemde niet in/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Vaststellen' })).toBeTruthy();
  });

  it('staat er iets in de weg, dan is er geen knop', async () => {
    bff.routes[EEN] = ok(terVaststellingMetBezwaar);
    een();

    expect(
      await screen.findByText(/^Vaststellen kan nu niet\. De andere ouder met gezag heeft bezwaar\./),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: VRAAG })).toBeNull();
  });

  it.each([
    [
      'aanvrager niet bevoegd',
      /heeft volgens de gezagsbron nu geen gezag over het kind, het gezag is in onderzoek, of de ouder is geblokkeerd\.$/,
    ],
    ['gezagsbron niet bereikbaar', /De gezagsbron antwoordt niet\./],
    ['eigen zaak', /Je hebt dit besluit zelf voorbereid\./],
    ['iets nieuws', /Het besluit kan nu niet worden vastgesteld\.$/],
  ])('geweigerd (422, %s): waarom, en de stand opnieuw', async (reden, tekst) => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = geweigerd(422, reden);
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(tekst);
    await waitFor(() => expect(verstuurd(EEN)).toHaveLength(2));
    expect(screen.queryByText(/bekendgemaakt, met als dagtekening/)).toBeNull();
  });

  describe('terugsturen (AUD-066)', () => {
    const REDEN = 'Reden van het terugsturen';
    const STUUR = 'Terugsturen naar de consulent';
    const schrijf = (tekst: string) => fireEvent.change(screen.getByLabelText(REDEN), { target: { value: tekst } });

    it('met een reden en de versies die het scherm toonde; daarna is de consulent aan zet', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      bff.routes[TERUGSTUREN] = ok({ id: 'JA-1' });
      een();
      await klik('Terugsturen');
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(REDEN)));
      expect(screen.queryByRole('button', { name: VRAAG })).toBeNull();
      schrijf('Leg uit waarom twee uur genoeg is.');
      await klik(STUUR);

      const melding = await screen.findByText(/^Het besluit is teruggestuurd naar de consulent\./);
      expect(melding.textContent).toMatch(/De beslistermijn loopt door\./);
      expect(document.activeElement?.contains(melding)).toBe(true);
      expect(verstuurd(TERUGSTUREN).map((v) => v.body)).toEqual([
        {
          versie: terVaststelling.versie,
          beoordelingsversie: terVaststelling.beoordelingsversie,
          reden: 'Leg uit waarom twee uur genoeg is.',
        },
      ]);
      expect(screen.queryByRole('button', { name: 'Terugsturen' })).toBeNull();
      expect(verstuurd(VASTSTELLEN)).toEqual([]);
    });

    it('zonder reden gaat er niets naar de API; annuleren wist wat er stond en zet de focus terug', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      een();
      await klik('Terugsturen');
      schrijf('  ');
      await klik(STUUR);
      expect(await screen.findByText(/^Vul een reden in/)).toBeTruthy();
      expect(document.activeElement).toBe(screen.getByLabelText(REDEN));
      expect(verstuurd(TERUGSTUREN)).toEqual([]);
      schrijf('Toch niet.');
      await klik('Annuleren');
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Terugsturen' })));
      await klik('Terugsturen');
      expect((screen.getByLabelText(REDEN) as HTMLTextAreaElement).value).toBe('');
    });

    it('te lang (422): de fout staat bij het veld en de tekst blijft', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      bff.routes[TERUGSTUREN] = geweigerd(422, 'reden te lang');
      een();
      await klik('Terugsturen');
      schrijf('Een lange reden.');
      await klik(STUUR);
      expect(await screen.findByText(/^De reden is te lang: hoogstens 2000 tekens\./)).toBeTruthy();
      expect((screen.getByLabelText(REDEN) as HTMLTextAreaElement).value).toBe('Een lange reden.');
    });

    it('intussen veranderd (409): niet teruggestuurd, en de getypte reden blijft staan', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      bff.routes[TERUGSTUREN] = geweigerd(409, 'beoordeling veranderd');
      een();
      await klik('Terugsturen');
      schrijf('Leg uit.');
      await klik(STUUR);
      expect(await alarm()).toMatch(/^Het besluit is niet teruggestuurd: de consulent heeft de beoordeling intussen/);
      await waitFor(() => expect(verstuurd(EEN)).toHaveLength(2));
      expect((screen.getByLabelText(REDEN) as HTMLTextAreaElement).value).toBe('Leg uit.');
    });

    it('het wacht hier niet meer (409): de reden blijft staan om over te nemen', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      bff.routes[TERUGSTUREN] = () => {
        bff.routes[EEN] = geweigerd(409, 'concept veranderd');
        return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'concept veranderd' } };
      };
      een();
      await klik('Terugsturen');
      schrijf('Leg uit.');
      await klik(STUUR);
      expect(await alarm()).toMatch(/^Het besluit is niet teruggestuurd: de consulent heeft het concept intussen/);
      await waitFor(() => expect(verstuurd(EEN)).toHaveLength(2));
      expect((screen.getByLabelText(REDEN) as HTMLTextAreaElement).value).toBe('Leg uit.');
    });

    it('ook als vaststellen niet kan', async () => {
      bff.routes[EEN] = ok(terVaststellingMetBezwaar);
      een();
      expect(await screen.findByRole('button', { name: 'Terugsturen' })).toBeTruthy();
    });

    it('niet bij een besluit dat de besluitvormer zelf voorbereidde', async () => {
      bff.routes[EEN] = ok({ ...terVaststelling, houdtTegen: 'eigen zaak' });
      een();
      expect(await screen.findByText(/^Vaststellen kan nu niet\. Je hebt dit besluit zelf voorbereid\./)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Terugsturen' })).toBeNull();
    });

    it('vaststellen terwijl een ander het terugstuurde (409): dat staat er', async () => {
      bff.routes[EEN] = ok(terVaststelling);
      bff.routes[VASTSTELLEN] = () => {
        bff.routes[EEN] = geweigerd(409, 'teruggestuurd');
        return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'teruggestuurd' } };
      };
      een();
      await klik(VRAAG);
      await klik(JA);
      expect(await alarm()).toMatch(
        /^Het besluit is niet vastgesteld: het is intussen teruggestuurd naar de consulent\./,
      );
      expect(await screen.findByText(/^Dit besluit wacht niet meer op vaststellen/)).toBeTruthy();
    });
  });

  it('intussen veranderd (409): niets vastgesteld, en het wacht hier niet meer', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = () => {
      bff.routes[EEN] = geweigerd(409, 'concept veranderd');
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'concept veranderd' } };
    };
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(/de consulent heeft het concept intussen veranderd/);
    expect(await screen.findByText(/^Dit besluit wacht niet meer op vaststellen/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: VRAAG })).toBeNull();
  });

  it('de ondertekening intussen gewijzigd (409): niets vastgesteld, en de consulent is aan zet (GC-214)', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = () => {
      bff.routes[EEN] = geweigerd(409, 'inrichting veranderd');
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'inrichting veranderd' } };
    };
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(/de gemeente heeft intussen gewijzigd wie het besluit ondertekent/);
    expect(await screen.findByText(/^Dit besluit wacht niet meer op vaststellen/)).toBeTruthy();
  });

  it('de productcode intussen gewijzigd (409): niets vastgesteld, en de consulent is aan zet (GC-262)', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = () => {
      bff.routes[EEN] = geweigerd(409, 'aanbod veranderd');
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'aanbod veranderd' } };
    };
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(/de gemeente heeft intussen het product van de aanbieder gewijzigd/);
    expect(await screen.findByText(/^Dit besluit wacht niet meer op vaststellen/)).toBeTruthy();
  });

  it('de aanbieder stopt intussen vóór de ingangsdatum (409): niets vastgesteld, en de consulent is aan zet (GC-249)', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = () => {
      bff.routes[EEN] = geweigerd(409, 'product beëindigd');
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'product beëindigd' } };
    };
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(/de aanbieder of het product stopt vóór de ingangsdatum/);
    expect(await screen.findByText(/^Dit besluit wacht niet meer op vaststellen/)).toBeTruthy();
  });

  it('de beoordeling intussen veranderd en opnieuw aangeboden (409): eerst de nieuwe lezen', async () => {
    bff.routes[EEN] = ok(terVaststelling);
    bff.routes[VASTSTELLEN] = () => {
      bff.routes[EEN] = ok({
        ...terVaststelling,
        beoordelingsversie: terVaststelling.beoordelingsversie + 1,
        beoordeling: { ...terVaststelling.beoordeling, andereWet: 'Toch een andere wet. (synthetisch)' },
      });
      return { status: 409, lichaam: { message: 'x', statusCode: 409, reden: 'beoordeling veranderd' } };
    };
    een();
    await klik(VRAAG);
    await klik(JA);

    expect(await alarm()).toMatch(/de consulent heeft de beoordeling intussen veranderd/);
    expect(await screen.findByText('Toch een andere wet. (synthetisch)')).toBeTruthy();
    expect(screen.queryByText(/bekendgemaakt, met als dagtekening/)).toBeNull();
    await klik(VRAAG);
    await klik(JA);
    await waitFor(() => expect(verstuurd(VASTSTELLEN)).toHaveLength(2));
    expect(verstuurd(VASTSTELLEN)[1]?.body).toMatchObject({
      beoordelingsversie: terVaststelling.beoordelingsversie + 1,
    });
  });

  it('bestaat niet of niet voor jou (404): dezelfde zin', async () => {
    bff.routes[EEN] = () => ({ status: 404 });
    een();

    expect(await alarm()).toBe('Dit besluit is niet gevonden, of het wacht niet op vaststellen door jou.');
  });
});
