import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  geefAkkoordOpDossier,
  haalDossiersTeVernietigen,
  type TeVernietigenDossier,
  VERNIETIGSTANDEN,
  zonderDossierUit,
} from './bff/bijstandsvernietiging';
import { REDEN_UITZONDERING_MAX } from './bff/vernietigingslijst';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Datumveld } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { paginaVan, pastBijZoekterm, telPer, zoeksleutel } from './lijst';
import { Bladeren, Filterlijst, LIJST_ID, Lijstfilters, Lijstkaart, Zoekveld } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './werkvoorraad.css';
import './bijstand.css';

// De vernietigingslijst van bijzondere bijstand (R-073 van inkomen, ADR-0041), voor de inkomensteamleider: per gesloten dossier van het eigen team vaste velden
// zonder de inhoud, en zonder link naar het dossier. Akkoord vraagt de verklaring dat er geen bezwaar of beroep loopt. Hier gaat niets weg: dat doet beheer.
// Zoeken, filteren en bladeren gaan over de lijst die de API gaf, met een auditregel per dossier; na een oordeel verandert alleen dat ene dossier.

const KOLOMMEN = [
  { kop: 'Dossier', smal: 'vrij', heel: true },
  { kop: 'Categorie' },
  { kop: 'Gesloten op' },
  { kop: 'Vernietigen vanaf' },
  { kop: 'Controle' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STAND: Record<TeVernietigenDossier['stand'], string> = {
  'wacht op controle': 'Wacht op controle',
  akkoord: 'Akkoord',
};

const STATUS_ID = 'vernietigen-bericht';
const FORMULIER = 'vernietigen-oordeel';
const NIETS_GEKOZEN = { zoek: '', stand: '' };
const NIET_GEVONDEN = 'Dit dossier is niet gevonden, of het is niet meer van jouw team';

type Oordeel = 'akkoord' | 'uitzonderen';
const knopId = (oordeel: Oordeel, id: string) => `${oordeel}-${id}`;
const aantal = (n: number) => `${n} ${n === 1 ? 'dossier' : 'dossiers'}`;

export function BijstandvernietigingslijstScherm() {
  const [stand, zetStand] = useState<readonly TeVernietigenDossier[] | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [open, zetOpen] = useState<{ id: string; oordeel: Oordeel }>();
  const [keuze, zetKeuze] = useState(NIETS_GEKOZEN);
  const [gevraagd, zetGevraagd] = useState(0);
  const zoekveld = useRef<HTMLInputElement>(null);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalDossiersTeVernietigen().then(
      (lijst) => actief && zetStand(lijst),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, []);

  const alle = stand === undefined || stand === 'fout' ? [] : stand;
  const past = (d: TeVernietigenDossier, gekozen: typeof NIETS_GEKOZEN) =>
    (!gekozen.stand || d.stand === gekozen.stand) && pastBijZoekterm(d.zaaknummer, zoeksleutel(gekozen.zoek));
  const selectie = alle.filter((d) => past(d, keuze));
  const pagina = paginaVan(selectie, gevraagd);
  const geblokkeerd = open !== undefined;

  function kies(nieuw: Partial<typeof NIETS_GEKOZEN>) {
    zetKeuze({ ...keuze, ...nieuw });
    zetGevraagd(0);
    zetBericht('');
  }

  /** `nieuw` is het dossier zoals het nu op de lijst staat; undefined als het eraf is. */
  function klaar(id: string, nieuw: TeVernietigenDossier | undefined, tekst: string) {
    zetStand(alle.flatMap((d) => (d.id === id ? (nieuw ?? []) : d)));
    zetOpen(undefined);
    zetBericht(tekst);
    focusNa(STATUS_ID);
  }

  function knop(dossier: TeVernietigenDossier, oordeel: Oordeel) {
    const { id, zaaknummer } = dossier;
    const deze = open?.id === id && open.oordeel === oordeel;
    const [tekst, label] =
      oordeel === 'akkoord'
        ? ['Akkoord geven', `Akkoord geven op het vernietigen van dossier ${zaaknummer}`]
        : ['Uitzonderen', `Uitzonderen: dossier ${zaaknummer} nog niet vernietigen`];
    return (
      <Button
        id={knopId(oordeel, id)}
        purpose="secondary"
        disabled={geblokkeerd && !deze}
        aria-label={label}
        aria-expanded={deze}
        aria-controls={deze ? FORMULIER : undefined}
        onClick={() => {
          // De knop blijft bij aria-disabled te gebruiken.
          if (geblokkeerd) return;
          zetBericht('');
          zetOpen({ id, oordeel });
        }}
      >
        {tekst}
      </Button>
    );
  }

  return (
    <div className="werkvoorraad bijstand">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Vernietigingslijst bijzondere bijstand" />
      </div>
      <Paragraph>
        Van deze gesloten dossiers van jouw team is de bewaartermijn voorbij. Geef akkoord als een dossier weg mag, of
        zonder het uit als het langer moet blijven. Hier wordt niets vernietigd: dat doet beheer, en alleen met jouw
        akkoord.
      </Paragraph>
      <div id={STATUS_ID} tabIndex={-1} role="status">
        {stand === undefined && <Paragraph>Dossiers ophalen…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De vernietigingslijst kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand !== undefined && stand !== 'fout' && alle.length === 0 && (
        <Kaart variant="overzicht" titel="Voorbij de bewaartermijn">
          <Paragraph>Er staan geen dossiers van jouw team op de vernietigingslijst.</Paragraph>
        </Kaart>
      )}
      {alle.length > 0 && (
        <>
          <Lijstfilters geblokkeerd={geblokkeerd}>
            <Zoekveld veld={zoekveld} tekst={keuze.zoek} onZoek={(zoek) => kies({ zoek })} />
            <Filterlijst
              id="filter-controle"
              label="Controle"
              leeg="Alles"
              opties={VERNIETIGSTANDEN.map((s) => ({ waarde: s, label: STAND[s] }))}
              aantal={telPer(
                alle.filter((d) => past(d, { ...keuze, stand: '' })),
                (d) => d.stand,
              )}
              gekozen={keuze.stand}
              onKies={(gekozen) => kies({ stand: gekozen })}
            />
            {(keuze.zoek || keuze.stand) && (
              <Button
                purpose="secondary"
                onClick={() => {
                  kies(NIETS_GEKOZEN);
                  zoekveld.current?.focus();
                }}
              >
                Alles wissen
              </Button>
            )}
          </Lijstfilters>
          <Lijstkaart
            titel="Voorbij de bewaartermijn"
            kop={
              selectie.length > 0
                ? `${selectie.length === alle.length ? '' : `${selectie.length} van `}${aantal(alle.length)}, eerst wat het langst aan de beurt is`
                : undefined
            }
          >
            {selectie.length === 0 ? (
              <p role="status">Geen dossiers met deze filters. Pas je selectie aan of wis de filters.</p>
            ) : (
              <>
                <Tabel
                  variant="overzicht"
                  bijschrift="Vernietigingslijst: de dossiers van jouw team voorbij de bewaartermijn, de vroegste eerst"
                  bijschriftVerborgen
                  kolommen={KOLOMMEN}
                  rijen={pagina.regels.map((d) => ({
                    sleutel: d.id,
                    cellen: [
                      <strong key="nummer">{d.zaaknummer}</strong>,
                      <Categorie key="categorie" dossier={d} />,
                      <time key="gesloten" dateTime={d.geslotenOp}>
                        {datum(d.geslotenOp)}
                      </time>,
                      <time key="vanaf" dateTime={d.vroegsteDagVanVernietigen}>
                        {datum(d.vroegsteDagVanVernietigen)}
                      </time>,
                      STAND[d.stand],
                      <div key="actie" className="uitvoeringsplatform-tabel__knoppen">
                        {d.stand === 'wacht op controle' && knop(d, 'akkoord')}
                        {knop(d, 'uitzonderen')}
                      </div>,
                    ],
                    onder: open?.id === d.id && (
                      <Oordeelformulier
                        dossier={d}
                        oordeel={open.oordeel}
                        onKlaar={(nieuw, tekst) => klaar(d.id, nieuw, tekst)}
                        onAnnuleren={() => {
                          zetOpen(undefined);
                          focusNa(knopId(open.oordeel, d.id));
                        }}
                      />
                    ),
                  }))}
                />
                <Bladeren
                  pagina={pagina}
                  geblokkeerd={geblokkeerd}
                  onBlader={(nummer) => {
                    zetGevraagd(nummer);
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

const Categorie = ({ dossier: { categorie, grondslag } }: { dossier: TeVernietigenDossier }) => (
  <>
    {`${categorie.nummer} ${categorie.omschrijving}`}
    <span className="lijst__team">{grondslag}</span>
  </>
);

interface Props {
  dossier: TeVernietigenDossier;
  onKlaar: (nieuw: TeVernietigenDossier | undefined, bericht: string) => void;
  onAnnuleren: () => void;
}

const Oordeelformulier = ({ oordeel, ...props }: Props & { oordeel: Oordeel }) => (
  <div id={FORMULIER}>{oordeel === 'akkoord' ? <Akkoord {...props} /> : <Uitzonderen {...props} />}</div>
);

function Akkoord({ dossier: { id, zaaknummer }, onKlaar, onAnnuleren }: Props) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(
    ['geenBezwaar'],
    NIET_GEVONDEN,
  );
  const [nagegaan, zetNagegaan] = useState(false);
  const fout = foutBij('geenBezwaar');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const nieuw = await doe(() => geefAkkoordOpDossier(id, nagegaan), 'Er is geen akkoord vastgelegd', {
      ...(!nagegaan && { geenBezwaar: 'Ga dit eerst na, en vink het dan aan.' }),
    });
    if (nieuw)
      onKlaar(
        nieuw,
        `Akkoord op het vernietigen van dossier ${zaaknummer} is vastgelegd. Beheer kan het nu vernietigen.`,
      );
  }

  return (
    <form
      ref={formulier}
      className="bijstand__rekenen"
      noValidate
      aria-label={`Akkoord op het vernietigen van dossier ${zaaknummer}`}
      onSubmit={(e) => void verstuur(e)}
    >
      <Paragraph>
        Vernietigt beheer het dossier, dan is alles weg: de aanvraag, het besluit, de documenten en de betaling. Dat kan
        niet worden teruggedraaid. Komt er vóór die tijd nog iets bij, dan gaat het dossier open en vervalt je akkoord.
      </Paragraph>
      {melding}
      <fieldset
        className="uitvoeringsplatform-keuzegroep"
        data-veld="geenBezwaar"
        aria-describedby={fout ? 'geen-bezwaar-uitleg geen-bezwaar-fout' : 'geen-bezwaar-uitleg'}
      >
        <legend>Loopt er nog bezwaar of beroep?</legend>
        <p id="geen-bezwaar-uitleg" className="uitvoeringsplatform-keuzegroep__uitleg">
          Dit systeem weet dat niet. Vraag het na bij wie bij jullie bezwaar en beroep behandelt.
        </p>
        {fout && (
          <p id="geen-bezwaar-fout" className="uitvoeringsplatform-keuzegroep__fout">
            {fout}
          </p>
        )}
        <label>
          <input
            type="checkbox"
            checked={nagegaan}
            aria-invalid={fout ? true : undefined}
            onChange={(e) => tenzijBezig(zetNagegaan)(e.target.checked)}
          />
          Ik heb nagegaan dat er geen bezwaar of beroep loopt
        </label>
      </fieldset>
      <Knoppen bezig={bezig} ja="Akkoord vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

function Uitzonderen({ dossier: { id, zaaknummer, stand }, onKlaar, onAnnuleren }: Props) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(
    ['reden', 'einddatum'],
    NIET_GEVONDEN,
  );
  const [reden, zetReden] = useState('');
  const [einddatum, zetEinddatum] = useState('');
  useWaarschuwBijVertrek(reden !== '');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const schoon = reden.trim();
    const klaar = await doe(
      () => zonderDossierUit(id, { reden: schoon, einddatum }),
      'Het dossier is niet uitgezonderd',
      {
        ...(schoon === '' && { reden: 'Schrijf waarom het dossier langer moet blijven.' }),
        ...(schoon.length > REDEN_UITZONDERING_MAX && {
          reden: `De reden heeft hoogstens ${REDEN_UITZONDERING_MAX} tekens.`,
        }),
        ...(einddatum === '' && { einddatum: 'Vul in tot en met welke dag het dossier blijft.' }),
      },
    );
    if (klaar) {
      onKlaar(
        undefined,
        `Dossier ${zaaknummer} blijft tot en met ${datum(klaar.uitgezonderdTotEnMet)}. Daarna staat het weer op de lijst.`,
      );
    }
  }

  return (
    <form
      ref={formulier}
      className="bijstand__rekenen"
      noValidate
      aria-label={`Dossier ${zaaknummer} uitzonderen van vernietigen`}
      onSubmit={(e) => void verstuur(e)}
    >
      <Paragraph>
        Het dossier gaat van de lijst. Na de laatste dag staat het er weer op en beoordeel je het opnieuw.
        {stand === 'akkoord' && ' Je akkoord vervalt.'}
      </Paragraph>
      {melding}
      <div data-veld="reden">
        <Veld
          id="uitzonderen-reden"
          label="Reden"
          uitleg={`Waarom moet het dossier langer blijven? Schrijf niets over de inwoner. Hoogstens ${REDEN_UITZONDERING_MAX} tekens.`}
          fout={foutBij('reden')}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={3}
              value={reden}
              readOnly={bezig}
              onChange={(e) => tenzijBezig(zetReden)(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <div data-veld="einddatum">
        <Datumveld
          id="uitzonderen-einddatum"
          label="Laatste dag"
          uitleg="Tot en met deze dag blijft het dossier. Kies een dag na vandaag."
          fout={foutBij('einddatum')}
          waarde={einddatum}
          onWijzig={tenzijBezig(zetEinddatum)}
        />
      </div>
      <Knoppen bezig={bezig} ja="Dossier uitzonderen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
