import { uitlegVanStuk } from '../../../api/src/inkomen/domain/aanvulbrief';
import { centen } from '../../../api/src/inkomen/domain/centen';
import type { Aanvulstuk } from '../../../api/src/inkomen/domain/document';
import { beslissingOver } from '../../../api/src/inkomen/domain/aanvulling';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
import { type Bijstandsaanvraag, bijstandsaanvraagSchema } from '../bff';
import { bijstandAangevraagd, bijstandAangevraagdBijMedewerker } from './bijstand-aangevraagd';
import { bijstandAfgewezen, bijstandDagVerbeterd, bijstandToegekend } from './bijstandsbesluit';
import { aanvraagOpPapier, besluitVanDeRaad, bewijsVanInkomen, bewijsVanTeruggave } from './bijstandsdocument';

// Eén eigen aanvraag voor bijzondere bijstand (`GET /api/portaal/inkomen/aanvragen/:id`, R-060 van inkomen; Nora uit V-I1). Het rekeningnummer
// is een voorbeeld uit het register van IBAN's (B-104).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = bijstandsaanvraagSchema;

export const bijstandsaanvraag: Bijstandsaanvraag = {
  id: bijstandAangevraagd.id,
  zaaknummer: bijstandAangevraagd.zaaknummer,
  ...bijstandAangevraagd.ontvangstbevestiging,
  beslissing: { ...bijstandAangevraagd.ontvangstbevestiging.beslissing, staatStil: false },
  weg: 'portaal',
  leefvorm: 'alleen',
  inkomensmaand: '2027-01-01',
  maandinkomen: 144_805,
  getoondeGrens: 826_500,
  vermogen: null,
  rekeningnummer: 'NL91ABNA0417164300',
  instemmingPortaal: true,
  kanNogInstemmen: false,
  documenten: [],
  aanvulling: null,
  beslotenOp: null,
  stukkenNaBesluit: null,
  besluiten: [],
};

export const bijstandsaanvraagMetBesluitVanDeRaad: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  documenten: [besluitVanDeRaad],
};

/** Woont samen en heeft vermogen boven de grens: een medewerker behandelt de aanvraag. De inwoner koos niet voor het portaal. */
export const bijstandsaanvraagBijMedewerker: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  behandeling: bijstandAangevraagdBijMedewerker.ontvangstbevestiging.behandeling,
  leefvorm: 'met partner',
  vermogen: 900_000,
  instemmingPortaal: false,
};

/** De inwoner koos niet voor het portaal, en kan dat nog doen tot het besluit is vastgesteld (R-060). */
export const bijstandsaanvraagZonderPortaal: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  instemmingPortaal: false,
  kanNogInstemmen: true,
};

const GEVRAAGD = ['besluit van de Raad', 'bewijs van inkomen'] as const;
const datumVanOntvangst = kalenderdatum(bijstandsaanvraag.datumVanOntvangst);
const verzoek = {
  stukken: GEVRAAGD,
  gevraagdOp: kalenderdatum('2027-02-15'),
  tijdstip: '2027-02-15T09:00:00.000Z',
  uiterlijk: kalenderdatum('2027-03-01'),
} as const;
const stuk = (soort: Aanvulstuk, ontvangenOp: string | null) => ({
  soort,
  uitleg: uitlegVanStuk(soort, datumVanOntvangst, centen(826_500)),
  ontvangenOp,
});

/** De gemeente vroeg op 15 februari om twee stukken; er is nog niets binnen, dus de termijn staat stil (R-061 en R-063). */
export const bijstandsaanvraagDieWacht: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  beslissing: beslissingOver(datumVanOntvangst, { verzoek, ontvangen: [] }, kalenderdatum('2027-02-20')),
  aanvulling: { uiterlijk: verzoek.uiterlijk, stukken: GEVRAAGD.map((soort) => stuk(soort, null)) },
};

/** Op papier, en de brief zei bijna niets; de gemeente vroeg om wat er ontbreekt (R-097; V-I39). */
export const bijstandsaanvraagOpPapier: Bijstandsaanvraag = {
  ...bijstandsaanvraagDieWacht,
  weg: 'post',
  leefvorm: null,
  inkomensmaand: null,
  maandinkomen: null,
  getoondeGrens: null,
  rekeningnummer: null,
  instemmingPortaal: false,
  kanNogInstemmen: true,
  documenten: [aanvraagOpPapier],
  aanvulling: {
    uiterlijk: verzoek.uiterlijk,
    stukken: (['bewijs van inkomen', 'opgave woonsituatie', 'opgave vermogen', 'opgave rekeningnummer'] as const).map(
      (soort) => stuk(soort, null),
    ),
  },
};

/** Beide stukken zijn binnen, het laatste op 22 februari: de zeven dagen komen bij de termijn. */
export const bijstandsaanvraagAangevuld: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  beslissing: beslissingOver(
    datumVanOntvangst,
    {
      verzoek,
      ontvangen: [
        {
          soort: 'besluit van de Raad',
          ontvangenOp: kalenderdatum('2027-02-18'),
          vastgelegdOp: '2027-02-18T09:30:00.000Z',
        },
        {
          soort: 'bewijs van inkomen',
          ontvangenOp: kalenderdatum('2027-02-22'),
          vastgelegdOp: bewijsVanInkomen.toegevoegdOp,
        },
      ],
    },
    kalenderdatum('2027-02-23'),
  ),
  documenten: [{ ...besluitVanDeRaad, toegevoegdOp: '2027-02-18T09:30:00.000Z' }, bewijsVanInkomen],
  aanvulling: {
    uiterlijk: verzoek.uiterlijk,
    stukken: [stuk('besluit van de Raad', '2027-02-18'), stuk('bewijs van inkomen', '2027-02-22')],
  },
};

/** Het besluit staat in het portaal, met de berekening (R-068; V-I3). */
export const bijstandsaanvraagMetBesluit: Bijstandsaanvraag = {
  ...bijstandsaanvraagMetBesluitVanDeRaad,
  beslotenOp: bijstandToegekend.bekendgemaaktOp,
  stukkenNaBesluit: ['besluit van de Raad', 'bewijs van teruggave'],
  besluiten: [bijstandToegekend],
};

/** Na de toekenning stuurde de inwoner een bewijs van een teruggave (V-I34). */
export const bijstandsaanvraagMetNakomendStuk: Bijstandsaanvraag = {
  ...bijstandsaanvraagMetBesluit,
  documenten: [...bijstandsaanvraagMetBesluit.documenten, bewijsVanTeruggave],
};

/** Afgewezen, en per post verstuurd. */
export const bijstandsaanvraagAfgewezenPerPost: Bijstandsaanvraag = {
  ...bijstandsaanvraag,
  instemmingPortaal: false,
  beslotenOp: bijstandAfgewezen.bekendgemaaktOp,
  stukkenNaBesluit: [],
  besluiten: [bijstandAfgewezen],
};

/** Daarna verbeterde de gemeente de dag van verzending (V-I33). */
export const bijstandsaanvraagDagVerbeterd: Bijstandsaanvraag = {
  ...bijstandsaanvraagAfgewezenPerPost,
  beslotenOp: bijstandDagVerbeterd.bekendgemaaktOp,
  besluiten: [bijstandDagVerbeterd],
};
