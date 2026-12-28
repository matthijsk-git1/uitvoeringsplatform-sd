import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { type Bijstandsbeoordeling, legMeldingVast } from './bff/bijstandsbeoordeling';
import type { Blokprops } from './BijstandbeoordelingScherm';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { isVastgesteld } from './opmaak-bijstand';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Of de aanvraag op tijd was (R-064 van inkomen), en een eerdere melding van de inwoner (R-060). Te laat is nooit vanzelf een afwijzing: dan komt er bij de
// beoordeling een vraag bij.

const KNOP = 'melding-vastleggen';
const FORMULIER = 'melding-formulier';

function opTijdInWoorden(opTijd: Bijstandsbeoordeling['opTijd']): string {
  if (opTijd === null) return 'Dat is te zeggen als het besluit van de Raad is overgenomen.';
  const tot = opTijd.uiterlijk === null ? '' : ` Dat kon tot en met ${datum(opTijd.uiterlijk)}.`;
  switch (opTijd.uitkomst) {
    case 'op tijd':
      return `De inwoner was op tijd.${tot}`;
    case 'te laat':
      return `De inwoner was te laat.${tot} Beoordeel of de omstandigheden toch een uitzondering vragen.`;
    case 'geen termijn ingesteld':
      return 'Voor deze gemeente is geen termijn vastgelegd. Beoordeel zelf of de aanvraag op tijd was.';
  }
}

export function BijstandOpTijd(props: Blokprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const { opTijd, melding } = props.beoordeling;
  return (
    <Kaart variant="overzicht" titel="Op tijd aangevraagd">
      <Paragraph>{opTijdInWoorden(opTijd)}</Paragraph>
      {melding !== null && (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Eerder gemeld op</dt>
          <dd>{datum(melding.gemeldOp)}</dd>
          <dt>Blijkt uit</dt>
          <dd>{melding.reden}</dd>
        </dl>
      )}
      {open ? (
        <Formulier
          {...props}
          onVastgelegd={(beoordeling, bericht) => {
            zetOpen(false);
            props.onVastgelegd(beoordeling, bericht);
          }}
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        />
      ) : isVastgesteld(props.beoordeling.zaakkop) ? null : (
        <Button
          id={KNOP}
          purpose="secondary"
          onClick={() => {
            zetOpen(true);
            focusNa(FORMULIER);
          }}
        >
          {melding === null ? 'Eerdere melding vastleggen' : 'Eerdere melding veranderen'}
        </Button>
      )}
    </Kaart>
  );
}

const VELDEN = ['gemeldOp', 'reden'] as const;

function Formulier({ beoordeling, onVastgelegd, onAnnuleren }: Blokprops & { onAnnuleren: () => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const [gemeldOp, zetGemeldOp] = useState('');
  const [reden, zetReden] = useState('');
  useWaarschuwBijVertrek(gemeldOp !== '' || reden !== '');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () => legMeldingVast(beoordeling.aanvraag, { gemeldOp, reden }),
      'De eerdere melding is niet vastgelegd',
      {
        ...(gemeldOp === '' && { gemeldOp: GEEN_DAG }),
        ...(reden.trim() === '' && { reden: 'Schrijf waar dat uit blijkt.' }),
      },
    );
    if (klaar) onVastgelegd(klaar, 'De eerdere melding is vastgelegd.');
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label="Eerdere melding vastleggen"
    >
      <Paragraph>
        Meldde de inwoner zich al vóór de aanvraag, dan telt die dag om te bepalen of het op tijd was.
      </Paragraph>
      {melding}
      <div data-veld="gemeldOp">
        <Datumveld
          id="melding-dag"
          label="Dag van de melding"
          fout={foutBij('gemeldOp')}
          waarde={gemeldOp}
          onWijzig={tenzijBezig(zetGemeldOp)}
        />
      </div>
      <div data-veld="reden">
        <Veld
          id="melding-reden"
          label="Waar blijkt dat uit?"
          uitleg="Bijvoorbeeld een telefoonnotitie. Schrijf niets over de rechtszaak."
          fout={foutBij('reden')}
        >
          {(koppeling) => (
            <textarea {...koppeling} rows={3} value={reden} onChange={(e) => tenzijBezig(zetReden)(e.target.value)} />
          )}
        </Veld>
      </div>
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
