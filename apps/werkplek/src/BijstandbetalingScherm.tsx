import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useState } from 'react';
import { type Bijstandsrekening, haalBijstandsrekening, legRekeningnummerVast } from './bff/bijstandsrekening';
import { puntRekeningnummer } from './BijstandEerstNodig';
import { useBijstandshandeling } from './Bijstandhandeling';
import { EerstNodig } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';
import { BijstandZaakkop } from './Zaakkop';
import './zaak.css';
import './bijstand.css';

// De betaling bij een aanvraag voor bijzondere bijstand, voor de consulent (R-069 van inkomen, ADR-0049): hoe het ermee staat, en een ander rekeningnummer
// vastleggen. Het nummer dat er staat, geeft de API niet. Of er iets kan, en wat het doet, zegt `mogelijk`. Vrijgeven doet een uitkeringsadministrateur.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; betaling: Bijstandsrekening }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'betaling-bericht';

export function BijstandbetalingScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsrekening(id).then(
      (betaling) => actief && zetStand(betaling ? { soort: 'gevonden', betaling } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const betaling = stand.soort === 'gevonden' ? stand.betaling : undefined;
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Betaling" geenToegang={stand.soort === 'niet gevonden'} zaak={betaling} />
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
          De betaling kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {betaling && (
        <>
          {betaling.mogelijk === 'vervangen' && <EerstNodig punten={[puntRekeningnummer()]} />}
          <Betaalstand betaling={betaling} />
          {betaling.mogelijk !== null && (
            <Rekeningnummer
              key={betaling.rekening}
              betaling={betaling}
              onVastgelegd={(nieuw, tekst) => {
                zetStand({ soort: 'gevonden', betaling: nieuw });
                zetBericht(tekst);
                focusNa(STATUS_ID);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

const UITLEG: Readonly<Record<NonNullable<Bijstandsrekening['stand']>, string>> = {
  klaargezet: 'Een uitkeringsadministrateur geeft haar vrij.',
  vrijgegeven: 'Het systeem biedt haar aan het financiële systeem aan.',
  onbekend: 'Het financiële systeem gaf nog geen antwoord. De uitkeringsadministrateur houdt dit in de gaten.',
  aangenomen: 'Het financiële systeem nam haar aan. Het geld is nog niet afgeschreven.',
  uitgevoerd: 'Het geld is afgeschreven.',
  geweigerd: 'Het financiële systeem weigerde haar. De uitkeringsadministrateur zoekt dit uit.',
  teruggeboekt: 'Het geld kwam terug. De inwoner heeft het dus niet.',
  'buiten het systeem betaald': 'De gemeente betaalde op een andere manier.',
};

function Betaalstand({
  betaling: { stand, weigerreden, afhandeling, uiterlijk, dringend, mogelijk },
}: {
  betaling: Bijstandsrekening;
}) {
  return (
    <Kaart variant="overzicht" titel="Hoe het ervoor staat">
      {stand === null ? (
        <Paragraph>Er is nog geen betaling. Die komt er als een toekenning is bekendgemaakt.</Paragraph>
      ) : (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Stand</dt>
          <dd>
            {stand}.{' '}
            {stand === 'geweigerd' && weigerreden === 'rekeningnummer'
              ? 'Het financiële systeem weigerde het rekeningnummer.'
              : UITLEG[stand]}
          </dd>
          {afhandeling && (
            <>
              <dt>Betaald op</dt>
              <dd>{datum(afhandeling.betaaldOp)}</dd>
              <dt>Hoe er is betaald</dt>
              <dd>{afhandeling.toelichting}</dd>
            </>
          )}
          {uiterlijk !== null && stand !== 'uitgevoerd' && afhandeling === null && (
            <>
              <dt>Betalen uiterlijk</dt>
              <dd>
                {datum(uiterlijk)} {dringend && <DataBadge>dringend</DataBadge>}
              </dd>
            </>
          )}
        </dl>
      )}
      {mogelijk === null && (stand === 'onbekend' || stand === 'aangenomen') && (
        <Paragraph>De betaling is al aangeboden. Een ander rekeningnummer kan nu niet.</Paragraph>
      )}
    </Kaart>
  );
}

function Rekeningnummer({
  betaling,
  onVastgelegd,
}: {
  betaling: Bijstandsrekening;
  onVastgelegd: (betaling: Bijstandsrekening, bericht: string) => void;
}) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(['rekeningnummer']);
  const [nummer, zetNummer] = useState('');
  const vervangen = betaling.mogelijk === 'vervangen';
  // Een aanvraag op papier noemde het nummer niet (R-097).
  const eerste = betaling.rekening === 0;
  const titel = eerste ? 'Rekeningnummer' : 'Ander rekeningnummer';

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const nieuw = await doe(
      () => legRekeningnummerVast(betaling, nummer.trim()),
      'Het rekeningnummer is niet vastgelegd',
      nummer.trim() === ''
        ? { rekeningnummer: 'Vul een rekeningnummer (IBAN) in, bijvoorbeeld NL91 ABNA 0417 1643 00.' }
        : {},
    );
    if (nieuw === undefined) return;
    onVastgelegd(
      nieuw,
      vervangen
        ? 'Er staat een nieuwe betaling klaar. Een uitkeringsadministrateur geeft haar vrij.'
        : eerste
          ? 'Het rekeningnummer is vastgelegd.'
          : `Vastgelegd: er geldt een ander rekeningnummer.${nieuw.stand === null ? '' : ' Een uitkeringsadministrateur geeft de betaling vrij.'}`,
    );
  }

  return (
    <Kaart variant="overzicht" titel={titel}>
      <p className="uitvoeringsplatform-uitleg">
        {vervangen
          ? 'Leg vast wat de inwoner doorgaf. Er komt dan een nieuwe betaling van hetzelfde bedrag. Jij kunt haar niet zelf vrijgeven.'
          : eerste
            ? 'Het rekeningnummer van de inwoner is nog niet bekend. Zonder nummer kan de gemeente geen bijstand toekennen.'
            : 'Geeft de inwoner een ander nummer door, leg het dan hier vast.'}
        {betaling.stand === 'teruggeboekt' && ' Klopt het oude nummer toch, vul dat dan opnieuw in.'}
        {betaling.stand === 'vrijgegeven' && ' De betaling is al vrijgegeven; dat vervalt, en moet daarna opnieuw.'}
      </p>
      <form ref={formulier} noValidate aria-label={titel} onSubmit={(e) => void verstuur(e)}>
        {melding}
        <div data-veld="rekeningnummer">
          <Veld
            id="rekeningnummer"
            label="Rekeningnummer (IBAN)"
            uitleg={`Ga na dat het van de inwoner is.${eerste ? '' : ' Je ziet hier niet welk nummer er nu staat.'}`}
            fout={foutBij('rekeningnummer')}
          >
            {(koppeling) => (
              <input
                {...koppeling}
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={nummer}
                onChange={(e) => tenzijBezig(zetNummer)(e.target.value)}
              />
            )}
          </Veld>
        </div>
        <Button type="submit" purpose="primary" disabled={bezig}>
          {vervangen ? 'Nieuwe betaling klaarzetten' : 'Vastleggen'}
        </Button>
      </form>
    </Kaart>
  );
}
