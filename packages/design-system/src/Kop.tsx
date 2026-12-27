import type { ReactNode } from 'react';
import './kop.css';

// De kop boven elk scherm van een app: wie en waar (titel), de domeinen waarin je werkt, de handelingen die overal
// gelden, zoals uitloggen, en de navigatie tussen de schermen. Een `header` (landmark banner) met per soort links een
// `nav` met een eigen naam. De titel is geen kop: de kop van niveau 1 hoort bij het scherm zelf.

export interface Koplink {
  tekst: string;
  href: string;
  /** Dit is het scherm (`aria-current="page"`) of het domein (`aria-current="true"`) dat nu open is. */
  huidig?: boolean;
}

export interface KopProps {
  /** Zoals "Vlietdorp · Werkplek Wmo". */
  titel: ReactNode;
  /** Een korte regel onder de titel. */
  toelichting?: ReactNode;
  /** De domeinen waarin je werkt. Alleen te zien als er iets te kiezen valt: vanaf twee. */
  domeinen?: readonly Koplink[];
  /** De naam van die keuze voor schermlezers. */
  domeinenLabel?: string;
  /** Zonder links geen `nav`. */
  navigatie?: readonly Koplink[];
  /** De naam van de navigatie voor schermlezers. */
  navigatieLabel?: string;
  /** Handelingen rechts in de kop, zoals de knop Uitloggen. */
  children?: ReactNode;
}

function Links({ links, huidig }: { links: readonly Koplink[]; huidig: 'page' | 'true' }) {
  return (
    <ul>
      {links.map((link) => (
        <li key={link.href}>
          <a href={link.href} aria-current={link.huidig ? huidig : undefined}>
            {link.tekst}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Kop({
  titel,
  toelichting,
  domeinen = [],
  domeinenLabel = 'Domeinen',
  navigatie = [],
  navigatieLabel = 'Hoofdnavigatie',
  children,
}: KopProps) {
  return (
    <header className="uitvoeringsplatform-kop">
      <div className="uitvoeringsplatform-kop__balk">
        <div className="uitvoeringsplatform-kop__wie">
          <p className="uitvoeringsplatform-kop__titel">{titel}</p>
          {toelichting !== undefined && <p className="uitvoeringsplatform-kop__toelichting">{toelichting}</p>}
        </div>
        {domeinen.length > 1 && (
          <nav aria-label={domeinenLabel} className="uitvoeringsplatform-kop__domeinen">
            <Links links={domeinen} huidig="true" />
          </nav>
        )}
        {children !== undefined && <div className="uitvoeringsplatform-kop__acties">{children}</div>}
        {navigatie.length > 0 && (
          <nav aria-label={navigatieLabel} className="uitvoeringsplatform-kop__navigatie">
            <Links links={navigatie} huidig="page" />
          </nav>
        )}
      </div>
    </header>
  );
}
