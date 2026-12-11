import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import type { Werkvoorraadregel } from './bff/werkvoorraad';
import { termijn } from './opmaak';

/**
 * Termijnstatus (R-002) als badge, met de uitleg van R-001 eronder. Loopt de beslistermijn (R-027), dan noemt de badge
 * haar; de uitleg komt dan van R-026.
 */
export function Termijn({ melding: m }: { melding: Werkvoorraadregel }) {
  return (
    <>
      {/* Geen badge als de termijn onbekend is; de kleur is extra, de tekst zegt het ook (WCAG 1.4.1). */}
      {m.termijnstatus && (
        <DataBadge
          className={`uitvoeringsplatform-termijn uitvoeringsplatform-termijn--${m.termijnstatus.replace(' ', '-')}`}
        >
          {m.termijn === 'beslistermijn' ? `beslistermijn: ${termijn(m)}` : termijn(m)}
        </DataBadge>
      )}
      <p className="uitvoeringsplatform-uitleg">{m.uitleg}</p>
    </>
  );
}
