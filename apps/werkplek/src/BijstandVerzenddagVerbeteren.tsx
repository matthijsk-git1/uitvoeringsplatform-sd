import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import type { Bijstandsbekendmaking } from './bff/bijstandsbesluit';
import type { Handeling } from './bff/handeling';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// De dag van verzending van een besluit per post verbeteren (R-068 van inkomen; V-I33): een andere dag, met waar die uit blijkt. De eerste dag blijft staan. De
// consulent leest vóór het opslaan wat het voor de termijn voor bezwaar betekent; welke laatste dag eruit komt, rekent de API.

export interface Verbetering {
  dag: string;
  reden: string;
}

interface Verbeterprops<T> {
  /** Uniek op het scherm: er kunnen meer besluiten staan. */
  volgnummer: number;
  nu: Bijstandsbekendmaking;
  verbeter: (nieuw: Verbetering) => Promise<Handeling<T>>;
  onVerbeterd: (antwoord: T, bericht: string) => void;
}

export function BijstandVerzenddagVerbeteren<T>(props: Verbeterprops<T>) {
  const { volgnummer, onVerbeterd } = props;
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const [knop, formulier] = [`verzenddag-verbeteren-${volgnummer}`, `verzenddag-formulier-${volgnummer}`];
  if (!open) {
    return (
      <Button
        id={knop}
        purpose="secondary"
        onClick={() => {
          zetOpen(true);
          focusNa(formulier);
        }}
      >
        Dag van verzending verbeteren
      </Button>
    );
  }
  return (
    <Formulier
      {...props}
      id={formulier}
      onVerbeterd={(antwoord, bericht) => {
        zetOpen(false);
        onVerbeterd(antwoord, bericht);
      }}
      onAnnuleren={() => {
        zetOpen(false);
        focusNa(knop);
      }}
    />
  );
}

function Formulier<T>({
  id,
  volgnummer,
  nu,
  verbeter,
  onVerbeterd,
  onAnnuleren,
}: Verbeterprops<T> & { id: string; onAnnuleren: () => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(['dag', 'reden']);
  const [dag, zetDag] = useState('');
  const [reden, zetReden] = useState('');
  const [vraag, zetVraag] = useState(false);
  const focusNa = useFocusNa();
  const dagveld = `verbeterde-dag-${volgnummer}`;
  useWaarschuwBijVertrek(dag !== '' || reden !== '');

  const NIET_GEDAAN = 'De dag is niet verbeterd';
  async function ja() {
    const antwoord = await doe(() => verbeter({ dag, reden: reden.trim() }), NIET_GEDAAN);
    if (antwoord === undefined) zetVraag(false);
    else onVerbeterd(antwoord, `Verbeterd: het besluit is verstuurd op ${datum(dag)}.`);
  }
  async function vraagNa(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const fouten = {
      ...(dag === '' && { dag: GEEN_DAG }),
      ...(dag === nu.bekendgemaaktOp && { dag: 'Deze dag staat er al.' }),
      ...(reden.trim() === '' && { reden: 'Schrijf waar dat uit blijkt.' }),
    };
    if (Object.keys(fouten).length === 0) zetVraag(true);
    // Er gaat niets naar de API: `doe` stopt bij de fouten van het scherm.
    else await doe(() => verbeter({ dag, reden }), NIET_GEDAAN, fouten);
  }

  return (
    <>
      <form
        id={id}
        tabIndex={-1}
        ref={formulier}
        noValidate
        onSubmit={(e) => void vraagNa(e)}
        aria-label="Dag van verzending verbeteren"
      >
        <Paragraph>
          Ging de brief op een andere dag op de post? Dan geldt die dag. De dag die er nu staat, blijft zichtbaar.
        </Paragraph>
        {melding}
        <div data-veld="dag">
          <Datumveld
            id={dagveld}
            label="Dag waarop de brief echt is verstuurd"
            fout={foutBij('dag')}
            waarde={dag}
            onWijzig={(d) => !vraag && tenzijBezig(zetDag)(d)}
          />
        </div>
        <div data-veld="reden">
          <Veld
            id={`verbeterreden-${volgnummer}`}
            label="Waar blijkt dat uit?"
            uitleg="Bijvoorbeeld een verzendlijst. De inwoner ziet deze tekst niet in het portaal. Schrijf niets over de rechtszaak."
            fout={foutBij('reden')}
          >
            {(koppeling) => (
              <textarea
                {...koppeling}
                rows={3}
                value={reden}
                readOnly={vraag}
                onChange={(e) => tenzijBezig(zetReden)(e.target.value)}
              />
            )}
          </Veld>
        </div>
        {!vraag && <Knoppen bezig={bezig} ja="Dag verbeteren" onAnnuleren={onAnnuleren} />}
      </form>
      {vraag && (
        <Bevestiging
          kop={`Ging de brief op ${datum(dag)} op de post?`}
          niveau={3}
          ja="Ja, verbeter de dag"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(dagveld);
          }}
        >
          {dag < nu.bekendgemaaktOp
            ? `De zes weken voor bezwaar beginnen dan eerder. De inwoner heeft dus korter de tijd: de laatste dag was ${datum(nu.bezwaarTot)}, en die komt eerder te liggen.`
            : `De zes weken voor bezwaar beginnen dan later. De laatste dag was ${datum(nu.bezwaarTot)}, en die schuift op.`}{' '}
          De inwoner krijgt hier geen bericht van. In het portaal staan de nieuwe en de oude dag.
        </Bevestiging>
      )}
    </>
  );
}
