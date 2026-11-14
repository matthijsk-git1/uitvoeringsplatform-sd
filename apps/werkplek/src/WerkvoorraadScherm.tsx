import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useCallback, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { haalWerkvoorraad, type Werkvoorraad } from './bff/werkvoorraad';
import { datum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';

const KOLOMMEN = [
  { kop: 'Melding' },
  { kop: 'Meldingsdatum' },
  { kop: 'Einde onderzoek' },
  { kop: 'Termijn' },
  { kop: 'Status' },
  { kop: 'Actie', verborgen: true },
];

/** De werkvoorraad van de consulent: R-001 t/m R-004 komen uit de API, niet uit de werkplek. */
export function WerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [werkvoorraad, zetWerkvoorraad] = useState<Werkvoorraad | undefined>();
  const [fout, zetFout] = useState(false);
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState<string | undefined>();

  const laad = useCallback(async () => {
    try {
      zetWerkvoorraad(await haalWerkvoorraad(peildatum));
      zetFout(false);
    } catch {
      zetFout(true);
    }
  }, [peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken(id: string) {
    zetBezig(id);
    zetBericht(await pakOpMetMelding(id));
    await laad();
    zetBezig(undefined);
  }

  return (
    <>
      <Heading level={1}>Werkvoorraad</Heading>
      {werkvoorraad && <Paragraph>Peildatum {datum(werkvoorraad.peildatum)}.</Paragraph>}
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {werkvoorraad && werkvoorraad.meldingen.length === 0 && (
        <Paragraph>Er zijn geen meldingen aan jou toegewezen.</Paragraph>
      )}
      {werkvoorraad && werkvoorraad.meldingen.length > 0 && (
        <Tabel
          bijschrift="Werkvoorraad: meldingen op volgorde van het einde van de onderzoekstermijn"
          kolommen={KOLOMMEN}
          rijen={werkvoorraad.meldingen.map((m) => ({
            sleutel: m.id,
            cellen: [
              <Link key="id" href={metPeildatum(`/meldingen/${encodeURIComponent(m.id)}`, peildatum)}>
                {m.id}
              </Link>,
              datum(m.meldingsdatum),
              m.einddatum ? datum(m.einddatum) : 'onbekend',
              <Termijn key="termijn" melding={m} />,
              m.status,
              m.status === 'nieuw' && (
                <Button
                  key="oppakken"
                  purpose="primary"
                  aria-label={`Oppakken melding ${m.id}`}
                  disabled={bezig === m.id}
                  onClick={() => void oppakken(m.id)}
                >
                  Oppakken
                </Button>
              ),
            ],
          }))}
        />
      )}
    </>
  );
}
