import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import type { Ik } from './bff/ik';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import {
  bekendgemaaktBinnenTermijn,
  bekendgemaaktZonderEinddatum,
  vastgesteldVoorDePost,
} from './voorbeelden/bekendgemaakt';
import {
  besluitWachtOpToets,
  besluitWachtOpVaststellen,
  besluitZonderAanbod,
  besluitZonderEinddatum,
  besluitZonderInstemming,
  besluitZonderVerslag,
  vaststellenMetCorrectieverzoek,
} from './voorbeelden/besluit';
import { besluiten, geenBesluiten, metOnbekendeDatum } from './voorbeelden/besluiten';
import { besluitvormer, consulent, toetser, toetserEnBesluitvormer } from './voorbeelden/ik';

// Besluiten (PL6) op `/besluiten` en `/besluiten/:aanvraag`: de lijst, één zaak, toetsen (R-029) en vaststellen en
// bekendmaken (R-030), in elke toestand.

const bff = gebruikNepBff();
const LIJST = 'GET /api/besluiten';
const ZAAK = 'GET /api/besluiten/A-6';
const GOEDKEUREN = 'POST /api/besluiten/A-6/goedkeuren';
const TERUGSTUREN = 'POST /api/besluiten/A-6/terugsturen';
const VASTSTELLEN = 'POST /api/besluiten/A-6/vaststellen';

function open(pad: string, ik: Ik): void {
  bff.ingelogd(ik);
  window.history.replaceState({}, '', pad);
  render(<App />);
}

const verzoekenNaar = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const apiVerzoeken = () => bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => `${v.methode} ${v.pad}`);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });

describe('de lijst Besluiten', () => {
  it('per zaak het zaaknummer als link, de voorziening, de uiterste datum en de stand; in de volgorde van de API', async () => {
    bff.routes[LIJST] = ok(besluiten);
    open('/besluiten', toetserEnBesluitvormer);

    const tabel = await screen.findByRole('table', { name: /^Besluiten/ });
    const rijen = within(tabel)
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell').map(celtekst));
    expect(rijen).toEqual([
      ['2026-000004', 'begeleiding', '27 november 2026', 'wacht op vaststellen'],
      ['2026-000006', 'hulp bij het huishouden', '1 december 2026', 'wacht op de toets'],
    ]);
    expect(
      within(tabel)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href')),
    ).toEqual(['/besluiten/A-4', '/besluiten/A-6']);
    expect(apiVerzoeken()).toEqual([LIJST]);
  });

  it('de kop toont Besluiten één keer, als huidig scherm; de doelbalk noemt het doel van de toetser', async () => {
    bff.routes[LIJST] = ok(besluiten);
    open('/besluiten', toetserEnBesluitvormer);

    await screen.findByRole('table', { name: /^Besluiten/ });
    const links = within(screen.getByRole('navigation', { name: 'Werkplek' })).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Teamwerkvoorraad',
      'Werk overdragen',
      'Afwezigheid',
      'Vernietigingslijst',
      'Besluiten',
    ]);
    expect(links[4]?.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: besluit toetsen.')).toBeDefined();
  });

  it('met alleen de rol besluitvormer: het doel besluit nemen', async () => {
    bff.routes[LIJST] = ok(geenBesluiten);
    open('/besluiten', besluitvormer);

    expect(await screen.findByText('Er wacht nu geen conceptbeschikking op jou.')).toBeDefined();
    expect(screen.getByText('Doel: besluit nemen.')).toBeDefined();
  });

  it('zonder de rol toetser of besluitvormer: geen verzoek aan de API en geen link in de kop', async () => {
    open('/besluiten', consulent);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeDefined();
    expect(apiVerzoeken()).toEqual([]);
    expect(screen.queryByRole('link', { name: 'Besluiten' })).toBeNull();
  });

  it('de API antwoordt niet goed: een fout', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    open('/besluiten', toetser);

    expect((await screen.findByRole('alert')).textContent).toContain('De besluiten konden niet worden opgehaald.');
  });

  it('een uiterste beslisdatum die niet te bepalen is: "onbekend" (#505)', async () => {
    bff.routes[LIJST] = ok(metOnbekendeDatum);
    open('/besluiten', toetserEnBesluitvormer);

    const tabel = await screen.findByRole('table', { name: /^Besluiten/ });
    const laatste = within(tabel).getAllByRole('row').at(-1) as HTMLElement;
    expect(within(laatste).getAllByRole('cell').map(celtekst)).toEqual([
      '2026-000000',
      'begeleiding',
      'onbekend',
      'wacht op vaststellen',
    ]);
  });
});

describe('één zaak', () => {
  it('een uiterste beslisdatum die niet te bepalen is: "onbekend", met de reden (#505)', async () => {
    bff.routes[ZAAK] = ok(besluitZonderEinddatum);
    open('/besluiten/A-6', besluitvormer);

    const aanvraag = await kaart('Aanvraag');
    expect(within(aanvraag).getByText('onbekend')).toBeDefined();
    expect(within(aanvraag).getByText(/feestdagentabel dekt 2010 niet volledig/)).toBeDefined();
  });

  it('zonder aanbieder en product: dat staat er vóór het vaststellen (R-031)', async () => {
    bff.routes[ZAAK] = ok(besluitZonderAanbod);
    open('/besluiten/A-6', besluitvormer);
    expect((await kaart('Aanvraag')).textContent).toContain('nog geen aanbieder en product. Vaststellen kan dan niet.');
  });

  it('de aanvraag, het verstrekte verslag, de vaste delen en het concept; één verzoek', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    open('/besluiten/A-6', toetser);

    expect(await screen.findByRole('heading', { level: 1, name: 'Besluit bij zaak 2026-000006' })).toBeDefined();
    const aanvraag = await kaart('Aanvraag');
    expect(within(aanvraag).getByText('hulp bij het huishouden')).toBeDefined();
    expect(within(aanvraag).getByText('1 december 2026')).toBeDefined();
    expect(within(aanvraag).getByText('wacht op de toets')).toBeDefined();
    // Wie de hulp levert, en met welk product (R-029, R-030).
    expect(within(aanvraag).getByText('Aanbieder Vlietdorp (synthetisch)')).toBeDefined();
    expect(within(aanvraag).getByText('categorie 01, code VH01')).toBeDefined();
    const verslag = await kaart('Verslag van het onderzoek');
    expect(within(verslag).getByText('Versie 1, verstrekt op 12 november 2026 om 11:15.')).toBeDefined();
    expect(within(verslag).getByText(/^Synthetisch: mevrouw kan het huis niet meer zelf schoonhouden/)).toBeDefined();
    expect(within(verslag).getByText('Niet van toepassing: Synthetisch: er is geen mantelzorger.')).toBeDefined();
    expect(within(verslag).getByText('Niet ingevuld.')).toBeDefined();
    expect(within(await kaart('Vaste delen van de beschikking')).getByText('Wmo 2015, art. 2.3.5')).toBeDefined();
    expect(within(await kaart('Wat de consulent invulde')).getByText('3 uur per week')).toBeDefined();
    expect(apiVerzoeken()).toEqual([ZAAK]);
    // De link in de kop blijft Besluiten.
    expect(screen.getByRole('link', { name: 'Besluiten' }).getAttribute('aria-current')).toBe('page');
  });

  it.each([
    [1, 'Er staat nog 1 correctieverzoek van de inwoner bij het verslag open. De consulent handelt het af.'],
    [2, 'Er staan nog 2 correctieverzoeken van de inwoner bij het verslag open. De consulent handelt ze af.'],
  ])('AUD-022: %i open correctieverzoek(en) staat bij het verslag', async (openCorrectieverzoeken, tekst) => {
    bff.routes[ZAAK] = ok({ ...besluitWachtOpToets, openCorrectieverzoeken });
    open('/besluiten/A-6', toetser);

    expect(within(await kaart('Verslag van het onderzoek')).getByText(tekst)).toBeDefined();
  });

  it('zonder open correctieverzoek staat er niets over', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    open('/besluiten/A-6', toetser);

    await kaart('Verslag van het onderzoek');
    expect(screen.queryByText(/correctieverzoek/)).toBeNull();
  });

  it('AUD-022: de vraag vóór het vaststellen noemt een open correctieverzoek ook; vaststellen kan', async () => {
    bff.routes[ZAAK] = ok(vaststellenMetCorrectieverzoek);
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));

    const vraag = await screen.findByRole('region', { name: 'De beschikking vaststellen en bekendmaken?' });
    expect(
      within(vraag).getByText(/^Er staat nog 1 correctieverzoek van de inwoner bij het verslag open\./),
    ).toBeDefined();
    expect(within(vraag).getByRole('button', { name: 'Ja, vaststellen en bekendmaken' })).toBeDefined();
  });

  it('zonder verstrekt verslag: dat staat er', async () => {
    bff.routes[ZAAK] = ok(besluitZonderVerslag);
    open('/besluiten/A-6', besluitvormer);

    expect(
      within(await kaart('Verslag van het onderzoek')).getByText('Er is geen verstrekt verslag bij deze melding.'),
    ).toBeDefined();
  });

  it('niet gevonden of niet voor jouw rol in deze stand (404)', async () => {
    open('/besluiten/A-6', toetser);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze zaak is niet gevonden, of ze wacht niet (meer) op jouw rol.',
    );
  });

  it('de toetser ziet geen knop om vast te stellen; de besluitvormer geen knoppen om te toetsen', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    open('/besluiten/A-6', toetser);
    expect(await screen.findByRole('button', { name: 'Goedkeuren' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Vaststellen en bekendmaken' })).toBeNull();
  });

  it('wacht op vaststellen, met alleen de rol toetser: lezen, geen knoppen', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    open('/besluiten/A-6', toetser);

    await kaart('Wat de consulent invulde');
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vaststellen en bekendmaken' })).toBeNull();
  });
});

describe('toetsen (R-029)', () => {
  it('goedkeuren: de versies die je zag; daarna wacht ze op vaststellen', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    bff.routes[GOEDKEUREN] = ok(besluitWachtOpVaststellen);
    open('/besluiten/A-6', toetser);
    fireEvent.click(await screen.findByRole('button', { name: 'Goedkeuren' }));

    await uitkomstMetFocus('De conceptbeschikking is goedgekeurd.');
    const [verzoek] = verzoekenNaar(GOEDKEUREN);
    expect(verzoek?.body).toEqual({ versie: 2, verslagversie: 1 });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(within(await kaart('Aanvraag')).getByText('wacht op vaststellen')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull();
  });

  it('terugsturen zonder reden: een fout bij het veld, geen verzoek', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    open('/besluiten/A-6', toetser);
    fireEvent.click(await screen.findByRole('button', { name: 'Terugsturen' }));
    // De knop is weg: de focus gaat naar het veld dat ervoor in de plaats komt.
    const reden = screen.getByLabelText('Reden van het terugsturen');
    await waitFor(() => expect(document.activeElement).toBe(reden));
    const versturen = screen.getByRole('button', { name: 'Terugsturen naar de consulent' });
    versturen.focus();
    fireEvent.click(versturen);

    expect(await screen.findByText(/^Vul een reden in/)).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(reden));
    expect(verzoekenNaar(TERUGSTUREN)).toHaveLength(0);
  });

  it('terugsturen met een reden: de versies en de reden; daarna een bevestiging', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    bff.routes[TERUGSTUREN] = ok({ ...besluitWachtOpToets, stand: 'teruggestuurd' });
    open('/besluiten/A-6', toetser);
    fireEvent.click(await screen.findByRole('button', { name: 'Terugsturen' }));
    fireEvent.change(screen.getByLabelText('Reden van het terugsturen'), {
      target: { value: 'Synthetisch: de omvang is niet gemotiveerd.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Terugsturen naar de consulent' }));

    await uitkomstMetFocus('is teruggestuurd naar de consulent');
    expect(verzoekenNaar(TERUGSTUREN)[0]?.body).toEqual({
      versie: 2,
      verslagversie: 1,
      reden: 'Synthetisch: de omvang is niet gemotiveerd.',
    });
    expect(screen.queryByRole('button', { name: 'Goedkeuren' })).toBeNull();
  });

  it('de getypte reden: een waarschuwing bij vertrek tot annuleren of versturen, ook na een fout (AUD-021)', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    bff.routes[TERUGSTUREN] = () => ({ status: 503 });
    open('/besluiten/A-6', toetser);
    const waarschuwt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    const typ = (tekst: string) =>
      fireEvent.change(screen.getByLabelText('Reden van het terugsturen'), { target: { value: tekst } });

    fireEvent.click(await screen.findByRole('button', { name: 'Terugsturen' }));
    expect(waarschuwt()).toBe(false);
    typ('Synthetisch: de omvang is niet gemotiveerd.');
    expect(waarschuwt()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Terugsturen naar de consulent' }));
    await screen.findByRole('alert');
    expect((screen.getByLabelText('Reden van het terugsturen') as HTMLTextAreaElement).value).toBe(
      'Synthetisch: de omvang is niet gemotiveerd.',
    );
    expect(waarschuwt()).toBe(true);

    // Annuleren wist de reden bewust, en de fout die erbij hoorde.
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(waarschuwt()).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Terugsturen' }));
    expect((screen.getByLabelText('Reden van het terugsturen') as HTMLTextAreaElement).value).toBe('');

    typ('Synthetisch: nog een keer.');
    bff.routes[TERUGSTUREN] = ok({ ...besluitWachtOpToets, stand: 'teruggestuurd' });
    fireEvent.click(screen.getByRole('button', { name: 'Terugsturen naar de consulent' }));
    await uitkomstMetFocus('is teruggestuurd naar de consulent');
    expect(waarschuwt()).toBe(false);
  });

  it('annuleren bij terugsturen: de knoppen komen terug, met de focus op Terugsturen', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    open('/besluiten/A-6', toetser);
    fireEvent.click(await screen.findByRole('button', { name: 'Terugsturen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.getByRole('button', { name: 'Goedkeuren' })).toBeDefined();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Terugsturen' })));
  });

  it.each([
    [422, 'eigen zaak', 'Je hebt deze beschikking zelf voorbereid. Een ander toetst haar (R-029).'],
    [422, 'geen toets in deze gemeente', 'Deze gemeente toetst niet vooraf.'],
    [409, 'concept veranderd', 'Het concept is intussen veranderd.'],
    [409, 'verslag veranderd', 'Er is een nieuwe versie van het verslag.'],
    [
      409,
      'aanbod veranderd',
      'De gemeente wijzigde na het aanbieden de aanbieder of het product van deze voorziening.',
    ],
    [409, 'inrichting veranderd', 'De gemeente wijzigde na het aanbieden de toets of wie het besluit ondertekent.'],
    [409, 'product beëindigd', 'De gemeente legde na het aanbieden een laatste dag vast voor dit product'],
    [409, 'niet in deze stand', 'De conceptbeschikking wacht hier niet meer op.'],
    [403, '', 'Alleen wie de rol toetser heeft, toetst een conceptbeschikking.'],
    [503, '', 'De melding is even bezet. Probeer het zo opnieuw.'],
  ])('goedkeuren geweigerd (%i %s): de reden in gewone taal', async (status, reden, tekst) => {
    bff.routes[ZAAK] = ok(besluitWachtOpToets);
    bff.routes[GOEDKEUREN] = () => ({ status, lichaam: { message: 'een zin', reden } });
    open('/besluiten/A-6', toetser);
    fireEvent.click(await screen.findByRole('button', { name: 'Goedkeuren' }));

    const fout = await screen.findByRole('alert');
    expect(fout.textContent).toContain(tekst);
    expect(fout.textContent).toContain('De conceptbeschikking is niet goedgekeurd.');
    expect(fout.textContent).not.toContain('een zin');
  });
});

describe('vaststellen en bekendmaken (R-030)', () => {
  it('eerst de vraag of je het zeker weet; annuleren doet niets', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));

    expect(
      await screen.findByRole('heading', { level: 3, name: 'De beschikking vaststellen en bekendmaken?' }),
    ).toBeDefined();
    expect(screen.getByText(/Dit kan niet worden teruggedraaid\.$/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    const knop = screen.getByRole('button', { name: 'Vaststellen en bekendmaken' });
    await waitFor(() => expect(document.activeElement).toBe(knop));
    expect(verzoekenNaar(VASTSTELLEN)).toHaveLength(0);
  });

  it('ja: de versies die je zag; daarna de dagtekening en of het binnen de beslistermijn was', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    bff.routes[VASTSTELLEN] = ok(bekendgemaaktBinnenTermijn);
    open('/besluiten/A-6', toetserEnBesluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen en bekendmaken' }));

    await uitkomstMetFocus('De beschikking is vastgesteld en bekendgemaakt.');
    const [verzoek] = verzoekenNaar(VASTSTELLEN);
    expect(verzoek?.body).toEqual({ versie: 2, verslagversie: 1 });
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    const uitkomst = await kaart('Bekendgemaakt');
    expect(within(uitkomst).getByText('24 november 2026')).toBeDefined();
    expect(within(uitkomst).getByText('1 december 2026 (binnen de beslistermijn)')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Vaststellen en bekendmaken' })).toBeNull();
  });

  it.each([
    [422, { reden: 'toets ontbreekt' }, 'De conceptbeschikking is nog niet goedgekeurd bij de toets.'],
    [
      422,
      { reden: 'onvolledig', ontbreekt: ['omvang', 'functie'] },
      'Er ontbreekt nog iets: de omvang (volume, eenheid en frequentie), de functie van wie namens het college besluit (instelling van de gemeente).',
    ],
    [
      422,
      { reden: 'bericht niet geldig' },
      'De gegevens van de inwoner in de BRP passen niet in het bericht aan de aanbieder, bijvoorbeeld door een straatnaam van meer dan 24 tekens. Neem contact op met beheer. De conceptbeschikking is niet vastgesteld.',
    ],
    [422, { reden: 'cliënt zonder BSN' }, 'Van de inwoner is geen BSN bekend.'],
    [409, { reden: 'al vastgesteld' }, 'De beschikking is al vastgesteld. De consulent verstuurt haar per post.'],
    [409, { reden: 'al bekendgemaakt' }, 'De beschikking is al vastgesteld en bekendgemaakt.'],
    [409, { reden: 'ingetrokken' }, 'De inwoner trok de aanvraag in. De conceptbeschikking is niet vastgesteld.'],
    [409, { reden: 'concept veranderd' }, 'Het concept is intussen veranderd.'],
    [
      409,
      { reden: 'verslag veranderd' },
      'Er is een nieuwe versie van het verslag. De conceptbeschikking is niet vastgesteld. De consulent controleert het concept en biedt het opnieuw aan',
    ],
    [403, {}, 'Alleen wie de rol besluitvormer heeft, stelt een beschikking vast.'],
  ])('geweigerd (%i %o): de reden in gewone taal, en de knop komt terug', async (status, lichaam, tekst) => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    bff.routes[VASTSTELLEN] = () => ({ status, lichaam });
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen en bekendmaken' }));

    expect((await screen.findByRole('alert')).textContent).toContain(tekst);
    const knop = screen.getByRole('button', { name: 'Vaststellen en bekendmaken' });
    await waitFor(() => expect(document.activeElement).toBe(knop));
  });

  it('geweigerd om een nieuw verslag: het scherm haalt niets stil op en probeert het niet opnieuw (GC-192)', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    bff.routes[VASTSTELLEN] = () => ({ status: 409, lichaam: { reden: 'verslag veranderd' } });
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen en bekendmaken' }));

    await screen.findByRole('alert');
    expect(apiVerzoeken()).toEqual([ZAAK, VASTSTELLEN]);
    expect(within(await kaart('Verslag van het onderzoek')).getByText(/^Versie 1,/)).toBeDefined();
  });

  it('zonder instemming met het portaal: vaststellen, en pas de consulent maakt bekend, per post (GC-152)', async () => {
    bff.routes[ZAAK] = ok(besluitZonderInstemming);
    bff.routes[VASTSTELLEN] = ok(vastgesteldVoorDePost);
    open('/besluiten/A-6', besluitvormer);

    expect(await screen.findByText(/^De inwoner stemde niet in met berichten via Mijn Wmo\./)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Vaststellen en bekendmaken' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Vaststellen' }));
    expect(screen.queryByText(/als bericht in Mijn Wmo/)).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen' }));

    expect((await uitkomstMetFocus('is vastgesteld')).textContent).toBe(
      'De beschikking is vastgesteld. De consulent verstuurt haar per post.',
    );
    expect(screen.queryByRole('region', { name: 'Bekendgemaakt' })).toBeNull();
    const uitkomst = await kaart('Vastgesteld');
    expect(within(uitkomst).getByText('24 november 2026')).toBeDefined();
    // Of het op tijd is, blijkt pas bij het versturen.
    expect(within(uitkomst).getByText('1 december 2026')).toBeDefined();
    expect(uitkomst.textContent).not.toMatch(/beslistermijn/);
  });

  it('wie zelf voorbereidde, stelt niet vast: dat staat er, en de knop blijft (AUD-032)', async () => {
    bff.routes[ZAAK] = ok(besluitWachtOpVaststellen);
    bff.routes[VASTSTELLEN] = () => ({ status: 422, lichaam: { reden: 'eigen zaak' } });
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen en bekendmaken' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Je schreef mee aan het verslag of het concept. Een ander stelt de beschikking vast (R-030). De conceptbeschikking is niet vastgesteld.',
    );
    expect(screen.getByRole('button', { name: 'Vaststellen en bekendmaken' })).toBeDefined();
  });

  it('zonder te bepalen einde van de beslistermijn: bekendgemaakt, en of het op tijd was is onbekend (#505)', async () => {
    bff.routes[ZAAK] = ok(besluitZonderEinddatum);
    bff.routes[VASTSTELLEN] = ok(bekendgemaaktZonderEinddatum);
    open('/besluiten/A-6', besluitvormer);
    fireEvent.click(await screen.findByRole('button', { name: 'Vaststellen en bekendmaken' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ja, vaststellen en bekendmaken' }));

    expect(
      within(await kaart('Bekendgemaakt')).getByText(
        'onbekend; of dit binnen de beslistermijn was, is niet te bepalen',
      ),
    ).toBeDefined();
  });
});
