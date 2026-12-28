import { Button } from '@nl-design-system-candidate/button-react';
import { useRef, useState } from 'react';
import { Kaart } from '../src/Kaart';
import { Keuzegroep } from '../src/Keuzegroep';
import { Kop } from '../src/Kop';
import { Mededeling } from '../src/Mededeling';
import { Tabel } from '../src/Tabel';
import { Veld } from '../src/Veld';
import './werkvoorraad.css';

// Alleen weergavetekst bij de vaste peildatum uit apps/werkplek/src/voorbeelden/werkvoorraadregel.ts.
// Ook M-8 eindigde op 9 november. Het meegegeven signaal bepaalt de selectie, nooit de datum.
const klein = [
  {
    nummer: 'M-2',
    datum: '28 september 2026',
    einde: '9 november 2026',
    signaal: 'verstreken',
    tekst: '7 dagen verstreken',
    status: 'In behandeling',
  },
  {
    nummer: 'M-4',
    datum: '5 oktober 2026',
    einde: '16 november 2026',
    signaal: 'vandaag',
    tekst: 'Vandaag',
    status: 'Nieuw',
  },
  {
    nummer: 'M-3',
    datum: '12 oktober 2026',
    einde: '23 november 2026',
    signaal: 'let-op',
    tekst: 'Let op, nog 7 dagen',
    status: 'Nieuw',
  },
  {
    nummer: 'M-1',
    datum: '2 november 2026',
    einde: '14 december 2026',
    signaal: 'ruim',
    tekst: 'Ruim, nog 28 dagen',
    status: 'In behandeling',
  },
  {
    nummer: 'M-8',
    datum: '28 september 2026',
    einde: '9 november 2026',
    signaal: 'onderzoek-uitgevoerd',
    tekst: 'Onderzoek uitgevoerd',
    status: 'In behandeling',
  },
] as const;

// Vaste proefreeks voor het hervatten van een onderbreking. De extra nummers delen de
// weergavetekst van M-3 en M-1. Ook hier komt het uitgevoerde onderzoek als laatste.
const [verstreken, vandaag, letOp, ruim, uitgevoerd] = klein;
const grootVoorbeeld = [
  verstreken,
  vandaag,
  letOp,
  ...Array.from({ length: 9 }, (_, i) => ({ ...letOp, nummer: `M-${101 + i}` })),
  ruim,
  ...Array.from({ length: 50 }, (_, i) => ({ ...ruim, nummer: `M-${501 + i}` })),
  uitgevoerd,
];

const keuzes = [
  { waarde: 'alle', label: 'Alle meldingen' },
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let-op', label: 'Let op' },
];

function zoeksleutel(tekst: string) {
  return tekst.toUpperCase().replace(/[-\s]/g, '');
}

function label(waarde: string) {
  return keuzes.find((k) => k.waarde === waarde)?.label;
}

const kolommen = [
  { kop: 'Melding', smal: 'vrij' },
  { kop: 'Meldingsdatum', labelSmal: 'Gemeld op' },
  { kop: 'Einde termijn', labelSmal: 'Uiterlijk' },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Status', smal: 'vrij' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

export function WerkvoorraadVoorbeeld({ groot = false }: { groot?: boolean }) {
  const meldingen = groot ? grootVoorbeeld : klein;
  const [variantA, zetVariantA] = useState(true);
  const [keuze, kies] = useState('alle');
  const [opgepakt, zetOpgepakt] = useState<string[]>([]);
  const [bericht, zetBericht] = useState('');
  const veld = useRef<HTMLInputElement>(null);
  const [zoektekst, zetZoektekst] = useState('');
  const [vorige, zetVorige] = useState<string>();
  const zoekterm = zoeksleutel(zoektekst);
  const zichtbaar = meldingen.filter(
    (m) => (keuze === 'alle' || m.signaal === keuze) && zoeksleutel(m.nummer).includes(zoekterm),
  );
  const geenTreffers = zichtbaar.length === 0;

  function toonSelectie(waarde: string) {
    kies(waarde);
    zetVorige(undefined);
    zetBericht('');
  }

  function herstelSelectie(waarde: string) {
    zetZoektekst('');
    toonSelectie(waarde);
    veld.current?.focus();
  }

  function wisselStatus(nummer: string) {
    const herstel = opgepakt.includes(nummer);
    zetOpgepakt(herstel ? opgepakt.filter((n) => n !== nummer) : [...opgepakt, nummer]);
    zetBericht(`Melding ${nummer} is in dit voorbeeld ${herstel ? 'weer nieuw' : 'opgepakt'}.`);
  }

  return (
    <div
      className={`werkvoorraadvoorbeeld uitvoeringsplatform-thema${variantA ? ' uitvoeringsplatform-variant-a' : ''}`}
    >
      <Kop
        titel="Vlietdorp · Werkplek Wmo"
        toelichting="Voorbeeld met fictieve meldingen. Wijzigingen worden niet opgeslagen."
      >
        <Button
          purpose={variantA ? 'secondary' : 'primary'}
          aria-pressed={!variantA}
          onClick={() => zetVariantA(false)}
        >
          Huidig thema
        </Button>
        <Button purpose={variantA ? 'primary' : 'secondary'} aria-pressed={variantA} onClick={() => zetVariantA(true)}>
          Variant A
        </Button>
      </Kop>
      <main>
        <div className="werkvoorraadvoorbeeld__titel">
          <h1>Mijn werkvoorraad</h1>
          <span>
            Peildatum <time dateTime="2026-11-16">16 november 2026</time>
          </span>
        </div>
        <Mededeling soort="info">
          <p>
            <strong>Doel: onderzoek.</strong> Je ziet de meldingen die aan jou zijn toegewezen voor onderzoek (Wmo 2015,
            art. 5.1.1 lid 1). In de werkplek wordt de raadpleging van elke melding met dit doel vastgelegd in de
            audittrail.
          </p>
        </Mededeling>
        <Keuzegroep
          id="termijn"
          legenda="Filter op termijn"
          indeling={variantA ? 'horizontaal' : 'verticaal'}
          opties={keuzes}
          gekozen={keuze}
          onKies={toonSelectie}
        />
        <div className="werkvoorraadvoorbeeld__zoeken">
          <Veld id="meldingnummer" label="Zoek op meldingnummer">
            {(koppeling) => (
              <input
                {...koppeling}
                type="search"
                ref={veld}
                placeholder="Bijvoorbeeld M-4"
                autoComplete="off"
                spellCheck={false}
                value={zoektekst}
                onChange={(event) => {
                  zetZoektekst(event.target.value);
                  zetBericht('');
                }}
              />
            )}
          </Veld>
          {vorige && (
            <Button purpose="secondary" onClick={() => herstelSelectie(vorige)}>
              Terug naar {label(vorige)}
            </Button>
          )}
          {(keuze !== 'alle' || zoektekst || vorige) && (
            <Button purpose="secondary" onClick={() => herstelSelectie('alle')}>
              Alles wissen
            </Button>
          )}
        </div>
        <div className="uitvoeringsplatform-verborgen" role="status">
          {bericht ||
            (geenTreffers
              ? 'Geen meldingen gevonden.'
              : `${label(keuze)}. ${zoekterm ? 'Meldingen gevonden.' : 'Selectie getoond.'}`)}
        </div>
        <Kaart variant="overzicht" titel="Toegewezen meldingen">
          {geenTreffers ? (
            <>
              <p>
                <strong>Geen meldingen gevonden.</strong>{' '}
                {keuze === 'alle'
                  ? 'Controleer het meldingnummer of wis je zoekopdracht.'
                  : 'Dit nummer staat niet in de huidige selectie.'}
              </p>
              {keuze !== 'alle' && (
                <Button
                  purpose="secondary"
                  onClick={() => {
                    zetVorige(keuze);
                    kies('alle');
                    veld.current?.focus();
                  }}
                >
                  Zoek in alle meldingen
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="werkvoorraadvoorbeeld__uitleg">
                In dit voorbeeld duurt de onderzoekstermijn zes weken vanaf de melding (Wmo 2015, art. 2.3.2). Kies een
                nummer voor de toelichting.
              </p>
              <Tabel
                bijschrift="Toegewezen meldingen"
                variant="overzicht"
                bijschriftVerborgen
                kolommen={kolommen}
                rijen={zichtbaar.map((m) => {
                  const gedaan = opgepakt.includes(m.nummer);
                  const actie = gedaan ? 'Herstel' : 'Oppakken';
                  return {
                    sleutel: m.nummer,
                    cellen: [
                      <a key="nummer" id={`regel-${m.nummer}`} href={`#melding-${m.nummer}`}>
                        {m.nummer}
                      </a>,
                      m.datum,
                      m.einde,
                      <strong
                        key="termijn"
                        className={`werkvoorraadvoorbeeld__termijn uitvoeringsplatform-termijn--${m.signaal}`}
                      >
                        {m.tekst}
                      </strong>,
                      gedaan ? 'In behandeling' : m.status,
                      m.status === 'Nieuw' && (
                        <Button
                          key="oppakken"
                          purpose="secondary"
                          aria-label={`${actie} melding ${m.nummer}`}
                          onClick={() => wisselStatus(m.nummer)}
                        >
                          {actie}
                        </Button>
                      ),
                    ],
                  };
                })}
              />
            </>
          )}
        </Kaart>
        {zichtbaar.map((m) => (
          <div key={m.nummer} className="werkvoorraadvoorbeeld__detail" id={`melding-${m.nummer}`} tabIndex={-1}>
            <Kaart variant="overzicht" titel={`Onderzoekstermijn van ${m.nummer}`}>
              <p>
                Het onderzoek bij de melding van {m.datum} moet uiterlijk op {m.einde} klaar zijn (Wmo 2015, art.
                2.3.2). Stand op 16 november 2026: {m.tekst.toLowerCase()}.
              </p>
              <a href={`#regel-${m.nummer}`}>Terug naar {m.nummer} in de lijst</a>
            </Kaart>
          </div>
        ))}
      </main>
    </div>
  );
}
