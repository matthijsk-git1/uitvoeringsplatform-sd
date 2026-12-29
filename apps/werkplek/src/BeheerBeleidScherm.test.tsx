import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, geweigerd, ok } from './test/nep-bff';
import { geldend, goedgekeurd, metVoorstel, nogGeenBeleid, zonderInkomen } from './voorbeelden/beleid';
import { zonderBeleidErna } from './voorbeelden/beleidsgevolgen';
import { beleidsvoorstel } from './voorbeelden/beleidsvoorstel';
import { beheerder, consulent } from './voorbeelden/ik';

// Het beleid voor bijzondere bijstand op `/beheer/inrichting/beleid` (R-080, ADR-0052). De API toetst alles; het scherm leest wat er getypt staat, laat
// oud naast nieuw zien en stuurt het hele beleid mee.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/beleid';
const NIEUW = 'Nieuw beleid voorstellen';
const { beleid: beleidswens } = beleidsvoorstel;
const PERIODE = 'vanaf 1 maart 2027 tot en met 31 december 2027';

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/beleid');
  render(<App />);
};
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const veld = (naam: string) => screen.getByRole<HTMLInputElement>('textbox', { name: naam });
const dag = (naam: string) => screen.getByLabelText<HTMLInputElement>(naam);
const vul = (invoer: HTMLElement, value: string) => fireEvent.change(invoer, { target: { value } });
const posts = () => bff.verzoeken.filter((v) => v.methode === 'POST').map((v) => [v.pad, v.body]);

async function openFormulier() {
  open();
  await kaart('Nieuw beleid');
  klik(NIEUW);
}

function vulIn() {
  vul(dag('Gaat in op'), beleidswens.ingangsdag);
  vul(veld('Vrijgesteld inkomen'), '110');
  vul(veld('Draagkracht'), '25,5%');
  fireEvent.click(screen.getByRole('radio', { name: 'Ja, een eigen bedrag' }));
  vul(veld('Eigen drempelbedrag'), '100');
  vul(veld('Aanvraagtermijn'), '');
  vul(veld('Bron'), beleidswens.bron);
  vul(veld('Waarom'), 'Het college stelde ze vast.');
}

beforeEach(() => {
  bff.ingelogd(beheerder);
  bff.routes[`GET ${PAD}`] = ok(geldend);
  bff.routes[`POST ${PAD}/voorstellen/gevolgen`] = ok(zonderBeleidErna);
  bff.routes[`POST ${PAD}/voorstellen`] = ok({});
  bff.routes[`POST ${PAD}/voorstellen/9/intrekken`] = ok({});
});

describe('het beleid', () => {
  it('wat er geldt, met de bron en het doel van de raadpleging', async () => {
    open();
    const van = within(await kaart('Beleid vanaf 1 februari 2027 tot en met 31 december 2027'));
    expect(
      van
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell').map(celtekst)),
    ).toEqual([
      ['Vrijgesteld inkomen', '100% van de norm'],
      ['Draagkracht', '35% van het inkomen daarboven'],
      ['Draagkrachtperiode', '12 maanden'],
      ['Drempelbedrag', 'Het landelijke bedrag'],
      ['Aanvraagtermijn', '3 maanden'],
      ['Bron', 'Beleidsregels bijzondere bijstand 2027 (synthetisch)'],
    ]);
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
  });

  it('wat er nog komt heeft een eigen kaart, en de wijzigingen noemen beide personen', async () => {
    bff.routes[`GET ${PAD}`] = ok(goedgekeurd);
    open();
    expect((await kaart(`Beleid ${PERIODE}`)).textContent).toContain('25,5% van het inkomen daarboven');
    expect((await kaart('Nieuw beleid')).textContent).toContain('Goedgekeurd door Gijs Synthetisch');
    const wijzigingen = within(await kaart('Laatste wijzigingen')).getAllByRole('row');
    expect(wijzigingen.slice(1).map((r) => celtekst(within(r).getAllByRole('cell').at(-1) as HTMLElement))).toEqual([
      'Gijs Synthetisch, op voorstel van Bram Synthetisch',
      'Technisch beheer, buiten de werkplek om',
    ]);
  });

  it('zonder beleid, en zonder bijzondere bijstand, staat dat er', async () => {
    bff.routes[`GET ${PAD}`] = ok(nogGeenBeleid);
    open();
    expect(await screen.findByText('Er is nog geen beleid vastgelegd.', { exact: false })).toBeTruthy();
    klik(NIEUW);
    expect(veld('Bron').value).toBe('');
  });

  it('een gemeente zonder bijzondere bijstand heeft geen formulier', async () => {
    bff.routes[`GET ${PAD}`] = ok(zonderInkomen);
    open();
    expect(
      await screen.findByText('Bijzondere bijstand staat bij deze gemeente nog niet aan', { exact: false }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: NIEUW })).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan het beleid voor bijzondere bijstand beheren.'],
    [500, 'Het beleid kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
  });

  it('zonder de rol beheerder is er geen scherm', async () => {
    bff.ingelogd(consulent);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith(PAD))).toEqual([]);
  });
});

describe('nieuw beleid voorstellen', () => {
  it('het formulier staat klaar met wat er het laatst geldt, behalve de ingangsdag', async () => {
    await openFormulier();
    expect(dag('Gaat in op').value).toBe('');
    expect(dag('Geldt tot en met').value).toBe('2027-12-31');
    const namen = ['Vrijgesteld inkomen', 'Draagkracht', 'Draagkrachtperiode', 'Aanvraagtermijn', 'Bron'];
    expect(namen.map((naam) => veld(naam).value)).toEqual([
      '100',
      '35',
      '12',
      '3',
      'Beleidsregels bijzondere bijstand 2027 (synthetisch)',
    ]);
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Ja, het landelijke bedrag' }).checked).toBe(true);
    expect(screen.getByText('Het landelijke bedrag is deze maand € 181,00.', { exact: false })).toBeTruthy();
  });

  it('eerst oud naast nieuw, dan het voorstel; het hele beleid gaat mee, met de versie en de reden', async () => {
    await openFormulier();
    vulIn();
    klik('Voorstel nakijken');
    const vergelijking = within(await screen.findByRole('table', { name: 'Oud en nieuw beleid' }));
    expect(vergelijking.getAllByRole('row')).toHaveLength(7);
    expect(posts()).toEqual([[`${PAD}/voorstellen/gevolgen`, beleidswens]]);
    bff.routes[`GET ${PAD}`] = ok(metVoorstel);
    klik('Ja, voorstellen');
    expect(await screen.findByText(`Voorgesteld: nieuw beleid ${PERIODE}.`, { exact: false })).toBeTruthy();
    expect(posts().at(-1)).toEqual([
      `${PAD}/voorstellen`,
      { beleid: beleidswens, waarom: 'Het college stelde ze vast.', versie: 6 },
    ]);
    expect(screen.queryByRole('form', { name: NIEUW })).toBeNull();
    expect(screen.queryByRole('button', { name: NIEUW })).toBeNull();
  });

  it('wat niet te lezen is, staat bij het veld, met de focus op het eerste; er gaat niets naar de API', async () => {
    await openFormulier();
    vul(veld('Draagkracht'), 'veel');
    vul(veld('Draagkrachtperiode'), '1,5');
    fireEvent.click(screen.getByRole('radio', { name: 'Ja, een eigen bedrag' }));
    vul(veld('Aanvraagtermijn'), 'drie');
    vul(veld('Bron'), ' ');
    klik('Voorstel nakijken');
    await waitFor(() => expect(document.activeElement).toBe(dag('Gaat in op')));
    for (const fout of [
      'Vul een bestaande dag in.',
      'Vul een percentage in, bijvoorbeeld 35 of 37,5.',
      'Vul een aantal maanden in.',
      'Vul een bedrag in, bijvoorbeeld 1.448,05.',
      'Vul een aantal maanden in, of niets.',
      'Vul een bron in.',
      'Vul een reden in.',
    ]) {
      expect(screen.getByText(fout)).toBeTruthy();
    }
    expect(posts()).toEqual([]);
  });

  it.each([
    ['periode ongeldig', 'Nieuw beleid begint op de eerste dag van een maand', 'Gaat in op'],
    [
      'eigen drempelbedrag te hoog',
      'Een eigen drempelbedrag mag niet hoger zijn dan het landelijke.',
      'Eigen drempelbedrag',
    ],
  ])('weigert de API met "%s", dan staat dat bij het veld', async (reden, tekst, naam) => {
    bff.routes[`POST ${PAD}/voorstellen/gevolgen`] = geweigerd(422, reden);
    await openFormulier();
    vulIn();
    klik('Voorstel nakijken');
    expect((await screen.findByRole('alert')).textContent).toContain(tekst);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(naam)));
    expect(screen.queryByRole('button', { name: 'Ja, voorstellen' })).toBeNull();
  });

  it('was een collega eerder, dan staat diens voorstel er nu', async () => {
    await openFormulier();
    vulIn();
    klik('Voorstel nakijken');
    await screen.findByRole('button', { name: 'Ja, voorstellen' });
    bff.routes[`POST ${PAD}/voorstellen`] = geweigerd(422, 'al een voorstel');
    bff.routes[`GET ${PAD}`] = ok(metVoorstel);
    klik('Ja, voorstellen');
    expect((await screen.findByRole('alert')).textContent).toContain('Er staat al een voorstel open');
    expect((await kaart('Nieuw beleid')).textContent).toContain('Het college stelde de nieuwe beleidsregels vast.');
  });

  it('annuleren sluit het formulier, met de focus op de knop', async () => {
    await openFormulier();
    klik('Annuleren');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: NIEUW })));
    expect(posts()).toEqual([]);
  });

  it('een open voorstel intrekken, na een vraag', async () => {
    bff.routes[`GET ${PAD}`] = ok(metVoorstel);
    open();
    const van = await kaart('Nieuw beleid');
    expect(van.textContent).toContain(`nieuw beleid ${PERIODE}. Wacht op goedkeuring`);
    klik('Voorstel intrekken: Beleid bijzondere bijstand');
    klik('Ja, intrekken');
    expect(await screen.findByText('Het voorstel voor “Beleid bijzondere bijstand” is ingetrokken.')).toBeTruthy();
    expect(posts()).toEqual([[`${PAD}/voorstellen/9/intrekken`, {}]]);
  });
});
