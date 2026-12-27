import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Fragment } from 'react';
import type { Bijstandsbesluittekst } from './bff';
import { datum } from './opmaak';

// Een besluit over bijzondere bijstand zoals het is bekendgemaakt (R-068 van inkomen): een momentopname, in het bericht en bij de aanvraag. Elke zin
// en elk bedrag komt uit de API. De motivering is tekst van de consulent; React toont haar als tekst, nooit als HTML.

export function Bijstandsbesluit({ besluit }: { besluit: Bijstandsbesluittekst }) {
  return (
    <>
      <Paragraph>{besluit.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Datum van het besluit</dt>
        <dd>{datum(besluit.dagtekening)}</dd>
        <dt>Kenmerk</dt>
        <dd>{besluit.kenmerk}</dd>
      </dl>
      <Kaart titel="Waarom dit besluit">
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{besluit.motivering}</Paragraph>
        {besluit.afwijking !== null && (
          <Paragraph className="uitvoeringsplatform-vrije-tekst">
            De gemeente wijkt voor u af van haar eigen regels. {besluit.afwijking}
          </Paragraph>
        )}
        <Paragraph>Dit besluit is genomen op grond van: {besluit.wettelijkVoorschrift}.</Paragraph>
      </Kaart>
      {besluit.berekening.length > 0 && (
        <Kaart titel="Zo heeft de gemeente gerekend">
          <dl className="uitvoeringsplatform-gegevens">
            {besluit.berekening.map(({ stap, uitkomst }) => (
              <Fragment key={stap}>
                <dt>{stap}</dt>
                <dd>{uitkomst}</dd>
              </Fragment>
            ))}
          </dl>
        </Kaart>
      )}
      {besluit.uitleg.length > 0 && (
        <Kaart titel="Wat gebeurt er nu?">
          {besluit.uitleg.map((alinea) => (
            <Paragraph key={alinea}>{alinea}</Paragraph>
          ))}
        </Kaart>
      )}
      <Kaart titel="Bent u het niet eens met dit besluit?">
        <Paragraph>{besluit.rechtsmiddelen}</Paragraph>
        <Paragraph>Bezwaar maken kan tot en met {datum(besluit.bezwaarTot)}.</Paragraph>
      </Kaart>
      <Paragraph>
        Dit besluit is genomen {besluit.namens} ({besluit.mandaatbesluit}).
      </Paragraph>
    </>
  );
}
