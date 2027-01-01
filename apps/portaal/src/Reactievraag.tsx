import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Reactievraag as Vraag } from './bff';
import { datum } from './opmaak';

/**
 * De gemeente vraagt om te reageren voordat zij afwijst (R-089 van wmo-aanvraag, R-094 van jeugd). Wat er afwijkt, schreef de consulent; React toont het als
 * tekst, nooit als HTML.
 */
export function Reactievraag({ vraag, waarvoor }: { vraag: Vraag; waarvoor: string }) {
  return (
    <>
      <Paragraph>
        Het gaat om uw aanvraag van {datum(vraag.aanvraagdatum)} voor {waarvoor}.
      </Paragraph>
      <Paragraph>{vraag.aanleiding}</Paragraph>
      <Kaart titel="Welke gegevens zijn anders?">
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{vraag.afwijking}</Paragraph>
      </Kaart>
      <Kaart titel="Hoe kunt u reageren?">
        <Paragraph>{vraag.hoe}</Paragraph>
        <Paragraph>{vraag.gevolg}</Paragraph>
      </Kaart>
    </>
  );
}
