import { metPeildatum } from './adres';
import { Tabbladen } from './Tabbladen';

/** De twee kanten van het teamwerk: welke meldingen er zijn, en in welke stap ze liggen (R-083). Elk een eigen adres met een eigen raadpleging. */
export function Teamtabs({
  huidig,
  peildatum,
}: {
  huidig: 'Meldingen' | 'Waar ligt het werk';
  peildatum: string | undefined;
}) {
  return (
    <Tabbladen
      label="Onderdelen van de teamwerkvoorraad"
      tabbladen={[
        { naam: 'Meldingen', href: metPeildatum('/team', peildatum), huidig: huidig === 'Meldingen' },
        {
          naam: 'Waar ligt het werk',
          href: metPeildatum('/team/waar-ligt-het-werk', peildatum),
          huidig: huidig === 'Waar ligt het werk',
        },
      ]}
    />
  );
}
