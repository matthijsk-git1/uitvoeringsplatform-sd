import { type Bijstandszaak, type Bijstandszaakkop, bijstandszaakkopSchema } from '../bff/inkomen';
import { bijstandszaakBesloten, bijstandszaakBuitenDeRoute, bijstandszaakInBehandeling } from './bijstandszaak';

// Voorbeelden van de kop van de zaak in het antwoord van de beoordeling, de berekening en het besluit (R-072 van inkomen). Dezelfde zaak als het overzicht.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandszaakkopSchema;

const kopVan = (zaak: Bijstandszaak): Bijstandszaakkop => ({
  inwoner: { naam: zaak.inwoner.naam },
  beslissing: zaak.beslissing,
  termijn: zaak.termijn,
  stand: zaak.stand,
  buitenDeRoute: zaak.buitenDeRoute,
  besluit: zaak.besluit,
  rekeningnummerNodig: zaak.rekeningnummerNodig,
  vervolgNodig: zaak.vervolgNodig,
  sluitenNodig: zaak.sluitenNodig,
});

export const kopInBehandeling: Bijstandszaakkop = kopVan(bijstandszaakInBehandeling);
export const kopBuitenDeRoute: Bijstandszaakkop = {
  ...kopVan(bijstandszaakBuitenDeRoute),
  stand: 'in behandeling',
  buitenDeRoute: ['niet alleenstaand'],
};
export const kopMetConcept: Bijstandszaakkop = { ...kopInBehandeling, besluit: 'concept' };
export const kopAangeboden: Bijstandszaakkop = { ...kopInBehandeling, besluit: 'wacht op vaststellen' };
export const kopTeruggestuurd: Bijstandszaakkop = { ...kopInBehandeling, besluit: 'teruggestuurd' };
export const kopNogTeVersturen: Bijstandszaakkop = { ...kopInBehandeling, besluit: 'vastgesteld, nog te versturen' };
export const kopBekendgemaakt: Bijstandszaakkop = kopVan(bijstandszaakBesloten);
