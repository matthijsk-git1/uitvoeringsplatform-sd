import type { ReactNode } from 'react';
import './melding.css';

// Een melding: een blok tekst dat opvalt, zoals een uitleg die bij het hele scherm hoort, een bevestiging of een
// fout. De soort bepaalt alleen de opmaak; de tekst zegt zelf wat er aan de hand is (WCAG 1.4.1). Een rol geeft
// de app alleen mee als de melding verschijnt na een handeling of bij het laden: `alert` voor een fout,
// `status` voor een bevestiging. Een live-gebied dat al op het scherm staat en later tekst krijgt, maakt de app
// zelf, met de melding erin.

export type Meldingsoort = 'neutraal' | 'info' | 'fout';

export interface MeldingProps {
  soort?: Meldingsoort;
  rol?: 'alert' | 'status';
  children: ReactNode;
}

export function Melding({ soort = 'info', rol, children }: MeldingProps) {
  return (
    <div className={`uitvoeringsplatform-melding uitvoeringsplatform-melding--${soort}`} role={rol}>
      {children}
    </div>
  );
}
