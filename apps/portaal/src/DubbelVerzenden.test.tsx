import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, type Route } from './test/nep-bff';
import { nogGeenAanvraag } from './voorbeelden/aanvraag';
import { correctieGevraagd } from './voorbeelden/correctie-gevraagd';
import { geenDocumenten } from './voorbeelden/documenten';
import { kees } from './voorbeelden/eigen-gegevens';
import { ingediend } from './voorbeelden/ingediend';
import { jeugdhulpAangevraagd } from './voorbeelden/jeugdhulp-aangevraagd';
import { eenKind } from './voorbeelden/kinderen';
import { planOntvangen } from './voorbeelden/plan';
import { reactieOpgeslagen } from './voorbeelden/reactie';
import { verslag } from './voorbeelden/verslag';
import { zaak } from './voorbeelden/zaak';

// Hetzelfde verzoek twee keer is één zaak (RG13, besluiten-golden-cases-personen.md; AUD-026). Per verzendknop: twee
// klikken terwijl het antwoord op de eerste uitblijft, geven één verzoek. Na een fout kan het gewoon opnieuw.

const bff = gebruikNepBff();

const ok =
  (lichaam: unknown, status = 200): Route =>
  () => ({ status, lichaam });
const knop = (naam: string) => screen.getByRole('button', { name: naam });
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST');

function open(adres: string) {
  window.history.replaceState({}, '', adres);
  render(<App />);
}

async function klaarOmTeMelden() {
  bff.routes['GET /api/portaal/mijn-gegevens'] = ok(kees);
  open('/melden');
  await screen.findByText('Kees de Hoop');
  fireEvent.click(knop('Volgende stap'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: hulp bij het huishouden' } });
  fireEvent.click(knop('Volgende stap'));
}

async function klaarOmJeugdhulpAanTeVragen() {
  bff.routes['GET /api/portaal/jeugd/kinderen'] = ok(eenKind);
  open('/jeugd/aanvragen');
  fireEvent.click(await screen.findByRole('radio', { name: 'Kyona (7 jaar)' }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: slaapt slecht' } });
}

async function openVerslag() {
  bff.routes['GET /api/portaal/meldingen/M-1/verslag'] = ok(verslag);
  open('/meldingen/M-1/verslag');
  await screen.findByRole('heading', { level: 1, name: 'Verslag van het onderzoek' });
}

async function klaarOmTeReageren() {
  await openVerslag();
  fireEvent.click(screen.getByRole('radio', { name: 'Ja, het verslag klopt' }));
}

async function klaarOmEenCorrectieTeVragen() {
  await openVerslag();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: ik woon samen.' } });
}

async function klaarOmEenPlanInTeDienen() {
  bff.routes['GET /api/portaal/meldingen/M-1'] = ok({ ...zaak, id: 'M-1' });
  bff.routes['GET /api/portaal/meldingen/M-1/aanvraag'] = ok(nogGeenAanvraag);
  bff.routes['GET /api/portaal/meldingen/M-1/documenten'] = ok(geenDocumenten);
  open('/meldingen/M-1');
  kiesPlan(await screen.findByLabelText('Kies uw plan'), '%PDF-1.7 synthetisch');
}

function kiesPlan(veld: HTMLElement, inhoud: string) {
  fireEvent.change(veld, { target: { files: [new File([inhoud], 'plan.pdf', { type: 'application/pdf' })] } });
}

describe('twee keer klikken terwijl het antwoord uitblijft (AUD-026)', () => {
  beforeEach(() => bff.ingelogd());

  it.each([
    ['een melding', klaarOmTeMelden, 'Melding versturen', '/meldingen', ok(ingediend, 201), 'Uw melding is ontvangen'],
    [
      'een aanvraag voor jeugdhulp',
      klaarOmJeugdhulpAanTeVragen,
      'Aanvraag versturen',
      '/jeugd/aanvragen',
      ok(jeugdhulpAangevraagd, 201),
      'Uw aanvraag is ontvangen',
    ],
    [
      'een reactie op het verslag',
      klaarOmTeReageren,
      'Reactie versturen',
      '/meldingen/M-1/verslag/reactie',
      ok(reactieOpgeslagen, 201),
      'Uw reactie is opgeslagen.',
    ],
    [
      'een correctieverzoek',
      klaarOmEenCorrectieTeVragen,
      'Correctie vragen',
      '/meldingen/M-1/verslag/correcties',
      ok(correctieGevraagd, 201),
      'Uw correctieverzoek is verstuurd.',
    ],
    [
      'een persoonlijk plan',
      klaarOmEenPlanInTeDienen,
      'Plan versturen',
      '/meldingen/M-1/persoonlijk-plan',
      ok(planOntvangen, 201),
      'Uw persoonlijk plan is verstuurd.',
    ],
  ])('%s: één verzoek; na een fout kan het opnieuw', async (_naam, klaar, naam, pad, gelukt, bevestiging) => {
    const route = `POST /api/portaal${pad}`;
    bff.routes[route] = () => ({ status: 500 });
    await klaar();

    fireEvent.click(knop(naam));
    fireEvent.click(knop(naam));
    expect(knop(naam).getAttribute('aria-disabled')).toBe('true');
    expect((await screen.findByRole('alert')).textContent).toContain('Probeer het opnieuw');
    expect(posts()).toHaveLength(1);

    bff.routes[route] = gelukt;
    fireEvent.click(knop(naam));
    fireEvent.click(knop(naam));
    expect(await screen.findByText(bevestiging)).toBeTruthy();
    expect(posts()).toHaveLength(2);
  });
});

describe('opnieuw versturen na een verloren antwoord (AUD-026; ADR-0046)', () => {
  beforeEach(() => bff.ingelogd());

  const FORMULIEREN = [
    ['melding', klaarOmTeMelden, 'Melding versturen', 'POST /api/portaal/meldingen', ok(ingediend, 201)],
    [
      'aanvraag',
      klaarOmJeugdhulpAanTeVragen,
      'Aanvraag versturen',
      'POST /api/portaal/jeugd/aanvragen',
      ok(jeugdhulpAangevraagd, 201),
    ],
  ] as const;
  const inzendingen = () =>
    posts().map(({ lichaam }) => /"inzending":"([0-9a-f-]{36})"/.exec(lichaam ?? '')?.[1] ?? 'geen');

  it.each(FORMULIEREN)('%s: dezelfde sleutel bij elke poging, een nieuwe bij een nieuw formulier', async (...f) => {
    const [, klaar, naam, route, gelukt] = f;
    bff.routes[route] = () => ({ status: 504 });
    await klaar();
    fireEvent.click(knop(naam));
    await screen.findByRole('alert');
    bff.routes[route] = gelukt;
    fireEvent.click(knop(naam));
    await screen.findByRole('heading', { name: /is ontvangen$/ });

    cleanup();
    await klaar();
    fireEvent.click(knop(naam));
    await screen.findByRole('heading', { name: /is ontvangen$/ });

    const [eerste, tweede, nieuw] = inzendingen();
    expect(eerste).not.toBe('geen');
    expect(tweede).toBe(eerste);
    expect(nieuw).not.toBe(eerste);
    expect(window.location.href).not.toContain(eerste);
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toContain(eerste);
  });

  it.each(FORMULIEREN)('%s: na een wijziging is de eerste al ontvangen (409), met waar die staat', async (...f) => {
    const [wat, klaar, naam, route] = f;
    bff.routes[route] = () => ({ status: 409, lichaam: { reden: 'al ontvangen' } });
    await klaar();
    fireEvent.click(knop(naam));

    const melding = await screen.findByRole('alert');
    expect(melding.textContent).toContain(`Uw ${wat} was al ontvangen`);
    expect(melding.textContent).toContain('niet verwerkt');
    expect(within(melding).getByRole('link', { name: 'mijn zaken' }).getAttribute('href')).toBe('/');
  });

  it('een correctieverzoek: dezelfde sleutel tot het gelukt is; het volgende verzoek krijgt een nieuwe', async () => {
    const route = 'POST /api/portaal/meldingen/M-1/verslag/correcties';
    const vraag = () => fireEvent.click(knop('Correctie vragen'));
    bff.routes[route] = () => ({ status: 504 });
    await klaarOmEenCorrectieTeVragen();
    vraag();
    await screen.findByRole('alert');
    bff.routes[route] = ok(correctieGevraagd, 201);
    vraag();
    await screen.findByText('Uw correctieverzoek is verstuurd.');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Synthetisch: nog iets.' } });
    vraag();
    await waitFor(() => expect(posts()).toHaveLength(3));

    const [eerste, tweede, nieuw] = inzendingen();
    expect(eerste).not.toBe('geen');
    expect(tweede).toBe(eerste);
    expect(nieuw).not.toBe(eerste);
  });

  it('een correctieverzoek: na een wijziging was het eerste al ontvangen (409); nog een keer verstuurt het nieuwe', async () => {
    const route = 'POST /api/portaal/meldingen/M-1/verslag/correcties';
    bff.routes[route] = () => ({ status: 409, lichaam: { reden: 'al ontvangen' } });
    await klaarOmEenCorrectieTeVragen();
    fireEvent.click(knop('Correctie vragen'));

    const melding = (await screen.findByRole('alert')).textContent;
    expect(melding).toContain('Uw vorige correctieverzoek was al ontvangen');
    expect(melding).toContain('Deze tekst is nog niet verstuurd');
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Synthetisch: ik woon samen.');

    bff.routes[route] = ok(correctieGevraagd, 201);
    fireEvent.click(knop('Correctie vragen'));
    expect(await screen.findByText('Uw correctieverzoek is verstuurd.')).toBeTruthy();
    const [eerste, tweede] = inzendingen();
    expect(tweede).not.toBe(eerste);
  });

  it('een persoonlijk plan: dezelfde sleutel tot het gelukt is; het volgende plan krijgt een nieuwe', async () => {
    const route = 'POST /api/portaal/meldingen/M-1/persoonlijk-plan';
    const verstuur = () => fireEvent.click(knop('Plan versturen'));
    bff.routes[route] = () => ({ status: 504 });
    await klaarOmEenPlanInTeDienen();
    verstuur();
    await screen.findByText(/Uw plan kon niet worden verstuurd/);
    bff.routes[route] = ok(planOntvangen, 201);
    verstuur();
    await screen.findByText('Uw persoonlijk plan is verstuurd.');
    kiesPlan(screen.getByLabelText('Kies uw plan'), '%PDF-1.7 nog een plan');
    verstuur();
    await waitFor(() => expect(posts()).toHaveLength(3));

    const [eerste, tweede, nieuw] = inzendingen();
    expect(eerste).not.toBe('geen');
    expect(tweede).toBe(eerste);
    expect(nieuw).not.toBe(eerste);
  });

  it('een persoonlijk plan: met een ander bestand was het vorige al ontvangen (409); nog een keer verstuurt het nieuwe', async () => {
    const route = 'POST /api/portaal/meldingen/M-1/persoonlijk-plan';
    bff.routes[route] = () => ({ status: 409, lichaam: { reden: 'al ontvangen' } });
    await klaarOmEenPlanInTeDienen();
    fireEvent.click(knop('Plan versturen'));

    const melding = await screen.findByText(/Uw vorige plan was al ontvangen/);
    expect(melding.textContent).toContain('Dit bestand is nog niet verstuurd');

    bff.routes[route] = ok(planOntvangen, 201);
    fireEvent.click(knop('Plan versturen'));
    expect(await screen.findByText('Uw persoonlijk plan is verstuurd.')).toBeTruthy();
    const [eerste, tweede] = inzendingen();
    expect(tweede).not.toBe(eerste);
  });

  it.each(['doorgestuurd', 'zaak gesloten'])(
    'een persoonlijk plan bij een zaak die intussen eindigde (409, %s): niet verstuurd, en nog een keer heeft geen zin',
    async (reden) => {
      bff.routes['POST /api/portaal/meldingen/M-1/persoonlijk-plan'] = () => ({ status: 409, lichaam: { reden } });
      await klaarOmEenPlanInTeDienen();
      fireEvent.click(knop('Plan versturen'));

      const melding = await screen.findByText(/Uw plan is niet verstuurd/);
      expect(melding.textContent).toContain('De gemeente behandelt deze zaak niet meer');
      expect(screen.queryByText(/was al ontvangen/)).toBeNull();
    },
  );
});
