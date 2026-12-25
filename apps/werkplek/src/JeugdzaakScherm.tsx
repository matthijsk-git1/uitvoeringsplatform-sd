import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { haalJeugdzaak, isVastgesteld, type Jeugdzaak, pakJeugdaanvraagOp } from './bff/jeugd';
import { useFocusNa } from './focus-na';
import { JeugdDossier } from './JeugdDossier';
import { JeugdGezag, JeugdToegang } from './JeugdGezag';
import { JeugdIntrekken } from './JeugdIntrekken';
import { JeugdTaken } from './JeugdTaken';
import { JeugdToewijzing } from './JeugdToewijzing';
import { JeugdWoonplaats } from './JeugdWoonplaats';
import { datum, datumOfOnbekend } from './opmaak';
import './overzicht.css';
import './zaak.css';

// Eén aanvraag voor jeugdhulp, voor de jeugdconsulent bij wie ze ligt (R-041 van jeugd). `GET /api/jeugd/aanvragen/:id`:
// één verzoek, dus één auditregel per keer openen. Openen is geen oppakken. Wie geen toegang heeft, ziet hetzelfde als bij
// een nummer dat niet bestaat; ook een teamleider en een medewerker van de Wmo. Na elke handeling haalt het scherm de
// aanvraag opnieuw op: wat er openstaat en wat het besluit tegenhoudt, leidt de API af. De beoordeling, de documenten en het
// besluit zijn eigen schermen, want elk schrijft bij het openen een eigen auditregel.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; zaak: Jeugdzaak } | { soort: 'niet gevonden' } | { soort: 'fout' };

const STATUS_ID = 'jeugdzaak-bericht';

export function JeugdzaakScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    try {
      const zaak = await haalJeugdzaak(id);
      zetStand(zaak ? { soort: 'gevonden', zaak } : { soort: 'niet gevonden' });
    } catch {
      zetStand({ soort: 'fout' });
    }
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken(aanvraag: Jeugdzaak) {
    if (bezig) return;
    zetBezig(true);
    zetBericht(undefined);
    await naHandeling({ soort: 'info', tekst: await pakJeugdaanvraagOp(aanvraag) });
    zetBezig(false);
  }

  async function naHandeling(nieuw: { soort: 'info' | 'fout'; tekst: string }) {
    zetBericht(nieuw);
    await laad();
    focusNa(STATUS_ID);
  }

  const zaak = stand.soort === 'gevonden' ? stand.zaak : undefined;
  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht zaak">
      <Link href="/jeugd">Terug naar de werkvoorraad</Link>
      <div className="zaak__kop">
        <Schermkop titel="Aanvraag" zaaknummer={zaak?.zaaknummer} />
        {zaak && (
          <dl>
            <dt className="uitvoeringsplatform-verborgen">Stand</dt>
            <dd>
              <DataBadge>{zaak.stand}</DataBadge>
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
        {bericht && <Mededeling soort={bericht.soort}>{bericht.tekst}</Mededeling>}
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
        <div className="zaak__overzicht">
          <div className="zaak__kolom">
            <JeugdTaken zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
            <JeugdToewijzing zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
            <Kaart variant="overzicht" titel="Hulpvraag">
              <Paragraph className="uitvoeringsplatform-vrije-tekst">{zaak.hulpvraag}</Paragraph>
            </Kaart>
            <Kaart variant="overzicht" titel="Kind en aanvrager">
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Kind</dt>
                <dd>{zaak.kind.naam}</dd>
                <dt>Leeftijd</dt>
                <dd>{zaak.kind.leeftijd === null ? 'onbekend' : `${zaak.kind.leeftijd} jaar`}</dd>
                {zaak.kind.wordtTwaalfOp !== null && (
                  <>
                    <dt>Wordt twaalf op</dt>
                    <dd>{datum(zaak.kind.wordtTwaalfOp)}</dd>
                  </>
                )}
                <dt>Aangevraagd door</dt>
                <dd>{zaak.aanvrager.naam}</dd>
                <dt>Berichten via het portaal</dt>
                <dd>{zaak.instemmingPortaal ? 'ja' : 'nee'}</dd>
              </dl>
              <HoeHetBesluitAankomt zaak={zaak} />
            </Kaart>
            <JeugdGezag zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
            <JeugdWoonplaats zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
          </div>
          <div className="zaak__kolom">
            <Kaart variant="overzicht" titel="Aanvraag">
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Voorziening</dt>
                <dd>{zaak.voorziening}</dd>
                <dt>Ontvangen op</dt>
                <dd>{datum(zaak.datumVanOntvangst)}</dd>
                {zaak.intrekking === null && (
                  <>
                    <dt>Besluit uiterlijk</dt>
                    <dd>{datumOfOnbekend(zaak.beslissing.einddatum)}</dd>
                  </>
                )}
                <dt>Stand van het besluit</dt>
                <dd>{zaak.besluit}</dd>
              </dl>
              {zaak.intrekking === null && <p className="uitvoeringsplatform-uitleg">{zaak.beslissing.uitleg}</p>}
            </Kaart>
            <Kaart variant="overzicht" titel="Beoordelen en besluiten">
              <ul className="zaak__links">
                <li>
                  <Link href={`/jeugd/aanvragen/${encodeURIComponent(id)}/beoordeling`}>Beoordeling</Link>
                </li>
                <li>
                  <Link href={`/jeugd/aanvragen/${encodeURIComponent(id)}/documenten`}>Documenten</Link>
                </li>
                <li>
                  <Link href={`/jeugd/aanvragen/${encodeURIComponent(id)}/besluit`}>Besluit</Link>
                </li>
              </ul>
            </Kaart>
            <JeugdIntrekken zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
            <JeugdToegang zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
            <JeugdDossier zaak={zaak} onAfloop={(b) => void naHandeling(b)} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Hoe het besluit de ouder straks bereikt, zodat de consulent het niet pas op het eind hoort (R-039 en R-043 van jeugd). */
function HoeHetBesluitAankomt({ zaak }: { zaak: Jeugdzaak }) {
  if (isVastgesteld(zaak.besluit) || zaak.intrekking !== null) return null;
  return (
    <>
      {!zaak.instemmingPortaal && (
        <p className="uitvoeringsplatform-uitleg">
          De ouder stemde niet in met berichten via het portaal. Het besluit gaat daarom per post: na het vaststellen
          druk je de brief af en leg je vast wanneer hij is verstuurd.
        </p>
      )}
      {zaak.kind.wordtTwaalfOp !== null && (
        <p className="uitvoeringsplatform-uitleg">
          Het kind wordt twaalf op {datum(zaak.kind.wordtTwaalfOp)}. Vanaf die dag ziet de ouder de aanvraag niet meer
          in het portaal{zaak.instemmingPortaal && ', en gaat het besluit per post'}.
        </p>
      )}
    </>
  );
}
