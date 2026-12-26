import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { type Gemeente, haalGemeenten } from './bff';
import { Schermkop } from './Schermkop';

/** Wat de BFF na het inloggen in `?inloggen=` meegeeft (ADR-0018, ADR-0026). */
export type Inlogmelding = 'mislukt' | 'geweigerd' | null;

/** Het adres om in te loggen bij een gemeente; met een bericht komt de inwoner daarna bij dat bericht. */
export function inloggenBij(gemeente: string, bericht?: string): string {
  // De BFF neemt alleen een geldig ID aan en bouwt het adres zelf (ADR-0031, aanvulling 2026-12-05, V1; KG12).
  const zoek = bericht === undefined ? '' : `?bericht=${encodeURIComponent(bericht)}`;
  return `/auth/inloggen/${encodeURIComponent(gemeente)}${zoek}`;
}

/**
 * Kies uw gemeente en log in met de gesimuleerde DigiD (ADR-0025); de keuze bepaalt alleen de realm. Opent de
 * inwoner de link uit de kennisgeving (`/berichten/:id`), dan gaat dat bericht mee als doel na het inloggen.
 */
export function Startscherm({
  inlogmelding,
  bericht,
  opEenAdres = false,
}: {
  inlogmelding: Inlogmelding;
  bericht?: string | undefined;
  /** De inwoner opende een andere pagina dan een bericht; daar komt hij na het inloggen niet vanzelf terug (ADR-0026). */
  opEenAdres?: boolean;
}) {
  const [gemeenten, zetGemeenten] = useState<Gemeente[] | undefined>();
  const [fout, zetFout] = useState(false);

  useEffect(() => {
    haalGemeenten().then(zetGemeenten, () => zetFout(true));
  }, []);

  return (
    <>
      <Schermkop titel="Inloggen">Mijn Wmo</Schermkop>
      <Paragraph>
        Hier meldt u zich voor ondersteuning en volgt u uw melding. Proof of concept: inloggen gaat met een gesimuleerde
        DigiD, met alleen synthetische gegevens.
      </Paragraph>
      {opEenAdres && (
        <Mededeling soort="info">
          <p>U bent niet ingelogd, of uw sessie is verlopen. Log eerst in. Open daarna deze link opnieuw.</p>
        </Mededeling>
      )}
      <div role="status">
        {inlogmelding === 'mislukt' && (
          <Mededeling soort="fout">Inloggen is niet gelukt. Probeer het opnieuw.</Mededeling>
        )}
        {inlogmelding === 'geweigerd' && (
          <Mededeling soort="fout">
            Met dit account kunt u niet inloggen in het portaal. Het portaal is voor inwoners.
          </Mededeling>
        )}
      </div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De gemeenten konden niet worden opgehaald.
        </Mededeling>
      )}
      {gemeenten && (
        <nav aria-label="Gemeente kiezen">
          <Heading level={2}>Kies uw gemeente</Heading>
          <ul className="uitvoeringsplatform-lijst">
            {gemeenten.map((g) => (
              <li key={g.id}>
                <Link href={inloggenBij(g.id, bericht)}>Inloggen bij {g.naam}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
