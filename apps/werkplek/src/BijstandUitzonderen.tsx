import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { type UitgezonderdDossier, zonderDossierUit } from './bff/bijstandsvernietiging';
import { REDEN_UITZONDERING_MAX } from './bff/vernietigingslijst';
import { useBijstandshandeling } from './Bijstandhandeling';
import { Datumveld } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Een dossier uitzonderen van vernietigen, of de laatste dag van een uitzondering wijzigen (R-073 van inkomen; V-I31 en V-I35). Beide leggen een nieuw oordeel vast,
// met een eigen reden en een laatste dag na vandaag; wat er stond, blijft bewaard.

export const DOSSIER_NIET_GEVONDEN = 'Dit dossier is niet gevonden, of het is niet meer van jouw team';

interface Props {
  dossier: { id: string; zaaknummer: string };
  akkoordVervalt?: boolean;
  /** Staat er al een uitzondering, dan wijzigt dit formulier haar laatste dag. */
  huidig?: UitgezonderdDossier;
  onKlaar: (bericht: string) => void;
  onAnnuleren: () => void;
}

export function BijstandUitzonderen({ dossier, akkoordVervalt = false, huidig, onKlaar, onAnnuleren }: Props) {
  const { id, zaaknummer } = dossier;
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(
    ['reden', 'einddatum'],
    DOSSIER_NIET_GEVONDEN,
  );
  const [reden, zetReden] = useState('');
  const [einddatum, zetEinddatum] = useState(huidig?.uitgezonderdTotEnMet ?? '');
  useWaarschuwBijVertrek(reden !== '');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const schoon = reden.trim();
    const klaar = await doe(
      () => zonderDossierUit(id, { reden: schoon, einddatum, ...(huidig && { vervangt: huidig.uitzondering }) }),
      huidig ? 'De laatste dag is niet gewijzigd' : 'Het dossier is niet uitgezonderd',
      {
        ...(schoon === '' && {
          reden: huidig
            ? 'Schrijf waarom de laatste dag verandert.'
            : 'Schrijf waarom het dossier langer moet blijven.',
        }),
        ...(schoon.length > REDEN_UITZONDERING_MAX && {
          reden: `De reden heeft hoogstens ${REDEN_UITZONDERING_MAX} tekens.`,
        }),
        ...(einddatum === '' && { einddatum: 'Vul in tot en met welke dag het dossier blijft.' }),
      },
    );
    if (klaar) {
      onKlaar(
        `Dossier ${zaaknummer} blijft tot en met ${datum(klaar.uitgezonderdTotEnMet)}. Daarna staat het weer op de lijst.`,
      );
    }
  }

  return (
    <form
      ref={formulier}
      className="bijstand__rekenen"
      noValidate
      aria-label={
        huidig ? `Andere laatste dag voor dossier ${zaaknummer}` : `Dossier ${zaaknummer} uitzonderen van vernietigen`
      }
      onSubmit={(e) => void verstuur(e)}
    >
      <Paragraph>
        {huidig
          ? 'Kies een eerdere of een latere dag. De vorige reden blijft bewaard, maar staat niet meer in dit overzicht.'
          : 'Het dossier gaat van de lijst. Na de laatste dag staat het er weer op en beoordeel je het opnieuw.'}
        {akkoordVervalt && ' Je akkoord vervalt.'}
      </Paragraph>
      {melding}
      <div data-veld="reden">
        <Veld
          id="uitzonderen-reden"
          label="Reden"
          uitleg={`${huidig ? 'Waarom verandert de laatste dag?' : 'Waarom moet het dossier langer blijven?'} Schrijf niets over de inwoner. Hoogstens ${REDEN_UITZONDERING_MAX} tekens.`}
          fout={foutBij('reden')}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={3}
              value={reden}
              readOnly={bezig}
              onChange={(e) => tenzijBezig(zetReden)(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <div data-veld="einddatum">
        <Datumveld
          id="uitzonderen-einddatum"
          label="Laatste dag"
          uitleg="Tot en met deze dag blijft het dossier. Kies een dag na vandaag."
          fout={foutBij('einddatum')}
          waarde={einddatum}
          onWijzig={tenzijBezig(zetEinddatum)}
        />
      </div>
      <Knoppen bezig={bezig} ja={huidig ? 'Laatste dag wijzigen' : 'Dossier uitzonderen'} onAnnuleren={onAnnuleren} />
    </form>
  );
}
