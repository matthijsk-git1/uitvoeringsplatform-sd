import { metPeildatum } from './adres';
import { Tabbladen } from './Tabbladen';

/** De twee lijsten van de eigen werkvoorraad (R-004). Afgerond is een eigen adres: pas daar worden de afgeronde meldingen opgehaald. */
export function Werkvoorraadtabs({
  huidig,
  peildatum,
}: {
  huidig: 'Open' | 'Afgerond';
  peildatum: string | undefined;
}) {
  return (
    <Tabbladen
      label="Lijsten van de werkvoorraad"
      tabbladen={[
        { naam: 'Open', href: metPeildatum('/', peildatum), huidig: huidig === 'Open' },
        { naam: 'Afgerond', href: metPeildatum('/afgerond', peildatum), huidig: huidig === 'Afgerond' },
      ]}
    />
  );
}
