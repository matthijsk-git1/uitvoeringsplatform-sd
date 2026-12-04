import type { ReactNode } from 'react';
import './mededeling.css';

// Een mededeling: een blok tekst dat opvalt, zoals een uitleg die bij het hele scherm hoort, een bevestiging of een
// fout. De soort bepaalt alleen de opmaak; de tekst zegt zelf wat er aan de hand is (WCAG 1.4.1). Een rol geeft
// de app alleen mee als de mededeling verschijnt na een handeling of bij het laden: `alert` voor een fout,
// `status` voor een bevestiging. Een live-gebied dat al op het scherm staat en later tekst krijgt, maakt de app
// zelf, met de mededeling erin.

export type Mededelingsoort = 'neutraal' | 'info' | 'fout';

export interface MededelingProps {
  soort?: Mededelingsoort;
  rol?: 'alert' | 'status';
  children: ReactNode;
}

export function Mededeling({ soort = 'info', rol, children }: MededelingProps) {
  return (
    <div className={`uitvoeringsplatform-mededeling uitvoeringsplatform-mededeling--${soort}`} role={rol}>
      {children}
    </div>
  );
}
