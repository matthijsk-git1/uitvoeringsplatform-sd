import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useState } from 'react';
import { type Bijstandsbesluiten, haalBijstandsbesluiten } from './bff/bijstandsbesluit';
import { datum } from './opmaak';
import { voorstelUiterlijk } from './opmaak-bijstand';
import { Schermkop } from './Schermkop';
import './werkvoorraad.css';

// De besluiten over bijzondere bijstand die op vaststellen wachten (R-068 van inkomen), voor de besluitvormer. Vaste velden zonder naam en zonder bedrag; één
// auditregel per besluit. Los van de besluiten van de Wmo en Jeugd.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Ontvangen op' },
  { kop: 'Besluit uiterlijk' },
] as const;

export function BijstandbesluitenScherm() {
  const [stand, zetStand] = useState<Bijstandsbesluiten | 'fout'>();

  useEffect(() => {
    let actief = true;
    haalBijstandsbesluiten().then(
      (lijst) => actief && zetStand(lijst),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, []);

  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Besluiten bijzondere bijstand" />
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
                bijschrift="Besluiten over bijzondere bijstand die op vaststellen wachten, op volgorde van de uiterste datum van het besluit"
                bijschriftVerborgen
                kolommen={KOLOMMEN}
                rijen={stand.map((b) => ({
                  sleutel: b.id,
                  cellen: [
                    <Link key="id" href={`/bijstand/besluiten/${encodeURIComponent(b.id)}`}>
                      {b.zaaknummer}
                    </Link>,
                    <time key="ontvangen" dateTime={b.datumVanOntvangst}>
                      {datum(b.datumVanOntvangst)}
                    </time>,
                    voorstelUiterlijk(b.beslissing, b.bekendTotEnMet),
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
