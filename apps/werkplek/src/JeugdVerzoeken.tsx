import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { haalJeugdverzoeken, type Jeugdverzoeken as Verzoeken } from './bff/jeugdverwijzing';
import { dagVan } from './documentweergave';

// Verzoeken van een aanbieder waar geen zaak van kwam (R-110 van jeugd), onder de teamwerkvoorraad van Jeugd: `GET /api/jeugd/verzoeken-zonder-zaak`. Ze
// horen bij geen team, en er staat niets in over het kind. Zijn ze er niet, dan staat de kaart er niet.

const KOLOMMEN = [
  { kop: 'Ontvangen op', smal: 'vrij' },
  { kop: 'Aanbieder', smal: 'vrij', heel: true },
  { kop: 'Referentie van de aanbieder' },
  { kop: 'Waarom er geen zaak is' },
] as const;

const REDEN: Record<Verzoeken[number]['reden'], string> = {
  'kind onbekend': 'De BRP kent het kind niet.',
  'geen jeugdteam': 'Er is geen Jeugdteam waar nieuwe aanvragen binnenkomen.',
};

export function JeugdVerzoeken() {
  const [stand, zetStand] = useState<Verzoeken | 'fout'>();

  useEffect(() => {
    let actief = true;
    haalJeugdverzoeken().then(
      (lijst) => actief && zetStand(lijst),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, []);

  if (stand === 'fout') {
    return (
      <Mededeling soort="fout" rol="alert">
        De verzoeken van aanbieders zonder zaak konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te
        proberen.
      </Mededeling>
    );
  }
  if (stand === undefined || stand.length === 0) return null;
  return (
    <Kaart variant="overzicht" titel="Verzoeken zonder zaak">
      <Paragraph>
        Een aanbieder vroeg om hulp na een verwijzing, en het systeem kon er geen zaak van maken. Neem contact op met de
        aanbieder: hij kreeg alleen een ontvangstbericht. Een verzoek staat hier acht weken.
      </Paragraph>
      <Tabel
        variant="overzicht"
        bijschrift="Verzoeken van aanbieders waar geen zaak van kwam, het nieuwste eerst"
        bijschriftVerborgen
        kolommen={KOLOMMEN}
        rijen={stand.map((v) => ({
          sleutel: `${v.aanbieder} ${v.ontvangenOp} ${v.referentie}`,
          cellen: [
            <time key="op" dateTime={v.ontvangenOp}>
              {dagVan(v.ontvangenOp)}
            </time>,
            v.aanbieder,
            v.referentie,
            REDEN[v.reden],
          ],
        }))}
      />
    </Kaart>
  );
}
