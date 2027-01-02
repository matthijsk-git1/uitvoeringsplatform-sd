import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Einde } from './bff';
import { datum } from './opmaak';

// De bevestiging dat de gemeente de melding of aanvraag doorstuurde (R-091 van wmo-aanvraag, R-095 van jeugd) of de zaak sloot (R-092, R-096): wat,
// wanneer en waarom. De reden bij doorsturen schreef de consulent; React toont hem als tekst, nooit als HTML. De andere zinnen komen uit de API.

export function Eindebevestiging({
  inhoud,
  betreft,
  gegevens,
}: {
  inhoud: Einde;
  /** Wat de gemeente doorstuurde. */
  betreft: 'melding' | 'aanvraag';
  /** Waar het over gaat, als naam en waarde. */
  gegevens: readonly (readonly [string, string])[];
}) {
  const wanneer: typeof gegevens =
    'naar' in inhoud
      ? [
          ['Doorgestuurd naar', inhoud.naar],
          ['Doorgestuurd op', datum(inhoud.doorgestuurdOp)],
        ]
      : [['Gesloten op', datum(inhoud.geslotenOp)]];
  return (
    <>
      <Paragraph>
        {'naar' in inhoud
          ? `Wij hebben uw ${betreft} doorgestuurd. Die hoort bij een andere gemeente of instantie.`
          : 'Wij hebben uw zaak gesloten, zonder besluit.'}
      </Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        {[...gegevens, ...wanneer].map(([naam, waarde]) => (
          <Gegeven key={naam} naam={naam} waarde={waarde} />
        ))}
      </dl>
      <Kaart titel="Waarom?">
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{inhoud.reden}</Paragraph>
      </Kaart>
      <Kaart titel="Wat gebeurt er nu?">
        <Paragraph>{inhoud.gevolg}</Paragraph>
        <Paragraph>{inhoud.daarna}</Paragraph>
      </Kaart>
    </>
  );
}

const Gegeven = ({ naam, waarde }: { naam: string; waarde: string }) => (
  <>
    <dt>{naam}</dt>
    <dd>{waarde}</dd>
  </>
);
