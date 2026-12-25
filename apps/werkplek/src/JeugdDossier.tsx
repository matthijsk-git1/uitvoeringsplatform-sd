import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { useState } from 'react';
import type { Jeugddossier } from './bff/jeugd';
import { sluitDossier } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Handelprops, useHandeling } from './Jeugdhandeling';
import { datum, tijdstip } from './opmaak';

// Het dossier sluiten, en daarna hoe lang de gemeente het bewaart (R-046 van jeugd). Of het kan en wat er nog openstaat, zegt de
// API; ook de vroegste dag van vernietigen rekent ze zelf uit. Vernietigen kan hier niet.

const OPENSTAAND: Record<Jeugddossier['openstaand'][number], string> = {
  'besluit niet bekendgemaakt': 'Het besluit is nog niet bekendgemaakt.',
  'toewijzing onderweg': 'De aanbieder heeft de toewijzing nog niet, of heeft nog niet geantwoord.',
  'mail niet verstuurd': 'De e-mail aan de ouder over een bericht is nog niet verstuurd.',
  'open taak': 'Er staat nog een taak open.',
};

const KNOP = 'dossier-sluiten';

export function JeugdDossier({ zaak, onAfloop }: Handelprops) {
  const { geslotenOp, openstaand, bezwaarTot, bewaring } = zaak.dossier;
  return (
    <Kaart variant="overzicht" titel="Dossier en bewaren">
      {geslotenOp === null ? (
        <OpenDossier zaak={zaak} onAfloop={onAfloop} />
      ) : (
        <Paragraph>Het dossier is gesloten op {tijdstip(geslotenOp)}. Er kan niets meer bij.</Paragraph>
      )}
      {openstaand.length > 0 && (
        <>
          <Paragraph>Sluiten kan nog niet:</Paragraph>
          <ul>
            {openstaand.map((punt) => (
              <li key={punt}>{OPENSTAAND[punt]}</li>
            ))}
          </ul>
        </>
      )}
      {(bezwaarTot !== null || (bewaring !== null && bewaring !== 'geen categorie')) && (
        <dl className="uitvoeringsplatform-gegevens">
          {bezwaarTot !== null && (
            <>
              <dt>Bezwaar kan tot en met</dt>
              <dd>{datum(bezwaarTot)}</dd>
            </>
          )}
          {bewaring !== null && bewaring !== 'geen categorie' && (
            <>
              <dt>Categorie</dt>
              <dd>{`${bewaring.categorie.nummer} ${bewaring.categorie.omschrijving}`}</dd>
              <dt>Grondslag</dt>
              <dd>{bewaring.grondslag}</dd>
              <dt>Bewaartermijn</dt>
              <dd>{bewaring.bewaartermijnJaren} jaar</dd>
              <dt>Laatste wijziging</dt>
              <dd>{datum(bewaring.laatsteWijziging)}</dd>
              <dt>Vroegste dag van vernietigen</dt>
              <dd>
                {bewaring.vroegsteDagVanVernietigen === null
                  ? 'niet te bepalen: er staat niet tot wanneer de hulp is toegekend'
                  : datum(bewaring.vroegsteDagVanVernietigen)}
              </dd>
            </>
          )}
        </dl>
      )}
      {bewaring === 'geen categorie' && (
        <Paragraph>
          {zaak.intrekking === null
            ? 'Geen categorie: de gemeente heeft voor Jeugd geen bewaartermijn ingericht.'
            : 'Geen categorie: hoe lang een dossier blijft na het intrekken van de aanvraag, is nog niet beslist.'}{' '}
          Het dossier wordt niet vernietigd.
        </Paragraph>
      )}
    </Kaart>
  );
}

function OpenDossier({ zaak, onAfloop }: Handelprops) {
  const [open, zetOpen] = useState(false);
  const { bezig, doe, melding } = useHandeling(zaak.id, (bericht) => {
    zetOpen(false);
    onAfloop(bericht);
  });
  const focusNa = useFocusNa();
  // Wie de aanvraag nog moet oppakken, doet dat eerst; de API weigert het anders.
  const magSluiten = zaak.stand === 'in behandeling' && zaak.dossier.openstaand.length === 0;
  return (
    <>
      <Paragraph>
        Het dossier is open. Sluit het als er niets meer hoeft te gebeuren; daarna loopt de bewaartermijn.
      </Paragraph>
      {melding}
      {magSluiten && !open && (
        <Button id={KNOP} purpose="secondary" onClick={() => zetOpen(true)}>
          Dossier sluiten
        </Button>
      )}
      {magSluiten && open && (
        <Bevestiging
          kop="Dossier sluiten"
          niveau={3}
          ja="Ja, dossier sluiten"
          bezig={bezig}
          onJa={() =>
            void doe(() => sluitDossier(zaak.id), {
              gedaan: 'Het dossier is gesloten. De bewaartermijn staat bij Dossier en bewaren.',
              nietGedaan: 'Het dossier is niet gesloten',
            })
          }
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        >
          Dit kan niet worden teruggedraaid. Daarna kan er niets meer bij het dossier, en het verdwijnt uit je
          werkvoorraad. Of de hulp is begonnen, weet dit systeem niet.
        </Bevestiging>
      )}
    </>
  );
}
