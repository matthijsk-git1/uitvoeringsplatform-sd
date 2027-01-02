import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { AlsnogInstemmen, Ingestemd } from './AlsnogInstemmen';
import {
  type EigenJeugddocument,
  haalJeugdaanvraag,
  haalJeugddocumenten,
  type Jeugdaanvraag,
  jeugddocumentUrl,
  stemInVoorJeugd,
} from './bff';
import { GedeeldeDocumenten } from './GedeeldeDocumenten';
import { beslissingUiterlijk, datum } from './opmaak';
import { Schermkop } from './Schermkop';

// Eén aanvraag voor jeugdhulp (R-039). Bestaat ze niet, of mag deze ouder nu niet meekijken, dan staat er hetzelfde:
// het scherm verraadt niet welke van de twee (JG-I1 van het dreigingsmodel).

type Stand =
  { soort: 'laden' } | { soort: 'niet gevonden' } | { soort: 'fout' } | { soort: 'geladen'; aanvraag: Jeugdaanvraag };

export function JeugdaanvraagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalJeugdaanvraag(id).then(
      (aanvraag) => zetStand(aanvraag === undefined ? { soort: 'niet gevonden' } : { soort: 'geladen', aanvraag }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <>
          <Schermkop titel="Aanvraag niet gevonden" />
          <Mededeling soort="fout" rol="alert">
            U kunt deze aanvraag nu niet bekijken. Heeft u een vraag? Neem contact op met de gemeente.
          </Mededeling>
        </>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'geladen' && <Aanvraag aanvraag={stand.aanvraag} />}
    </>
  );
}

const naamVanDocument = ({ soort }: EigenJeugddocument) => soort.charAt(0).toUpperCase() + soort.slice(1);

function Aanvraag({ aanvraag }: { aanvraag: Jeugdaanvraag }) {
  const [ingestemd, zetIngestemd] = useState(false);
  const { besluit, intrekking, einde } = aanvraag;
  // Er komt nog een besluit: er is er geen, en de zaak eindigde niet zonder (R-049, R-095 en R-096).
  const loopt = besluit === null && intrekking === null && einde === null;
  return (
    <>
      <Schermkop titel="Jeugdhulp" zaaknummer={aanvraag.zaaknummer}>{`Jeugdhulp voor ${aanvraag.voornaam}`}</Schermkop>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Zaaknummer</dt>
        <dd>{aanvraag.zaaknummer}</dd>
        <dt>Aangevraagd</dt>
        <dd>{aanvraag.voorziening}</dd>
        <dt>Ontvangen op</dt>
        <dd>{datum(aanvraag.datumVanOntvangst)}</dd>
        {loopt && (
          <>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{beslissingUiterlijk(aanvraag.beslissing, 'iets van u')}</dd>
          </>
        )}
        {aanvraag.intrekking !== null && (
          <>
            <dt>Ingetrokken op</dt>
            <dd>{datum(aanvraag.intrekking.ingetrokkenOp)}</dd>
          </>
        )}
        {einde !== null && (
          <>
            <dt>{einde.soort === 'doorgestuurd' ? 'Doorgestuurd op' : 'Gesloten op'}</dt>
            <dd>{datum(einde.op)}</dd>
          </>
        )}
        {aanvraag.besluit !== null && (
          <>
            <dt>Besluit van</dt>
            <dd>{datum(aanvraag.besluit.dagtekening)}</dd>
            {aanvraag.besluit.verzondenOp !== null && (
              <>
                <dt>Per post verstuurd op</dt>
                <dd>{datum(aanvraag.besluit.verzondenOp)}</dd>
              </>
            )}
          </>
        )}
        <dt>Berichten via dit portaal</dt>
        <dd>{aanvraag.instemmingPortaal || ingestemd ? 'ja' : 'nee'}</dd>
      </dl>
      {ingestemd && <Ingestemd />}
      {aanvraag.kanNogInstemmen && !ingestemd && (
        <AlsnogInstemmen
          gevolg="Dit geldt alleen voor deze aanvraag."
          stemIn={() => stemInVoorJeugd(aanvraag.id)}
          naAfloop={() => zetIngestemd(true)}
        />
      )}
      {loopt && !aanvraag.instemmingPortaal && !aanvraag.kanNogInstemmen && (
        <Paragraph>
          U krijgt het besluit per post, niet via dit portaal. Neem contact op met de gemeente als u vragen heeft over
          uw aanvraag.
        </Paragraph>
      )}
      {aanvraag.intrekking !== null && (
        <Paragraph>
          U heeft deze aanvraag ingetrokken. U krijgt er geen besluit over.{' '}
          {aanvraag.intrekking.bericht === null ? (
            'De gemeente stuurt u hierover een brief.'
          ) : (
            <Link href={`/berichten/${encodeURIComponent(aanvraag.intrekking.bericht)}`}>Lees de bevestiging</Link>
          )}
        </Paragraph>
      )}
      {einde !== null && (
        <Paragraph>
          {einde.soort === 'doorgestuurd'
            ? 'De gemeente heeft uw aanvraag doorgestuurd en behandelt haar niet verder.'
            : 'De gemeente heeft deze zaak gesloten.'}{' '}
          U krijgt er geen besluit over.{' '}
          {einde.bericht === null ? (
            'Heeft u een vraag? Neem dan contact op met de gemeente.'
          ) : (
            <Link href={`/berichten/${encodeURIComponent(einde.bericht)}`}>Lees de bevestiging</Link>
          )}
        </Paragraph>
      )}
      {aanvraag.besluit !== null && (
        <Paragraph>
          {aanvraag.besluit.bericht === null ? (
            'U krijgt het besluit per post. Daarin staat ook hoe u bezwaar kunt maken.'
          ) : (
            <Link href={`/berichten/${encodeURIComponent(aanvraag.besluit.bericht)}`}>Lees het besluit</Link>
          )}
        </Paragraph>
      )}
      <Kaart titel="Uw hulpvraag">
        <Paragraph className="uitvoeringsplatform-vrije-tekst">{aanvraag.hulpvraag}</Paragraph>
      </Kaart>
      <GedeeldeDocumenten
        zaak={aanvraag.id}
        haal={haalJeugddocumenten}
        naam={naamVanDocument}
        adres={jeugddocumentUrl}
      />
      {/* Is de zaak gesloten, dan loopt er een andere, of het kind is overleden (R-096): dan hoort hier niets over acute nood. */}
      {einde?.soort !== 'gesloten' && <Vervolg {...aanvraag} beslissing={loopt ? aanvraag.beslissing : null} />}
    </>
  );
}

/** Wat er nu gebeurt (R-038), ook na het aanvragen. De teksten komen uit de API; het portaal verzint ze niet. */
export function Vervolg({
  beslissing,
  vertrouwenspersoon,
  acuteNood,
}: Pick<Jeugdaanvraag, 'vertrouwenspersoon' | 'acuteNood'> & {
  /** Null als er al is beslist, of als er geen besluit meer komt. */
  beslissing: Pick<Jeugdaanvraag['beslissing'], 'uitleg'> | null;
}) {
  return (
    <>
      {beslissing !== null && (
        <Kaart titel="Wat gebeurt er nu?">
          <Paragraph>{beslissing.uitleg}</Paragraph>
        </Kaart>
      )}
      <Kaart titel="Kan de hulp niet wachten?">
        <Paragraph>{acuteNood.uitleg}</Paragraph>
      </Kaart>
      <Kaart titel="Vertrouwenspersoon">
        <Paragraph>{vertrouwenspersoon.uitleg}</Paragraph>
      </Kaart>
    </>
  );
}
