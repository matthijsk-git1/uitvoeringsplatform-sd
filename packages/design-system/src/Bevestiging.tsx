import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Mededeling } from './Mededeling';
import './bevestiging.css';

// Een bevestiging: de vraag of je het zeker weet voor een handeling die niet terug kan, zoals delen met de inwoner of
// vrijgeven. Een kop met de vraag, uitleg wat er gebeurt, en twee knoppen: ja en annuleren. De focus gaat bij het
// openen naar de vraag, zodat wie met het toetsenbord of een schermlezer werkt, hem meteen hoort. Een gebied met de
// kop als naam, geen dialoog: de rest van het scherm blijft te gebruiken. Waar de focus na ja of annuleren heen gaat,
// beslist de app.

export interface BevestigingProps {
  /** De vraag, als kop. */
  kop: string;
  /** Het niveau van de kop, onder de kop van het blok waarin de vraag staat. */
  niveau: 3 | 4;
  /** De tekst op de knop die de handeling doet, zoals "Ja, vrijgeven". */
  ja: string;
  /**
   * Terwijl de handeling loopt: beide knoppen uit. NL Design System zet dan `aria-disabled`, en de knop blijft
   * klikbaar; de bevestiging negeert de klik zelf.
   */
  bezig: boolean;
  onJa: () => void;
  onAnnuleren: () => void;
  /** Wat er gebeurt als je ja zegt, en dat het niet terug kan. */
  children: ReactNode;
}

export function Bevestiging({ kop: vraag, niveau, ja, bezig, onJa, onAnnuleren, children }: BevestigingProps) {
  const kopId = useId();
  const kop = useRef<HTMLHeadingElement>(null);
  useEffect(() => kop.current?.focus(), []);
  const Kop = `h${niveau}` as const;

  return (
    <section aria-labelledby={kopId}>
      <Mededeling soort="info">
        <Kop id={kopId} ref={kop} tabIndex={-1}>
          {vraag}
        </Kop>
        <p>{children}</p>
        <div className="uitvoeringsplatform-bevestiging__knoppen">
          <Button purpose="primary" disabled={bezig} onClick={bezig ? undefined : onJa}>
            {ja}
          </Button>
          <Button purpose="secondary" disabled={bezig} onClick={bezig ? undefined : onAnnuleren}>
            Annuleren
          </Button>
        </div>
      </Mededeling>
    </section>
  );
}
