import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useState } from 'react';
import { leesPeildatum, meldingUitPad } from './adres';
import { haalIk, type Ik, logUit } from './bff/ik';
import { MeldingScherm } from './MeldingScherm';
import { type Inlogmelding, Startscherm } from './Startscherm';
import { WerkvoorraadScherm } from './WerkvoorraadScherm';

function leesInlogmelding(zoek: string): Inlogmelding {
  const waarde = new URLSearchParams(zoek).get('inloggen');
  return waarde === 'mislukt' || waarde === 'geweigerd' ? waarde : null;
}

type Stand = { soort: 'laden' } | { soort: 'uitgelogd' } | { soort: 'ingelogd'; ik: Ik } | { soort: 'fout' };

/** De werkplek. `navigeer` is te vervangen in tests; standaard een volledige navigatie. */
export function App({ navigeer = (url: string) => window.location.assign(url) }: { navigeer?: (url: string) => void }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalIk().then(
      (ik) => zetStand(ik ? { soort: 'ingelogd', ik } : { soort: 'uitgelogd' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  async function uitloggen() {
    navigeer(await logUit());
  }

  const peildatum = leesPeildatum(window.location.search);
  const meldingId = meldingUitPad(window.location.pathname);

  return (
    <main>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Paragraph role="alert">De werkplek is nu niet bereikbaar. Probeer het later opnieuw.</Paragraph>
      )}
      {stand.soort === 'uitgelogd' && <Startscherm inlogmelding={leesInlogmelding(window.location.search)} />}
      {stand.soort === 'ingelogd' && stand.ik.rollen.includes('consulent') && meldingId !== undefined && (
        <MeldingScherm id={meldingId} peildatum={peildatum} onUitloggen={() => void uitloggen()} />
      )}
      {stand.soort === 'ingelogd' && stand.ik.rollen.includes('consulent') && meldingId === undefined && (
        <WerkvoorraadScherm ik={stand.ik} peildatum={peildatum} onUitloggen={() => void uitloggen()} />
      )}
      {stand.soort === 'ingelogd' && !stand.ik.rollen.includes('consulent') && (
        // In week 3 geen scherm voor de teamleider; de teamwerkvoorraad is er via de API (ADR-0020, T7).
        <Paragraph>Voor teamleiders is er nog geen werkvoorraad in deze werkplek.</Paragraph>
      )}
    </main>
  );
}
