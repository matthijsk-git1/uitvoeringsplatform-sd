import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Fragment } from 'react';
import type { Bijstandsbesluittekst } from './bff/bijstandsbesluit';
import { datum } from './opmaak';
import './besluitbrief.css';

// Het besluit over bijzondere bijstand zoals de inwoner het leest (R-068 van inkomen). Elke zin en elk bedrag komt uit de API; de motivering en de reden
// van een afwijking zijn tekst van de consulent, en React toont ze als tekst. Alleen een vastgestelde brief heeft een kenmerk en een dagtekening, en
// alleen die is af te drukken.

export function Bijstandsbrief({
  tekst,
  aan,
  zaaknummer,
  kopId = 'bijstandsbrief-kop',
  terNaslag = false,
}: {
  tekst: Bijstandsbesluittekst;
  aan: string;
  zaaknummer: string;
  /** Staan er meer brieven op het scherm, dan heeft elke haar eigen kop. */
  kopId?: string;
  /** Er staat een andere brief klaar om af te drukken; deze komt dan niet op papier. */
  terNaslag?: boolean;
}) {
  const vastgesteld = 'kenmerk' in tekst;
  const soort = terNaslag ? 'besluitbrief-ter-naslag' : 'besluitbrief';
  return (
    <article className={vastgesteld ? soort : 'bijstand__concept'} aria-labelledby={kopId}>
      <Heading level={3} id={kopId}>
        Besluit over uw bijzondere bijstand
      </Heading>
      <Paragraph>
        Aan: {aan}
        <br />
        {vastgesteld && (
          <>
            Dagtekening: {datum(tekst.dagtekening)}
            <br />
            Kenmerk: {tekst.kenmerk}
            <br />
          </>
        )}
        Zaaknummer: {zaaknummer}
      </Paragraph>
      <Paragraph>{tekst.besluit}</Paragraph>
      <Heading level={4}>Waarom dit besluit</Heading>
      <Paragraph className="uitvoeringsplatform-vrije-tekst">
        {tekst.motivering === '' ? 'Hier komt je motivering.' : tekst.motivering}
      </Paragraph>
      {tekst.afwijking !== null && (
        <Paragraph className="uitvoeringsplatform-vrije-tekst">
          De gemeente wijkt voor u af van haar eigen regels. {tekst.afwijking}
        </Paragraph>
      )}
      <Paragraph>Dit besluit is genomen op grond van: {tekst.wettelijkVoorschrift}.</Paragraph>
      {tekst.berekening.length > 0 && (
        <>
          <Heading level={4}>Zo heeft de gemeente gerekend</Heading>
          <dl className="uitvoeringsplatform-gegevens">
            {tekst.berekening.map(({ stap, uitkomst }) => (
              <Fragment key={stap}>
                <dt>{stap}</dt>
                <dd>{uitkomst}</dd>
              </Fragment>
            ))}
          </dl>
        </>
      )}
      {tekst.uitleg.length > 0 && (
        <>
          <Heading level={4}>Wat gebeurt er nu?</Heading>
          {tekst.uitleg.map((alinea) => (
            <Paragraph key={alinea}>{alinea}</Paragraph>
          ))}
        </>
      )}
      <Heading level={4}>Bent u het niet eens met dit besluit?</Heading>
      <Paragraph>{tekst.rechtsmiddelen}</Paragraph>
      {tekst.namens !== null && (
        <Paragraph>
          Dit besluit is genomen {tekst.namens}
          {tekst.mandaatbesluit !== null && ` (${tekst.mandaatbesluit})`}.
        </Paragraph>
      )}
    </article>
  );
}
