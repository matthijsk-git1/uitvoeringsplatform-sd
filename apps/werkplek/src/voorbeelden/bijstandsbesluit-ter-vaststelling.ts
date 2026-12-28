import { centen } from '../../../api/src/inkomen/domain/centen';
import { schrijfVervolgbesluit, vervolgkern } from '../../../api/src/inkomen/domain/vervolgbesluit';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
import { type BijstandsbesluitTerVaststelling, terVaststellingSchema } from '../bff/bijstandsbesluit';
import { beoordelingAfwijzen, beoordelingKlaar, legeBeoordeling } from './bijstandsbeoordeling';
import { deelZelfDragen } from './bijstandsberekening';
import { afwijzingZonderBerekening, besluitAangeboden, besluitNietBehandelen } from './bijstandsbesluit';
import { terugvorderen } from './bijstandsvervolg';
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
  volgnummer: 1,
  versie: 2,
  tekst: tekstVan(besluitAangeboden),
  beoordeling: beoordelingKlaar.antwoorden,
  berekening: deelZelfDragen,
  vervolg: null,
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

const { vervolg: verschil, feiten } = terugvorderen;
if (verschil === null) throw new Error('Voorbeeld zonder toekenning');
/** Dezelfde bedragen, zoals het domein van de API ze kent. */
const VERVOLG = {
  toegekend: centen(verschil.toegekend),
  eigenBijdrageToen: centen(verschil.eigenBijdrageToen),
  eigenBijdrageNu: centen(verschil.eigenBijdrageNu),
  bijstandNu: centen(verschil.bijstandNu),
  verschil: centen(verschil.verschil),
  teruggekregen: centen(verschil.teruggekregen),
  eerderBesloten: centen(verschil.eerderBesloten),
  hoogstens: centen(verschil.hoogstens),
  draagkrachtVrij: centen(verschil.draagkrachtVrij),
};
const {
  berekening: stappen,
  uitleg,
  ...brief
} = schrijfVervolgbesluit({
  gemeente: 'Vlietdorp',
  aanvraagdatum: kalenderdatum(datumVanOntvangst),
  kern: vervolgkern(centen(15_000), VERVOLG.hoogstens),
  motivering:
    'Synthetische motivering: u kreeg € 228,00 terug. U loste daarmee een schuld van € 78,00 af. Dat deel vragen wij niet terug.',
  vervolg: VERVOLG,
  eerste: { kenmerk: 'B-2027-000012', dagtekening: kalenderdatum('2027-03-01') },
  ondertekening: { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit Inkomen 2027 (synthetisch)' },
});
if (brief.kern.soort === 'niet behandelen') throw new Error('Voorbeeld zonder terugvordering');

/** V-I8: na de toekenning verlaagde de Raad de eigen bijdrage en betaalde hij € 228,00 terug. */
export const terVaststellingTerugvorderen: BijstandsbesluitTerVaststelling = {
  ...terVaststelling,
  volgnummer: 2,
  versie: 1,
  beslissing: null,
  beoordeling: null,
  berekening: null,
  vervolg: { ...verschil, feiten },
  tekst: { ...brief, kern: brief.kern, berekening: [...stappen], uitleg: [...uitleg] },
};
