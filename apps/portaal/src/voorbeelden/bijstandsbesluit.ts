import { maakBekend } from '../../../api/src/inkomen/domain/bekendmaking';
import { type Bijstandsberekening, berekenAanvraag } from '../../../api/src/inkomen/domain/bijstandsberekening';
import { centen } from '../../../api/src/inkomen/domain/centen';
import { type Eerstekern, GEEN_KEUZES, schrijfBesluit } from '../../../api/src/inkomen/domain/inkomensbesluit';
import type { Parameternaam } from '../../../api/src/inkomen/domain/parameters';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
import { type Bijstandsaanvraag, bijstandsaanvraagSchema } from '../bff';
import { bijstandAangevraagd } from './bijstand-aangevraagd';

// Een bekendgemaakt besluit over bijzondere bijstand (R-068 van inkomen), met de tekst en de berekening uit de rekenregels en het sjabloon van de API.
// Het beleid van Vlietdorp is verzonnen. Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

type Besluit = Bijstandsaanvraag['besluiten'][number];
export const schema = bijstandsaanvraagSchema.shape.besluiten.element;

const AANGEVRAAGD_OP = kalenderdatum(bijstandAangevraagd.ontvangstbevestiging.datumVanOntvangst);
const BESLOTEN_OP = kalenderdatum('2027-02-22');

// De landelijke bedragen (B-076) en het verzonnen beleid van Vlietdorp, voor de eerste helft van 2027.
const BEDRAGEN = Object.entries({
  'norm alleenstaande': 144_805,
  'vermogensgrens alleenstaande': 826_500,
  drempelbedrag: 18_100,
  'vrijgesteld percentage': 12_000,
  draagkrachtpercentage: 5_000,
  draagkrachtperiode: 12,
  'drempelbedrag toepassen': 0,
} satisfies Partial<Record<Parameternaam, number>>).map(([naam, waarde]) => ({
  id: `rij-${naam}`,
  naam: naam as Parameternaam,
  waarde,
  geldtVan: kalenderdatum('2027-01-01'),
  geldtTotEnMet: kalenderdatum('2027-06-30'),
  bron: 'synthetisch',
  vervalt: false,
  geregistreerdOp: new Date('2026-12-20T09:00:00Z'),
}));

/** V-I3: een eigen bijdrage van € 424,00 en een inkomen waaruit de inwoner een deel zelf betaalt. */
function berekening(): Bijstandsberekening {
  const poging = berekenAanvraag(
    {
      noodzakelijkeKosten: centen(42_400),
      maandinkomen: centen(180_000),
      vermogen: { bovenDeGrens: false, getoondeGrens: centen(826_500) },
      andereKosten: [],
      eerdereKosten: null,
      verlaging: null,
    },
    AANGEVRAAGD_OP,
    BEDRAGEN,
  );
  if (poging.soort !== 'berekend') throw new Error(`Voorbeeld niet te berekenen: ${poging.soort}`);
  return poging.berekening;
}

function besluit(kern: Eerstekern, gerekend: Bijstandsberekening | null, motivering: string): Besluit {
  const ondertekening = { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit Inkomen 2027 (synthetisch)' };
  const tekst = schrijfBesluit({
    gemeente: 'Vlietdorp',
    aanvraagdatum: AANGEVRAAGD_OP,
    kern,
    keuzes: { ...GEEN_KEUZES, motivering },
    berekening: gerekend,
    kanNietBehandelen: null,
    ondertekening,
  });
  const { afwijking, uitleg, wettelijkVoorschrift, rechtsmiddelen, namens } = tekst;
  if (namens === null) throw new Error('Voorbeeld zonder ondertekening');
  return {
    volgnummer: 1,
    kenmerk: 'B-2027-000012',
    dagtekening: BESLOTEN_OP,
    besluit: tekst.besluit,
    motivering,
    afwijking,
    berekening: [...tekst.berekening],
    uitleg: [...uitleg],
    wettelijkVoorschrift,
    rechtsmiddelen,
    namens,
    mandaatbesluit: ondertekening.mandaatbesluit,
    ...maakBekend('portaal', BESLOTEN_OP),
    eerder: [],
  };
}

const gerekend = berekening();
export const bijstandToegekend: Besluit = besluit(
  { soort: 'toekenning', bedrag: gerekend.bijstand },
  gerekend,
  'Synthetische motivering: u heeft een advocaat met een toevoeging, en de Raad voor Rechtsbijstand stelde uw eigen bijdrage vast.',
);

/** Afgewezen zonder berekening, en per post verstuurd: de inwoner koos niet voor het portaal. */
export const bijstandAfgewezen: Besluit = {
  ...besluit(
    { soort: 'afwijzing', grond: 'kosten' },
    null,
    'Synthetische motivering: de Raad voor Rechtsbijstand legde u geen eigen bijdrage op.',
  ),
  ...maakBekend('post', kalenderdatum('2027-02-24')),
};

/** V-I33: de gemeente verbeterde de dag van verzending. */
export const bijstandDagVerbeterd: Besluit = {
  ...bijstandAfgewezen,
  ...maakBekend('post', BESLOTEN_OP),
  eerder: [{ bekendgemaaktOp: '2027-02-24', bezwaarTot: '2027-04-07', verbeterdOp: '2027-03-01' }],
};
