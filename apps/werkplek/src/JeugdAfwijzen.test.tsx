import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import { jeugdbesluitvormer, jeugdconsulent } from './voorbeelden/ik';
import {
  afwijzendJeugdbesluit,
  afwijzingZonderPassendeWoonplaats,
  bekendgemaakteJeugdafwijzing,
  conceptJeugdbesluit,
  jeugdbesluitZonderVerordeningsartikel,
  leegJeugdbesluit,
  ouderEerstLatenReageren,
  reactieVanDeOuderAfwachten,
  reactieVanDeOuderVastgelegd,
  teVersturenJeugdafwijzing,
  vraagAanDeOuderNogNietOpDePost,
} from './voorbeelden/jeugdbesluit';
import { jeugdafwijzingsbrief } from './voorbeelden/jeugdbesluit-brief';
import { afwijzingTerVaststelling } from './voorbeelden/jeugdbesluit-ter-vaststelling';
import { ouderGevraagdMetBericht, ouderGevraagdMetBrief } from './voorbeelden/jeugdreactie-gevraagd';
import { reactieVanDeOuder } from './voorbeelden/jeugdreactie-vastgelegd';
import { jeugdreactiebrief } from './voorbeelden/jeugdreactiebrief';
import { tweeWekenUitstel } from './voorbeelden/jeugduitstel-vastgelegd';

// Een aanvraag jeugdhulp afwijzen (R-093 van jeugd), de ouder eerst laten reageren en uitstel met instemming (R-094). Wat de Wmo en Jeugd delen, staat
// in `Afwijzen.test.tsx`; hier de woorden, de routes en de weigeringen van Jeugd.

const bff = gebruikNepBff();
const PAD = '/api/jeugd/aanvragen/JA-1/besluit';
const BESLUIT = `GET ${PAD}`;
const OPSLAAN = `PUT ${PAD}`;
const AANBIEDEN = `POST ${PAD}/aanbieden`;
const VRAGEN = `POST ${PAD}/reactieverzoek`;
const BRIEF = `POST ${PAD}/reactieverzoek/brief`;
const VASTLEGGEN = `POST ${PAD}/reactie`;
const UITSTEL = `POST ${PAD}/uitstel`;

async function open(): Promise<void> {
  window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1/besluit');
  render(<App />);
  await screen.findByRole('form', { name: 'Besluit' });
}

const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (vraag: RegExp, naam: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: vraag })).getByRole('radio', { name: naam }));
const vink = (naam: string) => fireEvent.click(screen.getByRole('checkbox', { name: naam }));
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'een zin', reden } });

const UITKOMST = /^Wat besluit de gemeente/;
const NETWERK = 'Het gezin kan het zelf of met anderen oplossen';
const WERKT_NIET_MEE = 'Het gezin werkt niet mee aan het onderzoek';
const ANDERE_GEMEENTE = 'Het kind heeft zijn woonplaats in een andere gemeente';

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('kiezen of de gemeente toekent of afwijst (R-093)', () => {
  it('het scherm kiest niets: zonder keuze een fout bij de vraag, met de focus erop, en geen verzoek', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    await open();
    const vraag = screen.getByRole('group', { name: UITKOMST });
    for (const keuze of within(vraag).getAllByRole<HTMLInputElement>('radio')) expect(keuze.checked).toBe(false);
    expect(screen.queryByLabelText('Aanbieder')).toBeNull();
    klik('Concept opslaan');

    expect(within(vraag).getByText('Kies of de gemeente toekent of afwijst.')).toBeDefined();
    await waitFor(() => expect(document.activeElement?.contains(vraag)).toBe(true));
    expect(document.activeElement).not.toBe(document.body);
    expect(verstuurd(OPSLAAN)).toHaveLength(0);
  });

  it('afwijzen: de gronden met hun artikel, en de uitzonderingen bij een andere wet; geen velden van een toekenning', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    await open();
    kies(UITKOMST, 'Afwijzen');

    const gronden = screen.getByRole('group', { name: /^Waarom wijst de gemeente af/ });
    expect(
      within(gronden)
        .getAllByRole<HTMLInputElement>('checkbox')
        .map((v) => [v.value, v.checked]),
    ).toEqual([
      ['eigen mogelijkheden', false],
      ['andere wet', false],
      ['andere gemeente', false],
      ['werkt niet mee', false],
    ]);
    expect(within(gronden).getByText(/^Jeugdwet, art\. 1\.2 lid 1\. .*\(lid 2\).*\(lid 3\)\.$/)).toBeDefined();
    for (const label of [
      'Aanbieder',
      'Ingangsdatum',
      'Omvang: volume',
      /^Telefoonnummer van de ouder/,
      /^Reden om geen/,
    ])
      expect(screen.queryByLabelText(label)).toBeNull();
  });

  it('de gemeente vulde het artikel uit haar verordening niet in: die grond is er niet, met waarom', async () => {
    bff.routes[BESLUIT] = ok(jeugdbesluitZonderVerordeningsartikel);
    await open();
    kies(UITKOMST, 'Afwijzen');

    expect(screen.queryByRole('checkbox', { name: NETWERK })).toBeNull();
    expect(screen.getByText(/de gemeente vulde het artikel uit haar verordening daarover niet in/)).toBeDefined();
  });

  it('opslaan: alleen wat bij een afwijzing hoort gaat mee', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    bff.routes[OPSLAAN] = ok({ ...afwijzendJeugdbesluit, versie: 1 });
    await open();
    kies(UITKOMST, 'Afwijzen');
    vink(NETWERK);
    vink(WERKT_NIET_MEE);
    vul('Wat vroeg de gemeente?', 'Synthetisch: een gesprek.');
    vul('Op welke dag vroeg de gemeente dit?', '2027-02-10');
    klik('Nog een dag toevoegen');
    kies(/^Steunt de afwijzing op gegevens/, 'Nee');
    vul('Motivering', 'Synthetische motivering.');
    klik('Concept opslaan');

    await uitkomstMetFocus('Het concept is opgeslagen als versie 1.');
    expect(verstuurd(OPSLAAN)[0]?.body).toEqual({
      versie: 0,
      uitkomst: 'afwijzing',
      motivering: 'Synthetische motivering.',
      afwijzing: {
        gronden: ['eigen mogelijkheden', 'werkt niet mee'],
        gevraagd: 'Synthetisch: een gesprek.',
        gevraagdOp: ['2027-02-10'],
        steuntOpAfwijkendeGegevens: false,
      },
    });
  });

  it('van toekennen naar afwijzen: het scherm zegt wat er bij opslaan vervalt', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    await open();
    expect(screen.queryByText(/dan vervallen/)).toBeNull();
    kies(UITKOMST, 'Afwijzen');
    expect(screen.getByText(/dan vervallen de aanbieder, de ingangsdatum, de einddatum en de omvang/)).toBeDefined();
  });

  it('wat er ontbreekt, staat in gewone woorden bij de stand', async () => {
    bff.routes[BESLUIT] = ok({ ...afwijzendJeugdbesluit, ontbreekt: ['gevraagdOp', 'steuntOpAfwijkendeGegevens'] });
    await open();
    expect(
      within(await kaart('Stand')).getByText(/^Nog niet ingevuld: wanneer de gemeente dat vroeg, of de afwijzing/),
    ).toBeDefined();
  });

  it.each([
    ['dag van vragen voor de aanvraag', 'Op welke dag vroeg de gemeente dit?', /ligt vóór de aanvraag/],
    ['wat er gevraagd is te lang', 'Wat vroeg de gemeente?', /De tekst is te lang/],
  ])('opslaan geweigerd om %s: de fout staat bij het veld, met de focus erop', async (reden, label, tekst) => {
    bff.routes[BESLUIT] = ok(afwijzendJeugdbesluit);
    bff.routes[OPSLAAN] = weigert(422, reden);
    await open();
    klik('Concept opslaan');

    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)));
    expect(screen.getByLabelText(label).closest('div')?.textContent).toMatch(tekst);
    expect(document.activeElement?.getAttribute('aria-invalid')).toBe('true');
  });

  it('de gronden passen niet bij de woonplaats: dat houdt het besluit tegen, met de weg naar de gronden', async () => {
    bff.routes[BESLUIT] = ok(afwijzingZonderPassendeWoonplaats);
    await open();
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: ANDERE_GEMEENTE }).checked).toBe(true);
    expect((await kaart('Eerst nodig')).textContent).toContain('passen niet bij de vastgelegde woonplaats');
    klik('Naar de gronden');
    await waitFor(() => expect(document.activeElement?.id).toBe('concept-gronden-keuze'));
  });

  it('per post versturen: de brief met de gronden, en geen aanbieder', async () => {
    bff.routes[BESLUIT] = ok(teVersturenJeugdafwijzing);
    bff.routes[`POST ${PAD}/brief`] = ok(jeugdafwijzingsbrief);
    window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1/besluit');
    render(<App />);
    expect((await screen.findByText(/op de post is\. Vanaf de dag erna/)).textContent).not.toMatch(/aanbieder/);
    klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'Besluit op uw aanvraag voor jeugdhulp' });
    expect(brief.textContent).toContain('Wij wijzen uw aanvraag van 8 februari 2027 om ambulante jeugdhulp');
    expect(brief.textContent).toContain('(Jeugdwet, art. 8.1.2 lid 3)');
    expect(brief.textContent).toContain('Wat wij u vroegenSynthetisch: een gesprek met u en Kai samen.');
    expect(brief.textContent).not.toMatch(/Aanbieder|Periode|Omvang/);
  });

  it('bekendgemaakt: de gronden, zonder aanbieder', async () => {
    bff.routes[BESLUIT] = ok(bekendgemaakteJeugdafwijzing);
    window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1/besluit');
    render(<App />);
    const besluit = await kaart('Het besluit');
    expect(besluit.textContent).toContain('Uw gezin kan dit oplossen zonder jeugdhulp van de gemeente');
    expect(within(besluit).queryByText('Aanbieder')).toBeNull();
  });
});

describe('de ouder eerst laten reageren (R-094)', () => {
  const stelDeVraag = () => {
    vul('Welke gegevens wijken af?', 'Synthetisch: school.');
    vul('Laatste dag om te reageren', '2027-02-24');
    klik('Om een reactie vragen');
    klik('Ja, vraag om een reactie');
  };

  it('vragen: eerst een bevestiging, dan het bericht en de stand opnieuw', async () => {
    bff.routes[BESLUIT] = ok(ouderEerstLatenReageren);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESLUIT] = ok(reactieVanDeOuderAfwachten);
      return ok(ouderGevraagdMetBericht)();
    };
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('de ouder mag eerst reageren');
    expect(screen.getByText(/Schrijf niets op over de andere ouder\. Hoogstens 2\.000 tekens\./)).toBeDefined();
    stelDeVraag();

    await uitkomstMetFocus('De ouder kan reageren tot en met 24 februari 2027. De vraag staat als bericht');
    expect(verstuurd(VRAGEN)[0]?.body).toEqual({ afwijking: 'Synthetisch: school.', uiterlijk: '2027-02-24' });
    expect((await kaart('Eerst nodig')).textContent).toContain('de ouder kan nog reageren');
  });

  it('de ouder is niet bevoegd: er gaat niets uit, met waarom, en de tekst blijft staan', async () => {
    bff.routes[BESLUIT] = ok(ouderEerstLatenReageren);
    bff.routes[VRAGEN] = weigert(422, 'aanvrager niet bevoegd');
    await open();
    stelDeVraag();

    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De vraag is niet gesteld\. De ouder die aanvroeg heeft volgens de gezagsbron nu geen gezag/,
    );
    expect((screen.getByLabelText('Welke gegevens wijken af?') as HTMLTextAreaElement).value).toContain('school');
  });

  it('per post: zolang de brief niet openging, telt de vraag niet; openen toetst het gezag opnieuw', async () => {
    bff.routes[BESLUIT] = ok(ouderEerstLatenReageren);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESLUIT] = ok(vraagAanDeOuderNogNietOpDePost);
      return ok(ouderGevraagdMetBrief)();
    };
    bff.routes[BRIEF] = () => {
      bff.routes[BESLUIT] = ok({
        ...vraagAanDeOuderNogNietOpDePost,
        reactieverzoeken: vraagAanDeOuderNogNietOpDePost.reactieverzoeken.map((v) => ({ ...v, verstuurd: true })),
        eerstReageren: 'reactie afwachten',
      });
      return ok(jeugdreactiebrief)();
    };
    await open();
    stelDeVraag();
    await uitkomstMetFocus('Druk de vraag hieronder af');
    expect((await kaart('Eerst nodig')).textContent).toContain('de vraag aan de ouder moet nog op de post');
    expect(screen.getByText(/per post\. De brief met de vraag is niet geopend, dus de vraag telt niet/)).toBeDefined();
    klik('Brief openen');

    const brief = await screen.findByRole('article', { name: 'U kunt reageren voordat wij beslissen' });
    for (const deel of [jeugdreactiebrief.afwijking, jeugdreactiebrief.hoe, 'ambulante jeugdhulp voor Kai Synthetisch'])
      expect(brief.textContent).toContain(deel);
    // De brief blijft open om af te drukken, en de stand klopt weer.
    await waitFor(() => expect(screen.queryByText(/dus de vraag telt niet/)).toBeNull());
    expect((await kaart('Eerst nodig')).textContent).toContain('de ouder kan nog reageren');
    expect(screen.getByRole('button', { name: 'Brief afdrukken' })).toBeDefined();
  });

  it('de brief mag niet open: de reden, en geen brief', async () => {
    bff.routes[BESLUIT] = ok(vraagAanDeOuderNogNietOpDePost);
    bff.routes[BRIEF] = weigert(422, 'gezagsbron niet bereikbaar');
    await open();
    klik('Brief openen');
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De brief is niet geopend\. De gezagsbron antwoordt/,
    );
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('de reactie vastleggen, en daarna aanbieden', async () => {
    bff.routes[BESLUIT] = ok(reactieVanDeOuderAfwachten);
    bff.routes[VASTLEGGEN] = () => {
      bff.routes[BESLUIT] = ok(reactieVanDeOuderVastgelegd);
      return ok(reactieVanDeOuder)();
    };
    bff.routes[AANBIEDEN] = ok({ ...reactieVanDeOuderVastgelegd, stand: 'wacht op vaststellen' });
    await open();
    vul('Dag waarop de ouder reageerde', '2027-02-18');
    kies(/^Hoe reageerde de ouder/, 'Per telefoon');
    vul('Wat zei de ouder?', 'Synthetisch: niet elke dag.');
    klik('Reactie vastleggen');

    await uitkomstMetFocus('De reactie van de ouder is vastgelegd.');
    expect(verstuurd(VASTLEGGEN)[0]?.body).toEqual({
      vraag: 1,
      dag: '2027-02-18',
      weg: 'telefoon',
      inhoud: 'Synthetisch: niet elke dag.',
    });
    expect(screen.queryByRole('region', { name: 'Eerst nodig' })).toBeNull();
    klik('Aanbieden om vast te stellen');
    await uitkomstMetFocus('Het besluit is aangeboden.');
    // Het ligt nu bij de besluitvormer: opnieuw vragen kan niet meer.
    expect(screen.queryByText('Opnieuw om een reactie vragen')).toBeNull();
  });

  it('sloeg een ander scherm intussen op, dan verdwijnt die versie niet door een reactie vast te leggen', async () => {
    bff.routes[BESLUIT] = ok(reactieVanDeOuderAfwachten);
    bff.routes[VASTLEGGEN] = () => {
      bff.routes[BESLUIT] = ok({
        ...reactieVanDeOuderVastgelegd,
        versie: 3,
        motivering: 'Synthetisch: van een ander.',
      });
      return ok(reactieVanDeOuder)();
    };
    bff.routes[OPSLAAN] = weigert(409, 'concept veranderd');
    await open();
    vul('Dag waarop de ouder reageerde', '2027-02-18');
    kies(/^Hoe reageerde de ouder/, 'Per telefoon');
    vul('Wat zei de ouder?', 'Synthetisch.');
    klik('Reactie vastleggen');
    await uitkomstMetFocus('De reactie van de ouder is vastgelegd.');
    klik('Concept opslaan');

    await uitkomstMetFocus('Het concept is intussen veranderd.');
    expect(verstuurd(OPSLAAN)[0]?.body).toMatchObject({ versie: 2 });
  });
});

describe('uitstel met instemming (R-094)', () => {
  it('ook bij een toekenning: na een bevestiging de nieuwe uiterste datum', async () => {
    bff.routes[BESLUIT] = ok(conceptJeugdbesluit);
    bff.routes[UITSTEL] = ok(tweeWekenUitstel);
    await open();
    vul('Dag waarop de ouder instemde', '2027-02-17');
    kies(/^Hoe stemde de ouder in/, 'Per e-mail');
    vul('Eerste dag van het uitstel', '2027-03-01');
    vul('Laatste dag van het uitstel', '2027-03-14');
    klik('Uitstel vastleggen');
    expect(screen.getByText(/Nu is de uiterste beslisdatum 5 april 2027; die schuift op/)).toBeDefined();
    klik('Ja, leg het uitstel vast');

    await uitkomstMetFocus('De gemeente beslist nu uiterlijk op 19 april 2027.');
    expect(verstuurd(UITSTEL)[0]?.body).toEqual({
      ingestemdOp: '2027-02-17',
      weg: 'e-mail',
      eersteDag: '2027-03-01',
      laatsteDag: '2027-03-14',
    });
  });

  it('eerder uitstel staat bij de stand, met de nieuwe uiterste datum', async () => {
    bff.routes[BESLUIT] = ok(reactieVanDeOuderVastgelegd);
    await open();
    const stand = await kaart('Stand');
    expect(within(stand).getByText('19 april 2027')).toBeDefined();
    expect(within(stand).getByText(/^1 maart 2027 tot en met 14 maart 2027\. De ouder stemde in/)).toBeDefined();
  });
});

describe('een afwijzing vaststellen (R-093)', () => {
  const EEN = 'GET /api/jeugd/besluiten/JA-1';
  beforeEach(() => {
    bff.ingelogd(jeugdbesluitvormer);
    window.history.replaceState({}, '', '/jeugd/besluiten/JA-1');
  });

  it('de besluitvormer leest de gronden en wat de ouder zei; er is geen aanbieder en geen toewijzing', async () => {
    bff.routes[EEN] = ok(afwijzingTerVaststelling);
    render(<App />);
    const voorstel = await kaart('Wat de consulent voorstelt');
    expect(within(voorstel).getByText(/^Afwijzen\. Versie 2/)).toBeDefined();
    for (const tekst of [NETWERK, WERKT_NIET_MEE, '10 februari 2027, 15 februari 2027'])
      expect(within(voorstel).getByText(tekst)).toBeDefined();
    for (const naam of ['Aanbieder', 'Ingangsdatum', 'Omvang', 'Toewijzing aan de aanbieder'])
      expect(within(voorstel).queryByText(naam)).toBeNull();
    expect(within(await kaart('Reactie van de ouder')).getByText(/^18 februari 2027, per telefoon/)).toBeDefined();
    klik('Vaststellen en bekendmaken');
    expect(screen.queryByText(/De toewijzing gaat daarna/)).toBeNull();
    expect(screen.getByText(/De ouder krijgt het besluit als bericht in het portaal/)).toBeDefined();
  });

  it('de gemeente wijzigde het artikel uit haar verordening: dat staat erbij', async () => {
    bff.routes[EEN] = ok(afwijzingTerVaststelling);
    bff.routes['POST /api/jeugd/besluiten/JA-1/vaststellen'] = weigert(409, 'inrichting veranderd');
    render(<App />);
    await kaart('Wat de consulent voorstelt');
    klik('Vaststellen en bekendmaken');
    klik('Ja, vaststellen en bekendmaken');
    expect((await screen.findByRole('alert')).textContent).toContain('of het artikel uit haar verordening');
  });
});
