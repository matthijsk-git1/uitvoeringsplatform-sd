import { Button } from '@nl-design-system-candidate/button-react';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useRef, useState } from 'react';
import {
  BffFout,
  bezetTekst,
  type CorrectieInHetVerslag,
  type EigenVerslag,
  haalEigenVerslag,
  isVerslagVeranderd,
  type Reactie,
  reageer,
  vraagCorrectie,
} from './bff';
import { CORRECTIESTATUS } from './CorrectieScherm';
import { dagVan } from './opmaak';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';

// Het verslag van het onderzoek (R-014, ADR-0028; GC-065): alleen voor de cliënt en alleen een verstrekte
// versie. De zeven onderwerpen van de wet staan er met hun letter en de wettekst als uitleg. Geen verslag,
// of niet van u: de API zegt 404 en schrijft een auditregel; het portaal maakt daar geen onderscheid in.

type Stand =
  { soort: 'laden' } | { soort: 'gevonden'; verslag: EigenVerslag } | { soort: 'niet gevonden' } | { soort: 'fout' };

/** Wat er niet is verstuurd omdat de gemeente het verslag intussen aanpaste (409, GC-209). */
type Wat = 'reactie' | 'correctieverzoek';

export function VerslagScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [veranderd, zetVeranderd] = useState<{ wat: Wat; getoond: boolean } | null>(null);
  const kop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    haalEigenVerslag(id).then(
      (verslag) => zetStand(verslag ? { soort: 'gevonden', verslag } : { soort: 'niet gevonden' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, [id]);
  useEffect(() => {
    if (stand.soort !== 'laden') kop.current?.focus();
  }, [stand.soort]);

  /** Toont de nieuwe versie. Lukt dat niet, dan blijft staan wat er stond, met de invoer. */
  async function toonNieuweVersie(wat: Wat) {
    const verslag = await haalEigenVerslag(id).catch(() => undefined);
    if (verslag) zetStand({ soort: 'gevonden', verslag });
    zetVeranderd({ wat, getoond: verslag !== undefined });
    kop.current?.focus();
  }

  return (
    <>
      <Paragraph>
        <Link href={`/meldingen/${encodeURIComponent(id)}`}>Terug naar de melding</Link>
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <div ref={kop} tabIndex={-1}>
          <Heading level={1}>Verslag niet gevonden</Heading>
          <Mededeling soort="fout" rol="alert">
            Er is nog geen verslag dat u kunt bekijken.
          </Mededeling>
        </div>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het verslag kon niet worden opgehaald. Probeer het later opnieuw.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <>
          <div ref={kop} tabIndex={-1}>
            <Heading level={1}>Verslag van het onderzoek</Heading>
          </div>
          {veranderd && (
            <Mededeling soort="fout" rol="alert">
              De gemeente heeft het verslag intussen aangepast.{' '}
              {veranderd.getoond && `Hieronder staat versie ${stand.verslag.versie}. `}
              Uw {veranderd.wat} is niet verstuurd.{' '}
              {veranderd.getoond ? 'Lees eerst de nieuwe versie.' : 'Vernieuw de pagina om de nieuwe versie te lezen.'}
            </Mededeling>
          )}
          <dl className="uitvoeringsplatform-gegevens">
            {/* Na een correctie komt er een nieuwe versie (R-017); zo ziet de inwoner dat er iets is veranderd. */}
            <dt>Versie</dt>
            <dd>{stand.verslag.versie}</dd>
            <dt>Met u gedeeld op</dt>
            <dd>{dagVan(stand.verslag.verstrektOp)}</dd>
          </dl>
          <Paragraph>
            De gemeente onderzocht samen met u welke ondersteuning nodig is. Hieronder staan de uitkomsten, per
            onderwerp dat de wet noemt (Wmo 2015, art. 2.3.2 lid 4).
          </Paragraph>
          {stand.verslag.onderwerpen.map((o) => (
            <Kaart key={o.letter} titel={`Onderwerp ${o.letter}`}>
              <Paragraph className="uitvoeringsplatform-veld__uitleg">Het college onderzoekt {o.wettekst}</Paragraph>
              {o.stand === 'ingevuld' && <Paragraph className="uitvoeringsplatform-vrije-tekst">{o.inhoud}</Paragraph>}
              {o.stand === 'niet van toepassing' && (
                <Paragraph>Niet van toepassing: {o.nietVanToepassingReden}</Paragraph>
              )}
            </Kaart>
          ))}
          {/* Bij een nieuwe versie begint de reactie leeg: de antwoorden gingen over de vorige. Een correctietekst blijft staan. */}
          <ReactieFormulier
            key={stand.verslag.versie}
            id={id}
            versie={stand.verslag.versie}
            huidige={stand.verslag.reactie}
            onVerstuurd={() => zetVeranderd(null)}
            onVeranderd={() => toonNieuweVersie('reactie')}
          />
          <Correcties
            id={id}
            versie={stand.verslag.versie}
            eerdere={stand.verslag.correctieverzoeken}
            onVerstuurd={() => zetVeranderd(null)}
            onVeranderd={() => toonNieuweVersie('correctieverzoek')}
          />
        </>
      )}
    </>
  );
}

// R-015: drie losse vragen, geen handtekening. Alleen "klopt het verslag?" is verplicht; wie de andere
// open laat, heeft ze "niet opgegeven". Een nieuwe reactie vervangt de vorige niet; de laatste telt.
const VRAGEN = [
  { naam: 'verslag', vraag: 'Klopt het verslag?', antwoorden: ['klopt', 'klopt niet'] },
  { naam: 'oplossing', vraag: 'Bent u het eens met de oplossing?', antwoorden: ['eens', 'niet eens'] },
  { naam: 'aanvraag', vraag: 'Wilt u een aanvraag doen?', antwoorden: ['wil aanvragen', 'ziet af'] },
] as const;

const TEKST: Record<string, string> = {
  klopt: 'Ja, het verslag klopt',
  'klopt niet': 'Nee, het verslag klopt niet',
  eens: 'Ja, ik ben het eens',
  'niet eens': 'Nee, ik ben het niet eens',
  'wil aanvragen': 'Ja, ik wil een aanvraag doen',
  'ziet af': 'Nee, ik doe geen aanvraag',
  'niet opgegeven': 'Niet opgegeven',
};

interface Verzending {
  id: string;
  /** De versie die de inwoner leest; de API weigert als er een nieuwere is. */
  versie: number;
  onVerstuurd: () => void;
  onVeranderd: () => Promise<void>;
}

function ReactieFormulier({ id, versie, huidige, onVerstuurd, onVeranderd }: Verzending & { huidige: Reactie | null }) {
  const [laatste, zetLaatste] = useState<Reactie | null>(huidige);
  const { bezig, verzend } = useVerzending();
  const [antwoorden, zetAntwoorden] = useState<Record<string, string>>({});
  const [melding, zetMelding] = useState<'opgeslagen' | 'kies' | 'fout' | { bezet: string } | null>(null);

  async function versturen() {
    const { verslag } = antwoorden;
    if (verslag === undefined) {
      zetMelding('kies');
      return;
    }
    await verzend(async () => {
      try {
        zetLaatste(await reageer(id, versie, { ...antwoorden, verslag }));
        zetMelding('opgeslagen');
        onVerstuurd();
      } catch (fout) {
        if (isVerslagVeranderd(fout)) {
          zetMelding(null);
          return onVeranderd();
        }
        const bezet = bezetTekst(fout, 'Uw reactie is niet opgeslagen');
        zetMelding(bezet === null ? 'fout' : { bezet });
      }
    });
  }

  return (
    <Kaart titel="Uw reactie">
      {laatste && (
        <Paragraph>
          Uw laatste reactie: {TEKST[laatste.verslag]}; {TEKST[laatste.oplossing]?.toLowerCase()};{' '}
          {TEKST[laatste.aanvraag]?.toLowerCase()}.
        </Paragraph>
      )}
      {VRAGEN.map((v) => (
        <Keuzegroep
          key={v.naam}
          id={`reactie-${v.naam}`}
          legenda={v.vraag}
          opties={v.antwoorden.map((a) => ({ waarde: a, label: TEKST[a] }))}
          gekozen={antwoorden[v.naam]}
          onKies={(a) => zetAntwoorden({ ...antwoorden, [v.naam]: a })}
        />
      ))}
      {melding === 'kies' && (
        <Mededeling soort="fout" rol="alert">
          Geef aan of het verslag klopt.
        </Mededeling>
      )}
      {melding === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw reactie kon niet worden opgeslagen. Probeer het opnieuw.
        </Mededeling>
      )}
      {typeof melding === 'object' && melding !== null && (
        <Mededeling soort="fout" rol="alert">
          {melding.bezet}
        </Mededeling>
      )}
      {melding === 'opgeslagen' && (
        <Mededeling soort="info" rol="status">
          Uw reactie is opgeslagen.
        </Mededeling>
      )}
      <Button purpose="primary" disabled={bezig} onClick={() => void versturen()}>
        Reactie versturen
      </Button>
    </Kaart>
  );
}

// R-017: klopt er iets niet, dan vraagt de inwoner een correctie in eigen woorden. Het verslag verandert
// niet vanzelf; de consulent past het aan of legt uit waarom niet. Per verzoek een eigen scherm met de
// uitleg (GC-061).
function Correcties({
  id,
  versie,
  eerdere,
  onVerstuurd,
  onVeranderd,
}: Verzending & { eerdere: readonly CorrectieInHetVerslag[] }) {
  const [gevraagd, zetGevraagd] = useState<readonly CorrectieInHetVerslag[]>([]);
  // Na het tonen van een nieuwe versie staat een verzoek van daarnet ook in de lijst van de API, met de stand van nu.
  const verzoeken = [...eerdere, ...gevraagd.filter((v) => !eerdere.some((e) => e.id === v.id))];
  const [tekst, zetTekst] = useState('');
  const [melding, zetMelding] = useState<'verstuurd' | 'leeg' | 'al ontvangen' | 'fout' | { bezet: string } | null>(
    null,
  );
  const [inzending, vernieuwInzending] = useInzending();
  const veld = useRef<HTMLTextAreaElement>(null);
  const { bezig, verzend } = useVerzending();

  async function versturen() {
    if (tekst.trim() === '') {
      zetMelding('leeg');
      veld.current?.focus();
      return;
    }
    await verzend(async () => {
      try {
        const nieuw = await vraagCorrectie(id, versie, tekst.trim(), inzending);
        vernieuwInzending();
        zetGevraagd([...gevraagd, nieuw]);
        zetTekst('');
        zetMelding('verstuurd');
        onVerstuurd();
      } catch (fout) {
        if (isVerslagVeranderd(fout)) {
          zetMelding(null);
          return onVeranderd();
        }
        if (fout instanceof BffFout && fout.status === 409) {
          // De eerste poging kwam aan, en daarna veranderde de tekst: een nieuwe sleutel, zodat nog een keer dit verstuurt.
          vernieuwInzending();
          zetMelding('al ontvangen');
          return;
        }
        const bezet = bezetTekst(fout, 'Uw correctieverzoek is niet verstuurd');
        zetMelding(bezet === null ? 'fout' : { bezet });
      }
    });
  }

  return (
    <Kaart titel="Klopt er iets niet?">
      {verzoeken.length > 0 && (
        <ul className="uitvoeringsplatform-linklijst">
          {verzoeken.map((v) => (
            <li key={v.id}>
              <Link href={`/meldingen/${encodeURIComponent(id)}/correcties/${encodeURIComponent(v.id)}`}>
                Uw correctieverzoek van {dagVan(v.ingediendOp)}
              </Link>
              : {CORRECTIESTATUS[v.status]}
            </li>
          ))}
        </ul>
      )}
      <div className="uitvoeringsplatform-veld">
        <label htmlFor="correctie">Wat moet er anders in het verslag?</label>
        <p id="correctie-uitleg" className="uitvoeringsplatform-veld__uitleg">
          Schrijf in uw eigen woorden wat niet klopt. De consulent past het verslag aan, of legt uit waarom niet. Proof
          of concept: gebruik alleen verzonnen gegevens.
        </p>
        {melding === 'leeg' && (
          <p id="correctie-fout" className="uitvoeringsplatform-veld__fout">
            Schrijf op wat er anders moet.
          </p>
        )}
        <textarea
          ref={veld}
          id="correctie"
          rows={4}
          value={tekst}
          readOnly={bezig}
          aria-describedby={melding === 'leeg' ? 'correctie-uitleg correctie-fout' : 'correctie-uitleg'}
          aria-invalid={melding === 'leeg' ? true : undefined}
          onChange={(e) => zetTekst(e.target.value)}
        />
      </div>
      {melding === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw correctieverzoek kon niet worden verstuurd. Probeer het opnieuw.
        </Mededeling>
      )}
      {melding === 'al ontvangen' && (
        <Mededeling soort="fout" rol="alert">
          Uw vorige correctieverzoek was al ontvangen. Deze tekst is nog niet verstuurd. Wilt u deze ook versturen? Kies
          dan nog een keer &quot;Correctie vragen&quot;.
        </Mededeling>
      )}
      {typeof melding === 'object' && melding !== null && (
        <Mededeling soort="fout" rol="alert">
          {melding.bezet}
        </Mededeling>
      )}
      {melding === 'verstuurd' && (
        <Mededeling soort="info" rol="status">
          Uw correctieverzoek is verstuurd.
        </Mededeling>
      )}
      <Button purpose="secondary" disabled={bezig} onClick={() => void versturen()}>
        Correctie vragen
      </Button>
    </Kaart>
  );
}
