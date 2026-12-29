import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { useState } from 'react';
import type { Wijziging } from './bff/beheer';
import type { Voorstel } from './bff/voorstellen';
import { type Handelprops, wie } from './beheerhandeling';
import { useFocusNa } from './focus-na';
import { tijdstip } from './opmaak';
import { statusInWoorden, waarover, watHetWil } from './voorstelwoorden';

/** Wat er nu op goedkeuring wacht, of wat er met het laatste voorstel gebeurde (R-079 en R-080), in de kaart waar het over gaat. */
export function Voorstelstand({
  voorstel,
  plek,
  trekIn,
  bezig,
  voerUit,
}: {
  voorstel: Voorstel;
  plek: string;
  trekIn: (nummer: number) => Promise<Wijziging>;
} & Pick<Handelprops, 'bezig' | 'voerUit'>) {
  const [gevraagd, zetGevraagd] = useState(false);
  const focusNa = useFocusNa();
  const titel = waarover(voorstel);
  const knop = `${plek}-voorstel-intrekken`;
  const { afgehandeld } = voorstel;

  async function trekHetIn() {
    await voerUit(() => trekIn(voorstel.nummer), `Het voorstel voor “${titel}” is ingetrokken.`, {
      plek,
      vormfout: 'Vernieuw de pagina.',
    });
    zetGevraagd(false);
  }

  return (
    <>
      <Paragraph>
        <strong>{voorstel.status === 'open' ? 'Voorstel' : 'Laatste voorstel'}:</strong>{' '}
        {watHetWil(voorstel).toLowerCase()}. {statusInWoorden(voorstel)}
        {afgehandeld && (
          <>
            {' '}
            door {wie(afgehandeld.door)} op {tijdstip(afgehandeld.tijdstip)}
          </>
        )}
        .
        {afgehandeld?.reden != null && (
          <>
            <br />
            Reden: {afgehandeld.reden}
          </>
        )}
        <br />
        Voorgesteld door {wie(voorstel.door)} op {tijdstip(voorstel.tijdstip)}: {voorstel.waarom}
      </Paragraph>
      {voorstel.status === 'open' && !gevraagd && (
        <Button
          id={knop}
          purpose="secondary"
          disabled={bezig}
          aria-label={`Voorstel intrekken: ${titel}`}
          onClick={bezig ? undefined : () => zetGevraagd(true)}
        >
          Voorstel intrekken
        </Button>
      )}
      {voorstel.status === 'open' && gevraagd && (
        <Bevestiging
          kop={`Voorstel voor ${titel} intrekken?`}
          niveau={3}
          ja="Ja, intrekken"
          bezig={bezig}
          onJa={() => void trekHetIn()}
          onAnnuleren={() => {
            zetGevraagd(false);
            focusNa(knop);
          }}
        >
          Er verandert dan niets aan {voorstel.soort === 'beleid' ? 'het beleid' : 'de controle'}. Je kunt later een
          nieuw voorstel doen.
        </Bevestiging>
      )}
    </>
  );
}
