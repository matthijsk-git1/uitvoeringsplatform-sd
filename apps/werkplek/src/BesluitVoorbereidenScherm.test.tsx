import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import {
  aanbiedingVervallen,
  aanvraagPerPost,
  bekendgemaakt,
  bekendgemaaktNaAfkeur,
  bekendgemaaktNietViaBerichtenverkeer,
  bekendgemaaktUitkomstOnbekend,
  conceptOnvolledig,
  conceptVolledig,
  ingetrokken,
  ingetrokkenPerPost,
  perPostVerstuurd,
  teruggestuurd,
  vastgesteldTeVersturen,
  vervallenDoorAanbod,
  vervallenDoorInrichting,
  productNogNietIngegaan,
  vervallenDoorProduct,
  wachtOpToets,
  wachtOpVaststellen,
  zonderAanbod,
  zonderAanvraag,
  zonderConcept,
  zonderEinddatum,
  zonderMandaat,
  zonderToets,
  zonderVoorzieningen,
} from './voorbeelden/beschikking';
import { beschikkingBrief } from './voorbeelden/beschikking-brief';
import { beschikkingVerzonden } from './voorbeelden/beschikking-verzonden';
import { ingetrokkenMetBericht, ingetrokkenMetBrief } from './voorbeelden/ingetrokken';
import { intrekkingsbrief } from './voorbeelden/intrekkingsbrief';

// Besluit voorbereiden (W6) op `/meldingen/:id/besluit`: een aanvraag registreren (R-025) en de conceptbeschikking
// invullen en aanbieden (R-028), in elke toestand.

const bff = gebruikNepBff();
const BESCHIKKING = 'GET /api/meldingen/M-6/beschikking';
const REGISTREREN = 'POST /api/meldingen/M-6/aanvraag';
const OPSLAAN = 'PUT /api/meldingen/M-6/beschikking/concept';
const AANBIEDEN = 'POST /api/meldingen/M-6/beschikking/aanbieden';
/** De aanbieder en het product die op het scherm stonden, zonder de naam (R-028). */
const AANBOD = { aanbieder: 'aanbieder-vlietdorp', categorie: '01', code: 'VH01' };

function open(zoek = ''): void {
  window.history.replaceState({}, '', `/meldingen/M-6/besluit${zoek}`);
  render(<App />);
}

const verzoekenNaar = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad.split('?')[0]}` === route);

const kaart = (naam: string) => screen.findByRole('region', { name: naam });

beforeEach(() => {
  bff.ingelogd();
});

describe('het scherm zelf', () => {
  it('één verzoek bij het openen; de doelbalk noemt besluit voorbereiden; de link naar het overzicht houdt de peildatum', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    open('?peildatum=2026-11-18');

    expect(await screen.findByRole('heading', { level: 1, name: 'Melding 2026-000006, besluit' })).toBeDefined();
    expect(screen.getByText('Cliënt: Kees de Hoop, geboren op 19 april 1967')).toBeDefined();
    expect(screen.getByText('Doel: besluit voorbereiden.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Overzicht' }).getAttribute('href')).toBe(
      '/meldingen/M-6?peildatum=2026-11-18',
    );
    // De kop staat er al voor het verzoek vertrekt: wacht op de inhoud, tel daarna.
    await kaart('Wat je invult');
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => `${v.methode} ${v.pad}`)).toEqual([
      `${BESCHIKKING}?peildatum=2026-11-18`,
    ]);
  });

  it('niet gevonden of niet toegewezen (404): een fout, geen formulier', async () => {
    open();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze melding is niet gevonden of niet aan jou toegewezen.',
    );
    expect(screen.getAllByRole('button').map((knop) => knop.textContent)).toEqual(['Uitloggen', 'Meer over dit doel']);
  });

  it('de API antwoordt niet goed (500): een fout', async () => {
    bff.routes[BESCHIKKING] = () => ({ status: 500 });
    open();

    expect((await screen.findByRole('alert')).textContent).toContain('konden niet worden opgehaald');
  });
});

describe('een aanvraag registreren (R-025)', () => {
  beforeEach(() => {
    bff.routes[BESCHIKKING] = ok(zonderAanvraag);
  });

  async function vulIn(): Promise<void> {
    fireEvent.click(await screen.findByRole('radio', { name: 'hulp bij het huishouden' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Per post' }));
    fireEvent.change(screen.getByLabelText('Dag van ontvangst'), { target: { value: '2026-11-17' } });
  }
  const registreer = () => fireEvent.click(screen.getByRole('button', { name: 'Aanvraag registreren' }));

  it('de voorzieningen van de gemeente, de drie wegen en de dag van ontvangst', async () => {
    open();

    const groep = await screen.findByRole('group', { name: /^Voorziening/ });
    expect(
      within(groep)
        .getAllByRole('radio')
        .map((r) => r.parentElement?.textContent?.trim()),
    ).toEqual(['begeleiding', 'hulp bij het huishouden']);
    const wegen = screen.getByRole('group', { name: /^Hoe kwam de aanvraag binnen/ });
    expect(
      within(wegen)
        .getAllByRole('radio')
        .map((r) => r.parentElement?.textContent?.trim()),
    ).toEqual(['Per post', 'Per e-mail', 'Aan de balie']);
  });

  it('zonder invoer: een fout per veld en geen verzoek', async () => {
    open();
    await screen.findByRole('group', { name: /^Voorziening/ });
    registreer();

    expect(await screen.findByText('Kies de voorziening.')).toBeDefined();
    expect(screen.getByText('Kies hoe de aanvraag binnenkwam.')).toBeDefined();
    expect(screen.getByText('Vul de dag van ontvangst in.')).toBeDefined();
    expect(verzoekenNaar(REGISTREREN)).toHaveLength(0);
  });

  it('registreren: de invoer met de CSRF-header; daarna de aanvraag en een bevestiging', async () => {
    bff.routes[REGISTREREN] = () => {
      bff.routes[BESCHIKKING] = ok(aanvraagPerPost);
      return { status: 201, lichaam: { id: 'A-6', melding: 'M-6', bevestiging: {} } };
    };
    open();
    await vulIn();
    registreer();

    await uitkomstMetFocus('De aanvraag is geregistreerd.');
    const [verzoek] = verzoekenNaar(REGISTREREN);
    expect(verzoek?.body).toEqual({
      voorziening: 'hulp-bij-het-huishouden',
      weg: 'post',
      dagVanOntvangst: '2026-11-17',
    });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    const aanvraag = await kaart('Aanvraag');
    expect(within(aanvraag).getByText('Per post')).toBeDefined();
    expect(within(aanvraag).getByText('1 december 2026')).toBeDefined();
  });

  it.each([
    ['dag van ontvangst in de toekomst', 'De dag van ontvangst ligt in de toekomst.'],
    ['aanvragen nog niet mogelijk', 'Een aanvraag kan nog niet'],
    ['onbekende voorziening', 'staat niet (meer) in de lijst'],
    ['onbekende weg', 'de invoer klopt niet'],
  ])('de API weigert (422 %s): de reden in gewone taal, het formulier blijft', async (reden, tekst) => {
    bff.routes[REGISTREREN] = () => ({ status: 422, lichaam: { message: 'een zin', reden } });
    open();
    await vulIn();
    registreer();

    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toContain(tekst);
    expect(fout.textContent).not.toContain('een zin');
    expect(screen.getByRole('button', { name: 'Aanvraag registreren' })).toBeDefined();
  });

  it('er is intussen een aanvraag (409): het scherm toont haar', async () => {
    bff.routes[REGISTREREN] = () => {
      bff.routes[BESCHIKKING] = ok(zonderConcept);
      return { status: 409 };
    };
    open();
    await vulIn();
    registreer();

    await uitkomstMetFocus('Er is al een aanvraag bij deze melding.');
    expect(within(await kaart('Aanvraag')).getByText('Via Mijn Wmo')).toBeDefined();
  });

  it('de melding is even bezet (503): niet geregistreerd, met na hoeveel seconden opnieuw', async () => {
    bff.routes[REGISTREREN] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    open();
    await vulIn();
    registreer();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Probeer het over 2 seconden opnieuw. De aanvraag is niet geregistreerd.',
    );
  });

  it('de gemeente heeft geen voorzieningen: geen formulier', async () => {
    bff.routes[BESCHIKKING] = ok(zonderVoorzieningen);
    open();

    expect(await screen.findByText(/nog geen voorzieningen ingesteld/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Aanvraag registreren' })).toBeNull();
  });
});

describe('de conceptbeschikking (R-028)', () => {
  const veld = (label: string) => screen.getByLabelText(label) as HTMLInputElement | HTMLTextAreaElement;
  /** Het scherm kiest niets vooraf (R-088). */
  const kiesToekennen = () => fireEvent.click(screen.getByRole('radio', { name: 'Toekennen' }));

  it('zonder concept: de aanvraag, de vaste delen en een leeg formulier', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    open();

    expect(within(await kaart('Stand')).getByText('Er is nog geen concept opgeslagen.')).toBeDefined();
    const vast = await kaart('Vaste delen van de beschikking');
    expect(within(vast).getByText('nog niet gekozen: hulp bij het huishouden')).toBeDefined();
    expect(within(vast).getByText('Wmo 2015, art. 2.3.5')).toBeDefined();
    expect(within(vast).getByText('versie 1, verstrekt op 12 november 2026 om 11:15')).toBeDefined();
    expect(within(vast).getByText(/^namens het college van burgemeester en wethouders van Vlietdorp/)).toBeDefined();
    expect(within(vast).getByText(/^Deze delen komen uit de aanvraag, het verslag en de instelling/)).toBeDefined();
    expect(veld('Motivering').value).toBe('');
    expect(screen.queryByLabelText('Omvang: volume')).toBeNull();
    kiesToekennen();
    expect(veld('Omvang: volume').value).toBe('');
  });

  it('een onvolledig concept: het formulier gevuld, en wat nog ontbreekt', async () => {
    bff.routes[BESCHIKKING] = ok(conceptOnvolledig);
    open();

    expect(
      within(await kaart('Stand')).getByText(
        'Nog niet ingevuld: de einddatum, de omvang (volume, eenheid en frequentie).',
      ),
    ).toBeDefined();
    expect(veld('Motivering').value).toBe(conceptOnvolledig.concept?.motivering);
    expect(veld('Ingangsdatum').value).toBe('2026-12-07');
    expect(veld('Einddatum').value).toBe('');
  });

  it('opslaan: de invoer, leeg als null; daarna de nieuwe versie en een bevestiging', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = ok(conceptOnvolledig);
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    fireEvent.change(veld('Motivering'), { target: { value: '  Synthetisch: een motivering.  ' } });
    fireEvent.change(veld('Ingangsdatum'), { target: { value: '2026-12-07' } });
    fireEvent.change(veld('Omvang: volume'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    await uitkomstMetFocus('Het concept is opgeslagen.');
    const [verzoek] = verzoekenNaar(OPSLAAN);
    expect(verzoek?.body).toEqual({
      uitkomst: 'toekenning',
      conceptversie: null,
      motivering: 'Synthetisch: een motivering.',
      ingangsdatum: '2026-12-07',
      einddatum: null,
      omvang: { volume: 3, eenheid: null, frequentie: null },
    });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(within(await kaart('Stand')).getByText(/^Concept \(versie 1, opgeslagen op 18 november 2026/)).toBeDefined();
    // Het formulier toont wat de API opsloeg.
    expect(veld('Motivering').value).toBe(conceptOnvolledig.concept?.motivering);
  });

  it('tijdens het opslaan staan de velden op alleen-lezen: wat je dan typt, gaat niet stil verloren', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = ok(conceptOnvolledig);
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    const wachtend: (() => void)[] = [];
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'PUT') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    const VELDEN = ['Motivering', 'Ingangsdatum', 'Einddatum', 'Omvang: volume'];
    // Een keuzelijst kent geen alleen-lezen: tijdens het opslaan verandert de keuze niet.
    const LIJSTEN = ['Omvang: eenheid', 'Omvang: frequentie'];

    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    await waitFor(() => expect(wachtend).toHaveLength(1));
    for (const naam of VELDEN) expect(veld(naam).readOnly).toBe(true);
    fireEvent.change(veld('Omvang: eenheid'), { target: { value: 'uur' } });
    fireEvent.change(veld('Omvang: frequentie'), { target: { value: 'per week' } });
    for (const naam of LIJSTEN) expect(veld(naam).value).toBe('');

    wachtend[0]?.();
    await uitkomstMetFocus('Het concept is opgeslagen.');
    for (const naam of VELDEN) expect(veld(naam).readOnly).toBe(false);
    fireEvent.change(veld('Omvang: eenheid'), { target: { value: 'uur' } });
    expect(veld('Omvang: eenheid').value).toBe('uur');
  });

  it('de eenheid en de frequentie zijn keuzelijsten met de lijsten van de standaard (R-031); de keuze gaat mee', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = ok(conceptOnvolledig);
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    const keuzes = (label: string) =>
      [...(screen.getByLabelText(label) as HTMLSelectElement).options].map((o) => o.textContent);

    expect(keuzes('Omvang: eenheid')).toEqual([
      'Kies een eenheid',
      'minuut',
      'uur',
      'etmaal',
      'dagdeel',
      'stuks (output)',
      'euro',
      'stuks (inspanning)',
    ]);
    expect(keuzes('Omvang: frequentie')).toEqual(['Kies een frequentie', 'per dag', 'per week', 'per maand', 'totaal']);

    fireEvent.change(veld('Omvang: volume'), { target: { value: '3' } });
    fireEvent.change(veld('Omvang: eenheid'), { target: { value: 'uur' } });
    fireEvent.change(veld('Omvang: frequentie'), { target: { value: 'per week' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toMatchObject({
      omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
    });
    expect(verzoekenNaar(OPSLAAN)[0]?.body).not.toHaveProperty('nietViaBerichtenverkeer');
  });

  it('niet via het berichtenverkeer (R-031, OP003): een ingevulde reden gaat mee; de reden leegmaken zet het uit', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[OPSLAAN] = ok(conceptVolledig);
    open();
    await kaart('Wat je invult');
    const reden = veld('Reden om de toewijzing niet via het berichtenverkeer te sturen (optioneel)');
    expect((reden as HTMLTextAreaElement).value).toBe('');

    fireEvent.change(reden, { target: { value: ' Synthetische reden. ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toMatchObject({
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: 'Synthetische reden.',
    });

    fireEvent.change(reden, { target: { value: '' } });
    fireEvent.change(veld('Omvang: volume'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    await waitFor(() => expect(verzoekenNaar(OPSLAAN)).toHaveLength(2));
    expect(verzoekenNaar(OPSLAAN)[1]?.body).not.toHaveProperty('nietViaBerichtenverkeer');
  });

  it('niet via het berichtenverkeer: de reden die in het concept stond, staat in het veld en gaat mee', async () => {
    const reden = 'Synthetische reden.';
    if (conceptVolledig.concept === null) throw new Error('het voorbeeld heeft geen concept');
    const met = { ...conceptVolledig, concept: { ...conceptVolledig.concept, redenNietViaBerichtenverkeer: reden } };
    bff.routes[BESCHIKKING] = ok(met);
    bff.routes[OPSLAAN] = ok(met);
    open();
    await kaart('Wat je invult');
    fireEvent.change(veld('Omvang: volume'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toMatchObject({
      nietViaBerichtenverkeer: true,
      redenNietViaBerichtenverkeer: reden,
    });
  });

  it('waarschuwt bij vertrek tot terugzetten of geslaagd opslaan, ook na een fout', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status: 422, lichaam: { reden: 'motivering te lang' } });
    open();
    await kaart('Wat je invult');
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const wijzig = (value: string) => fireEvent.change(veld('Motivering'), { target: { value } });
    const bewaar = () => fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    expect(vraagt()).toBe(false);
    wijzig('Synthetische tekst');
    expect(vraagt()).toBe(true);
    wijzig('');
    expect(vraagt()).toBe(false);
    wijzig('Synthetische tekst');
    kiesToekennen();
    bewaar();
    await screen.findByRole('alert');
    expect(veld('Motivering').value).toBe('Synthetische tekst');
    expect(vraagt()).toBe(true);
    bff.routes[OPSLAAN] = ok(conceptOnvolledig);
    bewaar();
    await screen.findByText('Het concept is opgeslagen.');
    await waitFor(() => expect(vraagt()).toBe(false));
  });

  it('een volume dat geen getal is: een fout, geen verzoek', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    fireEvent.change(veld('Omvang: volume'), { target: { value: 'drie' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Het volume is geen heel getal boven nul.');
    expect(verzoekenNaar(OPSLAAN)).toHaveLength(0);
  });

  it.each([
    [422, 'einddatum voor de ingangsdatum', 'De einddatum ligt vóór de ingangsdatum. Het concept is niet opgeslagen.'],
    [422, 'motivering te lang', 'De motivering is te lang: hoogstens 10.000 tekens. Het concept is niet opgeslagen.'],
    [409, 'al bekendgemaakt', 'De beschikking is al vastgesteld en bekendgemaakt. Het concept is niet opgeslagen.'],
  ])('opslaan geweigerd (%i %s): de reden in gewone taal', async (status, reden, tekst) => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[OPSLAAN] = () => ({ status, lichaam: { message: 'een zin', reden } });
    open();
    await kaart('Wat je invult');
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });

  it.each([
    ['ingangsdatum', 'Ingangsdatum'],
    ['einddatum', 'Einddatum'],
  ])('een %s vóór 2015: de uitleg bij het veld, met de focus erop (GC-218)', async (naam, label) => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[OPSLAAN] = () => ({ status: 422, lichaam: { message: 'een zin', reden: `${naam} voor 2015` } });
    open();
    await kaart('Wat je invult');
    fireEvent.change(veld(label), { target: { value: '0027-01-04' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));

    await waitFor(() => expect(document.activeElement).toBe(veld(label)));
    expect(veld(label).getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(`concept-${naam}-fout`)?.textContent).toContain('Controleer het jaartal.');
    expect(screen.getByRole('alert').textContent).toContain('Het concept is niet opgeslagen.');
    expect((veld(label) as HTMLInputElement).value).toBe('0027-01-04');

    bff.routes[OPSLAAN] = ok(conceptVolledig);
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    await screen.findByText('Het concept is opgeslagen.');
    expect(veld(label).getAttribute('aria-invalid')).toBeNull();
  });

  it('een ingangsdatum die ver van de aanvraag ligt, valt op; opslaan kan gewoon (AUD-047)', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[OPSLAAN] = ok(conceptVolledig);
    open();
    await kaart('Wat je invult');
    expect(screen.queryByText(/Controleer het jaartal/)).toBeNull();
    fireEvent.change(veld('Ingangsdatum'), { target: { value: '2072-12-07' } });

    expect(screen.getByText(/^De ingangsdatum, 7 december 2072, ligt meer dan een jaar na de aanvraag/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    await waitFor(() => expect(verzoekenNaar(OPSLAAN)).toHaveLength(1));
  });

  it('vergelijkt na een conflict en slaat pas na opnieuw klikken op met de geziene versie', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status: 409, lichaam: { reden: 'concept veranderd' } });
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    bff.routes[BESCHIKKING] = ok(conceptOnvolledig);
    fireEvent.change(veld('Motivering'), { target: { value: 'Mijn synthetische tekst' } });
    const bewaar = () => fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    bewaar();
    const hervat = await screen.findByRole('button', { name: 'Verder met mijn invoer' });
    expect(veld('Motivering').value).toBe('Mijn synthetische tekst');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toMatchObject({ conceptversie: null });
    fireEvent.click(hervat);
    await uitkomstMetFocus('Je eigen invoer staat klaar.');
    expect(verzoekenNaar(OPSLAAN)).toHaveLength(1);
    bff.routes[OPSLAAN] = ok(conceptVolledig);
    bewaar();
    await screen.findByText('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[1]?.body).toMatchObject({ conceptversie: 1, motivering: 'Mijn synthetische tekst' });
  });

  it('sessie verlopen (401): de tekst blijft staan, en na opnieuw inloggen lukt opslaan alsnog (AUD-064)', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status: 401 });
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    fireEvent.change(veld('Motivering'), { target: { value: 'Mijn synthetische tekst' } });
    const bewaar = () => fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    bewaar();
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Je sessie is verlopen. Het concept is niet opgeslagen. Wat je invulde, staat nog op dit scherm.',
    );
    expect(veld('Motivering').value).toBe('Mijn synthetische tekst');

    bff.routes[OPSLAAN] = ok(conceptVolledig);
    bewaar();
    await screen.findByText('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[1]?.body).toMatchObject({ motivering: 'Mijn synthetische tekst' });
  });

  it('sessie verlopen bij het vergelijken (401): de tekst blijft staan (AUD-064)', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status: 409, lichaam: { reden: 'concept veranderd' } });
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    bff.routes[BESCHIKKING] = () => ({ status: 401 });
    fireEvent.change(veld('Motivering'), { target: { value: 'Mijn synthetische tekst' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Je sessie is verlopen.');
    expect(veld('Motivering').value).toBe('Mijn synthetische tekst');
    expect(screen.queryByRole('button', { name: 'Verder met mijn invoer' })).toBeNull();
  });

  it.each([403, 404])('toegang vervallen bij het opslaan (%i): toon geen dossiergegevens', async (status) => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status });
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    fireEvent.change(veld('Motivering'), { target: { value: 'Mijn synthetische tekst' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    expect((await screen.findByRole('alert')).textContent).toContain('geen toegang meer');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it.each([403, 404])('vergelijking geweigerd (%i): toon geen dossiergegevens', async (status) => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = () => ({ status: 409, lichaam: { reden: 'concept veranderd' } });
    open();
    await kaart('Wat je invult');
    kiesToekennen();
    bff.routes[BESCHIKKING] = () => ({ status });
    fireEvent.change(veld('Motivering'), { target: { value: 'Mijn synthetische tekst' } });
    fireEvent.click(screen.getByRole('button', { name: 'Concept opslaan' }));
    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toContain('geen toegang meer');
    await waitFor(() => expect(document.activeElement?.contains(fout)).toBe(true));
    expect(document.activeElement).not.toBe(document.body);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(verzoekenNaar(OPSLAAN)).toHaveLength(1);
  });

  it('aanbieden: de versies van het concept en het verslag die je zag; daarna wacht ze op de toets', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[AANBIEDEN] = ok(wachtOpToets);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    await uitkomstMetFocus('De conceptbeschikking is aangeboden voor de toets.');
    expect(verzoekenNaar(AANBIEDEN)[0]?.body).toEqual({ versie: 2, verslagversie: 1, aanbod: AANBOD });
    expect(within(await kaart('Stand')).getByText(/De conceptbeschikking wacht op de toets\.$/)).toBeDefined();
    // Aangeboden: geen knop om nog eens aan te bieden; opslaan maakt een nieuwe versie.
    expect(screen.queryByRole('button', { name: 'Aanbieden voor de toets' })).toBeNull();
    expect(screen.getByText(/Sla je een andere inhoud op, dan is dat een nieuwe versie/)).toBeDefined();
  });

  it('aanbieden met wijzigingen die niet zijn opgeslagen: eerst opslaan, geen verzoek', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    open();
    await kaart('Wat je invult');
    fireEvent.change(veld('Omvang: volume'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toContain('wijzigingen die nog niet zijn opgeslagen');
    expect(verzoekenNaar(AANBIEDEN)).toHaveLength(0);
  });

  it('aanbieden zonder concept: eerst opslaan, geen verzoek', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Er is nog geen concept opgeslagen. Sla het concept eerst op.',
    );
    expect(verzoekenNaar(AANBIEDEN)).toHaveLength(0);
  });

  it('aanbieden geweigerd omdat iets ontbreekt (422 onvolledig): wat ontbreekt', async () => {
    bff.routes[BESCHIKKING] = ok(conceptOnvolledig);
    bff.routes[AANBIEDEN] = () => ({
      status: 422,
      lichaam: { reden: 'onvolledig', ontbreekt: ['einddatum', 'omvang'] },
    });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Aanbieden kan nog niet. Nog niet ingevuld: de einddatum, de omvang (volume, eenheid en frequentie).',
    );
  });

  it.each([
    [
      'bericht niet geldig',
      'De gegevens van de inwoner in de BRP passen niet in het bericht aan de aanbieder, bijvoorbeeld door een straatnaam van meer dan 24 tekens. Neem contact op met beheer.',
    ],
    ['cliënt zonder BSN', 'Van de inwoner is geen BSN bekend. Zonder BSN kan er geen toewijzing naar de aanbieder.'],
    [
      'cliënt niet in de BRP',
      'De inwoner is niet gevonden in de BRP. Zonder die gegevens kan er geen toewijzing naar de aanbieder.',
    ],
    [
      'gemeente niet ingesteld',
      'Voor deze gemeente is het besluit of het berichtenverkeer nog niet ingesteld. Neem contact op met beheer.',
    ],
  ])('aanbieden geweigerd om het bericht aan de aanbieder (422 %s, AUD-024)', async (reden, tekst) => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[AANBIEDEN] = () => ({ status: 422, lichaam: { reden } });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toBe(`${tekst} Het concept is niet aangeboden.`);
  });

  it.each([
    ['concept veranderd', 'Het concept is intussen veranderd.'],
    ['al aangeboden', 'Deze versie is al aangeboden.'],
    [
      'verslag veranderd',
      'Er is een nieuwe versie van het verslag. Het concept is niet aangeboden. Vernieuw de pagina',
    ],
  ])('aanbieden geweigerd (409 %s)', async (reden, tekst) => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[AANBIEDEN] = () => ({ status: 409, lichaam: { reden } });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toContain(tekst);
  });

  it('aanbieden zonder verslag: dat gaat mee als null (GC-194)', async () => {
    bff.routes[BESCHIKKING] = ok({ ...conceptVolledig, vast: { ...conceptVolledig.vast, verslag: null } });
    bff.routes[AANBIEDEN] = ok(wachtOpToets);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    await screen.findByText(/is aangeboden voor de toets/);
    expect(verzoekenNaar(AANBIEDEN)[0]?.body).toEqual({ versie: 2, verslagversie: null, aanbod: AANBOD });
  });

  it('aanbieding vervallen: waarom, en opnieuw aanbieden zonder iets te wijzigen (GC-192)', async () => {
    bff.routes[BESCHIKKING] = ok(aanbiedingVervallen);
    bff.routes[AANBIEDEN] = ok(wachtOpToets);
    open();

    expect(within(await kaart('Stand')).getByText(/^Aanbieding vervallen \(versie 2/)).toBeDefined();
    const uitleg = await kaart('Eerst nodig');
    expect(uitleg.textContent).toContain('Houdt het besluit tegen: aanbieding vervallen.');
    expect(uitleg.textContent).toContain('een nieuwe versie van het verslag verstrekt');
    // Het scherm biedt niet uit zichzelf aan.
    expect(verzoekenNaar(AANBIEDEN)).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));

    await screen.findByText(/is aangeboden voor de toets/);
    expect(verzoekenNaar(AANBIEDEN).map((v) => v.body)).toEqual([{ versie: 2, verslagversie: 2, aanbod: AANBOD }]);
  });

  it('aanbieding vervallen doordat de gemeente de toets of de ondertekening wijzigde: dat staat er, en opnieuw aanbieden kan (GC-212)', async () => {
    bff.routes[BESCHIKKING] = ok(vervallenDoorInrichting);
    bff.routes[AANBIEDEN] = ok(wachtOpToets);
    open();

    expect(within(await kaart('Stand')).getByText(/^Aanbieding vervallen \(versie 2/)).toBeDefined();
    const uitleg = await kaart('Eerst nodig');
    expect(uitleg.textContent).toContain('Houdt het besluit tegen: aanbieding vervallen.');
    expect(uitleg.textContent).toContain('wijzigde de gemeente de toets of wie het besluit ondertekent');
    expect(uitleg.textContent).not.toContain('verslag');
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));

    await screen.findByText(/is aangeboden voor de toets/);
  });

  it('wie de hulp levert en met welk product, staat er vóór het aanbieden (R-028)', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    open();
    const aanvraag = await kaart('Aanvraag');
    expect(within(aanvraag).getByText('Aanbieder Vlietdorp (synthetisch)')).toBeDefined();
    expect(within(aanvraag).getByText('categorie 01, code VH01')).toBeDefined();
  });

  it('koos de gemeente nog geen aanbieder, dan staat dat er, en gaat dat mee bij het aanbieden (R-031)', async () => {
    bff.routes[BESCHIKKING] = ok(zonderAanbod);
    bff.routes[AANBIEDEN] = ok({ ...zonderAanbod, stand: 'wacht op toets' });
    open();
    expect((await kaart('Aanvraag')).textContent).toContain('nog geen aanbieder en product. Vaststellen kan dan niet.');
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));

    await screen.findByText(/is aangeboden voor de toets/);
    expect(verzoekenNaar(AANBIEDEN)[0]?.body).toEqual({ versie: 2, verslagversie: 1, aanbod: null });
  });

  it('aanbieding vervallen doordat de gemeente de aanbieder of het product wijzigde: van wie de hulp nu komt, en opnieuw aanbieden (GC-260)', async () => {
    bff.routes[BESCHIKKING] = ok(vervallenDoorAanbod);
    bff.routes[AANBIEDEN] = ok(wachtOpToets);
    open();

    expect(within(await kaart('Stand')).getByText(/^Aanbieding vervallen \(versie 2/)).toBeDefined();
    const uitleg = await kaart('Eerst nodig');
    expect(uitleg.textContent).toContain('Houdt het besluit tegen: aanbieding vervallen.');
    expect(uitleg.textContent).toContain('wijzigde de gemeente de aanbieder of het product van deze voorziening');
    expect(uitleg.textContent).toContain('De hulp komt nu van Zorg aan de Vliet (synthetisch).');
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));

    await screen.findByText(/is aangeboden voor de toets/);
    expect(verzoekenNaar(AANBIEDEN).map((v) => v.body)).toEqual([
      { versie: 2, verslagversie: 1, aanbod: { ...AANBOD, aanbieder: 'zorg-aan-de-vliet' } },
    ]);
  });

  it('wijzigde de gemeente de aanbieder terwijl het scherm openstond (409): niets aangeboden, en eerst opnieuw kijken', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[AANBIEDEN] = () => ({ status: 409, lichaam: { message: 'een zin', reden: 'aanbod veranderd' } });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden voor de toets' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De gemeente wijzigde intussen de aanbieder of het product van deze voorziening. Het concept is niet aangeboden. Vernieuw de pagina om te zien wie de hulp nu levert; daarna kun je aanbieden.',
    );
    expect(verzoekenNaar(AANBIEDEN)).toHaveLength(1);
  });

  it('aanbieding vervallen doordat het product stopt: tot wanneer het kan, en weigert de API, dan staat dat bij de ingangsdatum (GC-248)', async () => {
    bff.routes[BESCHIKKING] = ok(vervallenDoorProduct);
    bff.routes[AANBIEDEN] = () => ({ status: 422, lichaam: { message: 'een zin', reden: 'product beëindigd' } });
    open();

    expect(within(await kaart('Stand')).getByText(/^Aanbieding vervallen \(versie 2/)).toBeDefined();
    const uitleg = await kaart('Eerst nodig');
    expect(uitleg.textContent).toContain('Houdt het besluit tegen: aanbieding vervallen.');
    expect(uitleg.textContent).toContain('een laatste dag vast voor dit product: 30 november 2026');
    expect(veld('Ingangsdatum').getAttribute('aria-describedby')).not.toBeNull();
    expect(screen.getByText(/^Uiterlijk 30 november 2026\./)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'De ingangsdatum ligt na de laatste dag van het product. Kies een eerdere ingangsdatum. Het concept is niet aangeboden.',
    );
    expect(veld('Ingangsdatum').getAttribute('aria-invalid')).toBe('true');
  });

  it('het product gaat later in dan de hulp: vanaf wanneer het kan, en weigert de API, dan staat dat bij de ingangsdatum (GC-266)', async () => {
    bff.routes[BESCHIKKING] = ok(productNogNietIngegaan);
    bff.routes[AANBIEDEN] = () => ({ status: 422, lichaam: { message: 'x', reden: 'product nog niet ingegaan' } });
    open();
    expect(await screen.findByText(/^Op zijn vroegst 1 januari 2027\./)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Aanbieden voor de toets' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'De ingangsdatum ligt vóór de eerste dag waarop dit product kan ingaan. Kies een latere ingangsdatum. Het concept is niet aangeboden.',
    );
    expect(veld('Ingangsdatum').getAttribute('aria-invalid')).toBe('true');
  });

  it('zonder laatste dag staat er niets bij de ingangsdatum', async () => {
    bff.routes[BESCHIKKING] = ok(wachtOpToets);
    open();
    await kaart('Wat je invult');
    expect(screen.queryByText(/^Uiterlijk /)).toBeNull();
  });

  it('teruggestuurd: de reden van de toetser, en geen knop Aanbieden tot er een nieuwe versie is', async () => {
    bff.routes[BESCHIKKING] = ok(teruggestuurd);
    open();

    const stand = await kaart('Stand');
    expect(within(stand).getByText(/^Teruggestuurd na de toets/)).toBeDefined();
    const eerst = await kaart('Eerst nodig');
    expect(within(eerst).getByText(teruggestuurd.teruggestuurd?.reden ?? '')).toBeDefined();
    // Van de reden meteen naar het veld waar je het herstelt.
    fireEvent.click(within(eerst).getByRole('button', { name: 'Naar de motivering' }));
    await waitFor(() => expect(document.activeElement).toBe(veld('Motivering')));
    expect(screen.queryByRole('button', { name: 'Aanbieden voor de toets' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Concept opslaan' })).toBeDefined();
  });

  it('een gemeente zonder toets: aanbieden om vast te stellen', async () => {
    bff.routes[BESCHIKKING] = ok(zonderToets);
    bff.routes[AANBIEDEN] = ok({ ...zonderToets, stand: 'wacht op vaststellen' });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Aanbieden om vast te stellen' }));

    await uitkomstMetFocus('aangeboden om vast te stellen');
    expect(within(await kaart('Stand')).getByText(/deze gemeente toetst niet vooraf\.$/)).toBeDefined();
  });

  it('goedgekeurd: wacht op vaststellen', async () => {
    bff.routes[BESCHIKKING] = ok(wachtOpVaststellen);
    open();

    expect(within(await kaart('Stand')).getByText(/^Goedgekeurd bij de toets/)).toBeDefined();
  });

  it('bekendgemaakt: de toewijzing met de aanbieder, het nummer en de stand van het bericht (R-031, R-032)', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaakt);
    open();

    const toewijzing = await kaart('Toewijzing aan de aanbieder');
    expect(within(toewijzing).getByText('Aanbieder Vlietdorp (synthetisch)')).toBeDefined();
    expect(within(toewijzing).getByText('7')).toBeDefined();
    const berichten = within(toewijzing).getByRole('list', { name: 'Berichten naar de aanbieder' });
    expect(
      within(berichten)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Toewijzingsbericht van 24 november 2026 om 11:00: Verstuurd; wacht op het retourbericht van de aanbieder.',
    ]);
  });

  it('na een afkeur en opnieuw versturen: beide berichten, met de retourcode en waar opnieuw versturen kan (R-033)', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaaktNaAfkeur);
    open();

    const berichten = within(await kaart('Toewijzing aan de aanbieder')).getAllByRole('listitem');
    expect(berichten.map((li) => li.textContent)).toEqual([
      'Toewijzingsbericht van 24 november 2026 om 11:00: Afgekeurd door de aanbieder (retourcode 0001). Opnieuw versturen kan vanuit de taak in Mijn taken.',
      'Opnieuw verstuurd van 26 november 2026 om 10:30: Goedgekeurd door de aanbieder.',
    ]);
  });

  it('AUD-044: van een poging is niet bekend of het bericht aankwam; dat staat bij het bericht', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaaktUitkomstOnbekend);
    open();

    const berichten = within(await kaart('Toewijzing aan de aanbieder')).getAllByRole('listitem');
    expect(berichten.map((li) => li.textContent)).toEqual([
      'Toewijzingsbericht van 24 november 2026 om 11:00: Staat klaar om te versturen. Op 24 november 2026 om 11:01 begon een poging om dit bericht te versturen. Het is niet bekend of het toen aankwam.',
    ]);
  });

  it('niet via het berichtenverkeer: de reden, en geen lijst met berichten (OP003)', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaaktNietViaBerichtenverkeer);
    open();

    const toewijzing = await kaart('Toewijzing aan de aanbieder');
    expect(within(toewijzing).getByText(/gaat niet via het berichtenverkeer/)).toBeDefined();
    expect(within(toewijzing).getByText('Synthetische reden: de opdracht is telefonisch afgestemd.')).toBeDefined();
    expect(within(toewijzing).queryByRole('list')).toBeNull();
  });

  it('vóór het bekendmaken is er geen kaart met de toewijzing', async () => {
    bff.routes[BESCHIKKING] = ok(wachtOpVaststellen);
    open();

    await kaart('Stand');
    expect(screen.queryByRole('region', { name: 'Toewijzing aan de aanbieder' })).toBeNull();
  });

  it('bekendgemaakt: alleen lezen, geen formulier en geen knoppen', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaakt);
    open();

    expect(
      within(await kaart('Stand')).getByText('De beschikking is vastgesteld en bekendgemaakt aan de inwoner.'),
    ).toBeDefined();
    const inhoud = await kaart('Wat de consulent invulde');
    expect(within(inhoud).getByText('3 uur per week')).toBeDefined();
    expect(within(inhoud).getByText('7 december 2026')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Concept opslaan' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    // De API geeft de vaste delen van toen (R-030, AUD-074); het scherm zegt niet dat ze uit de instelling van nu komen.
    const vast = await kaart('Vaste delen van de beschikking');
    expect(within(vast).getByText(/^Zo staan deze delen in de vastgestelde beschikking/)).toBeDefined();
    expect(within(vast).queryByText(/instelling van de gemeente/)).toBeNull();
  });

  it('de functie en het mandaatbesluit zijn niet ingesteld: het scherm zegt dat vaststellen dan niet kan', async () => {
    bff.routes[BESCHIKKING] = ok(zonderMandaat);
    open();

    const vast = await kaart('Vaste delen van de beschikking');
    expect(within(vast).getByText(/nog niet ingesteld\. Vaststellen kan dan niet\.$/)).toBeDefined();
  });

  it('opmaak in de motivering van een opgeslagen concept blijft tekst', async () => {
    const motivering = 'Zie <b>het verslag</b><img src=x onerror="document.title=1">';
    bff.routes[BESCHIKKING] = ok({ ...bekendgemaakt, concept: { ...bekendgemaakt.concept, motivering } });
    open();

    const inhoud = await kaart('Wat de consulent invulde');
    await waitFor(() => expect(within(inhoud).getByText(motivering)).toBeDefined());
    expect(inhoud.querySelector('b, img')).toBeNull();
  });

  it('de uiterste beslisdatum is niet te bepalen: "onbekend", met de reden (#505)', async () => {
    bff.routes[BESCHIKKING] = ok(zonderEinddatum);
    open();

    const aanvraag = await kaart('Aanvraag');
    expect(within(aanvraag).getByText('onbekend')).toBeDefined();
    expect(within(aanvraag).getByText(/feestdagentabel dekt 2010 niet volledig/)).toBeDefined();
  });
});

describe('een beschikking per post versturen (R-030)', () => {
  const BRIEF = 'POST /api/meldingen/M-6/beschikking/brief';
  const VERZENDING = 'POST /api/meldingen/M-6/beschikking/verzending';
  const DAG = 'Dag waarop de brief is verstuurd';
  const VASTLEGGEN = 'Verzending vastleggen';
  const JA = 'Ja, de beschikking is verstuurd';
  const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
  const geweigerd = (status: number, reden: string) => () => ({ status, lichaam: { message: 'een zin', reden } });

  beforeEach(() => {
    bff.routes[BESCHIKKING] = ok(vastgesteldTeVersturen);
    bff.routes[BRIEF] = ok(beschikkingBrief);
  });

  async function legVast(dag: string): Promise<void> {
    await screen.findByRole('button', { name: VASTLEGGEN });
    fireEvent.change(screen.getByLabelText(DAG), { target: { value: dag } });
    await klik(VASTLEGGEN);
    await klik(JA);
  }

  it('vóór het vaststellen staat er al dat het besluit per post gaat', async () => {
    bff.routes[BESCHIKKING] = ok({ ...conceptVolledig, kanaal: 'post' });
    open();

    const waarde = (await screen.findByText('Besluit naar de inwoner')).nextElementSibling;
    expect(waarde?.textContent).toBe('Per post: de inwoner stemde niet in met berichten via Mijn Wmo');
    expect(screen.queryByRole('button', { name: 'Brief openen' })).toBeNull();
  });

  it('vastgesteld: niets meer te bewerken, de termijn loopt door, en de brief komt pas na een klik', async () => {
    open();

    expect(await screen.findByRole('button', { name: 'Brief openen' })).toBeDefined();
    expect(within(await kaart('Stand')).getByText(/^De beschikking is vastgesteld op 24 november 2026/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Concept opslaan' })).toBeNull();
    expect(screen.queryByText(beschikkingBrief.motivering)).toBeNull();
    expect(verzoekenNaar(BRIEF)).toHaveLength(0);
  });

  it('de brief: aan wie, de tekst en hoe bezwaar kan, zonder adres en zonder laatste dag; afdrukken kan', async () => {
    const afdrukken = vi.fn();
    window.print = afdrukken;
    open();
    await klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Besluit op uw aanvraag' });
    expect(brief.textContent).toMatch(/Aan: Marieke Synthetisch/);
    expect(brief.textContent).toMatch(/Dagtekening: 24 november 2026/);
    expect(brief.textContent).toContain(beschikkingBrief.motivering);
    expect(brief.textContent).toMatch(/binnen zes weken na de dag waarop dit besluit is bekendgemaakt/);
    expect(brief.textContent).not.toMatch(/Bezwaar kan tot en met/);
    expect(screen.getByText(/^In de brief staat geen adres/)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(brief));
    expect(verzoekenNaar(BRIEF)[0]?.headers.get('X-Werkplek')).toBe('1');
    await klik('Brief afdrukken');
    expect(afdrukken).toHaveBeenCalledOnce();
  });

  it.each([
    [409, 'al bekendgemaakt', 'De verzending is al vastgelegd.'],
    [404, '', 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.'],
    [503, '', 'De melding is even bezet. Probeer het zo opnieuw.'],
  ])('geen brief (%i %s): waarom, en een eerder geopende brief gaat weg', async (status, reden, tekst) => {
    open();
    await klik('Brief openen');
    await screen.findByRole('article');
    bff.routes[BRIEF] = geweigerd(status, reden);
    await klik('Brief openen');

    expect((await screen.findByRole('alert')).textContent).toBe(`De brief is niet geopend. ${tekst}`);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('de verzending: de dag, dan bevestigen, en daarna de bekendgemaakte beschikking met de laatste dag voor bezwaar (GC-199)', async () => {
    open();
    await screen.findByRole('button', { name: VASTLEGGEN });
    fireEvent.change(screen.getByLabelText(DAG), { target: { value: '2026-11-25' } });
    await klik(VASTLEGGEN);
    expect(verzoekenNaar(VERZENDING)).toHaveLength(0);
    expect(screen.getByText(/Dit kan niet worden teruggedraaid\./)).toBeDefined();
    bff.routes[VERZENDING] = () => {
      bff.routes[BESCHIKKING] = ok(perPostVerstuurd);
      return { status: 200, lichaam: beschikkingVerzonden };
    };
    await klik(JA);

    expect((await uitkomstMetFocus(/^Vastgelegd:/)).textContent).toBe(
      'Vastgelegd: de beschikking is verstuurd op 25 november 2026. Daarmee is ze bekendgemaakt.',
    );
    expect(verzoekenNaar(VERZENDING)[0]?.body).toEqual({ dag: '2026-11-25' });
    expect(
      screen.getByText(/per post verstuurd op 25 november 2026\. Bezwaar kan tot en met 6 januari 2027\.$/),
    ).toBeDefined();
    expect(await kaart('Toewijzing aan de aanbieder')).toBeDefined();
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
  });

  it('zonder dag: een fout bij het veld, met de focus erop, en er gaat niets naar de API', async () => {
    open();
    await klik(VASTLEGGEN);

    expect(await screen.findByText('Vul de dag in waarop de brief op de post ging.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
    expect(verzoekenNaar(VERZENDING)).toHaveLength(0);
  });

  it.each([
    ['verzenddag in de toekomst', 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.'],
    ['verzenddag voor het vaststellen', 'Op die dag was de beschikking nog niet vastgesteld.'],
  ])('geweigerd (422, %s): bij het veld', async (reden, tekst) => {
    bff.routes[VERZENDING] = geweigerd(422, reden);
    open();
    await legVast('2026-11-25');

    expect(await screen.findByText(tekst)).toBeDefined();
    expect(screen.getByLabelText(DAG).getAttribute('aria-invalid')).toBe('true');
  });

  it.each([
    [422, 'cliënt niet in de BRP', /niet gevonden in de BRP/],
    [422, 'bericht niet geldig', /passen niet in het bericht aan de aanbieder/],
    [404, '', /niet \(meer\) aan jou toegewezen/],
    [500, '', /Probeer het opnieuw\.$/],
  ])('geweigerd (%i %s): niets vastgelegd, en waarom', async (status, reden, tekst) => {
    bff.routes[VERZENDING] = geweigerd(status, reden);
    open();
    await legVast('2026-11-25');

    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toMatch(/^De verzending is niet vastgelegd\./);
    expect(fout.textContent).toMatch(tekst);
    // De vraag is weg; de focus staat bij het formulier, met de fout erboven.
    await waitFor(() => expect(screen.queryByRole('button', { name: JA })).toBeNull());
    expect(document.activeElement).toBe(screen.getByLabelText(DAG));
  });

  it('intussen al verstuurd (409): dat staat er, en het scherm toont wat er nu geldt', async () => {
    bff.routes[VERZENDING] = () => {
      bff.routes[BESCHIKKING] = ok(perPostVerstuurd);
      return { status: 409, lichaam: { message: 'x', reden: 'al bekendgemaakt' } };
    };
    open();
    await legVast('2026-11-25');

    await uitkomstMetFocus('De verzending is al vastgelegd.');
    expect(screen.getByText(/per post verstuurd op 25 november 2026/)).toBeDefined();
  });
});

describe('een aanvraag intrekken (R-048)', () => {
  const INTREKKING = 'POST /api/meldingen/M-6/aanvraag/intrekking';
  const BRIEF = `${INTREKKING}/brief`;
  const DAG = 'Dag waarop de inwoner dit liet weten';
  const VASTLEGGEN = 'Intrekken vastleggen';
  const JA = 'Ja, de aanvraag is ingetrokken';
  const klik = async (naam: string) => fireEvent.click(await screen.findByRole('button', { name: naam }));
  const geweigerd = (status: number, reden: string) => () => ({ status, lichaam: { message: 'een zin', reden } });

  beforeEach(() => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
  });

  async function vulIn(): Promise<void> {
    fireEvent.change(await screen.findByLabelText(DAG), { target: { value: '2026-11-20' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Per telefoon' }));
    await klik(VASTLEGGEN);
  }

  it('minder vaak nodig, dus dicht; met de link van de zaak staat het open, met de focus erbij (AUD-060)', async () => {
    const formulier = async () =>
      (await screen.findByRole('region', { name: 'Minder vaak nodig' })).querySelector<HTMLDetailsElement>(
        '#aanvraag-intrekken',
      );
    open();
    expect((await formulier())?.open).toBe(false);
    cleanup();

    open('#aanvraag-intrekken');
    // Het scherm opent het blok en zet de focus pas nadat het blok in beeld staat.
    const blok = await formulier();
    await waitFor(() => {
      expect(blok?.open).toBe(true);
      expect(document.activeElement?.textContent).toBe('Aanvraag intrekken');
    });
  });

  it('de dag en de manier, dan bevestigen met het gevolg; daarna de stand ingetrokken (GC-203)', async () => {
    open();
    await vulIn();
    expect(verzoekenNaar(INTREKKING)).toHaveLength(0);
    expect(screen.getByText(/op 20 november 2026 introk, per telefoon\./).textContent).toMatch(
      /Dit kan niet worden teruggedraaid: wil de inwoner toch ondersteuning, dan is een nieuwe melding nodig/,
    );
    bff.routes[INTREKKING] = () => {
      bff.routes[BESCHIKKING] = ok(ingetrokken);
      return { status: 201, lichaam: ingetrokkenMetBericht };
    };
    await klik(JA);

    expect((await uitkomstMetFocus(/^Vastgelegd:/)).textContent).toBe(
      'Vastgelegd: de aanvraag is ingetrokken op 20 november 2026. De inwoner krijgt de bevestiging als bericht in Mijn Wmo.',
    );
    const [verzoek] = verzoekenNaar(INTREKKING);
    expect(verzoek?.body).toEqual({ dag: '2026-11-20', weg: 'telefoon' });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(within(await kaart('Stand')).getByText(/^De aanvraag is ingetrokken op 20 november 2026/)).toBeDefined();
    for (const naam of [VASTLEGGEN, 'Concept opslaan', 'Brief openen'])
      expect(screen.queryByRole('button', { name: naam })).toBeNull();
    expect(screen.queryByText('Uiterste beslisdatum')).toBeNull();
    expect(screen.queryByText('toekenning in natura')).toBeNull();
  });

  it('niet bevestigen: er gaat niets naar de API, en de invoer blijft staan', async () => {
    open();
    await vulIn();
    await klik('Annuleren');

    expect(verzoekenNaar(INTREKKING)).toHaveLength(0);
    expect((screen.getByLabelText(DAG) as HTMLInputElement).value).toBe('2026-11-20');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
  });

  it('zonder dag en manier: een fout bij elk veld, de focus op de dag, en niets naar de API', async () => {
    open();
    await klik(VASTLEGGEN);

    expect(await screen.findByText('Vul de dag in waarop de inwoner dit liet weten.')).toBeDefined();
    expect(screen.getByText('Kies hoe de inwoner dit liet weten.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
    expect(screen.queryByRole('button', { name: JA })).toBeNull();
  });

  it.each([
    ['dag van intrekken in de toekomst', 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.'],
    ['dag van intrekken voor de aanvraag', 'Op die dag was er nog geen aanvraag. Kies een latere dag.'],
  ])('geweigerd (422, %s): bij het veld', async (reden, tekst) => {
    bff.routes[INTREKKING] = geweigerd(422, reden);
    open();
    await vulIn();
    await klik(JA);

    expect(await screen.findByText(tekst)).toBeDefined();
    expect(screen.getByLabelText(DAG).getAttribute('aria-invalid')).toBe('true');
  });

  it.each([
    [404, '', /niet \(meer\) aan jou toegewezen/],
    [503, '', /even bezet/],
    [500, '', /Probeer het opnieuw\.$/],
  ])('geweigerd (%i): niets vastgelegd, en waarom', async (status, reden, tekst) => {
    bff.routes[INTREKKING] = geweigerd(status, reden);
    open();
    await vulIn();
    await klik(JA);

    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toMatch(/^Het intrekken is niet vastgelegd\./);
    expect(fout.textContent).toMatch(tekst);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
  });

  it('intussen vastgesteld (409): dat staat er, en het scherm toont wat er nu geldt', async () => {
    bff.routes[INTREKKING] = () => {
      bff.routes[BESCHIKKING] = ok(vastgesteldTeVersturen);
      return { status: 409, lichaam: { message: 'x', reden: 'al vastgesteld' } };
    };
    open();
    await vulIn();
    await klik(JA);

    await uitkomstMetFocus('De beschikking is al vastgesteld. Intrekken kan niet meer.');
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
  });

  it('na het vaststellen of zonder aanvraag is er niets om in te trekken', async () => {
    bff.routes[BESCHIKKING] = ok(bekendgemaakt);
    open();
    await kaart('Stand');
    expect(screen.queryByRole('button', { name: VASTLEGGEN })).toBeNull();
  });

  it('zonder instemming met het portaal: de bevestiging openen en afdrukken, zonder adres', async () => {
    bff.routes[INTREKKING] = () => {
      bff.routes[BESCHIKKING] = ok(ingetrokkenPerPost);
      return { status: 201, lichaam: ingetrokkenMetBrief };
    };
    bff.routes[BRIEF] = ok(intrekkingsbrief);
    open();
    await vulIn();
    await klik(JA);
    expect((await screen.findByText(/^Vastgelegd:/)).textContent).toMatch(/Druk de bevestiging hieronder af/);
    expect(verzoekenNaar(BRIEF)).toHaveLength(0);
    await klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Uw aanvraag is ingetrokken' });
    expect(brief.textContent).toMatch(/Aan: Marieke Synthetisch/);
    expect(brief.textContent).toContain(
      'U heeft de gemeente op 20 november 2026 per telefoon laten weten dat u niet verder wilt met uw aanvraag van 17 november 2026 voor hulp bij het huishouden.',
    );
    expect(brief.textContent).toContain(intrekkingsbrief.gevolg);
    expect(brief.textContent).toContain(intrekkingsbrief.daarna);
    expect(screen.getByText(/^In de brief staat geen adres/)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(brief));
  });

  it('opslaan nadat de aanvraag elders is ingetrokken (409): dat staat er', async () => {
    bff.routes[OPSLAAN] = geweigerd(409, 'ingetrokken');
    open();
    await klik('Concept opslaan');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De aanvraag is ingetrokken. Het concept is niet opgeslagen. Vernieuw de pagina.',
    );
  });
});
