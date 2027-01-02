import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import {
  eindigdeZonderBesluit,
  haalJeugdzaak,
  jeugdaanvraagscherm,
  type Jeugdzaak,
  pakJeugdaanvraagOp,
  wachtOpBesluit,
} from './bff/jeugd';
import { useFocusNa } from './focus-na';
import { JeugdDossier } from './JeugdDossier';
import { JeugdGezag, JeugdToegang } from './JeugdGezag';
import type { Handelprops } from './Jeugdhandeling';
import { Ingetrokken } from './JeugdIntrekken';
import { inHetBlok, JeugdEerstNodig } from './JeugdEerstNodig';
import { BrievenNaVerwijzing, GezagNaVerwijzing, uiterlijkKop, Verwijzingskaart } from './JeugdVerwijzing';
import { JeugdMinderVaak } from './JeugdMinderVaak';
import { JeugdToewijzing } from './JeugdToewijzing';
import { JeugdWoonplaats, Woonplaatsgegevens } from './JeugdWoonplaats';
import { datum, tijdstip, uitersteBeslisdatum } from './opmaak';
import { JeugdZaakkop } from './Zaakkop';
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
  const afloop: Handelprops['onAfloop'] = (nieuw) => void naHandeling(nieuw);
  return (
    <div className="zaak">
      <Link href="/jeugd">Terug naar de werkvoorraad</Link>
      <JeugdZaakkop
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
      </JeugdZaakkop>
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
        <>
          <Zaakeinde zaak={zaak} />
          <JeugdEerstNodig zaak={zaak} onAfloop={afloop} />
          <div className="zaak__overzicht">
            <div className="zaak__kolom">
              {zaak.verwijzing ? (
                <Verwijzingskaart variant="overzicht" verwijzing={zaak.verwijzing} />
              ) : (
                <Kaart variant="overzicht" titel="Hulpvraag">
                  <Paragraph className="uitvoeringsplatform-vrije-tekst">{zaak.hulpvraag}</Paragraph>
                </Kaart>
              )}
              <JeugdToewijzing zaak={zaak} onAfloop={afloop} />
              {zaak.verwijzing ? (
                <>
                  <GezagNaVerwijzing
                    zaak={zaak}
                    verwijzing={zaak.verwijzing}
                    onAfloop={afloop}
                    knopStaatBoven={zaak.verwijzing.gezagHoudtTegen !== null}
                  />
                  {/* Vastleggen gaat hier met de toets van de verwijzing (R-113). */}
                  {zaak.woonplaats.vastgelegd !== null && (
                    <Kaart variant="overzicht" titel="Woonplaats van het kind">
                      <Woonplaatsgegevens woonplaats={{ ...zaak.woonplaats, houdtTegen: null }} />
                    </Kaart>
                  )}
                </>
              ) : (
                <>
                  <JeugdGezag zaak={zaak} onAfloop={afloop} knopStaatBoven={inHetBlok(zaak).andereOuder} />
                  <JeugdWoonplaats zaak={zaak} onAfloop={afloop} knopStaatBoven={inHetBlok(zaak).woonplaats} />
                </>
              )}
            </div>
            <div className="zaak__kolom">
              <Kaart variant="overzicht" titel="Aanvraag">
                <dl className="uitvoeringsplatform-gegevens">
                  <dt>Voorziening</dt>
                  <dd>{zaak.voorziening}</dd>
                  <dt>Ontvangen op</dt>
                  <dd>{datum(zaak.datumVanOntvangst)}</dd>
                  {!eindigdeZonderBesluit(zaak.besluit) && (
                    <>
                      <dt>{uiterlijkKop(zaak.verwijzing !== null)}</dt>
                      <dd>{uitersteBeslisdatum(zaak.beslissing)}</dd>
                    </>
                  )}
                  <dt>Stand van het besluit</dt>
                  <dd>{zaak.besluit}</dd>
                  {zaak.dossier.geslotenOp === null && zaak.dossier.bezwaarTot !== null && (
                    <>
                      <dt>Bezwaar kan tot en met</dt>
                      <dd>{datum(zaak.dossier.bezwaarTot)}</dd>
                    </>
                  )}
                  {zaak.verwijzing === null && (
                    <>
                      <dt>Berichten via het portaal</dt>
                      <dd>{zaak.instemmingPortaal ? 'ja' : 'nee'}</dd>
                    </>
                  )}
                </dl>
                {!eindigdeZonderBesluit(zaak.besluit) && (
                  <p className="uitvoeringsplatform-uitleg">{zaak.beslissing.uitleg}</p>
                )}
                <BesluitPerPost zaak={zaak} />
              </Kaart>
              {zaak.intrekking !== null && <Ingetrokken aanvraag={zaak.id} intrekking={zaak.intrekking} />}
              {zaak.verwijzing === null && <JeugdToegang zaak={zaak} onAfloop={afloop} />}
              <JeugdDossier zaak={zaak} />
              <JeugdMinderVaak zaak={zaak} onAfloop={afloop} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** De gemeente stuurde de aanvraag door of sloot de zaak (R-095 en R-096 van jeugd). Waarom, staat op het scherm daarvan. */
function Zaakeinde({ zaak: { id, besluit, dossier } }: { zaak: Jeugdzaak }) {
  if ((besluit !== 'doorgestuurd' && besluit !== 'gesloten') || dossier.geslotenOp === null) return null;
  return (
    <Mededeling soort="info">
      {besluit === 'gesloten'
        ? `Deze zaak is gesloten op ${tijdstip(dossier.geslotenOp)}, zonder besluit. `
        : `Deze aanvraag is doorgestuurd. Dat is vastgelegd op ${tijdstip(dossier.geslotenOp)}. `}
      <Link href={`${jeugdaanvraagscherm(id)}/einde`}>
        {besluit === 'gesloten' ? 'Bekijk waarom, of open de zaak weer' : 'Bekijk waarheen en waarom'}
      </Link>
    </Mededeling>
  );
}

/** Dat het besluit straks per post gaat, zodat de consulent het niet pas op het eind hoort (R-043 van jeugd). */
function BesluitPerPost({ zaak }: { zaak: Jeugdzaak }) {
  if (zaak.instemmingPortaal || !wachtOpBesluit(zaak)) return null;
  if (zaak.verwijzing !== null) return zaak.verwijzing.buitenDezeRonde === null ? <BrievenNaVerwijzing /> : null;
  return (
    <p className="uitvoeringsplatform-uitleg">
      De ouder stemde niet in met berichten via het portaal. Het besluit gaat daarom per post: na het vaststellen druk
      je de brief af en leg je vast wanneer hij is verstuurd.
    </p>
  );
}
