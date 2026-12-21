import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { metPeildatum } from './adres';
import { correctieverzoekAnker } from './anker';
import { BffFout } from './bff/basis';
import { haalMedewerker } from './bff/medewerker';
import { type Bewaring, haalMelding, type Melding, type Taak } from './bff/melding';
import { datum, onderzoek, taaksoort } from './opmaak';
import { pakOpMetMelding } from './oppakken';
import { Termijn } from './Termijn';

// De zaak (W2): één melding met de hulpvraag, de termijnen, of het onderzoek is uitgevoerd en de taken. Eén
// verzoek, `GET /api/meldingen/:id`, dus één auditregel per keer openen; het verslag vraagt dit scherm niet op
// (plan-werkplek-zaak-en-verslag.md). Het scherm rekent niets uit: alles komt uit de API. Niets van andere
// meldingen, ook niet van dezelfde inwoner (R-011).
// Van wie een taak is (V4): de API geeft de eigenaar als intern ID (ADR-0029); de zaak vergelijkt dat met het ID uit
// `GET /api/ik` en toont "van jou" of "van een collega", nooit het ID zelf ([P] in het plan, open punt "Van jou" bij een
// taak). `/api/ik` schrijft geen auditregel, en de zaak vraagt het alleen als er taken zijn.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; melding: Melding } | { soort: 'niet gevonden' } | { soort: 'fout' };

/** Wie je bent volgens de API: het ID, of onbekend als `/api/ik` niet lukte; undefined zolang het niet bekend is. */
type Ik = { id: string } | 'onbekend' | undefined;

/** De API beslist of je de melding mag zien; niet toegewezen is hetzelfde als niet gevonden. */
export function ZaakScherm({
  id,
  peildatum,
  terugNaar = 'de werkvoorraad',
}: {
  id: string;
  peildatum: string | undefined;
  /** Wat op het startscherm staat, waar de link terug heen gaat (`App.tsx`). */
  terugNaar?: string;
}) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [ik, zetIk] = useState<Ik>(undefined);
  /** Of `/api/ik` al is gevraagd: één keer per scherm, ook als de melding opnieuw wordt opgehaald. */
  const ikGevraagd = useRef(false);

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalMelding(id, peildatum);
      zetStand(gevonden ? { soort: 'gevonden', melding: gevonden } : { soort: 'niet gevonden' });
      if (gevonden && gevonden.taken.length > 0 && !ikGevraagd.current) {
        ikGevraagd.current = true;
        zetIk(
          await haalMedewerker().then(
            ({ id: mijnId }) => ({ id: mijnId }),
            () => 'onbekend' as const,
          ),
        );
      }
    } catch (fout) {
      zetStand(fout instanceof BffFout && fout.status === 404 ? { soort: 'niet gevonden' } : { soort: 'fout' });
    }
  }, [id, peildatum]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function oppakken() {
    zetBezig(true);
    zetBericht(await pakOpMetMelding(id));
    await laad();
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        <Link href={metPeildatum('/', peildatum)}>{`Terug naar ${terugNaar}`}</Link>
      </Paragraph>
      <Heading level={1}>Melding {id}</Heading>
      <div role="status">{bericht && <Mededeling soort="info">{bericht}</Mededeling>}</div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze melding is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De melding kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <Zaak melding={stand.melding} peildatum={peildatum} ik={ik} bezig={bezig} onOppakken={() => void oppakken()} />
      )}
      {/* Het verslag (W4): een eigen scherm met een eigen raadpleging; de zaak vraagt het niet op. */}
      {stand.soort === 'gevonden' && (
        <Kaart titel="Verslag">
          <Paragraph>
            <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}/verslag`, peildatum)}>
              Verslag van het onderzoek
            </Link>
          </Paragraph>
        </Kaart>
      )}
      {stand.soort === 'gevonden' && <NaarDeDocumenten id={id} peildatum={peildatum} />}
      {/* De aanvraag en het besluit (W6): een eigen scherm met een eigen raadpleging en een eigen doel. */}
      {stand.soort === 'gevonden' && (
        <Kaart titel="Aanvraag en besluit">
          <Paragraph>
            <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}/besluit`, peildatum)}>
              Naar de aanvraag en het besluit bij melding {id}
            </Link>
          </Paragraph>
        </Kaart>
      )}
    </>
  );
}

// R-034 van archief (ADR-0040): de categorie uit het selectiebesluit, de grondslag, de laatste wijziging en de
// vroegste dag van vernietigen, zoals de API ze afleidt; het scherm rekent niets uit. Zonder categorie (een melding
// die nog loopt) is er geen dag: het systeem verzint geen termijn. Geen eigen verzoek en geen eigen raadpleging.
function Bewaren({ bewaring }: { bewaring: Bewaring | null }) {
  return (
    <Kaart titel="Bewaren en vernietigen">
      {bewaring === null ? (
        <Paragraph>
          Geen categorie: deze zaak heeft nog geen bewaartermijn en geen vroegste dag van vernietigen. Een zaak krijgt
          een categorie als ze is afgehandeld.
        </Paragraph>
      ) : (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Categorie</dt>
          <dd>{`${bewaring.categorie.nummer} ${bewaring.categorie.omschrijving}`}</dd>
          <dt>Grondslag</dt>
          <dd>{bewaring.grondslag}</dd>
          <dt>Laatste wijziging</dt>
          <dd>{datum(bewaring.laatsteWijziging)}</dd>
          <dt>Vroegste dag van vernietigen</dt>
          <dd>{datum(bewaring.vroegsteDagVanVernietigen)}</dd>
        </dl>
      )}
    </Kaart>
  );
}

function Zaak({
  melding: m,
  peildatum,
  ik,
  bezig,
  onOppakken,
}: {
  melding: Melding;
  peildatum: string | undefined;
  ik: Ik;
  bezig: boolean;
  onOppakken: () => void;
}) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Status</dt>
        <dd>{m.status}</dd>
      </dl>
      {m.status === 'nieuw' && (
        <Paragraph>
          <Button purpose="primary" aria-label={`Oppakken melding ${m.id}`} disabled={bezig} onClick={onOppakken}>
            Oppakken
          </Button>
        </Paragraph>
      )}

      <Kaart titel="Hulpvraag">
        {m.hulpvraag === null ? (
          <Paragraph>Geen hulpvraag vastgelegd.</Paragraph>
        ) : (
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{m.hulpvraag}</Paragraph>
        )}
      </Kaart>

      <Kaart titel="Termijnen">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Meldingsdatum</dt>
          <dd>{datum(m.meldingsdatum)}</dd>
          <dt>Einde onderzoek</dt>
          <dd>{m.eindeOnderzoekstermijn ? datum(m.eindeOnderzoekstermijn) : 'onbekend'}</dd>
          {m.termijn === 'beslistermijn' && (
            <>
              <dt>Einde beslistermijn</dt>
              <dd>{m.einddatum ? datum(m.einddatum) : 'onbekend'}</dd>
            </>
          )}
          <dt>Termijn</dt>
          <dd>
            <Termijn melding={m} />
          </dd>
          <dt>Onderzoek uitgevoerd</dt>
          <dd>{onderzoek(m.onderzoek)}</dd>
        </dl>
      </Kaart>

      <Bewaren bewaring={m.bewaring} />

      <Kaart titel="Taken">
        {m.taken.length === 0 ? (
          <Paragraph>Er zijn geen taken bij deze melding.</Paragraph>
        ) : ik === undefined ? (
          <Paragraph>Bezig met laden…</Paragraph>
        ) : (
          <Tabel
            bijschrift={`Taken bij melding ${m.id}`}
            bijschriftVerborgen
            kolommen={[{ kop: 'Taak' }, { kop: 'Status' }, { kop: 'Van wie' }]}
            rijen={m.taken.map((t) => ({
              sleutel: t.id,
              cellen: [taakMetLink(m.id, t, peildatum), t.status, vanWie(t.eigenaar, ik)],
            }))}
          />
        )}
      </Kaart>
    </>
  );
}

/**
 * De soort van de taak; bij een correctieverzoek een link naar dat verzoek op het verslagscherm (V4), ook als de taak
 * is afgehandeld: daar staat dan hoe.
 */
function taakMetLink(melding: string, taak: Taak, peildatum: string | undefined): ReactNode {
  if (taak.soort !== 'correctieverzoek' || taak.correctieverzoek === null) return taaksoort[taak.soort];
  const adres = metPeildatum(`/meldingen/${encodeURIComponent(melding)}/verslag`, peildatum);
  return <Link href={`${adres}#${correctieverzoekAnker(taak.correctieverzoek)}`}>{taaksoort[taak.soort]}</Link>;
}

/** Van wie de taak is, in woorden; nooit het ID. */
function vanWie(eigenaar: string | null, ik: Exclude<Ik, undefined>): string {
  if (eigenaar === null) return 'van niemand';
  if (ik === 'onbekend') return 'onbekend';
  return eigenaar === ik.id ? 'van jou' : 'van een collega';
}

/**
 * De documenten (W5) op een eigen scherm: de lijst schrijft een auditregel per document, dus de zaak vraagt haar
 * niet op (plan-werkplek-documenten.md).
 */
function NaarDeDocumenten({ id, peildatum }: { id: string; peildatum: string | undefined }) {
  return (
    <Kaart titel="Documenten">
      <Paragraph>
        <Link href={metPeildatum(`/meldingen/${encodeURIComponent(id)}/documenten`, peildatum)}>
          Naar de documenten bij melding {id}
        </Link>
      </Paragraph>
    </Kaart>
  );
}
