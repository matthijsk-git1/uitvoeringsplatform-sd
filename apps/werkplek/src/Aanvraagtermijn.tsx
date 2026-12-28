import { datum } from './opmaak';
import { TermijnBadge } from './Termijn';

// De beslistermijn van een aanvraag in een lijst van Jeugd (R-038 van jeugd) of bijzondere bijstand (R-061 van inkomen), met dezelfde badge als bij de
// Wmo. De status en de dagen komen uit de API.

/** Wat een lijst van een aanvraag nodig heeft om de termijn te tonen. */
export interface MetTermijn {
  datumVanOntvangst: string;
  beslissing: { einddatum: string | null; uitleg: string };
  /** Null als er nu niets te tellen is. */
  termijn: { status: 'ruim' | 'let op' | 'vandaag' | 'verstreken'; resterendeDagen: number } | null;
}

/** `geen` na het bekendmaken en na het sluiten; `staat stil` zolang de gemeente op stukken wacht. */
export type Termijnstand = 'loopt' | 'staat stil' | 'geen';

/** De waarde in het filter Termijn. Loopt er een termijn zonder dagen, dan is de einddatum niet te berekenen. */
export const termijnkeuze = (termijn: MetTermijn['termijn'], stand: Termijnstand): string =>
  termijn?.status ?? (stand === 'loopt' ? 'onbekend' : stand);

/** De cel Termijn. Is er geen einddatum te berekenen, dan zegt de uitleg waarom, ook als de uitleg verder uit staat. */
export function Aanvraagtermijn({
  aanvraag: { datumVanOntvangst, beslissing, termijn },
  stand,
  metUitleg,
}: {
  aanvraag: MetTermijn;
  stand: Termijnstand;
  metUitleg: boolean;
}) {
  return (
    <>
      {termijn && (
        <TermijnBadge melding={{ termijnstatus: termijn.status, resterendeDagen: termijn.resterendeDagen }} />
      )}
      {stand === 'staat stil' && 'staat stil, wacht op stukken'}
      {stand === 'geen' && 'geen lopende termijn'}
      {(metUitleg || (!termijn && stand === 'loopt')) && (
        <p className="uitvoeringsplatform-uitleg">
          Ontvangen op <time dateTime={datumVanOntvangst}>{datum(datumVanOntvangst)}</time>.{' '}
          {stand !== 'geen' && beslissing.uitleg}
        </p>
      )}
    </>
  );
}

/** De cel Besluit uiterlijk. Zolang de termijn stilstaat, is de laatste dag nog niet bekend. */
export function BesluitUiterlijk({
  beslissing: { einddatum },
  stand,
}: Pick<MetTermijn, 'beslissing'> & { stand: Termijnstand }) {
  if (stand === 'staat stil') return 'nog niet bekend';
  return einddatum === null ? 'onbekend' : <time dateTime={einddatum}>{datum(einddatum)}</time>;
}
