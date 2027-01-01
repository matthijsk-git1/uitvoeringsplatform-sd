import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import {
  aanvraagIngetrokken,
  aanvullingGevraagd,
  afwijzing,
  beschikking,
  bijstandsaanvullingGevraagd,
  bijstandsbesluit,
  bijstandsontvangstbevestiging,
  jeugdaanvraagIngetrokken,
  jeugdaanvullingGevraagd,
  jeugdafwijzing,
  jeugdbesluit,
  jeugdhulpNietBehandeld,
  jeugdontvangstbevestiging,
  jeugdreactieGevraagd,
  nietBehandeld,
  ontvangstbevestigingAanvraag,
  reactieGevraagd,
  verslagVersie1,
  verslagVersie1Vervangen,
  verslagVersie2,
} from './voorbeelden/bericht';
import { bijstandAangevraagd } from './voorbeelden/bijstand-aangevraagd';
import {
  berichtenMetAanvraag,
  berichtenMetAanvulvraag,
  berichtenMetAanvulvraagJeugd,
  berichtenMetBeschikking,
  berichtenMetIntrekking,
  berichtenMetReactievraag,
  berichtenMetReactievraagJeugd,
  berichtenVanDrieDomeinen,
  berichtenVanTweeDomeinen,
} from './voorbeelden/berichten';

// De berichten (`/berichten`, `/berichten/:id`) en de keuze voor de kennisgeving per e-mail.

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('berichten: de ontvangstbevestiging als bericht, en het bericht zelf met de datums (R-021, GC-051)', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        {
          domein: 'wmo',
          id: 'B-M-1',
          melding: 'M-1',
          soort: 'ontvangstbevestiging',
          toegankelijkOp: '2026-11-20T13:00:00.000Z',
        },
      ],
    });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Ontvangstbevestiging van 20 november 2026' });
    expect(link.getAttribute('href')).toBe('/berichten/B-M-1');
    cleanup();

    window.history.replaceState({}, '', '/berichten/B-M-1');
    bff.routes['GET /api/portaal/berichten/B-M-1'] = () => ({
      status: 200,
      lichaam: {
        domein: 'wmo',
        id: 'B-M-1',
        melding: 'M-1',
        soort: 'ontvangstbevestiging',
        toegankelijkOp: '2026-11-20T13:00:00.000Z',
        inhoud: {
          meldingsdatum: '2026-11-20',
          onderzoek: { einddatum: '2027-01-04', uitleg: 'Onderzoek uitleg.' },
          persoonlijkPlan: { totEnMet: '2026-11-27', uitleg: 'Plan uitleg.' },
          cliëntondersteuning: { uitleg: 'Ondersteuning uitleg.' },
        },
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw melding is ontvangen' })).toBeTruthy();
    expect(screen.getByText('4 januari 2027')).toBeTruthy();
    expect(screen.getByText('27 november 2026')).toBeTruthy();
  });

  it('nog geen zaak (404): de uitleg dat het adres bij de eerste melding of aanvraag komt, geen foutmelding (AUD-046)', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    const uitleg = await screen.findByText(/Bij uw eerste melding of aanvraag vragen wij uw e-mailadres/);
    expect(uitleg.textContent).toContain('Daarna kunt u het hier wijzigen');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('kennisgeving per e-mail: opslaan met de CSRF-header; aanmelden zonder geldig adres geeft een foutmelding', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    let antwoord = { status: 422 } as { status: number; lichaam?: unknown };
    bff.routes['PUT /api/portaal/kennisgeving'] = () => antwoord;
    render(<App />);
    await screen.findByText('Er zijn nog geen berichten.');

    fireEvent.click(await screen.findByRole('button', { name: 'Opslaan' }));
    expect(await screen.findByText('Vul een geldig e-mailadres in, of vink de e-mail uit.')).toBeTruthy();

    antwoord = {
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    };
    fireEvent.change(screen.getByLabelText('Uw e-mailadres'), { target: { value: 'kees.dehoop@example.org' } });
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw voorkeur is opgeslagen.');
    const put = bff.verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(put?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });

  // KG9 (ADR-0031, aanvulling 2026-11-14): na een herstel een bericht en een melding bij de voorkeur.
  it('na een herstel: het bericht in de lijst en het bericht zelf, zonder melding', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        {
          domein: 'wmo',
          id: 'B-HERSTEL-1',
          melding: null,
          soort: 'voorkeur opnieuw instellen',
          toegankelijkOp: '2026-11-14T10:00:00.000Z',
        },
      ],
    });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: true },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Uw keuze voor e-mail van 14 november 2026' });
    expect(link.getAttribute('href')).toBe('/berichten/B-HERSTEL-1');
    cleanup();

    const tekst =
      'We hebben een back-up teruggezet. Uw keuze voor e-mail is daardoor misschien niet meer juist. ' +
      'Stel die opnieuw in onder Berichten, bij "E-mail als er een bericht klaarstaat". ' +
      'Tot u dat doet, sturen we u geen e-mail als er een nieuw bericht voor u klaarstaat.';
    window.history.replaceState({}, '', '/berichten/B-HERSTEL-1');
    bff.routes['GET /api/portaal/berichten/B-HERSTEL-1'] = () => ({
      status: 200,
      lichaam: {
        domein: 'wmo',
        id: 'B-HERSTEL-1',
        melding: null,
        soort: 'voorkeur opnieuw instellen',
        toegankelijkOp: '2026-11-14T10:00:00.000Z',
        inhoud: { tekst },
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Stel uw keuze voor e-mail opnieuw in' })).toBeTruthy();
    expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Bekijk uw melding' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Naar uw keuze voor e-mail' }).getAttribute('href')).toBe(
      '/berichten#kennisgeving',
    );
  });

  it('na een herstel: een melding bij de keuze voor e-mail, tot die is opgeslagen', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: [] });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: true },
    });
    bff.routes['PUT /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: 'kees.dehoop@example.org', wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    expect(await screen.findByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw voorkeur is opgeslagen.');
    expect(screen.queryByText(/Kijk uw keuze hieronder na en kies Opslaan/)).toBeNull();
    const put = bff.verzoeken.filter((v) => v.methode === 'PUT').at(-1);
    expect(JSON.parse(put?.lichaam ?? '')).toEqual({ adres: 'kees.dehoop@example.org', wilKennisgeving: true });
  });
});

describe('het bericht bij het verslag (R-014, R-021; V-KG5, V-KG6)', () => {
  beforeEach(() => bff.ingelogd());

  it('in de lijst als verslag van het onderzoek, met de dag', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({
      status: 200,
      lichaam: [
        {
          domein: 'wmo',
          id: verslagVersie1.id,
          melding: verslagVersie1.melding,
          soort: 'verslag',
          toegankelijkOp: verslagVersie1.toegankelijkOp,
        },
      ],
    });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Verslag van het onderzoek van 3 november 2026' });
    expect(link.getAttribute('href')).toBe(`/berichten/${verslagVersie1.id}`);
  });

  it('versie 1: de kop, versie en dag, en de link naar het verslag; geen onderwerpen', async () => {
    window.history.replaceState({}, '', `/berichten/${verslagVersie1.id}`);
    bff.routes[`GET /api/portaal/berichten/${verslagVersie1.id}`] = () => ({ status: 200, lichaam: verslagVersie1 });
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Het verslag van het onderzoek staat klaar' }),
    ).toBeTruthy();
    expect(screen.getByText('Versie 1, gedeeld op 3 november 2026.')).toBeTruthy();
    expect(screen.queryByText(/nieuwere versie/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Bekijk het verslag' }).getAttribute('href')).toBe(
      `/meldingen/${verslagVersie1.melding}/verslag`,
    );
  });

  it('V-KG6: het bericht over versie 1 zegt dat er een nieuwere versie is; de link gaat naar het verslag', async () => {
    window.history.replaceState({}, '', `/berichten/${verslagVersie1Vervangen.id}`);
    bff.routes[`GET /api/portaal/berichten/${verslagVersie1Vervangen.id}`] = () => ({
      status: 200,
      lichaam: verslagVersie1Vervangen,
    });
    render(<App />);

    expect(
      await screen.findByText('Er is intussen een nieuwere versie van het verslag. U ziet altijd de laatste versie.'),
    ).toBeTruthy();
    expect(screen.getByText('Versie 1, gedeeld op 3 november 2026.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk het verslag' })).toBeTruthy();
  });

  it('V-KG6: het bericht bij versie 2 noemt een nieuwe versie die de vorige vervangt', async () => {
    window.history.replaceState({}, '', `/berichten/${verslagVersie2.id}`);
    bff.routes[`GET /api/portaal/berichten/${verslagVersie2.id}`] = () => ({ status: 200, lichaam: verslagVersie2 });
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Er is een nieuwe versie van het verslag' }),
    ).toBeTruthy();
    expect(screen.getByText('Versie 2, gedeeld op 10 november 2026. Deze versie vervangt de vorige.')).toBeTruthy();
  });
});

describe('de ontvangstbevestiging van de aanvraag (R-025, R-021)', () => {
  beforeEach(() => bff.ingelogd());

  it('in de lijst, met de dag', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenMetAanvraag });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Ontvangstbevestiging van uw aanvraag van 17 november 2026' });
    expect(link.getAttribute('href')).toBe(`/berichten/${ontvangstbevestigingAanvraag.id}`);
  });

  it('het bericht: wat is aangevraagd, de aanvraagdatum, de uiterste beslisdatum en de link naar de melding', async () => {
    window.history.replaceState({}, '', `/berichten/${ontvangstbevestigingAanvraag.id}`);
    bff.routes[`GET /api/portaal/berichten/${ontvangstbevestigingAanvraag.id}`] = () => ({
      status: 200,
      lichaam: ontvangstbevestigingAanvraag,
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' })).toBeTruthy();
    expect(screen.getByText('hulp bij het huishouden')).toBeTruthy();
    expect(screen.getByText('17 november 2026')).toBeTruthy();
    expect(screen.getByText('1 december 2026')).toBeTruthy();
    expect(screen.getByText(ontvangstbevestigingAanvraag.inhoud.beslistermijn.uitleg)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe(
      `/meldingen/${ontvangstbevestigingAanvraag.melding}`,
    );
  });
});

describe('de beschikking als bericht (R-030, R-021; GC-155, GC-156)', () => {
  beforeEach(() => bff.ingelogd());

  it('in de lijst, met de dag', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenMetBeschikking });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Besluit op uw aanvraag van 24 november 2026' });
    expect(link.getAttribute('href')).toBe(`/berichten/${beschikking.id}`);
  });

  it('opmaak of script in de motivering staat er als gewone tekst (dreigingsmodel besluit.md, BS-T7)', async () => {
    const motivering = 'Zie <b>het verslag</b><img src=x onerror="document.title=1"><script>document.title=2</script>';
    window.history.replaceState({}, '', `/berichten/${beschikking.id}`);
    bff.routes[`GET /api/portaal/berichten/${beschikking.id}`] = () => ({
      status: 200,
      lichaam: { ...beschikking, inhoud: { ...beschikking.inhoud, motivering } },
    });
    const { container } = render(<App />);

    expect(await screen.findByText(motivering)).toBeTruthy();
    expect(container.querySelector('b, img, script')).toBeNull();
  });

  it('het bericht: het besluit, de motivering, de rechtsmiddelen met de laatste dag, namens wie en de dagtekening', async () => {
    window.history.replaceState({}, '', `/berichten/${beschikking.id}`);
    bff.routes[`GET /api/portaal/berichten/${beschikking.id}`] = () => ({ status: 200, lichaam: beschikking });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Besluit op uw aanvraag' })).toBeTruthy();
    expect(screen.getByText(beschikking.inhoud.besluit)).toBeTruthy();
    expect(screen.getByText('24 november 2026')).toBeTruthy();
    expect(screen.getByText('17 november 2026')).toBeTruthy();
    expect(screen.getByText('hulp bij het huishouden, in natura')).toBeTruthy();
    expect(screen.getByText('3 uur per week')).toBeTruthy();
    expect(screen.getByText(beschikking.inhoud.motivering)).toBeTruthy();
    expect(screen.getByText(beschikking.inhoud.rechtsmiddelen)).toBeTruthy();
    expect(screen.getByText('Bezwaar maken kan tot en met 5 januari 2027.')).toBeTruthy();
    expect(
      screen.getByText(
        'Dit besluit is genomen namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo (Mandaatbesluit Vlietdorp 2026 (synthetisch)).',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe(
      `/meldingen/${beschikking.melding}`,
    );
  });
});

describe('berichten van Jeugd in dezelfde lijst (R-037 en R-043 van jeugd; ADR-0031, aanvulling 2026-12-22)', () => {
  beforeEach(() => bff.ingelogd());

  async function open(bericht: { id: string }) {
    window.history.replaceState({}, '', `/berichten/${bericht.id}`);
    bff.routes[`GET /api/portaal/berichten/${bericht.id}`] = () => ({ status: 200, lichaam: bericht });
    render(<App />);
  }

  it('beide domeinen door elkaar, in de volgorde van de API; de lijst zegt niet over welk kind het gaat', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenVanTweeDomeinen });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    await screen.findByRole('link', { name: 'Besluit op uw aanvraag voor jeugdhulp van 14 december 2026' });
    const links = screen.getAllByRole('link').map((l) => [l.textContent, l.getAttribute('href')]);
    expect(links.filter(([, href]) => href?.startsWith('/berichten/'))).toEqual([
      ['Besluit op uw aanvraag voor jeugdhulp van 14 december 2026', '/berichten/JB-2'],
      ['Ontvangstbevestiging van uw aanvraag voor jeugdhulp van 16 november 2026', '/berichten/JB-1'],
      ['Ontvangstbevestiging van 20 oktober 2026', '/berichten/B-M-1'],
    ]);
    expect(document.body.textContent).not.toContain('Kyona');
  });

  it('de ontvangstbevestiging: de datums, wat er nu gebeurt en waar de ouder terecht kan', async () => {
    await open(jeugdontvangstbevestiging);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is ontvangen' }),
    ).toBeTruthy();
    expect(screen.getByText('11 januari 2027')).toBeTruthy();
    for (const titel of ['Wat gebeurt er nu?', 'Kan de hulp niet wachten?', 'Vertrouwenspersoon']) {
      expect(screen.getByRole('heading', { name: titel })).toBeTruthy();
    }
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe('/jeugd/aanvragen/JA-1');
  });

  it('het besluit: voor wie, wat, door wie, waarom, en hoe en tot wanneer bezwaar kan (R-043)', async () => {
    await open(jeugdbesluit);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Besluit op uw aanvraag voor jeugdhulp' }),
    ).toBeTruthy();
    for (const tekst of [
      'Kyona Synthetisch',
      'ambulante jeugdhulp, in natura',
      'Jeugdhulp De Linde (synthetisch)',
      '2 uur per week',
      'Synthetische motivering: uit het onderzoek volgt dat ambulante hulp nodig is.',
      'Dit besluit is genomen op grond van: Jeugdwet, art. 2.3.',
      'Bezwaar maken kan tot en met 25 januari 2027.',
    ]) {
      expect(screen.getByText(tekst)).toBeTruthy();
    }
    expect(screen.queryByRole('link', { name: 'Bekijk uw melding' })).toBeNull();
  });

  it('de bevestiging van een intrekking: voor wie, wat, wanneer en hoe, en geen bezwaar (R-049, GC-204)', async () => {
    await open(jeugdaanvraagIngetrokken);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag voor jeugdhulp is ingetrokken' }),
    ).toBeTruthy();
    const waarde = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent;
    expect(waarde('Voor')).toBe('Kyona Synthetisch');
    expect(waarde('Aangevraagd')).toBe('ambulante jeugdhulp');
    expect(waarde('Ingetrokken op')).toBe('27 november 2026');
    expect(waarde('Hoe u dat liet weten')).toBe('Per telefoon');
    expect(screen.getByText(/dan kunt u opnieuw een aanvraag doen\.$/)).toBeTruthy();
    expect(screen.queryByText(/bezwaar/i)).toBeNull();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe('/jeugd/aanvragen/JA-1');
  });
});

describe('de bevestiging dat de aanvraag is ingetrokken (R-048, GC-203)', () => {
  beforeEach(() => bff.ingelogd());

  it('in de lijst, met de dag', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenMetIntrekking });
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: true, opnieuwInstellen: false },
    });
    render(<App />);

    const link = await screen.findByRole('link', {
      name: 'Bevestiging: uw aanvraag is ingetrokken van 23 november 2026',
    });
    expect(link.getAttribute('href')).toBe(`/berichten/${aanvraagIngetrokken.id}`);
  });

  it('het bericht: wat, wanneer en hoe, dat er geen besluit komt, en wat te doen als het niet klopt', async () => {
    window.history.replaceState({}, '', `/berichten/${aanvraagIngetrokken.id}`);
    bff.routes[`GET /api/portaal/berichten/${aanvraagIngetrokken.id}`] = () => ({
      status: 200,
      lichaam: aanvraagIngetrokken,
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ingetrokken' })).toBeTruthy();
    const waarde = (naam: string) => screen.getByText(naam).nextElementSibling?.textContent;
    expect(waarde('Aangevraagd')).toBe('hulp bij het huishouden');
    expect(waarde('Aanvraagdatum')).toBe('17 november 2026');
    expect(waarde('Ingetrokken op')).toBe('20 november 2026');
    expect(waarde('Hoe u dat liet weten')).toBe('Per telefoon');
    expect(screen.getByText(aanvraagIngetrokken.inhoud.gevolg)).toBeTruthy();
    expect(screen.getByText(aanvraagIngetrokken.inhoud.daarna)).toBeTruthy();
    expect(screen.queryByText(/bezwaar/i)).toBeNull();
  });
});

describe('berichten van Inkomen in dezelfde lijst (R-060 van inkomen)', () => {
  beforeEach(() => bff.ingelogd());

  it('in de lijst: wat het is, zonder een bedrag', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenVanDrieDomeinen });
    render(<App />);

    const link = await screen.findByRole('link', {
      name: 'Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand van 8 februari 2027',
    });
    expect(link.getAttribute('href')).toBe('/berichten/IB-1');
    // Of het een toekenning of een afwijzing is, staat pas in het bericht.
    const besluit = screen.getByRole('link', { name: /^Besluit over uw bijzondere bijstand/ });
    expect(besluit.textContent).not.toMatch(/€|toe|afgewezen/);
  });

  it('het besluit (R-068): wat, waarom, hoe er is gerekend, en tot wanneer bezwaar kan', async () => {
    window.history.replaceState({}, '', '/berichten/IB-3');
    bff.routes['GET /api/portaal/berichten/IB-3'] = () => ({ status: 200, lichaam: bijstandsbesluit });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Besluit over uw bijzondere bijstand' })).toBeTruthy();
    expect(screen.getByText(/kennen wij u €\s49,96 bijzondere bijstand toe/)).toBeTruthy();
    expect(screen.getByText(/^Synthetische motivering: u heeft een advocaat/)).toBeTruthy();
    expect(screen.getByText('Dit deel betaalt u zelf').nextElementSibling?.textContent).toMatch(/^€\s374,04$/);
    expect(screen.getByText('Bezwaar maken kan tot en met 5 april 2027.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
  });

  it('de ontvangstbevestiging: de datums, wat er nu gebeurt en een link naar de aanvraag', async () => {
    window.history.replaceState({}, '', '/berichten/IB-1');
    bff.routes['GET /api/portaal/berichten/IB-1'] = () => ({ status: 200, lichaam: bijstandsontvangstbevestiging });
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag voor bijzondere bijstand is ontvangen' }),
    ).toBeTruthy();
    expect(screen.getByText('Ontvangen op').nextElementSibling?.textContent).toBe('8 februari 2027');
    expect(screen.getByText('Beslissing uiterlijk op').nextElementSibling?.textContent).toBe('5 april 2027');
    expect(screen.getByText(bijstandAangevraagd.ontvangstbevestiging.beslissing.uitleg)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
  });

  it('de vraag om stukken (R-063): welke, tot en met wanneer, en een link om ze te sturen', async () => {
    window.history.replaceState({}, '', '/berichten/IB-2');
    bff.routes['GET /api/portaal/berichten/IB-2'] = () => ({ status: 200, lichaam: bijstandsaanvullingGevraagd });
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'De gemeente vraagt om stukken voor uw aanvraag' }),
    ).toBeTruthy();
    expect(screen.getByText('Sturen tot en met').nextElementSibling?.textContent).toBe('1 maart 2027');
    expect(screen.getByText(/^Een bewijs van uw inkomen in januari 2027/)).toBeTruthy();
    expect(
      screen.getByText(/Heeft de Raad voor Rechtsbijstand nog niet beslist\? Dan blijft uw aanvraag staan/),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Stuur de stukken bij uw aanvraag' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
  });
});

describe('een afwijzing en de vraag om een reactie (R-088, R-089)', () => {
  beforeEach(() => bff.ingelogd());

  function openBericht(bericht: { id: string }): ReturnType<typeof render> {
    window.history.replaceState({}, '', `/berichten/${bericht.id}`);
    bff.routes[`GET /api/portaal/berichten/${bericht.id}`] = () => ({ status: 200, lichaam: bericht });
    return render(<App />);
  }

  it('de afwijzing: de gronden met hun artikel, wat er is gevraagd, de motivering en hoe bezwaar kan, zonder omvang', async () => {
    openBericht(afwijzing);

    expect(await screen.findByRole('heading', { level: 1, name: 'Besluit op uw aanvraag' })).toBeTruthy();
    const { besluit, gronden, gevraagd, motivering, rechtsmiddelen } = afwijzing.inhoud;
    for (const tekst of [besluit, gevraagd, motivering, rechtsmiddelen]) expect(screen.getByText(tekst)).toBeTruthy();
    for (const g of gronden) expect(screen.getByText(`${g.uitleg} (Wmo 2015, ${g.artikel})`)).toBeTruthy();
    expect(screen.getByText('Afgewezen')).toBeTruthy();
    for (const kop of ['Toegekend', 'Omvang', 'Van', 'Tot en met']) expect(screen.queryByText(kop)).toBeNull();
  });

  it('zonder "werkt niet mee": er staat niet dat de gemeente iets vroeg', async () => {
    const { gronden } = afwijzing.inhoud;
    openBericht({
      ...afwijzing,
      inhoud: { ...afwijzing.inhoud, gronden: gronden.slice(0, 1), gevraagd: null },
    } as never);
    expect(await screen.findByText(/^U kunt dit oplossen zonder/)).toBeTruthy();
    expect(screen.queryByText('Dit vroegen wij u:')).toBeNull();
  });

  it('de vraag om een reactie: in de lijst, en geopend met wat er afwijkt, tot wanneer, hoe, en wat er anders gebeurt', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenMetReactievraag });
    render(<App />);
    const link = await screen.findByRole('link', { name: 'Vraag om uw reactie van 19 november 2026' });
    expect(link.getAttribute('href')).toBe(`/berichten/${reactieGevraagd.id}`);
    cleanup();

    openBericht(reactieGevraagd);
    const kop = { level: 1, name: 'U kunt reageren voordat wij beslissen' } as const;
    expect(await screen.findByRole('heading', kop)).toBeTruthy();
    const { aanleiding, afwijking, hoe, gevolg } = reactieGevraagd.inhoud;
    for (const tekst of [aanleiding, afwijking, hoe, gevolg]) expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' }).getAttribute('href')).toBe(
      `/meldingen/${reactieGevraagd.melding}`,
    );
  });

  it('opmaak of script in wat er afwijkt, staat er als gewone tekst', async () => {
    const afwijking = 'Zie <b>het register</b><script>document.title=2</script>';
    const { container } = openBericht({
      ...reactieGevraagd,
      inhoud: { ...reactieGevraagd.inhoud, afwijking },
    } as never);
    expect(await screen.findByText(afwijking)).toBeTruthy();
    expect(container.querySelector('b, script')).toBeNull();
  });

  it('Jeugd: de afwijzing met de artikelen uit de Jeugdwet en de verordening, voor wie, en zonder aanbieder (R-093 van jeugd)', async () => {
    openBericht(jeugdafwijzing);
    const titel = { level: 1, name: 'Besluit op uw aanvraag voor jeugdhulp' } as const;
    expect(await screen.findByRole('heading', titel)).toBeTruthy();
    const { gronden, gevraagd, kind } = jeugdafwijzing.inhoud;
    for (const g of gronden) expect(screen.getByText(`${g.uitleg} (Jeugdwet, ${g.artikel})`)).toBeTruthy();
    for (const tekst of [gevraagd, kind, 'Afgewezen']) expect(screen.getByText(tekst)).toBeTruthy();
    for (const kop of ['Toegekend', 'Aanbieder', 'Omvang', 'Van']) expect(screen.queryByText(kop)).toBeNull();
  });

  it('Jeugd: de vraag om een reactie; in de lijst staat niet over welk kind het gaat (R-094 van jeugd)', async () => {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam: berichtenMetReactievraagJeugd });
    render(<App />);
    const naam = 'Vraag om uw reactie over uw aanvraag voor jeugdhulp van 30 november 2026';
    expect((await screen.findByRole('link', { name: naam })).getAttribute('href')).toBe(
      `/berichten/${jeugdreactieGevraagd.id}`,
    );
    expect(document.body.textContent).not.toContain('Kyona');
    cleanup();

    openBericht(jeugdreactieGevraagd);
    expect(await screen.findByText(jeugdreactieGevraagd.inhoud.afwijking)).toBeTruthy();
    expect(screen.getByText(/voor ambulante jeugdhulp voor Kyona Synthetisch\.$/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe(
      `/jeugd/aanvragen/${jeugdreactieGevraagd.aanvraag}`,
    );
  });
});

describe('de vraag om een aanvulling, en een aanvraag die de gemeente niet behandelt (R-090)', () => {
  beforeEach(() => bff.ingelogd());

  function openBericht(bericht: { id: string }): ReturnType<typeof render> {
    window.history.replaceState({}, '', `/berichten/${bericht.id}`);
    bff.routes[`GET /api/portaal/berichten/${bericht.id}`] = () => ({ status: 200, lichaam: bericht });
    return render(<App />);
  }
  async function openLijst(lichaam: unknown, naam: string, id: string): Promise<void> {
    window.history.replaceState({}, '', '/berichten');
    bff.routes['GET /api/portaal/berichten'] = () => ({ status: 200, lichaam });
    render(<App />);
    expect((await screen.findByRole('link', { name: naam })).getAttribute('href')).toBe(`/berichten/${id}`);
  }

  it('de vraag: in de lijst, en geopend met wat er ontbreekt, hoe het kan en wat er met de aanvraag gebeurt', async () => {
    const naam = 'Vraag om uw aanvraag aan te vullen van 19 november 2026';
    await openLijst(berichtenMetAanvulvraag, naam, aanvullingGevraagd.id);
    cleanup();

    openBericht(aanvullingGevraagd);
    const kop = { level: 1, name: 'Wij hebben nog iets van u nodig' } as const;
    expect(await screen.findByRole('heading', kop)).toBeTruthy();
    const { aanleiding, stukken, hoe, termijn, gevolg } = aanvullingGevraagd.inhoud;
    for (const tekst of [aanleiding, ...stukken, hoe, termijn, gevolg]) expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw melding' })).toBeTruthy();
  });

  it('opmaak of script in wat er ontbreekt, staat er als gewone tekst', async () => {
    const stuk = 'Een <b>offerte</b><script>document.title=2</script>';
    const { container } = openBericht({
      ...aanvullingGevraagd,
      inhoud: { ...aanvullingGevraagd.inhoud, stukken: [stuk] },
    } as never);
    expect(await screen.findByText(stuk)).toBeTruthy();
    expect(container.querySelector('b, script')).toBeNull();
  });

  it('niet behandeld: wat er ontbreekt, de motivering, hoe bezwaar kan, en waar een nieuwe aanvraag begint', async () => {
    openBericht(nietBehandeld);
    expect(await screen.findByRole('heading', { level: 1, name: 'Besluit op uw aanvraag' })).toBeTruthy();
    const { besluit, ontbreekt, motivering, rechtsmiddelen, nieuweAanvraag } = nietBehandeld.inhoud;
    for (const tekst of [besluit, ...ontbreekt, motivering, rechtsmiddelen, nieuweAanvraag, 'Niet behandeld'])
      expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.getByText(/op 19 november 2026 om uw aanvraag aan te vullen.*26 november 2026/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'een nieuwe melding' }).getAttribute('href')).toBe('/melden');
    for (const kop of ['Toegekend', 'Afgewezen', 'Omvang', 'Van']) expect(screen.queryByText(kop)).toBeNull();
  });

  it('Jeugd: in de lijst staat niet over welk kind het gaat; geopend wel (R-094 van jeugd)', async () => {
    const naam = 'Vraag om uw aanvraag voor jeugdhulp aan te vullen van 23 november 2026';
    await openLijst(berichtenMetAanvulvraagJeugd, naam, jeugdaanvullingGevraagd.id);
    expect(document.body.textContent).not.toContain('Kyona');
    cleanup();

    const vraag = openBericht(jeugdaanvullingGevraagd);
    expect(await screen.findByText('Synthetisch: het laatste verslag van school')).toBeTruthy();
    expect(screen.getByText(/voor ambulante jeugdhulp voor Kyona Synthetisch\.$/)).toBeTruthy();
    vraag.unmount();

    openBericht(jeugdhulpNietBehandeld);
    expect(await screen.findByText(jeugdhulpNietBehandeld.inhoud.besluit)).toBeTruthy();
    for (const kop of ['Toegekend', 'Aanbieder']) expect(screen.queryByText(kop)).toBeNull();
    expect(screen.getByRole('link', { name: 'Jeugdhulp aanvragen' }).getAttribute('href')).toBe('/jeugd/aanvragen');
  });
});
