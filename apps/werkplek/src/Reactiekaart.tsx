import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import {
  type BeschikkingMetAanvraag,
  legReactieVast,
  openReactiebrief,
  REACTIEWEGEN,
  type Reactieverzoek,
  type Reactieweg,
  vraagReactie,
} from './bff/besluit';
import { Briefkaart } from './Briefkaart';
import { bijVeld, type Veldfout, waarom } from './besluitweigering';
import { useFocusNa } from './focus-na';
import { telt } from './gebruik';
import { Datumveld } from './Invoervelden';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './afwijzing.css';

// De inwoner eerst laten reageren (R-089; ADR-0055): steunt een afwijzing op gegevens die afwijken van wat de inwoner zelf gaf, dan vraagt de
// consulent om een reactie en legt hij die vast. De beslistermijn loopt door. Wat er afwijkt en wat de inwoner zegt, is vrije tekst over de
// inwoner: niets in browseropslag of in een log.

/** De kaart; het blok "Eerst nodig" verwijst ernaar. */
export const REACTIE = 'reactie';
const AFWIJKING = 'reactie-afwijking';
const UITERLIJK = 'reactie-uiterlijk';
const DAG = 'reactie-dag';
const WEG = 'reactie-weg-keuze';
const INHOUD = 'reactie-inhoud';

const WEGNAMEN: Record<Reactieweg, string> = {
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

const REACTIEFOUTEN: Readonly<Record<string, Veldfout>> = {
  'dag van reageren is geen datum': { veld: DAG, tekst: 'Vul de dag in waarop de inwoner reageerde.' },
  'dag van reageren in de toekomst': {
    veld: DAG,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van reageren voor de vraag': {
    veld: DAG,
    tekst: 'Op die dag had de gemeente nog niets gevraagd. Kies een latere dag.',
  },
  'onbekende manier van reageren': { veld: WEG, tekst: 'Kies hoe de inwoner reageerde.' },
  'reactie ontbreekt': { veld: INHOUD, tekst: 'Schrijf in het kort op wat de inwoner zei.' },
  'reactie te lang': { veld: INHOUD, tekst: 'De tekst is te lang: hoogstens 2.000 tekens.' },
};

/** Wat er is gevraagd en wat de inwoner zei; ook voor de toetser, de besluitvormer en na het besluit. */
export function Reactieverzoeken({ verzoeken }: { verzoeken: readonly Reactieverzoek[] }) {
  return verzoeken.map((v) => (
    <div key={`${v.gevraagdOp} ${v.uiterlijk} ${v.afwijking}`} className="reactieverzoek">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Gevraagd op</dt>
        <dd>
          {datum(v.gevraagdOp)}, {v.kanaal === 'portaal' ? 'als bericht in Mijn Wmo' : 'per post'}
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
  melding: string;
  beschikking: BeschikkingMetAanvraag;
  /** Er is iets vastgelegd: het scherm haalt de stand opnieuw op. */
  onVeranderd: (tekst: string) => Promise<void>;
}

/** Staat er alleen als de afwijzing steunt op gegevens die afwijken, of als er al eens is gevraagd. */
export function Reactiekaart(props: Handelprops) {
  const { melding, beschikking: b } = props;
  const laatste = b.reactieverzoeken.at(-1);
  const wacht = laatste?.reactie === null;
  // Ligt de afwijzing bij de toetser of de besluitvormer, dan is het vragen voorbij.
  const magVragen =
    b.concept?.afwijzing?.steuntOpAfwijkendeGegevens === true &&
    laatste?.open !== true &&
    b.stand !== 'wacht op toets' &&
    b.stand !== 'wacht op vaststellen';
  if (laatste === undefined && !magVragen) return null;
  return (
    <>
      <div id={REACTIE} tabIndex={-1}>
        <Kaart titel="De inwoner laten reageren">
          <Reactieverzoeken verzoeken={b.reactieverzoeken} />
          {wacht && <ReactieVastleggen {...props} />}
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
      {wacht && laatste.kanaal === 'post' && <Reactiebrief melding={melding} />}
    </>
  );
}

function ReactieVragen({ melding, beschikking: b, onVeranderd }: Handelprops) {
  const [afwijking, zetAfwijking] = useState('');
  const [uiterlijk, zetUiterlijk] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(afwijking.trim() !== '');
  const { einddatum } = b.aanvraag.beslistermijn;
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
    const uitkomst = await vraagReactie(melding, { afwijking, uiterlijk });
    if ('gelukt' in uitkomst) {
      const { kanaal } = uitkomst.gelukt;
      zetAfwijking('');
      await onVeranderd(
        `De inwoner kan reageren tot en met ${datum(uitkomst.gelukt.uiterlijk)}. ${
          kanaal === 'portaal'
            ? 'De vraag staat als bericht in Mijn Wmo.'
            : 'Druk de vraag hieronder af en verstuur haar per post.'
        }`,
      );
    } else {
      const veld = bijVeld(VRAAGFOUTEN, uitkomst);
      if (veld) wijs(uitkomst.reden);
      else {
        zetFout(`De vraag is niet gesteld. ${waarom(uitkomst)}`);
        focusNa(AFWIJKING);
      }
    }
    zetVraag(false);
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        De afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf. Vraag de inwoner daarom eerst om een
        reactie. Aanbieden kan zodra je de reactie vastlegt, of vanaf de dag na de laatste dag om te reageren.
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
      <form {...telt('reactie vragen')} noValidate aria-label="Om een reactie vragen" onSubmit={controleer}>
        <Veld
          id={AFWIJKING}
          label="Welke gegevens wijken af?"
          uitleg="De inwoner leest dit. Schrijf wat de gemeente weet, en waarin dat anders is dan wat de inwoner zelf vertelde. Hoogstens 2.000 tekens."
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
              Reageert de inwoner pas op die dag, dan is de gemeente te laat met beslissen: dat moet uiterlijk op{' '}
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
          kop="De inwoner om een reactie vragen?"
          niveau={3}
          ja="Ja, vraag om een reactie"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(AFWIJKING);
          }}
        >
          De inwoner kan reageren tot en met {datum(uiterlijk)}.{' '}
          {b.kanaal === 'portaal'
            ? 'De vraag komt als bericht in Mijn Wmo.'
            : 'De inwoner krijgt de vraag per post: je drukt de brief daarna af.'}{' '}
          Je kunt de vraag daarna niet meer wijzigen.
        </Bevestiging>
      )}
    </>
  );
}

function ReactieVastleggen({ melding, onVeranderd }: Handelprops) {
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
    const gevonden = REACTIEFOUTEN[reden];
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
    const uitkomst = await legReactieVast(melding, { dag, weg, inhoud });
    if ('gelukt' in uitkomst) {
      zetInhoud('');
      await onVeranderd('De reactie van de inwoner is vastgelegd. Neem haar mee in de motivering.');
    } else if (bijVeld(REACTIEFOUTEN, uitkomst)) wijs(uitkomst.reden);
    else zetFout(`De reactie is niet vastgelegd. ${waarom(uitkomst)}`);
    zetBezig(false);
  }

  return (
    <>
      <Heading level={3}>Reactie vastleggen</Heading>
      <Paragraph>
        De inwoner kiest zelf hoe hij reageert. Een reactie van na de laatste dag kun je ook vastleggen. Je kunt haar
        daarna niet meer wijzigen.
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form
        {...telt('reactie vastleggen')}
        noValidate
        aria-label="Reactie vastleggen"
        onSubmit={(e) => void vastleggen(e)}
      >
        <Datumveld
          id={DAG}
          label="Dag waarop de inwoner reageerde"
          fout={foutBij(DAG)}
          waarde={dag}
          onWijzig={(waarde) => {
            if (!bezig) zetDag(waarde);
          }}
        />
        <div id={WEG} tabIndex={-1}>
          <Keuzegroep
            id="reactie-weg"
            legenda="Hoe reageerde de inwoner?"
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
          label="Wat zei de inwoner?"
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

/** De vraag om af te drukken, voor een inwoner die geen bericht in Mijn Wmo kreeg. */
function Reactiebrief({ melding }: { melding: string }) {
  return (
    <Briefkaart
      titel="Vraag afdrukken"
      wie="inwoner"
      uitleg={
        <Paragraph>
          De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de vraag om een reactie daarom per post.
        </Paragraph>
      }
      openen={async () => {
        const uitkomst = await openReactiebrief(melding);
        return 'gelukt' in uitkomst
          ? { brief: uitkomst.gelukt }
          : { fout: `De brief is niet geopend. ${waarom(uitkomst)}` };
      }}
    >
      {(brief, kopId) => (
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
          <Paragraph>
            Het gaat om uw aanvraag van {datum(brief.aanvraagdatum)} voor {brief.voorziening.naam}.
          </Paragraph>
          <Paragraph>{brief.aanleiding}</Paragraph>
          <Paragraph>Welke gegevens anders zijn:</Paragraph>
          <Paragraph className="uitvoeringsplatform-vrije-tekst">{brief.afwijking}</Paragraph>
          <Paragraph>{brief.hoe}</Paragraph>
          <Paragraph>{brief.gevolg}</Paragraph>
        </>
      )}
    </Briefkaart>
  );
}
