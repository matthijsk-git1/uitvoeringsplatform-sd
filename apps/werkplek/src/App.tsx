import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { type ReactNode, useEffect, useState } from 'react';
import { leesPad, leesPeildatum, type Padparameters } from './adres';
import { haalIk, type Ik, logUit } from './bff/ik';
import { type Doel, Doelbalk, DOELEN } from './Doelbalk';
import { DocumentenScherm } from './DocumentenScherm';
import { Kop } from './Kop';
import { type Inlogmelding, Startscherm } from './Startscherm';
import { WerkvoorraadScherm } from './WerkvoorraadScherm';
import { ZaakScherm } from './ZaakScherm';

function leesInlogmelding(zoek: string): Inlogmelding {
  const waarde = new URLSearchParams(zoek).get('inloggen');
  return waarde === 'mislukt' || waarde === 'geweigerd' ? waarde : null;
}

/** Een scherm na het inloggen: welk pad, voor welke rol, met welk doel in de audit (`./Doelbalk.tsx`). */
interface Scherm {
  pad: string;
  /**
   * De rol die het scherm nodig heeft om iets te tonen, of `null`: dan beslist de API. Een scherm dat de API
   * om één melding vraagt, heeft geen rol: wie het adres opent zonder toegang, krijgt van de API 404 met een
   * auditregel, en het scherm zegt "niet gevonden" (ADR-0020; plan van aanpak, keuze 6).
   */
  rol: string | null;
  doel: Doel;
  /** Het scherm voor dit adres, of undefined als het pad niet past. */
  bij(pad: string, peildatum: string | undefined): ReactNode | undefined;
}

function scherm<P extends string>(
  pad: P,
  rol: string | null,
  doel: Doel,
  toon: (adres: { parameters: Padparameters<P>; peildatum: string | undefined }) => ReactNode,
): Scherm {
  return {
    pad,
    rol,
    doel,
    bij(huidig, peildatum) {
      const parameters = leesPad(pad, huidig);
      return parameters && toon({ parameters, peildatum });
    },
  };
}

// De schermen van de werkplek, zonder router: een nieuw scherm is één regel. De eerste die past, wint.
const SCHERMEN: readonly Scherm[] = [
  scherm('/', 'consulent', DOELEN.werkvoorraad, ({ peildatum }) => <WerkvoorraadScherm peildatum={peildatum} />),
  scherm('/meldingen/:id', null, DOELEN.zaak, ({ parameters, peildatum }) => (
    <ZaakScherm id={parameters.id} peildatum={peildatum} />
  )),
  scherm('/meldingen/:id/documenten', null, DOELEN.documenten, ({ parameters, peildatum }) => (
    <DocumentenScherm id={parameters.id} peildatum={peildatum} />
  )),
];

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

  const pad = window.location.pathname;
  const peildatum = leesPeildatum(window.location.search);

  return (
    <>
      {stand.soort === 'ingelogd' && (
        <Kop ik={stand.ik} pad={pad} peildatum={peildatum} onUitloggen={() => void uitloggen()} />
      )}
      <main>
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {stand.soort === 'fout' && (
          <Paragraph role="alert">De werkplek is nu niet bereikbaar. Probeer het later opnieuw.</Paragraph>
        )}
        {stand.soort === 'uitgelogd' && <Startscherm inlogmelding={leesInlogmelding(window.location.search)} />}
        {stand.soort === 'ingelogd' && <Ingelogd ik={stand.ik} pad={pad} peildatum={peildatum} />}
      </main>
    </>
  );
}

/** Het scherm bij het pad, met de doelbalk erboven; of waarom er geen scherm is. */
function Ingelogd({ ik, pad, peildatum }: { ik: Ik; pad: string; peildatum: string | undefined }) {
  for (const s of SCHERMEN) {
    const inhoud = s.bij(pad, peildatum);
    if (inhoud === undefined) continue;
    if (s.rol !== null && !ik.rollen.includes(s.rol)) {
      // Nog geen scherm voor de teamleider; de teamwerkvoorraad is er via de API (ADR-0020, T7). Zonder rol
      // geen tekst over teamleiders.
      return (
        <Paragraph>
          {ik.rollen.includes('teamleider')
            ? 'Voor teamleiders is er nog geen werkvoorraad in deze werkplek.'
            : 'Voor jouw account is er nog geen werkvoorraad in deze werkplek.'}
        </Paragraph>
      );
    }
    // De doelbalk ook als de API weigert: de poging staat met hetzelfde doel in de audit (melding-inzien.ts).
    return (
      <>
        <Doelbalk doel={s.doel} />
        {inhoud}
      </>
    );
  }
  return (
    <>
      <Heading level={1}>Pagina niet gevonden</Heading>
      <Paragraph>Dit adres bestaat niet in de werkplek.</Paragraph>
    </>
  );
}
