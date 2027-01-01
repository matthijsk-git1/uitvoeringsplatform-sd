import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Doorstuurbevestiging, Sluitbevestiging } from './bff';
import { datum } from './opmaak';

// De bevestiging dat de gemeente de melding of aanvraag doorstuurde (R-091 van wmo-aanvraag) of de zaak sloot (R-092): wat, wanneer en waarom. De
// reden bij doorsturen schreef de consulent; React toont hem als tekst, nooit als HTML. De andere zinnen komen uit de API.

export function Eindebevestiging({ inhoud }: { inhoud: Doorstuurbevestiging | Sluitbevestiging }) {
  const doorgestuurd = 'naar' in inhoud;
  return (
    <>
      <Paragraph>
        {doorgestuurd
          ? `Wij hebben uw ${inhoud.betreft} doorgestuurd. Die hoort bij een andere gemeente of instantie.`
          : 'Wij hebben uw zaak gesloten, zonder besluit.'}
      </Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>{inhoud.betreft === 'melding' ? 'Uw melding van' : 'Uw aanvraag van'}</dt>
        <dd>{datum(inhoud.ontvangenOp)}</dd>
        {doorgestuurd ? (
          <>
            <dt>Doorgestuurd naar</dt>
            <dd>{inhoud.naar}</dd>
            <dt>Doorgestuurd op</dt>
            <dd>{datum(inhoud.doorgestuurdOp)}</dd>
          </>
        ) : (
          <>
            <dt>Gesloten op</dt>
            <dd>{datum(inhoud.geslotenOp)}</dd>
          </>
        )}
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
