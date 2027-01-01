import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import { aanvulbrief } from './voorbeelden/aanvulbrief';
import { aanvullingMetBericht, aanvullingMetBrief } from './voorbeelden/aanvulling-gevraagd';
import {
  aanvullingAfwachten,
  aanvullingAfwachtenPerPost,
  aanvullingCompleet,
  aanvullingDeelsOntvangen,
  aanvullingNaHetAanbieden,
  aanvullingNietOpTijd,
  conceptVolledig,
  nietBehandelen,
  nietBehandelenBekendgemaakt,
  vastgesteldTeVersturen,
  wachtOpToets,
  zonderConcept,
} from './voorbeelden/beschikking';
import { nietBehandelenBrief } from './voorbeelden/beschikking-brief';
import { besluitWachtOpToets, nietBehandelenWachtOpVaststellen } from './voorbeelden/besluit';
import { besluitvormer, teamleider, toetser } from './voorbeelden/ik';
import { eersteStukVastgelegd, laatsteStukVastgelegd } from './voorbeelden/stuk-vastgelegd';
import { werkvoorraadStaatStil } from './voorbeelden/werkvoorraad';
import { wmoWachtOpStukken } from './voorbeelden/zaken-in-stap';

// De inwoner om een aanvulling vragen en de aanvraag niet behandelen (R-090; ADR-0055), op de schermen van de consulent, de toetser en de besluitvormer.

const bff = gebruikNepBff();
const BESCHIKKING = 'GET /api/meldingen/M-6/beschikking';
const OPSLAAN = 'PUT /api/meldingen/M-6/beschikking/concept';
const VRAGEN = 'POST /api/meldingen/M-6/beschikking/aanvulverzoek';
const BRIEF = 'POST /api/meldingen/M-6/beschikking/aanvulverzoek/brief';
const VASTLEGGEN = 'POST /api/meldingen/M-6/beschikking/aanvulling';

async function open(pad = '/meldingen/M-6/besluit'): Promise<void> {
  window.history.replaceState({}, '', pad);
  render(<App />);
  await screen.findByRole('region', { name: 'Aanvraag' });
}

const verzoekenNaar = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
/** Bij Uitstel staan dezelfde manieren. */
const kiesWeg = (naam: string) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: /^Hoe kwam het binnen/ })).getByRole('radio', { name: naam }),
  );
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert = (status: number, reden: string) => () => ({ status, lichaam: { message: 'een zin', reden } });

const KAART = 'Aanvulling van de aanvraag';
const STUK = 'Wat ontbreekt er?';
const UITERLIJK = 'Laatste dag om aan te vullen';
const DAG = 'Dag waarop het binnenkwam';

beforeEach(() => bff.ingelogd());

describe('om een aanvulling vragen (R-090)', () => {
  const stelDeVraag = (...stukken: string[]) => {
    vul(STUK, stukken[0] ?? '');
    stukken.slice(1).forEach((stuk, i) => {
      klik('Nog iets toevoegen');
      vul(`Wat ontbreekt er nog meer? (${i + 2})`, stuk);
    });
    vul(UITERLIJK, '2026-11-26');
    klik('Om een aanvulling vragen');
  };

  it('twee dingen tegelijk: eerst een bevestiging, dan het bericht en de stand opnieuw', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESCHIKKING] = ok(aanvullingAfwachten);
      return ok(aanvullingMetBericht)();
    };
    await open();
    expect(screen.queryByRole('region', { name: KAART })).toBeNull();
    stelDeVraag(' Synthetisch: een offerte ', 'Synthetisch: toestemming');
    expect(screen.getByText(/^Je vraagt om 2 dingen\..*De vraag komt als bericht in Mijn Wmo\./)).toBeDefined();
    expect(verzoekenNaar(VRAGEN)).toHaveLength(0);
    klik('Ja, vraag om een aanvulling');

    await uitkomstMetFocus(
      'De inwoner kan de aanvraag aanvullen tot en met 26 november 2026. De vraag staat als bericht',
    );
    expect(verzoekenNaar(VRAGEN)[0]?.body).toEqual({
      stukken: ['Synthetisch: een offerte', 'Synthetisch: toestemming'],
      uiterlijk: '2026-11-26',
    });
    expect((await kaart('Eerst nodig')).textContent).toContain('wacht op een aanvulling');
    expect((await kaart(KAART)).textContent).toContain('Zolang staat de beslistermijn stil.');
    expect((await kaart('Aanvraag')).textContent).toContain('nog niet bekend');
    // Het kan één keer per aanvraag.
    expect(screen.queryByLabelText(STUK)).toBeNull();
  });

  it('laat de nieuwe stand op zich wachten, dan blijft het scherm staan (LES-0041)', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[VRAGEN] = ok(aanvullingMetBericht);
    await open();
    const wachtend: (() => void)[] = [];
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === undefined) await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    stelDeVraag('Synthetisch: een offerte');
    klik('Ja, vraag om een aanvulling');

    await waitFor(() => expect(wachtend.length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByText(/^Je vraagt om één ding/)).toBeNull());
    expect(screen.getByRole('region', { name: 'Aanvraag' })).toBeDefined();

    bff.routes[BESCHIKKING] = ok(aanvullingAfwachten);
    for (const los of wachtend) los();
    await uitkomstMetFocus('De inwoner kan de aanvraag aanvullen tot en met 26 november 2026.');
  });

  it('zonder stuk of zonder dag: de fout bij het veld, met de focus erop, en geen verzoek', async () => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    await open();
    klik('Om een aanvulling vragen');
    expect(screen.getByText('Schrijf op wat er ontbreekt.')).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(STUK)));
    vul(STUK, 'Synthetisch: een offerte');
    klik('Om een aanvulling vragen');
    expect(screen.getByText('Vul de laatste dag in om aan te vullen.')).toBeDefined();
    expect(screen.queryByText('Schrijf op wat er ontbreekt.')).toBeNull();
    expect(verzoekenNaar(VRAGEN)).toHaveLength(0);
  });

  it.each([
    ['stuk dubbel', 'Wat ontbreekt er nog meer? (2)', /^Hier staat twee keer hetzelfde/],
    ['uiterste dag te ver weg', UITERLIJK, /^Kies een dag binnen acht weken/],
  ])('de API weigert (%s): de fout bij dat veld, en wat er staat blijft staan', async (reden, veld, tekst) => {
    bff.routes[BESCHIKKING] = ok(zonderConcept);
    bff.routes[VRAGEN] = weigert(422, reden);
    await open();
    stelDeVraag('Synthetisch: een offerte', 'synthetisch: een offerte');
    klik('Ja, vraag om een aanvulling');
    expect(await screen.findByText(tekst)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(veld)));
    expect((screen.getByLabelText(STUK) as HTMLInputElement).value).toContain('offerte');
  });

  it('per post: de vraag om af te drukken, pas na een klik', async () => {
    bff.routes[BESCHIKKING] = ok({ ...zonderConcept, kanaal: 'post' });
    bff.routes[VRAGEN] = () => {
      bff.routes[BESCHIKKING] = ok(aanvullingAfwachtenPerPost);
      return ok(aanvullingMetBrief)();
    };
    bff.routes[BRIEF] = ok(aanvulbrief);
    await open();
    stelDeVraag('Synthetisch: een offerte');
    expect(screen.getByText(/^Je vraagt om één ding\..*per post: je drukt de brief daarna af/)).toBeDefined();
    klik('Ja, vraag om een aanvulling');
    await uitkomstMetFocus('Druk de vraag hieronder af');
    expect(verzoekenNaar(BRIEF)).toHaveLength(0);
    klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Wij hebben nog iets van u nodig' });
    for (const deel of [
      aanvulbrief.aanleiding,
      ...aanvulbrief.stukken,
      aanvulbrief.hoe,
      aanvulbrief.termijn,
      aanvulbrief.gevolg,
      'Het gaat om uw aanvraag van 17 november 2026 voor hulp bij het huishouden.',
    ])
      expect(brief.textContent).toContain(deel);
  });

  it('het besluit ligt bij de toetser: dan vraagt de consulent niets meer', async () => {
    bff.routes[BESCHIKKING] = ok(wachtOpToets);
    await open();
    expect(screen.queryByLabelText(STUK)).toBeNull();
  });
});

describe('vastleggen wat er binnenkwam (R-090)', () => {
  it('een van de twee: kiezen wat, de dag en de manier; daarna ontbreekt er nog iets', async () => {
    bff.routes[BESCHIKKING] = ok(aanvullingAfwachten);
    bff.routes[VASTLEGGEN] = () => {
      bff.routes[BESCHIKKING] = ok(aanvullingDeelsOntvangen);
      return ok(eersteStukVastgelegd)();
    };
    await open();
    klik('Aanvulling vastleggen');
    expect(screen.getByText('Kies wat er binnenkwam.')).toBeDefined();
    kies('Synthetisch: een offerte voor de traplift');
    vul(DAG, '2026-11-23');
    klik('Aanvulling vastleggen');
    expect(screen.getByText('Kies hoe het binnenkwam.')).toBeDefined();
    kiesWeg('Per brief');
    klik('Aanvulling vastleggen');
    expect(
      screen.getByText(/kwam binnen op 23 november 2026, per brief\. Dit kan niet worden teruggedraaid/),
    ).toBeDefined();
    expect(verzoekenNaar(VASTLEGGEN)).toHaveLength(0);
    klik('Ja, leg dit vast');

    await uitkomstMetFocus('Vastgelegd wat er op 23 november 2026 binnenkwam. Er ontbreekt nog iets.');
    expect(verzoekenNaar(VASTLEGGEN)[0]?.body).toEqual({ stuk: 1, dag: '2026-11-23', weg: 'brief' });
    const regels = await kaart(KAART);
    expect(regels.textContent).toContain('ontvangen op 23 november 2026, per brief');
    expect(regels.textContent).toContain('nog niet ontvangen');
  });

  it('het laatste: geen keuze meer, en de nieuwe uiterste datum', async () => {
    bff.routes[BESCHIKKING] = ok(aanvullingDeelsOntvangen);
    bff.routes[VASTLEGGEN] = () => {
      bff.routes[BESCHIKKING] = ok(aanvullingCompleet);
      return ok(laatsteStukVastgelegd)();
    };
    await open();
    expect(screen.queryByRole('group', { name: /^Wat kwam er binnen/ })).toBeNull();
    vul(DAG, '2026-11-25');
    kiesWeg('Per e-mail');
    klik('Aanvulling vastleggen');
    expect(screen.getByText(/Daarna is de aanvraag aangevuld\./)).toBeDefined();
    klik('Ja, leg dit vast');

    await uitkomstMetFocus('De aanvraag is nu aangevuld.');
    expect(verzoekenNaar(VASTLEGGEN)[0]?.body).toEqual({ stuk: 2, dag: '2026-11-25', weg: 'e-mail' });
    expect((await kaart('Aanvraag')).textContent).toContain('7 december 2026');
    expect(screen.queryByRole('button', { name: 'Aanvulling vastleggen' })).toBeNull();
  });

  it('een dag van voor de vraag: de fout bij de dag', async () => {
    bff.routes[BESCHIKKING] = ok(aanvullingDeelsOntvangen);
    bff.routes[VASTLEGGEN] = weigert(422, 'dag van ontvangen voor de vraag');
    await open();
    vul(DAG, '2026-11-18');
    kiesWeg('Aan de balie');
    klik('Aanvulling vastleggen');
    klik('Ja, leg dit vast');
    expect(await screen.findByText(/^Op die dag had de inwoner de vraag nog niet/)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
  });

  it('er lag al een aanbieding: de consulent controleert het concept en biedt het opnieuw aan', async () => {
    bff.routes[BESCHIKKING] = ok(aanvullingNaHetAanbieden);
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('Na het aanbieden kwam er een aanvulling');
    expect(screen.getByRole('button', { name: 'Aanbieden voor de toets' })).toBeDefined();
  });
});

describe('de aanvraag niet behandelen (R-090)', () => {
  const keuzes = () =>
    within(screen.getByRole('group', { name: /^Wat besluit de gemeente/ }))
      .getAllByRole<HTMLInputElement>('radio')
      .map((r) => r.value);

  it.each([
    ['zonder vraag om een aanvulling', zonderConcept],
    ['zolang de inwoner nog kan aanvullen', aanvullingAfwachten],
    ['als alles er is', aanvullingCompleet],
  ])('%s is de keuze er niet', async (_, beschikking) => {
    bff.routes[BESCHIKKING] = ok(beschikking);
    await open();
    expect(keuzes()).toEqual(['toekenning', 'afwijzing']);
  });

  it('niet op tijd: de keuze met de laatste dag, alleen een motivering, en opslaan', async () => {
    bff.routes[BESCHIKKING] = ok(aanvullingNietOpTijd);
    bff.routes[OPSLAAN] = ok(nietBehandelen);
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('moet uiterlijk op 24 december 2026 bekend zijn');
    expect(keuzes()).toEqual(['toekenning', 'afwijzing', 'niet behandelen']);
    kies('Niet behandelen');
    for (const label of ['Ingangsdatum', 'Einddatum', 'Omvang: volume'])
      expect(screen.queryByLabelText(label)).toBeNull();
    expect(screen.queryByRole('group', { name: /^Waarom wijst de gemeente af/ })).toBeNull();
    expect(screen.getByText(/In het besluit zet het systeem wat er ontbreekt/)).toBeDefined();
    vul('Motivering', 'Synthetische motivering.');
    klik('Concept opslaan');

    await uitkomstMetFocus('Het concept is opgeslagen.');
    expect(verzoekenNaar(OPSLAAN)[0]?.body).toEqual({
      conceptversie: null,
      uitkomst: 'niet behandelen',
      motivering: 'Synthetische motivering.',
    });
  });

  it('kan het niet meer, dan staat dat bij de keuze', async () => {
    bff.routes[BESCHIKKING] = ok(nietBehandelen);
    bff.routes[OPSLAAN] = weigert(422, 'niet behandelen past niet');
    await open();
    klik('Concept opslaan');
    const vraag = screen.getByRole('group', { name: /^Wat besluit de gemeente/ });
    expect(await within(vraag).findByText(/kan alleen als de gemeente om een aanvulling vroeg/)).toBeDefined();
  });

  it('bekendgemaakt: wat er ontbrak, zonder toewijzing en zonder formulier', async () => {
    bff.routes[BESCHIKKING] = ok(nietBehandelenBekendgemaakt);
    await open();
    expect((await kaart('Wat de consulent invulde')).textContent).toContain('Niet behandelen');
    expect((await kaart(KAART)).textContent).toContain(
      'Synthetisch: toestemming van uw verhuurder: nog niet ontvangen',
    );
    expect(screen.queryByRole('button', { name: 'Aanvulling vastleggen' })).toBeNull();
    expect(screen.queryByText(/nog geen toewijzing|naar de aanbieder/)).toBeNull();
  });

  it('de brief met het besluit: wat er ontbreekt en dat een nieuwe aanvraag kan', async () => {
    bff.routes[BESCHIKKING] = ok({
      ...vastgesteldTeVersturen,
      aanbod: null,
      aanvulling: nietBehandelen.aanvulling,
      vast: nietBehandelen.vast,
      concept: nietBehandelen.concept,
    });
    bff.routes['POST /api/meldingen/M-6/beschikking/brief'] = ok(nietBehandelenBrief);
    await open();
    expect(await screen.findByText('Verstuur deze brief uiterlijk op 24 december 2026.')).toBeDefined();
    klik('Brief openen');
    const brief = await screen.findByRole('article');
    for (const deel of [
      nietBehandelenBrief.besluit,
      'Synthetisch: toestemming van uw verhuurder',
      '26 november 2026',
      'U kunt opnieuw een aanvraag doen.',
    ])
      expect(brief.textContent).toContain(deel);
    for (const weg of ['Ingangsdatum', 'Omvang']) expect(brief.textContent).not.toContain(weg);
  });
});

describe('toetsen en vaststellen (R-090)', () => {
  const BESLUIT = 'GET /api/besluiten/A-6';

  it('de besluitvormer leest wat er ontbreekt, en tot wanneer het besluit bekend kan worden', async () => {
    bff.ingelogd(besluitvormer);
    bff.routes[BESLUIT] = ok(nietBehandelenWachtOpVaststellen);
    bff.routes['POST /api/besluiten/A-6/vaststellen'] = weigert(409, 'niet behandelen kan niet meer');
    await open('/besluiten/A-6');
    expect((await kaart('Wat de consulent invulde')).textContent).toContain('Niet behandelen');
    const aanvulling = await kaart(KAART);
    expect(aanvulling.textContent).toContain('Synthetisch: toestemming van uw verhuurder: nog niet ontvangen');
    expect(aanvulling.textContent).toContain('moet uiterlijk op 24 december 2026 bekend zijn');
    klik('Vaststellen en bekendmaken');
    klik('Ja, vaststellen en bekendmaken');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De aanvraag niet behandelen kan niet meer: .*De conceptbeschikking is niet vastgesteld\./,
    );
  });

  it('de toetser: kwam er na het aanbieden iets binnen, dan gaat het eerst terug naar de consulent', async () => {
    bff.ingelogd(toetser);
    bff.routes[BESLUIT] = ok({ ...besluitWachtOpToets, aanvulling: aanvullingDeelsOntvangen.aanvulling });
    bff.routes['POST /api/besluiten/A-6/goedkeuren'] = weigert(409, 'aanvulling ontvangen');
    await open('/besluiten/A-6');
    expect((await kaart(KAART)).textContent).not.toContain('bekend zijn');
    klik('Goedkeuren');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^Na het aanbieden kwam er een aanvulling.*niet goedgekeurd\./,
    );
  });
});

describe('zolang de termijn stilstaat, in de lijsten', () => {
  it('de werkvoorraad: geen datum maar waarop het wacht', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadStaatStil);
    window.history.replaceState({}, '', '/');
    render(<App />);
    expect(await screen.findByText('beslistermijn: staat stil, wacht op stukken')).toBeDefined();
    expect(screen.getByText('nog niet bekend')).toBeDefined();
  });

  it('de zaken in een stap: een termijn die al voorbij was, staat niet stil', async () => {
    bff.ingelogd(teamleider);
    bff.routes['GET /api/teams/noord/stappen/stukken'] = ok(wmoWachtOpStukken);
    window.history.replaceState({}, '', '/team/waar-ligt-het-werk/noord/stukken');
    render(<App />);
    const rijen = (await screen.findAllByRole('row')).slice(1).map((r) => r.textContent);
    expect(rijen[0]).toMatch(/verstreken.*16 november 2026/);
    expect(rijen[1]).toMatch(/staat stil, wacht op stukken.*nog niet bekend/);
  });
});

it('een concept dat toekent: het formulier om een aanvulling te vragen staat er, onder Minder vaak nodig', async () => {
  bff.routes[BESCHIKKING] = ok(conceptVolledig);
  await open();
  expect(screen.getByLabelText(STUK).closest('details, section')).not.toBeNull();
});
