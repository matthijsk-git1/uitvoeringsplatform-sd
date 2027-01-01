import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import { metPeildatum } from './adres';
import { haalWerkvoorraad, type Werkvoorraad, type Werkvoorraadregel } from './bff/werkvoorraad';
import { paginaMet, paginaVan, pastBijZoekterm, telPer, zoeksleutel } from './lijst';
import {
  Bladeren,
  Filterlijst,
  LIJST_ID,
  Lijstfilters,
  Lijstkaart,
  telling,
  Termijnfilter,
  WachtOp,
  Zoekveld,
} from './Lijstdelen';
import { useFocusNa } from './focus-na';
import { datum, taaksoort, uitersteBeslisdatum } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { TermijnBadge } from './Termijn';
import { Werkvoorraadtabs } from './Werkvoorraadtabs';
import {
  combineer,
  SOORTEN,
  STATUSSEN,
  leesTermijnkeuze,
  onthoudTermijnkeuze,
  type Filters,
  type Termijnkeuze,
  WACHT_OP_KEUZES,
} from './werkvoorraadselectie';
import './werkvoorraad.css';

const KOLOMMEN = [
  { kop: 'Melding', smal: 'vrij', heel: true },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Wacht op' },
  { kop: 'Open taken' },
  { kop: 'Status' },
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
  const [meerFilters, zetMeerFilters] = useState(Boolean(keuze.status || keuze.soort));
  const [gevraagd, blader] = useState(0);
  const [metUitleg, zetMetUitleg] = useState(false);
  const focusNa = useFocusNa();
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
    blader(0);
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
    // Schuift de regel naar een andere pagina, dan gaat de lijst mee.
    if (lijst !== 'fout')
      blader(
        paginaMet(
          lijst.meldingen.filter((m) => past(m)),
          melding.id,
        ) ?? pagina.nummer,
      );
    zetBericht(resultaat);
    zetBezig(false);
  }

  const werkvoorraad = stand === 'fout' ? undefined : stand;
  const meldingen = werkvoorraad?.meldingen ?? [];
  // Bij verbreden blijft de oorspronkelijke keuze het terugkeerpunt, ook op de zaak.
  const actief = verbreed ? ALLE : keuze;
  const zoekterm = zoeksleutel(zoektekst);
  const past = (m: Werkvoorraadregel, k: Filters = actief) =>
    (k.waarde === 'alle' || m.termijnstatus === k.waarde) &&
    (!k.status || m.status === k.status) &&
    (!k.soort || m.termijn === k.soort) &&
    (!k.wachtOp || m.wachtOp === k.wachtOp) &&
    pastBijZoekterm(m.zaaknummer, zoekterm);
  const zichtbaar = meldingen.filter((m) => past(m));
  const pagina = paginaVan(zichtbaar, gevraagd);
  // Het aantal bij een keuze: wat je overhoudt als je haar kiest en de andere filters zo laat.
  const perTermijn = meldingen.filter((m) => past(m, { ...actief, waarde: 'alle' }));
  const aantalMetTermijn = telPer(perTermijn, (m) => m.termijnstatus ?? '');
  const aantalMetStatus = telPer(
    meldingen.filter((m) => past(m, { ...actief, status: '' })),
    (m) => m.status,
  );
  const aantalMetSoort = telPer(
    meldingen.filter((m) => past(m, { ...actief, soort: '' })),
    (m) => m.termijn,
  );
  const aantalWachtOp = telPer(
    meldingen.filter((m) => past(m, { ...actief, wachtOp: '' })),
    (m) => m.wachtOp,
  );
  const meer = [actief.status, actief.soort].filter(Boolean).length;
  const geenResultaat = zoekterm
    ? 'Geen meldingen gevonden.'
    : actief.status || actief.soort || actief.wachtOp
      ? 'Geen meldingen met deze filters.'
      : 'Geen meldingen met deze termijnstatus.';

  const tabs = <Werkvoorraadtabs huidig="Open" peildatum={peildatum} />;

  return (
    <div className="werkvoorraad">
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
            {zichtbaar.length === 0 ? geenResultaat : `${telling(zichtbaar.length, meldingen.length, 'melding')}.`}
          </span>
        )}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {werkvoorraad && meldingen.length === 0 && (
        <Lijstkaart titel="Toegewezen meldingen" tabbladen={tabs} kop={undefined}>
          <Paragraph>Er zijn geen open meldingen aan jou toegewezen.</Paragraph>
          <Paragraph>Ook bij een afgeronde melding kan nog een taak openstaan.</Paragraph>
          <Link href={metPeildatum('/taken', peildatum)}>Bekijk mijn taken</Link>
        </Lijstkaart>
      )}
      {meldingen.length > 0 && (
        <>
          <Lijstfilters geblokkeerd={bezig}>
            <Zoekveld
              veld={zoekveld}
              tekst={zoektekst}
              onZoek={(tekst) => {
                zetZoektekst(tekst);
                blader(0);
                zetBericht('');
              }}
            />
            <Termijnfilter
              aantal={(waarde) => (waarde === 'alle' ? perTermijn.length : aantalMetTermijn(waarde))}
              gekozen={actief.waarde}
              geblokkeerd={bezig}
              onKies={(waarde) => selecteer(combineer({ ...actief, waarde }))}
            />
            <Filterlijst
              id="filter-wacht-op"
              label="Wacht op"
              leeg="Iedereen"
              opties={WACHT_OP_KEUZES}
              aantal={aantalWachtOp}
              gekozen={actief.wachtOp}
              onKies={(wachtOp) => selecteer(combineer({ ...actief, wachtOp }))}
            />
            <Button
              purpose="secondary"
              aria-expanded={meerFilters}
              aria-controls="meer-filters"
              onClick={() => zetMeerFilters(!meerFilters)}
            >
              {meer > 0 ? `Meer filters (${meer})` : 'Meer filters'}
            </Button>
            {(keuze.anker || zoektekst) && (
              <Button purpose="secondary" onClick={() => herstel(ALLE)}>
                Alles wissen
              </Button>
            )}
            {verbreed && (
              <Button purpose="secondary" onClick={() => herstel(keuze)}>
                Terug naar {keuze.label}
              </Button>
            )}
            <div id="meer-filters" className="lijstfilters__meer" hidden={!meerFilters}>
              <Filterlijst
                id="filter-status"
                label="Status"
                leeg="Alle statussen"
                opties={STATUSSEN}
                aantal={aantalMetStatus}
                gekozen={actief.status}
                onKies={(status) => selecteer(combineer({ ...actief, status }))}
              />
              <Filterlijst
                id="filter-soort"
                label="Termijnsoort"
                leeg="Alle termijnsoorten"
                opties={SOORTEN}
                aantal={aantalMetSoort}
                gekozen={actief.soort}
                onKies={(soort) => selecteer(combineer({ ...actief, soort }))}
              />
            </div>
          </Lijstfilters>
          <Lijstkaart
            titel="Toegewezen meldingen"
            tabbladen={tabs}
            kop={
              zichtbaar.length > 0
                ? `${telling(zichtbaar.length, meldingen.length, 'melding')}, eerst wat het eerst af moet`
                : undefined
            }
            metUitleg={metUitleg}
            onUitleg={zetMetUitleg}
          >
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
              <>
                <Werkvoorraadtabel
                  meldingen={pagina.regels}
                  peildatum={peildatum}
                  terug={keuze}
                  metUitleg={metUitleg}
                  bezig={bezig}
                  onOppakken={oppakken}
                />
                <Bladeren
                  pagina={pagina}
                  geblokkeerd={bezig}
                  onBlader={(nummer) => {
                    blader(nummer);
                    zetBericht('');
                    focusNa(LIJST_ID);
                  }}
                />
              </>
            )}
          </Lijstkaart>
        </>
      )}
    </div>
  );
}

function Werkvoorraadtabel({
  meldingen,
  peildatum,
  terug,
  metUitleg,
  bezig,
  onOppakken,
}: {
  meldingen: readonly Werkvoorraadregel[];
  peildatum: string | undefined;
  terug: Termijnkeuze;
  metUitleg: boolean;
  bezig: boolean;
  onOppakken: (melding: Werkvoorraadregel, knop: HTMLButtonElement) => void;
}) {
  return (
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
          <Fragment key="termijn">
            <TermijnBadge melding={m} />
            {/* Zonder badge zegt alleen de uitleg waarom er geen termijn staat. */}
            {(metUitleg || !m.termijnstatus) && (
              <p className="uitvoeringsplatform-uitleg">
                Gemeld op <time dateTime={m.meldingsdatum}>{datum(m.meldingsdatum)}</time>. {m.uitleg}
              </p>
            )}
          </Fragment>,
          m.einddatum ? (
            <time key="einde" dateTime={m.einddatum}>
              {datum(m.einddatum)}
            </time>
          ) : (
            uitersteBeslisdatum({ einddatum: null, staatStil: m.termijnstatus === 'staat stil' })
          ),
          <WachtOp key="wacht-op" wie={m.wachtOp} eigen />,
          m.taken.length === 0 ? 'geen' : m.taken.map((soort) => taaksoort[soort]).join(', '),
          <span key="status" className="werkvoorraad__status">
            {m.status}
          </span>,
          m.taken.includes('besluit teruggestuurd') ? (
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
  );
}
