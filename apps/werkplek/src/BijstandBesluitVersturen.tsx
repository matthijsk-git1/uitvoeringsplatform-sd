import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { type Bijstandsbesluit, legBijstandsverzendingVast } from './bff/bijstandsbesluit';
import { useBijstandshandeling } from './Bijstandhandeling';
import { datum } from './opmaak';
import { GEEN_DAG } from './Invoervelden';
import { Verzendingformulier } from './Verzendingformulier';

// Een vastgesteld besluit per post versturen, voor de inwoner die niet voor berichten via het portaal koos (R-068 van inkomen). De consulent drukt de brief
// af en legt vast op welke dag ze op de post ging; pas dan is het besluit bekendgemaakt. Het systeem verstuurt zelf niets.

export function BijstandBesluitVersturen({
  aanvraag,
  onVastgelegd,
}: {
  aanvraag: string;
  onVastgelegd: (besluit: Bijstandsbesluit, bericht: string) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(['dag']);

  async function legVast(dag: string) {
    const besluit = await doe(
      () => legBijstandsverzendingVast(aanvraag, dag),
      'De verzending is niet vastgelegd',
      dag === '' ? { dag: GEEN_DAG } : {},
    );
    if (besluit) {
      onVastgelegd(besluit, `Vastgelegd: het besluit is verstuurd op ${datum(dag)}. Daarmee is het bekendgemaakt.`);
    }
  }

  return (
    <>
      <Kaart variant="overzicht" titel="Brief afdrukken">
        <p className="uitvoeringsplatform-uitleg">
          De inwoner krijgt geen berichten via het portaal. Druk de brief af en stuur hem per post. Er staat geen adres
          in: zoek dat op in de BRP.
        </p>
        <Button purpose="secondary" onClick={() => window.print()}>
          Brief afdrukken
        </Button>
      </Kaart>
      <Verzendingformulier
        variant="overzicht"
        verstuurd="het besluit"
        gevolg="Vanaf de dag erna loopt de termijn van zes weken voor bezwaar."
        bezig={bezig}
        fout={foutBij('dag')}
        mededeling={melding}
        formulier={formulier}
        onLeeg={() => void legVast('')}
        onVastleggen={legVast}
      />
    </>
  );
}
