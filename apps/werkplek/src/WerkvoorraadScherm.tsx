import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import { metPeildatum } from './adres';
import { haalWerkvoorraad, type Werkvoorraad, type Werkvoorraadregel } from './bff/werkvoorraad';
import { datum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';
import {
  combineer,
  SOORTEN,
  STATUSSEN,
  leesTermijnkeuze,
  onthoudTermijnkeuze,
  pastBijZoekterm,
  TERMIJNKEUZES,
  type Termijnkeuze,
  zoeksleutel,
} from './werkvoorraadselectie';
import './overzicht.css';
import './werkvoorraad.css';

const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij', heel: true },
  { kop: 'Meldingsdatum', labelSmal: 'Gemeld op' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Termijn' },
  { kop: 'Status', smal: 'vrij' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const ALLE = leesTermijnkeuze('');

// Ook na Oppakken vervangt een fout de hele lijst. De vorige toewijzingen kunnen al vervallen zijn.
async function laad(peildatum: string | undefined): Promise<Werkvoorraad | 'fout'> {
  return haalWerkvoorraad(peildatum).catch(() => 'fout' as const);
}

/** De werkvoorraad van de consulent: R-001 t/m R-004 komen uit de API, niet uit de werkplek. */
export function WerkvoorraadScherm({ peildatum }: { peildatum: string | undefined }) {
  const [stand, zetStand] = useState<Werkvoorraad | 'fout'>();
  const [keuze, kies] = useState(() => leesTermijnkeuze(window.location.hash));
  const [zoektekst, zetZoektekst] = useState('');
  const [verbreed, zetVerbreed] = useState(false);
  const zoekveld = useRef<HTMLInputElement>(null);
  const hervatten = useRef(Boolean(keuze.anker));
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
    if (stand && hervatten.current) {
      hervatten.current = false;
      if (document.activeElement === document.body) zoekveld.current?.focus();
    }
    const actie = focusNaOppakken.current;
    focusNaOppakken.current = undefined;
    if (!actie || actie.knop.isConnected) return;
    (document.getElementById(`melding-${actie.id}`) ?? status.current)?.focus();
  }, [stand]);

  function selecteer(volgende: Termijnkeuze) {
    kies(volgende);
    onthoudTermijnkeuze(volgende);
    zetVerbreed(false);
    zetBericht('');
  }

  function herstel(terug: Termijnkeuze) {
    zetZoektekst('');
    selecteer(terug);
    zoekveld.current?.focus();
  }

  async function oppakken(melding: Werkvoorraadregel, knop: HTMLButtonElement) {
    // De NL-knop blijft bij aria-disabled focusbaar. Blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const resultaat = await pakOpMetMelding(melding);
    const lijst = await laad(peildatum);
    if (document.activeElement === knop) focusNaOppakken.current = { id: melding.id, knop };
    zetStand(lijst);
    zetBericht(resultaat);
    zetBezig(false);
  }

  const werkvoorraad = stand === 'fout' ? undefined : stand;
  const meldingen = werkvoorraad?.meldingen ?? [];
  // Bij verbreden blijft de oorspronkelijke keuze het terugkeerpunt, ook op de zaak.
  const actief = verbreed ? ALLE : keuze;
  const zoekterm = zoeksleutel(zoektekst);
  const zichtbaar = meldingen.filter(
    (m) =>
      (actief.waarde === 'alle' || m.termijnstatus === actief.waarde) &&
      (!actief.status || m.status === actief.status) &&
      (!actief.soort || m.termijn === actief.soort) &&
      pastBijZoekterm(m.zaaknummer, zoekterm),
  );
  const geenResultaat = zoekterm
    ? 'Geen meldingen gevonden.'
    : actief.status || actief.soort
      ? 'Geen meldingen met deze filters.'
      : 'Geen meldingen met deze termijnstatus.';

  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Werkvoorraad" />
        {werkvoorraad && <span>Peildatum {datum(werkvoorraad.peildatum)}.</span>}
      </div>
      <div role="status" ref={status} tabIndex={-1}>
        {stand === undefined && <Paragraph>Werkvoorraad laden…</Paragraph>}
        {bezig && <Paragraph>Bezig met oppakken en vernieuwen…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
        {!bericht && !bezig && meldingen.length > 0 && (
          <span className="uitvoeringsplatform-verborgen">
            {actief.label}.{' '}
            {zichtbaar.length === 0 ? geenResultaat : zoekterm ? 'Meldingen gevonden.' : 'Selectie getoond.'}
          </span>
        )}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {werkvoorraad && meldingen.length === 0 && (
        <Kaart variant="overzicht" titel="Toegewezen meldingen">
          <Paragraph>Er zijn geen open meldingen aan jou toegewezen.</Paragraph>
          <Paragraph>Ook bij een afgeronde melding kan nog een taak openstaan.</Paragraph>
          <Link href={metPeildatum('/taken', peildatum)}>Bekijk mijn taken</Link>
        </Kaart>
      )}
      {meldingen.length > 0 && (
        <>
          <Keuzegroep
            id="termijn"
            legenda="Filter op termijn"
            indeling="horizontaal"
            opties={TERMIJNKEUZES}
            gekozen={actief.waarde}
            uitgeschakeld={bezig}
            onKies={(waarde) => selecteer(combineer(waarde, actief.status, actief.soort))}
          />
          <div className="werkvoorraad__zoeken">
            <Veld id="zaaknummer" label="Zoek op zaaknummer">
              {(koppeling) => (
                <input
                  {...koppeling}
                  type="search"
                  ref={zoekveld}
                  placeholder="Bijvoorbeeld 2026-000123"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={bezig}
                  value={zoektekst}
                  onChange={(event) => {
                    zetZoektekst(event.target.value);
                    zetBericht('');
                  }}
                />
              )}
            </Veld>
            <fieldset disabled={bezig} className="werkvoorraad__filters">
              <legend className="uitvoeringsplatform-verborgen">Verder filteren</legend>
              <Veld id="filter-status" label="Status">
                {(koppeling) => (
                  <Keuzelijst
                    koppeling={koppeling}
                    leeg="Alle statussen"
                    opties={STATUSSEN}
                    gekozen={actief.status}
                    onKies={(status) => selecteer(combineer(actief.waarde, status, actief.soort))}
                  />
                )}
              </Veld>
              <Veld id="filter-soort" label="Termijnsoort">
                {(koppeling) => (
                  <Keuzelijst
                    koppeling={koppeling}
                    leeg="Alle termijnsoorten"
                    opties={SOORTEN}
                    gekozen={actief.soort}
                    onKies={(soort) => selecteer(combineer(actief.waarde, actief.status, soort))}
                  />
                )}
              </Veld>
            </fieldset>
            {verbreed && (
              <Button purpose="secondary" htmlDisabled={bezig} onClick={() => herstel(keuze)}>
                Terug naar {keuze.label}
              </Button>
            )}
            {(keuze.anker || zoektekst) && (
              <Button purpose="secondary" htmlDisabled={bezig} onClick={() => herstel(ALLE)}>
                Alles wissen
              </Button>
            )}
          </div>
          <Kaart variant="overzicht" titel="Toegewezen meldingen">
            {zichtbaar.length === 0 ? (
              <>
                <Paragraph>{geenResultaat}</Paragraph>
                {zoekterm &&
                  (!actief.anker ? (
                    <Paragraph>Controleer het zaaknummer of wis je zoekopdracht.</Paragraph>
                  ) : (
                    <>
                      <Paragraph>Dit nummer staat niet in de huidige selectie.</Paragraph>
                      <Button
                        purpose="secondary"
                        onClick={() => {
                          zetVerbreed(true);
                          zetBericht('');
                          zoekveld.current?.focus();
                        }}
                      >
                        Zoek in alle meldingen
                      </Button>
                    </>
                  ))}
              </>
            ) : (
              <Werkvoorraadtabel
                meldingen={zichtbaar}
                peildatum={peildatum}
                terug={keuze}
                bezig={bezig}
                onOppakken={oppakken}
              />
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
  terug,
  bezig,
  onOppakken,
}: {
  meldingen: Werkvoorraad['meldingen'];
  peildatum: string | undefined;
  terug: Termijnkeuze;
  bezig: boolean;
  onOppakken: (melding: Werkvoorraadregel, knop: HTMLButtonElement) => void;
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
              href={metPeildatum(`/meldingen/${encodeURIComponent(m.id)}`, peildatum) + terug.anker}
            >
              {m.zaaknummer}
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
              {m.besluitTeruggestuurd && (
                <>
                  <br />
                  <strong>Besluit teruggestuurd</strong>
                </>
              )}
            </span>,
            m.besluitTeruggestuurd ? (
              <Link
                key="besluit"
                href={metPeildatum(`/meldingen/${encodeURIComponent(m.id)}/besluit`, peildatum)}
                aria-label={`Bekijk besluit bij melding ${m.zaaknummer}`}
              >
                Bekijk besluit
              </Link>
            ) : (
              m.status === 'nieuw' && (
                <Button
                  key="oppakken"
                  purpose="secondary"
                  aria-label={`Oppakken melding ${m.zaaknummer}`}
                  disabled={bezig}
                  onClick={(event) => onOppakken(m, event.currentTarget)}
                >
                  Oppakken
                </Button>
              )
            ),
          ],
        }))}
      />
    </>
  );
}
