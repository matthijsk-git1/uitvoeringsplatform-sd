import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { beschrijvingVan } from './test/beschrijving';
import { gebruikNepBff } from './test/nep-bff';
import {
  bijstandsaanvraag,
  bijstandsaanvraagAangevuld,
  bijstandsaanvraagAfgewezenPerPost,
  bijstandsaanvraagDagVerbeterd,
  bijstandsaanvraagBijMedewerker,
  bijstandsaanvraagDieWacht,
  bijstandsaanvraagMetBesluit,
  bijstandsaanvraagMetBesluitVanDeRaad,
  bijstandsaanvraagMetNakomendStuk,
  bijstandsaanvraagOpPapier,
  bijstandsaanvraagZonderPortaal,
} from './voorbeelden/bijstandsaanvraag';
import {
  aanvraagOpPapier,
  besluitVanDeRaad,
  bewijsVanInkomen,
  bewijsVanTeruggave,
} from './voorbeelden/bijstandsdocument';

// Eén eigen aanvraag voor bijzondere bijstand (`/bijstand/aanvragen/:id`, R-060 tot en met R-062 van inkomen).

const bff = gebruikNepBff();
const AANVRAAG = `/api/portaal/inkomen/aanvragen/${bijstandsaanvraag.id}`;
const DOCUMENTEN = `POST ${AANVRAAG}/documenten`;

function opAanvraag(status: number, lichaam?: unknown) {
  window.history.replaceState({}, '', `/bijstand/aanvragen/${bijstandsaanvraag.id}`);
  bff.routes[`GET ${AANVRAAG}`] = () => ({ status, ...(lichaam === undefined ? {} : { lichaam }) });
  render(<App />);
}

const bij = (naam: string | RegExp) => screen.getByText(naam).nextElementSibling?.textContent?.replace(/\s/g, ' ');

async function verstuur(bestand?: File) {
  const veld = await screen.findByLabelText(/^Kies /);
  if (bestand !== undefined) fireEvent.change(veld, { target: { files: [bestand] } });
  fireEvent.click(screen.getByRole('button', { name: 'Besluit versturen' }));
  return veld;
}
const PDF = () => new File(['%PDF-1.7 synthetisch'], 'besluit.pdf', { type: 'application/pdf' });

describe('mijn aanvraag voor bijzondere bijstand (R-060)', () => {
  beforeEach(() => bff.ingelogd());

  it('V-I1: de datums, wat er nu gebeurt en wat de inwoner invulde', async () => {
    opAanvraag(200, bijstandsaanvraag);

    expect(await screen.findByRole('heading', { level: 1, name: 'Bijzondere bijstand' })).toBeTruthy();
    expect(bij('Zaaknummer')).toBe('2027-000007');
    expect(bij('Ontvangen op')).toBe('8 februari 2027');
    expect(bij('Beslissing uiterlijk op')).toBe('5 april 2027');
    expect(bij('Berichten via dit portaal')).toBe('ja');
    expect(bij('Met wie u woont')).toBe('Ik woon alleen');
    expect(bij('Inkomen in januari 2027')).toBe('€ 1.448,05');
    expect(bij('Vermogen')).toBe('niet meer dan € 8.265,00');
    expect(bij('Rekeningnummer')).toBe('NL91ABNA0417164300');
    expect(screen.getByText(bijstandsaanvraag.beslissing.uitleg)).toBeTruthy();
    expect(screen.queryByText(/per post/)).toBeNull();
  });

  it('V-I16: buiten de route staat er dat een medewerker de aanvraag behandelt, en geen afwijzing', async () => {
    opAanvraag(200, bijstandsaanvraagBijMedewerker);

    expect(await screen.findByText(/^Een medewerker van de gemeente behandelt uw aanvraag/)).toBeTruthy();
    expect(bij('Vermogen')).toBe('€ 9.000,00');
    expect(screen.getByText('U krijgt het besluit per post, niet via dit portaal.')).toBeTruthy();
    expect(screen.queryByText(/afgewezen|afwijzing/i)).toBeNull();
  });

  it('V-I39: op papier staat er wat de brief zegt, en niets wat er niet in stond (R-097)', async () => {
    opAanvraag(200, bijstandsaanvraagOpPapier);

    expect(await screen.findByRole('heading', { name: 'Wat er in uw aanvraag op papier staat' })).toBeTruthy();
    expect(bij('Ontvangen op')).toBe('8 februari 2027, per post');
    expect(bij('Inkomen')).toBe('staat niet in uw aanvraag');
    expect(bij('Vermogen')).toBe('staat niet in uw aanvraag');
    expect(bij('Rekeningnummer')).toBe('nog niet bekend bij de gemeente');
    // Waar de gemeente om vroeg, kan de inwoner ook hier sturen.
    expect(screen.getByLabelText('Kies het bestand met uw rekeningnummer')).toBeTruthy();
    expect(screen.getByText(/^Of uw vermogen meer is dan/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' })).toBeTruthy();
  });

  it('na het besluit: de dag waarop de gemeente de scan toevoegde, heet geen dag van ontvangst (R-097)', async () => {
    opAanvraag(200, { ...bijstandsaanvraagMetBesluit, documenten: [aanvraagOpPapier] });

    expect(await screen.findByText(/^Uw aanvraag op papier, toegevoegd op 10 februari 2027$/)).toBeTruthy();
  });

  it('niet gevonden of van een ander: geen onderscheid', async () => {
    opAanvraag(404);

    expect((await screen.findByRole('alert')).textContent).toMatch(/U kunt deze aanvraag niet bekijken/);
    // De titel komt uit een effect, en dat loopt pas na de melding.
    await waitFor(() => expect(document.title).toBe('Aanvraag niet gevonden · Mijn Wmo'));
  });

  it('niet opgehaald: een fout, en niet "niet gevonden"', async () => {
    opAanvraag(500);

    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});

describe('later alsnog instemmen met het portaal (R-060)', () => {
  beforeEach(() => bff.ingelogd());
  const INSTEMMEN = `POST ${AANVRAAG}/instemming`;
  const knop = () => screen.findByRole('button', { name: 'Ik wil berichten in dit portaal krijgen' });

  it('instemmen: met de CSRF-header, en daarna staat er dat het besluit in het portaal komt', async () => {
    bff.routes[INSTEMMEN] = () => ({ status: 204 });
    opAanvraag(200, bijstandsaanvraagZonderPortaal);
    fireEvent.click(await knop());

    expect((await screen.findByRole('status')).textContent).toMatch(/U krijgt het besluit als bericht in dit portaal/);
    expect(bij('Berichten via dit portaal')).toBe('ja');
    expect(bff.verzoeken.find((v) => v.methode === 'POST')?.headers.get('X-Werkplek')).toBe('1');
  });

  it('is het besluit intussen vastgesteld, dan staat er dat het per post komt', async () => {
    bff.routes[INSTEMMEN] = () => ({ status: 409, lichaam: { reden: 'al vastgesteld' } });
    opAanvraag(200, bijstandsaanvraagZonderPortaal);
    fireEvent.click(await knop());

    expect((await screen.findByRole('alert')).textContent).toMatch(/U krijgt het besluit op uw aanvraag per post/);
    expect(bij('Berichten via dit portaal')).toBe('nee');
  });
});

describe('het besluit van de gemeente (R-068)', () => {
  beforeEach(() => bff.ingelogd());

  it('V-I3: het bedrag, de berekening en tot wanneer bezwaar kan; en geen uiterste dag meer', async () => {
    opAanvraag(200, bijstandsaanvraagMetBesluit);

    expect(await screen.findByRole('heading', { level: 2, name: 'Het besluit van de gemeente' })).toBeTruthy();
    expect(bij('Besluit bekendgemaakt op')).toBe('22 februari 2027');
    expect(bij('Dit blijft over')).toBe('€ 49,96');
    expect(screen.getByText('Besluit van de Raad voor Rechtsbijstand, ontvangen op 10 februari 2027')).toBeTruthy();
    expect(screen.getByText('Bezwaar maken kan tot en met 5 april 2027.')).toBeTruthy();
    for (const weg of ['Beslissing uiterlijk op', /per post/, /De gemeente beslist uiterlijk/])
      expect(screen.queryByText(weg)).toBeNull();
  });

  it('R-070: een later besluit komt bovenaan, en het eerste blijft staan', async () => {
    const [eerste] = bijstandsaanvraagMetBesluit.besluiten;
    if (eerste === undefined) throw new Error('Voorbeeld zonder besluit');
    const later = { ...eerste, volgnummer: 2, kenmerk: 'B-2027-000031', dagtekening: '2027-05-10' };
    opAanvraag(200, { ...bijstandsaanvraagMetBesluit, besluiten: [eerste, later] });

    await screen.findByRole('heading', { level: 2, name: 'Later besluit van 10 mei 2027' });
    const koppen = screen.getAllByRole('heading', { level: 2 }).map((k) => k.textContent);
    expect(koppen.indexOf('Later besluit van 10 mei 2027')).toBeLessThan(koppen.indexOf('Het besluit van de gemeente'));
  });

  it('per post verstuurd: ook hier te lezen, zonder berekening als er niets is berekend', async () => {
    opAanvraag(200, bijstandsaanvraagAfgewezenPerPost);

    expect(await screen.findByText('De gemeente stuurde u dit besluit per post op 24 februari 2027.')).toBeTruthy();
    expect(screen.getByText(/geven wij u geen bijzondere bijstand/)).toBeTruthy();
    expect(screen.queryByText('Zo heeft de gemeente gerekend')).toBeNull();
    expect(screen.queryByText('Wat u heeft gestuurd')).toBeNull();
    expect(screen.getByText('Bezwaar maken kan tot en met 7 april 2027.')).toBeTruthy();
    expect(screen.queryByText(/verbeterde/)).toBeNull();
  });

  it('V-I33: de gemeente verbeterde de dag van verzending; de oude en de nieuwe laatste dag staan er allebei', async () => {
    opAanvraag(200, bijstandsaanvraagDagVerbeterd);

    expect(await screen.findByText('De gemeente stuurde u dit besluit per post op 22 februari 2027.')).toBeTruthy();
    expect(
      screen.getByText(
        /^De gemeente verbeterde deze dag op 1 maart 2027\. Eerst stond hier 24 februari 2027, en dat bezwaar maken kon tot en met 7 april 2027\./,
      ),
    ).toBeTruthy();
    expect(screen.getByText('Bezwaar maken kan tot en met 5 april 2027.')).toBeTruthy();
  });
});

describe('het besluit van de Raad voor Rechtsbijstand (R-060; V-I25)', () => {
  beforeEach(() => bff.ingelogd());

  it('later toevoegen: met de CSRF-header, en daarna staat de datum er', async () => {
    bff.routes[DOCUMENTEN] = () => ({ status: 201, lichaam: besluitVanDeRaad });
    opAanvraag(200, bijstandsaanvraag);
    expect(await screen.findByText(/Dan kunt u het later hier toevoegen\. Uw aanvraag is al ontvangen\./)).toBeTruthy();
    // De omschrijving van de zaak hoeft de gemeente niet te zien.
    expect(beschrijvingVan(screen.getByLabelText('Kies het besluit'))).toContain('Die mag u onleesbaar maken');

    await verstuur(PDF());

    expect((await screen.findByRole('status')).textContent).toBe('Uw besluit is verstuurd.');
    expect(screen.getByText('Uw besluit is ontvangen op 10 februari 2027.')).toBeTruthy();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(verzoek?.headers.get('X-Werkplek')).toBe('1');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toEqual({
      soort: 'besluit van de Raad',
      inhoud: btoa('%PDF-1.7 synthetisch'),
      inzending: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
  });

  it('al toegevoegd: de datum, en een ander bestand kan nog', async () => {
    opAanvraag(200, bijstandsaanvraagMetBesluitVanDeRaad);

    expect(await screen.findByText('Uw besluit is ontvangen op 10 februari 2027.')).toBeTruthy();
    expect(screen.getByLabelText(/^Kies een ander bestand/)).toBeTruthy();
  });

  it('zonder bestand: de fout bij het veld met de focus, en geen verzoek', async () => {
    opAanvraag(200, bijstandsaanvraag);

    const veld = await verstuur();

    expect(document.activeElement).toBe(veld);
    expect(beschrijvingVan(veld)).toContain('Kies eerst een bestand.');
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
  });

  it.each([
    [422, 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'],
    [413, 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'],
  ])('een verkeerd bestand (%i): de fout bij het veld', async (status, tekst) => {
    bff.routes[DOCUMENTEN] = () => ({ status });
    opAanvraag(200, bijstandsaanvraag);

    const veld = await verstuur(PDF());

    await waitFor(() => expect(beschrijvingVan(veld)).toContain(tekst));
  });

  it.each([
    [409, /Uw vorige bestand was al ontvangen\. Dit bestand is nog niet verstuurd\./],
    [503, /^Uw aanvraag is even bezet\. Uw bestand is niet verstuurd; probeer het zo opnieuw\.$/],
    [500, /^Uw bestand kon niet worden verstuurd\. Probeer het opnieuw\.$/],
  ])('niet verstuurd (%i): een melding', async (status, tekst) => {
    bff.routes[DOCUMENTEN] = () => ({ status });
    opAanvraag(200, bijstandsaanvraag);

    await verstuur(PDF());

    expect((await screen.findByRole('alert')).textContent).toMatch(tekst);
    expect(screen.queryByText(/Uw besluit is ontvangen op/)).toBeNull();
  });
});

describe('een stuk na het besluit (R-070; V-I34)', () => {
  beforeEach(() => bff.ingelogd());

  it('na een toekenning: het bewijs van een teruggave versturen, en daarna staat het bij wat de inwoner stuurde', async () => {
    bff.routes[DOCUMENTEN] = () => ({ status: 201, lichaam: bewijsVanTeruggave });
    opAanvraag(200, bijstandsaanvraagMetBesluit);
    expect(await screen.findByRole('heading', { name: 'Is er iets veranderd?' })).toBeTruthy();
    expect(screen.getByLabelText('Kies het besluit')).toBeTruthy();
    const veld = screen.getByLabelText('Kies het bewijs');
    expect(beschrijvingVan(veld)).toContain('U kunt het daarna niet zelf verwijderen.');

    bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 200, lichaam: bijstandsaanvraagMetNakomendStuk });
    fireEvent.change(veld, { target: { files: [PDF()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Bewijs versturen' }));
    expect(await screen.findByText('Bewijs dat u geld terugkreeg, ontvangen op 10 mei 2027')).toBeTruthy();
    expect(screen.getByText('Uw bewijs is verstuurd.')).toBeTruthy();
    const verzoek = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(JSON.parse(verzoek?.lichaam ?? '{}')).toMatchObject({ soort: 'bewijs van teruggave' });
  });

  it('na een afwijzing is er niets te sturen', async () => {
    opAanvraag(200, bijstandsaanvraagAfgewezenPerPost);
    await screen.findByRole('heading', { level: 2, name: 'Het besluit van de gemeente' });
    expect(screen.queryByRole('heading', { name: 'Is er iets veranderd?' })).toBeNull();
    expect(screen.queryByLabelText(/^Kies /)).toBeNull();
  });
});

describe('de gemeente vraagt om stukken (R-061 en R-063)', () => {
  beforeEach(() => bff.ingelogd());

  it('wat er nodig is en tot en met wanneer; de laatste dag om te beslissen is nog niet bekend', async () => {
    opAanvraag(200, bijstandsaanvraagDieWacht);

    expect(await screen.findByRole('heading', { name: 'De gemeente vraagt om stukken' })).toBeTruthy();
    expect(screen.getByText(/U kunt ze hieronder sturen, tot en met 1 maart 2027\.$/)).toBeTruthy();
    expect(screen.getAllByText('nog niet ontvangen')).toHaveLength(2);
    expect(bij('Beslissing uiterlijk op')).toBe('nog niet bekend, de gemeente wacht op uw stukken');
    expect(screen.getByText(/Daarom staat de termijn om te beslissen stil vanaf 16 februari 2027/)).toBeTruthy();
    expect(screen.getByText(/^Een bewijs van uw inkomen in januari 2027/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nota versturen' })).toBeNull();
  });

  it('een gevraagd stuk versturen: met de soort, en daarna staat er wat er binnen is', async () => {
    bff.routes[DOCUMENTEN] = () => {
      bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 200, lichaam: bijstandsaanvraagAangevuld });
      return { status: 201, lichaam: bewijsVanInkomen };
    };
    opAanvraag(200, bijstandsaanvraagDieWacht);

    fireEvent.change(await screen.findByLabelText('Kies het bewijs van uw inkomen'), { target: { files: [PDF()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Bewijs van inkomen versturen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw bewijs van inkomen is verstuurd.');
    expect(JSON.parse(bff.verzoeken.find((v) => v.methode === 'POST')?.lichaam ?? '{}')).toMatchObject({
      soort: 'bewijs van inkomen',
    });
    expect(screen.getByText('Uw bewijs van inkomen is ontvangen op 22 februari 2027.')).toBeTruthy();
    expect(screen.getByText('De gemeente heeft alles ontvangen waar zij om vroeg.')).toBeTruthy();
    // Acht weken na 8 februari, en de zeven dagen van 15 tot 22 februari erbij.
    expect(bij('Beslissing uiterlijk op')).toBe('12 april 2027');
  });

  it('verstuurd, maar de aanvraag is niet opnieuw op te halen: het stuk is verstuurd', async () => {
    bff.routes[DOCUMENTEN] = () => {
      bff.routes[`GET ${AANVRAAG}`] = () => ({ status: 500 });
      return { status: 201, lichaam: besluitVanDeRaad };
    };
    opAanvraag(200, bijstandsaanvraagDieWacht);

    fireEvent.change(await screen.findByLabelText('Kies het besluit'), { target: { files: [PDF()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Besluit versturen' }));

    expect((await screen.findByRole('status')).textContent).toBe('Uw besluit is verstuurd.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
