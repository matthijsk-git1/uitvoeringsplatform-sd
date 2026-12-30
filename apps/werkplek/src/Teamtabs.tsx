import { metPeildatum } from './adres';
import type { Stapdomein } from './bff/stappen';
import { Tabbladen } from './Tabbladen';

const LIJST: Record<Stapdomein, { naam: string; pad: string }> = {
  Wmo: { naam: 'Meldingen', pad: '/team' },
  Jeugd: { naam: 'Aanvragen', pad: '/jeugd/team' },
  'Bijzondere bijstand': { naam: 'Aanvragen', pad: '/bijstand/team' },
};

/** Het adres van "Waar ligt het werk" in dit domein; de zaken in een stap staan eronder. */
export const stappenpad = (domein: Stapdomein): string => `${LIJST[domein].pad}/waar-ligt-het-werk`;

/** De twee kanten van het teamwerk: welke zaken er zijn, en in welke stap ze liggen (ADR-0053). Elk een eigen adres met een eigen raadpleging. */
export function Teamtabs({
  domein,
  huidig,
  peildatum,
}: {
  domein: Stapdomein;
  huidig: 'lijst' | 'stappen';
  /** Alleen bij de Wmo. */
  peildatum?: string | undefined;
}) {
  const { naam, pad } = LIJST[domein];
  return (
    <Tabbladen
      label="Onderdelen van de teamwerkvoorraad"
      tabbladen={[
        { naam, href: metPeildatum(pad, peildatum), huidig: huidig === 'lijst' },
        {
          naam: 'Waar ligt het werk',
          href: metPeildatum(stappenpad(domein), peildatum),
          huidig: huidig === 'stappen',
        },
      ]}
    />
  );
}
