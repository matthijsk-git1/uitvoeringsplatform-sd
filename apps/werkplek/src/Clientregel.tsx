import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import type { Cliënt } from './bff/client';
import { datum } from './opmaak';

/** Van wie de zaak is, onder de kop van elk scherm bij één Wmo-zaak (R-052 van wmo-melding). Nooit in het tabblad (R-051). */
export function Cliëntregel({ cliënt: { naam, geboortedatum } }: { cliënt: Cliënt }) {
  const geboren = geboortedatum === null ? 'geboortedatum onbekend' : `geboren op ${datum(geboortedatum)}`;
  return <Paragraph>{`Cliënt: ${naam ?? 'naam onbekend'}, ${geboren}`}</Paragraph>;
}
