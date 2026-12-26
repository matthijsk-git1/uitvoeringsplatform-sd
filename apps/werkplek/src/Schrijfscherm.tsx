import type { ReactNode } from 'react';
import { tijdstip } from './opmaak';
import './schrijfscherm.css';

// Een scherm waar de medewerker iets invult of beoordeelt, bij Wmo en Jeugd hetzelfde (AUD-068): het werk eerst, en ernaast wat er vastligt. Op
// een smal scherm staat het werk boven, want dat is ook de volgorde in de pagina.

export function Schrijfindeling({ children, ernaast }: { children: ReactNode; ernaast: ReactNode }) {
  return (
    <div className="schrijfindeling">
      <div className="schrijfindeling__werk">{children}</div>
      <div className="schrijfindeling__ernaast">{ernaast}</div>
    </div>
  );
}

/** Velden die bij elkaar horen naast elkaar, zoals twee datums; met `keuzes` groepen keuzerondjes. */
export function Veldenrij({ keuzes = false, children }: { keuzes?: boolean; children: ReactNode }) {
  return <div className={keuzes ? 'veldenrij veldenrij--keuzes' : 'veldenrij'}>{children}</div>;
}

/**
 * De knoppen onder een formulier, met wanneer er het laatst is opgeslagen. Op een hoog scherm blijft de balk onderin staan, zodat opslaan
 * altijd binnen bereik is. De uitkomst staat daarom in de balk: elders kan hij buiten beeld vallen.
 */
export function Opslagbalk({
  opgeslagenOp,
  gewijzigd,
  uitkomst,
  children,
}: {
  /** ISO-tijdstip, of null als er nog niets is opgeslagen. */
  opgeslagenOp: string | null;
  /** Staat er iets op het scherm dat nog niet is opgeslagen? */
  gewijzigd: boolean;
  uitkomst: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="opslagbalk">
      {uitkomst}
      <div className="opslagbalk__regel">
        {children}
        <span className="opslagbalk__stand">
          {gewijzigd
            ? 'Je wijzigingen zijn nog niet opgeslagen.'
            : opgeslagenOp === null
              ? 'Nog niet opgeslagen.'
              : `Opgeslagen op ${tijdstip(opgeslagenOp)}`}
        </span>
      </div>
    </div>
  );
}
