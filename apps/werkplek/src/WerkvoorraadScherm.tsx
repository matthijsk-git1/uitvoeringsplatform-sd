import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import type { Ik } from './bff/ik';
import type { Melding } from './bff/melding';
import { haalWerkvoorraad, type Werkvoorraad } from './bff/werkvoorraad';
import { datum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';

export const weergavenaam = (gemeente: string): string =>
  gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');

/** De werkvoorraad van de consulent: R-001 t/m R-004 komen uit de API, niet uit de werkplek. */
export function WerkvoorraadScherm({
  ik,
  peildatum,
  onUitloggen,
}: {
  ik: Ik;
  peildatum: string | undefined;
  onUitloggen: () => void;
}) {
  const [werkvoorraad, zetWerkvoorraad] = useState<Werkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);
  const [melding, zetMelding] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();

  const laad = useCallback(async () => {
    try {
      zetWerkvoorraad(await haalWerkvoorraad(peildatum));
      zetFout(false);
    } catch {
      zetFout(true);
    }
  }, [peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken(id: string) {
    zetBezig(id);
    zetMelding(await pakOpMetMelding(id));
    await laad();
    zetBezig(undefined);
  }

  return (
    <>
      <div className="uitvoeringsplatform-kopregel">
        <Heading level={1}>Werkvoorraad</Heading>
        <Button purpose="secondary" onClick={onUitloggen}>
          Uitloggen
        </Button>
      </div>
      <Paragraph>
        Ingelogd bij {weergavenaam(ik.gemeente)}
        {werkvoorraad && <>, peildatum {datum(werkvoorraad.peildatum)}</>}.
      </Paragraph>
      <div role="status">{melding && <Paragraph>{melding}</Paragraph>}</div>
      {fout && (
        <Paragraph role="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Paragraph>
      )}
      {werkvoorraad && werkvoorraad.meldingen.length === 0 && (
        <Paragraph>Er zijn geen meldingen aan jou toegewezen.</Paragraph>
      )}
      {werkvoorraad && werkvoorraad.meldingen.length > 0 && (
        <table className="uitvoeringsplatform-tabel">
          <caption>Werkvoorraad: meldingen op volgorde van het einde van de onderzoekstermijn</caption>
          <thead>
            <tr>
              <th scope="col">Melding</th>
              <th scope="col">Meldingsdatum</th>
              <th scope="col">Einde onderzoek</th>
              <th scope="col">Termijn</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="uitvoeringsplatform-verborgen">Actie</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {werkvoorraad.meldingen.map((m) => (
              <Regel
                key={m.id}
                melding={m}
                peildatum={peildatum}
                bezig={bezig === m.id}
                onOppakken={() => void oppakken(m.id)}
              />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Regel({
  melding: m,
  peildatum,
  bezig,
  onOppakken,
}: {
  melding: Melding;
  peildatum: string | undefined;
  bezig: boolean;
  onOppakken: () => void;
}) {
  return (
    <tr>
      <td>
        <Link href={metPeildatum(`/meldingen/${encodeURIComponent(m.id)}`, peildatum)}>{m.id}</Link>
      </td>
      <td>{datum(m.meldingsdatum)}</td>
      <td>{m.einddatum ? datum(m.einddatum) : 'onbekend'}</td>
      <td>
        <Termijn melding={m} />
      </td>
      <td>{m.status}</td>
      <td>
        {m.status === 'nieuw' && (
          <Button purpose="primary" aria-label={`Oppakken melding ${m.id}`} disabled={bezig} onClick={onOppakken}>
            Oppakken
          </Button>
        )}
      </td>
    </tr>
  );
}
