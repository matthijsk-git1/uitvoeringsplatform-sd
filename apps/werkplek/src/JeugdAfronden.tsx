import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { AFRONDINGSUITKOMSTEN, TOELICHTING_MAX } from './bff/jeugd';
import type { Afrondingsinvoer, Jeugdhandeling } from './bff/jeugdhandeling';
import { type Handelprops, hoofdletter, Knoppen, useHandeling } from './Jeugdhandeling';

// Hoe het met de toegekende hulp verder gaat als de toewijzing niet als bericht slaagde (R-044 en R-045 van jeugd; AUD-027 en AUD-028).
// Hetzelfde formulier bij het sluiten van een taak over de toewijzing en bij het zelf afronden: dan gaat ook het wachtende bericht weg.

export const AFRONDFORMULIER = 'toewijzing-afronden-formulier';

export function JeugdAfronden({
  zaak,
  onAfloop,
  onAnnuleren,
  titel,
  gevolg,
  misschienAangekomen = false,
  ja,
  stuur,
  tekst,
}: Handelprops & {
  onAnnuleren: () => void;
  titel: string;
  /** Wat er daarna niet meer kan, of niets. */
  gevolg?: string;
  /** Is van een eerdere poging niet bekend of het bericht aankwam (AUD-044)? */
  misschienAangekomen?: boolean;
  ja: string;
  stuur: (invoer: Afrondingsinvoer) => Promise<Jeugdhandeling<unknown>>;
  tekst: { gedaan: string; nietGedaan: string };
}) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(zaak.id, onAfloop);
  const [uitkomst, zetUitkomst] = useState('');
  const [toelichting, zetToelichting] = useState('');

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    void doe(() => stuur({ uitkomst, toelichting: toelichting.trim() }), tekst);
  }

  return (
    <form id={AFRONDFORMULIER} tabIndex={-1} ref={formulier} noValidate onSubmit={verstuur} aria-label={titel}>
      {gevolg && <Paragraph>{gevolg}</Paragraph>}
      {misschienAangekomen && (
        <Paragraph>
          De aanbieder kan het bericht al hebben: van een eerdere poging is niet bekend of het aankwam. Vraag het na bij
          de aanbieder.
        </Paragraph>
      )}
      {melding}
      <div data-veld="uitkomst">
        <Keuzegroep<string>
          id="toewijzing-uitkomst"
          legenda="Hoe gaat het verder met de hulp?"
          opties={AFRONDINGSUITKOMSTEN.map((u) => ({ waarde: u, label: hoofdletter(u) }))}
          gekozen={uitkomst || undefined}
          fout={foutBij('uitkomst')}
          onKies={zetUitkomst}
        />
      </div>
      <div data-veld="toelichting">
        <Veld
          id="toewijzing-toelichting"
          label="Toelichting"
          uitleg={`Wat is er geregeld, en met wie? Hoogstens ${TOELICHTING_MAX} tekens. De toelichting blijft bij het dossier staan.`}
          fout={foutBij('toelichting')}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={4}
              value={toelichting}
              readOnly={bezig}
              onChange={(e) => zetToelichting(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <Knoppen bezig={bezig} ja={ja} onAnnuleren={onAnnuleren} />
    </form>
  );
}
