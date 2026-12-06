import { type ReactNode, useId } from 'react';
import './kaart.css';

// Een kaart: een afgebakend blok met een eigen kop, zoals "Hulpvraag" of "Termijnen" op een zaak. Een `section`
// die zijn naam uit de kop haalt, zodat een schermlezer het blok als gebied vindt.

export interface KaartProps {
  titel: string;
  /** Het niveau van de kop; standaard 2, onder de kop van de pagina. */
  kopniveau?: 2 | 3 | 4;
  /** Een anker op de kaart, voor een link als `#kennisgeving`. */
  id?: string;
  children: ReactNode;
}

export function Kaart({ titel, kopniveau = 2, id, children }: KaartProps) {
  const kopId = useId();
  const Kop = `h${kopniveau}` as const;
  return (
    <section id={id} className="uitvoeringsplatform-kaart" aria-labelledby={kopId}>
      <Kop id={kopId} className="uitvoeringsplatform-kaart__kop">
        {titel}
      </Kop>
      {children}
    </section>
  );
}
