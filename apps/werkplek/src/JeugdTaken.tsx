import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { AF_TE_SLUITEN_TAKEN, type Jeugdtaak } from './bff/jeugd';
import { sluitTaakAf } from './bff/jeugdhandeling';
import { type Handelprops, useHandeling } from './Jeugdhandeling';

// De open taken bij een aanvraag voor jeugdhulp (R-039, R-040 en R-043 van jeugd). De API leidt ze af. De meeste verdwijnen
// vanzelf; twee vragen een oordeel dat het systeem niet kan zien, en die sluit de consulent hier af.

export const JEUGDTAAK: Record<Jeugdtaak, { naam: string; uitleg: string }> = {
  'andere ouder': {
    naam: 'Andere ouder',
    uitleg: 'De andere ouder met gezag heeft bezwaar of is niet bereikt. Leg vast wat er daarna uitkomt.',
  },
  'kind twaalf geworden': {
    naam: 'Kind twaalf geworden',
    uitleg:
      'De ouder kan de aanvraag niet meer in het portaal bekijken. De aanvraag gaat bij de gemeente gewoon door; bespreek haar met het kind en de ouder.',
  },
  'bevoegdheid veranderd': {
    naam: 'Bevoegdheid veranderd',
    uitleg:
      'De ouder die aanvroeg mocht bij de laatste toets niet voor dit kind handelen. Bij Gezag staat wat de bron zei. Zoek uit wie nu het gezag heeft, en wat dat voor de aanvraag betekent.',
  },
  'bekendmaking aan de andere ouder': {
    naam: 'Bekendmaking aan de andere ouder',
    uitleg:
      'De andere ouder heeft ook het gezag, en ziet het besluit niet in het portaal. Bepaal of en hoe die het besluit krijgt.',
  },
};

const afTeSluiten = (taak: Jeugdtaak) => AF_TE_SLUITEN_TAKEN.find((t) => t === taak);

export function JeugdTaken({ zaak, onAfloop }: Handelprops) {
  const { bezig, doe, melding } = useHandeling(zaak.id, onAfloop);
  if (zaak.taken.length === 0) return null;
  return (
    <Kaart variant="overzicht" titel="Taken">
      {melding}
      {zaak.taken.map((taak) => {
        const { naam, uitleg } = JEUGDTAAK[taak];
        const zelf = afTeSluiten(taak);
        return (
          <div key={taak}>
            <Paragraph>
              <strong>{naam}.</strong> {uitleg}
            </Paragraph>
            {zelf && zaak.stand === 'in behandeling' && (
              <Button
                purpose="secondary"
                aria-label={`Taak afhandelen: ${naam}`}
                disabled={bezig}
                onClick={() =>
                  void doe(() => sluitTaakAf(zaak.id, zelf), {
                    gedaan: `De taak "${naam}" is afgehandeld.`,
                    nietGedaan: 'De taak is niet afgehandeld',
                  })
                }
              >
                Taak afhandelen
              </Button>
            )}
          </div>
        );
      })}
    </Kaart>
  );
}
