import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import type { Handeling } from './bff/handeling';
import { useBijstandshandeling } from './Bijstandhandeling';
import { datum } from './opmaak';
import { GEEN_DAG } from './Invoervelden';
import { Verzendingformulier } from './Verzendingformulier';

// Een vastgesteld besluit per post versturen, voor de inwoner die niet voor berichten via het portaal koos (R-068 van inkomen). De consulent drukt de brief
// af en legt vast op welke dag ze op de post ging; pas dan is het besluit bekendgemaakt. Het systeem verstuurt zelf niets.

export function BijstandBesluitVersturen<T>({
  verstuur,
  uiterlijk,
  onVastgelegd,
}: {
  /** Legt de dag vast; het eerste besluit en een later besluit hebben elk hun eigen route. */
  verstuur: (dag: string) => Promise<Handeling<T>>;
  /** Bij niet behandelen: de laatste dag om het besluit bekend te maken (Awb 4:5 lid 4). */
  uiterlijk: string | null;
  onVastgelegd: (besluit: T, bericht: string) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(['dag']);

  async function legVast(dag: string) {
    const besluit = await doe(
      () => verstuur(dag),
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
        {uiterlijk !== null && (
          <Mededeling>
            <strong>Verstuur deze brief uiterlijk op {datum(uiterlijk)}.</strong> Een besluit om een aanvraag niet te
            behandelen moet binnen vier weken na de laatste dag voor de stukken bekend zijn (Algemene wet bestuursrecht,
            art. 4:5).
          </Mededeling>
        )}
        <Button purpose="secondary" onClick={() => window.print()}>
          Brief afdrukken
        </Button>
      </Kaart>
      <Verzendingformulier
        variant="overzicht"
        verstuurd="het besluit"
        gevolg="Vanaf de dag erna loopt de termijn van zes weken voor bezwaar."
        achteraf="Klopt de dag later niet, dan kun je haar verbeteren. De eerste dag blijft zichtbaar."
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
