import { Veld } from '@uitvoeringsplatform/design-system/veld';

// Een dag in een formulier: de datumkiezer van de browser, als JJJJ-MM-DD, of leeg zolang er geen hele datum staat.

export const Datumveld = ({
  id,
  label,
  uitleg,
  fout,
  waarde,
  onWijzig,
}: {
  id: string;
  label: string;
  uitleg?: string;
  fout: string | undefined;
  waarde: string;
  onWijzig: (waarde: string) => void;
}) => (
  <Veld id={id} label={label} uitleg={uitleg} fout={fout}>
    {(koppeling) => <input {...koppeling} type="date" value={waarde} onChange={(e) => onWijzig(e.target.value)} />}
  </Veld>
);

/** Een bedrag in euro's; `leesBedrag` maakt er centen van. */
export const Bedragveld = ({ id, label, uitleg, fout, waarde, onWijzig }: Parameters<typeof Datumveld>[0]) => (
  <Veld id={id} label={label} uitleg={uitleg ?? 'In euro’s, bijvoorbeeld 1.448,05.'} fout={fout}>
    {(koppeling) => (
      <input
        {...koppeling}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={waarde}
        onChange={(e) => onWijzig(e.target.value)}
      />
    )}
  </Veld>
);

/** Een percentage met hoogstens twee cijfers achter de komma, of een heel getal. */
export const Getalveld = ({ id, label, uitleg, fout, waarde, onWijzig }: Parameters<typeof Datumveld>[0]) => (
  <Veld id={id} label={label} uitleg={uitleg} fout={fout}>
    {(koppeling) => (
      <input
        {...koppeling}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={waarde}
        onChange={(e) => onWijzig(e.target.value)}
      />
    )}
  </Veld>
);

export const GEEN_BEDRAG = 'Vul een bedrag in, bijvoorbeeld 1.448,05.';
export const GEEN_DAG = 'Vul een bestaande dag in.';

/** De reden van een voorstel of een afwijzing: 1 tot 1000 tekens (R-079). */
export const Redenveld = ({ id, label, uitleg, fout, waarde, onWijzig }: Parameters<typeof Datumveld>[0]) => (
  <Veld id={id} label={label} uitleg={uitleg} fout={fout}>
    {(koppeling) => (
      <textarea {...koppeling} rows={3} maxLength={1000} value={waarde} onChange={(e) => onWijzig(e.target.value)} />
    )}
  </Veld>
);

export const GEEN_REDEN = 'Vul een reden in.';
