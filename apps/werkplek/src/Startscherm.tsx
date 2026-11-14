import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useState } from 'react';
import { type Gemeente, haalGemeenten } from './bff/gemeenten';

/** Wat de BFF na het inloggen in `?inloggen=` meegeeft (ADR-0018, ADR-0026). */
export type Inlogmelding = 'mislukt' | 'geweigerd' | null;

/** Kies je gemeente; de keuze bepaalt alleen bij welke realm je inlogt (ADR-0018). */
export function Startscherm({ inlogmelding }: { inlogmelding: Inlogmelding }) {
  const [gemeenten, zetGemeenten] = useState<Gemeente[] | undefined>();
  const [fout, zetFout] = useState(false);

  useEffect(() => {
    haalGemeenten().then(zetGemeenten, () => zetFout(true));
  }, []);

  return (
    <>
      <Heading level={1}>Werkplek Wmo</Heading>
      <Paragraph>Proof of concept. Alleen synthetische gegevens.</Paragraph>
      <div role="status">
        {inlogmelding === 'mislukt' && <Paragraph>Inloggen is niet gelukt. Probeer het opnieuw.</Paragraph>}
        {inlogmelding === 'geweigerd' && (
          <Paragraph>Met dit account kun je niet inloggen in de werkplek. De werkplek is voor medewerkers.</Paragraph>
        )}
      </div>
      {fout && <Paragraph role="alert">De gemeenten konden niet worden opgehaald.</Paragraph>}
      {gemeenten && (
        <nav aria-label="Gemeente kiezen">
          <Heading level={2}>Kies je gemeente</Heading>
          <ul className="uitvoeringsplatform-lijst">
            {gemeenten.map((g) => (
              <li key={g.id}>
                <Link href={`/auth/inloggen/${encodeURIComponent(g.id)}`}>Inloggen bij {g.naam}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
