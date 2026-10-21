import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useState } from 'react';
import { type Gemeente, haalGemeenten } from './bff';

/** Wat de BFF na het inloggen in `?inloggen=` meegeeft (ADR-0018, ADR-0026). */
export type Inlogmelding = 'mislukt' | 'geweigerd' | null;

/** Kies uw gemeente en log in met de gesimuleerde DigiD (ADR-0025); de keuze bepaalt alleen de realm. */
export function Startscherm({ inlogmelding }: { inlogmelding: Inlogmelding }) {
  const [gemeenten, zetGemeenten] = useState<Gemeente[] | undefined>();
  const [fout, zetFout] = useState(false);

  useEffect(() => {
    haalGemeenten().then(zetGemeenten, () => zetFout(true));
  }, []);

  return (
    <>
      <Heading level={1}>Mijn Wmo</Heading>
      <Paragraph>
        Hier meldt u zich voor ondersteuning en volgt u uw melding. Proof of concept: inloggen gaat met een gesimuleerde
        DigiD, met alleen synthetische gegevens.
      </Paragraph>
      <div role="status">
        {inlogmelding === 'mislukt' && <Paragraph>Inloggen is niet gelukt. Probeer het opnieuw.</Paragraph>}
        {inlogmelding === 'geweigerd' && (
          <Paragraph>Met dit account kunt u niet inloggen in het portaal. Het portaal is voor inwoners.</Paragraph>
        )}
      </div>
      {fout && <Paragraph role="alert">De gemeenten konden niet worden opgehaald.</Paragraph>}
      {gemeenten && (
        <nav aria-label="Gemeente kiezen">
          <Heading level={2}>Kies uw gemeente</Heading>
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
