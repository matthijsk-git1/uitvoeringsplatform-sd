import type { ReactNode } from 'react';
import './veld.css';

// Een formulierveld: label, uitleg, fout en het invoerelement, in die volgorde (ADR-0007: NL Design System heeft
// nog geen kandidaat voor formuliervelden, dus semantische HTML op de tokens). Het invoerelement maakt de app
// zelf (tekstvak, bestand, keuzevakje), zodat ref, waarde en gebeurtenissen bij de app blijven; het veld geeft
// de koppeling mee: het ID van het label, en `aria-describedby` naar de uitleg en de fout.

/** Wat het invoerelement van het veld krijgt, om te spreiden: `<textarea {...koppeling} />`. */
export interface Veldkoppeling {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

export interface VeldProps {
  /** Het ID van het invoerelement; de uitleg en de fout krijgen `<id>-uitleg` en `<id>-fout`. */
  id: string;
  /**
   * De tekst van het label, gekoppeld aan het invoerelement. Zonder label maakt de app het zelf, zoals een
   * keuzevakje binnen zijn eigen `<label>`.
   */
  label?: ReactNode;
  /** Uitleg bij het veld, onder het label. */
  uitleg?: ReactNode;
  /** Wat er mis is met de invoer; het invoerelement krijgt dan `aria-invalid`. */
  fout?: ReactNode;
  children: (koppeling: Veldkoppeling) => ReactNode;
}

const heeft = (inhoud: ReactNode): boolean =>
  inhoud !== undefined && inhoud !== null && inhoud !== false && inhoud !== '';

export function Veld({ id, label, uitleg, fout, children }: VeldProps) {
  const uitlegId = heeft(uitleg) ? `${id}-uitleg` : undefined;
  const foutId = heeft(fout) ? `${id}-fout` : undefined;
  const beschrijving = [uitlegId, foutId].filter(Boolean).join(' ');
  const koppeling: Veldkoppeling = { id };
  if (beschrijving) koppeling['aria-describedby'] = beschrijving;
  if (foutId) koppeling['aria-invalid'] = true;

  return (
    <div className="uitvoeringsplatform-veld">
      {heeft(label) && <label htmlFor={id}>{label}</label>}
      {uitlegId && (
        <p id={uitlegId} className="uitvoeringsplatform-veld__uitleg">
          {uitleg}
        </p>
      )}
      {foutId && (
        <p id={foutId} className="uitvoeringsplatform-veld__fout">
          {fout}
        </p>
      )}
      {children(koppeling)}
    </div>
  );
}
