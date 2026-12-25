import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import { BEOORDELINGSDELEN } from './bff/jeugdbeoordeling';
import {
  haalJeugdbesluit,
  type JeugdbesluitTerVaststelling,
  type JeugdbesluitVastgesteld,
  stelJeugdbesluitVast,
} from './bff/jeugdbesluit';
import { useFocusNa } from './focus-na';
import { BEOORDELINGSVELDEN } from './JeugdbeoordelingScherm';
import { omvangInWoorden, VasteDelen } from './Jeugdbesluitdelen';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { Gezagsgegevens } from './JeugdGezag';
import { Woonplaatsgegevens } from './JeugdWoonplaats';
import { datum, datumOfOnbekend } from './opmaak';
import './verslag.css';

// Een besluit vaststellen en bekendmaken (R-043 van jeugd), voor de jeugdbesluitvormer. Hij leest het concept, de beoordeling en
// wat er over het gezag en de woonplaats is vastgelegd; geen documenten en geen reden van een blokkade. Bij het vaststellen
// vraagt de API opnieuw wie het gezag heeft (R-039): wat hier staat, is van eerder. Terugsturen kent deze route niet [P]: de
// consulent slaat een nieuwe versie op en biedt die aan.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: JeugdbesluitTerVaststelling }
  | { soort: 'vastgesteld'; uitkomst: JeugdbesluitVastgesteld }
  | { soort: 'weg' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const BERICHT = 'vaststellen-bericht';
const KNOP = 'vaststellen';
const NIET_GEDAAN = 'Het besluit is niet vastgesteld';

export function JeugdVaststellenScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [fout, zetFout] = useState('');
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    const gevonden = await haalJeugdbesluit(id).catch(() => 'fout' as const);
    if (gevonden === 'fout' || gevonden === 'weg') return zetStand({ soort: gevonden });
    zetStand(gevonden ? { soort: 'gevonden', besluit: gevonden } : { soort: 'niet gevonden' });
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function vaststellen(gezien: JeugdbesluitTerVaststelling) {
    zetFout('');
    const uitkomst = await stelJeugdbesluitVast(id, gezien).catch(() => undefined);
    if (uitkomst?.soort === 'gedaan') {
      zetStand({ soort: 'vastgesteld', uitkomst: uitkomst.antwoord });
    } else {
      zetFout(waaromNiet(uitkomst));
      // Wat in de weg staat, kan intussen veranderd zijn; na "bezet" of een storing niet, en dat geeft geen auditregel extra.
      if (uitkomst && uitkomst.soort !== 'bezet') await laad();
    }
    focusNa(BERICHT);
  }

  function waaromNiet(
    uitkomst: Exclude<Awaited<ReturnType<typeof stelJeugdbesluitVast>>, { soort: 'gedaan' }> | undefined,
  ) {
    if (uitkomst === undefined) return `${NIET_GEDAAN}. Probeer het opnieuw.`;
    if (uitkomst.soort === 'niet gevonden') return `${NIET_GEDAAN}: het wacht niet (meer) op vaststellen.`;
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'concept veranderd') {
      return `${NIET_GEDAAN}: de consulent heeft het concept intussen veranderd. Lees de laatste versie als die is aangeboden.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'inrichting veranderd') {
      return `${NIET_GEDAAN}: de gemeente heeft intussen gewijzigd wie het besluit ondertekent. De consulent biedt het opnieuw aan; daarna staat het weer bij de besluiten.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'beoordeling veranderd') {
      return `${NIET_GEDAAN}: de consulent heeft de beoordeling intussen veranderd. Lees haar opnieuw voordat je vaststelt.`;
    }
    if (uitkomst.soort === 'ongeldig') return `${NIET_GEDAAN}. ${waaromNietVaststellen(uitkomst.reden)}`;
    return weigering(id, uitkomst, NIET_GEDAAN);
  }

  return (
    <>
      <Paragraph>
        <Link href="/jeugd/besluiten">Terug naar de besluiten</Link>
      </Paragraph>
      <Heading level={1}>Besluit bij aanvraag {id}</Heading>
      <div id={BERICHT} tabIndex={-1}>
        <div role="status">
          {stand.soort === 'vastgesteld' && <Mededeling soort="info">{watErNuIs(stand.uitkomst)}</Mededeling>}
        </div>
        {fout && (
          <Mededeling soort="fout" rol="alert">
            {fout}
          </Mededeling>
        )}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'weg' && (
        <Mededeling soort="info">
          Dit besluit wacht niet meer op vaststellen: het is al vastgesteld, de consulent werkt er weer aan, of de ouder
          heeft de aanvraag ingetrokken.
        </Mededeling>
      )}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Dit besluit is niet gevonden, of het wacht niet op vaststellen door jou.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && <TerVaststelling besluit={stand.besluit} onVaststellen={vaststellen} />}
    </>
  );
}

function watErNuIs({ dagtekening, bezwaarTot }: JeugdbesluitVastgesteld): string {
  if (bezwaarTot === null) {
    return `Het besluit is vastgesteld, met als dagtekening ${datum(dagtekening)}. De consulent verstuurt het per post; pas dan gaat de termijn voor bezwaar lopen.`;
  }
  return `Het besluit is vastgesteld en bekendgemaakt, met als dagtekening ${datum(dagtekening)}. De ouder leest het in het portaal. Bezwaar kan tot en met ${datum(bezwaarTot)}.`;
}

function TerVaststelling({
  besluit: b,
  onVaststellen,
}: {
  besluit: JeugdbesluitTerVaststelling;
  onVaststellen: (gezien: JeugdbesluitTerVaststelling) => Promise<void>;
}) {
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  async function ja() {
    if (bezig) return;
    zetBezig(true);
    await onVaststellen(b);
    zetBezig(false);
    zetVraag(false);
  }

  const { concept } = b;
  const perPost = b.kanaal === 'post';
  const metBericht = concept.redenNietViaBerichtenverkeer === null;
  const dag = (waarde: string | null) => (waarde === null ? 'niet ingevuld' : datum(waarde));
  return (
    <>
      <Kaart titel="Aanvraag">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Kind</dt>
          <dd>
            {b.kind.naam}, {b.kind.leeftijd === null ? 'leeftijd onbekend' : `${b.kind.leeftijd} jaar`}
          </dd>
          <dt>Aangevraagd door</dt>
          <dd>{b.aanvrager.naam}</dd>
          <dt>Voorziening</dt>
          <dd>{b.voorziening}</dd>
          <dt>Ontvangen op</dt>
          <dd>{datum(b.datumVanOntvangst)}</dd>
          <dt>Besluit uiterlijk</dt>
          <dd>{datumOfOnbekend(b.beslissing.einddatum)}</dd>
        </dl>
        <p className="uitvoeringsplatform-uitleg">{b.beslissing.uitleg}</p>
      </Kaart>
      <Kaart titel="Wat de consulent voorstelt">
        <Paragraph>Toekennen, in natura. Versie {b.versie} van het concept.</Paragraph>
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Aanbieder</dt>
          <dd>{concept.aanbieder}</dd>
          <dt>Ingangsdatum</dt>
          <dd>{dag(concept.ingangsdatum)}</dd>
          <dt>Einddatum</dt>
          <dd>{dag(concept.einddatum)}</dd>
          <dt>Omvang</dt>
          <dd>{omvangInWoorden(concept.omvang)}</dd>
          <dt>Motivering</dt>
          <dd className="uitvoeringsplatform-vrije-tekst">{concept.motivering ?? 'niet ingevuld'}</dd>
          <dt>Toewijzing aan de aanbieder</dt>
          {metBericht ? (
            <dd>Na het {perPost ? 'versturen van het besluit' : 'vaststellen'} als bericht naar de aanbieder.</dd>
          ) : (
            <dd className="uitvoeringsplatform-vrije-tekst">
              Zonder bericht. Reden van de consulent: {concept.redenNietViaBerichtenverkeer}
            </dd>
          )}
        </dl>
      </Kaart>
      <Kaart titel="Beoordeling">
        <dl className="uitvoeringsplatform-gegevens">
          {BEOORDELINGSDELEN.flatMap((deel) => [
            <dt key={`${deel}-naam`}>{BEOORDELINGSVELDEN[deel].label}</dt>,
            <dd key={deel} className="uitvoeringsplatform-vrije-tekst">
              {b.beoordeling[deel]}
            </dd>,
          ])}
        </dl>
      </Kaart>
      <Kaart titel="Gezag">
        <Gezagsgegevens zaak={b} />
      </Kaart>
      <Kaart titel="Woonplaats van het kind">
        <Woonplaatsgegevens woonplaats={b.woonplaats} />
      </Kaart>
      <VasteDelen vast={b.vast} />
      <Kaart titel={perPost ? 'Vaststellen' : 'Vaststellen en bekendmaken'}>
        {b.houdtTegen !== null ? (
          <Paragraph>Vaststellen kan nu niet. {waaromNietVaststellen(b.houdtTegen)}</Paragraph>
        ) : vraag ? (
          <Bevestiging
            kop={perPost ? 'Het besluit vaststellen?' : 'Het besluit vaststellen en bekendmaken?'}
            niveau={3}
            ja={perPost ? 'Ja, vaststellen' : 'Ja, vaststellen en bekendmaken'}
            bezig={bezig}
            onJa={() => void ja()}
            onAnnuleren={() => {
              zetVraag(false);
              focusNa(KNOP);
            }}
          >
            {perPost
              ? 'De consulent verstuurt het besluit daarna per post, met de dag van vandaag als dagtekening. '
              : 'De ouder krijgt het besluit als bericht in het portaal, met de dag van vandaag als dagtekening. '}
            {metBericht && 'De toewijzing gaat daarna naar de aanbieder. '}
            Dit kan niet worden teruggedraaid.
          </Bevestiging>
        ) : (
          <>
            <Paragraph>
              Bij het vaststellen vraagt het systeem de gezagsbron opnieuw of de ouder nu het gezag heeft.
            </Paragraph>
            {perPost && (
              <Paragraph>
                {(b.kind.leeftijd ?? 0) >= 12
                  ? 'Het kind is twaalf of ouder. De ouder kan de aanvraag dan niet meer in het portaal bekijken.'
                  : 'De ouder stemde niet in met berichten via het portaal.'}{' '}
                Na het vaststellen verstuurt de consulent het besluit per post; pas dan is het bekendgemaakt.
              </Paragraph>
            )}
            <Button id={KNOP} purpose="primary" onClick={() => zetVraag(true)}>
              {perPost ? 'Vaststellen' : 'Vaststellen en bekendmaken'}
            </Button>
          </>
        )}
      </Kaart>
    </>
  );
}
