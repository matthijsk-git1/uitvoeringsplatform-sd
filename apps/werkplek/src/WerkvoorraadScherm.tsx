import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { haalWerkvoorraad, type Werkvoorraad } from './bff/werkvoorraad';
import { datum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';
import './werkvoorraad.css';

const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij' },
  { kop: 'Meldingsdatum', labelSmal: 'Gemeld op' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Termijn' },
  { kop: 'Status', smal: 'vrij' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const KEUZES = [
  { waarde: 'alle', label: 'Alle meldingen' },
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let op', label: 'Let op' },
] as const;

type Keuze = (typeof KEUZES)[number]['waarde'];

// Ook na Oppakken vervangt een fout de hele lijst. De vorige toewijzingen kunnen al vervallen zijn.
async function laad(peildatum: string | undefined): Promise<Werkvoorraad | 'fout'> {
  return haalWerkvoorraad(peildatum).catch(() => 'fout' as const);
}

/** De werkvoorraad van de consulent: R-001 t/m R-004 komen uit de API, niet uit de werkplek. */
export function WerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Werkvoorraad | 'fout'>();
  const [keuze, kies] = useState<Keuze>('alle');
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const status = useRef<HTMLDivElement>(null);
  const focusNaOppakken = useRef<{ id: string; knop: HTMLButtonElement }>(undefined);

  useEffect(() => {
    let actief = true;
    void laad(peildatum).then((lijst) => {
      if (actief) zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, [peildatum]);

  useEffect(() => {
    const actie = focusNaOppakken.current;
    focusNaOppakken.current = undefined;
    if (!actie || actie.knop.isConnected) return;
    (document.getElementById(`melding-${actie.id}`) ?? status.current)?.focus();
  }, [stand]);

  async function oppakken(id: string, knop: HTMLButtonElement) {
    // De NL-knop blijft bij aria-disabled focusbaar. Blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const resultaat = await pakOpMetMelding(id);
    const lijst = await laad(peildatum);
    if (document.activeElement === knop) focusNaOppakken.current = { id, knop };
    zetStand(lijst);
    zetBericht(resultaat);
    zetBezig(false);
  }

  const werkvoorraad = stand === 'fout' ? undefined : stand;
  const meldingen = werkvoorraad?.meldingen ?? [];
  const zichtbaar = meldingen.filter((m) => keuze === 'alle' || m.termijnstatus === keuze);
  const label = KEUZES.find((k) => k.waarde === keuze)?.label;

  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkvoorraad">
      <div className="werkvoorraad__titel">
        <Heading level={1}>Werkvoorraad</Heading>
        {werkvoorraad && <span>Peildatum {datum(werkvoorraad.peildatum)}.</span>}
      </div>
      <div role="status" ref={status} tabIndex={-1}>
        {stand === undefined && <Paragraph>Werkvoorraad laden…</Paragraph>}
        {bezig && <Paragraph>Bezig met oppakken en vernieuwen…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
        {!bericht && !bezig && meldingen.length > 0 && (
          <span className="uitvoeringsplatform-verborgen">
            {label}. {zichtbaar.length > 0 ? 'Selectie getoond.' : 'Geen meldingen met deze termijnstatus.'}
          </span>
        )}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {werkvoorraad && meldingen.length === 0 && <Paragraph>Er zijn geen meldingen aan jou toegewezen.</Paragraph>}
      {meldingen.length > 0 && (
        <>
          <Keuzegroep
            id="termijn"
            legenda="Filter op termijn"
            indeling="horizontaal"
            opties={KEUZES}
            gekozen={keuze}
            uitgeschakeld={bezig}
            onKies={(waarde) => {
              kies(waarde);
              zetBericht('');
            }}
          />
          <Kaart variant="overzicht" titel="Toegewezen meldingen">
            {zichtbaar.length === 0 ? (
              <Paragraph>Geen meldingen met deze termijnstatus.</Paragraph>
            ) : (
              <Werkvoorraadtabel meldingen={zichtbaar} peildatum={peildatum} bezig={bezig} onOppakken={oppakken} />
            )}
          </Kaart>
        </>
      )}
    </div>
  );
}

function Werkvoorraadtabel({
  meldingen,
  peildatum,
  bezig,
  onOppakken,
}: {
  meldingen: Werkvoorraad['meldingen'];
  peildatum: string | undefined;
  bezig: boolean;
  onOppakken: (id: string, knop: HTMLButtonElement) => void;
}) {
  return (
    <>
      <p className="werkvoorraad__volgorde">Op volgorde van het einde van de lopende termijn.</p>
      <Tabel
        variant="overzicht"
        bijschrift="Werkvoorraad: meldingen op volgorde van het einde van de lopende termijn"
        bijschriftVerborgen
        kolommen={KOLOMMEN}
        rijen={meldingen.map((m) => ({
          sleutel: m.id,
          cellen: [
            <Link
              key="id"
              id={`melding-${m.id}`}
              href={metPeildatum(`/meldingen/${encodeURIComponent(m.id)}`, peildatum)}
            >
              {m.id}
            </Link>,
            <time key="gemeld" dateTime={m.meldingsdatum}>
              {datum(m.meldingsdatum)}
            </time>,
            m.einddatum ? (
              <time key="einde" dateTime={m.einddatum}>
                {datum(m.einddatum)}
              </time>
            ) : (
              'onbekend'
            ),
            <Termijn key="termijn" melding={m} />,
            <span key="status" className="werkvoorraad__status">
              {m.status}
            </span>,
            m.status === 'nieuw' && (
              <Button
                key="oppakken"
                purpose="secondary"
                aria-label={`Oppakken melding ${m.id}`}
                disabled={bezig}
                onClick={(event) => onOppakken(m.id, event.currentTarget)}
              >
                Oppakken
              </Button>
            ),
          ],
        }))}
      />
    </>
  );
}
