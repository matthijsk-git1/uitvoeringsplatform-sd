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
      <TermijnBadge melding={m} />
      <p className="uitvoeringsplatform-uitleg">{m.uitleg}</p>
    </>
  );
}

/** De badge, in elke lijst en op de zaak gelijk. Bij Jeugd loopt er maar één termijn; die krijgt geen naam ervoor. */
export function TermijnBadge({
  melding: m,
}: {
  melding: Pick<Werkvoorraadregel, 'termijnstatus' | 'resterendeDagen'> & Partial<Pick<Werkvoorraadregel, 'termijn'>>;
}) {
  if (!m.termijnstatus) return null;
  return (
    <DataBadge
      className={`uitvoeringsplatform-termijn uitvoeringsplatform-termijn--${m.termijnstatus.replace(' ', '-')}`}
    >
      {m.termijn === 'beslistermijn' ? `beslistermijn: ${termijn(m)}` : termijn(m)}
    </DataBadge>
  );
}
