import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { beschrijvingVan } from './test/beschrijving';
import { gebruikNepBff, type NepAntwoord } from './test/nep-bff';
import { aangevraagd } from './voorbeelden/aangevraagd';
import {
  aanvraagGedaan,
  aanvraagMetBesluit,
  aanvraagIngetrokken,
  aanvraagIngetrokkenPerPost,
  aanvraagMetBesluitPerPost,
  nogGeenAanvraag,
  nogGeenAanvraagZonderInstemming,
} from './voorbeelden/aanvraag';
import { kees } from './voorbeelden/eigen-gegevens';
import { zaak, zaakZonderVerslag } from './voorbeelden/zaak';

// Een aanvraag doen (`/meldingen/:id/aanvragen`, R-025) en het blok Aanvraag bij "mijn zaak" (R-025, R-030).

const bff = gebruikNepBff();
const AANVRAAG = `/api/portaal/meldingen/${zaak.id}/aanvraag`;

function opAanvragen(aanvraag: unknown = nogGeenAanvraag) {
  window.history.replaceState({}, '', `/meldingen/${zaak.id}/aanvragen`);
  bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 200, lichaam: aanvraag });
  bff.routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 200, lichaam: kees });
  render(<App />);
}

describe('een aanvraag doen (R-025)', () => {
  beforeEach(() => bff.ingelogd());

  it('de lijst met voorzieningen, de naam en het adres uit de BRP en de instemming met het portaal', async () => {
    opAanvragen();

    expect(await screen.findByRole('heading', { level: 1, name: 'Aanvraag doen' })).toBeTruthy();
    const groep = screen.getByRole('group', { name: 'Wat vraagt u aan?' });
    expect(within(groep).getAllByRole('radio')).toHaveLength(2);
    expect(within(groep).getByRole('radio', { name: 'hulp bij het huishouden' })).toBeTruthy();
    expect(screen.getByText(`${kees.voornamen} ${kees.achternaam}`)).toBeTruthy();
    expect(
      screen.getByText(
        `${kees.adres.straat} ${kees.adres.huisnummer}, ${kees.adres.postcode} ${kees.adres.woonplaats}`,
      ),
    ).toBeTruthy();
    expect(screen.getByText(/U heeft ingestemd met berichten van de gemeente via Mijn Wmo/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de melding' }).getAttribute('href')).toBe(
      `/meldingen/${zaak.id}`,
    );
  });

  it('zonder instemming: het portaal zegt dat het besluit per post komt (R-030)', async () => {
    opAanvragen(nogGeenAanvraagZonderInstemming);

    expect(
      await screen.findByText(/U heeft nog niet ingestemd met berichten van de gemeente via Mijn Wmo/),
    ).toBeTruthy();
    expect(screen.getByText(/Zonder uw instemming krijgt u het besluit op uw aanvraag per post\./)).toBeTruthy();
    const vakje = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Ik ontvang berichten van de gemeente via Mijn Wmo',
    });
    expect(vakje.checked).toBe(false);
    expect(vakje.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('met instemming is er geen keuzevakje', async () => {
    opAanvragen();

    await screen.findByRole('heading', { level: 1, name: 'Aanvraag doen' });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('alsnog instemmen: het vakje aangekruist gaat mee met de aanvraag', async () => {
    bff.routes[`POST ${AANVRAAG}`] = () => ({ status: 201, lichaam: aangevraagd });
    opAanvragen(nogGeenAanvraagZonderInstemming);

    fireEvent.click(await screen.findByRole('radio', { name: 'hulp bij het huishouden' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ik ontvang berichten van de gemeente via Mijn Wmo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' })).toBeTruthy();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({
      voorziening: 'hulp-bij-het-huishouden',
      instemmingPortaal: true,
    });
  });

  it('zonder instemming en het vakje niet aangekruist: alleen de voorziening gaat mee', async () => {
    bff.routes[`POST ${AANVRAAG}`] = () => ({ status: 201, lichaam: aangevraagd });
    opAanvragen(nogGeenAanvraagZonderInstemming);

    fireEvent.click(await screen.findByRole('radio', { name: 'hulp bij het huishouden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' });
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({ voorziening: 'hulp-bij-het-huishouden' });
  });

  it('bevestigen zonder keuze: een fout bij de groep, en geen verzoek', async () => {
    opAanvragen();

    fireEvent.click(await screen.findByRole('button', { name: 'Aanvraag bevestigen' }));

    expect(await screen.findByText('Kies wat u aanvraagt.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  // Een schermlezer leest bij de focus de fout voor, als beschrijving van de groep (WCAG 4.1.3, AUD-057).
  it('bevestigen zonder keuze zet de focus op de eerste keuze, met de fout erbij, ook bij een tweede poging', async () => {
    opAanvragen();
    const knop = await screen.findByRole('button', { name: 'Aanvraag bevestigen' });
    const groep = screen.getByRole('group', { name: 'Wat vraagt u aan?' });

    for (let poging = 0; poging < 2; poging += 1) {
      knop.focus();
      fireEvent.click(knop);
      await waitFor(() => expect(document.activeElement).toBe(within(groep).getAllByRole('radio')[0]));
      expect(beschrijvingVan(groep)).toContain('Kies wat u aanvraagt.');
    }
  });

  it('bevestigen: de voorziening met de CSRF-header; daarna de ontvangstbevestiging met tijdstip en uiterste datum', async () => {
    bff.routes[`POST ${AANVRAAG}`] = () => ({ status: 201, lichaam: aangevraagd });
    opAanvragen();

    fireEvent.click(await screen.findByRole('radio', { name: 'hulp bij het huishouden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' })).toBeTruthy();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(verzoek?.pad).toBe(AANVRAAG);
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({ voorziening: 'hulp-bij-het-huishouden' });
    expect(screen.getByText('hulp bij het huishouden')).toBeTruthy();
    expect(screen.getByText('17 november 2026 om 10:15 uur')).toBeTruthy();
    expect(screen.getByText('1 december 2026')).toBeTruthy();
    expect(screen.getByText(aangevraagd.bevestiging.beslistermijn.uitleg)).toBeTruthy();
  });

  it('de API zegt dat het nog niet kan (422): de uitleg van R-016, het formulier blijft', async () => {
    bff.routes[`POST ${AANVRAAG}`] = () => ({ status: 422 });
    opAanvragen();

    fireEvent.click(await screen.findByRole('radio', { name: 'begeleiding' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toContain('U kunt nog geen aanvraag doen.');
    expect(screen.getByRole('button', { name: 'Aanvraag bevestigen' })).toBeTruthy();
  });

  it('even bezet (503): niet verstuurd, met wanneer het opnieuw kan', async () => {
    bff.routes[`POST ${AANVRAAG}`] = () => ({ status: 503, headers: { 'Retry-After': '2' } });
    opAanvragen();

    fireEvent.click(await screen.findByRole('radio', { name: 'begeleiding' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Uw melding is even bezet. Uw aanvraag is niet verstuurd; probeer het over 2 seconden opnieuw.',
    );
  });

  it('er is al een aanvraag: geen formulier, wel wat er ligt', async () => {
    opAanvragen(aanvraagGedaan);

    expect(await screen.findByRole('heading', { level: 1, name: 'U heeft al een aanvraag gedaan' })).toBeTruthy();
    expect(screen.getByText(/U heeft op 17 november 2026 hulp bij het huishouden aangevraagd\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aanvraag bevestigen' })).toBeNull();
  });

  it('de aanvraag is ingetrokken: geen beslisdatum en geen formulier, wel hoe het verder kan (R-048)', async () => {
    opAanvragen(aanvraagIngetrokken);

    expect(await screen.findByText(/^Deze aanvraag is ingetrokken\. .+ een nieuwe melding doen\.$/)).toBeTruthy();
    expect(screen.queryByText(/De gemeente beslist uiterlijk/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aanvraag bevestigen' })).toBeNull();
  });

  it('intussen al aangevraagd (409): het scherm laat zien wat er ligt', async () => {
    let gedaan = false;
    bff.routes[`POST ${AANVRAAG}`] = () => {
      gedaan = true;
      return { status: 409 };
    };
    window.history.replaceState({}, '', `/meldingen/${zaak.id}/aanvragen`);
    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 200, lichaam: gedaan ? aanvraagGedaan : nogGeenAanvraag });
    bff.routes['GET /api/portaal/mijn-gegevens'] = () => ({ status: 200, lichaam: kees });
    render(<App />);

    fireEvent.click(await screen.findByRole('radio', { name: 'begeleiding' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanvraag bevestigen' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'U heeft al een aanvraag gedaan' })).toBeTruthy();
  });

  it('een melding die niet van u is of niet bestaat: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-9/aanvragen');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Melding niet gevonden' })).toBeTruthy();
  });

  it('kon niet worden opgehaald: een melding, geen formulier', async () => {
    window.history.replaceState({}, '', `/meldingen/${zaak.id}/aanvragen`);
    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De aanvraag kon niet worden opgehaald.');
  });
});

describe('het blok Aanvraag bij "mijn zaak" (R-025, R-030)', () => {
  beforeEach(() => bff.ingelogd());

  function opDeZaak(eigenZaak: unknown, aanvraag: unknown) {
    window.history.replaceState({}, '', `/meldingen/${zaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: eigenZaak });
    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 200, lichaam: aanvraag });
    render(<App />);
  }

  it('aanvragen kan en er is nog geen aanvraag: de link Aanvraag doen', async () => {
    opDeZaak(zaak, nogGeenAanvraag);

    const link = await screen.findByRole('link', { name: 'Aanvraag doen' });
    expect(link.getAttribute('href')).toBe(`/meldingen/${zaak.id}/aanvragen`);
    expect(screen.getByText('U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).')).toBeTruthy();
  });

  it('aanvragen kan nog niet: geen link', async () => {
    opDeZaak(zaakZonderVerslag, nogGeenAanvraag);

    expect(await screen.findByText('U kunt een aanvraag doen zodra het onderzoek klaar is.')).toBeTruthy();
    await screen.findByText('Er is nog geen verslag.');
    expect(screen.queryByRole('link', { name: 'Aanvraag doen' })).toBeNull();
  });

  it('de aanvraag is gedaan: wat is aangevraagd en de uiterste beslisdatum; geen link meer', async () => {
    opDeZaak(zaak, aanvraagGedaan);

    expect(await screen.findByText('U heeft op 17 november 2026 hulp bij het huishouden aangevraagd.')).toBeTruthy();
    expect(screen.getByText(aanvraagGedaan.aanvraag?.beslistermijn.uitleg ?? '')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Aanvraag doen' })).toBeNull();
  });

  it('het besluit is bekendgemaakt: de dag en de link naar de berichten', async () => {
    opDeZaak({ ...zaak, status: 'afgerond' }, aanvraagMetBesluit);

    expect(
      await screen.findByText(/De gemeente heeft op 24 november 2026 een besluit genomen op uw aanvraag\./),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lees het besluit bij uw berichten' }).getAttribute('href')).toBe(
      '/berichten',
    );
  });

  it('het besluit ging per post: de dag van verzending, en geen link naar een bericht (GC-199)', async () => {
    opDeZaak({ ...zaak, status: 'afgerond' }, aanvraagMetBesluitPerPost);

    expect(await screen.findByText(/^De gemeente heeft op 24 november 2026 een besluit genomen/)).toBeTruthy();
    expect(screen.getByText(/op 25 november 2026 per post naar u verstuurd\./)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Lees het besluit bij uw berichten' })).toBeNull();
  });

  it('ingetrokken (R-048): de dag, dat er geen besluit komt, en waar de bevestiging staat; geen beslisdatum', async () => {
    opDeZaak({ ...zaak, status: 'afgerond' }, aanvraagIngetrokken);

    expect(
      await screen.findByText(/^U heeft deze aanvraag op 20 november 2026 ingetrokken\. U krijgt er/),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lees de bevestiging bij uw berichten' })).toBeTruthy();
    expect(screen.queryByText(/De gemeente beslist uiterlijk/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Aanvraag doen' })).toBeNull();
  });

  it('ingetrokken zonder instemming met het portaal: de bevestiging komt per brief', async () => {
    opDeZaak({ ...zaak, status: 'afgerond' }, aanvraagIngetrokkenPerPost);

    expect(await screen.findByText(/De gemeente stuurt u hierover een brief\.$/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Lees de bevestiging bij uw berichten' })).toBeNull();
  });

  it('de aanvraag kon niet worden opgehaald: een melding in het blok, de rest van de zaak blijft', async () => {
    window.history.replaceState({}, '', `/meldingen/${zaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: zaak });
    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 500 });
    render(<App />);

    expect(await screen.findByText(/Of u al een aanvraag heeft gedaan, kon niet worden opgehaald/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Melding van 20 oktober 2026' })).toBeTruthy();
    expect(screen.queryByText(/^U kunt (nu )?een aanvraag doen/)).toBeNull();
  });

  // LES-0030: "u kunt een aanvraag doen" staat er pas als vaststaat dat er geen aanvraag is.
  it.each([
    ['het onderzoek is klaar', zaak],
    ['het onderzoek loopt nog', zaakZonderVerslag],
  ])('zolang de aanvraag wordt opgehaald (%s): laden, en nog niets over aanvragen', async (_, eigenZaak) => {
    let antwoord: (met: NepAntwoord) => void = () => undefined;
    const aanvraag = new Promise<NepAntwoord>((klaar) => (antwoord = klaar));
    window.history.replaceState({}, '', `/meldingen/${zaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: eigenZaak });
    bff.routes[`GET ${AANVRAAG}`] = () => aanvraag;
    render(<App />);

    const blok = within(await screen.findByRole('region', { name: 'Aanvraag' }));
    expect(blok.getByText('Bezig met laden…')).toBeTruthy();
    expect(blok.queryByText(/^U kunt (nu )?een aanvraag doen/)).toBeNull();

    antwoord({ status: 200, lichaam: aanvraagGedaan });
    expect(await blok.findByText('U heeft op 17 november 2026 hulp bij het huishouden aangevraagd.')).toBeTruthy();
    expect(blok.queryByText('Bezig met laden…')).toBeNull();
  });

  it('de aanvraag is niet gevonden (404): een melding, en niet "u kunt een aanvraag doen"', async () => {
    window.history.replaceState({}, '', `/meldingen/${zaak.id}`);
    bff.routes[`GET /api/portaal/meldingen/${zaak.id}`] = () => ({ status: 200, lichaam: zaak });
    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 404 });
    render(<App />);

    expect(await screen.findByText(/Of u al een aanvraag heeft gedaan, kon niet worden opgehaald/)).toBeTruthy();
    expect(screen.queryByText(/^U kunt (nu )?een aanvraag doen/)).toBeNull();
  });
});
