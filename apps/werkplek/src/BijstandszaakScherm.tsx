import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import { BijstandEerstNodig } from './BijstandEerstNodig';
import { BijstandStukken } from './BijstandStukken';
import { bijstandsdocumentAdres, type Bijstandszaak, haalBijstandszaak, pakBijstandsaanvraagOp } from './bff/inkomen';
import { Documentenlijst } from './BijstandDocumentenlijst';
import { useFocusNa } from './focus-na';
import { datum, maand, tijdstip } from './opmaak';
import { besluitUiterlijk, LEEFVORMTEKST, WEGTEKST } from './opmaak-bijstand';
import { BijstandZaakkop } from './Zaakkop';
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
      <BijstandZaakkop
        id={id}
        deel="Overzicht"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={zaak && { zaaknummer: zaak.zaaknummer, zaakkop: zaak }}
      >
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
      </BijstandZaakkop>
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
          <BijstandEerstNodig zaak={zaak} />
          <div className="zaak__overzicht">
            <div className="zaak__kolom">
              <Opgegeven zaak={zaak} />
              <Documenten zaak={zaak} />
            </div>
            <div className="zaak__kolom">
              <Kaart variant="overzicht" titel="Aanvraag">
                <dl className="uitvoeringsplatform-gegevens">
                  <dt>Aangevraagd</dt>
                  <dd>eigen bijdrage bij een toevoeging</dd>
                  <dt>Kwam binnen</dt>
                  <dd>{WEGTEKST[zaak.weg]}</dd>
                  {zaak.kantoor !== null && (
                    <>
                      <dt>Gestuurd door</dt>
                      <dd>{zaak.kantoor.naam}</dd>
                    </>
                  )}
                  <dt>Ontvangen op</dt>
                  <dd>{datum(zaak.datumVanOntvangst)}</dd>
                  {!besloten && (
                    <>
                      <dt>Besluit uiterlijk</dt>
                      <dd>{besluitUiterlijk(zaak.beslissing)}</dd>
                    </>
                  )}
                </dl>
                {zaak.geslotenOp !== null && (
                  <Paragraph>
                    Het dossier is gesloten op {tijdstip(zaak.geslotenOp)}. Wordt er daarna iets vastgelegd, dan gaat
                    het vanzelf weer open.
                  </Paragraph>
                )}
                <p className="uitvoeringsplatform-uitleg">
                  {besloten ? 'Het besluit is bekendgemaakt.' : zaak.beslissing.uitleg}
                </p>
              </Kaart>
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

function Opgegeven({ zaak: { inwoner, antwoorden, instemmingPortaal } }: { zaak: Bijstandszaak }) {
  const { leefvorm, inkomensmaand, maandinkomen, vermogen, getoondeGrens } = antwoorden;
  const ONBEKEND = 'staat niet in de aanvraag';
  return (
    <Kaart variant="overzicht" titel="Wat de inwoner opgaf">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Inwoner</dt>
        <dd>{inwoner.naam}</dd>
        <dt>Leeftijd bij de aanvraag</dt>
        <dd>{inwoner.leeftijd === null ? 'onbekend' : `${inwoner.leeftijd} jaar`}</dd>
        <dt>Met wie de inwoner woont</dt>
        <dd>{leefvorm === null ? ONBEKEND : LEEFVORMTEKST[leefvorm]}</dd>
        <dt>{inkomensmaand === null ? 'Inkomen per maand' : `Inkomen in ${maand(inkomensmaand)}`}</dt>
        <dd>{maandinkomen === null ? ONBEKEND : toonBedrag(maandinkomen)}</dd>
        <dt>Vermogen</dt>
        <dd>
          {vermogen !== null
            ? toonBedrag(vermogen)
            : getoondeGrens === null
              ? ONBEKEND
              : `niet meer dan ${toonBedrag(getoondeGrens)}`}
        </dd>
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
        <Documentenlijst documenten={documenten} adres={(document) => bijstandsdocumentAdres(id, document)} />
      )}
    </Kaart>
  );
}
