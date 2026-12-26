import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import type { Bijstandsbericht } from './bff';
import { Vervolg } from './BijstandsaanvraagScherm';
import { datum } from './opmaak';

// Een bericht over bijzondere bijstand (R-060 en R-063 van inkomen): een momentopname. De teksten komen uit de API.

export const BIJSTANDSBERICHT: Readonly<Record<Bijstandsbericht['soort'], { inDeLijst: string; kop: string }>> = {
  ontvangstbevestiging: {
    inDeLijst: 'Ontvangstbevestiging van uw aanvraag voor bijzondere bijstand',
    kop: 'Uw aanvraag voor bijzondere bijstand is ontvangen',
  },
  'aanvulling gevraagd': {
    inDeLijst: 'Vraag om stukken bij uw aanvraag voor bijzondere bijstand',
    kop: 'De gemeente vraagt om stukken voor uw aanvraag',
  },
};

type Van<S extends Bijstandsbericht['soort']> = Extract<Bijstandsbericht, { soort: S }>['inhoud'];

export function BijstandsberichtInhoud({ bericht }: { bericht: Bijstandsbericht }) {
  return (
    <>
      {bericht.soort === 'ontvangstbevestiging' ? (
        <Ontvangst {...bericht.inhoud} />
      ) : (
        <Aanvulling {...bericht.inhoud} />
      )}
      <Paragraph>
        <Link href={`/bijstand/aanvragen/${encodeURIComponent(bericht.aanvraag)}`}>
          {bericht.soort === 'aanvulling gevraagd' ? 'Stuur de stukken bij uw aanvraag' : 'Bekijk uw aanvraag'}
        </Link>
      </Paragraph>
    </>
  );
}

function Ontvangst(inhoud: Van<'ontvangstbevestiging'>) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Ontvangen op</dt>
        <dd>{datum(inhoud.datumVanOntvangst)}</dd>
        <dt>Beslissing uiterlijk op</dt>
        <dd>{datum(inhoud.beslissing.einddatum)}</dd>
      </dl>
      <Vervolg {...inhoud} />
    </>
  );
}

function Aanvulling({ gevraagdOp, uiterlijk, stukken, uitleg }: Van<'aanvulling gevraagd'>) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Gevraagd op</dt>
        <dd>{datum(gevraagdOp)}</dd>
        <dt>Sturen tot en met</dt>
        <dd>{datum(uiterlijk)}</dd>
      </dl>
      <Kaart titel="Deze stukken heeft de gemeente nodig">
        <ul className="uitvoeringsplatform-linklijst">
          {stukken.map((stuk) => (
            <li key={stuk.soort}>{stuk.uitleg}</li>
          ))}
        </ul>
      </Kaart>
      {uitleg.map((alinea) => (
        <Paragraph key={alinea}>{alinea}</Paragraph>
      ))}
    </>
  );
}
