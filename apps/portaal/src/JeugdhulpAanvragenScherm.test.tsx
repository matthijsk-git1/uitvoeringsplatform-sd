import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { beschrijvingVan } from './test/beschrijving';
import { gebruikNepBff } from './test/nep-bff';
import { jeugdhulpAangevraagd } from './voorbeelden/jeugdhulp-aangevraagd';
import { eenKind, geenKinderen } from './voorbeelden/kinderen';

// Jeugdhulp aanvragen voor een kind (`/jeugd/aanvragen`, R-037 en R-038).

const bff = gebruikNepBff();
const KINDEREN = 'GET /api/portaal/jeugd/kinderen';
const AANVRAGEN = 'POST /api/portaal/jeugd/aanvragen';
const HULPVRAAG = 'Mijn kind slaapt slecht. (synthetisch)';

function opAanvragen(kinderen: unknown = eenKind) {
  window.history.replaceState({}, '', '/jeugd/aanvragen');
  bff.routes[KINDEREN] = () => ({ status: 200, lichaam: kinderen });
  render(<App />);
}

const verstuur = () => fireEvent.click(screen.getByRole('button', { name: 'Aanvraag versturen' }));

async function vulInEnVerstuur() {
  fireEvent.click(await screen.findByRole('radio', { name: 'Kyona (7 jaar)' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Waar heeft uw kind hulp bij nodig?' }), {
    target: { value: `  ${HULPVRAAG}  ` },
  });
  verstuur();
}

const verstuurd = () => bff.verzoeken.filter((v) => v.methode === 'POST');

describe('jeugdhulp aanvragen voor een kind (R-037)', () => {
  beforeEach(() => bff.ingelogd());

  it('een ouder die mag: het kind, de hulpvraag en de keuze voor berichten; daarna de ontvangstbevestiging (R-038)', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: jeugdhulpAangevraagd });
    opAanvragen();

    await vulInEnVerstuur();

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' })).toBeTruthy();
    expect(screen.getByText(jeugdhulpAangevraagd.zaaknummer)).toBeTruthy();
    expect(screen.getByText('ambulante jeugdhulp voor Kyona')).toBeTruthy();
    expect(screen.getByText('16 november 2026')).toBeTruthy();
    expect(screen.getByText('11 januari 2027')).toBeTruthy();
    const { beslissing, vertrouwenspersoon, acuteNood } = jeugdhulpAangevraagd.ontvangstbevestiging;
    for (const { uitleg } of [beslissing, vertrouwenspersoon, acuteNood]) expect(screen.getByText(uitleg)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bekijk uw aanvraag' }).getAttribute('href')).toBe('/jeugd/aanvragen/JA-1');
    const [verzoek] = verstuurd();
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({
      kind: eenKind[0]?.sleutel,
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: HULPVRAAG,
      instemmingPortaal: false,
      inzending: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('het vakje aangekruist: de instemming gaat mee (Awb art. 2:8)', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: jeugdhulpAangevraagd });
    opAanvragen();

    const vakje = await screen.findByRole('checkbox', {
      name: 'Ik ontvang berichten over deze aanvraag via dit portaal',
    });
    // Wat er gebeurt zonder kruisje, staat erbij vóór de keuze (AUD-004).
    const uitleg = document.getElementById(vakje.getAttribute('aria-describedby') ?? '')?.textContent;
    expect(uitleg).toMatch(/Zonder uw instemming krijgt u het besluit per post/);
    fireEvent.click(vakje);
    await vulInEnVerstuur();

    await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' });
    expect(JSON.parse(verstuurd()[0]?.lichaam ?? '{}')).toMatchObject({ instemmingPortaal: true });
  });

  it('bij de eerste aanvraag ook het e-mailadres; is dat ongeldig, dan de fout bij het veld met de focus (R-021, AUD-046)', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 422, lichaam: { reden: 'geen geldig e-mailadres' } });
    opAanvragen();
    const vakje = await screen.findByRole('checkbox', {
      name: 'Ik ontvang berichten over deze aanvraag via dit portaal',
    });
    expect(screen.queryByRole('textbox', { name: 'E-mailadres (niet verplicht)' })).toBeNull();
    fireEvent.click(vakje);
    const veld = await screen.findByRole('textbox', { name: 'E-mailadres (niet verplicht)' });
    fireEvent.change(veld, { target: { value: 'karolien@' } });
    await vulInEnVerstuur();

    await waitFor(() => expect(document.activeElement).toBe(veld));
    expect(beschrijvingVan(veld)).toContain('Vul een geldig e-mailadres in, of laat het veld leeg.');
    expect(screen.queryByRole('alert')).toBeNull();

    bff.routes[AANVRAGEN] = () => ({ status: 201, lichaam: jeugdhulpAangevraagd });
    fireEvent.change(veld, { target: { value: 'karolien@example.org' } });
    verstuur();
    await screen.findByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' });
    expect(JSON.parse(verstuurd().at(-1)?.lichaam ?? '{}')).toMatchObject({
      instemmingPortaal: true,
      emailadres: 'karolien@example.org',
    });
  });

  it('wie al koos voor of tegen de mail, krijgt de vraag niet', async () => {
    bff.routes['GET /api/portaal/kennisgeving'] = () => ({
      status: 200,
      lichaam: { adres: null, wilKennisgeving: false, opnieuwInstellen: false },
    });
    opAanvragen();
    fireEvent.click(
      await screen.findByRole('checkbox', { name: 'Ik ontvang berichten over deze aanvraag via dit portaal' }),
    );
    expect(screen.queryByRole('textbox', { name: 'E-mailadres (niet verplicht)' })).toBeNull();
  });

  it('zonder keuze en zonder hulpvraag: twee fouten bij de velden, en geen verzoek', async () => {
    opAanvragen();
    await screen.findByRole('group', { name: 'Voor wie vraagt u hulp?' });

    verstuur();

    expect(screen.getByText('Kies voor wie u hulp vraagt.')).toBeTruthy();
    expect(screen.getByText('Vul in waar uw kind hulp bij nodig heeft.')).toBeTruthy();
    expect(verstuurd()).toEqual([]);
  });

  // Een schermlezer leest bij de focus de fout voor, als beschrijving van de groep of het veld (WCAG 4.1.3, AUD-057).
  it('na versturen zonder invoer staat de focus op het eerste foute veld, met de fout erbij', async () => {
    opAanvragen();
    const groep = await screen.findByRole('group', { name: 'Voor wie vraagt u hulp?' });
    const kind = screen.getByRole('radio', { name: 'Kyona (7 jaar)' });

    verstuur();

    await waitFor(() => expect(document.activeElement).toBe(kind));
    expect(beschrijvingVan(groep)).toContain('Kies voor wie u hulp vraagt.');

    // Het kind is gekozen; nu is de hulpvraag het eerste foute veld. Ook een tweede poging zet de focus terug.
    fireEvent.click(kind);
    const hulpvraag = screen.getByRole('textbox', { name: 'Waar heeft uw kind hulp bij nodig?' });
    for (let poging = 0; poging < 2; poging += 1) {
      screen.getByRole('button', { name: 'Aanvraag versturen' }).focus();
      verstuur();
      await waitFor(() => expect(document.activeElement).toBe(hulpvraag));
      expect(beschrijvingVan(hulpvraag)).toContain('Vul in waar uw kind hulp bij nodig heeft.');
    }
  });

  it('een te lange hulpvraag: een fout bij het veld, en geen verzoek', async () => {
    opAanvragen();
    fireEvent.click(await screen.findByRole('radio', { name: 'Kyona (7 jaar)' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a'.repeat(4001) } });

    verstuur();

    expect(screen.getByText('Uw tekst is te lang. Gebruik hoogstens 4000 tekens.')).toBeTruthy();
    expect(verstuurd()).toEqual([]);
  });

  it('geen kind in de lijst: geen formulier en geen reden, wel waar de ouder terecht kan', async () => {
    opAanvragen(geenKinderen);

    const mededeling = await screen.findByRole('status');
    expect(within(mededeling).getByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.')).toBeTruthy();
    expect(within(mededeling).getByText(/contact op met de gemeente/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aanvraag versturen' })).toBeNull();
    expect(screen.queryByText(/gezag/)).toBeNull();
  });

  it('de API weigert bij het versturen (404): hetzelfde scherm als zonder kind', async () => {
    bff.routes[AANVRAGEN] = () => ({ status: 404 });
    opAanvragen();

    await vulInEnVerstuur();

    expect(await screen.findByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.')).toBeTruthy();
    expect(screen.queryByText(/Kyona/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aanvraag versturen' })).toBeNull();
  });

  it.each([
    [422, undefined, /Bij uw gemeente kunt u nog geen jeugdhulp aanvragen/],
    [503, { 'Retry-After': '2' }, /Het portaal is even bezet. Uw aanvraag is niet verstuurd; probeer het over 2 sec/],
    [500, undefined, /Uw aanvraag kon niet worden verstuurd/],
  ])(
    'een fout bij het versturen (%i): een melding, en wat is ingevuld blijft staan',
    async (status, headers, tekst) => {
      bff.routes[AANVRAGEN] = () => ({ status, ...(headers ? { headers } : {}) });
      opAanvragen();

      await vulInEnVerstuur();

      expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
      expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toContain(HULPVRAAG);
    },
  );

  it('de lijst kon niet worden opgehaald: een fout, en niet "u kunt niet aanvragen"', async () => {
    window.history.replaceState({}, '', '/jeugd/aanvragen');
    bff.routes[KINDEREN] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toMatch(/konden niet worden opgehaald/);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
