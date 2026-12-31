import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import {
  afwijzing,
  afwijzingBekendgemaakt,
  afwijzingBeschermdWonen,
  conceptVolledig,
  eerstLatenReageren,
  reactieAfwachten,
  reactieAfwachtenPerPost,
  reactieVastgelegd,
  vastgesteldTeVersturen,
  wachtOpToets,
  zonderConcept,
} from './voorbeelden/beschikking';
import { afwijzingsBrief } from './voorbeelden/beschikking-brief';
import { afwijzingMetReactie, afwijzingWachtOpToets } from './voorbeelden/besluit';
import { besluitvormer, toetser } from './voorbeelden/ik';
import { gevraagdMetBericht, gevraagdMetBrief } from './voorbeelden/reactie-gevraagd';
import { reactieIsVastgelegd } from './voorbeelden/reactie-vastgelegd';
import { reactiebrief } from './voorbeelden/reactiebrief';
import { eenWeekUitstel, uitstelZonderEinddatum } from './voorbeelden/uitstel-vastgelegd';

// Een aanvraag afwijzen (R-088), de inwoner eerst laten reageren en uitstel met instemming (R-089), op de schermen van de consulent, de toetser
// en de besluitvormer.

const bff = gebruikNepBff();
const BESCHIKKING = 'GET /api/meldingen/M-6/beschikking';
const OPSLAAN = 'PUT /api/meldingen/M-6/beschikking/concept';
const AANBIEDEN = 'POST /api/meldingen/M-6/beschikking/aanbieden';
const VRAGEN = 'POST /api/meldingen/M-6/beschikking/reactieverzoek';
const BRIEF = 'POST /api/meldingen/M-6/beschikking/reactieverzoek/brief';
const VASTLEGGEN = 'POST /api/meldingen/M-6/beschikking/reactie';
const UITSTEL = 'POST /api/meldingen/M-6/beschikking/uitstel';

async function open(pad = '/meldingen/M-6/besluit'): Promise<void> {
  window.history.replaceState({}, '', pad);
  render(<App />);
  await screen.findByRole('region', { name: 'Aanvraag' });
}

const verzoekenNaar = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string, vraag?: RegExp) =>
  fireEvent.click(
    (vraag ? within(screen.getByRole('group', { name: vraag })) : screen).getByRole('radio', { name: naam }),
  );
const vink = (naam: string) => fireEvent.click(screen.getByRole('checkbox', { name: naam }));
const vul = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert = (status: number, reden: string) => () => ({ status, lichaam: { message: 'een zin', reden } });

const NETWERK = 'De inwoner kan het zelf of met anderen oplossen';
const WERKT_NIET_MEE = 'De inwoner werkt niet mee aan het onderzoek';
const ANDERE_GEMEENTE = 'De inwoner woont in een andere gemeente';

beforeEach(() => bff.ingelogd());

describe('kiezen of de gemeente toekent of afwijst (R-088)', () => {
  it('het scherm kiest niets: zonder keuze een fout bij de vraag, met de focus erop, en geen verzoek', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    await open();

    const vraag = screen.getByRole('group', { name: /^Wat besluit de gemeente/ });
    for (const keuze of within(vraag).getAllByRole<HTMLInputElement>('radio')) expect(keuze.checked).toBe(false);
    klik('Concept opslaan');

    expect(within(vraag).getByText(/^Kies of de gemeente toekent of afwijst/)).toBeDefined();
    await waitFor(() => expect(document.activeElement?.contains(vraag)).toBe(true));
    expect(document.activeElement).not.toBe(document.body);
    expect(verzoekenNaar(OPSLAAN)).toHaveLength(0);
  });

  it('afwijzen: de gronden met hun artikel, zonder datums en omvang, en wat een nieuwe aanvraag vraagt', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    await open();
    kies('Afwijzen');

    const gronden = screen.getByRole('group', { name: /^Waarom wijst de gemeente af/ });
    const vakjes = within(gronden).getAllByRole<HTMLInputElement>('checkbox');
    expect(vakjes.map((v) => [v.value, v.checked])).toEqual([
      ['eigen mogelijkheden', false],
      ['andere wet', false],
      ['andere gemeente', false],
      ['werkt niet mee', false],
    ]);
    expect(within(gronden).getByText(/^Wmo 2015, art\. 2\.3\.5 lid 3\./)).toBeDefined();
    expect(within(gronden).getByText(/art\. 2\.3\.5 lid 7/)).toBeDefined();
    expect(screen.getByText(/nieuwe feiten of veranderde omstandigheden/)).toBeDefined();
    for (const label of ['Ingangsdatum', 'Einddatum', 'Omvang: volume', 'Wat vroeg de gemeente?'])
      expect(screen.queryByLabelText(label)).toBeNull();
  });

  it('beschermd wonen: geen grond over een andere gemeente, met de reden', async () => {
    bff.routes[BESCHIKKING] = ok(afwijzingBeschermdWonen);
    await open();

    expect(screen.queryByRole('checkbox', { name: ANDERE_GEMEENTE })).toBeNull();
    expect(screen.getByText(/voor elke ingezetene van Nederland/)).toBeDefined();
    expect(screen.getByText(/^Wmo 2015, art\. 2\.3\.5 lid 4\./)).toBeDefined();
  });

  it('een gekozen grond die intussen niet meer kan, blijft staan met de reden, en is weg te halen', async () => {
    if (!afwijzingBeschermdWonen.concept?.afwijzing) throw new Error('het voorbeeld heeft geen afwijzing');
    const { concept } = afwijzingBeschermdWonen;
    const { afwijzing: keuze } = afwijzingBeschermdWonen.concept;
    bff.routes[BESCHIKKING] = ok({
      ...afwijzingBeschermdWonen,
      concept: { ...concept, afwijzing: { ...keuze, gronden: ['andere gemeente'] } },
    });
    bff.routes[OPSLAAN] = ok(afwijzingBeschermdWonen);
    await open();
    expect(screen.getByText(/^Deze grond kan niet meer\..*voor elke ingezetene van Nederland/)).toBeDefined();
    vink(ANDERE_GEMEENTE);

    expect(screen.queryByRole('checkbox', { name: ANDERE_GEMEENTE })).toBeNull();
    await waitFor(() => expect(document.activeElement?.id).toBe('concept-gronden-keuze'));
    klik('Concept opslaan');
    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toMatchObject({ afwijzing: { gronden: [] } });
  });

  it('opslaan: alleen wat bij een afwijzing hoort gaat mee, met de dagen die zijn ingevuld', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = ok(afwijzing);
    await open();
    kies('Afwijzen');
    vink(WERKT_NIET_MEE);
    vink(NETWERK);
    vul('Wat vroeg de gemeente?', ' Synthetisch: een gesprek. ');
    vul('Op welke dag vroeg de gemeente dit?', '2026-10-27');
    klik('Nog een dag toevoegen');
    vul('Op welke dag nog meer? (2)', '2026-11-03');
    klik('Nog een dag toevoegen');
    kies('Nee');
    vul('Motivering', 'Synthetische motivering.');
    klik('Concept opslaan');

    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toEqual({
      uitkomst: 'afwijzing',
      motivering: 'Synthetische motivering.',
      afwijzing: {
        gronden: ['eigen mogelijkheden', 'werkt niet mee'],
        gevraagd: 'Synthetisch: een gesprek.',
        gevraagdOp: ['2026-10-27', '2026-11-03'],
        steuntOpAfwijkendeGegevens: false,
      },
      conceptversie: null,
    });
  });

  it('een lege afwijzing is een concept: de vraag zonder antwoord is null, en er staat wat ontbreekt', async () => {
    if (afwijzing.concept === null) throw new Error('het voorbeeld heeft geen concept');
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[OPSLAAN] = ok({
      ...afwijzing,
      concept: { ...afwijzing.concept, ontbreekt: ['gronden', 'steuntOpAfwijkendeGegevens'] },
    });
    await open();
    kies('Afwijzen');
    klik('Concept opslaan');

    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toEqual({
      uitkomst: 'afwijzing',
      motivering: null,
      afwijzing: { gronden: [], steuntOpAfwijkendeGegevens: null },
      conceptversie: null,
    });
    expect(
      within(await kaart('Stand')).getByText(/^Nog niet ingevuld: de grond van de afwijzing, of de/),
    ).toBeDefined();
  });

  it('van toekennen naar afwijzen: het scherm zegt wat er bij opslaan vervalt, en vraagt het bij vertrek', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    await open();
    expect(screen.queryByText(/dan vervallen/)).toBeNull();
    kies('Afwijzen');

    expect(screen.getByText(/dan vervallen de ingangsdatum, de einddatum, de omvang en de aanbieder/)).toBeDefined();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
    kies('Toekennen');
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
    expect((screen.getByLabelText('Ingangsdatum') as HTMLInputElement).value).toBe('2026-12-07');
  });

  it.each([
    ['dag van vragen voor de melding', 'Op welke dag vroeg de gemeente dit?', /ligt vóór de melding/],
    ['wat er gevraagd is te lang', 'Wat vroeg de gemeente?', /hoogstens 2\.000 tekens\./],
  ])('opslaan geweigerd om %s: de fout ook bij het veld, met de focus erop', async (reden, label, tekst) => {
    bff.routes[BESCHIKKING] = ok(afwijzing);
    bff.routes[OPSLAAN] = weigert(422, reden);
    await open();
    klik('Concept opslaan');

    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)));
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
  });

  it('de aanvraag toont geen aanbieder; aanbieden stuurt er dan ook geen mee', async () => {
    bff.routes[BESCHIKKING] = ok(afwijzing);
    bff.routes[AANBIEDEN] = ok({ ...afwijzing, stand: 'wacht op toets' });
    await open();
    expect(within(await kaart('Aanvraag')).queryByText('Aanbieder')).toBeNull();
    klik('Aanbieden voor de toets');

    await uitkomstMetFocus('De conceptbeschikking is aangeboden voor de toets.');
    expect(verzoekenNaar(AANBIEDEN)[0]?.body).toEqual({ versie: 2, verslagversie: 1, aanbod: null });
  });

  it('de brief: de gronden met hun artikel en wat er is gevraagd, zonder periode of omvang', async () => {
    bff.routes[BESCHIKKING] = ok({ ...vastgesteldTeVersturen, concept: afwijzing.concept, vast: afwijzing.vast });
    bff.routes['POST /api/meldingen/M-6/beschikking/brief'] = ok(afwijzingsBrief);
    await open();
    expect(screen.getByText(/op de post is\. Vanaf de dag erna loopt de termijn/).textContent).not.toMatch(/aanbieder/);
    klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Besluit op uw aanvraag' });
    expect(brief.textContent).toContain('Wij wijzen uw aanvraag van 17 november 2026 voor hulp bij het huishouden af.');
    expect(brief.textContent).toContain('(Wmo 2015, art. 2.3.5 lid 3)');
    expect(brief.textContent).toContain('Wat wij u vroegenSynthetisch: een gesprek bij u thuis.');
    expect(brief.textContent).not.toMatch(/Toegekend|Periode|Omvang/);
  });
});

describe('de inwoner eerst laten reageren (R-089)', () => {
  it('de afwijzing steunt niet op afwijkende gegevens: geen kaart en geen punt vooraf', async () => {
    bff.routes[BESCHIKKING] = ok(afwijzing);
    await open();
    expect(screen.queryByRole('region', { name: 'De inwoner laten reageren' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
  });

  it('nog niet gevraagd: het houdt het besluit tegen, met een knop naar de vraag en de uiterste datum erbij', async () => {
    bff.routes[BESCHIKKING] = ok(eerstLatenReageren);
    await open();

    expect(
      within(await kaart('Eerst nodig')).getByText(/^Houdt het besluit tegen: de inwoner mag eerst/),
    ).toBeDefined();
    klik('Naar de reactie');
    const blok = await kaart('De inwoner laten reageren');
    await waitFor(() => expect(document.activeElement?.contains(blok)).toBe(true));
    expect(within(blok).getByText(/^De beslistermijn loopt door: .* uiterlijk op 1 december 2026\.$/)).toBeDefined();
  });

  it('vragen: eerst een bevestiging, dan het bericht en de stand opnieuw', async () => {
    bff.routes[BESCHIKKING] = ok(eerstLatenReageren);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESCHIKKING] = ok(reactieAfwachten);
      return ok(gevraagdMetBericht)();
    };
    await open();
    klik('Om een reactie vragen');
    expect(screen.getByText('Schrijf op welke gegevens afwijken.')).toBeDefined();
    vul('Welke gegevens wijken af?', 'Synthetisch: het adres.');
    klik('Om een reactie vragen');
    expect(screen.getByText('Vul de laatste dag in om te reageren.')).toBeDefined();
    vul('Laatste dag om te reageren', '2026-11-26');
    klik('Om een reactie vragen');
    expect(screen.getByText(/tot en met 26 november 2026\..*bericht in Mijn Wmo/)).toBeDefined();
    expect(verzoekenNaar(VRAGEN)).toHaveLength(0);
    klik('Ja, vraag om een reactie');

    await uitkomstMetFocus('De inwoner kan reageren tot en met 26 november 2026. De vraag staat als bericht');
    expect(verzoekenNaar(VRAGEN)[0]?.body).toEqual({ afwijking: 'Synthetisch: het adres.', uiterlijk: '2026-11-26' });
    expect(verzoekenNaar(VRAGEN)[0]?.headers.get('X-Werkplek')).toBe('1');
    expect(screen.getByText('Nog geen reactie.')).toBeDefined();
    // Zolang de vraag loopt, kan er geen tweede bij.
    expect(screen.queryByRole('button', { name: 'Om een reactie vragen' })).toBeNull();
  });

  it('een laatste dag op of na het einde van de beslistermijn: een waarschuwing, geen blokkade', async () => {
    bff.routes[BESCHIKKING] = ok(eerstLatenReageren);
    await open();
    vul('Laatste dag om te reageren', '2026-11-30');
    expect(screen.queryByText(/te laat met beslissen/)).toBeNull();
    vul('Laatste dag om te reageren', '2026-12-01');
    expect(screen.getByText(/te laat met beslissen: dat moet uiterlijk op 1 december 2026/)).toBeDefined();
  });

  it('een dag die de API weigert: de fout bij het veld, en de tekst blijft staan', async () => {
    bff.routes[BESCHIKKING] = ok(eerstLatenReageren);
    bff.routes[VRAGEN] = weigert(422, 'uiterste dag te ver weg');
    await open();
    vul('Welke gegevens wijken af?', 'Synthetisch: het adres.');
    vul('Laatste dag om te reageren', '2027-11-26');
    klik('Om een reactie vragen');
    klik('Ja, vraag om een reactie');

    expect(await screen.findByText('Kies een dag binnen acht weken.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Laatste dag om te reageren')));
    expect((screen.getByLabelText('Welke gegevens wijken af?') as HTMLTextAreaElement).value).toContain('het adres');
  });

  it('per post: de vraag om af te drukken, pas na een klik', async () => {
    bff.routes[BESCHIKKING] = ok({ ...eerstLatenReageren, kanaal: 'post' });
    bff.routes[VRAGEN] = () => {
      bff.routes[BESCHIKKING] = ok(reactieAfwachtenPerPost);
      return ok(gevraagdMetBrief)();
    };
    bff.routes[BRIEF] = ok(reactiebrief);
    await open();
    vul('Welke gegevens wijken af?', 'Synthetisch: het adres.');
    vul('Laatste dag om te reageren', '2026-11-26');
    klik('Om een reactie vragen');
    klik('Ja, vraag om een reactie');
    await uitkomstMetFocus('Druk de vraag hieronder af');
    expect(verzoekenNaar(BRIEF)).toHaveLength(0);
    klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'U kunt reageren voordat wij beslissen' });
    for (const deel of [reactiebrief.aanleiding, reactiebrief.afwijking, reactiebrief.hoe, reactiebrief.gevolg])
      expect(brief.textContent).toContain(deel);
  });

  it('een nieuwe vraag per post: de brief met de oude vraag verdwijnt', async () => {
    const [oud] = reactieAfwachtenPerPost.reactieverzoeken;
    if (oud === undefined) throw new Error('het voorbeeld heeft geen vraag');
    const verlopen = { ...oud, open: false };
    bff.routes[BESCHIKKING] = ok({ ...reactieAfwachtenPerPost, reactieverzoeken: [verlopen] });
    bff.routes[BRIEF] = ok(reactiebrief);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESCHIKKING] = ok({ ...reactieAfwachtenPerPost, reactieverzoeken: [verlopen, oud] });
      return ok(gevraagdMetBrief)();
    };
    await open();
    klik('Brief openen');
    await screen.findByRole('button', { name: 'Brief afdrukken' });
    fireEvent.click(screen.getByText('Opnieuw om een reactie vragen'));
    vul('Welke gegevens wijken af?', 'Synthetisch: iets anders.');
    vul('Laatste dag om te reageren', '2026-11-30');
    klik('Om een reactie vragen');
    klik('Ja, vraag om een reactie');
    await uitkomstMetFocus('Druk de vraag hieronder af');

    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Brief afdrukken' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Brief openen' })).toBeDefined();
  });

  it('de reactie vastleggen: de dag, de manier en wat de inwoner zei', async () => {
    bff.routes[BESCHIKKING] = ok(reactieAfwachten);
    bff.routes[VASTLEGGEN] = () => {
      bff.routes[BESCHIKKING] = ok(reactieVastgelegd);
      return ok(reactieIsVastgelegd)();
    };
    await open();
    expect(screen.getByText(/^Houdt het besluit tegen: de inwoner kan nog reageren/)).toBeDefined();
    klik('Reactie vastleggen');
    expect(screen.getByText('Vul de dag in waarop de inwoner reageerde.')).toBeDefined();
    vul('Dag waarop de inwoner reageerde', '2026-11-23');
    klik('Reactie vastleggen');
    expect(screen.getByText('Kies hoe de inwoner reageerde.')).toBeDefined();
    kies('Per telefoon', /^Hoe reageerde de inwoner/);
    klik('Reactie vastleggen');
    expect(screen.getByText('Schrijf in het kort op wat de inwoner zei.')).toBeDefined();
    vul('Wat zei de inwoner?', 'Synthetisch: zij woont er niet meer.');
    klik('Reactie vastleggen');

    await uitkomstMetFocus('De reactie van de inwoner is vastgelegd.');
    expect(verzoekenNaar(VASTLEGGEN)[0]?.body).toEqual({
      vraag: 1,
      dag: '2026-11-23',
      weg: 'telefoon',
      inhoud: 'Synthetisch: zij woont er niet meer.',
    });
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
    expect(screen.getByText(/^23 november 2026, per telefoon: Synthetisch/)).toBeDefined();
    expect(screen.getByText('Opnieuw om een reactie vragen')).toBeDefined();
  });

  it.each([
    [422, 'reactie nog niet gevraagd', /Vraag de inwoner eerst om een reactie/],
    [422, 'reactie afwachten', /de inwoner kan nog reageren/],
  ])('aanbieden geweigerd (%i %s): de reden in gewone taal', async (status, reden, tekst) => {
    bff.routes[BESCHIKKING] = ok(eerstLatenReageren);
    bff.routes[AANBIEDEN] = weigert(status, reden);
    await open();
    klik('Aanbieden voor de toets');
    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
  });

  it('na het besluit: de reactie om te lezen, zonder formulier', async () => {
    bff.routes[BESCHIKKING] = ok(afwijzingBekendgemaakt);
    await open();
    expect(within(await kaart('Reactie van de inwoner')).getByText(/per telefoon: Synthetisch/)).toBeDefined();
    expect(within(await kaart('Wat de consulent invulde')).getByText(NETWERK)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Reactie vastleggen' })).toBeNull();
  });
});

describe('uitstel met instemming (R-089)', () => {
  const vulIn = (laatste = '2026-11-30') => {
    vul('Dag waarop de inwoner instemde', '2026-11-23');
    kies('Per e-mail', /^Hoe stemde de inwoner in/);
    vul('Eerste dag van het uitstel', '2026-11-24');
    vul('Laatste dag van het uitstel', laatste);
    klik('Uitstel vastleggen');
  };

  it('ook bij een toekenning: na een bevestiging de nieuwe uiterste datum', async () => {
    bff.routes[BESCHIKKING] = ok(wachtOpToets);
    bff.routes[UITSTEL] = ok(eenWeekUitstel);
    await open();
    vulIn();
    expect(screen.getByText(/Nu is de uiterste beslisdatum 1 december 2026; die schuift op/)).toBeDefined();
    expect(verzoekenNaar(UITSTEL)).toHaveLength(0);
    klik('Ja, leg het uitstel vast');

    await uitkomstMetFocus('De gemeente beslist nu uiterlijk op 8 december 2026.');
    expect(verzoekenNaar(UITSTEL)[0]?.body).toEqual({
      ingestemdOp: '2026-11-23',
      weg: 'e-mail',
      eersteDag: '2026-11-24',
      laatsteDag: '2026-11-30',
    });
  });

  it('het nieuwe einde is niet te bepalen: dat staat er', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[UITSTEL] = ok(uitstelZonderEinddatum);
    await open();
    vulIn();
    klik('Ja, leg het uitstel vast');
    await uitkomstMetFocus('is nog niet te bepalen');
  });

  it('leeg of geweigerd: de fout bij het veld', async () => {
    bff.routes[BESCHIKKING] = ok(conceptVolledig);
    bff.routes[UITSTEL] = weigert(422, 'laatste dag voor de eerste dag');
    await open();
    klik('Uitstel vastleggen');
    expect(screen.getByText('Vul de dag in waarop de inwoner instemde.')).toBeDefined();
    vulIn('2026-11-20');
    klik('Ja, leg het uitstel vast');
    expect(await screen.findByText('De laatste dag ligt vóór de eerste dag.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Laatste dag van het uitstel')));
  });

  it('eerder uitstel staat bij de aanvraag, met wanneer en hoe de inwoner instemde', async () => {
    bff.routes[BESCHIKKING] = ok(reactieVastgelegd);
    await open();
    expect(
      within(await kaart('Aanvraag')).getByText(
        '24 november 2026 tot en met 30 november 2026. De inwoner stemde in op 23 november 2026, per e-mail.',
      ),
    ).toBeDefined();
  });
});

describe('een afwijzing toetsen en vaststellen', () => {
  it('de toetser leest de gronden, wat er is gevraagd en de motivering, zonder aanbieder', async () => {
    bff.ingelogd(toetser);
    bff.routes['GET /api/besluiten/A-6'] = ok(afwijzingWachtOpToets);
    await open('/besluiten/A-6');

    const inhoud = await kaart('Wat de consulent invulde');
    for (const tekst of ['Afwijzen', NETWERK, WERKT_NIET_MEE, '27 oktober 2026, 3 november 2026', 'Nee'])
      expect(within(inhoud).getByText(tekst)).toBeDefined();
    expect(within(inhoud).queryByText('Ingangsdatum')).toBeNull();
    expect(within(await kaart('Aanvraag')).queryByText('Aanbieder')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Reactie van de inwoner' })).toBeNull();
  });

  it('de besluitvormer leest ook wat de inwoner antwoordde', async () => {
    bff.ingelogd(besluitvormer);
    bff.routes['GET /api/besluiten/A-6'] = ok(afwijzingMetReactie);
    await open('/besluiten/A-6');
    const reactie = await kaart('Reactie van de inwoner');
    expect(within(reactie).getByText(/^Synthetisch: u vertelde dat u alleen woont/)).toBeDefined();
    expect(within(reactie).getByText(/^23 november 2026, per telefoon/)).toBeDefined();
  });
});
