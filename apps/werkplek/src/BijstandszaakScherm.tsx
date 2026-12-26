import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import { BijstandStukken } from './BijstandStukken';
import { Schermkop } from './Schermkop';
import { bijstandsdocumentAdres, type Bijstandszaak, haalBijstandszaak, pakBijstandsaanvraagOp } from './bff/inkomen';
import { bestandInWoorden, dagVan } from './documentweergave';
import { useFocusNa } from './focus-na';
import { datum, maand } from './opmaak';
import { besluitUiterlijk, BUITEN_DE_ROUTE, DOCUMENTTEKST, LEEFVORMTEKST, werkstand } from './opmaak-bijstand';
import './zaak.css';
import './bijstand.css';

// Eén aanvraag voor bijzondere bijstand, voor de inkomensconsulent bij wie ze ligt (R-062 en R-072 van inkomen). `GET /api/inkomen/aanvragen/:id`:
// één verzoek, dus één auditregel per keer openen. Openen is geen oppakken. Wie geen toegang heeft, ziet hetzelfde als bij een nummer dat niet
// bestaat; ook een teamleider en een medewerker van de Wmo of Jeugd. Het rekeningnummer staat er niet: dat is pas nodig bij het betalen.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; zaak: Bijstandszaak } | { soort: 'niet gevonden' } | { soort: 'fout' };

const STATUS_ID = 'bijstandszaak-bericht';

export function BijstandszaakScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    try {
      const zaak = await haalBijstandszaak(id);
      zetStand(zaak ? { soort: 'gevonden', zaak } : { soort: 'niet gevonden' });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken(aanvraag: Bijstandszaak) {
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const tekst = await pakBijstandsaanvraagOp(aanvraag);
    await laad();
    zetBericht(tekst);
    zetBezig(false);
    focusNa(STATUS_ID);
  }

  const zaak = stand.soort === 'gevonden' ? stand.zaak : undefined;
  const besloten = zaak?.besluit === 'bekendgemaakt';
  return (
    <div className="zaak bijstand">
      <Link href="/bijstand">Terug naar de werkvoorraad</Link>
      <div className="zaak__kop">
        <Schermkop titel="Aanvraag" zaaknummer={zaak?.zaaknummer} />
        {zaak && (
          <dl>
            <dt className="uitvoeringsplatform-verborgen">Stand</dt>
            <dd>
              <DataBadge>{werkstand(zaak)}</DataBadge>
            </dd>
          </dl>
        )}
        {zaak?.stand === 'toegewezen' && (
          <Button
            purpose="primary"
            aria-label={`Oppakken aanvraag ${zaak.zaaknummer}`}
            disabled={bezig}
            onClick={() => void oppakken(zaak)}
          >
            Oppakken
          </Button>
        )}
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aanvraag kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {zaak && (
        <>
          <BuitenDeRoute zaak={zaak} />
          <div className="zaak__overzicht">
            <div className="zaak__kolom">
              <Opgegeven zaak={zaak} />
              <Documenten zaak={zaak} />
            </div>
            <div className="zaak__kolom">
              <Kaart variant="overzicht" titel="Aanvraag en termijn">
                <dl className="uitvoeringsplatform-gegevens">
                  <dt>Aangevraagd</dt>
                  <dd>eigen bijdrage bij een toevoeging</dd>
                  <dt>Ontvangen op</dt>
                  <dd>{datum(zaak.datumVanOntvangst)}</dd>
                  {!besloten && (
                    <>
                      <dt>Besluit uiterlijk</dt>
                      <dd>{besluitUiterlijk(zaak.beslissing)}</dd>
                    </>
                  )}
                </dl>
                <p className="uitvoeringsplatform-uitleg">
                  {besloten ? 'Het besluit is bekendgemaakt.' : zaak.beslissing.uitleg}
                </p>
              </Kaart>
              {zaak.stand === 'in behandeling' && <Behandelen zaak={zaak} />}
              <BijstandStukken
                zaak={zaak}
                onVastgelegd={(tekst) => {
                  zetBericht(tekst);
                  focusNa(STATUS_ID);
                  void laad();
                }}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Buiten de route wijst het systeem niets af (R-062): een mens behandelt de aanvraag, en de termijn loopt door. */
export function BuitenDeRoute({ zaak: { buitenDeRoute } }: { zaak: Pick<Bijstandszaak, 'buitenDeRoute'> }) {
  if (buitenDeRoute.length === 0) return null;
  return (
    <Mededeling>
      <p>
        <strong>Deze aanvraag past niet in de route.</strong> Behandel haar buiten dit systeem; de termijn loopt door.
        Dit is geen reden om haar af te wijzen.
      </p>
      <ul>
        {buitenDeRoute.map((reden) => (
          <li key={reden}>{BUITEN_DE_ROUTE[reden]}</li>
        ))}
      </ul>
    </Mededeling>
  );
}

/** Wat de consulent nu met het besluit doet (R-068). */
const BESLUITTEKST: Readonly<Record<Bijstandszaak['besluit'], string>> = {
  'geen concept': 'Het voorstel, je motivering en de brief.',
  concept: 'Er is een concept. Bied het aan als het af is.',
  'wacht op vaststellen': 'Aangeboden. Een ander stelt het vast.',
  teruggestuurd: 'Teruggestuurd. Lees waarom en bied het opnieuw aan.',
  'vastgesteld, nog te versturen': 'Vastgesteld. Stuur de brief per post.',
  bekendgemaakt: 'Bekendgemaakt. Lees de brief.',
};

function Behandelen({ zaak: { id, buitenDeRoute, besluit } }: { zaak: Bijstandszaak }) {
  const adres = `/bijstand/aanvragen/${encodeURIComponent(id)}`;
  return (
    <Kaart variant="overzicht" titel="Behandelen">
      <ul className="zaak__links">
        <li>
          <Link href={`${adres}/beoordeling`}>Beoordeling</Link>
          <span>
            {buitenDeRoute.length > 0
              ? 'De gegevens, als er een verbeterd moet worden.'
              : 'Het besluit van de Raad, de gegevens en de vragen.'}
          </span>
        </li>
        {buitenDeRoute.length === 0 && (
          <>
            <li>
              <Link href={`${adres}/berekening`}>Berekening</Link>
              <span>Als alle vragen met ja zijn beantwoord.</span>
            </li>
            <li>
              <Link href={`${adres}/besluit`}>Besluit</Link>
              <span>{BESLUITTEKST[besluit]}</span>
            </li>
          </>
        )}
      </ul>
    </Kaart>
  );
}

function Opgegeven({ zaak: { inwoner, antwoorden, instemmingPortaal } }: { zaak: Bijstandszaak }) {
  const { leefvorm, inkomensmaand, maandinkomen, vermogen, getoondeGrens } = antwoorden;
  return (
    <Kaart variant="overzicht" titel="Wat de inwoner opgaf">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Inwoner</dt>
        <dd>{inwoner.naam}</dd>
        <dt>Leeftijd bij de aanvraag</dt>
        <dd>{inwoner.leeftijd === null ? 'onbekend' : `${inwoner.leeftijd} jaar`}</dd>
        <dt>Met wie de inwoner woont</dt>
        <dd>{LEEFVORMTEKST[leefvorm]}</dd>
        <dt>Inkomen in {maand(inkomensmaand)}</dt>
        <dd>{toonBedrag(maandinkomen)}</dd>
        <dt>Vermogen</dt>
        <dd>{vermogen === null ? `niet meer dan ${toonBedrag(getoondeGrens)}` : toonBedrag(vermogen)}</dd>
        <dt>Berichten via het portaal</dt>
        <dd>{instemmingPortaal ? 'ja' : 'nee, per post'}</dd>
      </dl>
    </Kaart>
  );
}

function Documenten({ zaak: { id, documenten } }: { zaak: Bijstandszaak }) {
  return (
    <Kaart variant="overzicht" titel="Documenten">
      {documenten.length === 0 ? (
        <Paragraph>De inwoner heeft nog geen documenten toegevoegd.</Paragraph>
      ) : (
        <>
          <p className="uitvoeringsplatform-uitleg">
            Een document opent niet in de werkplek: de browser slaat het op. Elke keer ophalen komt in de audittrail.
          </p>
          <ul className="zaak__links">
            {documenten.map((d) => (
              <li key={d.id}>
                <Link href={bijstandsdocumentAdres(id, d.id)} download>
                  {DOCUMENTTEKST[d.soort]}
                </Link>
                <span>
                  Ontvangen op {dagVan(d.toegevoegdOp)}. {bestandInWoorden(d)}.
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Kaart>
  );
}
