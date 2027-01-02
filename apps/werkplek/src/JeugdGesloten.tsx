import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useState } from 'react';
import { jeugdaanvraagscherm } from './bff/jeugd';
import { type GeslotenJeugdzaken, haalGeslotenJeugdzaken } from './bff/jeugdzaakeinde';
import { useFocusNa } from './focus-na';
import { JEUGD_EINDE } from './JeugdzaakeindeScherm';
import { datum } from './opmaak';
import { sluitredenInWoorden } from './Zaakeindeformulieren';

// Onder de werkvoorraad van de jeugdconsulent: de zaken die de afgelopen zes weken zonder besluit dichtgingen (R-096 van jeugd). Ze staan niet meer in de
// werkvoorraad, en zonder deze lijst is een vergissing niet meer terug te vinden. Pas na een klik, want elke zaak in de lijst is een raadpleging.

const LIJST = 'gesloten-zonder-besluit';
const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Voorziening' },
  { kop: 'Gesloten op' },
  { kop: 'Reden' },
] as const;

export function JeugdGesloten() {
  const [zaken, zetZaken] = useState<GeslotenJeugdzaken | 'fout'>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  async function toon() {
    if (bezig) return;
    zetBezig(true);
    const gehaald = await haalGeslotenJeugdzaken().catch(() => 'fout' as const);
    zetZaken(gehaald);
    zetBezig(false);
    // De knop is dan weg (WCAG 2.4.3).
    if (gehaald !== 'fout') focusNa(LIJST);
  }

  return (
    <Kaart variant="overzicht" titel="Gesloten zonder besluit">
      <Paragraph>
        Sloot je een zaak als dubbel of na een overlijden? Dan vind je haar hier nog zes weken, en kun je haar weer
        openen.
      </Paragraph>
      {zaken === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De gesloten zaken konden niet worden opgehaald. Probeer het opnieuw.
        </Mededeling>
      )}
      {zaken === undefined || zaken === 'fout' ? (
        <Button purpose="secondary" disabled={bezig} onClick={() => void toon()}>
          Gesloten zaken tonen
        </Button>
      ) : (
        <div id={LIJST} tabIndex={-1}>
          {zaken.length === 0 ? (
            <Paragraph>Er zijn geen zaken van jou die de afgelopen zes weken zonder besluit zijn gesloten.</Paragraph>
          ) : (
            <Tabel
              variant="overzicht"
              bijschrift="Zaken die zonder besluit zijn gesloten, de laatste bovenaan"
              bijschriftVerborgen
              kolommen={KOLOMMEN}
              rijen={zaken.map((z) => ({
                sleutel: z.id,
                cellen: [
                  <Link key="id" href={`${jeugdaanvraagscherm(z.id)}/einde`}>
                    {z.zaaknummer}
                  </Link>,
                  z.voorziening,
                  datum(z.geslotenOp),
                  sluitredenInWoorden(z.reden, JEUGD_EINDE),
                ],
              }))}
            />
          )}
        </div>
      )}
    </Kaart>
  );
}
