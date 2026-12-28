import { Button } from '@nl-design-system-candidate/button-react';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useRef } from 'react';
import { BffFout } from './bff/basis';

/** De sessie is verlopen, maar de toegang is niet ingetrokken: na opnieuw inloggen kan het verder (ADR-0028, AUD-064). */
export const sessieVerlopen = (fout: unknown) => fout instanceof BffFout && fout.status === 401;

export const toegangVerloren = (fout: unknown) => fout instanceof BffFout && [401, 403, 404].includes(fout.status);

export function ConceptVergelijken({
  velden,
  hervat,
  overnemen,
}: {
  velden: readonly { naam: string; eigen: string; actueel: string }[];
  hervat: (() => void) | undefined;
  overnemen: () => void;
}) {
  const kop = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    kop.current?.focus();
  }, []);
  const verschillen = velden.filter((v) => v.eigen !== v.actueel);
  return (
    <section aria-labelledby="conflict">
      <h2 id="conflict" ref={kop} tabIndex={-1}>
        Het concept is intussen gewijzigd
      </h2>
      <Paragraph>
        Je invoer is niet opgeslagen.{' '}
        {verschillen.length
          ? 'Vergelijk de verschillen voordat je verdergaat.'
          : 'Je invoer is gelijk aan het opgeslagen concept.'}
      </Paragraph>
      {verschillen.map((v) => (
        <div key={v.naam}>
          <h3>{v.naam}</h3>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Mijn invoer</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{v.eigen || 'Leeg'}</dd>
            <dt>Opgeslagen</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{v.actueel || 'Leeg'}</dd>
          </dl>
        </div>
      ))}
      {hervat ? (
        <Paragraph>
          Ga je verder met je invoer? Controleer dan alle velden. Pas bij opslaan vervang je het hele concept.
        </Paragraph>
      ) : (
        <Paragraph>Je kunt dit concept niet meer bewerken.</Paragraph>
      )}
      <div className="uitvoeringsplatform-verslag__knoppen">
        {hervat && (
          <Button type="button" purpose="secondary" onClick={hervat}>
            Verder met mijn invoer
          </Button>
        )}
        <Button type="button" purpose="secondary" onClick={overnemen}>
          Mijn invoer verwerpen en opgeslagen versie openen
        </Button>
      </div>
    </section>
  );
}
