import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useRef, useState } from 'react';
import type { Handeling } from './bff/handeling';
import { bijstandsfout, bijstandsweigering, type Veldfout } from './bijstandeisen';

// Wat elk formulier bij bijzondere bijstand deelt, zoals `Jeugdhandeling.tsx` bij Jeugd: één handeling tegelijk, eerst wat het scherm zelf ziet, dan de
// fout van de API bij het veld, en de focus op het eerste veld met een fout.

export interface Bericht {
  soort: 'info' | 'fout';
  tekst: string;
}

/**
 * `V` zijn de velden van dit formulier; elk staat in `<div data-veld="...">`. Bij een fout blijft het formulier open met wat er is ingevuld.
 * `nietGevonden` is wat een 404 betekent, als het niet over een toegewezen aanvraag gaat; `onzeker` wat te doen zonder duidelijk antwoord, als opnieuw
 * versturen kan.
 */
export function useBijstandshandeling<V extends string>(velden: readonly V[], nietGevonden?: string, onzeker?: string) {
  const [bezig, zetBezig] = useState(false);
  const [fouten, zetFouten] = useState<Partial<Record<V, string>>>({});
  const [mededeling, zetMededeling] = useState('');
  const formulier = useRef<HTMLFormElement>(null);

  function toon(nieuw: Partial<Record<V, string>>, tekst: string) {
    zetFouten(nieuw);
    zetMededeling(tekst);
    const eerste = velden.find((v) => nieuw[v]);
    formulier.current
      ?.querySelector<HTMLElement>(
        eerste === undefined ? '[data-melding]' : `[data-veld="${eerste}"] :is(input, textarea, select)`,
      )
      ?.focus();
  }

  /** Stuurt alleen als het scherm zelf niets mist. Geeft het antwoord van de API, of undefined als het niet is gelukt. */
  async function doe<T>(
    werk: () => Promise<Handeling<T>>,
    nietGedaan: string,
    eigenFouten: Partial<Record<V, string>> = {},
  ): Promise<T | undefined> {
    // De knop blijft bij aria-disabled te gebruiken; blokkeer ook een tweede klik.
    if (bezig) return undefined;
    if (velden.some((v) => eigenFouten[v])) {
      toon(eigenFouten, `${nietGedaan}. Kijk bij de velden wat er mis is.`);
      return undefined;
    }
    zetBezig(true);
    zetFouten({});
    zetMededeling('');
    const uitkomst = await werk().catch(() => undefined);
    zetBezig(false);
    if (uitkomst?.soort === 'gedaan') return uitkomst.antwoord;
    if (uitkomst?.soort === 'ongeldig') {
      const fout: Veldfout | undefined = bijstandsfout(uitkomst.reden);
      const veld = velden.find((v) => v === fout?.veld);
      toon(
        veld && fout ? ({ [veld]: fout.tekst } as Partial<Record<V, string>>) : {},
        veld
          ? `${nietGedaan}. Kijk bij het veld wat er mis is.`
          : `${nietGedaan}. ${fout?.tekst ?? 'De invoer klopt niet.'}`,
      );
      return undefined;
    }
    if (uitkomst?.soort === 'onzeker' && onzeker !== undefined) {
      toon({}, onzeker);
      return undefined;
    }
    toon({}, uitkomst ? bijstandsweigering(uitkomst, nietGedaan, nietGevonden) : `${nietGedaan}. Probeer het opnieuw.`);
    return undefined;
  }

  /** Tijdens het versturen verandert er niets: een wijziging van dat moment hoort niet bij het antwoord en zou stil verdwijnen. */
  const tenzijBezig =
    <W,>(zet: (waarde: W) => void) =>
    (waarde: W): void => {
      if (!bezig) zet(waarde);
    };

  const melding = (
    <div data-melding tabIndex={-1}>
      {mededeling && (
        <Mededeling soort="fout" rol="alert">
          {mededeling}
        </Mededeling>
      )}
    </div>
  );
  return { bezig, doe, tenzijBezig, foutBij: (veld: V): string | undefined => fouten[veld], melding, formulier };
}
