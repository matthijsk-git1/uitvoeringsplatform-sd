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
import { INTREKWEGEN, type Intrekweg, openIntrekkingsbrief, trekAanvraagIn, type Uitkomst } from './bff/besluit';
import { Briefkaart } from './Briefkaart';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// Een aanvraag intrekken (R-048; ADR-0045): de inwoner laat weten dat hij niet verder wil, en de consulent legt de dag en de manier
// vast. Geen reden en geen vrije tekst. Het is niet terug te draaien, dus eerst een bevestiging die het gevolg noemt. De inwoner
// krijgt een bericht in Mijn Wmo, of een brief die de consulent afdrukt.

const KEUZEN: Record<Intrekweg, string> = {
  brief: 'Per brief',
  'e-mail': 'Per e-mail',
  telefoon: 'Per telefoon',
  balie: 'Aan de balie',
};
/** In een zin: "ingetrokken op 9 februari 2027, per telefoon". */
export const intrekwegInWoorden = (weg: Intrekweg): string => KEUZEN[weg].toLowerCase();

const DAG = 'intrekdag';
type Velden = { dag?: string; weg?: string };

/** De invoer klopt niet: de zin bij het veld, bij de vaste reden van de API. */
const VELDFOUTEN: Record<string, Velden> = {
  'dag van intrekken is geen datum': { dag: 'Vul de dag in waarop de inwoner dit liet weten.' },
  'dag van intrekken in de toekomst': { dag: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.' },
  'dag van intrekken voor de aanvraag': { dag: 'Op die dag was er nog geen aanvraag. Kies een latere dag.' },
  'onbekende manier van intrekken': { weg: 'Kies hoe de inwoner dit liet weten.' },
};

function waarom(u: Exclude<Uitkomst<unknown>, { gelukt: unknown }>): string {
  if (u.status === 404) return 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
  if (u.status === 503)
    return `De melding is even bezet. Probeer het ${u.opnieuwNa === null ? 'zo' : `over ${u.opnieuwNa} seconden`} opnieuw.`;
  if (u.status === 409) return 'De stand is veranderd. Vernieuw de pagina om de stand te zien.';
  return 'Probeer het opnieuw.';
}

/** De stand is intussen anders: het scherm haalt hem opnieuw op en zegt waarom er niets is vastgelegd. */
const INTUSSEN: Record<string, string> = {
  ingetrokken: 'Deze aanvraag was al ingetrokken.',
  'al vastgesteld': 'De beschikking is al vastgesteld. Intrekken kan niet meer.',
  'al bekendgemaakt': 'De beschikking is al vastgesteld en bekendgemaakt. Intrekken kan niet meer.',
};

export function AanvraagIntrekken({
  melding,
  onVeranderd,
}: {
  melding: string;
  /** Er is ingetrokken, nu of eerder, of er ligt intussen een besluit: het scherm haalt de stand opnieuw op. */
  onVeranderd: (tekst: string) => Promise<void>;
}) {
  const [dag, zetDag] = useState('');
  const [weg, zetWeg] = useState<Intrekweg>();
  const [velden, zetVelden] = useState<Velden>({});
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const leeg = {
      ...(dag === '' ? VELDFOUTEN['dag van intrekken is geen datum'] : {}),
      ...(weg === undefined ? VELDFOUTEN['onbekende manier van intrekken'] : {}),
    };
    zetVelden(leeg);
    zetFout('');
    if (leeg.dag !== undefined) focusNa(DAG);
    if (dag !== '' && weg !== undefined) zetVraag(true);
  }

  async function ja() {
    if (bezig || weg === undefined) return;
    zetBezig(true);
    const uitkomst = await trekAanvraagIn(melding, { dag, weg });
    zetBezig(false);
    zetVraag(false);
    if ('gelukt' in uitkomst) {
      const { ingetrokkenOp, kanaal } = uitkomst.gelukt;
      const bevestiging =
        kanaal === 'portaal'
          ? 'De inwoner krijgt de bevestiging als bericht in Mijn Wmo.'
          : 'Druk de bevestiging hieronder af en verstuur haar per post.';
      await onVeranderd(`Vastgelegd: de aanvraag is ingetrokken op ${datum(ingetrokkenOp)}. ${bevestiging}`);
      return;
    }
    const intussen = uitkomst.status === 409 ? INTUSSEN[uitkomst.reden] : undefined;
    if (intussen !== undefined) return onVeranderd(intussen);
    const bijVeld = VELDFOUTEN[uitkomst.reden];
    if (bijVeld !== undefined) {
      zetVelden(bijVeld);
      if (bijVeld.dag !== undefined) focusNa(DAG);
    } else zetFout(`Het intrekken is niet vastgelegd. ${waarom(uitkomst)}`);
  }

  return (
    <Kaart titel="Aanvraag intrekken">
      <Paragraph>
        Laat de inwoner weten dat hij niet verder wil met de aanvraag? Leg dat hier vast. Er komt dan geen besluit, en
        er gaat niets naar een aanbieder. De inwoner krijgt een bevestiging.
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form noValidate onSubmit={vastleggen} aria-label="Aanvraag intrekken">
        <Veld id={DAG} label="Dag waarop de inwoner dit liet weten" fout={velden.dag}>
          {(koppeling) => (
            <input
              type="date"
              className="uitvoeringsplatform-veld__kort"
              {...koppeling}
              value={dag}
              readOnly={bezig || vraag}
              onChange={(e) => zetDag(e.target.value)}
            />
          )}
        </Veld>
        <Keuzegroep
          id="intrekweg"
          legenda="Hoe liet de inwoner dit weten?"
          fout={velden.weg}
          opties={INTREKWEGEN.map((w) => ({ waarde: w, label: KEUZEN[w] }))}
          gekozen={weg}
          onKies={(gekozen) => {
            if (!bezig && !vraag) zetWeg(gekozen);
          }}
        />
        {!vraag && (
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Intrekken vastleggen
          </Button>
        )}
      </form>
      {vraag && weg !== undefined && (
        <Bevestiging
          kop="Trekt de inwoner de aanvraag in?"
          niveau={3}
          ja="Ja, de aanvraag is ingetrokken"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(DAG);
          }}
        >
          Je legt vast dat de inwoner de aanvraag op {datum(dag)} introk, {intrekwegInWoorden(weg)}. De melding wordt
          daarmee afgerond. Dit kan niet worden teruggedraaid: wil de inwoner toch ondersteuning, dan is een nieuwe
          melding nodig, en begint de termijn opnieuw.
        </Bevestiging>
      )}
    </Kaart>
  );
}

/** De bevestiging om af te drukken, voor een inwoner die geen bericht in Mijn Wmo kreeg. */
export function Intrekkingsbrief({ melding }: { melding: string }) {
  return (
    <Briefkaart
      titel="Bevestiging afdrukken"
      uitleg={
        <Paragraph>
          De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de bevestiging daarom per post.
        </Paragraph>
      }
      openen={async () => {
        const uitkomst = await openIntrekkingsbrief(melding);
        return 'gelukt' in uitkomst ? { brief: uitkomst.gelukt } : { waarom: waarom(uitkomst) };
      }}
    >
      {(brief, kopId) => (
        <>
          <Paragraph>Aan: {brief.aan}</Paragraph>
          <Paragraph>
            Dagtekening: {datum(brief.dagtekening)}
            <br />
            Zaaknummer: {brief.melding}
          </Paragraph>
          <Heading level={3} id={kopId}>
            Uw aanvraag is ingetrokken
          </Heading>
          <Paragraph>
            U heeft de gemeente op {datum(brief.ingetrokkenOp)} {intrekwegInWoorden(brief.weg)} laten weten dat u niet
            verder wilt met uw aanvraag van {datum(brief.aanvraagdatum)} voor {brief.voorziening.naam}.
          </Paragraph>
          <Paragraph>{brief.gevolg}</Paragraph>
          <Paragraph>{brief.daarna}</Paragraph>
        </>
      )}
    </Briefkaart>
  );
}
