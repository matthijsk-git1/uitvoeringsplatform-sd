import type { ReactNode } from 'react';
import './kop.css';

// De kop boven elk scherm van een app: wie en waar (titel), de navigatie tussen de schermen en de handelingen
// die overal gelden, zoals uitloggen. Een `header` (landmark banner) met een `nav` met een eigen naam. De titel is
// geen kop: de kop van niveau 1 hoort bij het scherm zelf.

export interface Koplink {
  tekst: string;
  href: string;
  /** Dit is het scherm dat nu open is (`aria-current="page"`). */
  huidig?: boolean;
}

export interface KopProps {
  /** Zoals "Vlietdorp · Werkplek Wmo". */
  titel: ReactNode;
  /** Een korte regel onder de titel. */
  toelichting?: ReactNode;
  /** Zonder links geen `nav`. */
  navigatie?: readonly Koplink[];
  /** De naam van de navigatie voor schermlezers. */
  navigatieLabel?: string;
  /** Handelingen rechts in de kop, zoals de knop Uitloggen. */
  children?: ReactNode;
}

export function Kop({ titel, toelichting, navigatie = [], navigatieLabel = 'Hoofdnavigatie', children }: KopProps) {
  return (
    <header className="uitvoeringsplatform-kop">
      <div
        className={`uitvoeringsplatform-kop__balk${navigatie.length === 0 ? ' uitvoeringsplatform-kop__balk--zonder-navigatie' : ''}`}
      >
        <div className="uitvoeringsplatform-kop__wie">
          <p className="uitvoeringsplatform-kop__titel">{titel}</p>
          {toelichting !== undefined && <p className="uitvoeringsplatform-kop__toelichting">{toelichting}</p>}
        </div>
        {navigatie.length > 0 && (
          <nav aria-label={navigatieLabel} className="uitvoeringsplatform-kop__navigatie">
            <ul>
              {navigatie.map((link) => (
                <li key={link.href}>
                  <a href={link.href} aria-current={link.huidig ? 'page' : undefined}>
                    {link.tekst}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {children !== undefined && <div className="uitvoeringsplatform-kop__acties">{children}</div>}
      </div>
    </header>
  );
}
