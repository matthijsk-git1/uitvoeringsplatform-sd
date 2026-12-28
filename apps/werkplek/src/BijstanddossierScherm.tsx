import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useEffect, useState } from 'react';
import { type Bijstandsdossier, haalBijstandsdossier, sluitBijstandsdossier } from './bff/bijstandsdossier';
import { bijstandsaanvraagscherm } from './bff/inkomen';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';
import { BijstandZaakkop } from './Zaakkop';
import './zaak.css';
import './bijstand.css';

// Het dossier sluiten, en hoe lang de gemeente het bewaart (R-071 van inkomen, ADR-0047), voor de consulent van de aanvraag. Of het kan, wat er nog openstaat
// en de vroegste dag van vernietigen zegt de API. Heropenen is geen handeling: komt er iets bij, dan is het dossier vanzelf weer open.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; dossier: Bijstandsdossier }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'dossier-bericht';
const KNOP = 'dossier-sluiten';

export function BijstanddossierScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsdossier(id).then(
      (dossier) => actief && zetStand(dossier ? { soort: 'gevonden', dossier } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const dossier = stand.soort === 'gevonden' ? stand.dossier : undefined;
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Dossier" geenToegang={stand.soort === 'niet gevonden'} zaak={dossier} />
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het dossier kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {dossier &&
        (dossier.geslotenOp === null ? (
          <Sluiten
            dossier={dossier}
            onGesloten={(gesloten) => {
              zetStand({ soort: 'gevonden', dossier: gesloten });
              zetBericht('Het dossier is gesloten. Het staat niet meer in je werkvoorraad.');
              focusNa(STATUS_ID);
            }}
          />
        ) : (
          <Gesloten dossier={dossier} geslotenOp={dossier.geslotenOp} />
        ))}
    </div>
  );
}

function openstaand(punt: Bijstandsdossier['openstaand'][number], adres: string): ReactNode {
  switch (punt) {
    case 'besluit niet bekendgemaakt':
      return (
        <>
          Een besluit is nog niet bekendgemaakt. <Link href={`${adres}/besluit`}>Naar het besluit</Link>
        </>
      );
    case 'betaling niet uitgevoerd':
      return (
        <>
          De betaling is nog niet uitgevoerd. <Link href={`${adres}/betaling`}>Naar de betaling</Link>
        </>
      );
    case 'mail niet verstuurd':
      return 'De e-mail aan de inwoner over een bericht is nog niet verstuurd. Dat doet het systeem.';
    case 'open taak':
      return (
        <>
          Er is na het besluit nog iets te doen. <Link href={`${adres}/vervolg`}>Naar de wijziging</Link>
        </>
      );
  }
}

function Sluiten({
  dossier: { aanvraag, openstaand: punten, sluitenVanaf, bezwaarTot },
  onGesloten,
}: {
  dossier: Bijstandsdossier;
  onGesloten: (dossier: Bijstandsdossier) => void;
}) {
  const { bezig, doe, melding } = useBijstandshandeling([]);
  const [vraag, zetVraag] = useState(false);
  const focusNa = useFocusNa();

  async function sluit() {
    const gesloten = await doe(() => sluitBijstandsdossier(aanvraag), 'Het dossier is niet gesloten');
    if (gesloten) return onGesloten(gesloten);
    zetVraag(false);
    focusNa(KNOP);
  }

  return (
    <Kaart variant="overzicht" titel="Dossier sluiten">
      {melding}
      {punten.length > 0 ? (
        <>
          <Paragraph>Sluiten kan nog niet:</Paragraph>
          <ul className="uitvoeringsplatform-linklijst">
            {punten.map((punt) => (
              <li key={punt}>{openstaand(punt, bijstandsaanvraagscherm(aanvraag))}</li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <Paragraph>Er staat niets meer open. Na het sluiten begint de bewaartermijn.</Paragraph>
          <dl className="uitvoeringsplatform-gegevens">
            {bezwaarTot !== null && (
              <>
                <dt>Bezwaar kan tot en met</dt>
                <dd>{datum(bezwaarTot)}</dd>
              </>
            )}
            {sluitenVanaf !== null && (
              <>
                <dt>Sluiten wordt een taak vanaf</dt>
                <dd>{datum(sluitenVanaf)}</dd>
              </>
            )}
          </dl>
          {vraag ? (
            <Bevestiging
              kop="Het dossier sluiten?"
              niveau={3}
              ja="Ja, dossier sluiten"
              bezig={bezig}
              onJa={() => void sluit()}
              onAnnuleren={() => {
                zetVraag(false);
                focusNa(KNOP);
              }}
            >
              Het dossier verdwijnt uit je werkvoorraad; je vindt het terug op zaaknummer. Hoort de gemeente later nog
              iets, dan leg je dat gewoon vast en gaat het vanzelf weer open.
            </Bevestiging>
          ) : (
            <Button id={KNOP} purpose="primary" onClick={() => zetVraag(true)}>
              Dossier sluiten
            </Button>
          )}
        </>
      )}
    </Kaart>
  );
}

function Gesloten({
  dossier: { bewaring, bezwaarTot },
  geslotenOp,
}: {
  dossier: Bijstandsdossier;
  geslotenOp: string;
}) {
  return (
    <Kaart variant="overzicht" titel="Gesloten dossier">
      <Paragraph>
        Het dossier is gesloten op {tijdstip(geslotenOp)}. Leg je hierna nog iets vast, dan gaat het vanzelf weer open.
      </Paragraph>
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
            <dd>
              {'jaren' in bewaring.termijn ? `${bewaring.termijn.jaren} jaar` : `${bewaring.termijn.weken} weken`}
            </dd>
            <dt>Vroegste dag van vernietigen</dt>
            <dd>{datum(bewaring.vroegsteDagVanVernietigen)}</dd>
          </>
        )}
      </dl>
      {bewaring === 'geen categorie' && (
        <Paragraph>
          Geen categorie: de gemeente heeft voor dit besluit geen bewaartermijn ingericht. Het dossier wordt niet
          vernietigd.
        </Paragraph>
      )}
      {bewaring !== null && bewaring !== 'geen categorie' && bewaring.houdtTegen !== null && (
        <Mededeling>
          <strong>Er is teruggevorderd.</strong> Dit systeem weet niet of de inwoner heeft betaald. Het dossier blijft
          daarom ook na die dag staan.
        </Mededeling>
      )}
    </Kaart>
  );
}
