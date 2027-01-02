import { Button } from '@nl-design-system-candidate/button-react';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import {
  type Aangevraagd,
  BffFout,
  bezetTekst,
  type EigenAanvraag,
  type EigenGegevens,
  haalEigenAanvraag,
  haalEigenGegevens,
  vraagAan,
} from './bff';
import { dagEnTijdVan, datum } from './opmaak';
import { useFocusOpInvoer } from './useFocusOpInvoer';
import { Schermkop } from './Schermkop';

// Een aanvraag doen bij een eigen melding (R-025; besluit 1 en 9 van briefing E): de inwoner kiest de voorziening uit
// de lijst van de gemeente, ziet zijn naam en adres uit de BRP en of hij instemde met berichten via het portaal, en
// bevestigt. Wie nog niet instemde, kan dat hier alsnog doen met een keuzevakje (besluit 9; Awb art. 2:8); zonder
// instemming krijgt hij het besluit per post (R-030). Een aanvraag is een verzoek om een besluit met naam, adres en de
// gevraagde beschikking (Awb art. 4:2);
// het bevestigen na het inloggen geldt als ondertekening [A]. De API beslist of het mag (alleen de cliënt, R-016, één
// aanvraag per melding); het portaal toont wat ze zegt. Daarna de ontvangstbevestiging (Awb art. 2:17).

type Stand =
  | { soort: 'laden' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' }
  | { soort: 'formulier'; aanvraag: EigenAanvraag; gegevens: EigenGegevens | undefined }
  | { soort: 'al aangevraagd'; aanvraag: NonNullable<EigenAanvraag['aanvraag']>; einde: EigenAanvraag['einde'] }
  | { soort: 'doorgestuurd' }
  | { soort: 'ontvangen'; aangevraagd: Aangevraagd };

type Melding = 'kies' | 'nog niet' | 'fout' | { bezet: string } | null;

export function AanvraagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [gekozen, zetGekozen] = useState<string | undefined>(undefined);
  const [melding, zetMelding] = useState<Melding>(null);
  const [instemming, zetInstemming] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusOpInvoer = useFocusOpInvoer();
  const kop = useRef<HTMLDivElement>(null);
  const terug = `/meldingen/${encodeURIComponent(id)}`;

  useEffect(() => {
    Promise.all([haalEigenAanvraag(id), haalEigenGegevens()]).then(
      ([aanvraag, gegevens]) => {
        if (aanvraag === undefined) zetStand({ soort: 'niet gevonden' });
        else if (aanvraag.aanvraag !== null)
          zetStand({ soort: 'al aangevraagd', aanvraag: aanvraag.aanvraag, einde: aanvraag.einde });
        else if (aanvraag.einde?.soort === 'doorgestuurd') zetStand({ soort: 'doorgestuurd' });
        else zetStand({ soort: 'formulier', aanvraag, gegevens });
      },
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  // Na het bevestigen de focus op de kop, zodat een schermlezer de ontvangstbevestiging meldt.
  useEffect(() => {
    if (stand.soort === 'ontvangen') kop.current?.focus();
  }, [stand.soort]);

  async function bevestigen() {
    if (gekozen === undefined) {
      zetMelding('kies');
      focusOpInvoer('voorziening');
      return;
    }
    zetBezig(true);
    try {
      zetStand({ soort: 'ontvangen', aangevraagd: await vraagAan(id, gekozen, instemming) });
      zetMelding(null);
    } catch (fout) {
      const bezet = bezetTekst(fout, 'Uw aanvraag is niet verstuurd');
      if (bezet !== null) zetMelding({ bezet });
      else if (fout instanceof BffFout && fout.status === 409) {
        // Intussen is er al een aanvraag (PL2), of de gemeente stuurde de melding door (R-091): laat zien wat er ligt.
        const nu = await haalEigenAanvraag(id).catch(() => undefined);
        if (nu?.aanvraag) zetStand({ soort: 'al aangevraagd', aanvraag: nu.aanvraag, einde: nu.einde });
        else if (nu?.einde?.soort === 'doorgestuurd') zetStand({ soort: 'doorgestuurd' });
        else zetMelding('fout');
      } else if (fout instanceof BffFout && fout.status === 404) zetStand({ soort: 'niet gevonden' });
      else zetMelding(fout instanceof BffFout && fout.status === 422 ? 'nog niet' : 'fout');
    } finally {
      zetBezig(false);
    }
  }

  return (
    <>
      <Paragraph>
        <Link href={terug}>Terug naar de melding</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <>
          <Schermkop titel="Melding niet gevonden" />
          <Mededeling soort="fout" rol="alert">
            Deze melding is niet gevonden.
          </Mededeling>
        </>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'al aangevraagd' && (
        <>
          <Schermkop titel="U heeft al een aanvraag gedaan" />
          <Paragraph>
            U heeft op {datum(stand.aanvraag.aanvraagdatum)} {stand.aanvraag.voorziening.naam} aangevraagd. Bij één
            melding hoort één aanvraag.
          </Paragraph>
          <Paragraph>
            {stand.aanvraag.intrekking !== null
              ? 'Deze aanvraag is ingetrokken. Wilt u toch ondersteuning, dan kunt u een nieuwe melding doen.'
              : stand.einde === null
                ? stand.aanvraag.beslistermijn.uitleg
                : stand.einde.soort === 'doorgestuurd'
                  ? 'De gemeente heeft deze aanvraag doorgestuurd. U krijgt er van deze gemeente geen besluit over.'
                  : 'De gemeente heeft deze zaak gesloten. Wilt u toch verder? Neem dan contact op met de gemeente.'}
          </Paragraph>
        </>
      )}
      {stand.soort === 'doorgestuurd' && (
        <>
          <Schermkop titel="U kunt hier geen aanvraag meer doen" />
          <Paragraph>
            De gemeente heeft uw melding doorgestuurd en behandelt haar niet verder. Waarheen en waarom, leest u in de
            bevestiging die u kreeg. Wilt u toch ondersteuning van deze gemeente, dan kunt u{' '}
            <Link href="/melden">een nieuwe melding doen</Link>.
          </Paragraph>
        </>
      )}
      {stand.soort === 'formulier' && (
        <>
          <Schermkop titel="Aanvraag doen" />
          <Paragraph>
            Met een aanvraag vraagt u de gemeente om een besluit over ondersteuning. De gemeente beslist binnen twee
            weken nadat zij uw aanvraag heeft ontvangen (Wmo 2015, art. 2.3.5 lid 2).
          </Paragraph>
          <Keuzegroep
            id="voorziening"
            legenda="Wat vraagt u aan?"
            uitleg="U kunt één voorziening aanvragen."
            fout={melding === 'kies' ? 'Kies wat u aanvraagt.' : undefined}
            opties={stand.aanvraag.voorzieningen.map((v) => ({ waarde: v.id, label: v.naam }))}
            gekozen={gekozen}
            onKies={(waarde) => {
              zetGekozen(waarde);
              if (melding === 'kies') zetMelding(null);
            }}
          />
          <Kaart titel="Uw gegevens">
            {stand.gegevens === undefined ? (
              <Paragraph>Uw gegevens zijn niet gevonden in de Basisregistratie Personen.</Paragraph>
            ) : (
              <>
                <Paragraph>
                  Deze gegevens komen uit de Basisregistratie Personen (BRP). U kunt ze hier niet wijzigen. De aanvraag
                  staat op uw naam.
                </Paragraph>
                <dl className="uitvoeringsplatform-gegevens">
                  <dt>Naam</dt>
                  <dd>
                    {stand.gegevens.voornamen} {stand.gegevens.achternaam}
                  </dd>
                  <dt>Adres</dt>
                  <dd>
                    {stand.gegevens.adres.straat} {stand.gegevens.adres.huisnummer}, {stand.gegevens.adres.postcode}{' '}
                    {stand.gegevens.adres.woonplaats}
                  </dd>
                </dl>
              </>
            )}
          </Kaart>
          <Kaart titel="Het besluit krijgt u als bericht">
            {stand.aanvraag.instemmingPortaal ? (
              <Paragraph>
                U heeft ingestemd met berichten van de gemeente via Mijn Wmo (Awb, art. 2:8). De ontvangstbevestiging en
                het besluit op uw aanvraag krijgt u daarom als bericht in Mijn Wmo.
              </Paragraph>
            ) : (
              <>
                <Paragraph>
                  U heeft nog niet ingestemd met berichten van de gemeente via Mijn Wmo (Awb, art. 2:8). Zonder uw
                  instemming krijgt u het besluit op uw aanvraag per post.
                </Paragraph>
                <Veld
                  id="instemming"
                  uitleg="Kruist u dit aan, dan krijgt u de ontvangstbevestiging en het besluit op uw aanvraag als bericht in Mijn Wmo. Dit geldt ook voor andere berichten van de gemeente over uw melding."
                >
                  {/* Het keuzevakje binnen zijn eigen label; geen ID nodig. */}
                  {({ 'aria-describedby': beschrijving }) => (
                    <label>
                      <input
                        type="checkbox"
                        checked={instemming}
                        disabled={bezig}
                        aria-describedby={beschrijving}
                        onChange={(e) => zetInstemming(e.target.checked)}
                      />{' '}
                      Ik ontvang berichten van de gemeente via Mijn Wmo
                    </label>
                  )}
                </Veld>
              </>
            )}
          </Kaart>
          {melding === 'nog niet' && (
            <Mededeling soort="fout" rol="alert">
              U kunt nog geen aanvraag doen. Dat kan nadat het onderzoek is uitgevoerd, of als het onderzoek niet binnen
              zes weken klaar is (Wmo 2015, art. 2.3.2 lid 9).
            </Mededeling>
          )}
          {melding === 'fout' && (
            <Mededeling soort="fout" rol="alert">
              Uw aanvraag kon niet worden verstuurd. Probeer het opnieuw.
            </Mededeling>
          )}
          {typeof melding === 'object' && melding !== null && (
            <Mededeling soort="fout" rol="alert">
              {melding.bezet}
            </Mededeling>
          )}
          <Button purpose="primary" disabled={bezig} onClick={() => void bevestigen()}>
            Aanvraag bevestigen
          </Button>
        </>
      )}
      {stand.soort === 'ontvangen' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Schermkop titel="Uw aanvraag is ontvangen" />
          </div>
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Aangevraagd</dt>
            <dd>{stand.aangevraagd.bevestiging.voorziening.naam}</dd>
            <dt>Ontvangen op</dt>
            <dd>
              {stand.aangevraagd.bevestiging.ontvangenOp === null
                ? datum(stand.aangevraagd.bevestiging.aanvraagdatum)
                : dagEnTijdVan(stand.aangevraagd.bevestiging.ontvangenOp)}
            </dd>
            <dt>Beslissing uiterlijk op</dt>
            <dd>{datum(stand.aangevraagd.bevestiging.beslistermijn.einddatum)}</dd>
          </dl>
          <Kaart titel="Wat gebeurt er nu?">
            <Paragraph>{stand.aangevraagd.bevestiging.beslistermijn.uitleg}</Paragraph>
          </Kaart>
        </>
      )}
    </>
  );
}
