import { type Bijstandsbesluiten, bijstandsbesluitenSchema } from '../bff/bijstandsbesluit';
import { bijstandswerkvoorraad } from './bijstandswerkvoorraad';

// Voorbeelden van de besluiten die op vaststellen wachten (`GET /api/inkomen/besluiten`, R-068 van inkomen). Alleen synthetisch. Elke andere export dan
// `schema` is een voorbeeld.

export const schema = bijstandsbesluitenSchema;

export const bijstandsbesluiten: Bijstandsbesluiten = bijstandswerkvoorraad
  .slice(0, 2)
  .map(({ id, zaaknummer, datumVanOntvangst, beslissing }) => ({
    id,
    zaaknummer,
    datumVanOntvangst,
    beslissing,
    bekendTotEnMet: null,
  }));

export const geenBijstandsbesluiten: Bijstandsbesluiten = [];
