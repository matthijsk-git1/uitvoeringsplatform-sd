import type { Veldkoppeling } from './Veld';
import './keuzelijst.css';

// Een keuzelijst: één keuze uit een lijst die langer of wisselender is dan een keuzegroep aankan, zoals de consulenten
// van een team. Binnen een Veld, dat label, uitleg en fout geeft; de lijst krijgt de koppeling mee. De eerste regel
// heeft geen waarde en zegt wat je kiest, zoals "Kies een reden": zo is er niets gekozen tot de gebruiker kiest.

export interface Lijstkeuze {
  waarde: string;
  label: string;
}

export interface KeuzelijstProps {
  /** Van het Veld eromheen: het ID, en `aria-describedby` en `aria-invalid` naar de uitleg en de fout. */
  koppeling: Veldkoppeling;
  /** De eerste regel, zonder waarde. */
  leeg: string;
  opties: readonly Lijstkeuze[];
  /** De gekozen waarde; een lege tekst als er niets is gekozen. */
  gekozen: string;
  onKies: (waarde: string) => void;
}

export function Keuzelijst({ koppeling, leeg, opties, gekozen, onKies }: KeuzelijstProps) {
  return (
    <select
      className="uitvoeringsplatform-keuzelijst"
      {...koppeling}
      value={gekozen}
      onChange={(e) => onKies(e.target.value)}
    >
      <option value="">{leeg}</option>
      {opties.map((optie) => (
        <option key={optie.waarde} value={optie.waarde}>
          {optie.label}
        </option>
      ))}
    </select>
  );
}
