import { centen } from '../../../api/src/inkomen/domain/centen';
import { schrijfVervolgbesluit, vervolgkern } from '../../../api/src/inkomen/domain/vervolgbesluit';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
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

const VERVOLG = {
  toegekend: centen(42_400),
  eigenBijdrageToen: centen(42_400),
  eigenBijdrageNu: centen(19_600),
  bijstandNu: centen(19_600),
  verschil: centen(22_800),
  teruggekregen: centen(22_800),
  eerderBesloten: centen(0),
  hoogstens: centen(22_800),
  draagkrachtVrij: centen(0),
};
const NA_DE_TOEKENNING = {
  bekendOp: '2027-05-10',
  vervangt: null,
  herkomst: 'medewerker',
  vastgelegdOp: '2027-05-10T10:00:00.000Z',
  gecorrigeerd: false,
  afgehandeld: null,
} as const;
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
  vervolg: {
    ...VERVOLG,
    feiten: [
      {
        ...NA_DE_TOEKENNING,
        soort: 'eigen bijdrage',
        volgnummer: 5,
        geldtVanaf: '2027-04-19',
        bedrag: 19_600,
        raadsbesluit: {
          datum: '2027-04-19',
          kenmerk: '2 AB 1234',
          soort: 'gewone toevoeging',
          verlaging: true,
          ontvangenDoorAdvocaat: null,
        },
      },
      {
        ...NA_DE_TOEKENNING,
        soort: 'teruggave',
        volgnummer: 6,
        geldtVanaf: '2027-05-03',
        bedrag: 22_800,
        betaaldDoor: 'Raad',
        stuk: 'brief van de Raad van 28 april',
        raadsbesluit: null,
      },
    ],
  },
  tekst: { ...brief, kern: brief.kern, berekening: [...stappen], uitleg: [...uitleg] },
};
