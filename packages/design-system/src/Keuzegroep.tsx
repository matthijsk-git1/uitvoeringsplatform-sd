import type { ReactNode } from 'react';
import './keuzegroep.css';

// Een keuzegroep: één keuze uit een paar vaste waarden, als keuzerondjes in een fieldset met een legenda (ADR-0007:
// NL Design System heeft nog geen kandidaat voor formuliervelden, dus semantische HTML op de tokens, zoals Veld). De
// uitleg en de fout staan onder de legenda en beschrijven de groep. Alleen voor een korte lijst; een lange lijst is
// een ander patroon.

export interface Keuze<W extends string> {
  waarde: W;
  label: ReactNode;
}

export interface KeuzegroepProps<W extends string> {
  /** De naam van de keuzerondjes; de uitleg en de fout krijgen `<id>-uitleg` en `<id>-fout`. */
  id: string;
  legenda: ReactNode;
  /** Standaard onder elkaar. Horizontale keuzes lopen bij weinig ruimte door op de volgende regel. */
  indeling?: 'verticaal' | 'horizontaal';
  /** Schakel alle keuzerondjes tegelijk uit. */
  uitgeschakeld?: boolean;
  uitleg?: ReactNode;
  /** Wat er mis is met de keuze, bijvoorbeeld dat er nog niets is gekozen. */
  fout?: ReactNode;
  opties: readonly Keuze<W>[];
  /** De gekozen waarde; undefined als er nog niets is gekozen. */
  gekozen: W | undefined;
  onKies: (waarde: W) => void;
}

const heeft = (inhoud: ReactNode): boolean =>
  inhoud !== undefined && inhoud !== null && inhoud !== false && inhoud !== '';

export function Keuzegroep<W extends string>({
  id,
  legenda,
  indeling = 'verticaal',
  uitgeschakeld,
  uitleg,
  fout,
  opties,
  gekozen,
  onKies,
}: KeuzegroepProps<W>) {
  const uitlegId = heeft(uitleg) ? `${id}-uitleg` : undefined;
  const foutId = heeft(fout) ? `${id}-fout` : undefined;
  const beschrijving = [uitlegId, foutId].filter(Boolean).join(' ');

  return (
    <fieldset
      className={`uitvoeringsplatform-keuzegroep${indeling === 'horizontaal' ? ' uitvoeringsplatform-keuzegroep--horizontaal' : ''}`}
      disabled={uitgeschakeld}
      {...(beschrijving ? { 'aria-describedby': beschrijving } : {})}
    >
      <legend>{legenda}</legend>
      {uitlegId && (
        <p id={uitlegId} className="uitvoeringsplatform-keuzegroep__uitleg">
          {uitleg}
        </p>
      )}
      {foutId && (
        <p id={foutId} className="uitvoeringsplatform-keuzegroep__fout">
          {fout}
        </p>
      )}
      {opties.map((optie) => (
        <label key={optie.waarde} className="uitvoeringsplatform-keuzegroep__optie">
          <input
            type="radio"
            name={id}
            value={optie.waarde}
            checked={gekozen === optie.waarde}
            onChange={() => onKies(optie.waarde)}
          />{' '}
          {optie.label}
        </label>
      ))}
    </fieldset>
  );
}
