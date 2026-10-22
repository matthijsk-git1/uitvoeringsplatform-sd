import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useRef, useState } from 'react';
import { type EigenVerslag, haalEigenVerslag } from './bff';
import { dagVan } from './opmaak';

// Het verslag van het onderzoek (R-014, ADR-0028; GC-065): alleen voor de cliënt en alleen een verstrekte
// versie. De zeven onderwerpen van de wet staan er met hun letter en de wettekst als uitleg. Geen verslag,
// of niet van u: de API zegt 404 en schrijft een auditregel; het portaal maakt daar geen onderscheid in.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; verslag: EigenVerslag } | { soort: 'niet gevonden' } | { soort: 'fout' };

export function VerslagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const kop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    haalEigenVerslag(id).then(
      (verslag) => zetStand(verslag ? { soort: 'gevonden', verslag } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);
  useEffect(() => {
    if (stand.soort !== 'laden') kop.current?.focus();
  }, [stand.soort]);

  return (
    <>
      <Paragraph>
        <Link href={`/meldingen/${encodeURIComponent(id)}`}>Terug naar de melding</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <div ref={kop} tabIndex={-1}>
          <Heading level={1}>Verslag niet gevonden</Heading>
          <Paragraph role="alert">Er is nog geen verslag dat u kunt bekijken.</Paragraph>
        </div>
      )}
      {stand.soort === 'fout' && (
        <Paragraph role="alert">Het verslag kon niet worden opgehaald. Probeer het later opnieuw.</Paragraph>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Heading level={1}>Verslag van het onderzoek</Heading>
          </div>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Met u gedeeld op</dt>
            <dd>{dagVan(stand.verslag.verstrektOp)}</dd>
          </dl>
          <Paragraph>
            De gemeente onderzocht samen met u welke ondersteuning nodig is. Hieronder staan de uitkomsten, per
            onderwerp dat de wet noemt (Wmo 2015, art. 2.3.2 lid 4).
          </Paragraph>
          {stand.verslag.onderwerpen.map((o) => (
            <section key={o.letter} aria-labelledby={`onderwerp-${o.letter}`}>
              <Heading level={2} id={`onderwerp-${o.letter}`}>
                Onderwerp {o.letter}
              </Heading>
              <Paragraph className="uitvoeringsplatform-veld__uitleg">Het college onderzoekt {o.wettekst}</Paragraph>
              {o.stand === 'ingevuld' && <Paragraph className="uitvoeringsplatform-vrije-tekst">{o.inhoud}</Paragraph>}
              {o.stand === 'niet van toepassing' && (
                <Paragraph>Niet van toepassing: {o.nietVanToepassingReden}</Paragraph>
              )}
            </section>
          ))}
        </>
      )}
    </>
  );
}
