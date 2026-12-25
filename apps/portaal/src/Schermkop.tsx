import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { useEffect } from 'react';

// De kop van een scherm, en meteen de naam van het tabblad (R-051 van wmo-melding; WCAG 2.4.2). Er komt nooit een naam van een persoon
// in het tabblad: dat en de geschiedenis van de browser zijn ook te lezen voor wie langsloopt.

export function Schermkop({
  titel,
  zaaknummer,
  children,
}: {
  /** Hoe het scherm heet, zonder naam van een persoon. */
  titel: string;
  /** Het nummer van de zaak, op een scherm van één zaak. */
  zaaknummer?: string;
  /** Een andere tekst in de kop dan in het tabblad. */
  children?: string;
}) {
  const tabblad = [titel, zaaknummer, 'Mijn Wmo'].filter((deel) => deel !== undefined).join(' · ');
  useEffect(() => {
    document.title = tabblad;
  }, [tabblad]);
  return <Heading level={1}>{children ?? titel}</Heading>;
}
