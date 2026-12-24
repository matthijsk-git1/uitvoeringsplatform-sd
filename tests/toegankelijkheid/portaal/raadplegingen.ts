import type { Page } from 'playwright';

// Wie zag mijn gegevens (P5, R-024) in de toegankelijkheidscheck van het portaal (`../portaal.ts`), in een eigen
// bestand (spelregel 10 van het plan). Kees heeft in deze run gemeld, en bij elke melding koppelt de systeemactor hem
// aan zijn persoon (een regel "automatisch, vastgelegd"), dus zijn lijst is niet leeg, uit welke eerdere test ook
// (LES-0011). De tijdelijke inwoner is bij geen gemeente bekend en heeft een lege lijst. "Kon niet worden opgehaald"
// staat in het schermenboek.

type Controleer = (pagina: Page, naam: string) => Promise<void>;

export async function controleerRaadplegingen(
  kees: Page,
  niemand: Page,
  url: (pad: string) => string,
  controleer: Controleer,
): Promise<void> {
  await kees.goto(url('/'));
  await kees.getByRole('link', { name: 'Wie zag mijn gegevens' }).click();
  await kees.getByRole('list', { name: 'Wie uw gegevens zag' }).waitFor();
  await controleer(kees, 'wie zag mijn gegevens');

  await niemand.goto(url('/raadplegingen'));
  await niemand.getByText('Er staat nog niets in de lijst.').waitFor();
  await controleer(niemand, 'wie zag mijn gegevens, nog niets');
}
