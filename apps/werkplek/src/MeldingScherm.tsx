import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { BffFout } from './bff/basis';
import { haalMelding, type Melding } from './bff/melding';
import { datum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; melding: Melding } | { soort: 'niet gevonden' } | { soort: 'fout' };

/** Eén melding. De API beslist of je hem mag zien; niet toegewezen is hetzelfde als niet gevonden. */
export function MeldingScherm({
  id,
  peildatum,
  onUitloggen,
}: {
  id: string;
  peildatum: string | undefined;
  onUitloggen: () => void;
}) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [melding, zetMelding] = useState('');
  const [bezig, zetBezig] = useState(false);

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalMelding(id, peildatum);
      zetStand(gevonden ? { soort: 'gevonden', melding: gevonden } : { soort: 'niet gevonden' });
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id, peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken() {
    zetBezig(true);
    zetMelding(await pakOpMetMelding(id));
    await laad();
    zetBezig(false);
  }

  return (
    <>
      <div className="uitvoeringsplatform-kopregel">
        <Heading level={1}>Melding {id}</Heading>
        <Button purpose="secondary" onClick={onUitloggen}>
          Uitloggen
        </Button>
      </div>
      <Paragraph>
        <Link href={metPeildatum('/', peildatum)}>Terug naar de werkvoorraad</Link>
      </Paragraph>
      <div role="status">{melding && <Paragraph>{melding}</Paragraph>}</div>
      {stand.soort === 'niet gevonden' && (
        <Paragraph role="alert">Deze melding is niet gevonden of niet aan jou toegewezen.</Paragraph>
      )}
      {stand.soort === 'fout' && (
        <Paragraph role="alert">
          De melding kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Paragraph>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Meldingsdatum</dt>
            <dd>{datum(stand.melding.meldingsdatum)}</dd>
            <dt>Einde onderzoek</dt>
            <dd>{stand.melding.einddatum ? datum(stand.melding.einddatum) : 'onbekend'}</dd>
            <dt>Termijn</dt>
            <dd>
              <Termijn melding={stand.melding} />
            </dd>
            <dt>Status</dt>
            <dd>{stand.melding.status}</dd>
          </dl>
          {stand.melding.status === 'nieuw' && (
            <Button
              purpose="primary"
              aria-label={`Oppakken melding ${id}`}
              disabled={bezig}
              onClick={() => void oppakken()}
            >
              Oppakken
            </Button>
          )}
        </>
      )}
    </>
  );
}
