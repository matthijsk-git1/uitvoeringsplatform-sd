import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Aanvulvraag as Vraag } from './bff';
import { datum } from './opmaak';

/**
 * De gemeente vraagt om wat er nog ontbreekt bij de aanvraag (R-090 van wmo-aanvraag, R-094 van jeugd). Wat er ontbreekt, schreef de consulent; React toont
 * het als tekst, nooit als HTML.
 */
export function Aanvulvraag({ vraag, waarvoor }: { vraag: Vraag; waarvoor: string }) {
  return (
    <>
      <Paragraph>
        Het gaat om uw aanvraag van {datum(vraag.aanvraagdatum)} voor {waarvoor}.
      </Paragraph>
      <Kaart titel="Wat ontbreekt er nog?">
        <Paragraph>{vraag.aanleiding}</Paragraph>
        <ul>
          {vraag.stukken.map((stuk) => (
            <li key={stuk}>{stuk}</li>
          ))}
        </ul>
      </Kaart>
      <Kaart titel="Hoe geeft u het door?">
        <Paragraph>{vraag.hoe}</Paragraph>
      </Kaart>
      <Kaart titel="Wat gebeurt er met uw aanvraag?">
        <Paragraph>{vraag.termijn}</Paragraph>
        <Paragraph>{vraag.gevolg}</Paragraph>
      </Kaart>
    </>
  );
}
