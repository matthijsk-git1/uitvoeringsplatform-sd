import { Button } from '@nl-design-system-candidate/button-react/css';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useCallback, useEffect, useState } from 'react';
import { haalWerkvoorraad, type Ik, type Melding, pakOp, type Werkvoorraad } from './bff';
import { datum, termijn } from './opmaak';

const weergavenaam = (gemeente: string): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');

/** De werkvoorraad van de consulent: R-001 t/m R-004 komen uit de API, niet uit de werkplek. */
export function WerkvoorraadScherm({ ik, onUitloggen }: { ik: Ik; onUitloggen: () => void }) {
  const [werkvoorraad, zetWerkvoorraad] = useState<Werkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);
  const [melding, zetMelding] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();

  const laad = useCallback(async () => {
    try {
      zetWerkvoorraad(await haalWerkvoorraad());
      zetFout(false);
    } catch {
      zetFout(true);
    }
  }, []);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken(id: string) {
    zetBezig(id);
    const status = await pakOp(id).catch(() => 0);
    if (status === 200) zetMelding(`Melding ${id} is opgepakt en staat nu in behandeling.`);
    else if (status === 409) zetMelding(`Melding ${id} kan niet meer worden opgepakt.`);
    else if (status === 404) zetMelding(`Melding ${id} is niet (meer) aan jou toegewezen.`);
    else zetMelding(`Oppakken van melding ${id} is niet gelukt. Probeer het opnieuw.`);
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
      {fout && <Paragraph role="alert">De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.</Paragraph>}
      {werkvoorraad && werkvoorraad.meldingen.length === 0 && <Paragraph>Er zijn geen meldingen aan jou toegewezen.</Paragraph>}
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
              <Regel key={m.id} melding={m} bezig={bezig === m.id} onOppakken={() => void oppakken(m.id)} />
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function Regel({ melding: m, bezig, onOppakken }: { melding: Melding; bezig: boolean; onOppakken: () => void }) {
  return (
    <tr>
      <td>{m.id}</td>
      <td>{datum(m.meldingsdatum)}</td>
      <td>{m.einddatum ? datum(m.einddatum) : 'onbekend'}</td>
      <td>
        {/* Geen badge als de termijn onbekend is; de kleur is extra, de tekst zegt het ook (WCAG 1.4.1). */}
        {m.termijnstatus && (
          <DataBadge className={`uitvoeringsplatform-termijn uitvoeringsplatform-termijn--${m.termijnstatus.replace(' ', '-')}`}>
            {termijn(m)}
          </DataBadge>
        )}
        <p className="uitvoeringsplatform-uitleg">{m.uitleg}</p>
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
