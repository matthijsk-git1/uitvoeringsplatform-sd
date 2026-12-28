import { Link } from '@nl-design-system-candidate/link-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { bijstandsaanvraagscherm } from './bff/inkomen';

/** Boven de beoordeling en de berekening als het besluit is vastgesteld (R-068 en R-070 van inkomen; `isVastgesteld`): er is alleen nog te lezen. */
export const NietMeerTeVeranderen = ({ id, wat }: { id: string; wat: 'beoordeling' | 'berekening' }) => (
  <Mededeling>
    <p>
      <strong>Het besluit is vastgesteld.</strong> De {wat} verandert niet meer. Nieuws over de eigen bijdrage leg je
      vast bij <Link href={`${bijstandsaanvraagscherm(id)}/vervolg`}>Na het besluit</Link>.
    </p>
  </Mededeling>
);
