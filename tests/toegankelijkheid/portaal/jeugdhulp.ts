import type { Page } from 'playwright';
import { trekJeugdaanvraagInAlsTestgegeven } from '../../drivers/database/testgegevens-via-de-database.ts';

// Jeugdhulp voor een kind (R-037 tot en met R-039 van jeugd) in de toegankelijkheidscheck van het portaal
// (`../portaal.ts`), in een eigen bestand. Karolien is een testinwoner van Vlietdorp met als enige het gezag over Kyona
// (personen uit de testset van RvIG); elke run voegt een aanvraag toe en rekent niet op een lege lijst (LES-0011). De
// tijdelijke inwoner is bij de BRP niet bekend en heeft dus geen kind om voor aan te vragen. De andere fouten staan in
// het schermenboek.

type Controleer = (pagina: Page, naam: string) => Promise<void>;

export async function controleerJeugdhulp(
  karolien: Page,
  niemand: Page,
  url: (pad: string) => string,
  controleer: Controleer,
): Promise<void> {
  await karolien.getByRole('link', { name: 'Jeugdhulp aanvragen' }).click();
  await karolien.getByRole('group', { name: 'Voor wie vraagt u hulp?' }).waitFor();
  await controleer(karolien, 'jeugdhulp aanvragen');
  await karolien.getByRole('button', { name: 'Aanvraag versturen' }).click();
  await karolien.getByText('Kies voor wie u hulp vraagt.').waitFor();
  await controleer(karolien, 'jeugdhulp aanvragen, zonder keuze en zonder hulpvraag');
  await karolien.getByRole('radio', { name: /^Kyona / }).check();
  await karolien
    .getByRole('textbox', { name: 'Waar heeft uw kind hulp bij nodig?' })
    .fill('Synthetische hulpvraag voor de toegankelijkheidscheck');
  await karolien.getByRole('button', { name: 'Aanvraag versturen' }).click();
  await karolien.getByRole('heading', { level: 1, name: 'Uw aanvraag is ontvangen' }).waitFor();
  await controleer(karolien, 'jeugdhulp aangevraagd');
  await karolien.getByRole('link', { name: 'Bekijk uw aanvraag' }).click();
  await karolien.getByRole('heading', { level: 1, name: 'Jeugdhulp voor Kyona' }).waitFor();
  await karolien.getByText('Er zijn nog geen documenten met u gedeeld.').waitFor();
  await controleer(karolien, 'een aanvraag voor jeugdhulp');
  const aanvraag = new URL(karolien.url()).pathname.split('/').at(-1) ?? '';
  await karolien.getByRole('link', { name: 'Terug naar mijn zaken' }).click();
  await karolien.getByRole('list', { name: 'Uw aanvragen voor jeugdhulp' }).waitFor();
  await controleer(karolien, 'mijn zaken met een aanvraag voor jeugdhulp');
  // Ingetrokken (R-049 van jeugd; ADR-0045): de consulent legt het vast in de werkplek, dus hier als testgegeven.
  await trekJeugdaanvraagInAlsTestgegeven(aanvraag, 'Vlietdorp');
  await karolien.goto(url(`/jeugd/aanvragen/${aanvraag}`));
  await karolien.getByText('Ingetrokken op', { exact: true }).waitFor();
  await controleer(karolien, 'een ingetrokken aanvraag voor jeugdhulp');

  await niemand.goto(url('/jeugd/aanvragen'));
  await niemand.getByText('U kunt nu niet via dit portaal jeugdhulp aanvragen.').waitFor();
  await controleer(niemand, 'jeugdhulp aanvragen, geen kind');
}
