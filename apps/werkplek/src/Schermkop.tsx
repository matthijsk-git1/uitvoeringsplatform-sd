import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { type ReactNode, useEffect } from 'react';

// De kop van een scherm, en meteen de naam van het tabblad (R-051 van wmo-melding; WCAG 2.4.2). Wie vijf zaken openzet, ziet zo welk
// tabblad welke zaak is: het zaaknummer staat vooraan, want van een smal tabblad blijft alleen het begin over. Er komt nooit een naam in:
// het tabblad en de geschiedenis van de browser zijn ook te lezen voor wie langsloopt.

export function Schermkop({
  titel,
  bij,
  zaaknummer,
  children,
  ...kop
}: {
  /** Hoe het scherm heet, zonder naam van een persoon. */
  titel: string;
  /** Op een scherm bij een zaak: de woorden voor het nummer, zoals "bij melding". */
  bij?: string;
  /** Het nummer van de zaak, of undefined zolang het er niet is. */
  zaaknummer?: string | undefined;
  /** Een andere tekst in de kop dan in het tabblad. */
  children?: ReactNode;
  id?: string;
  tabIndex?: number;
}) {
  const tabblad = [zaaknummer, titel, 'Werkplek'].filter((deel) => deel !== undefined).join(' · ');
  useEffect(() => {
    document.title = tabblad;
  }, [tabblad]);
  const metNummer = [titel, bij, zaaknummer].filter((deel) => deel !== undefined).join(' ');
  return (
    <Heading level={1} {...kop}>
      {children ?? (zaaknummer === undefined ? titel : metNummer)}
    </Heading>
  );
}
