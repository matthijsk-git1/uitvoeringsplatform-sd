import type { BrowserContext, Page } from 'playwright';
import type { Verzoek } from '../api/verzoek.ts';
import { omgeving } from '../context.ts';
import { nieuweContext } from './werk-via-de-browser.ts';

// Een ingelogde browser, voor de drivers van Jeugd en Inkomen (ADR-0006), en wat zij van een scherm lezen.

/** Logt in bij het eerste gebruik, in een eigen context; daarna steeds dezelfde sessie. */
export function sessieVan(app: string, inloggen: (context: BrowserContext) => Promise<Page>) {
  let sessie: Promise<Page> | undefined;
  const pagina = (): Promise<Page> => (sessie ??= nieuweContext().then(inloggen));
  const url = (pad: string): string => new URL(pad, omgeving(app)).href;
  const verzoek: Verzoek = async (methode, pad, body) => {
    const antwoord = await (
      await pagina()
    ).request.fetch(url(`/api${pad}`), {
      method: methode,
      // De header die de BFF bij elke wijziging eist (CSRF, ADR-0018).
      headers: { 'X-Werkplek': '1' },
      ...(body === undefined ? {} : { data: body as object }),
    });
    return { status: antwoord.status(), tekst: await antwoord.text() };
  };
  return { pagina, url, verzoek };
}

/** De waarde bij een term in een gegevenslijst. */
export const waardeBij = async (binnen: Page | ReturnType<Page['getByRole']>, term: string): Promise<string> =>
  (
    await binnen
      .getByRole('term')
      .filter({ hasText: new RegExp(`^${term}$`) })
      .locator('xpath=following-sibling::dd[1]')
      .innerText()
  ).trim();

export const pad = (basis: string, id: string): string => `${basis}/${encodeURIComponent(id)}`;
