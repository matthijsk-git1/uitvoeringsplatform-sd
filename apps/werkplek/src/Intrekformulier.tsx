import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useState } from 'react';
import { INTREKWEGEN, type Intrekweg } from './bff/intrekking';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// Vastleggen dat iemand zijn aanvraag intrekt (R-048 van wmo-aanvraag, R-049 van jeugd; ADR-0045): de dag en de manier, zonder reden
// en zonder vrije tekst. Het is niet terug te draaien, dus eerst een bevestiging die het gevolg noemt.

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
type Aanvrager = 'inwoner' | 'ouder';

const geenDag = (wie: Aanvrager) => `Vul de dag in waarop de ${wie} dit liet weten.`;
const geenWeg = (wie: Aanvrager) => `Kies hoe de ${wie} dit liet weten.`;

/** De invoer klopt niet (`Intrekfout` in de API): de zin bij het veld. */
export function intrekveldfout(reden: string, wie: Aanvrager): Velden | undefined {
  switch (reden) {
    case 'dag van intrekken is geen datum':
      return { dag: geenDag(wie) };
    case 'dag van intrekken in de toekomst':
      return { dag: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.' };
    case 'dag van intrekken voor de aanvraag':
      return { dag: 'Op die dag was er nog geen aanvraag. Kies een latere dag.' };
    case 'onbekende manier van intrekken':
      return { weg: geenWeg(wie) };
    default:
      return undefined;
  }
}

export function Intrekformulier({
  wie,
  uitleg,
  gevolg,
  vastleggen,
}: {
  wie: Aanvrager;
  uitleg: ReactNode;
  /** Wat er daarna niet meer kan, in de vraag om een bevestiging. */
  gevolg: string;
  /** Legt vast. Undefined als het scherm verdergaat; anders de vaste reden van de API, en de zin als die niet bij een veld hoort. */
  vastleggen: (invoer: { dag: string; weg: Intrekweg }) => Promise<{ reden: string; tekst: string } | undefined>;
}) {
  const [dag, zetDag] = useState('');
  const [weg, zetWeg] = useState<Intrekweg>();
  const [velden, zetVelden] = useState<Velden>({});
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  function vraagBevestiging(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    zetVelden({
      ...(dag === '' ? { dag: geenDag(wie) } : {}),
      ...(weg === undefined ? { weg: geenWeg(wie) } : {}),
    });
    zetFout('');
    if (dag === '') focusNa(DAG);
    if (dag !== '' && weg !== undefined) zetVraag(true);
  }

  async function ja() {
    if (bezig || weg === undefined) return;
    zetBezig(true);
    const geweigerd = await vastleggen({ dag, weg });
    zetBezig(false);
    zetVraag(false);
    if (geweigerd === undefined) return;
    const bijVeld = intrekveldfout(geweigerd.reden, wie);
    // De vraag om een bevestiging is weg: terug naar het formulier, met de fout erboven of bij het veld.
    focusNa(DAG);
    if (bijVeld === undefined) return zetFout(geweigerd.tekst);
    zetVelden(bijVeld);
  }

  return (
    <Kaart titel="Aanvraag intrekken">
      {uitleg}
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form noValidate onSubmit={vraagBevestiging} aria-label="Aanvraag intrekken">
        <Veld id={DAG} label={`Dag waarop de ${wie} dit liet weten`} fout={velden.dag}>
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
          legenda={`Hoe liet de ${wie} dit weten?`}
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
          kop={`Trekt de ${wie} de aanvraag in?`}
          niveau={3}
          ja="Ja, de aanvraag is ingetrokken"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(DAG);
          }}
        >
          Je legt vast dat de {wie} de aanvraag op {datum(dag)} introk, {intrekwegInWoorden(weg)}. {gevolg}
        </Bevestiging>
      )}
    </Kaart>
  );
}

/** Wat in elke bevestiging per brief staat, na de aanhef; de laatste zinnen komen uit de API. */
export function Intrekkingstekst({
  brief,
  waarvoor,
}: {
  brief: { ingetrokkenOp: string; weg: Intrekweg; aanvraagdatum: string; gevolg: string; daarna: string };
  waarvoor: string;
}) {
  return (
    <>
      <Paragraph>
        U heeft de gemeente op {datum(brief.ingetrokkenOp)} {intrekwegInWoorden(brief.weg)} laten weten dat u niet
        verder wilt met uw aanvraag van {datum(brief.aanvraagdatum)} voor {waarvoor}.
      </Paragraph>
      <Paragraph>{brief.gevolg}</Paragraph>
      <Paragraph>{brief.daarna}</Paragraph>
    </>
  );
}
