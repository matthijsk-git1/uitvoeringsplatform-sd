import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { type EigenMelding, haalEigenMeldingen } from './bff';
import { BijstandsaanvragenLijst } from './BijstandsaanvragenLijst';
import { JeugdaanvragenLijst } from './JeugdaanvragenLijst';
import { datum, datumOfOnbekend } from './opmaak';
import { Schermkop } from './Schermkop';

// P3 Mijn zaak, eenvoudige vorm (ADR-0026): de meldingen waarin u cliënt bent, met status en de
// uiterste datum van het onderzoek (R-001). Nog zonder de naam van de consulent ([Q] P8).

type Stand = { soort: 'laden' } | { soort: 'geladen'; meldingen: EigenMelding[] } | { soort: 'fout' };

export function MijnZakenScherm() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalEigenMeldingen().then(
      (meldingen) => zetStand({ soort: 'geladen', meldingen }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  return (
    <>
      <Schermkop titel="Mijn zaken" />
      <Paragraph>
        <Link href="/melden">Een nieuwe melding doen</Link>
      </Paragraph>
      <Paragraph>
        <Link href="/berichten">Berichten van de gemeente</Link>
      </Paragraph>
      <Paragraph>
        <Link href="/raadplegingen">Wie zag mijn gegevens</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw zaken konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && stand.meldingen.length === 0 && <Paragraph>U heeft nog geen meldingen.</Paragraph>}
      {stand.soort === 'geladen' && stand.meldingen.length > 0 && (
        <ul className="uitvoeringsplatform-kaarten" aria-label="Uw meldingen">
          {stand.meldingen.map((m) => (
            <li key={m.id}>
              <Heading level={2}>
                <Link href={`/meldingen/${encodeURIComponent(m.id)}`}>Melding van {datum(m.meldingsdatum)}</Link>
              </Heading>
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Zaaknummer</dt>
                <dd>{m.zaaknummer}</dd>
                <dt>Status</dt>
                <dd>{m.status}</dd>
                {/* Is de zaak klaar of zonder besluit gesloten (R-091 en R-092 van wmo-aanvraag), dan loopt er geen onderzoek meer. */}
                {m.status !== 'afgerond' && m.status !== 'gesloten' && (
                  <>
                    <dt>Onderzoek uiterlijk klaar op</dt>
                    <dd>{datumOfOnbekend(m.onderzoekstermijn.einddatum)}</dd>
                  </>
                )}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <JeugdaanvragenLijst />
      <BijstandsaanvragenLijst />
    </>
  );
}
