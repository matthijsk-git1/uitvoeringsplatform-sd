import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import type { ReactNode } from 'react';

/**
 * De plek waar staat wat een handeling opleverde. Geef hem na de handeling de focus (`useFocusNa`): de browser schuift
 * hem dan in beeld, ook als de knop onderaan een lang scherm stond of met de handeling verdween (WCAG 2.4.3; AUD-056).
 * Het statusgebied staat er altijd, zodat een schermlezer een nieuwe melding voorleest.
 */
export function Uitkomstplek({ id, bericht, children }: { id: string; bericht: string; children?: ReactNode }) {
  return (
    <div id={id} tabIndex={-1}>
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
      {children}
    </div>
  );
}
