import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { useEffect, useRef } from 'react';
import type { Ingediend, WmoBericht } from './bff';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';

// P2 Ontvangstbevestiging (R-008, Wmo 2015 art. 2.3.2 lid 1–3). De teksten over het onderzoek, het
// persoonlijk plan en de cliëntondersteuning komen uit de API; het portaal verzint ze niet. "Samen met
// u": het college onderzoekt in samenspraak met de melder (art. 2.3.2 lid 1, bronregister).

export function BevestigingScherm({ ingediend }: { ingediend: Ingediend }) {
  const kop = useRef<HTMLDivElement>(null);
  useEffect(() => kop.current?.focus(), []);
  const { bevestiging } = ingediend;

  return (
    <>
      <div ref={kop} tabIndex={-1}>
        <Schermkop titel="Uw melding is ontvangen" />
      </div>
      <Bevestiging
        bevestiging={{ ...bevestiging, meldingsdatum: ingediend.meldingsdatum }}
        zaaknummer={ingediend.zaaknummer}
      />
      <Paragraph>
        <Link href={`/meldingen/${encodeURIComponent(ingediend.id)}`}>Bekijk uw melding</Link>
      </Paragraph>
      <Paragraph>
        <Link href="/">Naar mijn zaken</Link>
      </Paragraph>
    </>
  );
}

/** De inhoud van een ontvangstbevestiging; hier na het melden, en als bericht (R-021). */
export function Bevestiging({
  bevestiging,
  zaaknummer,
}: {
  bevestiging: Extract<WmoBericht, { soort: 'ontvangstbevestiging' }>['inhoud'];
  /** Alleen direct na het melden: het bericht is een vaste momentopname zonder nummer. */
  zaaknummer?: string;
}) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        {zaaknummer !== undefined && (
          <>
            <dt>Zaaknummer</dt>
            <dd>{zaaknummer}</dd>
          </>
        )}
        <dt>Meldingsdatum</dt>
        <dd>{datum(bevestiging.meldingsdatum)}</dd>
        <dt>Onderzoek uiterlijk klaar op</dt>
        <dd>{datum(bevestiging.onderzoek.einddatum)}</dd>
        <dt>Persoonlijk plan in elk geval tot en met</dt>
        <dd>{datum(bevestiging.persoonlijkPlan.totEnMet)}</dd>
      </dl>
      <Kaart titel="Wat gebeurt er nu?">
        <Paragraph>De gemeente onderzoekt samen met u welke ondersteuning nodig is.</Paragraph>
        <Paragraph>{bevestiging.onderzoek.uitleg}</Paragraph>
      </Kaart>
      <Kaart titel="Persoonlijk plan">
        <Paragraph>{bevestiging.persoonlijkPlan.uitleg}</Paragraph>
      </Kaart>
      <Kaart titel="Gratis cliëntondersteuning">
        <Paragraph>{bevestiging.cliëntondersteuning.uitleg}</Paragraph>
      </Kaart>
    </>
  );
}
