import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useState } from 'react';
import type { GeslotenDossier } from './bff/bijstandsdossier';
import { wijsBijstandsaanvraagToe } from './bff/inkomen';
import { BijstandDossierZoeken } from './BijstandDossierZoeken';
import { useFocusNa } from './focus-na';
import { type Bericht, berichtNaAfloop } from './herverdeelbericht';
import { type Afloop, HerverdeelFormulier } from './HerverdeelFormulier';
import type { Teamnamen } from './teamnamen';

// Een gesloten dossier aan een andere consulent geven (R-071 van inkomen), voor de teamleider: bijvoorbeeld als de consulent weg is en de Raad de eigen
// bijdrage daarna nog verlaagt. Het formulier en de berichten zijn die van de lijst erboven.

const KNOP = 'dossier-herverdelen';
const FORMULIER = 'dossier-herverdelen-formulier';
const BERICHT = 'dossier-herverdeeld';
/** Er is hier maar één formulier, dus een getypte toelichting houdt niets tegen. */
const NIETS = () => undefined;

export const BijstandDossierHerverdelen = ({ namen }: { namen: Teamnamen }) => (
  <BijstandDossierZoeken>
    {(dossier, zoekOpnieuw) => (
      <Herverdelen key={dossier.id} dossier={dossier} zoekOpnieuw={zoekOpnieuw} namen={namen} />
    )}
  </BijstandDossierZoeken>
);

function Herverdelen({
  dossier: { id, zaaknummer, team, consulent },
  zoekOpnieuw,
  namen,
}: {
  dossier: GeslotenDossier;
  zoekOpnieuw: () => Promise<GeslotenDossier | undefined>;
  namen: Teamnamen;
}) {
  const [open, zetOpen] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const [bericht, zetBericht] = useState<Bericht>();
  const focusNa = useFocusNa();

  async function afloop(uitkomst: Afloop, gedaan: string) {
    zetOpen(false);
    if (uitkomst.soort === 'geannuleerd') return focusNa(KNOP);
    const nieuw = await zoekOpnieuw();
    zetBericht(
      berichtNaAfloop(
        { woord: 'aanvraag', zaaknummer, gedaan, lijst: 'de gesloten dossiers', bron: 'Het dossier' },
        uitkomst,
        { ligtBij: nieuw && namen.toegewezen(nieuw.consulent) },
        namen,
      ),
    );
    focusNa(BERICHT);
  }

  return (
    <>
      <Paragraph>Ligt bij: {namen.toegewezen(consulent)}.</Paragraph>
      <div id={BERICHT} tabIndex={-1}>
        <div role="status">
          {bericht?.soort === 'bevestiging' && <Mededeling soort="info">{bericht.tekst}</Mededeling>}
        </div>
        {bericht?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {bericht.tekst}
          </Mededeling>
        )}
      </div>
      {open ? (
        <HerverdeelFormulier
          id={FORMULIER}
          zaak={{ id, zaaknummer, team, toegewezenAan: consulent }}
          woord="aanvraag"
          verstuur={wijsBijstandsaanvraagToe}
          metReden={consulent !== null}
          gevolg="Een gesloten dossier komt niet in de werkvoorraad. Geef de consulent het zaaknummer door."
          termijn="Er loopt geen termijn meer."
          namen={namen}
          bezig={bezig}
          zetBezig={zetBezig}
          onToelichting={NIETS}
          onAfloop={(uitkomst, gedaan) => void afloop(uitkomst, gedaan)}
        />
      ) : (
        <Button id={KNOP} purpose="secondary" onClick={() => zetOpen(true)}>
          Aan een ander geven
        </Button>
      )}
    </>
  );
}
