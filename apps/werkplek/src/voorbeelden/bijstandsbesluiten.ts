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
    volgnummer: 1,
    datumVanOntvangst,
    beslissing,
    bekendTotEnMet: null,
  }));

/** Ook een besluit over terugvorderen (R-070): daar loopt geen beslistermijn voor, en het staat onderaan. */
export const metLaterBesluit: Bijstandsbesluiten = bijstandsbesluiten.map((b, i) =>
  i === 1 ? { ...b, volgnummer: 2, beslissing: null } : b,
);

export const geenBijstandsbesluiten: Bijstandsbesluiten = [];
