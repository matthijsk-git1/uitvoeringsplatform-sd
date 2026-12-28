import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useRef, useState } from 'react';
import type { Jeugdzaak } from './bff/jeugd';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Veldfout, veldfoutBij, type Veldnaam, watOntbreekt, weigering } from './jeugdeisen';

// Wat elke handeling op een aanvraag voor jeugdhulp in de werkplek deelt: één tegelijk, de fout van de API bij het veld, en
// daarna de aanvraag opnieuw.

export const hoofdletter = (tekst: string): string => tekst.charAt(0).toUpperCase() + tekst.slice(1);

export interface Handelprops {
  zaak: Jeugdzaak;
  /** De handeling is klaar, of niet zeker: het scherm zegt dit en haalt de aanvraag opnieuw op. */
  onAfloop: (bericht: { soort: 'info' | 'fout'; tekst: string }) => void;
}

/** Eén handeling tegelijk; een invoerfout en "bezet" laten het formulier open, met wat er mis is. */
export function useHandeling(aanvraag: string, onAfloop: Handelprops['onAfloop']) {
  const [bezig, zetBezig] = useState(false);
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [mededeling, zetMededeling] = useState('');
  const formulier = useRef<HTMLFormElement>(null);

  /** Geeft terug of het formulier dicht kan. */
  async function doe(
    werk: () => Promise<Jeugdhandeling<unknown>>,
    { gedaan, nietGedaan }: { gedaan: string; nietGedaan: string },
  ): Promise<boolean> {
    // De knop blijft bij aria-disabled te gebruiken; blokkeer ook een tweede klik.
    if (bezig) return false;
    zetBezig(true);
    zetVeldfout(undefined);
    zetMededeling('');
    const uitkomst = await werk().catch(() => undefined);
    zetBezig(false);
    if (uitkomst === undefined) {
      zetMededeling(`${nietGedaan}. Probeer het opnieuw.`);
      return false;
    }
    if (uitkomst.soort === 'gedaan') {
      onAfloop({ soort: 'info', tekst: gedaan });
      return true;
    }
    if (uitkomst.soort === 'ongeldig') {
      const fout = veldfoutBij(uitkomst.reden);
      zetVeldfout(fout);
      const uitleg = uitkomst.reden === 'onvolledig' ? `. ${watOntbreekt(uitkomst.ontbreekt)}` : `: ${uitkomst.reden}.`;
      zetMededeling(`${nietGedaan}${fout ? '. Kijk bij het veld wat er mis is.' : uitleg}`);
      if (fout) {
        const veld = formulier.current?.querySelector(`[data-veld="${fout.veld}"]`);
        veld?.querySelector<HTMLElement>('input, textarea')?.focus();
      }
      return false;
    }
    const tekst = weigering(uitkomst, nietGedaan);
    if (uitkomst.soort === 'bezet') {
      zetMededeling(tekst);
      return false;
    }
    onAfloop({ soort: 'fout', tekst });
    return true;
  }

  const foutBij = (veld: Veldnaam) => (veldfout?.veld === veld ? veldfout.tekst : undefined);
  const melding: ReactNode = mededeling && (
    <Mededeling soort="fout" rol="alert">
      {mededeling}
    </Mededeling>
  );
  return { bezig, doe, foutBij, melding, formulier };
}

/**
 * Een knop die ter plekke een formulier of een bevestiging opent. De knop verdwijnt dan, dus de focus gaat mee, en bij annuleren weer
 * terug (WCAG 2.4.3). Een bevestiging pakt de focus zelf; dan is er geen `formulier`.
 */
export function Openklapper({
  id,
  knop,
  naam,
  formulier,
  mag = true,
  onAfloop,
  children,
}: {
  id: string;
  knop: string;
  /** Een langere naam voor de knop, als de tekst alleen niet genoeg zegt. */
  naam?: string;
  /** Het ID van het formulier. */
  formulier?: string;
  /** Of de handeling nu kan; anders staat er geen knop. */
  mag?: boolean;
  onAfloop: Handelprops['onAfloop'];
  children: (sluiten: { onAfloop: Handelprops['onAfloop']; onAnnuleren: () => void }) => ReactNode;
}) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  if (open) {
    return children({
      onAfloop: (bericht) => {
        zetOpen(false);
        onAfloop(bericht);
      },
      onAnnuleren: () => {
        zetOpen(false);
        focusNa(id);
      },
    });
  }
  if (!mag) return null;
  return (
    <Button
      id={id}
      purpose="secondary"
      aria-label={naam}
      onClick={() => {
        zetOpen(true);
        if (formulier !== undefined) focusNa(formulier);
      }}
    >
      {knop}
    </Button>
  );
}

export const Knoppen = ({ bezig, ja, onAnnuleren }: { bezig: boolean; ja: string; onAnnuleren: () => void }) => (
  <div className="uitvoeringsplatform-verslag__knoppen">
    <Button type="submit" purpose="primary" disabled={bezig}>
      {ja}
    </Button>
    <Button type="button" purpose="secondary" disabled={bezig} onClick={() => !bezig && onAnnuleren()}>
      Annuleren
    </Button>
  </div>
);
