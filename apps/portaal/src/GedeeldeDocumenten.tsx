import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import type { GedeeldDocument } from './bff';
import { dagVan } from './opmaak';

// Alleen wat de gemeente deelde: bij een melding (R-018) en bij een aanvraag voor jeugdhulp (R-042 van jeugd). Ophalen gaat
// als bijlage (de API zet Content-Disposition); de browser slaat het op en toont het niet in het portaal.

const TYPE: Record<GedeeldDocument['mediatype'], string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
};
const grootte = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} kB`;

export function GedeeldeDocumenten<D extends GedeeldDocument>({
  zaak,
  haal,
  naam,
  adres,
}: {
  zaak: string;
  /** Een vaste functie: verandert ze, dan haalt het scherm de lijst opnieuw. */
  haal: (zaak: string) => Promise<D[] | undefined>;
  naam: (document: D) => string;
  adres: (zaak: string, document: string) => string;
}) {
  const [documenten, zetDocumenten] = useState<D[] | 'laden' | 'fout'>('laden');

  useEffect(() => {
    haal(zaak).then(
      (lijst) => zetDocumenten(lijst ?? 'fout'),
      () => zetDocumenten('fout'),
    );
  }, [zaak, haal]);

  return (
    <Kaart titel="Documenten">
      {documenten === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {documenten === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De documenten konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {Array.isArray(documenten) && documenten.length === 0 && (
        <Paragraph>Er zijn nog geen documenten met u gedeeld.</Paragraph>
      )}
      {Array.isArray(documenten) && documenten.length > 0 && (
        <ul className="uitvoeringsplatform-linklijst">
          {documenten.map((d) => (
            <li key={d.id}>
              <Link href={adres(zaak, d.id)}>{naam(d)}</Link> ({TYPE[d.mediatype]}, {grootte(d.grootte)}, gedeeld op{' '}
              {dagVan(d.gedeeldOp)})
            </li>
          ))}
        </ul>
      )}
    </Kaart>
  );
}
