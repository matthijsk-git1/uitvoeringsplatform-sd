import '../src/thema.css';
import './overzicht.css';
import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { type ReactNode, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Bevestiging } from '../src/Bevestiging';
import { Kaart } from '../src/Kaart';
import { Keuzegroep } from '../src/Keuzegroep';
import { Keuzelijst } from '../src/Keuzelijst';
import { Kop } from '../src/Kop';
import { Mededeling } from '../src/Mededeling';
import { Tabel } from '../src/Tabel';
import { Veld } from '../src/Veld';
import { WerkvoorraadVoorbeeld } from './WerkvoorraadVoorbeeld';

// Het overzicht van de bouwstenen in `src/`, elk met een voorbeeld, voor het schermenboek
// (`tests/schermenboek/bouwstenen/`). Wat elke bouwsteen is en wanneer je hem kiest, staat in de README ernaast.
// Alleen synthetische tekst.

function Bouwsteen({ naam, waarvoor, children }: { naam: string; waarvoor: string; children: ReactNode }) {
  return (
    <section className="overzicht__bouwsteen" aria-labelledby={`bouwsteen-${naam}`}>
      <h2 id={`bouwsteen-${naam}`}>{naam}</h2>
      <p className="overzicht__waarvoor">{waarvoor}</p>
      <div className="overzicht__voorbeeld">{children}</div>
    </section>
  );
}

function Overzicht() {
  const [reden, zetReden] = useState<'ziekte' | 'verlof' | undefined>('ziekte');
  const [consulent, zetConsulent] = useState('');

  return (
    <>
      <Kop
        titel="Vlietdorp · Werkplek Wmo"
        toelichting="Ingelogd als consulent"
        domeinen={[
          { tekst: 'Wmo', href: '#wmo', huidig: true },
          { tekst: 'Jeugd', href: '#jeugd' },
        ]}
        navigatie={[
          { tekst: 'Mijn werkvoorraad', href: '#kop', huidig: true },
          { tekst: 'Mijn taken', href: '#taken' },
        ]}
      >
        <Button purpose="secondary">Uitloggen</Button>
      </Kop>
      <main className="overzicht">
        <h1>Bouwstenen</h1>
        <p>
          De bouwstenen van <code>packages/design-system/</code> op het thema van het uitvoeringsplatform (ADR-0007).
          Hierboven de kop.
        </p>

        <Bouwsteen
          naam="Kop"
          waarvoor="Boven elk scherm: titel, de domeinen waarin je werkt, de handelingen die overal gelden en de navigatie."
        >
          <p>Zie de bovenkant van deze pagina.</p>
        </Bouwsteen>

        <Bouwsteen naam="Mededeling" waarvoor="Tekst die opvalt: uitleg bij het scherm, een bevestiging of een fout.">
          <Mededeling soort="neutraal">
            <p>Neutraal: uitleg die bij het hele scherm hoort.</p>
          </Mededeling>
          <Mededeling soort="info">
            <p>Info: uw reactie is opgeslagen.</p>
          </Mededeling>
          <Mededeling soort="fout">
            <p>Fout: de melding kon niet worden verstuurd. Probeer het later opnieuw.</p>
          </Mededeling>
        </Bouwsteen>

        <Bouwsteen naam="Kaart" waarvoor="Een afgebakend blok met een eigen kop, zoals de hulpvraag op een zaak.">
          <Kaart titel="Hulpvraag" kopniveau={3}>
            <p>Synthetisch: hulp bij het huishouden.</p>
          </Kaart>
        </Bouwsteen>

        <Bouwsteen naam="Tabel" waarvoor="Rijen met dezelfde kolommen, met een bijschrift als naam.">
          <Tabel
            variant="overzicht"
            bijschrift="Meldingen"
            kolommen={[{ kop: 'Melding', smal: 'vrij' }, { kop: 'Status', smal: 'accent' }, { kop: 'Uiterlijk klaar' }]}
            rijen={[
              { sleutel: 'M-1', cellen: ['Melding van 20 oktober 2026', 'in behandeling', '1 december 2026'] },
              { sleutel: 'M-2', cellen: ['Melding van 7 november 2026', 'nieuw', '21 december 2026'] },
            ]}
          />
        </Bouwsteen>

        <Bouwsteen naam="Veld" waarvoor="Label, uitleg en fout bij een invoerelement dat de app zelf maakt.">
          <Veld id="voorbeeld-hulpvraag" label="Waar heeft u hulp bij nodig?" uitleg="In uw eigen woorden.">
            {(koppeling) => <textarea {...koppeling} rows={2} defaultValue="Synthetisch" />}
          </Veld>
          <Veld id="voorbeeld-fout" label="Uw e-mailadres" fout="Vul een geldig e-mailadres in.">
            {(koppeling) => <input {...koppeling} type="email" defaultValue="kees" />}
          </Veld>
          <Veld id="voorbeeld-tekst" label="Naam van het team">
            {(koppeling) => <input {...koppeling} type="text" defaultValue="Team Noord" />}
          </Veld>
          <Veld id="voorbeeld-email" label="E-mailadres van het team">
            {(koppeling) => <input {...koppeling} type="email" defaultValue="team@example.org" />}
          </Veld>
          <Veld id="voorbeeld-datum" label="Ingangsdatum">
            {(koppeling) => <input {...koppeling} type="date" defaultValue="2026-12-01" />}
          </Veld>
          <Veld id="voorbeeld-datum-fout" label="Einddatum" fout="Kies een dag na de ingangsdatum.">
            {(koppeling) => <input {...koppeling} type="date" defaultValue="2026-11-01" />}
          </Veld>
          <Veld id="voorbeeld-bestand" label="Bijlage">
            {(koppeling) => <input {...koppeling} type="file" />}
          </Veld>
          <Veld id="voorbeeld-bestand-fout" label="Bestand" fout="Kies een bestand.">
            {(koppeling) => <input {...koppeling} type="file" />}
          </Veld>
        </Bouwsteen>

        <Bouwsteen naam="Keuzegroep" waarvoor="Eén keuze uit een paar vaste waarden, als keuzerondjes.">
          <Keuzegroep
            id="voorbeeld-reden"
            legenda="Reden"
            uitleg="Waarom gaat het werk naar een ander?"
            opties={[
              { waarde: 'ziekte', label: 'Ziekte' },
              { waarde: 'verlof', label: 'Verlof' },
            ]}
            gekozen={reden}
            onKies={zetReden}
          />
        </Bouwsteen>

        <Bouwsteen naam="Keuzelijst" waarvoor="Eén keuze uit een langere of wisselende lijst, binnen een Veld.">
          <Veld id="voorbeeld-consulent" label="Naar consulent">
            {(koppeling) => (
              <Keuzelijst
                koppeling={koppeling}
                leeg="Kies een consulent"
                opties={[
                  { waarde: 'fatima', label: 'Fatima' },
                  { waarde: 'daan', label: 'Daan' },
                ]}
                gekozen={consulent}
                onKies={zetConsulent}
              />
            )}
          </Veld>
        </Bouwsteen>

        <Bouwsteen naam="Bevestiging" waarvoor="De vraag of je het zeker weet, voor een handeling die niet terug kan.">
          <Bevestiging
            kop="Wilt u dit document vrijgeven?"
            niveau={3}
            ja="Ja, vrijgeven"
            bezig={false}
            onJa={() => undefined}
            onAnnuleren={() => undefined}
          >
            De inwoner ziet het document daarna in het portaal. Dat kan niet terug.
          </Bevestiging>
        </Bouwsteen>
      </main>
    </>
  );
}

const wortel = document.getElementById('root');
if (!wortel) throw new Error('Element #root ontbreekt in index.html');

const parameters = new URLSearchParams(window.location.search);
const werkvoorraad = parameters.get('voorbeeld') === 'werkvoorraad';
if (werkvoorraad) document.title = 'Mijn werkvoorraad · Bouwstenen';

createRoot(wortel).render(
  <StrictMode>
    {werkvoorraad ? <WerkvoorraadVoorbeeld groot={parameters.get('lijst') === 'groot'} /> : <Overzicht />}
  </StrictMode>,
);
