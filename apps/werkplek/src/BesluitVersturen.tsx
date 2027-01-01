import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useState } from 'react';
import { type Beschikkingbrief, legVerzendingVast, openBrief, type Uitkomst } from './bff/besluit';
import { NietBehandelenregels } from './Aanvulkaart';
import { Grondenregels } from './Afwijzingvelden';
import { Briefkaart } from './Briefkaart';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';
import { VERZENDDAG, Verzendingformulier } from './Verzendingformulier';
import { TOEWIJZINGFOUTEN } from './toewijzingfouten';

// Een vastgestelde beschikking per post versturen (R-030; ADR-0037), voor een inwoner die niet instemde met berichten via
// Mijn Wmo. De consulent opent de brief, drukt hem af en legt vast wanneer hij op de post ging; het systeem verstuurt zelf
// niets. Vrije tekst over de inwoner: niets in browseropslag of in een log.

type Geweigerd = Exclude<Uitkomst<unknown>, { gelukt: unknown }>;

/** De dag klopt niet: de zin bij het veld, bij de vaste reden van de API. */
const DAGFOUTEN: Record<string, string> = {
  'verzenddag is geen datum': 'Vul de dag in waarop de brief op de post ging.',
  'verzenddag in de toekomst': 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.',
  'verzenddag voor het vaststellen': 'Op die dag was de beschikking nog niet vastgesteld.',
};

function waarom(u: Geweigerd): string {
  if (u.status === 404) return 'Deze melding is niet gevonden of niet (meer) aan jou toegewezen.';
  if (u.status === 503)
    return `De melding is even bezet. Probeer het ${u.opnieuwNa === null ? 'zo' : `over ${u.opnieuwNa} seconden`} opnieuw.`;
  if (u.status === 409)
    return u.reden === 'al bekendgemaakt'
      ? 'De verzending is al vastgelegd.'
      : 'De beschikking is nog niet vastgesteld. Vernieuw de pagina om de stand te zien.';
  return TOEWIJZINGFOUTEN[u.reden] ?? 'Probeer het opnieuw.';
}

type Versturenprops = {
  melding: string;
  /** Na een afwijzing en na niet behandelen krijgt geen aanbieder iets (R-088, R-090). */
  zonderAanbieder: boolean;
  /** De beschikking is bekendgemaakt, nu of eerder al: het scherm haalt haar opnieuw op. */
  onVerstuurd: (tekst: string) => Promise<void>;
};

export function BesluitVersturen(props: Versturenprops) {
  return (
    <>
      <Brief melding={props.melding} />
      <Verzending {...props} />
    </>
  );
}

function Brief({ melding }: { melding: string }) {
  return (
    <Briefkaart
      titel="Brief afdrukken"
      wie="inwoner"
      uitleg={
        <Paragraph>
          De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de beschikking daarom per post. In de brief
          staat wat is vastgesteld; je kunt er niets aan veranderen.
        </Paragraph>
      }
      openen={async () => {
        const uitkomst = await openBrief(melding);
        return 'gelukt' in uitkomst
          ? { brief: uitkomst.gelukt }
          : { fout: `De brief is niet geopend. ${waarom(uitkomst)}` };
      }}
    >
      {(brief, kopId) => <Brieftekst brief={brief} kopId={kopId} />}
    </Briefkaart>
  );
}

function Brieftekst({ brief, kopId }: { brief: Beschikkingbrief; kopId: string }) {
  return (
    <>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(brief.dagtekening)}
        <br />
        Zaaknummer: {brief.zaaknummer}
      </Paragraph>
      <Heading level={3} id={kopId}>
        Besluit op uw aanvraag
      </Heading>
      <Paragraph>{brief.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Aanvraagdatum</dt>
        <dd>{datum(brief.aanvraagdatum)}</dd>
        {brief.uitkomst === 'afwijzing' && (
          <>
            <dt>Afgewezen</dt>
            <dd>{brief.voorziening.naam}</dd>
            <Grondenregels wet="Wmo 2015" gronden={brief.gronden} gevraagd={brief.gevraagd} inDeBrief />
          </>
        )}
        {brief.uitkomst === 'niet behandelen' && (
          <>
            <dt>Niet behandeld</dt>
            <dd>{brief.voorziening.naam}</dd>
            <NietBehandelenregels tekst={brief} />
          </>
        )}
        {brief.uitkomst === 'toekenning in natura' && (
          <>
            <dt>Toegekend</dt>
            <dd>{brief.voorziening.naam}, in natura</dd>
            <dt>Omvang</dt>
            <dd>
              {brief.omvang.volume} {brief.omvang.eenheid} {brief.omvang.frequentie}
            </dd>
            <dt>Periode</dt>
            <dd>
              {datum(brief.ingangsdatum)} tot en met {datum(brief.einddatum)}
            </dd>
          </>
        )}
        <dt>Waarom wij dit besluiten</dt>
        <dd className="uitvoeringsplatform-vrije-tekst">{brief.motivering}</dd>
        {brief.verslag && (
          <>
            <dt>Verslag van het onderzoek</dt>
            <dd>
              versie {brief.verslag.versie}, verstrekt op {tijdstip(brief.verslag.verstrektOp)}
            </dd>
          </>
        )}
        <dt>Wettelijk voorschrift</dt>
        <dd>{brief.wettelijkVoorschrift}</dd>
        <dt>Bezwaar</dt>
        <dd>{brief.rechtsmiddelen}</dd>
      </dl>
      <Paragraph>{brief.namens}</Paragraph>
      <Paragraph>{brief.mandaatbesluit}</Paragraph>
    </>
  );
}

function Verzending({ melding, zonderAanbieder, onVerstuurd }: Versturenprops) {
  const [bezig, zetBezig] = useState(false);
  const [dagfout, zetDagfout] = useState<string>();
  const [fout, zetFout] = useState('');
  const focusNa = useFocusNa();

  function bijDeDag(reden: string): void {
    zetDagfout(DAGFOUTEN[reden]);
    focusNa(VERZENDDAG);
  }

  async function vastleggen(dag: string) {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    zetDagfout(undefined);
    const uitkomst = await legVerzendingVast(melding, dag);
    if ('gelukt' in uitkomst) {
      await onVerstuurd(`Vastgelegd: de beschikking is verstuurd op ${datum(dag)}. Daarmee is ze bekendgemaakt.`);
    } else if (uitkomst.reden === 'al bekendgemaakt') {
      await onVerstuurd(waarom(uitkomst));
    } else if (uitkomst.reden in DAGFOUTEN) {
      bijDeDag(uitkomst.reden);
    } else {
      zetFout(`De verzending is niet vastgelegd. ${waarom(uitkomst)}`);
      // De vraag om een bevestiging verdwijnt; terug naar het formulier, met de fout erboven.
      focusNa(VERZENDDAG);
    }
    zetBezig(false);
  }

  return (
    <Verzendingformulier
      verstuurd="de beschikking"
      {...(zonderAanbieder && { gevolg: 'Vanaf de dag erna loopt de termijn van zes weken voor bezwaar.' })}
      bezig={bezig}
      fout={dagfout}
      mededeling={
        fout && (
          <Mededeling soort="fout" rol="alert">
            {fout}
          </Mededeling>
        )
      }
      onLeeg={() => bijDeDag('verzenddag is geen datum')}
      onVastleggen={vastleggen}
    />
  );
}
