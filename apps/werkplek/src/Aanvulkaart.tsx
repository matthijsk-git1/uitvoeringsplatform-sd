import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  type Aanvulbrief,
  type Aanvulling,
  type Aanvulvraag,
  REACTIEWEGEN,
  type Reactieweg,
  type Stukinvoer,
} from './bff/besluit';
import type { Formulieruitkomst, Veldfout } from './besluitweigering';
import type { Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { telt } from './gebruik';
import { Datumveld } from './Invoervelden';
import { datum } from './opmaak';
import { type Reactietaal, WEGNAMEN } from './Reactiekaart';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// De aanvrager om een aanvulling vragen (R-090, en R-094 van jeugd; ADR-0055): de consulent vraagt één keer om wat er ontbreekt, en legt per stuk vast
// dat het er is. Zolang de gemeente wacht, staat de beslistermijn stil. Komt het niet op tijd, dan kan de gemeente besluiten de aanvraag niet te
// behandelen. De stand en de dagen komen uit de API. Wat er ontbreekt, is vrije tekst over een inwoner: niets in browseropslag of in een log.

/** De kaart; het blok "Eerst nodig" verwijst ernaar. */
export const AANVULLING = 'aanvulling';
const UITERLIJK = 'aanvulling-uiterlijk';
const STUK = 'aanvulling-stuk-keuze';
const DAG = 'aanvulling-dag';
const WEG = 'aanvulling-weg-keuze';
const ontbreektVeld = (plek: number): string => `aanvulling-ontbreekt-${plek}`;

/** De grenzen van de API (`afwijzen/domain/aanvulling.ts`). */
export const STUK_MAX = 200;
export const STUKKEN_MAX = 10;

/** Bij Jeugd telt een vraag per post pas als de brief is geopend (R-094 van jeugd). */
export type GetoondeAanvulling = Aanvulling & { verstuurd?: boolean; opnieuw?: boolean };

/** Kreeg de aanvrager de vraag? */
const isGesteld = (a: GetoondeAanvulling): boolean => a.verstuurd !== false;
const ontbrekend = (a: Aanvulling) => a.stukken.filter((s) => s.ontvangenOp === null);

/** Wat er is gevraagd en wat er binnenkwam; ook voor de toetser, de besluitvormer en na het besluit. */
export function Aanvulregels({ taal, aanvulling: a }: { taal: Reactietaal; aanvulling: GetoondeAanvulling }) {
  const wacht = a.stand === 'wacht';
  return (
    <dl className="uitvoeringsplatform-gegevens">
      <dt>Gevraagd op</dt>
      <dd>
        {datum(a.gevraagdOp)}, {a.kanaal === 'portaal' ? `als bericht in ${taal.portaal}` : 'per post'}
        {!isGesteld(a) && '. De brief met de vraag is nog niet geopend, dus de vraag telt nog niet.'}
      </dd>
      <dt>{wacht ? 'Aanvullen kan tot en met' : 'Aanvullen kon tot en met'}</dt>
      <dd>{datum(a.uiterlijk)}</dd>
      <dt>Wat er ontbrak</dt>
      <dd>
        <ul>
          {a.stukken.map((s) => (
            <li key={s.stuk}>
              <span className="uitvoeringsplatform-vrije-tekst">{s.omschrijving}</span>:{' '}
              {s.ontvangenOp === null || s.weg === null
                ? 'nog niet ontvangen'
                : `ontvangen op ${datum(s.ontvangenOp)}, ${WEGNAMEN[s.weg].toLowerCase()}`}
            </li>
          ))}
        </ul>
      </dd>
    </dl>
  );
}

/** De aanvulling voor wie toetst of vaststelt: alleen lezen. */
export const AanvullingLezen = ({
  taal,
  aanvulling: a,
  nietBehandelen,
}: {
  taal: Reactietaal;
  aanvulling: GetoondeAanvulling;
  /** Stelt de consulent voor de aanvraag niet te behandelen? Dat besluit heeft een eigen laatste dag. */
  nietBehandelen: boolean;
}) => (
  <Kaart titel="Aanvulling van de aanvraag">
    <Aanvulregels taal={taal} aanvulling={a} />
    {nietBehandelen && a.nietBehandelenTotEnMet !== null && (
      <Paragraph>
        Het besluit om de aanvraag niet te behandelen moet uiterlijk op {datum(a.nietBehandelenTotEnMet)} bekend zijn
        (Awb, art. 4:5 lid 4).
      </Paragraph>
    )}
  </Kaart>
);

/** Bij de brief: een besluit om niet te behandelen per post is pas bekend op de dag van versturen (B-007 art. 4:5 lid 4). Niets bij een ander besluit. */
export const VerstuurUiterlijk = ({
  nietBehandelen,
  aanvulling,
}: {
  nietBehandelen: boolean;
  aanvulling: Pick<GetoondeAanvulling, 'nietBehandelenTotEnMet'> | null;
}) =>
  nietBehandelen &&
  aanvulling !== null &&
  aanvulling.nietBehandelenTotEnMet !== null && (
    <Mededeling>
      <strong>Verstuur deze brief uiterlijk op {datum(aanvulling.nietBehandelenTotEnMet)}.</strong> Een besluit om een
      aanvraag niet te behandelen moet binnen vier weken na de laatste dag om aan te vullen bekend zijn (Algemene wet
      bestuursrecht, art. 4:5).
    </Mededeling>
  );

/** Hoe de vraag ervoor staat en wat de consulent nu kan, in een paar zinnen. */
export function aanvulstand({
  taal,
  aanvulling: a,
  staatStil,
}: {
  taal: Reactietaal;
  aanvulling: GetoondeAanvulling;
  /** Staat de beslistermijn nu stil? Niet als ze al voorbij was toen de gemeente het vroeg. */
  staatStil: boolean;
}): string {
  if (a.opnieuw === true)
    return `De brief met de vraag is niet op tijd geopend. De ${taal.wie} kreeg de vraag dus niet. Vraag het opnieuw, onder Minder vaak nodig.`;
  if (!isGesteld(a)) return 'Open de brief met de vraag en verstuur haar. Pas vanaf die dag telt de vraag.';
  if (a.stand === 'compleet') return 'Alles is er. De gemeente wacht nergens meer op.';
  if (a.stand === 'wacht')
    return `De gemeente wacht tot en met ${datum(a.uiterlijk)}. ${staatStil ? 'Zolang staat de beslistermijn stil. ' : ''}Is alles er eerder, dan kun je eerder beslissen.`;
  return `De laatste dag is voorbij, en niet alles is er. ${
    a.nietBehandelenTotEnMet === null
      ? 'Besluiten om de aanvraag niet te behandelen kan niet meer. Beslis met wat er is.'
      : `Beslis met wat er is, of besluit de aanvraag niet te behandelen. Zo’n besluit moet uiterlijk op ${datum(a.nietBehandelenTotEnMet)} bekend zijn (Awb, art. 4:5 lid 4).`
  }`;
}

/** De vraag in het blok "Eerst nodig"; niets als alles er is, of als het besluit al bij een ander ligt. */
export function puntBijDeAanvulling(
  invoer: Omit<Parameters<typeof aanvulstand>[0], 'aanvulling'> & { aanvulling: GetoondeAanvulling | null },
  /** Ligt het besluit nog bij de consulent? */
  bijDeConsulent: boolean,
  actie: Punt['actie'],
): Punt[] {
  const { aanvulling: a } = invoer;
  if (a === null || a.stand === 'compleet' || (!bijDeConsulent && a.stand !== 'wacht')) return [];
  const wacht = isGesteld(a) && a.stand === 'wacht';
  return [
    {
      sleutel: 'aanvulling',
      soort: wacht ? 'informatie' : 'aandacht',
      naam: wacht
        ? 'wacht op een aanvulling'
        : isGesteld(a)
          ? 'de aanvulling kwam niet op tijd'
          : 'de vraag om een aanvulling is nog niet verstuurd',
      tekst: aanvulstand({ ...invoer, aanvulling: a }),
      ...(actie === undefined ? {} : { actie }),
    },
  ];
}

interface Handelprops {
  taal: Reactietaal;
  /** Ligt er een aanbieding bij de toetser of de besluitvormer? Die vervalt als er iets binnenkomt. */
  aangeboden: boolean;
  /** Er is iets vastgelegd: het scherm haalt de stand opnieuw op. */
  onVeranderd: (tekst: string) => Promise<void>;
}

/** Staat er vanaf de vraag. De vraag zelf stelt de consulent onder "Minder vaak nodig" (`AanvullingVragen`). */
export function Aanvulkaart({
  aanvulling: a,
  staatStil,
  legVast,
  brief,
  ...props
}: Handelprops & {
  aanvulling: GetoondeAanvulling;
  staatStil: boolean;
  legVast: (invoer: Stukinvoer) => Promise<Formulieruitkomst<{ stand: Aanvulling['stand'] }>>;
  /** De vraag om af te drukken. */
  brief: ReactNode;
}) {
  const metBrief = a.kanaal === 'post' && a.stand === 'wacht' && a.opnieuw !== true;
  return (
    <>
      <div id={AANVULLING} tabIndex={-1}>
        <Kaart titel="Aanvulling van de aanvraag">
          <Paragraph>{aanvulstand({ taal: props.taal, aanvulling: a, staatStil })}</Paragraph>
          <Aanvulregels taal={props.taal} aanvulling={a} />
          {isGesteld(a) && ontbrekend(a).length > 0 && (
            <StukVastleggen key={ontbrekend(a).length} {...props} aanvulling={a} legVast={legVast} />
          )}
        </Kaart>
      </div>
      {metBrief && brief}
    </>
  );
}

const VRAAGFOUTEN: Readonly<Record<string, Veldfout>> = {
  'geen stuk ingevuld': { veld: ontbreektVeld(0), tekst: 'Schrijf op wat er ontbreekt.' },
  'te veel stukken': { veld: ontbreektVeld(0), tekst: `Vraag om hoogstens ${STUKKEN_MAX} dingen.` },
  'stuk te lang': { veld: ontbreektVeld(0), tekst: `De tekst is te lang: hoogstens ${STUK_MAX} tekens.` },
  'stuk dubbel': { veld: ontbreektVeld(0), tekst: 'Hier staat twee keer hetzelfde. Haal er een weg.' },
  'uiterste dag is geen datum': { veld: UITERLIJK, tekst: 'Vul de laatste dag in om aan te vullen.' },
  'uiterste dag niet na vandaag': { veld: UITERLIJK, tekst: 'Kies een dag na vandaag.' },
  'uiterste dag te ver weg': { veld: UITERLIJK, tekst: 'Kies een dag binnen acht weken.' },
};

/** Bij welk veld een te lang of dubbel stuk staat; de API zegt niet welk het is. */
function plekVanDeFout(stukken: readonly string[], reden: string): number {
  const gelezen = stukken.map((s) => s.trim().toLowerCase());
  const plek =
    reden === 'stuk te lang'
      ? gelezen.findIndex((s) => s.length > STUK_MAX)
      : reden === 'stuk dubbel'
        ? gelezen.findIndex((s, i) => s !== '' && gelezen.indexOf(s) !== i)
        : 0;
  return Math.max(plek, 0);
}

export function AanvullingVragen({
  taal,
  hoe,
  vraag: stelVraag,
  onVeranderd,
}: Omit<Handelprops, 'aangeboden'> & {
  /** Hoe de vraag aankomt, voor de bevestiging. */
  hoe: string;
  vraag: (invoer: Aanvulvraag) => Promise<Formulieruitkomst<{ uiterlijk: string; kanaal: 'portaal' | 'post' }>>;
}) {
  const [stukken, zetStukken] = useState<readonly string[]>(['']);
  const [uiterlijk, zetUiterlijk] = useState('');
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const ingevuld = stukken.map((s) => s.trim()).filter((s) => s !== '');
  useWaarschuwBijVertrek(ingevuld.length > 0);
  const vast = bezig || vraag;
  const foutBij = (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined);

  function wijs(reden: string): void {
    const gevonden = VRAAGFOUTEN[reden];
    if (gevonden === undefined) return zetVeldfout(undefined);
    const veld = gevonden.veld === UITERLIJK ? UITERLIJK : ontbreektVeld(plekVanDeFout(stukken, reden));
    zetVeldfout({ ...gevonden, veld });
    focusNa(veld);
  }

  function controleer(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (vast) return;
    zetVeldfout(undefined);
    zetFout('');
    if (ingevuld.length === 0) return wijs('geen stuk ingevuld');
    if (ingevuld.some((s) => s.length > STUK_MAX)) return wijs('stuk te lang');
    if (uiterlijk === '') return wijs('uiterste dag is geen datum');
    zetVraag(true);
  }

  async function ja() {
    if (bezig) return;
    zetBezig(true);
    const uitkomst = await stelVraag({ stukken: ingevuld, uiterlijk });
    if ('gelukt' in uitkomst) {
      // Samen met de velden leeg: de bevestiging noemt de dag, en een lege dag is geen datum (LES-0041).
      zetVraag(false);
      zetStukken(['']);
      zetUiterlijk('');
      await onVeranderd(
        `De ${taal.wie} kan de aanvraag aanvullen tot en met ${datum(uitkomst.gelukt.uiterlijk)}. ${
          uitkomst.gelukt.kanaal === 'portaal'
            ? `De vraag staat als bericht in ${taal.portaal}.`
            : 'Druk de vraag hieronder af en verstuur haar per post.'
        }`,
      );
    } else if (VRAAGFOUTEN[uitkomst.reden]) wijs(uitkomst.reden);
    else {
      zetFout(uitkomst.tekst);
      focusNa(ontbreektVeld(0));
    }
    zetVraag(false);
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        Ontbreekt er iets dat je nodig hebt om te beslissen? Vraag de {taal.wie} erom. Dat kan één keer per aanvraag,
        dus vraag alles tegelijk. Zolang de gemeente wacht, staat de beslistermijn stil (Awb, art. 4:15). Komt het niet
        op tijd, dan kun je besluiten de aanvraag niet te behandelen (Awb, art. 4:5).
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form {...telt(taal.tel.vragen)} noValidate aria-label="Om een aanvulling vragen" onSubmit={controleer}>
        {stukken.map((stuk, i) => (
          <Veld
            // Een stuk heeft nog geen eigen kenmerk; de volgorde is die van het scherm.
            key={i}
            id={ontbreektVeld(i)}
            label={i === 0 ? 'Wat ontbreekt er?' : `Wat ontbreekt er nog meer? (${i + 1})`}
            uitleg={
              i === 0
                ? `De ${taal.wie} leest dit. ${taal.wie === 'ouder' ? 'Schrijf niets op over de andere ouder. ' : ''}Eén ding per veld, hoogstens ${STUK_MAX} tekens.`
                : undefined
            }
            fout={foutBij(ontbreektVeld(i))}
          >
            {(koppeling) => (
              <input
                {...koppeling}
                type="text"
                autoComplete="off"
                value={stuk}
                readOnly={vast}
                onChange={(e) => zetStukken(stukken.map((s, j) => (j === i ? e.target.value : s)))}
              />
            )}
          </Veld>
        ))}
        {stukken.at(-1)?.trim() !== '' && stukken.length < STUKKEN_MAX && !vraag && (
          <p>
            <Button
              type="button"
              purpose="secondary"
              disabled={bezig}
              onClick={() => {
                zetStukken([...stukken, '']);
                focusNa(ontbreektVeld(stukken.length));
              }}
            >
              Nog iets toevoegen
            </Button>
          </p>
        )}
        <Datumveld
          id={UITERLIJK}
          label="Laatste dag om aan te vullen"
          uitleg="Na vandaag, en binnen acht weken."
          fout={foutBij(UITERLIJK)}
          waarde={uiterlijk}
          onWijzig={(waarde) => {
            if (!vast) zetUiterlijk(waarde);
          }}
        />
        {!vraag && (
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Om een aanvulling vragen
          </Button>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={`De ${taal.wie} om een aanvulling vragen?`}
          niveau={3}
          ja="Ja, vraag om een aanvulling"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(ontbreektVeld(0));
          }}
        >
          Je vraagt om {ingevuld.length === 1 ? 'één ding' : `${ingevuld.length} dingen`}. De {taal.wie} kan de aanvraag
          aanvullen tot en met {datum(uiterlijk)}. {hoe} Je kunt de vraag daarna niet meer wijzigen, en niet nog eens
          stellen.
        </Bevestiging>
      )}
    </>
  );
}

const ontvangstfouten = (wie: Reactietaal['wie']): Readonly<Record<string, Veldfout>> => ({
  'stuk niet gevraagd': { veld: STUK, tekst: 'Kies wat er binnenkwam.' },
  'onbekende manier van ontvangen': { veld: WEG, tekst: 'Kies hoe het binnenkwam.' },
  'dag van ontvangen is geen datum': { veld: DAG, tekst: 'Vul de dag in waarop het binnenkwam.' },
  'dag van ontvangen in de toekomst': {
    veld: DAG,
    tekst: 'De dag ligt in de toekomst. Kies vandaag of een eerdere dag.',
  },
  'dag van ontvangen voor de vraag': {
    veld: DAG,
    tekst: `Op die dag had de ${wie} de vraag nog niet. Kies een latere dag.`,
  },
});

function StukVastleggen({
  taal,
  aanvulling,
  aangeboden,
  legVast,
  onVeranderd,
}: Handelprops & Pick<Parameters<typeof Aanvulkaart>[0], 'aanvulling' | 'legVast'>) {
  const fouten = ontvangstfouten(taal.wie);
  const open = ontbrekend(aanvulling);
  const enige = open.length === 1 ? open[0] : undefined;
  const [gekozen, zetGekozen] = useState<string>();
  const [dag, zetDag] = useState('');
  const [weg, zetWeg] = useState<Reactieweg>();
  const [veldfout, zetVeldfout] = useState<Veldfout>();
  const [fout, zetFout] = useState('');
  const [vraag, zetVraag] = useState(false);
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const stuk = enige ?? open.find((s) => String(s.stuk) === gekozen);
  const vast = bezig || vraag;
  const foutBij = (veld: string) => (veldfout?.veld === veld ? veldfout.tekst : undefined);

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
    if (stuk === undefined) return wijs('stuk niet gevraagd');
    if (dag === '') return wijs('dag van ontvangen is geen datum');
    if (weg === undefined) return wijs('onbekende manier van ontvangen');
    zetVraag(true);
  }

  async function ja() {
    if (bezig || stuk === undefined || weg === undefined) return;
    zetBezig(true);
    const uitkomst = await legVast({ stuk: stuk.stuk, dag, weg });
    if ('gelukt' in uitkomst) {
      await onVeranderd(
        `Vastgelegd wat er op ${datum(dag)} binnenkwam. ${
          uitkomst.gelukt.stand === 'compleet' ? 'De aanvraag is nu aangevuld.' : 'Er ontbreekt nog iets.'
        }`,
      );
    } else if (fouten[uitkomst.reden]) wijs(uitkomst.reden);
    else {
      zetFout(uitkomst.tekst);
      focusNa(DAG);
    }
    zetVraag(false);
    zetBezig(false);
  }

  return (
    <>
      <Heading level={3}>Vastleggen wat er binnenkwam</Heading>
      <Paragraph>
        Leg vast op welke dag het bij de gemeente binnenkwam. Ook iets van na de laatste dag kun je vastleggen.
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <form {...telt(taal.tel.vastleggen)} noValidate aria-label="Aanvulling vastleggen" onSubmit={controleer}>
        {enige === undefined ? (
          <div id={STUK} tabIndex={-1}>
            <Keuzegroep
              id="aanvulling-stuk"
              legenda="Wat kwam er binnen?"
              fout={foutBij(STUK)}
              opties={open.map((s) => ({ waarde: String(s.stuk), label: s.omschrijving }))}
              gekozen={gekozen}
              onKies={(waarde) => {
                if (!vast) zetGekozen(waarde);
              }}
            />
          </div>
        ) : (
          <Paragraph className="uitvoeringsplatform-vrije-tekst">Dit ontbreekt nog: {enige.omschrijving}</Paragraph>
        )}
        <Datumveld
          id={DAG}
          label="Dag waarop het binnenkwam"
          fout={foutBij(DAG)}
          waarde={dag}
          onWijzig={(waarde) => {
            if (!vast) zetDag(waarde);
          }}
        />
        <div id={WEG} tabIndex={-1}>
          <Keuzegroep
            id="aanvulling-weg"
            legenda="Hoe kwam het binnen?"
            fout={foutBij(WEG)}
            opties={REACTIEWEGEN.map((w) => ({ waarde: w, label: WEGNAMEN[w] }))}
            gekozen={weg}
            onKies={(waarde) => {
              if (!vast) zetWeg(waarde);
            }}
          />
        </div>
        {!vraag && (
          <Button type="submit" purpose="secondary" disabled={bezig}>
            Aanvulling vastleggen
          </Button>
        )}
      </form>
      {vraag && stuk !== undefined && weg !== undefined && (
        <Bevestiging
          kop="Vastleggen dat dit binnenkwam?"
          niveau={3}
          ja="Ja, leg dit vast"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(DAG);
          }}
        >
          “{stuk.omschrijving}” kwam binnen op {datum(dag)}, {WEGNAMEN[weg].toLowerCase()}.{' '}
          {enige !== undefined && 'Daarna is de aanvraag aangevuld. '}
          {aangeboden && 'Het besluit is al aangeboden: je controleert het daarna en biedt het opnieuw aan. '}
          Dit kan niet worden teruggedraaid.
        </Bevestiging>
      )}
    </>
  );
}

/** De tekst van de brief met de vraag; het domein zet erbij om welke aanvraag het gaat. */
export function Aanvulbrieftekst({
  brief,
  onderwerp,
  kopId,
}: {
  brief: Omit<Aanvulbrief, 'aanvraagdatum' | 'voorziening'>;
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
        Wij hebben nog iets van u nodig
      </Heading>
      <Paragraph>{onderwerp}</Paragraph>
      <Paragraph>{brief.aanleiding}</Paragraph>
      <ul>
        {brief.stukken.map((stuk) => (
          <li key={stuk}>{stuk}</li>
        ))}
      </ul>
      <Paragraph>{brief.hoe}</Paragraph>
      <Paragraph>{brief.termijn}</Paragraph>
      <Paragraph>{brief.gevolg}</Paragraph>
    </>
  );
}

export const NIET_BEHANDELEN_KAN_NIET =
  'De aanvraag niet behandelen kan alleen als de gemeente om een aanvulling vroeg, niet alles er is, en de vier weken na de laatste dag niet voorbij zijn (Awb, art. 4:5).';
export const AANVULLING_ONTVANGEN =
  'Na het aanbieden kwam er een aanvulling van de aanvraag binnen. Lees haar, controleer het concept en bied het opnieuw aan.';

/** Onder de keuze voor niet behandelen: wat de consulent zelf niet hoeft te schrijven. */
export const NietBehandelenUitleg = ({ wie }: { wie: Reactietaal['wie'] }) => (
  <Mededeling soort="neutraal">
    In het besluit zet het systeem wat er ontbreekt, wanneer de gemeente erom vroeg, en dat de {wie} opnieuw een
    aanvraag kan doen. Schrijf in de motivering waarom de gemeente zonder dit niet kan beslissen.
  </Mededeling>
);

/** Wat er in een besluit staat om de aanvraag niet te behandelen, als regels van een lijst met gegevens. */
export const NietBehandelenregels = ({
  tekst,
}: {
  tekst: { ontbreekt: readonly string[]; gevraagdOp: string; uiterlijk: string; nieuweAanvraag: string };
}) => (
  <>
    <dt>Wat er ontbreekt</dt>
    <dd>
      <ul>
        {tekst.ontbreekt.map((stuk) => (
          <li key={stuk}>{stuk}</li>
        ))}
      </ul>
    </dd>
    <dt>Gevraagd op</dt>
    <dd>{datum(tekst.gevraagdOp)}</dd>
    <dt>Aanvullen kon tot en met</dt>
    <dd>{datum(tekst.uiterlijk)}</dd>
    <dt>Opnieuw aanvragen</dt>
    <dd>{tekst.nieuweAanvraag}</dd>
  </>
);
