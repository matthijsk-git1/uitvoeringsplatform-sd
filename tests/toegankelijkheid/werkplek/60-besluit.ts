import { legVast, uniekId } from '../../drivers/context.ts';
import {
  heeftToewijzingAlsTestgegeven,
  laatDeKetenAfkeurenAlsTestgegeven,
  wachtOpRetourtaakAlsTestgegeven,
} from '../../drivers/database/testgegevens-via-de-database.ts';
import { type Scherm, TESTGEBRUIKERS, url } from './scherm.ts';

// De aanvraag en het besluit (R-025, R-028 tot en met R-030): Besluit voorbereiden (W6) van de consulent en Besluiten
// (PL6) van de toetser en besluitvormer. Een eigen melding per run, met Kees als cliënt en een verslag dat op
// 12 november 2026 is verstrekt, zodat aanvragen kan (R-016). De consulent registreert een aanvraag per post, slaat het
// concept op en biedt het aan; daarna toetst de teamleider van Vlietdorp, die ook toetser en besluitvormer is: eerst
// de fout zonder reden bij terugsturen, dan goedkeuren, dan vaststellen. Of vaststellen lukt, hangt af van de
// instemming van de gedeelde testinwoner met het portaal (LES-0011): de check wacht op de bekendmaking of op de
// weigering, en toetst het scherm dat er dan staat. De doelbalk van elk scherm wordt met de audittrail vergeleken
// (`../werkplek.ts`): `besluit voorbereiden` bij de consulent, `besluit toetsen` en `besluit nemen` bij Besluiten.
//
// De toewijzing naar de aanbieder (R-031 tot en met R-033; ADR-0038, aanvulling 2026-12-20): zodra de aanvraag er is,
// krijgt de nagebootste keten de aanwijzing om haar berichten af te keuren. Na het bekendmaken maakt de
// ketenverzender, die naast deze check draait, dan een taak `retourbericht`. De consulent ziet de kaart "Toewijzing
// aan de aanbieder" en de taak in Mijn taken, en handelt haar af zonder opnieuw te versturen, met een reden; zo
// blijft er niets open van deze run (LES-0011). Is het besluit niet bekendgemaakt (de inwoner stemde niet in), dan is
// er geen toewijzing en toetst de check de schermen zoals ze dan zijn. Is het wel bekendgemaakt en komt de taak niet,
// dan faalt de check: de verzender draait dan niet naast de check (LES-0003).

/** Zo lang wacht de check op de taak: de verzender doet in het cluster elke vijf seconden een ronde. */
const WACHT_OP_DE_VERZENDER_MS = 60_000;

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
        if (!(await laatDeKetenAfkeurenAlsTestgegeven(gemeente, uniekId(MELDING)))) {
          throw new Error('De aanvraag is geregistreerd, maar staat niet in de database');
        }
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
      naam: 'zaakverloop na het aanbieden met beide raadpleegdoelen',
      async zet(pagina) {
        await pagina.goto(url(`/meldingen/${uniekId(MELDING)}`));
        await pagina.getByRole('button', { name: 'Toon besluitmomenten' }).click();
        await pagina.getByText('Conceptbesluit aangeboden', { exact: true }).waitFor();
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
    {
      naam: 'besluit voorbereiden na het bekendmaken: de kaart Toewijzing aan de aanbieder',
      async zet(pagina) {
        const id = uniekId(MELDING);
        await pagina.goto(url(`/meldingen/${id}/besluit`));
        await pagina.getByRole('region', { name: 'Stand' }).waitFor();
        if (await heeftToewijzingAlsTestgegeven(gemeente, id)) {
          await pagina.getByRole('region', { name: 'Toewijzing aan de aanbieder' }).waitFor();
        }
      },
    },
    {
      naam: 'mijn taken: de taak retourbericht met Opnieuw versturen en Niet opnieuw versturen',
      async zet(pagina) {
        const id = uniekId(MELDING);
        const bekendgemaakt = await heeftToewijzingAlsTestgegeven(gemeente, id);
        if (bekendgemaakt && !(await wachtOpRetourtaakAlsTestgegeven(gemeente, id, WACHT_OP_DE_VERZENDER_MS))) {
          throw new Error(
            `Geen taak retourbericht bij melding ${id} na ${WACHT_OP_DE_VERZENDER_MS / 1000} seconden: draait de ketenverzender naast de check?`,
          );
        }
        await pagina.goto(url('/taken'));
        await pagina.getByRole('heading', { level: 1, name: 'Mijn taken' }).waitFor();
        if (bekendgemaakt) await pagina.getByRole('button', { name: nietOpnieuwVersturen(id) }).waitFor();
      },
    },
    {
      naam: 'mijn taken: afhandelen zonder opnieuw te versturen, zonder reden: een fout bij het veld',
      async zet(pagina) {
        const knop = pagina.getByRole('button', { name: nietOpnieuwVersturen(uniekId(MELDING)) });
        if ((await knop.count()) === 0) return;
        await knop.click();
        await pagina.getByRole('button', { name: 'Taak afhandelen', exact: true }).click();
        await pagina.getByText('Vul een reden in.').waitFor();
      },
    },
    {
      naam: 'mijn taken: de taak retourbericht afgehandeld met een reden',
      async zet(pagina) {
        const id = uniekId(MELDING);
        const afhandelen = pagina.getByRole('button', { name: 'Taak afhandelen', exact: true });
        if ((await afhandelen.count()) === 0) return;
        await pagina
          .getByRole('textbox', { name: 'Reden', exact: true })
          .fill('Synthetisch: de toegankelijkheidscheck ruimt de taak op.');
        await afhandelen.click();
        await pagina
          .getByRole('status')
          .getByText(`De taak bij melding ${id} is afgehandeld. Er is niets opnieuw verstuurd.`)
          .waitFor();
      },
    },
  ],
};

/** De knop "Niet opnieuw versturen" in de regel van de taak bij deze melding. */
function nietOpnieuwVersturen(id: string): string {
  return `Niet opnieuw versturen: taak bij melding ${id} afhandelen met een reden`;
}
