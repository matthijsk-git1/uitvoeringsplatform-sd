import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { type Jeugddossier, type Jeugdzaak } from './bff/jeugd';
import { sluitDossier } from './bff/jeugdhandeling';
import { type Handelprops, Openklapper, useHandeling } from './Jeugdhandeling';
import { datum, tijdstip } from './opmaak';

// Het dossier sluiten, en daarna hoe lang de gemeente het bewaart (R-046 van jeugd). Of het kan en wat er nog openstaat, zegt de
// API; ook de vroegste dag van vernietigen rekent ze zelf uit. Vernietigen kan hier niet.

const OPENSTAAND: Record<Jeugddossier['openstaand'][number], string> = {
  'besluit niet bekendgemaakt': 'Het besluit is nog niet bekendgemaakt.',
  'toewijzing onderweg': 'De aanbieder heeft de toewijzing nog niet, of heeft nog niet geantwoord.',
  'mail niet verstuurd': 'De e-mail aan de ouder over een bericht is nog niet verstuurd.',
  'open taak': 'Er staat nog een taak open.',
};

/** Waarom er geen categorie is. Voor een zaak zonder besluit is nog niet beslist hoe lang ze blijft (R-049, R-095 en R-096). */
function geenCategorie(besluit: Jeugdzaak['besluit']): string {
  switch (besluit) {
    case 'ingetrokken':
      return 'Geen categorie: hoe lang een dossier blijft na het intrekken van de aanvraag, is nog niet beslist.';
    case 'doorgestuurd':
      return 'Geen categorie: hoe lang een dossier blijft na het doorsturen van de aanvraag, is nog niet beslist.';
    case 'gesloten':
      return 'Geen categorie: hoe lang een dossier blijft dat zonder besluit is gesloten, is nog niet beslist.';
    default:
      return 'Geen categorie: de gemeente heeft voor Jeugd geen bewaartermijn ingericht.';
  }
}

/** Het gesloten dossier, en hoe lang de gemeente het bewaart. */
export function JeugdDossier({ zaak }: Pick<Handelprops, 'zaak'>) {
  const { geslotenOp, bezwaarTot, bewaring } = zaak.dossier;
  if (geslotenOp === null) return null;
  return (
    <Kaart variant="overzicht" titel="Dossier en bewaren">
      <Paragraph>Het dossier is gesloten op {tijdstip(geslotenOp)}. Er kan niets meer bij.</Paragraph>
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
        <Paragraph>{geenCategorie(zaak.besluit)} Het dossier wordt niet vernietigd.</Paragraph>
      )}
    </Kaart>
  );
}

/** Een open dossier sluiten, of wat dat nog tegenhoudt. */
export function DossierSluiten({ zaak, onAfloop }: Handelprops) {
  const { openstaand } = zaak.dossier;
  // Wie de aanvraag nog moet oppakken, doet dat eerst; de API weigert het anders.
  const opgepakt = zaak.stand === 'in behandeling';
  return (
    <details>
      <summary>Dossier sluiten</summary>
      {openstaand.length > 0 ? (
        <>
          <Paragraph>Sluiten kan nog niet:</Paragraph>
          <ul>
            {openstaand.map((punt) => (
              <li key={punt}>{OPENSTAAND[punt]}</li>
            ))}
          </ul>
        </>
      ) : (
        <Paragraph>
          {opgepakt
            ? 'Sluit het dossier als er niets meer hoeft te gebeuren; daarna loopt de bewaartermijn.'
            : 'Sluiten kan pas als je de aanvraag hebt opgepakt.'}
        </Paragraph>
      )}
      <Openklapper
        id="dossier-sluiten"
        knop="Dossier sluiten"
        mag={opgepakt && openstaand.length === 0}
        onAfloop={onAfloop}
      >
        {(sluiten) => <Vraag zaak={zaak} {...sluiten} />}
      </Openklapper>
    </details>
  );
}

function Vraag({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
  const { bezig, doe, melding } = useHandeling(zaak.id, onAfloop);
  return (
    <>
      {melding}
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
        onAnnuleren={onAnnuleren}
      >
        Dit kan niet worden teruggedraaid. Daarna kan er niets meer bij het dossier, en het verdwijnt uit je
        werkvoorraad. Of de hulp is begonnen, weet dit systeem niet.
      </Bevestiging>
    </>
  );
}
