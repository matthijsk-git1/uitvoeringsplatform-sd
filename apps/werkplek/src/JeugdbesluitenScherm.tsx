import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { haalJeugdbesluiten, type Jeugdbesluiten } from './bff/jeugdbesluit';
import { datum, datumOfOnbekend } from './opmaak';
import './overzicht.css';
import './werkvoorraad.css';

// De besluiten van Jeugd die op vaststellen wachten (R-043 van jeugd), voor de jeugdbesluitvormer. Vaste velden zonder naam van
// het kind; één auditregel per aanvraag. Los van de besluiten van de Wmo.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij' },
  { kop: 'Voorziening' },
  { kop: 'Ontvangen op' },
  { kop: 'Besluit uiterlijk' },
] as const;

export function JeugdbesluitenScherm() {
  const [stand, zetStand] = useState<Jeugdbesluiten | 'fout'>();

  useEffect(() => {
    let actief = true;
    haalJeugdbesluiten().then(
      (lijst) => actief && zetStand(lijst),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, []);

  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht werkvoorraad">
      <div className="werkvoorraad__titel">
        <Heading level={1}>Besluiten Jeugd</Heading>
      </div>
      {stand === undefined && <p role="status">Besluiten ophalen…</p>}
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De besluiten konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand !== undefined && stand !== 'fout' && (
        <Kaart variant="overzicht" titel="Wacht op vaststellen">
          {stand.length === 0 ? (
            <Paragraph>Er wacht geen besluit op vaststellen.</Paragraph>
          ) : (
            <>
              <p className="werkvoorraad__volgorde">Op volgorde van de uiterste datum van het besluit.</p>
              <Tabel
                variant="overzicht"
                bijschrift="Besluiten Jeugd die op vaststellen wachten, op volgorde van de uiterste datum van het besluit"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={stand.map((b) => ({
                  sleutel: b.id,
                  cellen: [
                    <Link key="id" href={`/jeugd/besluiten/${encodeURIComponent(b.id)}`}>
                      {b.id}
                    </Link>,
                    b.voorziening,
                    <time key="ontvangen" dateTime={b.datumVanOntvangst}>
                      {datum(b.datumVanOntvangst)}
                    </time>,
                    datumOfOnbekend(b.beslissing.einddatum),
                  ],
                }))}
              />
            </>
          )}
        </Kaart>
      )}
    </div>
  );
}
