import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { geweigerd, gebruikNepBff, ok } from './test/nep-bff';
import { consulent, inkomensconsulent, inkomensteamleider } from './voorbeelden/ik';
import { gevondenAanvrager } from './voorbeelden/papierenaanvraag';
import { papierformulier } from './voorbeelden/papierformulier';

// Een aanvraag op papier aannemen (R-097 van inkomen, V-I39). De regels toetst de API; hier wat het scherm vraagt, stuurt en toont, dat het nooit iets invult
// wat de brief niet zegt, en dat het BSN nergens blijft staan.

const bff = gebruikNepBff();

const OPZOEKEN = 'POST /api/inkomen/aanvragers/opzoeken';
const FORMULIER = 'GET /api/inkomen/papieren-aanvragen/formulier/2027-02-08';
const AANNEMEN = 'POST /api/inkomen/papieren-aanvragen';
const BSN = '999990019';
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);

const open = () => {
  window.history.replaceState({}, '', '/bijstand/papieren-aanvraag');
  render(<App />);
};
const vul = (label: string | RegExp, waarde: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: waarde } });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (vraag: string | RegExp, antwoord: string | RegExp) =>
  fireEvent.click(within(screen.getByRole('group', { name: vraag })).getByRole('radio', { name: antwoord }));
const kiesBestand = () =>
  fireEvent.change(screen.getByLabelText('Scan van de brief'), {
    target: { files: [new File(['%PDF-1.7 synthetisch'], 'brief.pdf', { type: 'application/pdf' })] },
  });

/** Zoekt de aanvrager op en bevestigt dat die klopt. */
async function naarDeBrief() {
  open();
  await screen.findByLabelText('BSN van de aanvrager');
  vul('BSN van de aanvrager', BSN);
  klik('Opzoeken');
  await screen.findByRole('heading', { name: 'Klopt dit met de brief?' });
  klik('Ja, dit klopt');
  await screen.findByRole('form', { name: 'De brief overnemen' });
}
async function metDag() {
  await naarDeBrief();
  kiesBestand();
  kies('Hoe kwam de brief binnen?', 'Per post');
  vul('Dag waarop de gemeente de brief ontving', '2027-02-08');
  await screen.findByRole('group', { name: 'Met wie woont de inwoner?' });
}
const NIET = 'Dit staat niet in de brief';
function zegtNiets() {
  kies('Met wie woont de inwoner?', NIET);
  kies('Wat was het inkomen in januari 2027?', NIET);
  kies('Hoeveel vermogen heeft de inwoner?', NIET);
  kies('Noemt de brief het rekeningnummer van de inwoner?', 'Nee');
  kies('Wie stuurde de brief?', 'De inwoner zelf');
}

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
  bff.routes[OPZOEKEN] = ok(gevondenAanvrager);
  bff.routes[FORMULIER] = ok(papierformulier);
  bff.routes[AANNEMEN] = () => ({ status: 201, lichaam: { id: 'IA-9', zaaknummer: '2027-000031' } });
});

describe('de aanvrager opzoeken', () => {
  it('een BSN zonder negen cijfers gaat niet naar de API', async () => {
    open();
    await screen.findByLabelText('BSN van de aanvrager');
    vul('BSN van de aanvrager', '12345');
    klik('Opzoeken');
    expect(await screen.findByText('Een BSN heeft negen cijfers.')).toBeTruthy();
    expect(lichamen(OPZOEKEN)).toEqual([]);
  });

  it('toont naam, geboortedatum en adres om te vergelijken, en het BSN nergens meer', async () => {
    open();
    await screen.findByLabelText('BSN van de aanvrager');
    vul('BSN van de aanvrager', ` ${BSN} `);
    klik('Opzoeken');
    expect(await screen.findByText('Nora Synthetisch')).toBeTruthy();
    expect(screen.getByText('14 mei 1992')).toBeTruthy();
    expect(screen.getByText('Voorbeeldstraat 12, 1234 AB Vlietdorp')).toBeTruthy();
    expect(lichamen(OPZOEKEN)).toEqual([{ bsn: BSN }]);
    expect(document.body.innerHTML).not.toContain(BSN);
    expect(window.location.href).not.toContain(BSN);

    klik('Nee, opnieuw zoeken');
    const veld = await screen.findByLabelText<HTMLInputElement>('BSN van de aanvrager');
    expect(veld.value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(veld));
  });

  it.each([
    ['bsn onbekend', /Bij dit BSN is niemand gevonden/],
    ['bsn klopt niet', /Dit BSN klopt niet/],
  ])('%s: de fout staat bij het veld, en het BSN is weg', async (reden, tekst) => {
    bff.routes[OPZOEKEN] = geweigerd(422, reden);
    open();
    await screen.findByLabelText('BSN van de aanvrager');
    vul('BSN van de aanvrager', BSN);
    klik('Opzoeken');
    expect(await screen.findByText(tekst)).toBeTruthy();
    const veld = screen.getByLabelText<HTMLInputElement>('BSN van de aanvrager');
    expect(document.activeElement).toBe(veld);
    expect(veld.value).toBe('');
  });

  it('wie niet in een team van Inkomen zit, leest dat (403)', async () => {
    bff.routes[OPZOEKEN] = () => ({ status: 403 });
    open();
    await screen.findByLabelText('BSN van de aanvrager');
    vul('BSN van de aanvrager', BSN);
    klik('Opzoeken');
    expect(await screen.findByText(/Alleen wie in een team van Inkomen zit/)).toBeTruthy();
  });
});

describe('de brief overnemen', () => {
  it('kiest niets vooraf: zonder keuzes gaat er niets weg, en de focus gaat naar het eerste veld', async () => {
    await metDag();
    expect(screen.queryAllByRole<HTMLInputElement>('radio').filter((r) => r.checked)).toHaveLength(1);
    klik('Aanvraag aannemen');
    expect(await screen.findAllByText('Maak een keuze.')).toHaveLength(5);
    expect(document.activeElement).toBe(
      within(screen.getByRole('group', { name: 'Met wie woont de inwoner?' })).getAllByRole('radio')[0],
    );
    expect(lichamen(AANNEMEN)).toEqual([]);
  });

  it('een brief die niets zegt: alles wat ontbreekt gaat als onbekend mee', async () => {
    await metDag();
    zegtNiets();
    klik('Aanvraag aannemen');
    expect(await screen.findByText(/aangenomen met zaaknummer 2027-000031/)).toBeTruthy();
    expect(lichamen(AANNEMEN)).toEqual([
      {
        bsn: BSN,
        weg: 'post',
        ontvangenOp: '2027-02-08',
        leefvorm: null,
        maandinkomen: null,
        vermogen: null,
        rekeningnummer: null,
        kantoor: null,
        scan: btoa('%PDF-1.7 synthetisch'),
        inzending: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
      },
    ]);
    // Klaar voor de volgende brief, zonder iets van deze.
    expect(screen.getByLabelText<HTMLInputElement>('BSN van de aanvrager').value).toBe('');
    expect(screen.queryByText('Nora Synthetisch')).toBeNull();
  });

  it('alles ingevuld, van een advocaat die het geld zelf wil', async () => {
    await metDag();
    kies('Met wie woont de inwoner?', 'Woont alleen');
    kies('Wat was het inkomen in januari 2027?', 'Dit staat in de brief');
    vul('Netto inkomen in januari 2027', '1.448,05');
    kies('Hoeveel vermogen heeft de inwoner?', /^Meer dan/);
    vul('Vermogen', '9.000');
    kies('Noemt de brief het rekeningnummer van de inwoner?', 'Ja');
    vul('Rekeningnummer (IBAN)', 'NL20 INGB 0001 2345 67');
    kies('Wie stuurde de brief?', 'Het kantoor van de advocaat');
    vul('Naam van het kantoor', ' Advocatenkantoor Voorbeeld ');
    kies('Vraagt het kantoor om het geld zelf te krijgen?', 'Ja');
    klik('Aanvraag aannemen');
    await screen.findByText(/aangenomen met zaaknummer/);
    expect(lichamen(AANNEMEN)[0]).toMatchObject({
      leefvorm: 'alleen',
      maandinkomen: 144_805,
      vermogen: { getoondeGrens: 826_500, bedrag: 900_000 },
      rekeningnummer: 'NL20 INGB 0001 2345 67',
      kantoor: { naam: 'Advocatenkantoor Voorbeeld', wilBetaling: true },
    });
  });

  it('een dag waarmee het niet kan: de reden staat bij de dag, en er is niets over te nemen', async () => {
    bff.routes['GET /api/inkomen/papieren-aanvragen/formulier/2026-12-31'] = geweigerd(
      422,
      'geen vermogensgrens bekend',
    );
    await naarDeBrief();
    vul('Dag waarop de gemeente de brief ontving', '2026-12-31');
    expect(await screen.findByText(/geen vermogensgrens vastgelegd/)).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Met wie woont de inwoner?' })).toBeNull();
  });

  it('een andere dag met een andere grens: de vraag over het vermogen begint opnieuw', async () => {
    bff.routes['GET /api/inkomen/papieren-aanvragen/formulier/2027-07-02'] = ok({
      inkomensmaand: '2027-06-01',
      vermogensgrens: 830_000,
      vermogensgrensMetPartner: null,
    });
    await metDag();
    kies('Met wie woont de inwoner?', 'Woont alleen');
    kies('Hoeveel vermogen heeft de inwoner?', /^Niet meer dan/);
    vul('Dag waarop de gemeente de brief ontving', '2027-07-02');
    const vermogen = await screen.findByRole('group', { name: 'Hoeveel vermogen heeft de inwoner?' });
    expect(within(vermogen).getByText(/^Niet meer dan €\s8\.300,00$/)).toBeTruthy();
    expect(
      within(vermogen)
        .getAllByRole<HTMLInputElement>('radio')
        .some((r) => r.checked),
    ).toBe(false);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Woont alleen' }).checked).toBe(true);
  });

  it('zonder duidelijk antwoord blijft alles staan, en gaat dezelfde sleutel nog een keer mee (ADR-0046)', async () => {
    const aangenomen = bff.routes[AANNEMEN]!;
    bff.routes[AANNEMEN] = () => ({ status: 504 });
    await metDag();
    zegtNiets();
    klik('Aanvraag aannemen');
    expect(await screen.findByText(/Is ze er al, dan komt er geen tweede/)).toBeTruthy();
    bff.routes[AANNEMEN] = aangenomen;
    klik('Aanvraag aannemen');
    await screen.findByText(/aangenomen met zaaknummer/);
    const [eerste, tweede] = lichamen(AANNEMEN);
    expect(tweede).toEqual(eerste);
  });

  it('een weigering van de API staat bij het veld', async () => {
    bff.routes[AANNEMEN] = geweigerd(422, 'alleen PDF, JPEG of PNG');
    await metDag();
    zegtNiets();
    klik('Aanvraag aannemen');
    expect(await screen.findByText('De inhoud van dit bestand is geen PDF, JPEG of PNG.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText('Scan van de brief'));
  });
});

describe('wie het mag', () => {
  it.each([
    [inkomensconsulent, 'Doel: bijstandsaanvraag aannemen.'],
    [inkomensteamleider, 'Doel: bijstandsaanvraag aannemen als teamleider.'],
  ])('elke rol heeft het eigen doel', async (ik, doel) => {
    bff.ingelogd(ik);
    open();
    expect(await screen.findByText(doel)).toBeTruthy();
    const kop = within(screen.getByRole('navigation', { name: 'Werkplek' }));
    expect(kop.getByRole('link', { name: 'Aanvraag op papier aannemen' })).toBeTruthy();
  });

  it('een consulent van de Wmo ziet het scherm en de link niet', async () => {
    bff.ingelogd(consulent);
    open();
    expect(await screen.findByRole('heading', { name: 'Geen toegang tot dit scherm' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Aanvraag op papier aannemen' })).toBeNull();
  });
});
