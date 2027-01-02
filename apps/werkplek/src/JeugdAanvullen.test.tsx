import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { uitkomstMetFocus } from './test/uitkomst';
import { jeugdbesluitvormer, jeugdconsulent, jeugdteamleider } from './voorbeelden/ik';
import { jeugdaanvulbrief } from './voorbeelden/jeugdaanvulbrief';
import { jeugdaanvullingMetBericht, jeugdaanvullingMetBrief } from './voorbeelden/jeugdaanvulling-gevraagd';
import {
  aanvulbriefNogNietOpDePost,
  aanvulbriefNooitGeopend,
  aanvullingNaHetAanbiedenJeugd,
  aanvullingVanDeOuderAfwachten,
  aanvullingVanDeOuderNietOpTijd,
  bekendgemaaktNietBehandelen,
  jeugdaanvraagNietBehandelen,
  leegJeugdbesluit,
  nietBehandelenVoorbijJeugd,
} from './voorbeelden/jeugdbesluit';
import { jeugdNietBehandelenBrief } from './voorbeelden/jeugdbesluit-brief';
import { nietBehandelenTerVaststelling } from './voorbeelden/jeugdbesluit-ter-vaststelling';
import { eersteJeugdstukVastgelegd } from './voorbeelden/jeugdstuk-vastgelegd';
import { jeugdteams } from './voorbeelden/jeugdteams';
import { jeugdwerkvoorraadStaatStil } from './voorbeelden/jeugdwerkvoorraad';

// De ouder om een aanvulling vragen en de aanvraag niet behandelen (R-094 van jeugd). Wat de Wmo en Jeugd delen, staat in `Aanvullen.test.tsx`; hier de
// woorden, de routes en wat bij Jeugd anders is: per post telt de vraag pas als de brief open is geweest.

const bff = gebruikNepBff();
const PAD = '/api/jeugd/aanvragen/JA-1/besluit';
const BESLUIT = `GET ${PAD}`;
const OPSLAAN = `PUT ${PAD}`;
const VRAGEN = `POST ${PAD}/aanvulverzoek`;
const BRIEF = `POST ${PAD}/aanvulverzoek/brief`;
const VASTLEGGEN = `POST ${PAD}/aanvulling`;

async function open(): Promise<void> {
  window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1/besluit');
  render(<App />);
  await screen.findByRole('form', { name: 'Besluit' });
}

const verstuurd = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route);
const kaart = (naam: string) => screen.findByRole('region', { name: naam });
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
/** Bij Uitstel staan dezelfde manieren. */
const kiesWeg = (naam: string) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: /^Hoe kwam het binnen/ })).getByRole('radio', { name: naam }),
  );
const vul = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const weigert =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'een zin', reden } });

const KAART = 'Aanvulling van de aanvraag';
const STUK = 'Wat ontbreekt er?';

beforeEach(() => bff.ingelogd(jeugdconsulent));

describe('de ouder om een aanvulling vragen (R-094)', () => {
  const stelDeVraag = () => {
    vul(STUK, 'Synthetisch: het verslag van school');
    vul('Laatste dag om aan te vullen', '2027-02-24');
    klik('Om een aanvulling vragen');
    klik('Ja, vraag om een aanvulling');
  };

  it('als bericht: daarna staat de termijn stil en kan het niet nog eens', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESLUIT] = ok(aanvullingVanDeOuderAfwachten);
      return ok(jeugdaanvullingMetBericht)();
    };
    await open();
    expect(screen.getByText(/Schrijf niets op over de andere ouder\. Eén ding per veld/)).toBeDefined();
    stelDeVraag();

    await uitkomstMetFocus(
      'De ouder kan de aanvraag aanvullen tot en met 24 februari 2027. De vraag staat als bericht',
    );
    expect(verstuurd(VRAGEN)[0]?.body).toEqual({
      stukken: ['Synthetisch: het verslag van school'],
      uiterlijk: '2027-02-24',
    });
    expect((await kaart('Eerst nodig')).textContent).toContain('wacht op een aanvulling');
    expect((await kaart(KAART)).textContent).toContain('Zolang staat de beslistermijn stil.');
    expect(screen.queryByLabelText(STUK)).toBeNull();
  });

  it('de ouder is niet bevoegd: er gaat niets uit, met waarom, en wat er staat blijft staan', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    bff.routes[VRAGEN] = weigert(422, 'aanvrager niet bevoegd');
    await open();
    stelDeVraag();
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^De vraag is niet gesteld\. De ouder die aanvroeg heeft volgens de gezagsbron nu geen gezag/,
    );
    expect((screen.getByLabelText(STUK) as HTMLInputElement).value).toContain('school');
  });

  it('per post: de vraag telt pas als de brief open is geweest', async () => {
    bff.routes[BESLUIT] = ok(leegJeugdbesluit);
    bff.routes[VRAGEN] = () => {
      bff.routes[BESLUIT] = ok(aanvulbriefNogNietOpDePost);
      return ok(jeugdaanvullingMetBrief)();
    };
    bff.routes[BRIEF] = () => {
      bff.routes[BESLUIT] = ok(aanvullingVanDeOuderAfwachten);
      return ok(jeugdaanvulbrief)();
    };
    await open();
    stelDeVraag();
    await uitkomstMetFocus('Druk de vraag hieronder af');
    expect((await kaart('Eerst nodig')).textContent).toContain('de vraag om een aanvulling is nog niet verstuurd');
    expect(screen.queryByRole('button', { name: 'Aanvulling vastleggen' })).toBeNull();
  });

  it('openen vraagt de stand opnieuw, en de brief blijft open om af te drukken', async () => {
    bff.routes[BESLUIT] = ok(aanvulbriefNogNietOpDePost);
    bff.routes[BRIEF] = () => {
      bff.routes[BESLUIT] = ok({
        ...aanvullingVanDeOuderAfwachten,
        aanvulling: aanvullingVanDeOuderAfwachten.aanvulling && {
          ...aanvullingVanDeOuderAfwachten.aanvulling,
          kanaal: 'post',
        },
      });
      return ok(jeugdaanvulbrief)();
    };
    await open();
    klik('Brief openen');
    const brief = await screen.findByRole('article', { name: 'Wij hebben nog iets van u nodig' });
    for (const deel of [...jeugdaanvulbrief.stukken, jeugdaanvulbrief.hoe, 'ambulante jeugdhulp voor Kai Synthetisch'])
      expect(brief.textContent).toContain(deel);
    await waitFor(() => expect(screen.queryByText(/dus de vraag telt nog niet/)).toBeNull());
    expect((await kaart('Eerst nodig')).textContent).toContain('wacht op een aanvulling');
    expect(screen.getByRole('button', { name: 'Brief afdrukken' })).toBeDefined();
  });

  it('de brief ging nooit open: de ouder kreeg de vraag niet, en vragen kan opnieuw', async () => {
    bff.routes[BESLUIT] = ok(aanvulbriefNooitGeopend);
    await open();
    expect((await kaart(KAART)).textContent).toContain('De brief met de vraag is niet op tijd geopend.');
    expect(screen.queryByRole('button', { name: 'Brief openen' })).toBeNull();
    expect(screen.getByLabelText(STUK)).toBeDefined();
    expect(screen.queryByRole('radio', { name: 'Niet behandelen' })).toBeNull();
  });

  it('vastleggen wat er binnenkwam', async () => {
    bff.routes[BESLUIT] = ok(aanvullingVanDeOuderAfwachten);
    bff.routes[VASTLEGGEN] = ok(eersteJeugdstukVastgelegd);
    await open();
    kies('Synthetisch: het laatste verslag van school');
    vul('Dag waarop het binnenkwam', '2027-02-22');
    kiesWeg('Per e-mail');
    klik('Aanvulling vastleggen');
    klik('Ja, leg dit vast');
    await uitkomstMetFocus('Vastgelegd wat er op 22 februari 2027 binnenkwam. Er ontbreekt nog iets.');
    expect(verstuurd(VASTLEGGEN)[0]?.body).toEqual({ stuk: 1, dag: '2027-02-22', weg: 'e-mail' });
  });

  it('er kwam iets binnen na het aanbieden: opnieuw aanbieden', async () => {
    bff.routes[BESLUIT] = ok(aanvullingNaHetAanbiedenJeugd);
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('Na het aanbieden kwam er een aanvulling');
    expect(screen.getByRole('button', { name: 'Aanbieden om vast te stellen' })).toBeDefined();
  });
});

describe('de aanvraag niet behandelen (R-094)', () => {
  it('niet op tijd: alleen een motivering, en opslaan', async () => {
    bff.routes[BESLUIT] = ok(aanvullingVanDeOuderNietOpTijd);
    bff.routes[OPSLAAN] = ok(jeugdaanvraagNietBehandelen);
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('moet uiterlijk op 24 maart 2027 bekend zijn');
    kies('Niet behandelen');
    for (const label of ['Ingangsdatum', 'Einddatum']) expect(screen.queryByLabelText(label)).toBeNull();
    vul('Motivering', 'Synthetische motivering.');
    klik('Concept opslaan');
    await waitFor(() => expect(verstuurd(OPSLAAN)).toHaveLength(1));
    expect(verstuurd(OPSLAAN)[0]?.body).toEqual({
      versie: 0,
      uitkomst: 'niet behandelen',
      motivering: 'Synthetische motivering.',
    });
  });

  it('de vier weken zijn voorbij: de consulent kiest een ander besluit', async () => {
    bff.routes[BESLUIT] = ok(nietBehandelenVoorbijJeugd);
    await open();
    expect((await kaart('Eerst nodig')).textContent).toContain('de vier weken na de laatste dag niet voorbij zijn');
  });

  it('bekendgemaakt, en de brief: wat er ontbreekt en dat een nieuwe aanvraag kan', async () => {
    bff.routes[BESLUIT] = ok(bekendgemaaktNietBehandelen);
    window.history.replaceState({}, '', '/jeugd/aanvragen/JA-1/besluit');
    const scherm = render(<App />);
    const besluit = await kaart('Het besluit');
    expect(besluit.textContent).toContain('Synthetisch: welke medicijnen Kai gebruikt');
    expect(besluit.textContent).toContain('U kunt opnieuw een aanvraag doen.');
    expect(within(besluit).queryByText('Aanbieder')).toBeNull();
    scherm.unmount();

    bff.routes[BESLUIT] = ok({ ...jeugdaanvraagNietBehandelen, stand: 'vastgesteld, nog te versturen' });
    bff.routes[`POST ${PAD}/brief`] = ok(jeugdNietBehandelenBrief);
    render(<App />);
    expect(await screen.findByText('Verstuur deze brief uiterlijk op 24 maart 2027.')).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Brief openen' }));
    expect((await screen.findByRole('article')).textContent).toContain('Synthetisch: welke medicijnen Kai gebruikt');
  });

  it('de jeugdbesluitvormer leest wat er wordt voorgesteld en tot wanneer het bekend kan worden', async () => {
    bff.ingelogd(jeugdbesluitvormer);
    bff.routes['GET /api/jeugd/besluiten/JA-1'] = ok(nietBehandelenTerVaststelling);
    window.history.replaceState({}, '', '/jeugd/besluiten/JA-1');
    render(<App />);
    const voorstel = await kaart('Wat de consulent voorstelt');
    expect(voorstel.textContent).toContain('De aanvraag niet behandelen.');
    for (const weg of ['Aanbieder', 'Ingangsdatum', 'Toewijzing aan de aanbieder'])
      expect(within(voorstel).queryByText(weg)).toBeNull();
    expect((await kaart(KAART)).textContent).toContain('moet uiterlijk op 24 maart 2027 bekend zijn');
  });
});

describe('zolang de termijn stilstaat, in de lijsten van Jeugd (R-041)', () => {
  it('bij de consulent en bij de teamleider wacht het op de ouder', async () => {
    bff.routes['GET /api/jeugd/werkvoorraad'] = ok(jeugdwerkvoorraadStaatStil);
    window.history.replaceState({}, '', '/jeugd');
    const lijst = render(<App />);
    const rij = (await screen.findAllByRole('row'))[1];
    for (const tekst of ['staat stil, wacht op stukken', 'nog niet bekend', 'ouder'])
      expect(rij?.textContent).toContain(tekst);
    lijst.unmount();

    bff.ingelogd(jeugdteamleider);
    bff.routes['GET /api/jeugd/teams'] = ok(
      jeugdteams.map((t) => ({
        ...t,
        aanvragen: jeugdwerkvoorraadStaatStil.map(
          ({ id, zaaknummer, weg, datumVanOntvangst, beslissing, termijn, stand, wachtOp }) => ({
            id,
            zaaknummer,
            weg,
            datumVanOntvangst,
            beslissing,
            termijn,
            stand,
            wachtOp,
            bekendgemaakt: false,
            consulent: 'J-1',
          }),
        ),
      })),
    );
    window.history.replaceState({}, '', '/jeugd/team');
    render(<App />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByRole('combobox', { name: 'Termijn' }), { target: { value: 'staat stil' } });
    expect(screen.getByText(/^1 aanvraag/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /aanvraag 2026-000041/ }));
    expect(screen.getByText(/De termijn van het besluit staat stil\./)).toBeDefined();
  });
});
