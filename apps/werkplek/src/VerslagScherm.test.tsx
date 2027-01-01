import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { OnderwerpInvoer, Verslag } from './bff/verslag';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { conceptVeranderd } from './voorbeelden/concept-veranderd';
import { gedeeld } from './voorbeelden/delen';
import { geenInstemming, legeOnderwerpen, zonderVerslag } from './voorbeelden/niet-gedeeld';
import { concept, geenVerslag, verstrekt, volledig } from './voorbeelden/verslag';

// Het verslag van het onderzoek (W4) in elke toestand, op `/meldingen/:id/verslag`: het concept lezen en opslaan
// (plan-werkplek-zaak-en-verslag.md, stap 2) en delen met de inwoner (stap 3). De versies en de correcties (stap 4)
// staan in `VerslagCorrecties.test.tsx`.

const bff = gebruikNepBff();
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
const PAD = '/api/meldingen/M-1/verslag';

/** Opent het verslag en wacht tot de onderwerpen er staan. */
async function open(zoek = ''): Promise<void> {
  window.history.replaceState({}, '', `/meldingen/M-1/verslag${zoek}`);
  render(<App />);
  await screen.findByRole('region', { name: 'Onderwerp a' });
}

const onderwerp = (letter: string) => within(screen.getByRole('region', { name: `Onderwerp ${letter}` }));
const inhoud = (letter: string) =>
  onderwerp(letter).getByRole('textbox', { name: `Inhoud onderwerp ${letter}` }) as HTMLTextAreaElement;
const herkomst = (letter: string) =>
  onderwerp(letter).getByRole('textbox', { name: `Herkomst onderwerp ${letter}` }) as HTMLInputElement;
const nietVanToepassing = (letter: string) =>
  onderwerp(letter).getByRole('checkbox', { name: `Niet van toepassing onderwerp ${letter}` }) as HTMLInputElement;
const reden = (letter: string) =>
  onderwerp(letter).getByRole('textbox', { name: `Reden onderwerp ${letter}` }) as HTMLTextAreaElement;
const opslaan = () => fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

/** De waarde naast een begrip in een gegevenslijst. */
const waarde = (begrip: string): string | null | undefined =>
  screen.getAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;

/** Het lichaam van elk PUT-verzoek; de route bewaart het. */
let opgeslagen: { onderwerpen: OnderwerpInvoer[] }[];

/** Een PUT-route die elk lichaam bewaart en het antwoord van `antwoord` geeft. */
function bewaar(antwoord: (lichaam: { onderwerpen: OnderwerpInvoer[] }) => { status: number; lichaam?: unknown }) {
  bff.routes[`PUT ${PAD}`] = (init) => {
    const lichaam = JSON.parse(String(init?.body)) as { onderwerpen: OnderwerpInvoer[] };
    opgeslagen.push(lichaam);
    return antwoord(lichaam);
  };
}

beforeEach(() => {
  opgeslagen = [];
  bff.ingelogd();
  bff.routes[`GET ${PAD}`] = ok(concept);
});

describe('nog geen verslag', () => {
  beforeEach(() => {
    bff.routes[`GET ${PAD}`] = ok(geenVerslag);
  });

  it('de zeven onderwerpen a tot en met g, elk met de wettekst uit de API als uitleg, leeg', async () => {
    await open();

    expect(screen.getByRole('heading', { level: 1, name: 'Melding 2026-000001, verslag' })).toBeDefined();
    expect(screen.getByText('Cliënt: Kees de Hoop, geboren op 19 april 1967')).toBeDefined();
    expect(screen.getAllByRole('heading', { level: 2, name: /^Onderwerp / }).map((k) => k.textContent)).toEqual(
      LETTERS.map((l) => `Onderwerp ${l}`),
    );
    for (const [i, letter] of LETTERS.entries()) {
      const wettekst = geenVerslag.onderwerpen[i]?.wettekst ?? '';
      expect(inhoud(letter).value).toBe('');
      expect(inhoud(letter).getAttribute('aria-describedby')).toBe(`inhoud-${letter}-uitleg`);
      expect(document.getElementById(`inhoud-${letter}-uitleg`)?.textContent).toBe(
        `Het college onderzoekt ${wettekst}`,
      );
      expect(herkomst(letter).value).toBe('');
      expect(nietVanToepassing(letter).checked).toBe(false);
      expect(onderwerp(letter).queryByRole('textbox', { name: `Reden onderwerp ${letter}` })).toBeNull();
    }
    expect(waarde('Status van het verslag')).toBe('concept, nog niet gedeeld met de inwoner');
    expect(waarde('Laatst opgeslagen')).toBe('nog niet');
    expect(waarde('Versie')).toBeUndefined();
  });

  it('één verzoek naar de API, met de peildatum voor de termijn; de doelbalk; terug naar het overzicht', async () => {
    await open('?peildatum=2026-11-16');

    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => `${v.methode} ${v.pad}`)).toEqual([
      `GET ${PAD}?peildatum=2026-11-16`,
    ]);
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.getByText(/verslag van het onderzoek na deze melding/)).toBeDefined();
    // Ook zonder verslag (R-052): het scherm zegt van wie de zaak is.
    expect(
      screen.getByText(/Openen komt met dit doel in de audittrail; elke keer opslaan, delen en een correctie/),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Overzicht' }).getAttribute('href')).toBe(
      '/meldingen/M-1?peildatum=2026-11-16',
    );
  });
});

describe('een concept', () => {
  it('de opgeslagen inhoud, met regeleinden, de herkomst en niet van toepassing met de reden', async () => {
    await open();

    expect(inhoud('a').value).toBe(concept.onderwerpen[0]?.inhoud);
    expect(herkomst('a').value).toBe('gesprek op 12 november 2026');
    expect(nietVanToepassing('d').checked).toBe(true);
    expect(reden('d').value).toBe('Synthetisch: er is geen mantelzorger.');
    expect(inhoud('d').value).toBe('');
    expect(inhoud('f').value).toBe('');
    expect(herkomst('e').value).toBe('');
    expect(waarde('Laatst opgeslagen')).toBe('12 november 2026 om 10:15');
  });

  it('opslaan stuurt alle zeven onderwerpen zoals ze op het scherm staan, met de CSRF-header', async () => {
    bewaar(() => ({ status: 200, lichaam: concept }));
    await open();

    fireEvent.change(inhoud('f'), { target: { value: 'Synthetisch: samen met de huisarts.' } });
    fireEvent.change(herkomst('f'), { target: { value: 'gesprek' } });
    fireEvent.click(nietVanToepassing('g'));
    fireEvent.change(reden('g'), { target: { value: 'Synthetisch: geen kosten.' } });
    opslaan();

    expect((await screen.findByText('Het concept is opgeslagen.')).closest('[role="status"]')).not.toBeNull();
    expect(opgeslagen).toHaveLength(1);
    expect(opgeslagen[0]?.onderwerpen).toEqual([
      { letter: 'a', inhoud: concept.onderwerpen[0]?.inhoud, herkomst: 'gesprek op 12 november 2026' },
      {
        letter: 'b',
        inhoud: 'Synthetisch: met een tweede trapleuning lukt de trap misschien zelf.',
        herkomst: 'gesprek',
      },
      { letter: 'c', inhoud: 'Synthetisch: een buurman helpt eens per week.', herkomst: 'hulpvraag' },
      {
        letter: 'd',
        inhoud: '',
        nietVanToepassing: { reden: 'Synthetisch: er is geen mantelzorger.' },
        herkomst: 'gesprek',
      },
      { letter: 'e', inhoud: 'Synthetisch: de boodschappendienst van het wijkcentrum.', herkomst: '' },
      { letter: 'f', inhoud: 'Synthetisch: samen met de huisarts.', herkomst: 'gesprek' },
      { letter: 'g', inhoud: '', nietVanToepassing: { reden: 'Synthetisch: geen kosten.' }, herkomst: '' },
    ]);
    const put = bff.verzoeken.find((v) => v.methode === 'PUT');
    expect(put?.headers.get('x-werkplek')).toBe('1');
    expect(put?.headers.get('content-type')).toBe('application/json');
  });

  it('na het opslaan staat er wat de API teruggaf (de API haalt spaties weg), met het nieuwe tijdstip', async () => {
    bewaar(() => ({
      status: 200,
      lichaam: { ...verstrekt, status: 'concept', bijgewerkt: '2026-11-16T13:05:00.000Z', versies: [] },
    }));
    await open();

    fireEvent.change(inhoud('g'), { target: { value: '  Synthetisch: een eigen bijdrage volgens de verordening.  ' } });
    opslaan();

    await screen.findByText('Het concept is opgeslagen.');
    expect(inhoud('g').value).toBe('Synthetisch: een eigen bijdrage volgens de verordening.');
    expect(nietVanToepassing('f').checked).toBe(true);
    expect(waarde('Laatst opgeslagen')).toBe('16 november 2026 om 14:05');
  });

  it('niet van toepassing uitzetten: de reden gaat niet mee', async () => {
    bewaar(() => ({ status: 200, lichaam: concept }));
    await open();

    fireEvent.click(nietVanToepassing('d'));
    expect(onderwerp('d').queryByRole('textbox', { name: 'Reden onderwerp d' })).toBeNull();
    opslaan();

    await screen.findByText('Het concept is opgeslagen.');
    expect(opgeslagen[0]?.onderwerpen[3]).toEqual({ letter: 'd', inhoud: '', herkomst: 'gesprek' });
  });

  it('inhoud én niet van toepassing: beide gaan mee, de API beslist (R-012)', async () => {
    bewaar(() => ({
      status: 422,
      lichaam: { statusCode: 422, message: 'onderwerp d heeft inhoud én niet van toepassing' },
    }));
    await open();

    fireEvent.change(inhoud('d'), { target: { value: 'Synthetisch: toch een mantelzorger.' } });
    opslaan();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het concept is niet opgeslagen: onderwerp d heeft inhoud én niet van toepassing.',
    );
    expect(opgeslagen[0]?.onderwerpen[3]).toEqual({
      letter: 'd',
      inhoud: 'Synthetisch: toch een mantelzorger.',
      nietVanToepassing: { reden: 'Synthetisch: er is geen mantelzorger.' },
      herkomst: 'gesprek',
    });
    expect(inhoud('d').value).toBe('Synthetisch: toch een mantelzorger.');
  });

  it('tijdens het opslaan: de knop is uitgeschakeld en een tweede klik stuurt niets (één klik, één auditregel)', async () => {
    // Elk PUT-verzoek wacht tot de test het loslaat; de teller telt ze bij het versturen.
    const wachtend: (() => void)[] = [];
    bewaar(() => ({ status: 200, lichaam: concept }));
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'PUT') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    await open();
    const knop = screen.getByRole('button', { name: 'Opslaan' });

    opslaan();
    opslaan();
    // NL Design System schakelt de knop uit met aria-disabled; het scherm negeert de klik zelf.
    expect(knop.getAttribute('aria-disabled')).toBe('true');
    await waitFor(() => expect(wachtend).toHaveLength(1));
    for (const los of wachtend) los();
    await screen.findByText('Het concept is opgeslagen.');

    expect(wachtend).toHaveLength(1);
    expect(opgeslagen).toHaveLength(1);
    expect(knop.getAttribute('aria-disabled')).not.toBe('true');
  });
});

describe('tijdens het opslaan (dreigingsmodel verslag T2)', () => {
  it('de velden staan op alleen-lezen: wat je dan typt, gaat niet stil verloren', async () => {
    const wachtend: (() => void)[] = [];
    bewaar(() => ({ status: 200, lichaam: concept }));
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'PUT') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    await open();

    opslaan();
    await waitFor(() => expect(wachtend).toHaveLength(1));
    expect(inhoud('g').readOnly).toBe(true);
    expect(herkomst('g').readOnly).toBe(true);
    expect(reden('d').readOnly).toBe(true);
    fireEvent.change(inhoud('g'), { target: { value: 'Synthetisch: getypt tijdens het opslaan.' } });
    fireEvent.click(nietVanToepassing('f'));
    expect(inhoud('g').value).toBe('');
    expect(nietVanToepassing('f').checked).toBe(false);

    for (const los of wachtend) los();
    await screen.findByText('Het concept is opgeslagen.');
    expect(inhoud('g').readOnly).toBe(false);
    fireEvent.change(inhoud('g'), { target: { value: 'Synthetisch: na het opslaan.' } });
    expect(inhoud('g').value).toBe('Synthetisch: na het opslaan.');
  });
});

describe('een vol verslag (plan stap 2)', () => {
  it('zeven keer 10.000 tekens met accenten en regeleinden gaan ongewijzigd in het verzoek', async () => {
    bewaar(() => ({ status: 200, lichaam: concept }));
    bff.routes[`GET ${PAD}`] = ok(geenVerslag);
    await open();
    // Dezelfde tekst als de integratietest van de BFF (`apps/bff/src/inloggen.integratie.test.ts`): vooral tekens van
    // 3 bytes, samen ruim 100 kB.
    const regel = `Synthetisch: één café, ’s ochtends geëvalueerd — ${'€'.repeat(40)}\n`;
    const vol = Object.fromEntries(
      LETTERS.map((letter) => [letter, `${letter}: ${regel.repeat(200)}`.slice(0, 10_000)]),
    ) as Record<(typeof LETTERS)[number], string>;

    for (const letter of LETTERS) fireEvent.change(inhoud(letter), { target: { value: vol[letter] } });
    opslaan();

    await screen.findByText('Het concept is opgeslagen.');
    expect(opgeslagen[0]?.onderwerpen.map((o) => [o.letter, o.inhoud])).toEqual(LETTERS.map((l) => [l, vol[l]]));
    expect(opgeslagen[0]?.onderwerpen.every((o) => o.inhoud.length === 10_000)).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(opgeslagen[0])).length).toBeGreaterThan(100 * 1024);
  });
});

describe('opslaan lukt niet', () => {
  beforeEach(async () => {
    await open();
    fireEvent.change(inhoud('f'), { target: { value: 'Synthetisch: nog niet opgeslagen.' } });
  });

  it('sessie verlopen (401): de tekst blijft staan, en na opnieuw inloggen lukt opslaan alsnog (AUD-064)', async () => {
    bewaar(() => ({ status: 401 }));
    opslaan();
    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toContain('Je sessie is verlopen; het concept is niet opgeslagen.');
    expect(within(fout).getByRole('link', { name: 'log opnieuw in in een nieuw tabblad' }).getAttribute('target')).toBe(
      '_blank',
    );
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
    expect(inhoud('f').readOnly).toBe(false);

    bewaar(() => ({ status: 200, lichaam: concept }));
    opslaan();
    await screen.findByText('Het concept is opgeslagen.');
    expect(opgeslagen.at(-1)?.onderwerpen.find((o) => o.letter === 'f')?.inhoud).toBe(
      'Synthetisch: nog niet opgeslagen.',
    );
  });

  it('sessie verlopen bij het vergelijken (401): de tekst blijft staan, zonder de tekst van een ander', async () => {
    bewaar(() => ({ status: 409, lichaam: { reden: 'concept veranderd' } }));
    bff.routes[`GET ${PAD}`] = () => ({ status: 401 });
    opslaan();
    expect((await screen.findByRole('alert')).textContent).toContain('Je sessie is verlopen');
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
    expect(screen.queryByRole('button', { name: 'Verder met mijn invoer' })).toBeNull();
  });

  it.each([403, 404])('toegang vervallen (%i): verberg de dossierinhoud', async (status) => {
    bewaar(() => ({ status }));
    opslaan();
    expect((await screen.findByRole('alert')).textContent).toContain('geen toegang meer');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('verbergt ook de eigen invoer als de toegang bij vergelijken vervalt', async () => {
    bewaar(() => ({ status: 409, lichaam: { reden: 'concept veranderd' } }));
    bff.routes[`GET ${PAD}`] = () => ({ status: 404 });
    opslaan();
    expect((await screen.findByRole('alert')).textContent).toContain('geen toegang meer');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('bewaart de invoer bij een conflict en vergelijkt zonder tweede PUT', async () => {
    bewaar(() => ({ status: 409, lichaam: { reden: 'concept veranderd' } }));
    bff.routes[`GET ${PAD}`] = ok({ ...concept, conceptversie: 2 });
    opslaan();
    const hervat = await screen.findByRole('button', { name: 'Verder met mijn invoer' });
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
    fireEvent.click(hervat);
    expect(opgeslagen).toHaveLength(1);
    bewaar(() => ({ status: 200, lichaam: { ...concept, conceptversie: 3 } }));
    opslaan();
    await screen.findByText('Het concept is opgeslagen.');
    expect(opgeslagen).toMatchObject([{ conceptversie: 1 }, { conceptversie: 2 }]);
  });

  it('een 422 zonder leesbare reden', async () => {
    bewaar(() => ({ status: 422, lichaam: { iets: 'anders' } }));
    opslaan();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het concept is niet opgeslagen: de invoer klopt niet.',
    );
  });

  it('even bezet (503 met Retry-After, ADR-0033)', async () => {
    bewaar(() => ({ status: 503, lichaam: { statusCode: 503, message: 'Even bezet, probeer het zo opnieuw' } }));
    opslaan();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Even bezet, probeer het zo opnieuw. Het concept is nog niet opgeslagen.',
    );
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
  });

  it('een andere fout (500): opnieuw proberen', async () => {
    bewaar(() => ({ status: 500 }));
    opslaan();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Het concept kon niet worden opgeslagen. Probeer het opnieuw.',
    );
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
  });

  it('te groot voor de BFF of de API (413): teksten korter maken, niet opnieuw proberen', async () => {
    bewaar(() => ({ status: 413 }));
    opslaan();

    const fout = (await screen.findByRole('alert')).textContent;
    expect(fout).toContain('Het concept is niet opgeslagen: het is te groot om op te slaan.');
    expect(fout).toContain('maak lange teksten korter');
    expect(fout).not.toContain('Probeer het opnieuw');
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
  });

  it('de API neemt de vorm niet aan (400, zoals een tekst boven de grens van het verzoek)', async () => {
    bewaar(() => ({ status: 400, lichaam: { statusCode: 400, message: 'Ongeldig verzoek' } }));
    opslaan();

    const fout = (await screen.findByRole('alert')).textContent;
    expect(fout).toContain('Het concept is niet opgeslagen: de invoer is niet aangenomen');
    expect(fout).toContain('maak lange teksten korter');
    expect(fout).not.toContain('Probeer het opnieuw');
    expect(inhoud('f').value).toBe('Synthetisch: nog niet opgeslagen.');
  });

  it('daarna wel: de fout gaat weg', async () => {
    bewaar(() => ({ status: 500 }));
    opslaan();
    await screen.findByRole('alert');

    bewaar(() => ({ status: 200, lichaam: concept }));
    opslaan();

    await screen.findByText('Het concept is opgeslagen.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('gedeeld met de inwoner: op slot ([P] in het plan; R-014, R-017)', () => {
  it('de status zegt het, en dat een nieuwe versie alleen met een correctieverzoek komt', async () => {
    bff.routes[`GET ${PAD}`] = ok(verstrekt);
    await open();

    expect(waarde('Status van het verslag')).toBe('gedeeld met de inwoner');
    expect(waarde('Versie')).toBe('1');
    expect(waarde('Gedeeld op')).toBe('12 november 2026 om 11:15');
    expect(screen.getByText(/Een nieuwe versie komt er alleen met een correctieverzoek/)).toBeDefined();
    expect(screen.queryByText('P-1')).toBeNull();
  });

  it('geen knop om te delen', async () => {
    bff.routes[`GET ${PAD}`] = ok(verstrekt);
    await open();

    expect(screen.queryByRole('region', { name: 'Delen met de inwoner' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delen met de inwoner' })).toBeNull();
  });

  it('te lezen, niet te wijzigen: alleen-lezen, het keuzevakje uit en geen knop Opslaan', async () => {
    bff.routes[`GET ${PAD}`] = ok(verstrekt);
    await open();

    for (const letter of LETTERS) {
      expect(inhoud(letter).readOnly).toBe(true);
      expect(herkomst(letter).readOnly).toBe(true);
      expect(nietVanToepassing(letter).disabled).toBe(true);
    }
    expect(reden('d').readOnly).toBe(true);
    expect(inhoud('a').value).toBe('Synthetisch: de inwoner wil weer zelf boodschappen doen.');
    fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: na het delen veranderd.' } });
    expect(inhoud('a').value).toBe('Synthetisch: de inwoner wil weer zelf boodschappen doen.');
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.methode === 'PUT')).toEqual([]);
  });
});

describe('delen met de inwoner (R-014; plan stap 3)', () => {
  const DELEN = `POST ${PAD}/verstrekken`;
  const delen = () => fireEvent.click(screen.getByRole('button', { name: 'Delen met de inwoner' }));
  const jaDelen = () => fireEvent.click(screen.getByRole('button', { name: 'Ja, delen' }));
  const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST');
  const gets = () => bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD);

  /** Een route voor delen met dit antwoord. */
  const deelt = (route: Route) => {
    bff.routes[DELEN] = route;
  };

  beforeEach(() => {
    bff.routes[`GET ${PAD}`] = ok(volledig);
  });

  it('een eigen blok met uitleg en een knop; nog geen versie', async () => {
    await open();

    const blok = within(screen.getByRole('region', { name: 'Delen met de inwoner' }));
    expect(blok.getByText(/Delen verstrekt het opgeslagen verslag aan de inwoner/)).toBeDefined();
    expect(blok.getByText(/kan niet worden teruggedraaid/)).toBeDefined();
    expect(blok.getByRole('button', { name: 'Delen met de inwoner' })).toBeDefined();
    expect(waarde('Versie')).toBeUndefined();
  });

  it('eerst bevestigen: de knop alleen stuurt niets; de vraag krijgt de focus', async () => {
    deelt(ok(gedeeld));
    await open();

    delen();

    const vraag = screen.getByRole('heading', { level: 3, name: 'Het opgeslagen verslag delen?' });
    expect(document.activeElement).toBe(vraag);
    expect(screen.getByText(/De inwoner leest het daarna in het portaal/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Annuleren' })).toBeDefined();
    expect(posts()).toEqual([]);
  });

  it('annuleren: niets gestuurd, de focus terug op de knop', async () => {
    deelt(ok(gedeeld));
    await open();

    delen();
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('button', { name: 'Ja, delen' })).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delen met de inwoner' })),
    );
    expect(posts()).toEqual([]);
  });

  it('bevestigd: één POST met het concept zoals opgehaald en de CSRF-header; daarna de versie en de dag, en op slot', async () => {
    deelt(ok(gedeeld));
    await open();

    delen();
    jaDelen();

    const bevestiging = await screen.findByText(
      'Het verslag is gedeeld met de inwoner: versie 1, op 16 november 2026 om 14:05.',
    );
    expect(bevestiging.closest('[role="status"]')).not.toBeNull();
    expect(posts().map((v) => v.pad)).toEqual([`${PAD}/verstrekken`]);
    expect(posts()[0]?.headers.get('x-werkplek')).toBe('1');
    // Besluit B5 (#257): `bijgewerkt` van het concept zoals het scherm het ophaalde.
    expect(posts()[0]?.body).toEqual({ bijgewerkt: volledig.bijgewerkt });
    expect(waarde('Status van het verslag')).toBe('gedeeld met de inwoner');
    expect(waarde('Versie')).toBe('1');
    expect(waarde('Gedeeld op')).toBe('16 november 2026 om 14:05');
    // Op slot zoals na het laden van een gedeeld verslag, zonder het verslag opnieuw op te halen (één auditregel).
    expect(inhoud('a').readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Delen met de inwoner' })).toBeNull();
    expect(screen.getByText(/Een nieuwe versie komt er alleen met een correctieverzoek/)).toBeDefined();
    expect(gets()).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('P-1')).toBeNull();
  });

  // De API rekent met de peildatum (R-002): uitgevoerd is het onderzoek pas vanaf de dag van verstrekken, in Nederlandse tijd.
  it.each([
    ['', '2026-11-16T13:05:00.000Z', true],
    ['?peildatum=2026-11-16', '2026-11-16T13:05:00.000Z', true],
    ['?peildatum=2026-11-15', '2026-11-16T13:05:00.000Z', false],
    ['?peildatum=2026-11-16', '2026-11-16T23:30:00.000Z', false],
  ])(
    'na delen de termijn in de kop, met "%s" en gedeeld op %s: uitgevoerd is %s',
    async (zoek, verstrektOp, uitgevoerd) => {
      deelt(ok({ ...gedeeld, verstrektOp }));
      await open(zoek);
      const kop = screen.getByRole('heading', { level: 1 }).closest('.zaakkop');
      expect(kop?.textContent).not.toContain('onderzoek uitgevoerd');

      delen();
      jaDelen();

      await screen.findByText(/^Het verslag is gedeeld met de inwoner/);
      expect(kop?.textContent?.includes('onderzoek uitgevoerd')).toBe(uitgevoerd);
    },
  );

  it('met wijzigingen die nog niet zijn opgeslagen: eerst opslaan, geen vraag en niets gestuurd', async () => {
    deelt(ok(gedeeld));
    bewaar(() => ({ status: 200, lichaam: volledig }));
    await open();

    fireEvent.change(inhoud('b'), { target: { value: 'Synthetisch: nog niet opgeslagen.' } });
    delen();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Sla het verslag eerst op. Delen deelt wat is opgeslagen, en op het scherm staan wijzigingen die nog niet zijn opgeslagen.',
    );
    expect(screen.queryByRole('button', { name: 'Ja, delen' })).toBeNull();
    expect(posts()).toEqual([]);

    // Na het opslaan staat er wat de API teruggaf: niets meer dat nog niet is opgeslagen, dus delen kan weer.
    opslaan();
    await screen.findByText('Het concept is opgeslagen.');
    delen();
    expect(screen.getByRole('button', { name: 'Ja, delen' })).toBeDefined();
  });

  it('niet van toepassing aan en weer uit met dezelfde reden is geen wijziging', async () => {
    await open();

    fireEvent.click(nietVanToepassing('d'));
    fireEvent.click(nietVanToepassing('d'));
    delen();

    expect(screen.getByRole('button', { name: 'Ja, delen' })).toBeDefined();
  });

  it('gewijzigd terwijl de vraag openstaat: bij ja eerst opslaan, niets gestuurd', async () => {
    deelt(ok(gedeeld));
    await open();

    delen();
    fireEvent.change(inhoud('b'), { target: { value: 'Synthetisch: na de vraag gewijzigd.' } });
    jaDelen();

    expect((await screen.findByRole('alert')).textContent).toMatch(/^Sla het verslag eerst op\./);
    expect(posts()).toEqual([]);
  });

  it('tijdens het delen: alleen-lezen, en een tweede klik stuurt niets', async () => {
    const wachtend: (() => void)[] = [];
    deelt(ok(gedeeld));
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'POST') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    await open();

    delen();
    jaDelen();
    jaDelen();
    await waitFor(() => expect(wachtend).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Ja, delen' }).getAttribute('aria-disabled')).toBe('true');
    expect(inhoud('b').readOnly).toBe(true);
    fireEvent.change(inhoud('b'), { target: { value: 'Synthetisch: getypt tijdens het delen.' } });
    expect(inhoud('b').value).toBe(volledig.onderwerpen[1]?.inhoud);

    for (const los of wachtend) los();
    await screen.findByText(/^Het verslag is gedeeld met de inwoner/);
    expect(wachtend).toHaveLength(1);
    expect(posts()).toHaveLength(1);
  });

  describe('geweigerd: het scherm leest de reden, niet de zin (besluit 1)', () => {
    it('lege onderwerpen: een samenvatting, en per leeg onderwerp de fout aan het veld; de focus op het eerste', async () => {
      bff.routes[`GET ${PAD}`] = ok(concept);
      deelt(() => ({ status: 422, lichaam: legeOnderwerpen }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: onderwerp f en g zijn leeg. Vul bij elk onderwerp de inhoud in, of kies niet van toepassing met een reden, en sla het verslag op.',
      );
      for (const letter of ['f', 'g']) {
        expect(inhoud(letter).getAttribute('aria-invalid')).toBe('true');
        expect(inhoud(letter).getAttribute('aria-describedby')).toBe(`inhoud-${letter}-uitleg inhoud-${letter}-fout`);
        expect(document.getElementById(`inhoud-${letter}-fout`)?.textContent).toBe(
          'Dit onderwerp is leeg. Vul de inhoud in, of kies niet van toepassing met een reden.',
        );
      }
      for (const letter of ['a', 'b', 'c', 'd', 'e']) expect(inhoud(letter).getAttribute('aria-invalid')).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(inhoud('f')));
      expect(screen.queryByText(/Ongeldige invoer/)).toBeNull();
      // Niet gedeeld: het formulier blijft open.
      expect(inhoud('f').readOnly).toBe(false);
      expect(screen.getByRole('button', { name: 'Delen met de inwoner' })).toBeDefined();
    });

    it('één leeg onderwerp: enkelvoud', async () => {
      deelt(() => ({ status: 422, lichaam: { ...legeOnderwerpen, leeg: ['g'] } }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toMatch(
        /^Het verslag is niet gedeeld: onderwerp g is leeg\./,
      );
    });

    it('na opslaan gaan de fouten aan de velden weg', async () => {
      bff.routes[`GET ${PAD}`] = ok(concept);
      deelt(() => ({ status: 422, lichaam: legeOnderwerpen }));
      bewaar(() => ({ status: 200, lichaam: volledig }));
      await open();
      delen();
      jaDelen();
      await screen.findByRole('alert');

      opslaan();

      await screen.findByText('Het concept is opgeslagen.');
      expect(inhoud('f').getAttribute('aria-invalid')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('geen instemming met berichten via het portaal: een vaste zin', async () => {
      deelt(() => ({ status: 422, lichaam: geenInstemming }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: de inwoner heeft niet ingestemd met berichten via het portaal. Delen per post kan nog niet.',
      );
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delen met de inwoner' })),
      );
    });

    it('nog geen verslag: een vaste zin', async () => {
      bff.routes[`GET ${PAD}`] = ok(geenVerslag);
      deelt(() => ({ status: 422, lichaam: zonderVerslag }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: er is nog niets opgeslagen. Vul het verslag in en sla het op.',
      );
    });

    it('een reden die het scherm niet kent: een algemene zin, niet de zin van de API', async () => {
      deelt(() => ({ status: 422, lichaam: { ...geenInstemming, reden: 'iets nieuws' } }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld. Controleer of elk onderwerp klopt, sla het verslag op en probeer het opnieuw.',
      );
    });

    it('leeg onderwerp zonder letters: de algemene zin', async () => {
      deelt(() => ({ status: 422, lichaam: { ...legeOnderwerpen, leeg: [] } }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toMatch(/^Het verslag is niet gedeeld\. Controleer/);
      expect(inhoud('f').getAttribute('aria-invalid')).toBeNull();
    });
  });

  describe('andere uitkomsten', () => {
    it('het concept is intussen elders opgeslagen (409, B5): opnieuw opgehaald, dat staat er nu; niets gedeeld', async () => {
      const elders: Verslag = {
        ...volledig,
        bijgewerkt: '2026-11-16T13:10:00.000Z',
        onderwerpen: volledig.onderwerpen.map((o) =>
          o.letter === 'a' ? { ...o, inhoud: 'Synthetisch: in een ander tabblad aangepast.' } : o,
        ),
      };
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () => ({
        status: 200,
        lichaam: structuredClone(opgehaald++ === 0 ? volledig : elders),
      });
      deelt(() => ({ status: 409, lichaam: conceptVeranderd }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: het is intussen opgeslagen, in een ander tabblad of door een collega. Hierboven staat nu wat er is opgeslagen. Lees het na en deel het opnieuw als het klopt.',
      );
      expect(inhoud('a').value).toBe('Synthetisch: in een ander tabblad aangepast.');
      expect(waarde('Status van het verslag')).toBe('concept, nog niet gedeeld met de inwoner');
      expect(gets()).toHaveLength(2);
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delen met de inwoner' })),
      );

      // Opnieuw delen stuurt het concept zoals het nu is opgehaald.
      deelt(ok(gedeeld));
      delen();
      jaDelen();
      await screen.findByText(/^Het verslag is gedeeld met de inwoner/);
      expect(posts().map((v) => v.body)).toEqual([
        { bijgewerkt: volledig.bijgewerkt },
        { bijgewerkt: '2026-11-16T13:10:00.000Z' },
      ]);
    });

    it('al gedeeld (409): het verslag opnieuw ophalen, en dan op slot met de versie', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () => ({
        status: 200,
        lichaam: structuredClone(opgehaald++ === 0 ? volledig : verstrekt),
      });
      deelt(() => ({ status: 409, lichaam: { statusCode: 409, message: 'Het verslag is al verstrekt' } }));
      await open();

      delen();
      jaDelen();

      expect(
        (await screen.findByText('Het verslag was al gedeeld met de inwoner; het is opnieuw opgehaald.')).closest(
          '[role="status"]',
        ),
      ).not.toBeNull();
      await waitFor(() => expect(waarde('Versie')).toBe('1'));
      expect(gets()).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    });

    it('de zaak is gesloten (409, R-092 van wmo-aanvraag): eerst weer openen', async () => {
      deelt(() => ({ status: 409, lichaam: { statusCode: 409, reden: 'zaak gesloten' } }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: de zaak is gesloten. Open haar eerst weer, vanaf het overzicht.',
      );
    });

    it('even bezet (503 met Retry-After): niet gedeeld, opnieuw proberen over zoveel seconden', async () => {
      deelt(() => ({ status: 503, lichaam: { statusCode: 503 }, headers: { 'Retry-After': '2' } }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'De melding is even bezet. Het verslag is niet gedeeld; probeer het over 2 seconden opnieuw.',
      );
      expect(screen.getByRole('button', { name: 'Delen met de inwoner' })).toBeDefined();
      expect(gets()).toHaveLength(1);
    });

    it('even bezet zonder Retry-After: zo opnieuw', async () => {
      deelt(() => ({ status: 503 }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'De melding is even bezet. Het verslag is niet gedeeld; probeer het zo opnieuw.',
      );
    });

    it('niet gevonden of niet meer aan jou toegewezen (404)', async () => {
      deelt(() => ({ status: 404 }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag is niet gedeeld: deze melding is niet gevonden of niet (meer) aan jou toegewezen.',
      );
    });

    it('de sessie is verlopen (401): opnieuw inloggen in een nieuw tabblad', async () => {
      deelt(() => ({ status: 401 }));
      await open();

      delen();
      jaDelen();

      const fout = await screen.findByRole('alert');
      expect(fout.textContent).toContain('Je sessie is verlopen; het verslag is niet gedeeld.');
      expect(
        within(fout).getByRole('link', { name: 'log opnieuw in in een nieuw tabblad' }).getAttribute('target'),
      ).toBe('_blank');
    });

    it('geen duidelijk antwoord (504) en niet gedeeld: opnieuw opgehaald, dat zegt het scherm; de focus op de knop', async () => {
      deelt(() => ({ status: 504 }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Er kwam geen duidelijk antwoord. Het verslag is opnieuw opgehaald en is niet gedeeld; probeer het opnieuw.',
      );
      expect(gets()).toHaveLength(2);
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Delen met de inwoner' })),
      );
    });

    it('geen duidelijk antwoord (504), maar toch gedeeld: de bevestiging, op slot, de focus erop (review #247, M2)', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () => ({
        status: 200,
        lichaam: structuredClone(opgehaald++ === 0 ? volledig : verstrekt),
      });
      deelt(() => ({ status: 504 }));
      await open();

      delen();
      jaDelen();

      const bevestiging = await screen.findByText(
        'Er kwam geen duidelijk antwoord, maar het verslag is gedeeld met de inwoner; het is opnieuw opgehaald.',
      );
      expect(bevestiging.closest('[role="status"]')).not.toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(waarde('Versie')).toBe('1');
      expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(bevestiging));
    });

    it('geen duidelijk antwoord, en opnieuw ophalen lukt ook niet: niet zeker; de focus op de kop', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () =>
        opgehaald++ === 0 ? { status: 200, lichaam: structuredClone(volledig) } : { status: 500 };
      deelt(() => ({ status: 502 }));
      await open();

      delen();
      jaDelen();

      expect(
        await screen.findByText(
          'Het is niet zeker of het verslag is gedeeld: er kwam geen duidelijk antwoord, en het verslag kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien of het gedeeld is.',
        ),
      ).toBeDefined();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: /^Melding.*, verslag$/ })),
      );
    });

    it('na een geslaagd delen staat de focus op de bevestiging', async () => {
      deelt(ok(gedeeld));
      await open();

      delen();
      jaDelen();

      const bevestiging = await screen.findByText(/^Het verslag is gedeeld met de inwoner/);
      await waitFor(() => expect(document.activeElement).toBe(bevestiging));
    });

    it('na al gedeeld (409) staat de focus op de bevestiging', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () => ({
        status: 200,
        lichaam: structuredClone(opgehaald++ === 0 ? volledig : verstrekt),
      });
      deelt(() => ({ status: 409 }));
      await open();

      delen();
      jaDelen();

      const bevestiging = await screen.findByText(/^Het verslag was al gedeeld met de inwoner/);
      await waitFor(() => expect(document.activeElement).toBe(bevestiging));
    });

    it('een andere fout (500): opnieuw proberen', async () => {
      deelt(() => ({ status: 500 }));
      await open();

      delen();
      jaDelen();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het verslag kon niet worden gedeeld. Probeer het opnieuw.',
      );
      expect(gets()).toHaveLength(1);
    });

    it('opslaan na een weigering haalt de melding over delen weg', async () => {
      deelt(() => ({ status: 500 }));
      bewaar(() => ({ status: 200, lichaam: volledig }));
      await open();
      delen();
      jaDelen();
      await screen.findByRole('alert');

      opslaan();

      await screen.findByText('Het concept is opgeslagen.');
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });
});

describe('wegklikken met wijzigingen die nog niet zijn opgeslagen (#272)', () => {
  /** Of de browser zou vragen of je de pagina wilt verlaten: een listener op `beforeunload` houdt hem tegen. */
  const vraagtBijWeggaan = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

  it('niets gewijzigd: geen vraag', async () => {
    await open();

    expect(vraagtBijWeggaan()).toBe(false);
  });

  it('een wijziging: de vraag; weer terug naar wat is opgeslagen: geen vraag meer', async () => {
    await open();
    const was = inhoud('f').value;

    fireEvent.change(inhoud('f'), { target: { value: 'Synthetisch: samen met de huisarts.' } });
    expect(vraagtBijWeggaan()).toBe(true);

    fireEvent.change(inhoud('f'), { target: { value: was } });
    expect(vraagtBijWeggaan()).toBe(false);
  });

  it('niet van toepassing aan: ook een wijziging', async () => {
    await open();

    fireEvent.click(nietVanToepassing('g'));

    expect(vraagtBijWeggaan()).toBe(true);
  });

  it('na opslaan geen vraag meer; lukt opslaan niet, dan blijft de vraag', async () => {
    bewaar(() => ({ status: 500 }));
    await open();
    fireEvent.change(herkomst('e'), { target: { value: 'gesprek' } });

    opslaan();
    await screen.findByText('Het concept kon niet worden opgeslagen. Probeer het opnieuw.');
    expect(vraagtBijWeggaan()).toBe(true);

    bewaar(() => ({
      status: 200,
      lichaam: {
        ...concept,
        bijgewerkt: '2026-11-16T13:05:00.000Z',
        onderwerpen: concept.onderwerpen.map((o) => (o.letter === 'e' ? { ...o, herkomst: 'gesprek' } : o)),
      },
    }));
    opslaan();
    await screen.findByText('Het concept is opgeslagen.');
    // De melding staat er voor het effect de luisteraar weghaalt: wacht daarop.
    await waitFor(() => expect(vraagtBijWeggaan()).toBe(false));
  });

  it('gedeeld en op slot: geen vraag', async () => {
    bff.routes[`GET ${PAD}`] = ok(verstrekt);
    await open();

    expect(vraagtBijWeggaan()).toBe(false);
  });
});

describe('geen verslag te zien', () => {
  it('niet gevonden of niet aan jou toegewezen: een melding, geen onderwerpen en geen knop', async () => {
    bff.routes[`GET ${PAD}`] = () => ({ status: 404 });
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Deze melding is niet gevonden');
    expect(screen.getByRole('heading', { level: 1, name: /^Melding.*, verslag$/ })).toBeDefined();
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    bff.routes[`GET ${PAD}`] = () => ({ status: 500 });
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Het verslag kon niet worden opgehaald');
  });

  it('een antwoord dat niet bij het schema past: een foutmelding, geen half formulier', async () => {
    bff.routes[`GET ${PAD}`] = ok({ ...geenVerslag, onderwerpen: [{ letter: 'h' }] });
    window.history.replaceState({}, '', '/meldingen/M-1/verslag');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Het verslag kon niet worden opgehaald');
    expect(screen.queryByRole('region')).toBeNull();
  });
});
