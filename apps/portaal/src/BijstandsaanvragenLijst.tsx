import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { type EigenBijstandsaanvraag, haalBijstandsformulier, haalEigenBijstandsaanvragen } from './bff';
import { beslissingUiterlijk } from './BijstandsaanvraagScherm';
import { datum } from './opmaak';

// Het deel "Bijzondere bijstand" op Mijn zaken (R-060 van inkomen). Een eigen verzoek naast de andere domeinen: valt het ene uit, dan blijft het andere
// staan. Kan aanvragen in deze gemeente niet en vroeg de inwoner nog niets aan, dan staat het deel er niet.

type Stand =
  | { soort: 'laden' }
  | { soort: 'geladen'; aanvragen: EigenBijstandsaanvraag[]; kanAanvragen: boolean }
  | { soort: 'fout' };

export function BijstandsaanvragenLijst() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    Promise.all([haalEigenBijstandsaanvragen(), haalBijstandsformulier()]).then(
      ([aanvragen, formulier]) => zetStand({ soort: 'geladen', aanvragen, kanAanvragen: formulier !== null }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  if (stand.soort === 'laden') return null;
  if (stand.soort === 'geladen' && stand.aanvragen.length === 0 && !stand.kanAanvragen) return null;
  return (
    <section aria-labelledby="bijstand">
      <Heading level={2} id="bijstand">
        Bijzondere bijstand
      </Heading>
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw aanvragen voor bijzondere bijstand konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && stand.kanAanvragen && (
        <Paragraph>
          <Link href="/bijstand/aanvragen">Bijzondere bijstand aanvragen</Link>
        </Paragraph>
      )}
      {stand.soort === 'geladen' && stand.aanvragen.length > 0 && (
        <ul className="uitvoeringsplatform-kaarten" aria-label="Uw aanvragen voor bijzondere bijstand">
          {stand.aanvragen.map((a) => (
            <li key={a.id}>
              <Heading level={3}>
                <Link href={`/bijstand/aanvragen/${encodeURIComponent(a.id)}`}>
                  Aanvraag van {datum(a.datumVanOntvangst)}
                </Link>
              </Heading>
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Zaaknummer</dt>
                <dd>{a.zaaknummer}</dd>
                <dt>{a.beslotenOp === null ? 'Beslissing uiterlijk op' : 'Besluit bekendgemaakt op'}</dt>
                <dd>{a.beslotenOp === null ? beslissingUiterlijk(a.beslissing) : datum(a.beslotenOp)}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
