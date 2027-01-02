import type { Beschikking, BeschikkingMetKop } from '../../apps/werkplek/src/bff/besluit.ts';
import type { BeoordelingMetKop, Jeugdbeoordeling } from '../../apps/werkplek/src/bff/jeugdbeoordeling.ts';
import type { BesluitMetKop, JeugdbesluitVoorbereiden } from '../../apps/werkplek/src/bff/jeugdbesluit.ts';
import type { Verslag, VerslagMetKop } from '../../apps/werkplek/src/bff/verslag.ts';
import type { Jeugdverwijzingstoets, VerwijzingstoetsMetKop } from '../../apps/werkplek/src/bff/jeugdverwijzing.ts';
import {
  kai,
  kaiGesloten,
  kaiNaVerwijzing,
  kaiStaatStil,
  kaiZonderTermijn,
} from '../../apps/werkplek/src/voorbeelden/jeugdzaakkop.ts';
import {
  beslistermijnLoopt,
  beslistermijnStaatStil,
  inOnderzoek,
  onderzoekUitgevoerd,
  zaakAfgerond,
} from '../../apps/werkplek/src/voorbeelden/zaakkop.ts';

// Een `GET` onder een zaak geeft ook de kop (`zaakkop`; R-052 van wmo-melding, R-041 van jeugd), een `PUT` niet. Hier de kop die past bij
// de stand van het voorbeeld, zodat de afbeelding klopt.

export const verslagMetKop = (verslag: Verslag): VerslagMetKop => ({
  ...verslag,
  zaakkop: verslag.status === 'verstrekt' || verslag.versies.length > 0 ? onderzoekUitgevoerd : inOnderzoek,
});

export function beschikkingMetKop(beschikking: Beschikking): BeschikkingMetKop {
  if (beschikking.aanvraag === null) return { ...beschikking, zaakkop: onderzoekUitgevoerd };
  if (beschikking.stand === 'gesloten')
    return { ...beschikking, zaakkop: { ...beslistermijnLoopt, status: 'gesloten', termijnstatus: null } };
  const klaar =
    beschikking.stand === 'doorgestuurd' ||
    beschikking.intrekking !== null ||
    (beschikking.vastgesteld?.bekendgemaaktOp ?? null) !== null;
  const loopt = beschikking.aanvraag.beslistermijn.staatStil ? beslistermijnStaatStil : beslistermijnLoopt;
  return { ...beschikking, zaakkop: klaar ? zaakAfgerond : loopt };
}

export const beoordelingMetKop = (beoordeling: Jeugdbeoordeling): BeoordelingMetKop => ({
  ...beoordeling,
  zaakkop: kai,
});

export const verwijzingstoetsMetKop = (toets: Jeugdverwijzingstoets): VerwijzingstoetsMetKop => ({
  ...toets,
  zaakkop: kaiNaVerwijzing,
});

export function jeugdbesluitMetKop(besluit: JeugdbesluitVoorbereiden): BesluitMetKop {
  if (besluit.verwijzing !== null) return { ...besluit, zaakkop: kaiNaVerwijzing };
  if (['ingetrokken', 'doorgestuurd', 'gesloten'].includes(besluit.stand)) return { ...besluit, zaakkop: kaiGesloten };
  if (besluit.stand === 'bekendgemaakt') return { ...besluit, zaakkop: kaiZonderTermijn };
  return { ...besluit, zaakkop: besluit.beslissing.staatStil ? kaiStaatStil : kai };
}
