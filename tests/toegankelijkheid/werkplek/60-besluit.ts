import { legVast, uniekId } from '../../drivers/context.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De aanvraag en het besluit (R-025, R-028 tot en met R-030): Besluit voorbereiden (W6) van de consulent en Besluiten
// (PL6) van de toetser en besluitvormer. Een eigen melding per run, met Kees als cliënt en een verslag dat op
// 12 november 2026 is verstrekt, zodat aanvragen kan (R-016). De consulent registreert een aanvraag per post, slaat het
// concept op en biedt het aan; daarna toetst de teamleider van Vlietdorp, die ook toetser en besluitvormer is: eerst
// de fout zonder reden bij terugsturen, dan goedkeuren, dan vaststellen. Of vaststellen lukt, hangt af van de
// instemming van de gedeelde testinwoner met het portaal (LES-0011): de check wacht op de bekendmaking of op de
// weigering, en toetst het scherm dat er dan staat. De doelbalk van elk scherm wordt met de audittrail vergeleken
// (`../werkplek.ts`): `besluit voorbereiden` bij de consulent, `besluit toetsen` en `besluit nemen` bij Besluiten.

const MELDING = 'T-besluit';
const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    // De testgegevens zoeken de gemeente van de inwoner op; de run legt alleen de medewerkers vast.
    legVast('Kees', gemeente);
    await beheer.meldingVanInwoner(MELDING, 'Kees', consulent, { hulpvraag: true, afgerond: false });
    await beheer.verslagVerstrektOp(MELDING, '2026-11-12');
  },
  toestanden: [
    {
      naam: 'besluit voorbereiden: nog geen aanvraag, het formulier om te registreren',
      async zet(pagina) {
        // Rechtstreeks naar het scherm: de zaak zelf schrijft een auditregel met een ander doel (`onderzoek`).
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}/besluit`));
        await pagina.getByRole('group', { name: /^Voorziening/ }).waitFor();
      },
    },
    {
      naam: 'aanvraag registreren zonder invoer: een fout per veld',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Aanvraag registreren' }).click();
        await pagina.getByText('Vul de dag van ontvangst in.').waitFor();
      },
    },
    {
      naam: 'aanvraag geregistreerd: de aanvraag, de vaste delen en een leeg concept',
      async zet(pagina) {
        await pagina.getByRole('radio', { name: 'hulp bij het huishouden' }).check();
        await pagina.getByRole('radio', { name: 'Per post' }).check();
        await pagina.getByLabel('Dag van ontvangst').fill('2026-11-17');
        await pagina.getByRole('button', { name: 'Aanvraag registreren' }).click();
        await pagina
          .getByRole('status')
          .getByText(/De aanvraag is geregistreerd/)
          .waitFor();
        await pagina.getByRole('region', { name: 'Vaste delen van de beschikking' }).waitFor();
      },
    },
    {
      naam: 'aanbieden met een onvolledig concept: wat ontbreekt',
      async zet(pagina) {
        await pagina.getByLabel('Motivering').fill('Synthetisch: uit het onderzoek blijkt dat hulp nodig is.');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
        await pagina.getByRole('status').getByText('Het concept is opgeslagen.').waitFor();
        await pagina.getByRole('button', { name: 'Aanbieden voor de toets' }).click();
        await pagina
          .getByRole('alert')
          .getByText(/^Aanbieden kan nog niet/)
          .waitFor();
      },
    },
    {
      naam: 'concept volledig en aangeboden voor de toets',
      async zet(pagina) {
        await pagina.getByLabel('Ingangsdatum').fill('2026-12-07');
        await pagina.getByLabel('Einddatum').fill('2027-12-06');
        await pagina.getByLabel('Omvang: volume').fill('3');
        await pagina.getByLabel('Omvang: eenheid').selectOption('uur');
        await pagina.getByLabel('Omvang: frequentie').selectOption('per week');
        await pagina.getByRole('button', { name: 'Concept opslaan' }).click();
        await pagina
          .getByRole('region', { name: 'Stand' })
          .getByText(/^Concept \(versie 2/)
          .waitFor();
        await pagina.getByRole('button', { name: 'Aanbieden voor de toets' }).click();
        await pagina
          .getByRole('status')
          .getByText(/aangeboden voor de toets/)
          .waitFor();
      },
    },
    {
      naam: 'besluiten: de lijst van de toetser en besluitvormer, met de link in de kop',
      wie: 'teamleider',
      async zet(pagina) {
        // Rechtstreeks, niet via het startscherm: de teamwerkvoorraad schrijft auditregels met een ander doel.
        await pagina.goto(url('/besluiten'));
        await pagina.getByRole('navigation', { name: 'Werkplek' }).getByRole('link', { name: 'Besluiten' }).waitFor();
        await pagina
          .getByRole('table', { name: /^Besluiten/ })
          .getByRole('link', { name: uniekId(MELDING), exact: true })
          .waitFor();
      },
    },
    {
      naam: 'één besluit dat op de toets wacht',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina
          .getByRole('table', { name: /^Besluiten/ })
          .getByRole('link', { name: uniekId(MELDING), exact: true })
          .click();
        await pagina.getByRole('button', { name: 'Goedkeuren' }).waitFor();
      },
    },
    {
      naam: 'terugsturen zonder reden: een fout bij het veld',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Terugsturen' }).click();
        await pagina.getByRole('button', { name: 'Terugsturen naar de consulent' }).click();
        await pagina.getByText(/^Vul een reden in/).waitFor();
      },
    },
    {
      naam: 'goedgekeurd: het besluit wacht op vaststellen',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Annuleren' }).click();
        await pagina.getByRole('button', { name: 'Goedkeuren' }).click();
        await pagina
          .getByRole('status')
          .getByText(/is goedgekeurd/)
          .waitFor();
      },
    },
    {
      naam: 'vaststellen en bekendmaken: de vraag of je het zeker weet',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Vaststellen en bekendmaken' }).click();
        await pagina.getByRole('heading', { name: 'De beschikking vaststellen en bekendmaken?' }).waitFor();
      },
    },
    {
      naam: 'vaststellen en bekendmaken: bekendgemaakt, of geweigerd zonder instemming met het portaal',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina.getByRole('button', { name: 'Ja, vaststellen en bekendmaken' }).click();
        await pagina
          .getByRole('region', { name: 'Bekendgemaakt' })
          .or(pagina.getByRole('alert').getByText(/bekendmaken per post is nog niet mogelijk/))
          .waitFor();
      },
    },
  ],
};
