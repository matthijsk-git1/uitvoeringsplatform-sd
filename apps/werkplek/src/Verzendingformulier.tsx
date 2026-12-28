import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, type Ref, useState } from 'react';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// De dag vastleggen waarop een besluit op de post ging (R-030, en R-043 van jeugd): eerst de dag, dan een bevestiging, want
// daarmee is het besluit bekendgemaakt. Voor elk domein hetzelfde; wat er is verstuurd en wat er fout ging, geeft het scherm.

export const VERZENDDAG = 'verzenddag';

export function Verzendingformulier({
  verstuurd,
  gevolg = 'Vanaf de dag erna loopt de termijn van zes weken voor bezwaar, en de aanbieder krijgt dan pas de toewijzing.',
  achteraf = 'Dit kan niet worden teruggedraaid.',
  variant,
  bezig,
  fout,
  mededeling,
  formulier,
  onLeeg,
  onVastleggen,
}: {
  /** Wat er is verstuurd, zoals "het besluit". */
  verstuurd: string;
  /** Wat er na de verzending gebeurt. */
  gevolg?: string;
  /** Wat er kan als de dag niet blijkt te kloppen. */
  achteraf?: string;
  variant?: 'overzicht';
  bezig: boolean;
  fout: string | undefined;
  mededeling?: ReactNode;
  formulier?: Ref<HTMLFormElement>;
  /** Vastleggen zonder dag: er gaat niets naar de API. */
  onLeeg: () => void;
  onVastleggen: (dag: string) => Promise<unknown>;
}) {
  const [dag, zetDag] = useState('');
  const [vraag, zetVraag] = useState(false);
  const focusNa = useFocusNa();

  function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (dag === '') onLeeg();
    else zetVraag(true);
  }

  async function ja() {
    await onVastleggen(dag);
    zetVraag(false);
  }

  return (
    <Kaart titel="Verzending vastleggen" {...(variant && { variant })}>
      <Paragraph>Leg dit vast als de brief op de post is. {gevolg}</Paragraph>
      {mededeling}
      <form ref={formulier} noValidate onSubmit={vastleggen} aria-label="Verzending">
        <div data-veld="dag">
          <Veld id={VERZENDDAG} label="Dag waarop de brief is verstuurd" fout={fout}>
            {(koppeling) => (
              <input
                type="date"
                className="uitvoeringsplatform-veld__kort"
                {...koppeling}
                value={dag}
                readOnly={bezig || vraag}
                onChange={(e) => zetDag(e.target.value)}
              />
            )}
          </Veld>
        </div>
        {!vraag && (
          <Button type="submit" purpose="primary" disabled={bezig}>
            Verzending vastleggen
          </Button>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={`Is ${verstuurd} verstuurd?`}
          niveau={3}
          ja={`Ja, ${verstuurd} is verstuurd`}
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(VERZENDDAG);
          }}
        >
          Je legt vast dat de brief op {datum(dag)} op de post ging. {achteraf}
        </Bevestiging>
      )}
    </Kaart>
  );
}
