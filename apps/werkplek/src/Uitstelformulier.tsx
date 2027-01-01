import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type FormEvent, useState } from 'react';
import { type BeschikkingMetAanvraag, UITSTELWEGEN, type Uitstelweg } from './bff/besluit';
import type { Formulieruitkomst, Veldfout } from './besluitweigering';
import { useFocusNa } from './focus-na';
import { telt } from './gebruik';
import { Datumveld } from './Invoervelden';
import { datum } from './opmaak';
import { Veldenrij } from './Schrijfscherm';

// Uitstel met instemming (R-089, en R-094 van jeugd; ADR-0055): stemde de aanvrager er schriftelijk mee in, dan staat de beslistermijn op de afgesproken dagen stil
// (Awb art. 4:15 lid 2 onder a). Het geldt voor elke aanvraag. Het is niet terug te draaien, dus eerst een bevestiging.

const INGESTEMD = 'uitstel-ingestemd';
const WEG = 'uitstel-weg-keuze';
const EERSTE = 'uitstel-eerste-dag';
const LAATSTE = 'uitstel-laatste-dag';

const WEGNAMEN: Record<Uitstelweg, string> = { brief: 'Per brief', 'e-mail': 'Per e-mail' };

type Wie = 'inwoner' | 'ouder';

const foutenVoor = (wie: Wie): Readonly<Record<string, Veldfout>> => ({
  'dag van instemmen is geen datum': { veld: INGESTEMD, tekst: `Vul de dag in waarop de ${wie} instemde.` },
  'dag van instemmen in de toekomst': {
    veld: INGESTEMD,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van instemmen voor de aanvraag': {
    veld: INGESTEMD,
    tekst: 'Op die dag was er nog geen aanvraag. Kies een latere dag.',
  },
  'onbekende manier van instemmen': { veld: WEG, tekst: `Kies hoe de ${wie} instemde.` },
  'eerste dag is geen datum': { veld: EERSTE, tekst: 'Vul de eerste dag van het uitstel in.' },
  'eerste dag voor de dag van instemmen': {
    veld: EERSTE,
    tekst: `Het uitstel kan niet beginnen vóór de dag waarop de ${wie} instemde.`,
  },
  'eerste dag na het einde van de termijn': {
    veld: EERSTE,
    tekst: 'De beslistermijn is dan al voorbij. Uitstel kan alleen beginnen zolang ze loopt.',
  },
  'laatste dag is geen datum': { veld: LAATSTE, tekst: 'Vul de laatste dag van het uitstel in.' },
  'laatste dag voor de eerste dag': { veld: LAATSTE, tekst: 'De laatste dag ligt vóór de eerste dag.' },
  'laatste dag te ver weg': { veld: LAATSTE, tekst: 'Het uitstel duurt meer dan een jaar. Controleer het jaartal.' },
});

/** Eén keer uitstel in woorden, voor de consulent. */
export const uitstelInWoorden = (u: BeschikkingMetAanvraag['uitstel'][number], wie: Wie): string =>
  `${datum(u.eersteDag)} tot en met ${datum(u.laatsteDag)}. De ${wie} stemde in op ${datum(u.ingestemdOp)}, ${WEGNAMEN[u.weg].toLowerCase()}.`;

export function Uitstelformulier({
  wie,
  einddatum,
  vastleggen,
  onVeranderd,
}: {
  /** Wie met het uitstel instemde. */
  wie: Wie;
  /** Het einde van de beslistermijn zoals het nu is; null als het niet te bepalen is. */
  einddatum: string | null;
  vastleggen: (invoer: {
    ingestemdOp: string;
    weg: Uitstelweg;
    eersteDag: string;
    laatsteDag: string;
  }) => Promise<Formulieruitkomst<{ uitersteDatum: string | null }>>;
  onVeranderd: (tekst: string) => Promise<void>;
}) {
  const [ingestemdOp, zetIngestemdOp] = useState('');
  const [weg, zetWeg] = useState<Uitstelweg>();
  const [eersteDag, zetEersteDag] = useState('');
  const [laatsteDag, zetLaatsteDag] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const vast = bezig || vraag;
  const fouten = foutenVoor(wie);
  const foutBij = (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined);
  const zet = (doe: (waarde: string) => void) => (waarde: string) => {
    if (!vast) doe(waarde);
  };

  function wijs(reden: string): void {
    const gevonden = fouten[reden];
    zetVeldfout(gevonden);
    if (gevonden) focusNa(gevonden.veld);
  }

  function controleer(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (vast) return;
    zetVeldfout(undefined);
    zetFout('');
    if (ingestemdOp === '') return wijs('dag van instemmen is geen datum');
    if (weg === undefined) return wijs('onbekende manier van instemmen');
    if (eersteDag === '') return wijs('eerste dag is geen datum');
    if (laatsteDag === '') return wijs('laatste dag is geen datum');
    zetVraag(true);
  }

  async function ja() {
    if (bezig || weg === undefined) return;
    zetBezig(true);
    const uitkomst = await vastleggen({ ingestemdOp, weg, eersteDag, laatsteDag });
    if ('gelukt' in uitkomst) {
      const { uitersteDatum } = uitkomst.gelukt;
      zetIngestemdOp('');
      zetWeg(undefined);
      zetEersteDag('');
      zetLaatsteDag('');
      await onVeranderd(
        uitersteDatum === null
          ? 'Het uitstel is vastgelegd. De nieuwe uiterste beslisdatum is nog niet te bepalen.'
          : `Het uitstel is vastgelegd. De gemeente beslist nu uiterlijk op ${datum(uitersteDatum)}.`,
      );
    } else if (fouten[uitkomst.reden]) wijs(uitkomst.reden);
    else {
      zetFout(uitkomst.tekst);
      focusNa(INGESTEMD);
    }
    zetVraag(false);
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        Stemde de {wie} er schriftelijk mee in dat de gemeente later beslist? Dan staat de beslistermijn op de
        afgesproken dagen stil (Awb, art. 4:15 lid 2 onder a). Zonder die instemming loopt ze door.
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form
        {...telt(wie === 'ouder' ? 'jeugduitstel' : 'uitstel')}
        noValidate
        aria-label="Uitstel vastleggen"
        onSubmit={controleer}
      >
        <Datumveld
          id={INGESTEMD}
          label={`Dag waarop de ${wie} instemde`}
          fout={foutBij(INGESTEMD)}
          waarde={ingestemdOp}
          onWijzig={zet(zetIngestemdOp)}
        />
        <div id={WEG} tabIndex={-1}>
          <Keuzegroep
            id="uitstel-weg"
            legenda={`Hoe stemde de ${wie} in?`}
            fout={foutBij(WEG)}
            opties={UITSTELWEGEN.map((w) => ({ waarde: w, label: WEGNAMEN[w] }))}
            gekozen={weg}
            onKies={(gekozen) => {
              if (!vast) zetWeg(gekozen);
            }}
          />
        </div>
        <Veldenrij>
          <Datumveld
            id={EERSTE}
            label="Eerste dag van het uitstel"
            fout={foutBij(EERSTE)}
            waarde={eersteDag}
            onWijzig={zet(zetEersteDag)}
          />
          <Datumveld
            id={LAATSTE}
            label="Laatste dag van het uitstel"
            fout={foutBij(LAATSTE)}
            waarde={laatsteDag}
            onWijzig={zet(zetLaatsteDag)}
          />
        </Veldenrij>
        {!vraag && (
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Uitstel vastleggen
          </Button>
        )}
      </form>
      {vraag && weg !== undefined && (
        <Bevestiging
          kop="Het uitstel vastleggen?"
          niveau={3}
          ja="Ja, leg het uitstel vast"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(INGESTEMD);
          }}
        >
          Je legt vast dat de {wie} op {datum(ingestemdOp)} instemde, {WEGNAMEN[weg].toLowerCase()}. De beslistermijn
          staat stil van {datum(eersteDag)} tot en met {datum(laatsteDag)}.{' '}
          {einddatum !== null && `Nu is de uiterste beslisdatum ${datum(einddatum)}; die schuift op. `}
          Dit kan niet worden teruggedraaid.
        </Bevestiging>
      )}
    </>
  );
}
