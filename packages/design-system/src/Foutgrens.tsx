import { Component, type ReactNode } from 'react';

// Een fout tijdens het tekenen laat React de hele pagina weghalen. Deze grens vangt hem op en toont in plaats daarvan wat de
// app meegeeft: een uitleg en een weg terug. React schrijft de fout zelf naar de console; de gebruiker ziet hem niet.

export interface FoutgrensProps {
  /** Wat er staat als een onderdeel hierbinnen niet te tekenen is. */
  bijFout: ReactNode;
  children: ReactNode;
}

export class Foutgrens extends Component<FoutgrensProps, { readonly kapot: boolean }> {
  override state = { kapot: false };

  static getDerivedStateFromError() {
    return { kapot: true };
  }

  override render() {
    return this.state.kapot ? this.props.bijFout : this.props.children;
  }
}
