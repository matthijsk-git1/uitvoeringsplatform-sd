import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { type EigenJeugdaanvraag, haalEigenJeugdaanvragen } from './bff';
import { beslissingUiterlijk, datum } from './opmaak';

// Het deel "Jeugdhulp voor uw kind" op Mijn zaken (R-039): de aanvragen die deze ouder deed, voor kinderen voor wie
// hij nu mag handelen. Een eigen verzoek naast de Wmo-meldingen: valt het ene domein uit, dan blijft het andere staan.

type Stand = { soort: 'laden' } | { soort: 'geladen'; aanvragen: EigenJeugdaanvraag[] } | { soort: 'fout' };

export function JeugdaanvragenLijst() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalEigenJeugdaanvragen().then(
      (aanvragen) => zetStand({ soort: 'geladen', aanvragen }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  return (
    <section aria-labelledby="jeugdhulp">
      <Heading level={2} id="jeugdhulp">
        Jeugdhulp voor uw kind
      </Heading>
      <Paragraph>
        <Link href="/jeugd/aanvragen">Jeugdhulp aanvragen</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw aanvragen voor jeugdhulp konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && stand.aanvragen.length === 0 && (
        <Paragraph>Er zijn geen aanvragen voor jeugdhulp om te tonen.</Paragraph>
      )}
      {stand.soort === 'geladen' && stand.aanvragen.length > 0 && (
        <ul className="uitvoeringsplatform-kaarten" aria-label="Uw aanvragen voor jeugdhulp">
          {stand.aanvragen.map((a) => (
            <li key={a.id}>
              <Heading level={3}>
                <Link href={`/jeugd/aanvragen/${encodeURIComponent(a.id)}`}>
                  Aanvraag voor {a.voornaam} van {datum(a.datumVanOntvangst)}
                </Link>
              </Heading>
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Zaaknummer</dt>
                <dd>{a.zaaknummer}</dd>
                <dt>Aangevraagd</dt>
                <dd>{a.voorziening}</dd>
                <Uitkomst {...a} />
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const EINDE_OP = { doorgestuurd: 'Doorgestuurd op', gesloten: 'Gesloten op' } as const;

/** De dag die er nu toe doet: van het intrekken (R-049), van het doorsturen of sluiten zonder besluit (R-095, R-096), van het besluit (R-043), of anders tot wanneer de gemeente beslist (R-038). */
function Uitkomst({ intrekking, einde, besluit, beslissing }: EigenJeugdaanvraag) {
  const [wat, dag] =
    intrekking !== null
      ? ['Ingetrokken op', datum(intrekking.ingetrokkenOp)]
      : einde !== null
        ? [EINDE_OP[einde.soort], datum(einde.op)]
        : besluit !== null
          ? ['Besluit van', datum(besluit.dagtekening)]
          : ['Beslissing uiterlijk op', beslissingUiterlijk(beslissing, 'iets van u')];
  return (
    <>
      <dt>{wat}</dt>
      <dd>{dag}</dd>
    </>
  );
}
