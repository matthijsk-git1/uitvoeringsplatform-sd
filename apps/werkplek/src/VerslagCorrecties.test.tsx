import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { OnderwerpInvoer } from './bff/verslag';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { conceptVeranderd } from './voorbeelden/concept-veranderd';
import { nietOvergenomen } from './voorbeelden/niet-overgenomen';
import { versie2 } from './voorbeelden/verschillen';
import {
  geenInstemming,
  geenWijziging,
  legeOnderwerpen,
  onbekendOnderwerp,
  ongeldigOnderwerp,
} from './voorbeelden/niet-gedeeld';
import { metOpenCorrectie, naCorrecties, verstrekt } from './voorbeelden/verslag';
import { verwerkt } from './voorbeelden/verwerkt';

// Het verslag van het onderzoek (W4) na het delen: de versies met de reactie van de inwoner (R-015), en de
// correctieverzoeken met hun afhandeling (R-017): verwerken in een nieuwe versie, of niet overnemen met een uitleg
// (plan-werkplek-zaak-en-verslag.md, stap 4).

const bff = gebruikNepBff();
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
const PAD = '/api/meldingen/M-1/verslag';
const VERWERKEN = `POST ${PAD}/correcties/CV-2/verwerken`;
const NIET_OVERNEMEN = `POST ${PAD}/correcties/CV-2/niet-overnemen`;
const VERZOEK = 'Correctieverzoek van 13 november 2026 om 09:40';

/** Opent het verslag en wacht tot de onderwerpen er staan. */
async function open(achter = ''): Promise<void> {
  window.history.replaceState({}, '', `/meldingen/M-1/verslag${achter}`);
  render(<App />);
  await screen.findByRole('region', { name: 'Onderwerp a' });
}

const onderwerp = (letter: string) => within(screen.getByRole('region', { name: `Onderwerp ${letter}` }));
const inhoud = (letter: string) =>
  onderwerp(letter).getByRole('textbox', { name: `Inhoud onderwerp ${letter}` }) as HTMLTextAreaElement;
const verzoek = (naam = VERZOEK) => within(screen.getByRole('region', { name: naam }));

/** De waarde naast een begrip in een gegevenslijst, in een deel van het scherm of op het hele scherm. */
const waarde = (begrip: string, binnen: HTMLElement = document.body): string | null | undefined =>
  within(binnen)
    .getAllByRole('term')
    .find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;

const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST');
const gets = () => bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad === PAD);

/** Eerst GET met dit verslag, daarna met het tweede (opnieuw ophalen na 409 of geen duidelijk antwoord). */
function eerstDanDaarna(eerst: unknown, daarna: unknown) {
  let opgehaald = 0;
  bff.routes[`GET ${PAD}`] = () => ({ status: 200, lichaam: structuredClone(opgehaald++ === 0 ? eerst : daarna) });
}

beforeEach(() => {
  bff.ingelogd();
  bff.routes[`GET ${PAD}`] = ok(metOpenCorrectie);
});

describe('wat veranderde in een versie (R-017, #273)', () => {
  const VERSCHILLEN = `GET ${PAD}/versies/2/verschillen`;
  const blok = () => screen.getByText(/^Wat veranderde in versie 2/).closest('details') as HTMLDetailsElement;
  /** Opent of sluit het uitklapblok, zoals een klik op de samenvatting; de browser stuurt dan zelf `toggle`. */
  const wissel = (open: boolean) => {
    blok().open = open;
  };
  const verschilGets = () => bff.verzoeken.filter((v) => v.methode === 'GET' && v.pad.endsWith('/verschillen'));

  beforeEach(() => {
    bff.routes[`GET ${PAD}`] = ok(naCorrecties);
  });

  it('een blok per versie vanaf 2, dicht, met het correctieverzoek; nog niets opgehaald', async () => {
    await open();

    expect(screen.getAllByText(/^Wat veranderde in versie/).map((s) => s.textContent)).toEqual([
      'Wat veranderde in versie 2 (correctieverzoek van 13 november 2026 om 09:40)',
    ]);
    expect(blok().open).toBe(false);
    expect(verschilGets()).toEqual([]);
  });

  it('openen: één verzoek; het veranderde onderwerp met was en werd, de rest op één regel', async () => {
    bff.routes[VERSCHILLEN] = ok(versie2);
    await open();

    wissel(true);

    const kop = await screen.findByRole('heading', { name: 'Onderwerp a: veranderd' });
    const onderwerp = kop.parentElement as HTMLElement;
    expect(
      within(onderwerp)
        .getAllByRole('term')
        .map((t) => t.textContent),
    ).toEqual(['Was (versie 1)', 'Werd (versie 2)']);
    expect(
      within(onderwerp)
        .getAllByRole('definition')
        .map((d) => d.textContent),
    ).toEqual([
      'Synthetisch: de inwoner wil weer zelf boodschappen doen.Herkomst: gesprek',
      'Synthetisch: de inwoner wil weer zelf boodschappen doen, ook op de markt.Herkomst: gesprek',
    ]);
    expect(screen.getByText('Onderwerp b, c, d, e, f en g: ongewijzigd.')).toBeDefined();
    expect(verschilGets()).toHaveLength(1);
  });

  it('elke keer openen haalt opnieuw op (één auditregel per keer); sluiten haalt niets op', async () => {
    bff.routes[VERSCHILLEN] = ok(versie2);
    await open();

    wissel(true);
    await screen.findByRole('heading', { name: 'Onderwerp a: veranderd' });
    wissel(false);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Onderwerp a: veranderd' })).toBeNull());
    wissel(true);
    await screen.findByRole('heading', { name: 'Onderwerp a: veranderd' });

    expect(verschilGets()).toHaveLength(2);
  });

  it('niet van toepassing en leeg: in woorden', async () => {
    bff.routes[VERSCHILLEN] = ok({
      ...versie2,
      onderwerpen: [
        {
          letter: 'a',
          stand: 'gewijzigd',
          vorige: { inhoud: null, nietVanToepassingReden: null, herkomst: null },
          nieuwe: { inhoud: null, nietVanToepassingReden: 'Synthetisch: geen mantelzorger.', herkomst: null },
        },
      ],
    });
    await open();

    wissel(true);

    const kop = await screen.findByRole('heading', { name: 'Onderwerp a: veranderd' });
    expect(
      within(kop.parentElement as HTMLElement)
        .getAllByRole('definition')
        .map((d) => d.textContent),
    ).toEqual(['(leeg)', 'Niet van toepassing: Synthetisch: geen mantelzorger.']);
  });

  it.each([
    [404, 'De verschillen zijn niet gevonden: deze melding is niet (meer) aan jou toegewezen.'],
    [500, 'De verschillen konden niet worden opgehaald. Sluit dit blok en open het opnieuw.'],
  ])('%s: een fout in het blok', async (status, tekst) => {
    bff.routes[VERSCHILLEN] = () => ({ status });
    await open();

    wissel(true);

    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });

  it('een verslag met één versie: geen blok', async () => {
    bff.routes[`GET ${PAD}`] = ok(metOpenCorrectie);
    await open();

    expect(screen.queryByText(/^Wat veranderde in versie/)).toBeNull();
  });
});

describe('met de inwoner: de versies en de reactie (R-014, R-015)', () => {
  it('per versie het nummer, de dag van delen, of de inwoner haar nu leest, en de laatste reactie', async () => {
    bff.routes[`GET ${PAD}`] = ok(naCorrecties);
    await open();

    const blok = within(screen.getByRole('region', { name: 'Met de inwoner' }));
    const tabel = within(blok.getByRole('table', { name: 'Versies van het verslag' }));
    expect(tabel.getAllByRole('columnheader').map((k) => k.textContent)).toEqual([
      'Versie',
      'Gedeeld op',
      'Stand',
      'Reactie van de inwoner',
    ]);
    expect(
      tabel
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell').map(celtekst)),
    ).toEqual([
      [
        '2',
        '14 november 2026 om 10:00',
        'de inwoner leest deze versie',
        'Het verslag klopt; eens met de oplossing; wil een aanvraag doen. Op 15 november 2026 om 08:45.',
      ],
      [
        '1',
        '12 november 2026 om 11:15',
        'vervangen door een nieuwere versie',
        'Het verslag klopt niet; oplossing niet opgegeven; aanvraag niet opgegeven. Op 13 november 2026 om 09:30.',
      ],
    ]);
    expect(screen.queryByText('P-1')).toBeNull();
  });

  it('nog geen reactie', async () => {
    bff.routes[`GET ${PAD}`] = ok(verstrekt);
    await open();

    const rij = within(screen.getByRole('table', { name: 'Versies van het verslag' })).getAllByRole('row')[1];
    expect(
      within(rij as HTMLElement)
        .getAllByRole('cell')
        .map(celtekst)[3],
    ).toBe('Nog geen reactie.');
  });

  it('een concept heeft nog geen blok met de inwoner en geen correcties', async () => {
    bff.routes[`GET ${PAD}`] = ok({ ...verstrekt, status: 'concept', versies: [] });
    await open();

    expect(screen.queryByRole('region', { name: 'Met de inwoner' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Correcties van de inwoner' })).toBeNull();
  });
});

describe('correcties van de inwoner (R-017)', () => {
  it('afgehandeld: de tekst, de versie, de uitkomst; geen knoppen, en het formulier op slot', async () => {
    bff.routes[`GET ${PAD}`] = ok(naCorrecties);
    await open();

    const blok = screen.getByRole('region', { name: 'Correcties van de inwoner' });
    const eerste = screen.getByRole('region', { name: VERZOEK });
    expect(waarde('Over', eerste)).toBe('versie 1');
    expect(waarde('Status', eerste)).toBe('verwerkt in versie 2');
    expect(waarde('Wat de inwoner schreef', eerste)).toBe('Synthetisch: bij onderwerp a staat niet wat ik zei.');
    const tweede = screen.getByRole('region', { name: 'Correctieverzoek van 15 november 2026 om 09:00' });
    expect(waarde('Over', tweede)).toBe('versie 2');
    expect(waarde('Status', tweede)).toBe('niet overgenomen');
    expect(waarde('Uitleg aan de inwoner', tweede)).toBe(
      'Synthetisch: dat is een afweging in het onderzoek, geen fout in het verslag.',
    );
    expect(within(blok).queryByRole('button')).toBeNull();
    expect(inhoud('a').readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
  });

  it('een open verzoek: de tekst met regeleinden, en twee handelingen', async () => {
    await open();

    const open_ = verzoek();
    expect(waarde('Status', screen.getByRole('region', { name: VERZOEK }))).toBe('open');
    expect(open_.getByText(/^Synthetisch: bij onderwerp a staat niet wat ik zei\./).textContent).toBe(
      'Synthetisch: bij onderwerp a staat niet wat ik zei.\nIk wil ook zelf naar de markt kunnen.',
    );
    expect(open_.getByRole('button', { name: 'Verwerken in een nieuwe versie' })).toBeDefined();
    expect(open_.getByRole('button', { name: 'Niet overnemen' })).toBeDefined();
  });

  it('met een open verzoek gaat het formulier weer open, met opslaan; delen niet, dat is al gebeurd', async () => {
    await open();

    expect(screen.getByText(/De inwoner vraagt een correctie\./)).toBeDefined();
    expect(screen.queryByText(/tot dan kun je het verslag hier lezen, maar niet wijzigen/)).toBeNull();
    for (const letter of LETTERS) expect(inhoud(letter).readOnly).toBe(false);
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Delen met de inwoner' })).toBeNull();
  });

  it('openen met het anker uit de taak op de zaak: de focus op dat verzoek', async () => {
    await open('#correctieverzoek-CV-2');

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 3, name: VERZOEK })));
  });
});

describe('verwerken in een nieuwe versie', () => {
  /** De onderwerpen van elk verzoek om te verwerken; de route bewaart ze. */
  let verstuurd: { onderwerpen: OnderwerpInvoer[] }[];
  const verwerkt_ = (route: Route) => {
    bff.routes[VERWERKEN] = (init) => {
      verstuurd.push(JSON.parse(String(init?.body)) as { onderwerpen: OnderwerpInvoer[] });
      return route(init);
    };
  };
  const verwerken = () => fireEvent.click(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' }));
  const ja = () => fireEvent.click(screen.getByRole('button', { name: 'Ja, verwerken' }));

  beforeEach(() => {
    verstuurd = [];
  });

  it('eerst de vraag, met de focus erop; annuleren stuurt niets en zet de focus terug', async () => {
    verwerkt_(ok(verwerkt));
    await open();

    verwerken();

    const vraag = verzoek().getByRole('heading', {
      name: 'Het verslag zoals het nu op het scherm staat, delen als versie 2?',
    });
    expect(document.activeElement).toBe(vraag);
    fireEvent.click(verzoek().getByRole('button', { name: 'Annuleren' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' })),
    );
    expect(posts()).toEqual([]);
  });

  it('ja: één POST met de zeven onderwerpen zoals ze op het scherm staan, ook niet opgeslagen, met de CSRF-header', async () => {
    verwerkt_(ok(verwerkt));
    await open();

    fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: aangepast na de correctie.' } });
    verwerken();
    ja();

    await screen.findByText(/^Het correctieverzoek is verwerkt/);
    expect(posts().map((v) => v.pad)).toEqual([`${PAD}/correcties/CV-2/verwerken`]);
    expect(posts()[0]?.headers.get('x-werkplek')).toBe('1');
    expect(verstuurd[0]?.onderwerpen.map((o) => o.letter)).toEqual([...LETTERS]);
    expect(verstuurd[0]?.onderwerpen[0]).toEqual({
      letter: 'a',
      inhoud: 'Synthetisch: aangepast na de correctie.',
      herkomst: 'gesprek',
    });
    expect(verstuurd[0]?.onderwerpen[3]).toEqual({
      letter: 'd',
      inhoud: '',
      nietVanToepassing: { reden: 'Synthetisch: er is geen mantelzorger.' },
      herkomst: 'gesprek',
    });
  });

  it('verwerkt: de nieuwe versie bovenaan en in de lijst, het verzoek verwerkt, op slot; zonder opnieuw op te halen', async () => {
    verwerkt_(ok(verwerkt));
    await open();

    fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: aangepast na de correctie.' } });
    verwerken();
    ja();

    const bevestiging = await screen.findByText(
      'Het correctieverzoek is verwerkt: versie 2 is gedeeld met de inwoner op 16 november 2026 om 14:20.',
    );
    expect(bevestiging.closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(bevestiging));
    expect(waarde('Versie')).toBe('2');
    expect(waarde('Gedeeld op')).toBe('16 november 2026 om 14:20');
    expect(waarde('Status', screen.getByRole('region', { name: VERZOEK }))).toBe('verwerkt in versie 2');
    expect(within(screen.getByRole('table', { name: 'Versies van het verslag' })).getAllByRole('row')).toHaveLength(3);
    expect(inhoud('a').readOnly).toBe(true);
    expect(inhoud('a').value).toBe('Synthetisch: aangepast na de correctie.');
    expect(verzoek().queryByRole('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    expect(gets()).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('wegklikken met een aanpassing voor het verzoek: de vraag van de browser; na verwerken niet meer (#272)', async () => {
    const vraagtBijWeggaan = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    verwerkt_(ok(verwerkt));
    await open();
    expect(vraagtBijWeggaan()).toBe(false);

    fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: woont samen.' } });
    expect(vraagtBijWeggaan()).toBe(true);

    verwerken();
    ja();
    await screen.findByText(/^Het correctieverzoek is verwerkt/);
    // De melding staat er voor het effect de luisteraar weghaalt: wacht daarop (de test faalde soms in CI).
    await waitFor(() => expect(vraagtBijWeggaan()).toBe(false));
  });

  it('tijdens het verwerken: alleen-lezen, en een tweede klik stuurt niets', async () => {
    const wachtend: (() => void)[] = [];
    verwerkt_(ok(verwerkt));
    const nep = globalThis.fetch;
    vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
      if (args[1]?.method === 'POST') await new Promise<void>((r) => wachtend.push(r));
      return nep(...args);
    });
    await open();

    verwerken();
    ja();
    ja();
    await waitFor(() => expect(wachtend).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Ja, verwerken' }).getAttribute('aria-disabled')).toBe('true');
    expect(inhoud('b').readOnly).toBe(true);

    for (const los of wachtend) los();
    await screen.findByText(/^Het correctieverzoek is verwerkt/);
    expect(posts()).toHaveLength(1);
  });

  describe('niet verwerkt: het scherm leest de reden, niet de zin (besluit 1)', () => {
    it('lege onderwerpen: de fout aan elk leeg veld, de focus op het eerste', async () => {
      verwerkt_(() => ({ status: 422, lichaam: legeOnderwerpen }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet verwerkt: onderwerp f en g zijn leeg. Vul bij elk onderwerp de inhoud in, of kies niet van toepassing met een reden.',
      );
      expect(inhoud('f').getAttribute('aria-invalid')).toBe('true');
      expect(inhoud('g').getAttribute('aria-invalid')).toBe('true');
      await waitFor(() => expect(document.activeElement).toBe(inhoud('f')));
      expect(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' })).toBeDefined();
    });

    it('niets veranderd: aanpassen, of niet overnemen; de focus terug op de knop', async () => {
      verwerkt_(() => ({ status: 422, lichaam: geenWijziging }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet verwerkt: het verslag is niet veranderd sinds de laatste versie. Pas het verslag aan, of neem de correctie niet over, met een uitleg.',
      );
      await waitFor(() =>
        expect(document.activeElement).toBe(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' })),
      );
    });

    it('een onderwerp klopt niet: de fout aan dat veld, de focus erop (#256)', async () => {
      verwerkt_(() => ({ status: 422, lichaam: ongeldigOnderwerp }));
      await open();

      verwerken();
      ja();

      const fout = (await screen.findByRole('alert')).textContent;
      expect(fout).toBe(
        'Het correctieverzoek is niet verwerkt: onderwerp d klopt niet. Vul de inhoud in, of kies niet van toepassing met een reden, niet allebei. Is een tekst erg lang, maak hem dan korter.',
      );
      expect(fout).not.toContain('reden ontbreekt');
      expect(inhoud('d').getAttribute('aria-invalid')).toBe('true');
      expect(inhoud('d').getAttribute('aria-describedby')).toContain('inhoud-d-fout');
      expect(document.getElementById('inhoud-d-fout')?.textContent).toBe(
        'Dit onderwerp klopt niet. Vul de inhoud in, of kies niet van toepassing met een reden, niet allebei. Is een tekst erg lang, maak hem dan korter.',
      );
      expect(LETTERS.filter((l) => inhoud(l).getAttribute('aria-invalid') === 'true')).toEqual(['d']);
      await waitFor(() => expect(document.activeElement).toBe(inhoud('d')));
    });

    it('een onderwerp klopt niet en de API noemt het niet: Opslaan noemt welk (review #251, K2)', async () => {
      verwerkt_(() => ({ status: 422, lichaam: onbekendOnderwerp }));
      await open();

      verwerken();
      ja();

      const fout = (await screen.findByRole('alert')).textContent;
      expect(fout).toBe(
        'Het correctieverzoek is niet verwerkt: een onderwerp klopt niet. Vul per onderwerp de inhoud in, of kies niet van toepassing met een reden, niet allebei. Klik op Opslaan: dan zegt het scherm welk onderwerp het is.',
      );
      expect(fout).not.toContain('onbekend onderwerp');
      expect(LETTERS.filter((l) => inhoud(l).getAttribute('aria-invalid') === 'true')).toEqual([]);
    });

    describe('het concept is intussen elders opgeslagen (409, B5; AUD-021)', () => {
      const elders = {
        ...metOpenCorrectie,
        conceptversie: (metOpenCorrectie.conceptversie ?? 0) + 1,
        bijgewerkt: '2026-11-14T10:30:00.000Z',
        onderwerpen: metOpenCorrectie.onderwerpen.map((o) =>
          o.letter === 'b' ? { ...o, inhoud: 'Synthetisch: van de collega.' } : o,
        ),
      };
      const HERVAT = { name: 'Verder met mijn invoer' };

      async function botst(daarna: unknown = elders) {
        eerstDanDaarna(metOpenCorrectie, daarna);
        verwerkt_(() => ({ status: 409, lichaam: conceptVeranderd }));
        await open();
        fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: woont samen.' } });
        verwerken();
        ja();
      }

      it('eerst vergelijken: de tekst van de collega staat in beeld, en opslaan en verwerken kunnen nog niet', async () => {
        await botst();

        const vergelijking = await screen.findByRole('region', { name: 'Het concept is intussen gewijzigd' });
        expect(within(vergelijking).getByText('Synthetisch: van de collega.')).toBeDefined();
        expect(within(vergelijking).getByText('Synthetisch: woont samen.')).toBeDefined();
        expect(screen.getByRole('alert').textContent).toBe(
          'Het correctieverzoek is niet verwerkt: het verslag is intussen opgeslagen, in een ander tabblad of door een collega. Vergelijk eerst je invoer met wat er is opgeslagen. Ga je verder met je invoer en verwerk je opnieuw, dan wordt wat op het scherm staat de nieuwe versie.',
        );
        await waitFor(() =>
          expect(document.activeElement).toBe(
            screen.getByRole('heading', { name: 'Het concept is intussen gewijzigd' }),
          ),
        );
        expect(inhoud('a').value).toBe('Synthetisch: woont samen.');
        expect(gets()).toHaveLength(2);

        for (const knop of [
          screen.getByRole('button', { name: 'Opslaan' }),
          verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' }),
        ]) {
          expect(knop.getAttribute('aria-disabled')).toBe('true');
          fireEvent.click(knop);
        }
        expect(verzoek().queryByRole('button', { name: 'Ja, verwerken' })).toBeNull();
        expect(posts()).toHaveLength(1);
        expect(bff.verzoeken.filter((v) => v.methode === 'PUT')).toEqual([]);
      });

      it('verder met de eigen invoer: opnieuw verwerken stuurt het concept zoals het nu is opgehaald', async () => {
        await botst();
        fireEvent.click(await screen.findByRole('button', HERVAT));
        expect(inhoud('a').value).toBe('Synthetisch: woont samen.');
        expect(screen.queryByRole('alert')).toBeNull();

        verwerkt_(ok(verwerkt));
        verwerken();
        ja();
        await screen.findByText(/^Het correctieverzoek is verwerkt/);
        expect(posts().map((v) => (v.body as { bijgewerkt: unknown }).bijgewerkt)).toEqual([
          metOpenCorrectie.bijgewerkt,
          elders.bijgewerkt,
        ]);
      });

      it('de eigen invoer verwerpen: de tekst van de collega in het formulier', async () => {
        await botst();
        fireEvent.click(
          await screen.findByRole('button', { name: 'Mijn invoer verwerpen en opgeslagen versie openen' }),
        );
        expect(inhoud('b').value).toBe('Synthetisch: van de collega.');
        expect(inhoud('a').value).toBe(metOpenCorrectie.onderwerpen[0]?.inhoud);
      });

      it('de collega handelde het verzoek ook af: vergelijken kan nog, bewerken niet', async () => {
        await botst({
          ...elders,
          versies: elders.versies.map((v) => ({
            ...v,
            correctieverzoeken: v.correctieverzoeken.map((c) => ({
              ...c,
              status: 'niet overgenomen',
              uitleg: 'Synthetisch: elders afgehandeld.',
            })),
          })),
        });
        expect(await screen.findByText('Je kunt dit concept niet meer bewerken.')).toBeDefined();
        expect(screen.queryByRole('button', HERVAT)).toBeNull();
        expect(screen.getByText('Synthetisch: woont samen.', { selector: 'dd' })).toBeDefined();
      });

      it('geen duidelijk antwoord, en intussen sloeg een collega op: ook dan eerst vergelijken', async () => {
        eerstDanDaarna(metOpenCorrectie, elders);
        verwerkt_(() => ({ status: 504 }));
        await open();
        fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: woont samen.' } });
        verwerken();
        ja();

        expect(await screen.findByRole('button', HERVAT)).toBeDefined();
        expect(screen.getByText('Synthetisch: van de collega.', { selector: 'dd' })).toBeDefined();
        expect(screen.getByRole('button', { name: 'Opslaan' }).getAttribute('aria-disabled')).toBe('true');
      });
    });

    it('geen instemming met berichten via het portaal: een vaste zin', async () => {
      verwerkt_(() => ({ status: 422, lichaam: geenInstemming }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet verwerkt: de inwoner heeft niet ingestemd met berichten via het portaal. Delen per post kan nog niet.',
      );
    });

    it('een reden die het scherm niet kent: een algemene zin, niet de zin van de API', async () => {
      verwerkt_(() => ({ status: 422, lichaam: { statusCode: 422, message: 'Ongeldige invoer: iets nieuws' } }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet verwerkt. Controleer of elk onderwerp klopt en probeer het opnieuw.',
      );
    });
  });

  describe('andere uitkomsten', () => {
    it('al afgehandeld (409): opnieuw ophalen; dan op slot met de uitkomst, de focus op de melding', async () => {
      eerstDanDaarna(metOpenCorrectie, {
        ...metOpenCorrectie,
        versies: naCorrecties.versies.slice(0, 1).map((v) => ({
          ...v,
          status: 'verstrekt',
          correctieverzoeken: [
            {
              ...metOpenCorrectie.versies[0]?.correctieverzoeken[0],
              status: 'niet overgenomen',
              uitleg: 'Synthetisch: in een ander tabblad afgehandeld.',
            },
          ],
        })),
      });
      verwerkt_(() => ({
        status: 409,
        lichaam: { statusCode: 409, message: 'Het correctieverzoek is al afgehandeld' },
      }));
      await open();

      verwerken();
      ja();

      const melding = await screen.findByText(
        'Dit correctieverzoek was al afgehandeld; het verslag is opnieuw opgehaald.',
      );
      expect(melding.closest('[role="status"]')).not.toBeNull();
      await waitFor(() =>
        expect(waarde('Status', screen.getByRole('region', { name: VERZOEK }))).toBe('niet overgenomen'),
      );
      expect(gets()).toHaveLength(2);
      expect(inhoud('a').readOnly).toBe(true);
      await waitFor(() => expect(document.activeElement).toBe(melding));
    });

    it('even bezet (503 met Retry-After): niets afgehandeld, opnieuw proberen over zoveel seconden', async () => {
      verwerkt_(() => ({ status: 503, headers: { 'Retry-After': '3' } }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'De melding is even bezet. Het correctieverzoek is niet afgehandeld; probeer het over 3 seconden opnieuw.',
      );
      expect(gets()).toHaveLength(1);
    });

    it('niet gevonden of niet meer aan jou toegewezen (404)', async () => {
      verwerkt_(() => ({ status: 404 }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet afgehandeld: deze melding of dit verzoek is niet gevonden, of niet (meer) aan jou toegewezen.',
      );
    });

    it('de sessie is verlopen (401): de invoer blijft, opnieuw inloggen in een nieuw tabblad', async () => {
      verwerkt_(() => ({ status: 401 }));
      await open();

      fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: aangepast.' } });
      verwerken();
      ja();

      const fout = await screen.findByRole('alert');
      expect(fout.textContent).toContain('Je sessie is verlopen; het correctieverzoek is niet afgehandeld.');
      expect(
        within(fout).getByRole('link', { name: 'log opnieuw in in een nieuw tabblad' }).getAttribute('target'),
      ).toBe('_blank');
      expect(inhoud('a').value).toBe('Synthetisch: aangepast.');
    });

    it('te groot (413) of niet aangenomen (400): teksten korter maken', async () => {
      verwerkt_(() => ({ status: 413 }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek is niet afgehandeld: het verslag is te groot of een tekst is te lang. Je invoer staat nog op het scherm; maak lange teksten korter en probeer het opnieuw.',
      );
    });

    it('geen duidelijk antwoord (504), en opnieuw ophalen lukt ook niet (500): de invoer blijft, niet zeker (review #251, M1)', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () =>
        opgehaald++ === 0 ? { status: 200, lichaam: structuredClone(metOpenCorrectie) } : { status: 500 };
      verwerkt_(() => ({ status: 504 }));
      await open();

      fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: twintig minuten werk.' } });
      fireEvent.change(inhoud('c'), { target: { value: 'Synthetisch: ook aangepast.' } });
      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het is niet zeker of het correctieverzoek is afgehandeld: er kwam geen duidelijk antwoord, en het verslag kon niet opnieuw worden opgehaald. Je invoer staat nog op het scherm. Probeer het zo opnieuw: was het al afgehandeld, dan zegt het scherm dat.',
      );
      expect(screen.getAllByRole('alert')).toHaveLength(1);
      expect(gets()).toHaveLength(2);
      expect(inhoud('a').value).toBe('Synthetisch: twintig minuten werk.');
      expect(inhoud('c').value).toBe('Synthetisch: ook aangepast.');
      expect(inhoud('a').readOnly).toBe(false);
      await waitFor(() =>
        expect(document.activeElement).toBe(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' })),
      );
    });

    it('al afgehandeld (409), en opnieuw ophalen lukt niet: de invoer blijft, en vernieuwen laat zien hoe', async () => {
      let opgehaald = 0;
      bff.routes[`GET ${PAD}`] = () =>
        opgehaald++ === 0 ? { status: 200, lichaam: structuredClone(metOpenCorrectie) } : { status: 502 };
      verwerkt_(() => ({ status: 409 }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Dit correctieverzoek was al afgehandeld, maar het verslag kon niet opnieuw worden opgehaald. Vernieuw de pagina om te zien hoe het is afgehandeld.',
      );
      expect(screen.getByRole('region', { name: 'Onderwerp a' })).toBeDefined();
    });

    it('geen duidelijk antwoord (504) en niet afgehandeld: opnieuw opgehaald, de invoer blijft staan', async () => {
      eerstDanDaarna(metOpenCorrectie, metOpenCorrectie);
      verwerkt_(() => ({ status: 504 }));
      await open();

      fireEvent.change(inhoud('a'), { target: { value: 'Synthetisch: aangepast.' } });
      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Er kwam geen duidelijk antwoord. Het verslag is opnieuw opgehaald en het correctieverzoek is niet afgehandeld; probeer het opnieuw.',
      );
      expect(gets()).toHaveLength(2);
      expect(inhoud('a').value).toBe('Synthetisch: aangepast.');
      await waitFor(() =>
        expect(document.activeElement).toBe(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' })),
      );
    });

    it('geen duidelijk antwoord (502), maar toch afgehandeld: dat zegt het scherm, op slot', async () => {
      eerstDanDaarna(metOpenCorrectie, naCorrecties);
      verwerkt_(() => ({ status: 502 }));
      await open();

      verwerken();
      ja();

      const melding = await screen.findByText(
        'Er kwam geen duidelijk antwoord, maar het correctieverzoek is afgehandeld; het verslag is opnieuw opgehaald.',
      );
      expect(melding.closest('[role="status"]')).not.toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(inhoud('a').readOnly).toBe(true);
    });

    it('een andere fout (500): opnieuw proberen', async () => {
      verwerkt_(() => ({ status: 500 }));
      await open();

      verwerken();
      ja();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Het correctieverzoek kon niet worden afgehandeld. Probeer het opnieuw.',
      );
    });
  });
});

describe('niet overnemen, met een uitleg', () => {
  let verstuurd: unknown[];
  const neemtNietOver = (route: Route) => {
    bff.routes[NIET_OVERNEMEN] = (init) => {
      verstuurd.push(JSON.parse(String(init?.body)));
      return route(init);
    };
  };
  const nietOvernemen = () => fireEvent.click(verzoek().getByRole('button', { name: 'Niet overnemen' }));
  const uitleg = () => verzoek().getByRole('textbox', { name: 'Uitleg aan de inwoner' }) as HTMLTextAreaElement;
  const bevestig = () => fireEvent.click(verzoek().getByRole('button', { name: 'Niet overnemen, met deze uitleg' }));

  beforeEach(() => {
    verstuurd = [];
  });

  it('waarschuwt bij vertrek met een uitleg tot de consulent die annuleert', async () => {
    await open();
    nietOvernemen();
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(vraagt()).toBe(false);
    fireEvent.change(uitleg(), { target: { value: 'Synthetische uitleg' } });
    expect(vraagt()).toBe(true);
    expect(document.activeElement).toBe(uitleg());
    expect(uitleg().value).toBe('Synthetische uitleg');
    fireEvent.click(verzoek().getByRole('button', { name: 'Annuleren' }));
    expect(vraagt()).toBe(false);
  });

  it('een veld voor de uitleg, met de focus erop; annuleren stuurt niets', async () => {
    neemtNietOver(ok(nietOvergenomen));
    await open();

    nietOvernemen();

    expect(document.activeElement).toBe(uitleg());
    expect(verzoek().getByText(/De inwoner leest deze uitleg in het portaal/)).toBeDefined();
    fireEvent.click(verzoek().getByRole('button', { name: 'Annuleren' }));
    await waitFor(() => expect(document.activeElement).toBe(verzoek().getByRole('button', { name: 'Niet overnemen' })));
    expect(posts()).toEqual([]);
  });

  it('niet overgenomen: één POST met de uitleg zoals getypt; de uitleg van de API erbij, op slot', async () => {
    neemtNietOver(ok(nietOvergenomen));
    await open();

    nietOvernemen();
    fireEvent.change(uitleg(), {
      target: { value: '  Synthetisch: in het gesprek ging het over de winkel om de hoek, niet over de markt. ' },
    });
    bevestig();

    const bevestiging = await screen.findByText(
      'Het correctieverzoek is niet overgenomen; de inwoner leest je uitleg in het portaal.',
    );
    expect(bevestiging.closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(bevestiging));
    expect(verstuurd).toEqual([
      { uitleg: '  Synthetisch: in het gesprek ging het over de winkel om de hoek, niet over de markt. ' },
    ]);
    expect(posts()[0]?.headers.get('x-werkplek')).toBe('1');
    const blok = screen.getByRole('region', { name: VERZOEK });
    expect(waarde('Status', blok)).toBe('niet overgenomen');
    expect(waarde('Uitleg aan de inwoner', blok)).toBe(nietOvergenomen.uitleg);
    expect(within(blok).queryByRole('button')).toBeNull();
    expect(inhoud('a').readOnly).toBe(true);
    expect(waarde('Versie')).toBe('1');
    expect(gets()).toHaveLength(1);
  });

  it('de uitleg ontbreekt of is te lang (422): de fout aan het veld, de focus erop', async () => {
    neemtNietOver(() => ({ status: 422, lichaam: { statusCode: 422, message: 'Ongeldige invoer: uitleg ontbreekt' } }));
    await open();

    nietOvernemen();
    bevestig();

    await waitFor(() => expect(uitleg().getAttribute('aria-invalid')).toBe('true'));
    expect(
      document.getElementById(uitleg().getAttribute('aria-describedby')?.split(' ').at(-1) ?? '')?.textContent,
    ).toBe('Schrijf een uitleg voor de inwoner, van hoogstens 2.000 tekens.');
    await waitFor(() => expect(document.activeElement).toBe(uitleg()));
    expect(screen.queryByText(/uitleg ontbreekt/)).toBeNull();
  });

  it('een uitleg boven de grens van het verzoek (400): dezelfde fout aan het veld', async () => {
    neemtNietOver(() => ({ status: 400 }));
    await open();

    nietOvernemen();
    fireEvent.change(uitleg(), { target: { value: 'x'.repeat(5_000) } });
    bevestig();

    await waitFor(() => expect(uitleg().getAttribute('aria-invalid')).toBe('true'));
    expect(uitleg().value).toHaveLength(5_000);
  });

  it('al afgehandeld (409): opnieuw ophalen', async () => {
    eerstDanDaarna(metOpenCorrectie, naCorrecties);
    neemtNietOver(() => ({ status: 409 }));
    await open();

    nietOvernemen();
    fireEvent.change(uitleg(), { target: { value: 'Synthetisch: uitleg.' } });
    bevestig();

    expect(
      await screen.findByText('Dit correctieverzoek was al afgehandeld; het verslag is opnieuw opgehaald.'),
    ).toBeDefined();
    expect(gets()).toHaveLength(2);
  });

  it('even bezet (503 zonder Retry-After): zo opnieuw; de uitleg blijft staan', async () => {
    neemtNietOver(() => ({ status: 503 }));
    await open();

    nietOvernemen();
    fireEvent.change(uitleg(), { target: { value: 'Synthetisch: uitleg.' } });
    bevestig();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De melding is even bezet. Het correctieverzoek is niet afgehandeld; probeer het zo opnieuw.',
    );
    expect(uitleg().value).toBe('Synthetisch: uitleg.');
  });
});

describe('meer dan één open verzoek', () => {
  it('na het verwerken van het ene blijft het formulier open voor het andere', async () => {
    const tweeOpen = structuredClone(metOpenCorrectie);
    const eerste = tweeOpen.versies[0]?.correctieverzoeken[0];
    if (eerste) {
      tweeOpen.versies[0]?.correctieverzoeken.push({
        ...eerste,
        id: 'CV-3',
        ingediendOp: '2026-11-13T09:10:00.000Z',
        tekst: 'Synthetisch: en bij onderwerp c ook.',
      });
    }
    bff.routes[`GET ${PAD}`] = ok(tweeOpen);
    bff.routes[VERWERKEN] = ok(verwerkt);
    await open();

    fireEvent.click(verzoek().getByRole('button', { name: 'Verwerken in een nieuwe versie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ja, verwerken' }));

    await screen.findByText(/^Het correctieverzoek is verwerkt/);
    expect(inhoud('a').readOnly).toBe(false);
    const ander = verzoek('Correctieverzoek van 13 november 2026 om 10:10');
    expect(ander.getByRole('button', { name: 'Verwerken in een nieuwe versie' })).toBeDefined();
    expect(waarde('Over', screen.getByRole('region', { name: 'Correctieverzoek van 13 november 2026 om 10:10' }))).toBe(
      'versie 1',
    );
  });
});
