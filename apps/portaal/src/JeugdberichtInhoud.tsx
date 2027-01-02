import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Aanvulvraag } from './Aanvulvraag';
import { Besluittekst } from './Besluittekst';
import type { Jeugdbericht } from './bff';
import { Eindebevestiging } from './Eindebevestiging';
import { Intrekkingsbevestiging } from './Intrekkingsbevestiging';
import { Vervolg } from './JeugdaanvraagScherm';
import { datum } from './opmaak';
import { Reactievraag } from './Reactievraag';

// Een bericht over een aanvraag voor jeugdhulp (R-037, R-043, R-049 en R-093 tot en met R-096 van jeugd). In de lijst staat niet over welk kind het
// gaat; in het besluit, in de bevestiging van een intrekking en in een vraag aan de ouder wel.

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
  'reactie gevraagd': {
    inDeLijst: 'Vraag om uw reactie over uw aanvraag voor jeugdhulp',
    kop: 'U kunt reageren voordat wij beslissen',
  },
  'aanvulling gevraagd': {
    inDeLijst: 'Vraag om uw aanvraag voor jeugdhulp aan te vullen',
    kop: 'Wij hebben nog iets van u nodig',
  },
  doorgestuurd: {
    inDeLijst: 'Uw aanvraag voor jeugdhulp is doorgestuurd',
    kop: 'Uw aanvraag voor jeugdhulp is doorgestuurd',
  },
  'zaak gesloten': { inDeLijst: 'Uw zaak over jeugdhulp is gesloten', kop: 'Uw zaak over jeugdhulp is gesloten' },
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
          wet="Jeugdwet"
          voorziening={bericht.inhoud.voorziening}
          jeugdige={bericht.inhoud.kind}
          opnieuw={<Link href="/jeugd/aanvragen">Jeugdhulp aanvragen</Link>}
          {...(bericht.inhoud.uitkomst === undefined && { aanbieder: bericht.inhoud.aanbieder })}
        />
      )}
      {bericht.soort === 'aanvraag ingetrokken' && (
        <Intrekkingsbevestiging
          inhoud={bericht.inhoud}
          voorziening={bericht.inhoud.voorziening}
          jeugdige={bericht.inhoud.kind}
        />
      )}
      {bericht.soort === 'reactie gevraagd' && (
        <Reactievraag vraag={bericht.inhoud} waarvoor={`${bericht.inhoud.voorziening} voor ${bericht.inhoud.kind}`} />
      )}
      {bericht.soort === 'aanvulling gevraagd' && (
        <Aanvulvraag vraag={bericht.inhoud} waarvoor={`${bericht.inhoud.voorziening} voor ${bericht.inhoud.kind}`} />
      )}
      {(bericht.soort === 'doorgestuurd' || bericht.soort === 'zaak gesloten') && (
        <Eindebevestiging
          inhoud={bericht.inhoud}
          betreft="aanvraag"
          gegevens={[
            ['Voor', bericht.inhoud.kind],
            ['Aangevraagd', bericht.inhoud.voorziening],
            ['Aanvraagdatum', datum(bericht.inhoud.aanvraagdatum)],
          ]}
        />
      )}
      <Paragraph>
        <Link href={`/jeugd/aanvragen/${encodeURIComponent(bericht.aanvraag)}`}>Bekijk uw aanvraag</Link>
      </Paragraph>
    </>
  );
}
