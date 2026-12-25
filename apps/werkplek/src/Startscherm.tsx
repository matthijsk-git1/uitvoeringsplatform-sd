import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { type Gemeente, haalGemeenten } from './bff/gemeenten';
import { inloggenBij, type Zaakdoel } from './zaakdoel';

/** Wat de BFF na het inloggen in `?inloggen=` meegeeft (ADR-0018, ADR-0026). */
export type Inlogmelding = 'mislukt' | 'geweigerd' | null;

/** Kies je gemeente; de keuze bepaalt alleen bij welke realm je inlogt (ADR-0018). */
export function Startscherm({
  inlogmelding,
  opEenAdres = false,
  zaakdoel,
}: {
  inlogmelding: Inlogmelding;
  /** Iemand opende het adres van een scherm. */
  opEenAdres?: boolean;
  /** Is dat een scherm over één zaak, dan komt hij daar na het inloggen terug (ADR-0018, aanvulling 2026-12-25). */
  zaakdoel?: Zaakdoel | undefined;
}) {
  const [gemeenten, zetGemeenten] = useState<Gemeente[] | undefined>();
  const [fout, zetFout] = useState(false);

  useEffect(() => {
    haalGemeenten().then(zetGemeenten, () => zetFout(true));
  }, []);

  return (
    <>
      <Schermkop titel="Inloggen">Werkplek Wmo</Schermkop>
      <Paragraph>Proof of concept. Alleen synthetische gegevens.</Paragraph>
      {opEenAdres && (
        <Mededeling soort="info">
          <p>
            Je bent niet ingelogd, of je sessie is verlopen. Log eerst in.{' '}
            {zaakdoel ? 'Na het inloggen kom je terug bij deze zaak.' : 'Open daarna deze link opnieuw.'}
          </p>
        </Mededeling>
      )}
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
                <Link href={inloggenBij(g.id, zaakdoel)}>Inloggen bij {g.naam}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
