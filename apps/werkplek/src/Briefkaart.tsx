import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useState } from 'react';
import { useFocusNa } from './focus-na';
import './besluitbrief.css';

// Een brief openen en afdrukken, voor wie de gemeente niet via het portaal bereikt (R-030 en R-048 van wmo-aanvraag), of voor een ouder (R-049
// van jeugd).
// Het systeem verstuurt zelf niets. Het openen staat in de audittrail, dus de brief komt er pas na een klik. Niets in browseropslag of
// in een log.

const BRIEF = 'besluitbrief';

export function Briefkaart<T>({
  id = BRIEF,
  titel,
  wie,
  uitleg,
  openen,
  children,
}: {
  /** Alleen nodig als er twee brieven op één scherm kunnen staan. */
  id?: string;
  titel: string;
  /** Aan wie de brief is. */
  wie: 'inwoner' | 'ouder';
  uitleg: ReactNode;
  /** Haalt de brief op, of zegt dat hij er niet komt en waarom. */
  openen: () => Promise<{ brief: T } | { fout: string }>;
  /** De tekst van de brief; `kopId` is het id van de kop. */
  children: (brief: T, kopId: string) => ReactNode;
}) {
  const [brief, zetBrief] = useState<{ inhoud: T }>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const kopId = `${id}-kop`;

  async function open() {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    const uitkomst = await openen();
    zetBezig(false);
    if ('brief' in uitkomst) {
      zetBrief({ inhoud: uitkomst.brief });
      focusNa(id);
      return;
    }
    // Een brief die eerder openging, blijft niet staan als hij nu niet meer mag.
    zetBrief(undefined);
    zetFout(uitkomst.fout);
  }

  return (
    <Kaart titel={titel}>
      {uitleg}
      <Paragraph>In de brief staat geen adres. Zoek het adres van de {wie} op in de BRP.</Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <div className="uitvoeringsplatform-verslag__knoppen">
        <Button purpose={brief ? 'secondary' : 'primary'} disabled={bezig} onClick={() => void open()}>
          Brief openen
        </Button>
        {brief && (
          <Button purpose="primary" onClick={() => window.print()}>
            Brief afdrukken
          </Button>
        )}
      </div>
      {brief && (
        <article id={id} tabIndex={-1} className="besluitbrief" aria-labelledby={kopId}>
          {children(brief.inhoud, kopId)}
        </article>
      )}
    </Kaart>
  );
}
