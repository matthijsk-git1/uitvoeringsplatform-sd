import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { useEffect, useState } from 'react';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { AlsnogInstemmen, Ingestemd } from './AlsnogInstemmen';
import { BestandVersturen } from './BestandVersturen';
import {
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
            {stand.zaak.einde === null && (
              <>
                <dt>Onderzoek uiterlijk klaar op</dt>
                <dd>{datumOfOnbekend(stand.zaak.onderzoekstermijn.einddatum)}</dd>
              </>
            )}
          </dl>
          {stand.zaak.einde === null ? (
            <Paragraph>{stand.zaak.onderzoekstermijn.uitleg}</Paragraph>
          ) : (
            <Einde einde={stand.zaak.einde} />
          )}
          <Kaart titel="Uw hulpvraag">
            <Paragraph className="uitvoeringsplatform-vrije-tekst">
              {stand.zaak.hulpvraag ?? 'Geen hulpvraag.'}
            </Paragraph>
          </Kaart>
          <Aanvraag id={stand.zaak.id} mogelijk={stand.zaak.aanvragenMogelijk.mogelijk} einde={stand.zaak.einde} />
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
          <PersoonlijkPlan id={stand.zaak.id} plan={stand.zaak.persoonlijkPlan} open={stand.zaak.einde === null} />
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

// R-091 en R-092 van wmo-aanvraag: er komt geen besluit. Waarheen of waarom staat in de bevestiging, niet hier.
function Einde({ einde }: { einde: NonNullable<EigenZaak['einde']> }) {
  return (
    <Mededeling soort="info">
      {einde.soort === 'doorgestuurd'
        ? `De gemeente heeft deze zaak op ${datum(einde.op)} doorgestuurd en behandelt haar niet verder.`
        : `De gemeente heeft deze zaak op ${datum(einde.op)} gesloten.`}{' '}
      U krijgt er geen besluit over. Waarom, leest u in de bevestiging: bij uw <Link href="/berichten">berichten</Link>{' '}
      of in de brief die u kreeg.
    </Mededeling>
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
function Aanvraag({ id, mogelijk, einde }: { id: string; mogelijk: boolean; einde: EigenZaak['einde'] }) {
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
          {aanvraag.besluit === null && aanvraag.intrekking === null && einde === null && (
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
          {einde?.soort === 'doorgestuurd'
            ? 'U kunt hier geen aanvraag meer doen.'
            : mogelijk
              ? `U kunt nu een aanvraag doen (Wmo 2015, art. 2.3.2 lid 9).${einde === null ? '' : ' De gemeente opent uw zaak dan weer.'}`
              : einde === null
                ? 'U kunt een aanvraag doen zodra het onderzoek klaar is.'
                : 'Wilt u toch verder? Neem dan contact op met de gemeente.'}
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

// R-020: de inwoner dient een persoonlijk plan in, ook na de wettelijke plangelegenheid (R-VB3). Is de zaak doorgestuurd of gesloten, dan loopt
// er geen onderzoek waar een plan bij hoort; wat er al lag, blijft staan.
function PersoonlijkPlan({ id, plan, open }: { id: string; plan: EigenZaak['persoonlijkPlan']; open: boolean }) {
  const [ontvangen, zetOntvangen] = useState<readonly string[]>(plan.ontvangen);

  if (!open && ontvangen.length === 0) return null;
  return (
    <Kaart titel="Persoonlijk plan">
      {!open ? null : plan.totEnMet === null ? (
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
      {open && (
        <BestandVersturen
          id="plan"
          label="Kies uw plan"
          knop="Plan versturen"
          wat="plan"
          waar="Uw melding"
          gelukt="Uw persoonlijk plan is verstuurd."
          verstuur={async (bestand, inzending) => {
            const op = await dienPlanIn(id, bestand, inzending);
            zetOntvangen((eerder) => [...eerder, op]);
          }}
        />
      )}
    </Kaart>
  );
}
