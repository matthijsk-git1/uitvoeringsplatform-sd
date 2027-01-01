import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { ReactNode } from 'react';
import type { Besluittekst as Tekst } from './bff';
import { datum } from './opmaak';

// Een besluit zoals het is bekendgemaakt (R-030, en R-043 van jeugd): een momentopname die niet meer verandert. Voor elk domein
// hetzelfde; wat er is toegekend en voor wie, geeft het domein. De motivering is tekst van de consulent; React toont haar als
// tekst, nooit als HTML.

export function Besluittekst({
  besluit,
  wet,
  voorziening,
  jeugdige,
  aanbieder,
  opnieuw,
}: {
  besluit: Tekst;
  /** De wet waar de artikelen bij de gronden van een afwijzing in staan. */
  wet: string;
  voorziening: string;
  jeugdige?: string;
  aanbieder?: string;
  /** Waar een nieuwe aanvraag in dit domein begint; hoort niet bij de momentopname. */
  opnieuw: ReactNode;
}) {
  return (
    <>
      <Paragraph>{besluit.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Datum van het besluit</dt>
        <dd>{datum(besluit.dagtekening)}</dd>
        <dt>Aanvraagdatum</dt>
        <dd>{datum(besluit.aanvraagdatum)}</dd>
        {jeugdige !== undefined && (
          <>
            <dt>Voor</dt>
            <dd>{jeugdige}</dd>
          </>
        )}
        {'gronden' in besluit ? (
          <>
            <dt>Afgewezen</dt>
            <dd>{voorziening}</dd>
          </>
        ) : 'ontbreekt' in besluit ? (
          <>
            <dt>Niet behandeld</dt>
            <dd>{voorziening}</dd>
          </>
        ) : (
          <>
            <dt>Toegekend</dt>
            <dd>{voorziening}, in natura</dd>
          </>
        )}
        {aanbieder !== undefined && (
          <>
            <dt>Aanbieder</dt>
            <dd>{aanbieder}</dd>
          </>
        )}
        {'omvang' in besluit && (
          <>
            <dt>Omvang</dt>
            <dd>
              {besluit.omvang.volume} {besluit.omvang.eenheid} {besluit.omvang.frequentie}
            </dd>
            <dt>Van</dt>
            <dd>{datum(besluit.ingangsdatum)}</dd>
            <dt>Tot en met</dt>
            <dd>{datum(besluit.einddatum)}</dd>
          </>
        )}
      </dl>
      <Kaart titel="Waarom dit besluit">
        {'gronden' in besluit &&
          besluit.gronden.map((g) => (
            <Paragraph key={g.artikel}>
              {g.uitleg} ({wet}, {g.artikel})
            </Paragraph>
          ))}
        {'gronden' in besluit && besluit.gevraagd !== null && (
          <>
            <Paragraph>Dit vroegen wij u:</Paragraph>
            <Paragraph className="uitvoeringsplatform-vrije-tekst">{besluit.gevraagd}</Paragraph>
          </>
        )}
        {'ontbreekt' in besluit && (
          <>
            <Paragraph>
              Wij vroegen u op {datum(besluit.gevraagdOp)} om uw aanvraag aan te vullen. Dat kon tot en met{' '}
              {datum(besluit.uiterlijk)}. Dit ontbreekt nog:
            </Paragraph>
            <ul>
              {besluit.ontbreekt.map((stuk) => (
                <li key={stuk}>{stuk}</li>
              ))}
            </ul>
          </>
        )}
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{besluit.motivering}</Paragraph>
        <Paragraph>Dit besluit is genomen op grond van: {besluit.wettelijkVoorschrift}.</Paragraph>
      </Kaart>
      {'ontbreekt' in besluit && (
        <Kaart titel="Wilt u het opnieuw aanvragen?">
          <Paragraph>{besluit.nieuweAanvraag}</Paragraph>
          <Paragraph>{opnieuw}</Paragraph>
        </Kaart>
      )}
      <Kaart titel="Bent u het niet eens met dit besluit?">
        <Paragraph>{besluit.rechtsmiddelen}</Paragraph>
        <Paragraph>Bezwaar maken kan tot en met {datum(besluit.bezwaarTot)}.</Paragraph>
      </Kaart>
      <Paragraph>
        Dit besluit is genomen {besluit.namens} ({besluit.mandaatbesluit}).
      </Paragraph>
    </>
  );
}
