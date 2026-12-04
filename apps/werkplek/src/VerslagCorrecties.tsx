import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Melding as Mededeling } from '@uitvoeringsplatform/design-system/melding';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { correctieverzoekAnker } from './anker';
import type { NietOvergenomen, Verslag, Verwerkt } from './bff/verslag';
import { tijdstip } from './opmaak';
import { Verschilblokken } from './VerslagVerschillen';
import './verslag.css';

// Het verslag na het delen (W4; plan-werkplek-zaak-en-verslag.md, stap 4): de versies met de laatste reactie van de
// inwoner (R-014, R-015), en de correctieverzoeken met hun afhandeling (R-017). Alleen wat de API gaf, in woorden; de
// handelingen en wat er daarna gebeurt, staan in `VerslagScherm.tsx`. Het interne ID van de cliënt en van een verzoek
// komen niet op het scherm; het ID van een verzoek alleen in het anker, waar de taak op de zaak naar linkt.

type Versie = Verslag['versies'][number];
export type Correctieverzoek = Versie['correctieverzoeken'][number];
type Reactie = NonNullable<Versie['reactie']>;

/** Een correctieverzoek met de versie waar het over gaat. */
export interface VerzoekBijVersie {
  verzoek: Correctieverzoek;
  versie: number;
}

/** Alle correctieverzoeken, op volgorde van indienen. */
export function verzoekenVan(verslag: Verslag): VerzoekBijVersie[] {
  return verslag.versies
    .flatMap((v) => v.correctieverzoeken.map((verzoek) => ({ verzoek, versie: v.versie })))
    .sort((a, b) => a.verzoek.ingediendOp.localeCompare(b.verzoek.ingediendOp));
}

/** Of er een correctieverzoek openstaat: dan gaat het formulier na het delen weer open ([P] in de lo-fi W4). */
export function heeftOpenVerzoek(verslag: Verslag): boolean {
  return verslag.versies.some((v) => v.correctieverzoeken.some((c) => c.status === 'open'));
}

/** Het nummer dat de volgende versie krijgt: de API telt door vanaf de laatste (R-017). */
export function volgendeVersie(verslag: Verslag): number {
  return (verslag.versies.at(-1)?.versie ?? 0) + 1;
}

/** Het verslag na verwerken, zonder het opnieuw op te halen: dat zou een tweede auditregel zijn. */
export function naVerwerken(verslag: Verslag, verwerkt: Verwerkt): Verslag {
  return {
    ...verslag,
    // Verwerken bewaart de onderwerpen ook als concept, op hetzelfde tijdstip (correctie-afhandelen.ts in de API).
    bijgewerkt: verwerkt.verstrektOp,
    versies: [
      ...verslag.versies.map((v) => ({
        ...v,
        status: 'vervangen' as const,
        correctieverzoeken: v.correctieverzoeken.map((c) =>
          c.id === verwerkt.correctieverzoek ? { ...c, status: 'verwerkt' as const, nieuweVersie: verwerkt.versie } : c,
        ),
      })),
      {
        versie: verwerkt.versie,
        verstrektOp: verwerkt.verstrektOp,
        verstrektAan: verwerkt.verstrektAan,
        reactie: null,
        correctieverzoeken: [],
        status: 'verstrekt',
      },
    ],
  };
}

/** Het verslag na niet overnemen: alleen het verzoek verandert, met de uitleg zoals de API hem bewaarde. */
export function naNietOvernemen(verslag: Verslag, afhandeling: NietOvergenomen): Verslag {
  return {
    ...verslag,
    versies: verslag.versies.map((v) => ({
      ...v,
      correctieverzoeken: v.correctieverzoeken.map((c) =>
        c.id === afhandeling.correctieverzoek
          ? { ...c, status: 'niet overgenomen' as const, uitleg: afhandeling.uitleg }
          : c,
      ),
    })),
  };
}

// De reactie in woorden (R-015): drie losse antwoorden; wie een vraag openliet, gaf het "niet opgegeven".
const OVER_HET_VERSLAG: Record<Reactie['verslag'], string> = {
  klopt: 'Het verslag klopt',
  'klopt niet': 'Het verslag klopt niet',
};
const OVER_DE_OPLOSSING: Record<Reactie['oplossing'], string> = {
  eens: 'eens met de oplossing',
  'niet eens': 'niet eens met de oplossing',
  'niet opgegeven': 'oplossing niet opgegeven',
};
const OVER_DE_AANVRAAG: Record<Reactie['aanvraag'], string> = {
  'wil aanvragen': 'wil een aanvraag doen',
  'ziet af': 'ziet af van een aanvraag',
  'niet opgegeven': 'aanvraag niet opgegeven',
};

function reactie(r: Reactie | null): string {
  if (r === null) return 'Nog geen reactie.';
  return `${OVER_HET_VERSLAG[r.verslag]}; ${OVER_DE_OPLOSSING[r.oplossing]}; ${OVER_DE_AANVRAAG[r.aanvraag]}. Op ${tijdstip(r.tijdstip)}.`;
}

/** Het blok "Met de inwoner" (lo-fi W4): de versies, nieuwste eerst, met de laatste reactie op elke versie. */
export function MetDeInwoner({ melding, verslag }: { melding: string; verslag: Verslag }) {
  return (
    <Kaart titel="Met de inwoner">
      <Tabel
        bijschrift="Versies van het verslag"
        bijschriftVerborgen
        kolommen={[{ kop: 'Versie' }, { kop: 'Gedeeld op' }, { kop: 'Stand' }, { kop: 'Reactie van de inwoner' }]}
        rijen={[...verslag.versies].reverse().map((v) => ({
          sleutel: String(v.versie),
          cellen: [
            String(v.versie),
            tijdstip(v.verstrektOp),
            v.status === 'verstrekt' ? 'de inwoner leest deze versie' : 'vervangen door een nieuwere versie',
            reactie(v.reactie),
          ],
        }))}
      />
      {/* #273: per versie vanaf 2 wat er veranderde, op te vragen bij de API. */}
      <Verschilblokken melding={melding} verslag={verslag} />
    </Kaart>
  );
}

/** Welk verzoek de consulent aan het afhandelen is, en hoe ver. */
export interface Afhandeling {
  verzoek: string;
  stap: 'verwerken' | 'niet overnemen';
  uitleg: string;
  /** De API nam de uitleg niet aan (leeg of te lang): de fout aan het veld. */
  uitlegFout: boolean;
}

/** De ID's waar de focus na een handeling heen kan. */
export const knopVerwerken = (verzoek: string) => `verwerken-${verzoek}`;
export const knopNietOvernemen = (verzoek: string) => `niet-overnemen-${verzoek}`;
export const knopBevestigNietOvernemen = (verzoek: string) => `niet-overnemen-bevestigen-${verzoek}`;
export const veldUitleg = (verzoek: string) => `uitleg-${verzoek}`;
export const kopVanVerzoek = (verzoek: string) => `${correctieverzoekAnker(verzoek)}-kop`;

export interface CorrectiesProps {
  verslag: Verslag;
  afhandeling: Afhandeling | null;
  bezig: boolean;
  onBegin: (verzoek: string, stap: Afhandeling['stap']) => void;
  onAnnuleren: () => void;
  onVerwerken: (verzoek: string) => void;
  onUitleg: (uitleg: string) => void;
  onNietOvernemen: (verzoek: string) => void;
}

/** Het blok "Correcties van de inwoner" (lo-fi W4): elk verzoek met de tekst en de uitkomst, of de handelingen. */
export function Correcties({ verslag, ...rest }: CorrectiesProps) {
  const verzoeken = verzoekenVan(verslag);
  return (
    <Kaart titel="Correcties van de inwoner">
      <Paragraph>
        Elk verzoek krijgt een afhandeling: verwerkt in een nieuwe versie, of niet overgenomen met een uitleg. De
        inwoner ziet die in het portaal.
      </Paragraph>
      {verzoeken.map(({ verzoek, versie }) => (
        <Verzoek key={verzoek.id} verzoek={verzoek} versie={versie} volgende={volgendeVersie(verslag)} {...rest} />
      ))}
    </Kaart>
  );
}

const STATUS: Record<Correctieverzoek['status'], (c: Correctieverzoek) => string> = {
  open: () => 'open',
  verwerkt: (c) => (c.nieuweVersie === null ? 'verwerkt' : `verwerkt in versie ${c.nieuweVersie}`),
  'niet overgenomen': () => 'niet overgenomen',
};

function Verzoek({
  verzoek: c,
  versie,
  volgende,
  afhandeling,
  bezig,
  onBegin,
  onAnnuleren,
  onVerwerken,
  onUitleg,
  onNietOvernemen,
}: Omit<CorrectiesProps, 'verslag'> & { verzoek: Correctieverzoek; versie: number; volgende: number }) {
  const anker = correctieverzoekAnker(c.id);
  const stap = afhandeling?.verzoek === c.id ? afhandeling.stap : undefined;
  return (
    <section id={anker} aria-labelledby={kopVanVerzoek(c.id)} className="uitvoeringsplatform-verslag__verzoek">
      <Heading level={3} id={kopVanVerzoek(c.id)} tabIndex={-1}>
        Correctieverzoek van {tijdstip(c.ingediendOp)}
      </Heading>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Over</dt>
        <dd>versie {versie}</dd>
        <dt>Status</dt>
        <dd>{STATUS[c.status](c)}</dd>
        <dt>Wat de inwoner schreef</dt>
        <dd className="uitvoeringsplatform-vrije-tekst">{c.tekst}</dd>
        {c.uitleg !== null && (
          <>
            <dt>Uitleg aan de inwoner</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{c.uitleg}</dd>
          </>
        )}
      </dl>
      {c.status === 'open' && stap === undefined && (
        <>
          <Paragraph>
            Verwerken deelt het verslag zoals het hierboven op het scherm staat als nieuwe versie met de inwoner. Niet
            overnemen vraagt een uitleg, die de inwoner leest.
          </Paragraph>
          <div className="uitvoeringsplatform-verslag__knoppen">
            <Button
              id={knopVerwerken(c.id)}
              purpose="primary"
              disabled={bezig}
              onClick={() => onBegin(c.id, 'verwerken')}
            >
              Verwerken in een nieuwe versie
            </Button>
            <Button
              id={knopNietOvernemen(c.id)}
              purpose="secondary"
              disabled={bezig}
              onClick={() => onBegin(c.id, 'niet overnemen')}
            >
              Niet overnemen
            </Button>
          </div>
        </>
      )}
      {c.status === 'open' && stap === 'verwerken' && (
        <Bevestiging
          kop={`Het verslag zoals het nu op het scherm staat, delen als versie ${volgende}?`}
          niveau={4}
          ja="Ja, verwerken"
          bezig={bezig}
          onJa={() => onVerwerken(c.id)}
          onAnnuleren={onAnnuleren}
        >
          De inwoner leest de nieuwe versie daarna in het portaal; de vorige versie blijft bewaard. Dit kan niet worden
          teruggedraaid.
        </Bevestiging>
      )}
      {c.status === 'open' && stap === 'niet overnemen' && afhandeling && (
        <NietOvernemen
          verzoek={c.id}
          afhandeling={afhandeling}
          bezig={bezig}
          onUitleg={onUitleg}
          onNietOvernemen={() => onNietOvernemen(c.id)}
          onAnnuleren={onAnnuleren}
        />
      )}
    </section>
  );
}

/** De uitleg bij niet overnemen; de API toetst hem (verplicht, hoogstens 2.000 tekens, R-017). */
function NietOvernemen({
  verzoek,
  afhandeling,
  bezig,
  onUitleg,
  onNietOvernemen,
  onAnnuleren,
}: {
  verzoek: string;
  afhandeling: Afhandeling;
  bezig: boolean;
  onUitleg: (uitleg: string) => void;
  onNietOvernemen: () => void;
  onAnnuleren: () => void;
}) {
  const veld = useRef<HTMLTextAreaElement>(null);
  useEffect(() => veld.current?.focus(), []);
  return (
    <>
      <Veld
        id={veldUitleg(verzoek)}
        label="Uitleg aan de inwoner"
        uitleg="De inwoner leest deze uitleg in het portaal, bij het verzoek. Proof of concept: gebruik alleen verzonnen gegevens."
        fout={afhandeling.uitlegFout && 'Schrijf een uitleg voor de inwoner, van hoogstens 2.000 tekens.'}
      >
        {(koppeling) => (
          <textarea
            {...koppeling}
            ref={veld}
            rows={4}
            readOnly={bezig}
            value={afhandeling.uitleg}
            onChange={(e) => onUitleg(e.target.value)}
          />
        )}
      </Veld>
      <div className="uitvoeringsplatform-verslag__knoppen">
        <Button id={knopBevestigNietOvernemen(verzoek)} purpose="primary" disabled={bezig} onClick={onNietOvernemen}>
          Niet overnemen, met deze uitleg
        </Button>
        <Button purpose="secondary" disabled={bezig} onClick={onAnnuleren}>
          Annuleren
        </Button>
      </div>
    </>
  );
}

/** De vraag of je het zeker weet, want het kan niet terug; de focus gaat naar de vraag. */
export function Bevestiging({
  kop: vraag,
  niveau,
  ja,
  bezig,
  onJa,
  onAnnuleren,
  children,
}: {
  kop: string;
  niveau: 3 | 4;
  ja: string;
  bezig: boolean;
  onJa: () => void;
  onAnnuleren: () => void;
  children: ReactNode;
}) {
  const kopId = useId();
  const kop = useRef<HTMLHeadingElement>(null);
  useEffect(() => kop.current?.focus(), []);
  const Kop = `h${niveau}` as const;

  return (
    <section aria-labelledby={kopId}>
      <Mededeling soort="info">
        <Kop id={kopId} ref={kop} tabIndex={-1}>
          {vraag}
        </Kop>
        <p>{children}</p>
        <div className="uitvoeringsplatform-verslag__knoppen">
          <Button purpose="primary" disabled={bezig} onClick={onJa}>
            {ja}
          </Button>
          <Button purpose="secondary" disabled={bezig} onClick={onAnnuleren}>
            Annuleren
          </Button>
        </div>
      </Mededeling>
    </section>
  );
}
