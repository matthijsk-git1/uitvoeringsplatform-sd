import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useState } from 'react';
import { useFocusNa } from './focus-na';
import './besluitbrief.css';

// Een brief openen en afdrukken, voor een inwoner die niet instemde met berichten via Mijn Wmo (R-030 en R-048 van wmo-aanvraag).
// Het systeem verstuurt zelf niets. Het openen staat in de audittrail, dus de brief komt er pas na een klik. Niets in browseropslag of
// in een log.

const BRIEF = 'besluitbrief';

export function Briefkaart<T>({
  titel,
  uitleg,
  openen,
  children,
}: {
  titel: string;
  uitleg: ReactNode;
  /** Haalt de brief op, of zegt waarom hij er niet komt. */
  openen: () => Promise<{ brief: T } | { waarom: string }>;
  /** De tekst van de brief; `kopId` is het id van de kop. */
  children: (brief: T, kopId: string) => ReactNode;
}) {
  const [brief, zetBrief] = useState<{ inhoud: T }>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const kopId = `${BRIEF}-kop`;

  async function open() {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    const uitkomst = await openen();
    zetBezig(false);
    if ('brief' in uitkomst) {
      zetBrief({ inhoud: uitkomst.brief });
      focusNa(BRIEF);
      return;
    }
    // Een brief die eerder openging, blijft niet staan als hij nu niet meer mag.
    zetBrief(undefined);
    zetFout(`De brief is niet geopend. ${uitkomst.waarom}`);
  }

  return (
    <Kaart titel={titel}>
      {uitleg}
      <Paragraph>In de brief staat geen adres. Zoek het adres van de inwoner op in de BRP.</Paragraph>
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
        <article id={BRIEF} tabIndex={-1} className="besluitbrief" aria-labelledby={kopId}>
          {children(brief.inhoud, kopId)}
        </article>
      )}
    </Kaart>
  );
}
