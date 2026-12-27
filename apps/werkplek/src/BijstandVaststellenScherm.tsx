import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, Fragment, useEffect, useState } from 'react';
import type { Onderdeel } from './bff/bijstandsbeoordeling';
import {
  besluitdocumentAdres,
  type BijstandsbesluitTerVaststelling,
  haalBijstandsbesluitTerVaststelling,
  MAX_TERUGSTUURREDEN,
  stelBijstandsbesluitVast,
  stuurBijstandsbesluitTerug,
  type VastgesteldBijstandsbesluit,
} from './bff/bijstandsbesluit';
import { Berekeningsstappen } from './Berekeningsstappen';
import { EerstLatenReageren } from './BijstandBesluitVoorbereiden';
import { Documentenlijst } from './BijstandDocumentenlijst';
import { useBijstandshandeling } from './Bijstandhandeling';
import { Bijstandsbrief } from './Bijstandsbrief';
import { VRAAG } from './BijstandVragen';
import { useFocusNa } from './focus-na';
import { hoofdletter } from './Jeugdhandeling';
import { datum } from './opmaak';
import { besluitInWoorden, isEerderBekend, vervolgfeitInWoorden, voorstelUiterlijk } from './opmaak-bijstand';
import { Schermkop } from './Schermkop';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './zaak.css';
import './bijstand.css';

// Een besluit over bijzondere bijstand vaststellen of terugsturen (R-068 van inkomen, ADR-0047), voor de besluitvormer. Hij leest de brief zoals ze wordt,
// met de beoordeling, de berekening en de stukken waar ze op rust. Vaststellen geldt voor de versie die op het scherm staat: veranderde er intussen iets,
// dan weigert de API. Wie zelf aan de aanvraag werkte, stelt niet vast en stuurt niet terug.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: BijstandsbesluitTerVaststelling }
  | { soort: 'klaar'; zaaknummer: string }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'vaststellen-bericht';
const NIET_GEVONDEN = 'Dit besluit wacht niet (meer) op vaststellen';

export function BijstandVaststellenScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsbesluitTerVaststelling(id).then(
      (besluit) => actief && zetStand(besluit ? { soort: 'gevonden', besluit } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const besluit = stand.soort === 'gevonden' ? stand.besluit : undefined;
  return (
    <div className="zaak bijstand">
      <Link href="/bijstand/besluiten">Terug naar de besluiten</Link>
      <div className="zaak__kop">
        <Schermkop
          titel="Besluit"
          bij="bij aanvraag"
          zaaknummer={stand.soort === 'klaar' ? stand.zaaknummer : besluit?.zaaknummer}
        />
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          {NIET_GEVONDEN}. Is het al vastgesteld of teruggestuurd, of werkt de consulent er weer aan, dan staat het niet
          meer bij de besluiten.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {besluit && (
        <div className="zaak__overzicht">
          <div className="zaak__kolom">
            <Onderbouwing besluit={besluit} />
          </div>
          <div className="zaak__kolom">
            <Kaart variant="overzicht" titel="De brief">
              <p className="uitvoeringsplatform-uitleg">
                Zo wordt de brief. Het kenmerk en de dagtekening komen erbij als je het besluit vaststelt.
              </p>
              <Bijstandsbrief tekst={besluit.tekst} aan={besluit.inwoner.naam} zaaknummer={besluit.zaaknummer} />
            </Kaart>
            <Beslissen
              besluit={besluit}
              onKlaar={(tekst) => {
                zetStand({ soort: 'klaar', zaaknummer: besluit.zaaknummer });
                zetBericht(tekst);
                focusNa(STATUS_ID);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** Waar het besluit op rust. Een vraag zonder antwoord was niet aan de orde. */
function Onderbouwing({ besluit: b }: { besluit: BijstandsbesluitTerVaststelling }) {
  return (
    <>
      <Kaart variant="overzicht" titel="Aanvraag en voorstel">
        {b.eerstLatenReageren && <EerstLatenReageren />}
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Voorstel</dt>
          <dd>{besluitInWoorden(b.tekst.kern)}</dd>
          <dt>Inwoner</dt>
          <dd>
            {b.inwoner.naam}
            {b.inwoner.leeftijd !== null && `, ${b.inwoner.leeftijd} jaar bij de aanvraag`}
          </dd>
          <dt>Ontvangen op</dt>
          <dd>{datum(b.datumVanOntvangst)}</dd>
          <dt>Besluit uiterlijk</dt>
          <dd>{voorstelUiterlijk(b.beslissing, b.bekendTotEnMet)}</dd>
        </dl>
        <p className="uitvoeringsplatform-uitleg">
          {!isEerderBekend(b.beslissing, b.bekendTotEnMet) &&
            (b.beslissing?.uitleg ??
              'Dit besluit komt naast het eerste besluit bij deze aanvraag. Het eerste besluit verandert niet.')}
          {b.bekendTotEnMet !== null &&
            ' Een besluit om een aanvraag niet te behandelen moet binnen vier weken na de laatste dag voor de stukken bekend zijn (Algemene wet bestuursrecht, art. 4:5). Klopt het voorstel niet, stuur het dan terug; de gemeente beslist dan op de aanvraag zelf.'}
        </p>
      </Kaart>
      {b.beoordeling !== null && <BeoordelingEnBerekening besluit={b} beoordeling={b.beoordeling} />}
      {b.vervolg !== null && <NaDeToekenning vervolg={b.vervolg} />}
      <Kaart variant="overzicht" titel="Documenten">
        {b.documenten.length === 0 ? (
          <Paragraph>Er zijn geen documenten bij deze aanvraag.</Paragraph>
        ) : (
          <Documentenlijst documenten={b.documenten} adres={(document) => besluitdocumentAdres(b.id, document)} />
        )}
      </Kaart>
    </>
  );
}

function BeoordelingEnBerekening({
  besluit: b,
  beoordeling,
}: {
  besluit: BijstandsbesluitTerVaststelling;
  beoordeling: NonNullable<BijstandsbesluitTerVaststelling['beoordeling']>;
}) {
  const beantwoord = (Object.keys(VRAAG) as Onderdeel[]).filter((o) => beoordeling[o].antwoord !== null);
  return (
    <>
      <Kaart variant="overzicht" titel="Beoordeling">
        {beantwoord.length === 0 ? (
          <Paragraph>Er is nog geen vraag beantwoord.</Paragraph>
        ) : (
          <dl className="uitvoeringsplatform-gegevens">
            {beantwoord.map((onderdeel) => {
              const { antwoord, toelichting } = beoordeling[onderdeel];
              return (
                <Fragment key={onderdeel}>
                  <dt>{hoofdletter(VRAAG[onderdeel].kort)}</dt>
                  <dd className="uitvoeringsplatform-vrije-tekst">
                    {toelichting === '' ? antwoord : `${antwoord}: ${toelichting}`}
                  </dd>
                </Fragment>
              );
            })}
          </dl>
        )}
      </Kaart>
      <Kaart variant="overzicht" titel="Berekening">
        {b.berekening === null ? (
          <Paragraph>
            {b.tekst.kern.soort === 'niet behandelen'
              ? 'Er is niets berekend: de gemeente beslist niet op de aanvraag zelf.'
              : 'Er is niets berekend: de beoordeling stopte bij een nee.'}
          </Paragraph>
        ) : (
          <Berekeningsstappen berekening={b.berekening} />
        )}
      </Kaart>
    </>
  );
}

/** Waar een later besluit op rust (R-070). */
function NaDeToekenning({ vervolg: v }: { vervolg: NonNullable<BijstandsbesluitTerVaststelling['vervolg']> }) {
  return (
    <>
      <Kaart variant="overzicht" titel="Wat er na de toekenning bekend werd">
        <ul className="uitvoeringsplatform-linklijst">
          {v.feiten.map((feit) => (
            <li key={feit.volgnummer}>{vervolgfeitInWoorden(feit)}</li>
          ))}
        </ul>
      </Kaart>
      <Kaart variant="overzicht" titel="Wat er terug te vorderen is">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Eigen bijdrage bij de toekenning</dt>
          <dd>{toonBedrag(v.eigenBijdrageToen)}</dd>
          <dt>Eigen bijdrage nu</dt>
          <dd>{toonBedrag(v.eigenBijdrageNu)}</dd>
          <dt>Toegekende bijstand</dt>
          <dd>{toonBedrag(v.toegekend)}</dd>
          <dt>Bijstand bij de eigen bijdrage van nu</dt>
          <dd>{toonBedrag(v.bijstandNu)}</dd>
          <dt>Verschil</dt>
          <dd>{toonBedrag(v.verschil)}</dd>
          <dt>Teruggekregen door de inwoner</dt>
          <dd>{toonBedrag(v.teruggekregen)}</dd>
          {v.eerderBesloten > 0 && (
            <>
              <dt>Daarover is al eerder besloten</dt>
              <dd>{toonBedrag(v.eerderBesloten)}</dd>
            </>
          )}
          <dt>Hoogstens terug te vorderen</dt>
          <dd>{toonBedrag(v.hoogstens)}</dd>
        </dl>
        <p className="uitvoeringsplatform-uitleg">
          Terugvorderen kan tot het verschil, en nooit meer dan de inwoner terugkreeg. De gemeente kan er om dringende
          redenen ook geheel of deels van afzien (Participatiewet, art. 58).
        </p>
      </Kaart>
    </>
  );
}

const VASTSTELLEN = 'vaststellen';
const TERUGSTUREN = 'terugsturen';
const REDEN = 'terugsturen-reden';

const watErNuIs = ({ kenmerk, dagtekening, bezwaarTot }: VastgesteldBijstandsbesluit): string =>
  bezwaarTot === null
    ? `Het besluit is vastgesteld op ${datum(dagtekening)}, met kenmerk ${kenmerk}. De consulent verstuurt het per post; pas dan begint de termijn voor bezwaar.`
    : `Het besluit is vastgesteld en bekendgemaakt op ${datum(dagtekening)}, met kenmerk ${kenmerk}. De inwoner leest het in het portaal. Bezwaar kan tot en met ${datum(bezwaarTot)}.`;

function Beslissen({
  besluit: b,
  onKlaar,
}: {
  besluit: BijstandsbesluitTerVaststelling;
  onKlaar: (bericht: string) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(['reden'], NIET_GEVONDEN);
  const [stap, zetStap] = useState<'geen' | 'vaststellen' | 'terugsturen'>('geen');
  const [reden, zetReden] = useState('');
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(reden !== '');
  const perPost = b.kanaal === 'post';
  const termijn = b.beslissing === null ? '' : ' De beslistermijn loopt door.';
  const vaststellen = perPost ? 'Vaststellen' : 'Vaststellen en bekendmaken';

  async function stelVast() {
    const klaar = await doe(() => stelBijstandsbesluitVast(b), 'Het besluit is niet vastgesteld');
    if (klaar) return onKlaar(watErNuIs(klaar));
    zetStap('geen');
  }

  async function stuurTerug(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () => stuurBijstandsbesluitTerug(b, reden.trim()),
      'Het besluit is niet teruggestuurd',
      reden.trim() === '' ? { reden: 'Schrijf wat er aan het besluit mankeert.' } : {},
    );
    if (!klaar) return;
    zetReden('');
    onKlaar(
      `Het besluit is teruggestuurd naar de consulent. Die leest de reden en biedt het daarna opnieuw aan.${termijn}`,
    );
  }

  return (
    <Kaart variant="overzicht" titel={stap === 'terugsturen' ? 'Terugsturen' : vaststellen}>
      <form
        ref={formulier}
        noValidate
        onSubmit={(e) => void stuurTerug(e)}
        aria-label={stap === 'terugsturen' ? 'Terugsturen' : vaststellen}
      >
        {melding}
        {b.houdtTegen !== null ? (
          <Paragraph>Je werkte zelf aan deze aanvraag. Een ander stelt het besluit vast of stuurt het terug.</Paragraph>
        ) : stap === 'terugsturen' ? (
          <>
            <div data-veld="reden">
              <Veld
                id={REDEN}
                label="Wat moet de consulent aanpassen?"
                uitleg={`Alleen de consulent leest dit. Hoogstens ${MAX_TERUGSTUURREDEN} tekens.`}
                fout={foutBij('reden')}
              >
                {(koppeling) => (
                  <textarea
                    {...koppeling}
                    rows={4}
                    readOnly={bezig}
                    value={reden}
                    onChange={(e) => zetReden(e.target.value)}
                  />
                )}
              </Veld>
            </div>
            <div className="uitvoeringsplatform-verslag__knoppen">
              <Button type="submit" purpose="primary" disabled={bezig}>
                Terugsturen naar de consulent
              </Button>
              <Button
                type="button"
                purpose="secondary"
                disabled={bezig}
                onClick={() => {
                  if (bezig) return;
                  zetReden('');
                  zetStap('geen');
                  focusNa(TERUGSTUREN);
                }}
              >
                Annuleren
              </Button>
            </div>
          </>
        ) : stap === 'vaststellen' ? (
          <Bevestiging
            kop={perPost ? 'Het besluit vaststellen?' : 'Het besluit vaststellen en bekendmaken?'}
            niveau={3}
            ja={`Ja, ${vaststellen.toLowerCase()}`}
            bezig={bezig}
            onJa={() => void stelVast()}
            onAnnuleren={() => {
              zetStap('geen');
              focusNa(VASTSTELLEN);
            }}
          >
            {perPost
              ? 'De consulent verstuurt het besluit daarna per post, met de dag van vandaag als dagtekening. '
              : 'De inwoner krijgt het besluit als bericht in het portaal, met de dag van vandaag als dagtekening. '}
            Dit kan niet worden teruggedraaid.
          </Bevestiging>
        ) : (
          <>
            {perPost && (
              <Paragraph>
                De inwoner krijgt geen berichten via het portaal. Na het vaststellen verstuurt de consulent de brief per
                post; pas dan is het besluit bekendgemaakt.
              </Paragraph>
            )}
            <Paragraph>Klopt er iets niet, stuur het dan terug naar de consulent.{termijn}</Paragraph>
            <div className="uitvoeringsplatform-verslag__knoppen">
              <Button id={VASTSTELLEN} type="button" purpose="primary" onClick={() => zetStap('vaststellen')}>
                {vaststellen}
              </Button>
              <Button
                id={TERUGSTUREN}
                type="button"
                purpose="secondary"
                onClick={() => {
                  zetStap('terugsturen');
                  focusNa(REDEN);
                }}
              >
                Terugsturen
              </Button>
            </div>
          </>
        )}
      </form>
    </Kaart>
  );
}
