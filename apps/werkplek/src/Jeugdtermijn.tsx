import type { Jeugdwerkvoorraad } from './bff/jeugd';
import { datum } from './opmaak';
import { TermijnBadge } from './Termijn';

// De beslistermijn van een aanvraag voor jeugdhulp in een lijst (R-038 van jeugd), met dezelfde badge als bij de Wmo.
// De status en de dagen komen uit de API.

type MetTermijn = Pick<Jeugdwerkvoorraad[number], 'datumVanOntvangst' | 'beslissing' | 'termijn'>;

/** De cel Termijn. Is er geen einddatum te berekenen, dan zegt de uitleg waarom, ook als de uitleg verder uit staat. */
export function Jeugdtermijn({
  aanvraag: { datumVanOntvangst, beslissing, termijn },
  loopt,
  metUitleg,
}: {
  aanvraag: MetTermijn;
  /** Of er nog een termijn loopt: niet na het bekendmaken en niet na het sluiten van het dossier. */
  loopt: boolean;
  metUitleg: boolean;
}) {
  return (
    <>
      {termijn ? (
        <TermijnBadge melding={{ termijnstatus: termijn.status, resterendeDagen: termijn.resterendeDagen }} />
      ) : (
        !loopt && 'geen lopende termijn'
      )}
      {(metUitleg || (!termijn && loopt)) && (
        <p className="uitvoeringsplatform-uitleg">
          Ontvangen op <time dateTime={datumVanOntvangst}>{datum(datumVanOntvangst)}</time>.{' '}
          {loopt && beslissing.uitleg}
        </p>
      )}
    </>
  );
}

/** De cel Besluit uiterlijk. */
export function BesluitUiterlijk({ beslissing: { einddatum } }: Pick<MetTermijn, 'beslissing'>) {
  return einddatum === null ? 'onbekend' : <time dateTime={einddatum}>{datum(einddatum)}</time>;
}
