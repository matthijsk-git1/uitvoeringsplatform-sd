import { uniekId } from '../../drivers/context.ts';
import { legHulpvraagVastAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';
import { PEILDATUM, type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De kop met de doelbalk, en de zaak (W2) in de toestanden die de testgegevens kunnen klaarzetten: met en zonder
// hulpvraag. Een zaak met taken of een uitgevoerd onderzoek vraagt een verstrekt verslag en een correctieverzoek;
// die toestanden toetsen de componenttests (`apps/werkplek/src/ZaakScherm.test.tsx`), de tabel van de taken is
// dezelfde bouwsteen als de werkvoorraad hierboven. De nieuwe meldingen pas opvragen in de toestand, als het
// scenario er is.

const MET_HULPVRAAG = 'T-zaak-hulpvraag';
const ZONDER_HULPVRAAG = 'T-zaak-zonder';

const { naam: consulent, gemeente } = TESTGEBRUIKERS.consulent;

export const scherm: Scherm = {
  wie: 'consulent',
  async testgegevens(beheer) {
    await beheer.wijsMeldingToe(gemeente, MET_HULPVRAAG, '2026-11-02', consulent);
    await legHulpvraagVastAlsTestgegeven(
      gemeente,
      MET_HULPVRAAG,
      'Synthetisch: ik wil weer zelf boodschappen kunnen doen.\nDe trap naar de voordeur lukt niet meer zonder hulp.',
    );
    await beheer.wijsMeldingToe(gemeente, ZONDER_HULPVRAAG, '2026-11-02', consulent);
  },
  toestanden: [
    {
      naam: 'zaak met hulpvraag, kop en doelbalk',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MET_HULPVRAAG)}?peildatum=${PEILDATUM}`));
        await pagina
          .getByRole('region', { name: 'Hulpvraag' })
          .getByText(/boodschappen/)
          .waitFor();
        await pagina.getByText('Doel: onderzoek.', { exact: true }).waitFor();
      },
    },
    {
      naam: 'zaak zonder hulpvraag',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(ZONDER_HULPVRAAG)}?peildatum=${PEILDATUM}`));
        await pagina.getByText('Geen hulpvraag vastgelegd.').waitFor();
      },
    },
    {
      naam: 'adres dat niet bestaat, met de kop',
      async zet(pagina) {
        await pagina.goto(url('/bestaat/niet'));
        await pagina.getByRole('heading', { level: 1, name: 'Pagina niet gevonden' }).waitFor();
      },
    },
    {
      naam: 'kop van de teamleider',
      wie: 'teamleider',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina.getByRole('banner').getByRole('button', { name: 'Uitloggen' }).waitFor();
        // Op `/` staat bij een teamleider de teamwerkvoorraad (T1): wachten tot die geladen is, met of zonder meldingen,
        // zodat axe niet draait terwijl het scherm nog laadt.
        await pagina
          .getByRole('table', { name: /^Teamwerkvoorraad/ })
          .or(pagina.getByText('Er liggen geen meldingen bij jouw teams.'))
          .waitFor();
      },
    },
  ],
};
