import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, Fragment, type ReactNode, useState } from 'react';
import { type Reactiebrief, REACTIEWEGEN, type Reactieverzoek, type Reactieweg } from './bff/besluit';
import type { Formulieruitkomst, Veldfout } from './besluitweigering';
import { useFocusNa } from './focus-na';
import { type Formuliernaam, telt } from './gebruik';
import { Datumveld } from './Invoervelden';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './afwijzing.css';

// De aanvrager eerst laten reageren (R-089, en R-094 van jeugd; ADR-0055): steunt een afwijzing op gegevens die afwijken van wat hij zelf gaf, dan vraagt de
// consulent om een reactie en legt hij die vast. De beslistermijn loopt door. Wat er afwijkt en wat hij zegt, is vrije tekst over een
// inwoner: niets in browseropslag of in een log.

/** De kaart; het blok "Eerst nodig" verwijst ernaar. */
export const REACTIE = 'reactie';
const AFWIJKING = 'reactie-afwijking';
const UITERLIJK = 'reactie-uiterlijk';
const DAG = 'reactie-dag';
const WEG = 'reactie-weg-keuze';
const INHOUD = 'reactie-inhoud';

export const WEGNAMEN: Record<Reactieweg, string> = {
  brief: 'Per brief',
  'e-mail': 'Per e-mail',
  telefoon: 'Per telefoon',
  balie: 'Aan de balie',
};

const VRAAGFOUTEN: Readonly<Record<string, Veldfout>> = {
  'afwijking ontbreekt': { veld: AFWIJKING, tekst: 'Schrijf op welke gegevens afwijken.' },
  'afwijking te lang': { veld: AFWIJKING, tekst: 'De tekst is te lang: hoogstens 2.000 tekens.' },
  'uiterste dag is geen datum': { veld: UITERLIJK, tekst: 'Vul de laatste dag in om te reageren.' },
  'uiterste dag niet na vandaag': { veld: UITERLIJK, tekst: 'Kies een dag na vandaag.' },
  'uiterste dag te ver weg': { veld: UITERLIJK, tekst: 'Kies een dag binnen acht weken.' },
};

/** Wat er per domein anders is. */
export interface Reactietaal {
  wie: 'inwoner' | 'ouder';
  /** Waar de aanvrager zijn berichten leest, zoals "Mijn Wmo". */
  portaal: string;
  /** Onder welke naam de twee formulieren meetellen (R-087). */
  tel: { vragen: Formuliernaam; vastleggen: Formuliernaam };
}

const reactiefouten = (wie: Reactietaal['wie']): Readonly<Record<string, Veldfout>> => ({
  'dag van reageren is geen datum': { veld: DAG, tekst: `Vul de dag in waarop de ${wie} reageerde.` },
  'dag van reageren in de toekomst': {
    veld: DAG,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van reageren voor de vraag': {
    veld: DAG,
    tekst: 'Op die dag had de gemeente nog niets gevraagd. Kies een latere dag.',
  },
  'onbekende manier van reageren': { veld: WEG, tekst: `Kies hoe de ${wie} reageerde.` },
  'reactie ontbreekt': { veld: INHOUD, tekst: `Schrijf in het kort op wat de ${wie} zei.` },
  'reactie te lang': { veld: INHOUD, tekst: 'De tekst is te lang: hoogstens 2.000 tekens.' },
});

/** Wat er is gevraagd en wat de inwoner zei; ook voor de toetser, de besluitvormer en na het besluit. */
export function Reactieverzoeken({
  taal,
  verzoeken,
}: {
  taal: Reactietaal;
  /** `verstuurd` is onwaar zolang de brief met de vraag nog niet openging (R-094 van jeugd). */
  verzoeken: readonly (Reactieverzoek & { verstuurd?: boolean })[];
}) {
  return verzoeken.map((v) => (
    <div key={`${v.gevraagdOp} ${v.uiterlijk} ${v.afwijking}`} className="reactieverzoek">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Gevraagd op</dt>
        <dd>
          {datum(v.gevraagdOp)}, {v.kanaal === 'portaal' ? `als bericht in ${taal.portaal}` : 'per post'}
          {v.verstuurd === false && '. De brief met de vraag is niet geopend, dus de vraag telt niet.'}
        </dd>
        <dt>Wat er afwijkt</dt>
        <dd className="uitvoeringsplatform-vrije-tekst">{v.afwijking}</dd>
        <dt>{v.open ? 'Reageren kan tot en met' : 'Reageren kon tot en met'}</dt>
        <dd>{datum(v.uiterlijk)}</dd>
        <dt>Reactie</dt>
        {v.reactie === null ? (
          <dd>{v.open ? 'Nog geen reactie.' : 'Geen reactie. De laatste dag is voorbij.'}</dd>
        ) : (
          <dd className="uitvoeringsplatform-vrije-tekst">
            {datum(v.reactie.gereageerdOp)}, {WEGNAMEN[v.reactie.weg].toLowerCase()}: {v.reactie.inhoud}
          </dd>
        )}
      </dl>
    </div>
  ));
}

interface Handelprops {
  taal: Reactietaal;
  verzoeken: readonly (Reactieverzoek & { verstuurd?: boolean })[];
  /** Steunt de opgeslagen afwijzing op gegevens die afwijken, en ligt ze nog bij de consulent? */
  magVragen: boolean;
  /** Het einde van de beslistermijn; null als het niet te bepalen is. */
  einddatum: string | null;
  /** Hoe de vraag aankomt, voor de bevestiging. */
  hoe: string;
  vraag: (invoer: {
    afwijking: string;
    uiterlijk: string;
  }) => Promise<Formulieruitkomst<{ uiterlijk: string; kanaal: 'portaal' | 'post' }>>;
  legVast: (invoer: {
    vraag: number;
    dag: string;
    weg: Reactieweg;
    inhoud: string;
  }) => Promise<Formulieruitkomst<unknown>>;
  /** Er is iets vastgelegd: het scherm haalt de stand opnieuw op. */
  onVeranderd: (tekst: string) => Promise<void>;
}

/** Staat er alleen als de afwijzing steunt op gegevens die afwijken, of als er al eens is gevraagd. */
export function Reactiekaart({
  brief,
  ...props
}: Handelprops & { /** De vraag om af te drukken. */ brief: ReactNode }) {
  const { taal, verzoeken } = props;
  const laatste = verzoeken.at(-1);
  const wacht = laatste?.reactie === null;
  const magVragen = props.magVragen && laatste?.open !== true;
  if (laatste === undefined && !magVragen) return null;
  return (
    <>
      <div id={REACTIE} tabIndex={-1}>
        <Kaart titel={`De ${taal.wie} laten reageren`}>
          <Reactieverzoeken taal={taal} verzoeken={verzoeken} />
          {wacht && <ReactieVastleggen key={verzoeken.length} {...props} />}
          {magVragen &&
            (laatste === undefined ? (
              <ReactieVragen {...props} />
            ) : (
              <details>
                <summary>Opnieuw om een reactie vragen</summary>
                <ReactieVragen {...props} />
              </details>
            ))}
        </Kaart>
      </div>
      {/* Bij een nieuwe vraag verdwijnt de brief met de vorige. */}
      {wacht && laatste.kanaal === 'post' && <Fragment key={verzoeken.length}>{brief}</Fragment>}
    </>
  );
}

function ReactieVragen({ taal, einddatum, hoe, vraag: stelVraag, onVeranderd }: Handelprops) {
  const [afwijking, zetAfwijking] = useState('');
  const [uiterlijk, zetUiterlijk] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(afwijking.trim() !== '');
  const telaat = einddatum !== null && uiterlijk !== '' && uiterlijk >= einddatum;
  const foutBij = (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined);

  function wijs(reden: string): void {
    const gevonden = VRAAGFOUTEN[reden];
    zetVeldfout(gevonden);
    if (gevonden) focusNa(gevonden.veld);
  }

  function controleer(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig || vraag) return;
    zetVeldfout(undefined);
    zetFout('');
    if (afwijking.trim() === '') return wijs('afwijking ontbreekt');
    if (uiterlijk === '') return wijs('uiterste dag is geen datum');
    zetVraag(true);
  }

  async function ja() {
    if (bezig) return;
    zetBezig(true);
    const uitkomst = await stelVraag({ afwijking, uiterlijk });
    if ('gelukt' in uitkomst) {
      const { kanaal } = uitkomst.gelukt;
      zetAfwijking('');
      await onVeranderd(
        `De ${taal.wie} kan reageren tot en met ${datum(uitkomst.gelukt.uiterlijk)}. ${
          kanaal === 'portaal'
            ? `De vraag staat als bericht in ${taal.portaal}.`
            : 'Druk de vraag hieronder af en verstuur haar per post.'
        }`,
      );
    } else if (VRAAGFOUTEN[uitkomst.reden]) wijs(uitkomst.reden);
    else {
      zetFout(uitkomst.tekst);
      focusNa(AFWIJKING);
    }
    zetVraag(false);
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        De afwijzing steunt op gegevens die afwijken van wat de {taal.wie} zelf gaf. Vraag de {taal.wie} daarom eerst om
        een reactie. Aanbieden kan zodra je de reactie vastlegt, of vanaf de dag na de laatste dag om te reageren.
      </Paragraph>
      <Paragraph>
        De beslistermijn loopt door
        {einddatum === null ? '.' : `: de gemeente beslist uiterlijk op ${datum(einddatum)}.`}
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form {...telt(taal.tel.vragen)} noValidate aria-label="Om een reactie vragen" onSubmit={controleer}>
        <Veld
          id={AFWIJKING}
          label="Welke gegevens wijken af?"
          uitleg={`De ${taal.wie} leest dit. Schrijf wat de gemeente weet, en waarin dat anders is dan wat de ${taal.wie} zelf vertelde. ${taal.wie === 'ouder' ? 'Schrijf niets op over de andere ouder. ' : ''}Hoogstens 2.000 tekens.`}
          fout={foutBij(AFWIJKING)}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={4}
              value={afwijking}
              readOnly={bezig || vraag}
              onChange={(e) => zetAfwijking(e.target.value)}
            />
          )}
        </Veld>
        <Datumveld
          id={UITERLIJK}
          label="Laatste dag om te reageren"
          uitleg="Na vandaag, en binnen acht weken."
          fout={foutBij(UITERLIJK)}
          waarde={uiterlijk}
          onWijzig={(waarde) => {
            if (!bezig && !vraag) zetUiterlijk(waarde);
          }}
        />
        <div aria-live="polite">
          {telaat && (
            <Mededeling soort="neutraal">
              Reageert de {taal.wie} pas op die dag, dan is de gemeente te laat met beslissen: dat moet uiterlijk op{' '}
              {datum(einddatum)}. Kies een eerdere dag, of spreek uitstel af en leg dat vast onder Minder vaak nodig.
            </Mededeling>
          )}
        </div>
        {!vraag && (
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Om een reactie vragen
          </Button>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={`De ${taal.wie} om een reactie vragen?`}
          niveau={3}
          ja="Ja, vraag om een reactie"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(AFWIJKING);
          }}
        >
          De {taal.wie} kan reageren tot en met {datum(uiterlijk)}. {hoe} Je kunt de vraag daarna niet meer wijzigen.
        </Bevestiging>
      )}
    </>
  );
}

function ReactieVastleggen({ taal, verzoeken, legVast, onVeranderd }: Handelprops) {
  const fouten = reactiefouten(taal.wie);
  const [dag, zetDag] = useState('');
  const [weg, zetWeg] = useState<Reactieweg>();
  const [inhoud, zetInhoud] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(inhoud.trim() !== '');
  const foutBij = (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined);

  function wijs(reden: string): void {
    const gevonden = fouten[reden];
    zetVeldfout(gevonden);
    if (gevonden) focusNa(gevonden.veld);
  }

  async function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetVeldfout(undefined);
    zetFout('');
    if (dag === '') return wijs('dag van reageren is geen datum');
    if (weg === undefined) return wijs('onbekende manier van reageren');
    if (inhoud.trim() === '') return wijs('reactie ontbreekt');
    zetBezig(true);
    const uitkomst = await legVast({ vraag: verzoeken.length, dag, weg, inhoud });
    if ('gelukt' in uitkomst) {
      zetInhoud('');
      await onVeranderd(`De reactie van de ${taal.wie} is vastgelegd. Neem haar mee in de motivering.`);
    } else if (fouten[uitkomst.reden]) wijs(uitkomst.reden);
    else zetFout(uitkomst.tekst);
    zetBezig(false);
  }

  return (
    <>
      <Heading level={3}>Reactie vastleggen</Heading>
      <Paragraph>
        De {taal.wie} kiest zelf hoe hij reageert. Een reactie van na de laatste dag kun je ook vastleggen. Je kunt haar
        daarna niet meer wijzigen.
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form
        {...telt(taal.tel.vastleggen)}
        noValidate
        aria-label="Reactie vastleggen"
        onSubmit={(e) => void vastleggen(e)}
      >
        <Datumveld
          id={DAG}
          label={`Dag waarop de ${taal.wie} reageerde`}
          fout={foutBij(DAG)}
          waarde={dag}
          onWijzig={(waarde) => {
            if (!bezig) zetDag(waarde);
          }}
        />
        <div id={WEG} tabIndex={-1}>
          <Keuzegroep
            id="reactie-weg"
            legenda={`Hoe reageerde de ${taal.wie}?`}
            fout={foutBij(WEG)}
            opties={REACTIEWEGEN.map((w) => ({ waarde: w, label: WEGNAMEN[w] }))}
            gekozen={weg}
            onKies={(gekozen) => {
              if (!bezig) zetWeg(gekozen);
            }}
          />
        </div>
        <Veld
          id={INHOUD}
          label={`Wat zei de ${taal.wie}?`}
          uitleg="In het kort. Hoogstens 2.000 tekens."
          fout={foutBij(INHOUD)}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={4}
              value={inhoud}
              readOnly={bezig}
              onChange={(e) => zetInhoud(e.target.value)}
            />
          )}
        </Veld>
        <Button type="submit" purpose="secondary" disabled={bezig}>
          Reactie vastleggen
        </Button>
      </form>
    </>
  );
}

/** De tekst van de brief met de vraag; het domein zet erbij om welke aanvraag het gaat. */
export function Reactiebrieftekst({
  brief,
  onderwerp,
  kopId,
}: {
  brief: Omit<Reactiebrief, 'aanvraagdatum' | 'voorziening'>;
  onderwerp: string;
  kopId: string;
}) {
  return (
    <>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(brief.dagtekening)}
        <br />
        Zaaknummer: {brief.zaaknummer}
      </Paragraph>
      <Heading level={3} id={kopId}>
        U kunt reageren voordat wij beslissen
      </Heading>
      <Paragraph>{onderwerp}</Paragraph>
      <Paragraph>{brief.aanleiding}</Paragraph>
      <Paragraph>Welke gegevens anders zijn:</Paragraph>
      <Paragraph className="uitvoeringsplatform-vrije-tekst">{brief.afwijking}</Paragraph>
      <Paragraph>{brief.hoe}</Paragraph>
      <Paragraph>{brief.gevolg}</Paragraph>
    </>
  );
}
