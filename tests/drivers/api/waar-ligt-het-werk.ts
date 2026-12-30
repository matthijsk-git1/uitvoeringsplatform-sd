import { gemeenteVan } from '../context.ts';
import { zaaknummerVan } from '../database/zaaknummers.ts';
import { stapcode } from '../stapnamen.ts';
import { gelukt, type Verzoek } from './verzoek.ts';

// Waar ligt het werk bij Jeugd (R-084 van jeugd) en Inkomen (R-085 van inkomen; ADR-0053): dezelfde vorm onder een eigen pad.

type Domeinpad = '/jeugd' | '/inkomen';

/**
 * Wat er bij deze aanvraag staat als de teamleider de stap opent, als tekst; null als ze er niet in ligt, `geweigerd` zonder de rol. Het team is
 * gedeeld met andere scenario's (LES-0011), dus alleen de eigen aanvraag telt.
 */
export async function aanvraagInStap(
  verzoek: Verzoek,
  domein: Domeinpad,
  teamleider: string,
  aanvraag: string,
  stap: string,
): Promise<string | null> {
  if ((await verzoek('GET', `${domein}/teams/stappen`)).status === 403) return 'geweigerd';
  const { teams } = await gelukt<{ teams: { id: string }[] }>(verzoek, 'GET', `${domein}/teams/stappen`);
  const nummer = await zaaknummerVan(gemeenteVan(teamleider), aanvraag);
  for (const { id } of teams) {
    const pad = `${domein}/teams/${encodeURIComponent(id)}/stappen/${stapcode(stap)}`;
    const { zaken } = await gelukt<{ zaken: { zaaknummer: string }[] }>(verzoek, 'GET', pad);
    const gevonden = zaken.find((z) => z.zaaknummer === nummer);
    if (gevonden) return JSON.stringify(gevonden);
  }
  return null;
}
