import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Foutgrens } from '@uitvoeringsplatform/design-system/foutgrens';
import { Kop } from '@uitvoeringsplatform/design-system/kop';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { haalIk, logUit } from './bff';
import { AanvraagScherm } from './AanvraagScherm';
import { BerichtenScherm, BerichtScherm } from './BerichtenScherm';
import { BijstandAanvragenScherm } from './BijstandAanvragenScherm';
import { BijstandsaanvraagScherm } from './BijstandsaanvraagScherm';
import { CorrectieScherm } from './CorrectieScherm';
import { JeugdaanvraagScherm } from './JeugdaanvraagScherm';
import { JeugdhulpAanvragenScherm } from './JeugdhulpAanvragenScherm';
import { MeldenScherm } from './MeldenScherm';
import { MijnZakenScherm } from './MijnZakenScherm';
import { paginaUitPad } from './opmaak';
import { RaadplegingenScherm } from './RaadplegingenScherm';
import { type Inlogmelding, Startscherm } from './Startscherm';
import { useSessieVerlopen } from './sessie';
import { VerslagScherm } from './VerslagScherm';
import { ZaakScherm } from './ZaakScherm';
import { Schermkop } from './Schermkop';

function leesInlogmelding(zoek: string): Inlogmelding {
  const waarde = new URLSearchParams(zoek).get('inloggen');
  return waarde === 'mislukt' || waarde === 'geweigerd' ? waarde : null;
}

const NAAR_MIJN_ZAKEN = (
  <Paragraph>
    <Link href="/">Naar Mijn zaken</Link>
  </Paragraph>
);

const VASTGELOPEN = (
  <>
    <Mededeling soort="fout" rol="alert">
      Deze pagina kan nu niet worden getoond. Vernieuw de pagina om het opnieuw te proberen.
    </Mededeling>
    {NAAR_MIJN_ZAKEN}
  </>
);

/** Boven elk scherm en blijft in beeld. Een live-gebied dat er al staat, zodat een schermlezer de tekst voorleest. */
function Sessiemelding() {
  const verlopen = useSessieVerlopen();
  return (
    <div className="uitvoeringsplatform-blijft-in-beeld" aria-live="assertive">
      {verlopen && (
        <Mededeling soort="fout">
          <p>
            Uw sessie is verlopen. Laat deze pagina open,{' '}
            <Link href="/" target="_blank" rel="noopener">
              log opnieuw in in een nieuw tabblad
            </Link>{' '}
            en probeer het daarna hier opnieuw.
          </p>
        </Mededeling>
      )}
    </div>
  );
}

type Stand = { soort: 'laden' } | { soort: 'uitgelogd' } | { soort: 'ingelogd' } | { soort: 'fout' };

/** Het portaal van de inwoner (ADR-0026). `navigeer` is te vervangen in tests. */
export function App({ navigeer = (url: string) => window.location.assign(url) }: { navigeer?: (url: string) => void }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalIk().then(
      // De BFF van het portaal geeft alleen een inwoner een sessie; de rollen hoeven hier niet nog eens.
      (ik) => zetStand(ik ? { soort: 'ingelogd' } : { soort: 'uitgelogd' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  async function uitloggen() {
    navigeer(await logUit());
  }

  const pagina = paginaUitPad(window.location.pathname);

  return (
    <>
      {stand.soort === 'ingelogd' && (
        <Kop titel="Mijn Wmo">
          <Button purpose="secondary" onClick={() => void uitloggen()}>
            Uitloggen
          </Button>
        </Kop>
      )}
      {stand.soort === 'ingelogd' && <Sessiemelding />}
      <main>
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {stand.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            Het portaal is nu niet bereikbaar. Probeer het later opnieuw.
          </Mededeling>
        )}
        {stand.soort === 'uitgelogd' && (
          <Startscherm
            inlogmelding={leesInlogmelding(window.location.search)}
            bericht={pagina.soort === 'bericht' ? pagina.id : undefined}
            opEenAdres={window.location.pathname !== '/' && pagina.soort !== 'bericht'}
          />
        )}
        <Foutgrens bijFout={VASTGELOPEN}>
          {stand.soort === 'ingelogd' && pagina.soort === 'mijn zaken' && <MijnZakenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'melden' && <MeldenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'zaak' && <ZaakScherm id={pagina.id} />}
          {stand.soort === 'ingelogd' && pagina.soort === 'verslag' && <VerslagScherm id={pagina.id} />}
          {stand.soort === 'ingelogd' && pagina.soort === 'aanvragen' && <AanvraagScherm id={pagina.id} />}
          {stand.soort === 'ingelogd' && pagina.soort === 'berichten' && <BerichtenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'bericht' && <BerichtScherm id={pagina.id} />}
          {stand.soort === 'ingelogd' && pagina.soort === 'raadplegingen' && <RaadplegingenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'jeugdhulp aanvragen' && <JeugdhulpAanvragenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'jeugdaanvraag' && <JeugdaanvraagScherm id={pagina.id} />}
          {stand.soort === 'ingelogd' && pagina.soort === 'bijstand aanvragen' && <BijstandAanvragenScherm />}
          {stand.soort === 'ingelogd' && pagina.soort === 'bijstandsaanvraag' && (
            <BijstandsaanvraagScherm id={pagina.id} />
          )}
          {stand.soort === 'ingelogd' && pagina.soort === 'correctie' && (
            <CorrectieScherm id={pagina.id} correctie={pagina.correctie} />
          )}
          {stand.soort === 'ingelogd' && pagina.soort === 'niet gevonden' && (
            <>
              <Schermkop titel="Pagina niet gevonden" />
              <Paragraph>Dit adres bestaat niet in Mijn Wmo.</Paragraph>
              {NAAR_MIJN_ZAKEN}
            </>
          )}
        </Foutgrens>
      </main>
    </>
  );
}
