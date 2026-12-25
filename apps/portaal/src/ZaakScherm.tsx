import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@nl-design-system-candidate/button-react';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { AlsnogInstemmen, Ingestemd } from './AlsnogInstemmen';
import {
  BffFout,
  bezetTekst,
  dienPlanIn,
  documentUrl,
  type EigenAanvraag,
  type EigenDocument,
  type EigenZaak,
  haalEigenAanvraag,
  haalEigenDocumenten,
  haalEigenZaak,
  stemInVoorWmo,
} from './bff';
import { GedeeldeDocumenten } from './GedeeldeDocumenten';
import { datum, datumOfOnbekend, dagVan } from './opmaak';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';
import { Schermkop } from './Schermkop';

// Eén eigen melding (P3): alleen voor de cliënt; anders zegt de API 404 en schrijft een auditregel
// (R-007). Het portaal maakt geen onderscheid tussen "bestaat niet" en "niet van u".

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; zaak: EigenZaak } | { soort: 'niet gevonden' } | { soort: 'fout' };

export function ZaakScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalEigenZaak(id).then(
      (zaak) => zetStand(zaak ? { soort: 'gevonden', zaak } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);

  return (
    <>
      <Paragraph>
        <Link href="/">Terug naar mijn zaken</Link>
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
          De melding kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <Schermkop titel={`Melding van ${datum(stand.zaak.meldingsdatum)}`} zaaknummer={stand.zaak.zaaknummer} />
          <dl className="uitvoeringsplatform-gegevens">
            <dt>Zaaknummer</dt>
            <dd>{stand.zaak.zaaknummer}</dd>
            <dt>Status</dt>
            <dd>{stand.zaak.status}</dd>
            <dt>Onderzoek uiterlijk klaar op</dt>
            <dd>{datumOfOnbekend(stand.zaak.onderzoekstermijn.einddatum)}</dd>
          </dl>
          <Paragraph>{stand.zaak.onderzoekstermijn.uitleg}</Paragraph>
          <Kaart titel="Uw hulpvraag">
            <Paragraph className="uitvoeringsplatform-vrije-tekst">
              {stand.zaak.hulpvraag ?? 'Geen hulpvraag.'}
            </Paragraph>
          </Kaart>
          <Aanvraag id={stand.zaak.id} mogelijk={stand.zaak.aanvragenMogelijk.mogelijk} />
          <Kaart titel="Verslag">
            {stand.zaak.verslagVerstrekt ? (
              <Paragraph>
                <Link href={`/meldingen/${encodeURIComponent(stand.zaak.id)}/verslag`}>
                  Bekijk het verslag van het onderzoek
                </Link>
              </Paragraph>
            ) : (
              <Paragraph>Er is nog geen verslag.</Paragraph>
            )}
          </Kaart>
          <PersoonlijkPlan id={stand.zaak.id} plan={stand.zaak.persoonlijkPlan} />
          <GedeeldeDocumenten
            zaak={stand.zaak.id}
            haal={haalEigenDocumenten}
            naam={naamVanDocument}
            adres={documentUrl}
          />
          <Bewaren bewaartermijn={stand.zaak.bewaartermijn} />
        </>
      )}
    </>
  );
}

// R-034 van archief, ST8 (AVG art. 15 lid 1 onder d): hoe lang de gemeente de gegevens van deze zaak bewaart, vanaf
// wanneer en op grond waarvan. Een vaste zin met het criterium, zonder datum; het aantal jaren en de grondslag komen
// uit de API. Zolang de zaak geen categorie heeft (ze loopt nog), staat er geen zin: het portaal verzint geen termijn.
// [P] De tekst is een voorstel; Matthijs stelt hem vast.
function Bewaren({ bewaartermijn }: { bewaartermijn: EigenZaak['bewaartermijn'] }) {
  if (bewaartermijn === null) return null;
  return (
    <Kaart titel="Hoe lang bewaart de gemeente uw gegevens?">
      <Paragraph>
        {`De gemeente bewaart de gegevens van deze melding ${bewaartermijn.jaren} jaar. Die tijd telt vanaf de laatste keer dat er iets aan is veranderd. Dat staat in de wet: ${bewaartermijn.grondslag}.`}
      </Paragraph>
    </Kaart>
  );
}

// R-025, R-030: de aanvraag bij deze melding. Het blok haalt de aanvraag op: is ze er, dan wat is aangevraagd, de
// uiterste beslisdatum en, na het bekendmaken, de verwijzing naar het besluit bij de berichten. Is ze ingetrokken (R-048),
// dan staat dat er in plaats van de beslisdatum. Pas als vaststaat dat er geen aanvraag is, zegt het of aanvragen nu kan
// (R-016, uit "mijn zaak"), met de link om haar te doen (LES-0030).
function Aanvraag({ id, mogelijk }: { id: string; mogelijk: boolean }) {
  const [aanvraag, zetAanvraag] = useState<EigenAanvraag['aanvraag'] | 'laden' | 'fout'>('laden');
  const [instemmen, zetInstemmen] = useState<'kan' | 'gedaan' | null>(null);

  useEffect(() => {
    haalEigenAanvraag(id).then(
      (antwoord) => {
        zetAanvraag(antwoord ? antwoord.aanvraag : 'fout');
        zetInstemmen(antwoord?.kanNogInstemmen ? 'kan' : null);
      },
      () => zetAanvraag('fout'),
    );
  }, [id]);

  if (aanvraag !== null && typeof aanvraag === 'object') {
    return (
      <>
        <Kaart titel="Aanvraag">
          <Paragraph>
            U heeft op {datum(aanvraag.aanvraagdatum)} {aanvraag.voorziening.naam} aangevraagd.
          </Paragraph>
          {aanvraag.besluit === null && aanvraag.intrekking === null && (
            <Paragraph>{aanvraag.beslistermijn.uitleg}</Paragraph>
          )}
          {aanvraag.intrekking && (
            <Paragraph>
              U heeft deze aanvraag op {datum(aanvraag.intrekking.ingetrokkenOp)} ingetrokken. U krijgt er geen besluit
              over.{' '}
              {aanvraag.intrekking.kanaal === 'portaal' ? (
                <Link href="/berichten">Lees de bevestiging bij uw berichten</Link>
              ) : (
                'De gemeente stuurt u hierover een brief.'
              )}
            </Paragraph>
          )}
          {aanvraag.besluit?.kanaal === 'post' && (
            <Paragraph>
              De gemeente heeft op {datum(aanvraag.besluit.dagtekening)} een besluit genomen op uw aanvraag. Het besluit
              is op {datum(aanvraag.besluit.bekendgemaaktOp)} per post naar u verstuurd. In de brief staat ook hoe u
              bezwaar kunt maken.
            </Paragraph>
          )}
          {aanvraag.besluit?.kanaal === 'portaal' && (
            <Paragraph>
              De gemeente heeft op {datum(aanvraag.besluit.bekendgemaaktOp)} een besluit genomen op uw aanvraag.{' '}
              <Link href="/berichten">Lees het besluit bij uw berichten</Link>
            </Paragraph>
          )}
          {instemmen === 'gedaan' && <Ingestemd />}
        </Kaart>
        {instemmen === 'kan' && (
          <AlsnogInstemmen
            gevolg="Dit geldt voor alle berichten over uw meldingen en aanvragen bij de Wmo."
            stemIn={() => stemInVoorWmo(id)}
            naAfloop={() => zetInstemmen('gedaan')}
          />
        )}
      </>
    );
  }
  return (
    <Kaart titel="Aanvraag">
      {aanvraag === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {aanvraag === null && (
        <Paragraph>
          {mogelijk
            ? 'U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).'
            : 'U kunt een aanvraag doen zodra het onderzoek klaar is.'}
        </Paragraph>
      )}
      {aanvraag === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Of u al een aanvraag heeft gedaan, kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {mogelijk && aanvraag === null && (
        <Paragraph>
          <Link href={`/meldingen/${encodeURIComponent(id)}/aanvragen`}>Aanvraag doen</Link>
        </Paragraph>
      )}
    </Kaart>
  );
}

const SOORT: Record<EigenDocument['soort'], string> = {
  'medisch advies': 'Medisch advies',
  offerte: 'Offerte',
  'persoonlijk plan': 'Persoonlijk plan',
  overig: 'Document',
};
const naamVanDocument = (d: EigenDocument) => `${SOORT[d.soort]}: ${d.onderwerp}`;

// R-020: de inwoner dient een persoonlijk plan in, ook na de wettelijke plangelegenheid (R-VB3). Alleen PDF,
// JPEG of PNG tot 5 MB; het portaal toetst de grootte vooraf, de API toetst het type aan de inhoud.
const MAX_PLAN_BYTES = 5 * 1024 * 1024;

function PersoonlijkPlan({ id, plan }: { id: string; plan: EigenZaak['persoonlijkPlan'] }) {
  const [ontvangen, zetOntvangen] = useState<readonly string[]>(plan.ontvangen);
  const [melding, zetMelding] = useState<
    'verstuurd' | 'kies' | 'bestand' | 'al ontvangen' | 'fout' | { bezet: string } | null
  >(null);
  const [inzending, vernieuwInzending] = useInzending();
  const { bezig, verzend } = useVerzending();
  const veld = useRef<HTMLInputElement>(null);

  async function versturen() {
    const bestand = veld.current?.files?.[0];
    if (bestand === undefined) {
      zetMelding('kies');
      veld.current?.focus();
      return;
    }
    if (bestand.size > MAX_PLAN_BYTES) {
      zetMelding('bestand');
      veld.current?.focus();
      return;
    }
    await verzend(async () => {
      try {
        const op = await dienPlanIn(id, bestand, inzending);
        vernieuwInzending();
        zetOntvangen([...ontvangen, op]);
        zetMelding('verstuurd');
        if (veld.current) veld.current.value = '';
      } catch (fout) {
        if (fout instanceof BffFout && fout.status === 409) {
          // De eerste poging kwam aan, en daarna koos de inwoner een ander bestand: een nieuwe sleutel, zodat nog een keer dit verstuurt.
          vernieuwInzending();
          zetMelding('al ontvangen');
          return;
        }
        const bezet = bezetTekst(fout, 'Uw plan is niet verstuurd');
        if (bezet !== null) zetMelding({ bezet });
        else zetMelding(fout instanceof BffFout && (fout.status === 422 || fout.status === 413) ? 'bestand' : 'fout');
      }
    });
  }

  const veldfout =
    melding === 'kies'
      ? 'Kies eerst een bestand.'
      : melding === 'bestand'
        ? 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'
        : null;

  return (
    <Kaart titel="Persoonlijk plan">
      {plan.totEnMet === null ? (
        <Paragraph>
          U kunt een persoonlijk plan indienen: wat u zelf nodig vindt. We nemen uw plan altijd aan en betrekken het bij
          het onderzoek.
        </Paragraph>
      ) : (
        <Paragraph>
          U kunt een persoonlijk plan indienen: wat u zelf nodig vindt. Wettelijk kan dat in elk geval tot en met{' '}
          {datum(plan.totEnMet)}; ook daarna nemen we uw plan aan en betrekken we het bij het onderzoek.
        </Paragraph>
      )}
      {ontvangen.length > 0 && (
        <ul className="uitvoeringsplatform-linklijst">
          {ontvangen.map((op) => (
            <li key={op}>Uw persoonlijk plan is ontvangen op {dagVan(op)}.</li>
          ))}
        </ul>
      )}
      <Veld
        id="plan"
        label="Kies uw plan"
        uitleg="PDF, JPEG of PNG, hoogstens 5 MB. Proof of concept: gebruik alleen verzonnen gegevens."
        fout={veldfout}
      >
        {(koppeling) => (
          <input ref={veld} type="file" accept="application/pdf,image/jpeg,image/png" disabled={bezig} {...koppeling} />
        )}
      </Veld>
      {melding === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw plan kon niet worden verstuurd. Probeer het opnieuw.
        </Mededeling>
      )}
      {melding === 'al ontvangen' && (
        <Mededeling soort="fout" rol="alert">
          Uw vorige plan was al ontvangen. Dit bestand is nog niet verstuurd. Wilt u dit ook versturen? Kies dan nog een
          keer &quot;Plan versturen&quot;.
        </Mededeling>
      )}
      {typeof melding === 'object' && melding !== null && (
        <Mededeling soort="fout" rol="alert">
          {melding.bezet}
        </Mededeling>
      )}
      {melding === 'verstuurd' && (
        <Mededeling soort="info" rol="status">
          Uw persoonlijk plan is verstuurd.
        </Mededeling>
      )}
      <Button purpose="secondary" disabled={bezig} onClick={() => void versturen()}>
        Plan versturen
      </Button>
    </Kaart>
  );
}
