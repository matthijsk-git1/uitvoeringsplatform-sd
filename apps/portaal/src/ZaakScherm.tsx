import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useState } from 'react';
import { type EigenZaak, haalEigenZaak } from './bff';
import { datum } from './opmaak';

// Eén eigen melding (P3): alleen voor de cliënt; anders zegt de API 404 en schrijft een auditregel
// (R-007). Het portaal maakt geen onderscheid tussen "bestaat niet" en "niet van u".

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; zaak: EigenZaak } | { soort: 'niet gevonden' } | { soort: 'fout' };

export function ZaakScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalEigenZaak(id).then(
      (zaak) => zetStand(zaak ? { soort: 'gevonden', zaak } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <>
          <Heading level={1}>Melding niet gevonden</Heading>
          <Paragraph role="alert">Deze melding is niet gevonden.</Paragraph>
        </>
      )}
      {stand.soort === 'fout' && (
        <Paragraph role="alert">De melding kon niet worden opgehaald. Probeer het later opnieuw.</Paragraph>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <Heading level={1}>Melding van {datum(stand.zaak.meldingsdatum)}</Heading>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Status</dt>
            <dd>{stand.zaak.status}</dd>
            <dt>Onderzoek uiterlijk klaar op</dt>
            <dd>{datum(stand.zaak.onderzoekstermijn.einddatum)}</dd>
          </dl>
          <Paragraph>{stand.zaak.onderzoekstermijn.uitleg}</Paragraph>
          <Heading level={2}>Uw hulpvraag</Heading>
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{stand.zaak.hulpvraag ?? 'Geen hulpvraag.'}</Paragraph>
          <Heading level={2}>Aanvraag</Heading>
          <Paragraph>
            {stand.zaak.aanvragenMogelijk.mogelijk
              ? 'U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).'
              : 'U kunt een aanvraag doen zodra het onderzoek klaar is.'}
          </Paragraph>
          <Heading level={2}>Verslag</Heading>
          {stand.zaak.verslagVerstrekt ? (
            <Paragraph>
              <Link href={`/meldingen/${encodeURIComponent(stand.zaak.id)}/verslag`}>
                Bekijk het verslag van het onderzoek
              </Link>
            </Paragraph>
          ) : (
            <Paragraph>Er is nog geen verslag.</Paragraph>
          )}
        </>
      )}
    </>
  );
}
