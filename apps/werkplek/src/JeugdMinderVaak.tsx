import { Link } from '@nl-design-system-candidate/link-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { jeugdaanvraagscherm } from './bff/jeugd';
import type { Handelprops } from './Jeugdhandeling';
import { DossierSluiten } from './JeugdDossier';
import { AanvraagIntrekken, magIntrekken } from './JeugdIntrekken';

/**
 * Onderaan de zaak: wat zelden gebeurt. Is het dossier dicht, dan is er niets meer te kiezen; een zaak weer openen staat bij wat er met haar gebeurde.
 * Doorsturen en sluiten zonder besluit (R-095 en R-096) hebben een eigen scherm, en kunnen zolang intrekken kan.
 */
export function JeugdMinderVaak({ zaak, onAfloop }: Handelprops) {
  if (zaak.dossier.geslotenOp !== null) return null;
  // Na een verwijzing is er geen aanvraag van een ouder om in te trekken of door te sturen (R-111 van jeugd).
  const vanEenOuder = zaak.weg === 'portaal' && magIntrekken(zaak);
  return (
    <Kaart variant="overzicht" titel="Minder vaak nodig">
      {vanEenOuder && <AanvraagIntrekken zaak={zaak} onAfloop={onAfloop} />}
      <DossierSluiten zaak={zaak} onAfloop={onAfloop} />
      {vanEenOuder && (
        <p>
          <Link href={`${jeugdaanvraagscherm(zaak.id)}/einde`}>Doorsturen of sluiten zonder besluit</Link>
        </p>
      )}
    </Kaart>
  );
}
