import { Button } from '@nl-design-system-candidate/button-react';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import { AlOntvangen } from './AlOntvangen';
import { BffFout, bezetTekst, haalKinderen, type JeugdhulpAangevraagd, type Kind, vraagJeugdhulpAan } from './bff';
import { EersteEmailadres, EMAILADRES_ID, GEEN_GELDIG_ADRES, useVraagtOmEmailadres } from './EersteEmailadres';
import { Vervolg } from './JeugdaanvraagScherm';
import { datum } from './opmaak';
import { useFocusOpInvoer } from './useFocusOpInvoer';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';
import { Schermkop } from './Schermkop';

// Een ouder vraagt jeugdhulp aan voor een kind (R-037, R-038; ADR-0043). De lijst bevat alleen de kinderen voor wie de
// API nu vaststelt dat deze ouder mag handelen; bij het versturen toetst ze dat opnieuw. Mag het niet, dan zegt het
// portaal niet waarom: de reden gaat over het gezag en het kind, en staat alleen in de audit (JG-I1). Een aanvraag is
// een verzoek om een besluit (Awb art. 1:3 lid 3); er gaat geen melding aan vooraf, zoals bij de Wmo.

/** De enige voorziening in deze proef (R-037). De API kent de lijst en weigert elke andere. */
const VOORZIENING = { id: 'jeugdhulp-ambulant', naam: 'ambulante jeugdhulp' };
const LANGSTE_HULPVRAAG = 4000;

type Stand =
  | { soort: 'laden' }
  | { soort: 'fout' }
  | { soort: 'geen kind' }
  | { soort: 'formulier'; kinderen: Kind[] }
  | { soort: 'ontvangen'; voornaam: string; aangevraagd: JeugdhulpAangevraagd };

type Verzendfout = 'niet ingesteld' | 'adres' | 'al ontvangen' | 'fout' | { bezet: string } | null;

export function JeugdhulpAanvragenScherm() {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [kind, zetKind] = useState<string | undefined>(undefined);
  const [hulpvraag, zetHulpvraag] = useState('');
  const [instemming, zetInstemming] = useState(false);
  const vraagtOmEmailadres = useVraagtOmEmailadres();
  const [emailadres, zetEmailadres] = useState('');
  const [geprobeerd, zetGeprobeerd] = useState(false);
  const [verzendfout, zetVerzendfout] = useState<Verzendfout>(null);
  const { bezig, verzend } = useVerzending();
  const [inzending] = useInzending();
  const focusOpInvoer = useFocusOpInvoer();
  const kop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    haalKinderen().then(
      (kinderen) => zetStand(kinderen.length === 0 ? { soort: 'geen kind' } : { soort: 'formulier', kinderen }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  // Na het versturen de focus op de kop, zodat een schermlezer meldt wat er is gebeurd.
  useEffect(() => {
    if (geprobeerd && (stand.soort === 'ontvangen' || stand.soort === 'geen kind')) kop.current?.focus();
  }, [stand.soort, geprobeerd]);

  const kindfout = kind === undefined ? 'Kies voor wie u hulp vraagt.' : undefined;
  const hulpvraagfout =
    hulpvraag.trim() === ''
      ? 'Vul in waar uw kind hulp bij nodig heeft.'
      : hulpvraag.trim().length > LANGSTE_HULPVRAAG
        ? `Uw tekst is te lang. Gebruik hoogstens ${LANGSTE_HULPVRAAG} tekens.`
        : undefined;

  async function versturen(kinderen: Kind[]) {
    zetGeprobeerd(true);
    zetVerzendfout(null);
    const gekozen = kinderen.find((k) => k.sleutel === kind);
    if (gekozen === undefined || hulpvraagfout !== undefined) {
      focusOpInvoer(gekozen === undefined ? 'kind' : 'hulpvraag');
      return;
    }
    const adres = instemming && vraagtOmEmailadres ? emailadres.trim() : '';
    let ongeldigAdres = false;
    await verzend(async () => {
      try {
        const aangevraagd = await vraagJeugdhulpAan({
          kind: gekozen.sleutel,
          voorziening: VOORZIENING.id,
          hulpvraag: hulpvraag.trim(),
          instemmingPortaal: instemming,
          inzending,
          emailadres: adres === '' ? undefined : adres,
        });
        zetStand({ soort: 'ontvangen', voornaam: gekozen.voornaam, aangevraagd });
      } catch (fout) {
        const bezet = bezetTekst(fout, 'Uw aanvraag is niet verstuurd', 'Het portaal');
        if (bezet !== null) zetVerzendfout({ bezet });
        // Het mag intussen niet meer: hetzelfde scherm als wanneer het nooit mocht.
        else if (fout instanceof BffFout && fout.status === 404) zetStand({ soort: 'geen kind' });
        else if (fout instanceof BffFout && fout.status === 409) zetVerzendfout('al ontvangen');
        else if (fout instanceof BffFout && fout.reden === GEEN_GELDIG_ADRES) {
          zetVerzendfout('adres');
          ongeldigAdres = true;
        } else zetVerzendfout(fout instanceof BffFout && fout.status === 422 ? 'niet ingesteld' : 'fout');
      }
    });
    // Pas na het verzenden: tot dan staat het veld uit en neemt het geen focus aan.
    if (ongeldigAdres) focusOpInvoer(EMAILADRES_ID);
  }

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort !== 'ontvangen' && (
        <div ref={stand.soort === 'geen kind' ? kop : undefined} tabIndex={-1}>
          <Schermkop titel="Jeugdhulp aanvragen" />
        </div>
      )}
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De gegevens voor uw aanvraag konden niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geen kind' && (
        <Mededeling rol="status">
          <Paragraph>U kunt nu niet via dit portaal jeugdhulp aanvragen.</Paragraph>
          <Paragraph>
            Heeft uw kind hulp nodig? Neem dan contact op met de gemeente. Is er direct gevaar? Bel 112.
          </Paragraph>
        </Mededeling>
      )}
      {stand.soort === 'formulier' && (
        <>
          <Paragraph>
            U vraagt de gemeente om een besluit over {VOORZIENING.naam} voor uw kind. U ziet hier alleen kinderen jonger
            dan twaalf jaar voor wie u volgens de gegevens van de overheid mag beslissen. Mist u een kind? Neem dan
            contact op met de gemeente.
          </Paragraph>
          <Keuzegroep
            id="kind"
            legenda="Voor wie vraagt u hulp?"
            uitgeschakeld={bezig}
            fout={geprobeerd ? kindfout : undefined}
            opties={stand.kinderen.map((k) => ({ waarde: k.sleutel, label: `${k.voornaam} (${k.leeftijd} jaar)` }))}
            gekozen={kind}
            onKies={zetKind}
          />
          <Veld
            id="hulpvraag"
            label="Waar heeft uw kind hulp bij nodig?"
            uitleg="Beschrijf in uw eigen woorden wat er speelt. Proof of concept: gebruik alleen verzonnen gegevens."
            fout={geprobeerd ? hulpvraagfout : undefined}
          >
            {(koppeling) => (
              <textarea
                rows={6}
                value={hulpvraag}
                disabled={bezig}
                {...koppeling}
                onChange={(e) => zetHulpvraag(e.target.value)}
              />
            )}
          </Veld>
          <Veld
            id="instemming"
            uitleg="De gemeente mag u alleen via dit portaal berichten sturen als u dat zelf aangeeft, zoals het besluit op deze aanvraag (Awb, art. 2:8). Zonder uw instemming krijgt u het besluit per post. Uw keuze geldt alleen voor deze aanvraag."
          >
            {/* Het keuzevakje binnen zijn eigen label; geen ID nodig. */}
            {({ 'aria-describedby': beschrijving }) => (
              <label>
                <input
                  type="checkbox"
                  checked={instemming}
                  disabled={bezig}
                  aria-describedby={beschrijving}
                  onChange={(e) => zetInstemming(e.target.checked)}
                />{' '}
                Ik ontvang berichten over deze aanvraag via dit portaal
              </label>
            )}
          </Veld>
          {instemming && vraagtOmEmailadres && (
            <EersteEmailadres
              adres={emailadres}
              onWijzig={zetEmailadres}
              ongeldig={verzendfout === 'adres'}
              uitgeschakeld={bezig}
            />
          )}
          {verzendfout === 'al ontvangen' && <AlOntvangen wat="aanvraag" />}
          {verzendfout !== null && verzendfout !== 'al ontvangen' && verzendfout !== 'adres' && (
            <Mededeling soort="fout" rol="alert">
              {verzendfout === 'niet ingesteld'
                ? 'Bij uw gemeente kunt u nog geen jeugdhulp aanvragen via dit portaal. Neem contact op met de gemeente.'
                : verzendfout === 'fout'
                  ? 'Uw aanvraag kon niet worden verstuurd. Probeer het opnieuw.'
                  : verzendfout.bezet}
            </Mededeling>
          )}
          <Button purpose="primary" disabled={bezig} onClick={() => void versturen(stand.kinderen)}>
            Aanvraag versturen
          </Button>
        </>
      )}
      {stand.soort === 'ontvangen' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Schermkop titel="Uw aanvraag is ontvangen" />
          </div>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Zaaknummer</dt>
            <dd>{stand.aangevraagd.zaaknummer}</dd>
            <dt>Aangevraagd</dt>
            <dd>
              {VOORZIENING.naam} voor {stand.voornaam}
            </dd>
            <dt>Ontvangen op</dt>
            <dd>{datum(stand.aangevraagd.ontvangstbevestiging.datumVanOntvangst)}</dd>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{datum(stand.aangevraagd.ontvangstbevestiging.beslissing.einddatum)}</dd>
          </dl>
          <Vervolg {...stand.aangevraagd.ontvangstbevestiging} />
          <Paragraph>
            <Link href={`/jeugd/aanvragen/${encodeURIComponent(stand.aangevraagd.id)}`}>Bekijk uw aanvraag</Link>
          </Paragraph>
        </>
      )}
    </>
  );
}
