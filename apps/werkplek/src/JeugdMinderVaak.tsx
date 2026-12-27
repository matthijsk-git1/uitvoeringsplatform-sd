import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Handelprops } from './Jeugdhandeling';
import { DossierSluiten } from './JeugdDossier';
import { AanvraagIntrekken, magIntrekken } from './JeugdIntrekken';

/** Onderaan de zaak: wat maar één keer gebeurt en niet terug kan. Is het dossier dicht, dan is er niets meer te kiezen. */
export function JeugdMinderVaak({ zaak, onAfloop }: Handelprops) {
  if (zaak.dossier.geslotenOp !== null) return null;
  return (
    <Kaart variant="overzicht" titel="Minder vaak nodig">
      {magIntrekken(zaak) && <AanvraagIntrekken zaak={zaak} onAfloop={onAfloop} />}
      <DossierSluiten zaak={zaak} onAfloop={onAfloop} />
    </Kaart>
  );
}
