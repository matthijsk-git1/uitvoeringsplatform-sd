import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { BffFout } from './bff/basis';
import { haalMelding, type Melding } from './bff/melding';
import { datum, onderzoek, taaksoort } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';

// De zaak (W2): één melding met de hulpvraag, de termijnen, of het onderzoek is uitgevoerd en de taken. Eén
// verzoek, `GET /api/meldingen/:id`, dus één auditregel per keer openen; het verslag vraagt dit scherm niet op
// (plan-werkplek-zaak-en-verslag.md). Het scherm rekent niets uit: alles komt uit de API. Niets van andere
// meldingen, ook niet van dezelfde inwoner (R-011).

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; melding: Melding } | { soort: 'niet gevonden' } | { soort: 'fout' };

/** De API beslist of je de melding mag zien; niet toegewezen is hetzelfde als niet gevonden. */
export function ZaakScherm({
  id,
  peildatum,
  terugNaar = 'de werkvoorraad',
}: {
  id: string;
  peildatum: string | undefined;
  /** Wat op het startscherm staat, waar de link terug heen gaat (`App.tsx`). */
  terugNaar?: string;
}) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalMelding(id, peildatum);
      zetStand(gevonden ? { soort: 'gevonden', melding: gevonden } : { soort: 'niet gevonden' });
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id, peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken() {
    zetBezig(true);
    zetBericht(await pakOpMetMelding(id));
    await laad();
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        <Link href={metPeildatum('/', peildatum)}>{`Terug naar ${terugNaar}`}</Link>
      </Paragraph>
      <Heading level={1}>Melding {id}</Heading>
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De melding kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && <Zaak melding={stand.melding} bezig={bezig} onOppakken={() => void oppakken()} />}
      {/* Het verslag (W4): een eigen scherm met een eigen raadpleging; de zaak vraagt het niet op. */}
      {stand.soort === 'gevonden' && (
        <Kaart titel="Verslag">
          <Paragraph>
            <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}/verslag`, peildatum)}>
              Verslag van het onderzoek
            </Link>
          </Paragraph>
        </Kaart>
      )}
      {stand.soort === 'gevonden' && <NaarDeDocumenten id={id} peildatum={peildatum} />}
    </>
  );
}

function Zaak({ melding: m, bezig, onOppakken }: { melding: Melding; bezig: boolean; onOppakken: () => void }) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Status</dt>
        <dd>{m.status}</dd>
      </dl>
      {m.status === 'nieuw' && (
        <Paragraph>
          <Button purpose="primary" aria-label={`Oppakken melding ${m.id}`} disabled={bezig} onClick={onOppakken}>
            Oppakken
          </Button>
        </Paragraph>
      )}

      <Kaart titel="Hulpvraag">
        {m.hulpvraag === null ? (
          <Paragraph>Geen hulpvraag vastgelegd.</Paragraph>
        ) : (
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{m.hulpvraag}</Paragraph>
        )}
      </Kaart>

      <Kaart titel="Termijnen">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Meldingsdatum</dt>
          <dd>{datum(m.meldingsdatum)}</dd>
          <dt>Einde onderzoek</dt>
          <dd>{m.einddatum ? datum(m.einddatum) : 'onbekend'}</dd>
          <dt>Termijn</dt>
          <dd>
            <Termijn melding={m} />
          </dd>
          <dt>Onderzoek uitgevoerd</dt>
          <dd>{onderzoek(m.onderzoek)}</dd>
        </dl>
      </Kaart>

      <Kaart titel="Taken">
        {m.taken.length === 0 ? (
          <Paragraph>Er zijn geen taken bij deze melding.</Paragraph>
        ) : (
          <Tabel
            bijschrift={`Taken bij melding ${m.id}`}
            bijschriftVerborgen
            kolommen={[{ kop: 'Taak' }, { kop: 'Status' }]}
            rijen={m.taken.map((t) => ({ sleutel: t.id, cellen: [taaksoort[t.soort], t.status] }))}
          />
        )}
      </Kaart>
    </>
  );
}

/**
 * De documenten (W5) op een eigen scherm: de lijst schrijft een auditregel per document, dus de zaak vraagt haar
 * niet op (plan-werkplek-documenten.md).
 */
function NaarDeDocumenten({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  return (
    <Kaart titel="Documenten">
      <Paragraph>
        <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}/documenten`, peildatum)}>
          Naar de documenten bij melding {id}
        </Link>
      </Paragraph>
    </Kaart>
  );
}
