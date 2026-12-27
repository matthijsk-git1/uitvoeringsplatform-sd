import { Link } from '@nl-design-system-candidate/link-react/css';
import { AanvraagwerkvoorraadScherm, type Werkdomein } from './AanvraagwerkvoorraadScherm';
import {
  BIJSTAND_WACHT_OP,
  bijstandsaanvraagscherm,
  type Bijstandswerkvoorraad,
  haalBijstandswerkvoorraad,
  pakBijstandsaanvraagOp,
} from './bff/inkomen';
import { BijstandDossierZoeken } from './BijstandDossierZoeken';
import { termijnstandVanBijstand, WERKSTANDEN, werkstand } from './opmaak-bijstand';

// De werkvoorraad van de inkomensconsulent (R-072 van inkomen), `GET /api/inkomen/werkvoorraad`.

const BIJSTAND: Werkdomein<Bijstandswerkvoorraad[number]> = {
  titel: 'Werkvoorraad bijzondere bijstand',
  leeg: 'Er zijn geen aanvragen voor bijzondere bijstand aan jou toegewezen.',
  haal: haalBijstandswerkvoorraad,
  pakOp: pakBijstandsaanvraagOp,
  adres: bijstandsaanvraagscherm,
  wachtOp: BIJSTAND_WACHT_OP,
  termijnstand: termijnstandVanBijstand,
  standVan: werkstand,
  standen: WERKSTANDEN.map((s) => ({ waarde: s, label: s.charAt(0).toUpperCase() + s.slice(1) })),
  eigen: [{ kop: 'Let op', cel: (a) => (a.buitenDeRoute.length === 0 ? 'geen' : 'buiten de route') }],
};

export const BijstandswerkvoorraadScherm = () => (
  <>
    <AanvraagwerkvoorraadScherm domein={BIJSTAND} />
    <BijstandDossierZoeken>
      {({ id, zaaknummer }) => <Link href={`${bijstandsaanvraagscherm(id)}/dossier`}>Dossier {zaaknummer} openen</Link>}
    </BijstandDossierZoeken>
  </>
);
