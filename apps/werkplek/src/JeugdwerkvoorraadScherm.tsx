import { AanvraagwerkvoorraadScherm, type Werkdomein } from './AanvraagwerkvoorraadScherm';
import {
  haalJeugdwerkvoorraad,
  JEUGD_WACHT_OP,
  jeugdaanvraagscherm,
  type Jeugdwerkvoorraad,
  pakJeugdaanvraagOp,
} from './bff/jeugd';
import { JeugdGesloten } from './JeugdGesloten';
import { JEUGDTAAK } from './JeugdTaken';
import { beginVanJeugdwerk, standVanJeugdwerk, termijnstandVanJeugd } from './opmaak';

// De werkvoorraad van de jeugdconsulent (R-041 van jeugd), `GET /api/jeugd/werkvoorraad`, en daaronder wat zonder besluit dichtging (R-096).

const JEUGD: Werkdomein<Jeugdwerkvoorraad[number]> = {
  titel: 'Werkvoorraad Jeugd',
  leeg: 'Er zijn geen aanvragen voor jeugdhulp aan jou toegewezen.',
  haal: haalJeugdwerkvoorraad,
  pakOp: pakJeugdaanvraagOp,
  adres: jeugdaanvraagscherm,
  wachtOp: JEUGD_WACHT_OP,
  jeugd: true,
  termijnstand: (a) => termijnstandVanJeugd(a.stand, a.besluit === 'bekendgemaakt'),
  standVan: (a) => standVanJeugdwerk(a.stand, a.besluit === 'bekendgemaakt'),
  standen: [
    { waarde: 'toegewezen', label: 'Toegewezen' },
    { waarde: 'in behandeling', label: 'In behandeling' },
    { waarde: 'besluit bekendgemaakt', label: 'Besluit bekendgemaakt' },
    { waarde: 'gesloten', label: 'Gesloten' },
  ],
  eigen: [
    { kop: 'Voorziening', cel: (a) => [a.voorziening, beginVanJeugdwerk(a.weg)].filter(Boolean).join(', ') },
    {
      kop: 'Open taken',
      cel: ({ taken }) => (taken.length === 0 ? 'geen' : taken.map((taak) => JEUGDTAAK[taak].naam).join(', ')),
    },
  ],
};

export const JeugdwerkvoorraadScherm = () => (
  <>
    <AanvraagwerkvoorraadScherm domein={JEUGD} />
    <JeugdGesloten />
  </>
);
