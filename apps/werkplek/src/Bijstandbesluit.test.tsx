import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import {
  besluitAangeboden,
  besluitAfwijzen,
  besluitBekendgemaakt,
  besluitDagVerbeterd,
  besluitInConcept,
  besluitMetAfwijking,
  besluitMetOnbekendeGegevens,
  besluitMetDrempelkeuze,
  besluitNietBehandelen,
  besluitNogTeVersturen,
  besluitStukkenUitgebleven,
  besluitTeruggestuurd,
  besluitVerouderd,
  besluitVerstuurd,
  besluitZonderBerekening,
  besluitZonderOndertekening,
  besluitZonderToestemming,
  nietBehandelenNogTeVersturen,
  nogGeenBesluit,
} from './voorbeelden/bijstandsbesluit';
import { werkvoorraadMetBesluiten } from './voorbeelden/bijstandswerkvoorraad';
import {
  bijstandszaakBesloten,
  bijstandszaakBuitenDeRoute,
  bijstandszaakInBehandeling,
  bijstandszaakNogTeVersturen,
} from './voorbeelden/bijstandszaak';
import { inkomensconsulent } from './voorbeelden/ik';

// Het besluit voorbereiden, aanbieden en per post versturen (R-066 en R-068 van inkomen). De regels toetst de API; hier wat het scherm vraagt, stuurt en
// toont, en dat het nooit iets kiest of verstuurt wat de consulent niet zag.

const bff = gebruikNepBff();

const API = '/api/inkomen/aanvragen/IA-1';
const BESLUIT = `GET ${API}/besluit`;
const OPSLAAN = `PUT ${API}/besluit`;
const VERZENDING = `POST ${API}/besluit/verzending`;
const ZAAK = `GET ${API}`;
const FORMULIER = 'Besluit voorbereiden';

const open = (pad = '/bijstand/aanvragen/IA-1/besluit') => {
  window.history.replaceState({}, '', pad);
  render(<App />);
};
const openMet = async (besluit: object) => {
  bff.routes[BESLUIT] = ok(besluit);
  open();
  await screen.findByRole('heading', { level: 1, name: /2027-000007/ });
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
const lichamen = (route: string) => bff.verzoeken.filter((v) => `${v.methode} ${v.pad}` === route).map((v) => v.body);
const bij = (naam: string | RegExp) =>
  screen.getByText(naam, { selector: 'dt' }).nextElementSibling?.textContent?.replace(/\s/g, ' ');
const vul = (label: string | RegExp, waarde: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: waarde } });
const klik = (naam: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: naam }));
const brief = () => within(screen.getByRole('article', { name: /^Besluit over uw bijzondere bijstand/ }));

beforeEach(() => {
  bff.ingelogd(inkomensconsulent);
});

describe('voorbereiden (R-068)', () => {
  it('toont het voorstel, zonder keuze of motivering, en nog geen brief', async () => {
    await openMet(nogGeenBesluit);
    expect(bij('Voorstel')).toBe('Toekennen: € 49,96');
    expect((screen.getByLabelText('Motivering') as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('group', { name: /drempelbedrag/ })).toBeNull();
    expect(screen.getByText('Sla een concept op om de brief te zien.')).toBeTruthy();
    expect(screen.getByText(/bijstand beoordelen/)).toBeTruthy();
  });

  it('opslaan mag onvolledig: de versie en de onderbouwing die het scherm toonde; daarna staat de brief ernaast', async () => {
    bff.routes[OPSLAAN] = ok(besluitInConcept);
    await openMet(nogGeenBesluit);
    klik('Concept opslaan');
    expect(await screen.findByText('Het concept is opgeslagen als versie 1.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement?.id).toBe('besluit-bericht'));
    expect(lichamen(OPSLAAN)).toEqual([
      {
        versie: 0,
        rustOp: nogGeenBesluit.rustOp,
        motivering: '',
        nietBehandelen: false,
        weigertOmDrempel: null,
        afwijking: null,
        aanbieden: false,
      },
    ]);
    expect(brief().getByText(/^Op uw aanvraag van 8 februari 2027 kennen wij u/)).toBeTruthy();
    expect(brief().getByText(/Aan: Nora Synthetisch/)).toBeTruthy();
    expect(brief().queryByText(/Dagtekening|Kenmerk/)).toBeNull();
  });

  it('aanbieden zonder motivering gaat niet naar de API; met motivering wel, voor wat er dan staat', async () => {
    bff.routes[OPSLAAN] = ok(besluitAangeboden);
    await openMet(nogGeenBesluit);
    klik('Ter vaststelling aanbieden');
    expect(await screen.findByText('Schrijf waarom de gemeente dit besluit neemt.')).toBeTruthy();
    expect(document.activeElement?.id).toBe('motivering');
    expect(lichamen(OPSLAAN)).toEqual([]);

    vul('Motivering', ' De kosten zijn aangetoond. ');
    klik('Ter vaststelling aanbieden');
    expect(await screen.findByText('Het besluit is aangeboden. Een ander stelt het vast.')).toBeTruthy();
    expect(lichamen(OPSLAAN)).toMatchObject([{ motivering: 'De kosten zijn aangetoond.', aanbieden: true }]);
    expect(screen.getByText(/Sla je het opnieuw op, dan is het niet meer aangeboden/)).toBeTruthy();
  });

  it('R-066: bij het drempelbedrag kiest de consulent; het scherm vult niets in', async () => {
    bff.routes[OPSLAAN] = ok(besluitAangeboden);
    await openMet(besluitMetDrempelkeuze);
    const keuze = within(screen.getByRole('group', { name: 'Weigert de gemeente om het drempelbedrag?' }));
    expect(keuze.queryByRole('radio', { checked: true })).toBeNull();
    vul('Motivering', 'Reden');
    klik('Ter vaststelling aanbieden');
    expect(await screen.findByText('Kies of de gemeente weigert.')).toBeTruthy();
    expect(lichamen(OPSLAAN)).toEqual([]);
    fireEvent.click(keuze.getByRole('radio', { name: 'Ja, weigeren' }));
    klik('Ter vaststelling aanbieden');
    await waitFor(() => expect(lichamen(OPSLAAN)).toMatchObject([{ weigertOmDrempel: true, afwijking: null }]));
  });

  it('afwijken van het beleid: een bedrag en een reden, en alleen als de consulent het aanvinkt', async () => {
    bff.routes[OPSLAAN] = ok(besluitMetAfwijking);
    await openMet(nogGeenBesluit);
    expect(screen.queryByLabelText('Toe te kennen bedrag')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /wijkt hier af/ }));
    klik('Concept opslaan');
    expect(await screen.findByText('Vul een bedrag in, bijvoorbeeld 1.448,05.')).toBeTruthy();
    expect(screen.getByText('Schrijf waarom de gemeente hier meer toekent.')).toBeTruthy();
    vul('Toe te kennen bedrag', '424,00');
    vul('Waarom wijkt de gemeente af?', 'Onevenredig');
    klik('Concept opslaan');
    await waitFor(() =>
      expect(lichamen(OPSLAAN)).toMatchObject([{ afwijking: { bedrag: 42_400, reden: 'Onevenredig' } }]),
    );
    // Na het opslaan staat in het formulier wat er nu vastligt.
    await screen.findByText('Het concept is opgeslagen als versie 1.');
    expect((screen.getByLabelText('Toe te kennen bedrag') as HTMLInputElement).value).toBe('424,00');
    expect(brief().getByText(/wijkt voor u af van haar eigen regels/)).toBeTruthy();
  });

  it('een fout van de API staat bij het veld, en de tekst blijft staan', async () => {
    bff.routes[OPSLAAN] = geweigerd(422, 'afwijkend bedrag past niet');
    await openMet(besluitMetAfwijking);
    klik('Concept opslaan');
    expect(await screen.findByText(/^Kies een bedrag dat hoger is dan berekend/)).toBeTruthy();
    expect(document.activeElement?.id).toBe('afwijkbedrag');

    bff.routes[OPSLAAN] = geweigerd(409, 'besluit veranderd');
    vul('Motivering', 'Nieuwe tekst');
    klik('Concept opslaan');
    expect(await screen.findByText(/in een ander scherm opgeslagen/)).toBeTruthy();
    expect((screen.getByLabelText('Motivering') as HTMLTextAreaElement).value).toBe('Nieuwe tekst');
  });

  it.each([
    [
      'zonder berekening',
      besluitZonderBerekening,
      /Houdt het besluit tegen: berekening nodig\. .*Reken eerst/,
      'Naar de berekening',
    ],
    ['V-I22 na een ander besluit', besluitVerouderd, /Er is nu nog € 50,00 over/, 'Naar de berekening'],
    [
      'beoordeling niet klaar',
      { ...nogGeenBesluit, voorstel: { soort: 'geen', reden: 'beoordeling niet klaar' } },
      /Houdt het besluit tegen: beoordeling niet klaar\./,
      'Naar de beoordeling',
    ],
  ])('geen voorstel (%s): waarom, en geen formulier', async (_, besluit, tekst, link) => {
    await openMet(besluit);
    expect(document.body.textContent.replace(/\s/g, ' ')).toMatch(tekst);
    expect(screen.getByRole('link', { name: link })).toBeTruthy();
    expect(screen.queryByRole('form', { name: FORMULIER })).toBeNull();
  });

  it('R-097: wat een aanvraag op papier niet zei, houdt het besluit tegen, met de weg naar het vastleggen', async () => {
    await openMet(besluitMetOnbekendeGegevens);
    expect(screen.getByText('Houdt het besluit tegen: woonsituatie niet bekend.')).toBeTruthy();
    expect(screen.getByText('Houdt het besluit tegen: rekeningnummer niet bekend.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Naar de beoordeling' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Naar de betaling' })).toBeTruthy();
  });

  it('R-098: zonder antwoord van de partner is er geen besluit, met de weg naar het vragen', async () => {
    await openMet(besluitZonderToestemming);
    expect(screen.getByText('Houdt het besluit tegen: antwoord van de partner niet bekend.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Naar de aanvraag' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
  });

  it('teruggestuurd: de reden van de besluitvormer staat boven het formulier', async () => {
    await openMet(besluitTeruggestuurd);
    expect(screen.getByText('Synthetische reden: schrijf ook waarom de aanvraag op tijd was.')).toBeTruthy();
    expect(screen.getByRole('form', { name: FORMULIER })).toBeTruthy();
  });

  it('R-063: rust een afwijzing op een gegeven van de gemeente, dan staat er dat de inwoner misschien eerst reageert', async () => {
    await openMet(besluitAfwijzen);
    expect(bij('Voorstel')).toBe('Afwijzen: de inwoner kan de kosten volgens de berekening zelf betalen');
    expect(screen.getByText('Aandacht: laat de inwoner misschien eerst reageren.')).toBeTruthy();
  });

  it('zonder ondertekening van de gemeente kan opslaan wel en aanbieden niet', async () => {
    await openMet(besluitZonderOndertekening);
    expect(screen.getByText(/geen functie of mandaatbesluit ingesteld/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Concept opslaan' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ter vaststelling aanbieden' })).toBeNull();
  });

  it('niet van jou, of niet op te halen: elk een eigen tekst', async () => {
    bff.routes[BESLUIT] = () => ({ status: 404 });
    open();
    expect((await screen.findByRole('alert')).textContent).toMatch(/niet gevonden of niet aan jou toegewezen/);
  });
});

describe('V-I28: niet behandelen als gevraagde stukken niet kwamen (R-063; Awb 4:5)', () => {
  const KEUZE = 'De gemeente behandelt deze aanvraag niet';

  it('zonder beoordeling is dit het enige besluit dat kan, en de consulent kiest het zelf', async () => {
    bff.routes[OPSLAAN] = ok(besluitNietBehandelen);
    await openMet(besluitStukkenUitgebleven);
    expect(screen.getByText(/Bewijs van inkomen ontbreekt.*24 februari 2027.*uiterlijk op 24 maart 2027/)).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: KEUZE }) as HTMLInputElement).checked).toBe(false);
    // Zolang de consulent het niet kiest, is er geen voorstel en niets op te slaan.
    expect(screen.getByRole('link', { name: 'Naar de beoordeling' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /opslaan|aanbieden/ })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: KEUZE }));
    expect(bij('Voorstel')).toBe('Niet behandelen: bewijs van inkomen ontbreekt');
    vul('Motivering', 'Zonder dit bewijs is er niets te berekenen.');
    klik('Ter vaststelling aanbieden');
    expect(await screen.findByText('Het besluit is aangeboden. Een ander stelt het vast.')).toBeTruthy();
    expect(lichamen(OPSLAAN)).toMatchObject([
      { rustOp: besluitStukkenUitgebleven.rustOp, nietBehandelen: true, weigertOmDrempel: null, afwijking: null },
    ]);
    expect(
      brief().getByText(/^Wij behandelen uw aanvraag van 8 februari 2027 om bijzondere bijstand niet/),
    ).toBeTruthy();
    expect(brief().getByText(/uw bewijs van inkomen niet gekregen/)).toBeTruthy();
  });

  it('is er wel een voorstel, dan vervallen de keuzes daarbij zolang niet behandelen aan staat', async () => {
    bff.routes[OPSLAAN] = ok(besluitNietBehandelen);
    const { kanNietBehandelen } = besluitStukkenUitgebleven;
    await openMet({ ...besluitMetDrempelkeuze, kanNietBehandelen });
    fireEvent.click(screen.getByRole('radio', { name: 'Ja, weigeren' }));
    fireEvent.click(screen.getByRole('checkbox', { name: KEUZE }));
    expect(screen.queryByRole('radio')).toBeNull();
    klik('Concept opslaan');
    await waitFor(() => expect(lichamen(OPSLAAN)).toMatchObject([{ nietBehandelen: true, weigertOmDrempel: null }]));
  });

  it('per post staat erbij tot en met wanneer het besluit bekend moet zijn', async () => {
    await openMet(nietBehandelenNogTeVersturen);
    expect(screen.getByText('Verstuur deze brief uiterlijk op 24 maart 2027.')).toBeTruthy();
  });

  it('bij een gewoon besluit staat dat er niet', async () => {
    await openMet(besluitNogTeVersturen);
    expect(screen.queryByText(/Verstuur deze brief uiterlijk/)).toBeNull();
  });
});

describe('per post versturen (R-068; Awb 3:41)', () => {
  it('toont de vastgestelde brief; de verzending vraagt een dag en een bevestiging, en maakt het besluit bekend', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    bff.routes[VERZENDING] = ok(besluitVerstuurd);
    await openMet(besluitNogTeVersturen);
    expect(brief().getByText(/Kenmerk: B-2027-000012/)).toBeTruthy();
    expect(screen.queryByRole('form', { name: FORMULIER })).toBeNull();
    klik('Brief afdrukken');
    expect(print).toHaveBeenCalledOnce();

    klik('Verzending vastleggen');
    expect(await screen.findByText('Vul een bestaande dag in.')).toBeTruthy();
    expect(screen.queryByText(/aanbieder/)).toBeNull();
    vul('Dag waarop de brief is verstuurd', '2027-02-23');
    klik('Verzending vastleggen');
    klik('Ja, het besluit is verstuurd');
    expect(await screen.findByText(/is verstuurd op 23 februari 2027\. Daarmee is het bekendgemaakt\./)).toBeTruthy();
    expect(lichamen(VERZENDING)).toEqual([{ dag: '2027-02-23' }]);
    expect(bij('Hoe')).toBe('per post');
    expect(bij('Bezwaar kan tot en met')).toBe('6 april 2027');
  });

  it('een dag die niet kan, staat bij het veld', async () => {
    bff.routes[VERZENDING] = geweigerd(422, 'verzenddag voor het vaststellen');
    await openMet(besluitNogTeVersturen);
    vul('Dag waarop de brief is verstuurd', '2027-02-01');
    klik('Verzending vastleggen');
    klik('Ja, het besluit is verstuurd');
    expect(await screen.findByText('Op die dag was het besluit nog niet vastgesteld.')).toBeTruthy();
  });

  describe('de dag van verzending verbeteren (V-I33)', () => {
    const DAG = 'Dag waarop de brief echt is verstuurd';
    const VERBETEREN = `${VERZENDING}/verbeteren`;
    const openFormulier = async () => {
      await openMet(besluitVerstuurd);
      klik('Dag van verzending verbeteren');
      await waitFor(() => expect(document.activeElement?.id).toBe('verzenddag-formulier-1'));
    };

    it('vraagt een andere dag en waar die uit blijkt; pas na de uitleg over de termijn gaat het naar de API', async () => {
      bff.routes[VERBETEREN] = ok(besluitDagVerbeterd);
      await openFormulier();
      klik('Dag verbeteren');
      expect(await screen.findByText('Vul een bestaande dag in.')).toBeTruthy();
      expect(screen.getByText('Schrijf waar dat uit blijkt.')).toBeTruthy();
      vul(DAG, '2027-02-23');
      vul('Waar blijkt dat uit?', ' Synthetisch: de verzendlijst. ');
      klik('Dag verbeteren');
      expect(await screen.findByText('Deze dag staat er al.')).toBeTruthy();

      vul(DAG, '2027-02-22');
      klik('Dag verbeteren');
      expect(
        await screen.findByText(/De inwoner heeft dus korter de tijd: de laatste dag was 6 april 2027/),
      ).toBeTruthy();
      expect(lichamen(VERBETEREN)).toEqual([]);
      klik('Ja, verbeter de dag');
      expect(await screen.findByText('Verbeterd: het besluit is verstuurd op 22 februari 2027.')).toBeTruthy();
      expect(lichamen(VERBETEREN)).toEqual([{ dag: '2027-02-22', reden: 'Synthetisch: de verzendlijst.' }]);
      expect(bij('Bekendgemaakt op')).toBe('22 februari 2027');
      expect(bij('Bezwaar kan tot en met')).toBe('5 april 2027');
      expect(bij('Eerder vastgelegd')).toMatch(
        /^23 februari 2027, met bezwaar tot en met 6 april 2027\. Verbeterd op 1 maart 2027: Synthetisch: volgens/,
      );
      expect(screen.queryByRole('form', { name: 'Dag van verzending verbeteren' })).toBeNull();
    });

    it('een latere dag: de termijn schuift op; een dag die niet kan, staat bij het veld', async () => {
      bff.routes[VERBETEREN] = geweigerd(422, 'verzenddag in de toekomst');
      await openFormulier();
      vul(DAG, '2027-02-26');
      vul('Waar blijkt dat uit?', 'Synthetisch');
      klik('Dag verbeteren');
      expect(
        await screen.findByText(/beginnen dan later\. De laatste dag was 6 april 2027, en die schuift op\./),
      ).toBeTruthy();
      klik('Ja, verbeter de dag');
      expect(await screen.findByText(/^De dag ligt in de toekomst/)).toBeTruthy();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(DAG)));
      klik('Annuleren');
      await waitFor(() => expect(document.activeElement?.id).toBe('verzenddag-verbeteren-1'));
    });
  });

  it('via het portaal bekendgemaakt: niets meer te doen', async () => {
    await openMet(besluitBekendgemaakt);
    expect(bij('Hoe')).toBe('als bericht in het portaal');
    expect(bij('Besluit')).toBe('Toekennen: € 49,96');
    expect(screen.queryByRole('button', { name: /opslaan|aanbieden|vastleggen|verbeteren/i })).toBeNull();
  });
});

describe('de stand van het besluit in de werkvoorraad en bij de aanvraag', () => {
  it('teruggestuurd en bekendgemaakt staan in de lijst; na de bekendmaking loopt er geen termijn meer', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(werkvoorraadMetBesluiten);
    open('/bijstand');
    const rijen = within(await screen.findByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(rijen.map((r) => r.textContent)).toEqual([
      expect.stringContaining('besluit teruggestuurd'),
      expect.stringContaining('besluit wacht op vaststellen'),
      expect.stringMatching(/geen lopende termijn.*uitkeringsadministrateur.*besluit bekendgemaakt/),
    ]);
  });

  it('R-070: veranderde de Raad daarna iets, dan zegt de lijst dat', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(
      werkvoorraadMetBesluiten.slice(-1).map((a) => ({ ...a, vervolgNodig: true })),
    );
    open('/bijstand');
    expect(within(await screen.findByRole('table')).getByText('wijziging na het besluit')).toBeTruthy();
  });

  it('R-071: staat er al een maand niets meer open, dan zegt de lijst dat het dossier dicht kan', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(
      werkvoorraadMetBesluiten.slice(-1).map((a) => ({ ...a, sluitenNodig: true })),
    );
    open('/bijstand');
    expect(within(await screen.findByRole('table')).getByText('dossier te sluiten')).toBeTruthy();
  });

  it('R-069: kwam de betaling terug, dan zegt de lijst dat er een ander rekeningnummer nodig is', async () => {
    bff.routes['GET /api/inkomen/werkvoorraad'] = ok(
      werkvoorraadMetBesluiten.slice(-1).map((a) => ({ ...a, rekeningnummerNodig: true })),
    );
    open('/bijstand');
    expect(within(await screen.findByRole('table')).getByText('ander rekeningnummer nodig')).toBeTruthy();
  });

  it.each([
    [bijstandszaakInBehandeling, 'in behandeling', undefined],
    [
      { ...bijstandszaakInBehandeling, besluit: 'teruggestuurd' },
      'besluit teruggestuurd',
      'Houdt het besluit tegen: besluit teruggestuurd.',
    ],
    [bijstandszaakNogTeVersturen, 'besluit nog te versturen', 'Houdt de bekendmaking tegen: brief nog niet verstuurd.'],
    [bijstandszaakBesloten, 'besluit bekendgemaakt', undefined],
  ])('bij de aanvraag: een tabblad naar het besluit, met wat er te doen is', async (zaak, stand, tekst) => {
    bff.routes[ZAAK] = ok(zaak);
    open('/bijstand/aanvragen/IA-1');
    expect(await screen.findByText(stand)).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Besluit' });
    expect(link.getAttribute('href')).toBe('/bijstand/aanvragen/IA-1/besluit');
    if (tekst === undefined) expect(screen.queryByText('Eerst nodig')).toBeNull();
    else expect(screen.getByText(tekst)).toBeTruthy();
    expect(screen.queryByText('Besluit uiterlijk') === null).toBe(zaak === bijstandszaakBesloten);
  });

  it('buiten de route is er geen besluit in dit systeem (R-062)', async () => {
    bff.routes[ZAAK] = ok({ ...bijstandszaakBuitenDeRoute, stand: 'in behandeling' });
    open('/bijstand/aanvragen/IA-1');
    await screen.findByText('Aandacht: deze aanvraag past niet in de route.');
    expect(screen.getByRole('link', { name: 'Beoordeling' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Besluit' })).toBeNull();
  });
});
