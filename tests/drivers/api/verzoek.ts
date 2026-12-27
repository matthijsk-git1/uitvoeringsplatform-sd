import { gebruikersnaam, gemeenteVan, omgeving } from '../context.ts';
import { token } from './aanmelden.ts';

// Een verzoek aan de API, voor de drivers van Jeugd en Inkomen (ADR-0016): met een eigen token, of door de BFF heen met de sessie van een ingelogde
// browser (`../browser/sessie.ts`).

export interface Antwoord {
  readonly status: number;
  readonly tekst: string;
}
export type Verzoek = (methode: 'GET' | 'POST' | 'PUT', pad: string, body?: unknown) => Promise<Antwoord>;

/** Rechtstreeks naar de API, elke keer met een vers token van deze gebruiker. */
export const metToken =
  (gebruiker: string): Verzoek =>
  async (methode, pad, body) => {
    const bearer = await token(gemeenteVan(gebruiker), gebruikersnaam(gebruiker));
    const antwoord = await fetch(new URL(pad, omgeving('API_URL')), {
      method: methode,
      headers: {
        authorization: `Bearer ${bearer}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: antwoord.status, tekst: await antwoord.text() };
  };

/** Het antwoord als het gelukt is; elke andere status is een fout in het scenario, nooit een stille weigering. */
export async function gelukt<T>(verzoek: Verzoek, ...[methode, pad, body]: Parameters<Verzoek>): Promise<T> {
  const { status, tekst } = await verzoek(methode, pad, body);
  if (status !== 200 && status !== 201) throw new Error(`${methode} ${pad}: onverwacht ${status}`);
  return (tekst === '' ? undefined : JSON.parse(tekst)) as T;
}

export const alsTekst = ({ status, tekst }: Antwoord): string => `${status} ${tekst}`;
