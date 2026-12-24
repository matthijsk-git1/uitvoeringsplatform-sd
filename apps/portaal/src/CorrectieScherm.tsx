import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useRef, useState } from 'react';
import { type Correctie, haalCorrectie } from './bff';
import { dagVan } from './opmaak';

// Eén eigen correctieverzoek (R-017; GC-061): de eigen tekst, de status en wat de consulent ermee deed.
// Alleen een status is te weinig: bij `niet overgenomen` staat de uitleg er volledig bij (B-025). De taak
// van de consulent is intern en staat er niet. Niet van u of onbekend: de API zegt 404 met een auditregel.

export const CORRECTIESTATUS: Record<Correctie['status'], string> = {
  open: 'open, de consulent bekijkt uw verzoek',
  verwerkt: 'verwerkt, het verslag is aangepast',
  'niet overgenomen': 'niet overgenomen, met uitleg',
};

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; correctie: Correctie } | { soort: 'niet gevonden' } | { soort: 'fout' };

export function CorrectieScherm({ id, correctie }: { id: string; correctie: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const kop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    haalCorrectie(id, correctie).then(
      (gevonden) => zetStand(gevonden ? { soort: 'gevonden', correctie: gevonden } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id, correctie]);
  useEffect(() => {
    if (stand.soort !== 'laden') kop.current?.focus();
  }, [stand.soort]);

  return (
    <>
      <Paragraph>
        <Link href={`/meldingen/${encodeURIComponent(id)}/verslag`}>Terug naar het verslag</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <div ref={kop} tabIndex={-1}>
          <Heading level={1}>Correctieverzoek niet gevonden</Heading>
          <Mededeling soort="fout" rol="alert">
            Dit correctieverzoek kunt u niet bekijken.
          </Mededeling>
        </div>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het correctieverzoek kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Heading level={1}>Uw correctieverzoek</Heading>
          </div>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Verstuurd op</dt>
            <dd>{dagVan(stand.correctie.ingediendOp)}</dd>
            <dt>Over</dt>
            <dd>versie {stand.correctie.versie} van het verslag</dd>
            <dt>Status</dt>
            <dd>{CORRECTIESTATUS[stand.correctie.status]}</dd>
          </dl>
          <Kaart titel="Wat u schreef">
            <Paragraph className="uitvoeringsplatform-vrije-tekst">{stand.correctie.tekst}</Paragraph>
          </Kaart>
          {stand.correctie.status === 'niet overgenomen' && (
            <Kaart titel="Uitleg van de consulent">
              <Paragraph className="uitvoeringsplatform-vrije-tekst">{stand.correctie.uitleg}</Paragraph>
              <Paragraph>Uw verzoek blijft bij het verslag horen.</Paragraph>
            </Kaart>
          )}
          {stand.correctie.status === 'verwerkt' && (
            <Paragraph>
              De consulent heeft het verslag aangepast. U vindt het in versie {stand.correctie.nieuweVersie} van het{' '}
              <Link href={`/meldingen/${encodeURIComponent(id)}/verslag`}>verslag</Link>.
            </Paragraph>
          )}
        </>
      )}
    </>
  );
}
