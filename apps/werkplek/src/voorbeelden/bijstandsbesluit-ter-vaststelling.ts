import { type BijstandsbesluitTerVaststelling, terVaststellingSchema } from '../bff/bijstandsbesluit';
import { beoordelingAfwijzen, beoordelingKlaar, legeBeoordeling } from './bijstandsbeoordeling';
import { deelZelfDragen } from './bijstandsberekening';
import { afwijzingZonderBerekening, besluitAangeboden, besluitNietBehandelen } from './bijstandsbesluit';
import { bijstandszaakInBehandeling } from './bijstandszaak';

// Voorbeelden van een besluit dat op vaststellen wacht (`GET /api/inkomen/besluiten/:id`, R-068 van inkomen; Nora uit V-I3). Alleen synthetisch, met vaste
// datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = terVaststellingSchema;

const { id, zaaknummer, datumVanOntvangst, beslissing, inwoner, documenten } = bijstandszaakInBehandeling;

function tekstVan({ tekst }: { tekst: typeof besluitAangeboden.tekst }): BijstandsbesluitTerVaststelling['tekst'] {
  if (tekst === null || 'kenmerk' in tekst) throw new Error('Voorbeeld zonder aangeboden brief');
  return tekst;
}

/** Een toekenning; de inwoner koos voor het portaal. */
export const terVaststelling: BijstandsbesluitTerVaststelling = {
  id,
  zaaknummer,
  datumVanOntvangst,
  beslissing,
  inwoner,
  documenten,
  versie: 2,
  tekst: tekstVan(besluitAangeboden),
  beoordeling: beoordelingKlaar.antwoorden,
  berekening: deelZelfDragen,
  eerstLatenReageren: false,
  bekendTotEnMet: null,
  kanaal: 'portaal',
  houdtTegen: null,
};

/** Een afwijzing zonder berekening, voor een inwoner die per post bericht krijgt. */
export const terVaststellingAfwijzen: BijstandsbesluitTerVaststelling = {
  ...terVaststelling,
  tekst: tekstVan(afwijzingZonderBerekening),
  beoordeling: beoordelingAfwijzen.antwoorden,
  berekening: null,
  documenten: [],
  kanaal: 'post',
};

/** V-I28: niet behandelen, omdat het bewijs van inkomen niet kwam. Er is nog niets beoordeeld. */
export const terVaststellingNietBehandelen: BijstandsbesluitTerVaststelling = {
  ...terVaststellingAfwijzen,
  versie: 1,
  tekst: tekstVan(besluitNietBehandelen),
  beoordeling: legeBeoordeling.antwoorden,
  bekendTotEnMet: '2027-03-24',
};

/** De besluitvormer werkte zelf aan de aanvraag. */
export const terVaststellingEigenZaak: BijstandsbesluitTerVaststelling = {
  ...terVaststelling,
  houdtTegen: 'eigen zaak',
};

export const terVaststellingEerstReageren: BijstandsbesluitTerVaststelling = {
  ...terVaststelling,
  eerstLatenReageren: true,
};
