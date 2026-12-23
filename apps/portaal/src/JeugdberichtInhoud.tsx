import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Besluittekst } from './Besluittekst';
import type { Jeugdbericht } from './bff';
import { Intrekkingsbevestiging } from './Intrekkingsbevestiging';
import { Vervolg } from './JeugdaanvraagScherm';
import { datum } from './opmaak';

// Een bericht over een aanvraag voor jeugdhulp (R-037, R-043 en R-049 van jeugd). In de lijst staat niet over welk kind het
// gaat; in het besluit en in de bevestiging van een intrekking wel.

export const JEUGDBERICHT: Record<Jeugdbericht['soort'], { inDeLijst: string; kop: string }> = {
  ontvangstbevestiging: {
    inDeLijst: 'Ontvangstbevestiging van uw aanvraag voor jeugdhulp',
    kop: 'Uw aanvraag voor jeugdhulp is ontvangen',
  },
  besluit: { inDeLijst: 'Besluit op uw aanvraag voor jeugdhulp', kop: 'Besluit op uw aanvraag voor jeugdhulp' },
  'aanvraag ingetrokken': {
    inDeLijst: 'Bevestiging: uw aanvraag voor jeugdhulp is ingetrokken',
    kop: 'Uw aanvraag voor jeugdhulp is ingetrokken',
  },
};

export function JeugdberichtInhoud({ bericht }: { bericht: Jeugdbericht }) {
  return (
    <>
      {bericht.soort === 'ontvangstbevestiging' && (
        <>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Ontvangen op</dt>
            <dd>{datum(bericht.inhoud.datumVanOntvangst)}</dd>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{datum(bericht.inhoud.beslissing.einddatum)}</dd>
          </dl>
          <Vervolg {...bericht.inhoud} />
        </>
      )}
      {bericht.soort === 'besluit' && (
        <Besluittekst
          besluit={bericht.inhoud}
          voorziening={bericht.inhoud.voorziening}
          jeugdige={bericht.inhoud.kind}
          aanbieder={bericht.inhoud.aanbieder}
        />
      )}
      {bericht.soort === 'aanvraag ingetrokken' && (
        <Intrekkingsbevestiging
          inhoud={bericht.inhoud}
          voorziening={bericht.inhoud.voorziening}
          jeugdige={bericht.inhoud.kind}
        />
      )}
      <Paragraph>
        <Link href={`/jeugd/aanvragen/${encodeURIComponent(bericht.aanvraag)}`}>Bekijk uw aanvraag</Link>
      </Paragraph>
    </>
  );
}
