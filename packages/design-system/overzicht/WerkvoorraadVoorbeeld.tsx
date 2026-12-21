import { Button } from '@nl-design-system-candidate/button-react';
import { useState } from 'react';
import { Kaart } from '../src/Kaart';
import { Keuzegroep } from '../src/Keuzegroep';
import { Kop } from '../src/Kop';
import { Mededeling } from '../src/Mededeling';
import { Tabel } from '../src/Tabel';
import './werkvoorraad.css';

// Alleen weergavetekst bij de vaste peildatum uit apps/werkplek/src/voorbeelden/werkvoorraadregel.ts.
// Ook M-8 eindigde op 9 november. Het meegegeven signaal bepaalt de selectie, nooit de datum.
const meldingen = [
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
];

const keuzes = [
  { waarde: 'alle', label: 'Alle meldingen' },
  { waarde: 'verstreken', label: 'Verstreken' },
  { waarde: 'vandaag', label: 'Vandaag' },
  { waarde: 'let-op', label: 'Let op' },
];

const kolommen = [
  { kop: 'Melding' },
  { kop: 'Meldingsdatum' },
  { kop: 'Einde termijn' },
  { kop: 'Termijn' },
  { kop: 'Status' },
  { kop: 'Actie', verborgen: true },
];

export function WerkvoorraadVoorbeeld() {
  const [variantA, zetVariantA] = useState(true);
  const [keuze, kies] = useState('alle');
  const [opgepakt, zetOpgepakt] = useState<string[]>([]);
  const [bericht, zetBericht] = useState('');
  const zichtbaar = meldingen.filter((m) => keuze === 'alle' || m.signaal === keuze);

  function wisselStatus(nummer: string) {
    const herstel = opgepakt.includes(nummer);
    zetOpgepakt(herstel ? opgepakt.filter((n) => n !== nummer) : [...opgepakt, nummer]);
    zetBericht(`Melding ${nummer} is in dit voorbeeld ${herstel ? 'weer nieuw' : 'opgepakt'}.`);
  }

  return (
    <div
      className={`werkvoorraadvoorbeeld uitvoeringsplatform-thema${variantA ? ' uitvoeringsplatform-werkplek' : ''}`}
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
          opties={keuzes}
          gekozen={keuze}
          onKies={(waarde) => {
            kies(waarde);
            zetBericht(`Getoonde meldingen: ${keuzes.find((k) => k.waarde === waarde)?.label}.`);
          }}
        />
        <div className="uitvoeringsplatform-verborgen" role="status">
          {bericht}
        </div>
        <Kaart titel="Toegewezen meldingen">
          <p className="werkvoorraadvoorbeeld__uitleg">
            In dit voorbeeld duurt de onderzoekstermijn zes weken vanaf de melding (Wmo 2015, art. 2.3.2). Kies een
            nummer voor de toelichting.
          </p>
          <div className="werkvoorraadvoorbeeld__lijst">
            <Tabel
              bijschrift="Toegewezen meldingen"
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
                    <span key="datum">
                      <span className="werkvoorraadvoorbeeld__label" aria-hidden="true">
                        Gemeld op{' '}
                      </span>
                      {m.datum}
                    </span>,
                    <span key="einde">
                      <span className="werkvoorraadvoorbeeld__label" aria-hidden="true">
                        Uiterlijk{' '}
                      </span>
                      {m.einde}
                    </span>,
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
          </div>
        </Kaart>
        {zichtbaar.map((m) => (
          <div key={m.nummer} className="werkvoorraadvoorbeeld__detail" id={`melding-${m.nummer}`} tabIndex={-1}>
            <Kaart titel={`Onderzoekstermijn van ${m.nummer}`}>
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
