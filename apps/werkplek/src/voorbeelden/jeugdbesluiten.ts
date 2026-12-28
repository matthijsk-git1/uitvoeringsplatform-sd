import { type Jeugdbesluiten, jeugdbesluitenSchema } from '../bff/jeugdbesluit';
import { jeugdwerkvoorraad } from './jeugdwerkvoorraad';

// Wat voor de jeugdbesluitvormer op vaststellen wacht (`GET /api/jeugd/besluiten`, R-043 van jeugd): vaste velden, zonder naam
// van het kind. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitenSchema;

export const jeugdbesluiten: Jeugdbesluiten = jeugdwerkvoorraad
  .slice(0, 2)
  .map(({ id, zaaknummer, voorziening, datumVanOntvangst, beslissing }) => ({
    id,
    zaaknummer,
    voorziening,
    datumVanOntvangst,
    beslissing,
  }));

export const geenJeugdbesluiten: Jeugdbesluiten = [];
