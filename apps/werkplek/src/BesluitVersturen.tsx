import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useState } from 'react';
import { type Beschikkingbrief, legVerzendingVast, openBrief, type Uitkomst } from './bff/besluit';
import { useFocusNa } from './focus-na';
import { datum, tijdstip } from './opmaak';
import { VERZENDDAG, Verzendingformulier } from './Verzendingformulier';
import './besluitbrief.css';

// Een vastgestelde beschikking per post versturen (R-030; ADR-0037), voor een inwoner die niet instemde met berichten via
// Mijn Wmo. De consulent opent de brief, drukt hem af en legt vast wanneer hij op de post ging; het systeem verstuurt zelf
// niets. Het openen staat in de audittrail, dus de brief komt er pas na een klik. Vrije tekst over de inwoner: niets in
// browseropslag of in een log.

const BRIEF = 'besluitbrief';

type Geweigerd = Exclude<Uitkomst<unknown>, { gelukt: unknown }>;

/** De dag klopt niet: de zin bij het veld, bij de vaste reden van de API. */
const DAGFOUTEN: Record<string, string> = {
  'verzenddag is geen datum': 'Vul de dag in waarop de brief op de post ging.',
  'verzenddag in de toekomst': 'De dag ligt in de toekomst. Leg de verzending pas vast als de brief op de post is.',
  'verzenddag voor het vaststellen': 'Op die dag was de beschikking nog niet vastgesteld.',
};

/** De aanbieder kan zijn toewijzing niet krijgen; dan is er ook niets vastgelegd. */
const TOEWIJZINGFOUTEN: Record<string, string> = {
  'cliënt zonder BSN': 'Van de inwoner is geen BSN bekend. Zonder BSN kan er geen toewijzing naar de aanbieder.',
  'cliënt niet in de BRP':
    'De inwoner is niet gevonden in de BRP. Zonder die gegevens kan er geen toewijzing naar de aanbieder.',
  'gemeente niet ingesteld': 'Voor deze gemeente is het berichtenverkeer nog niet ingesteld.',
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
  const [brief, zetBrief] = useState<Beschikkingbrief>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  async function openen() {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    const uitkomst = await openBrief(melding);
    zetBezig(false);
    if ('gelukt' in uitkomst) {
      zetBrief(uitkomst.gelukt);
      focusNa(BRIEF);
      return;
    }
    // Een brief die eerder openging, blijft niet staan als hij nu niet meer mag.
    zetBrief(undefined);
    zetFout(`De brief is niet geopend. ${waarom(uitkomst)}`);
  }

  return (
    <Kaart titel="Brief afdrukken">
      <Paragraph>
        De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de beschikking daarom per post. In de brief staat
        wat is vastgesteld; je kunt er niets aan veranderen.
      </Paragraph>
      <Paragraph>In de brief staat geen adres. Zoek het adres van de inwoner op in de BRP.</Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <div className="uitvoeringsplatform-verslag__knoppen">
        <Button purpose={brief ? 'secondary' : 'primary'} disabled={bezig} onClick={() => void openen()}>
          Brief openen
        </Button>
        {brief && (
          <Button purpose="primary" onClick={() => window.print()}>
            Brief afdrukken
          </Button>
        )}
      </div>
      {brief && <Briefpapier brief={brief} />}
    </Kaart>
  );
}

function Briefpapier({ brief }: { brief: Beschikkingbrief }) {
  const KOP = `${BRIEF}-kop`;
  const { volume, eenheid, frequentie } = brief.omvang;
  return (
    <article id={BRIEF} tabIndex={-1} className="besluitbrief" aria-labelledby={KOP}>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(brief.dagtekening)}
        <br />
        Zaaknummer: {brief.melding}
      </Paragraph>
      <Heading level={3} id={KOP}>
        Besluit op uw aanvraag
      </Heading>
      <Paragraph>{brief.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Aanvraagdatum</dt>
        <dd>{datum(brief.aanvraagdatum)}</dd>
        <dt>Toegekend</dt>
        <dd>{brief.voorziening.naam}, in natura</dd>
        <dt>Omvang</dt>
        <dd>
          {volume} {eenheid} {frequentie}
        </dd>
        <dt>Periode</dt>
        <dd>
          {datum(brief.ingangsdatum)} tot en met {datum(brief.einddatum)}
        </dd>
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
    </article>
  );
}

function Verzending({ melding, onVerstuurd }: Versturenprops) {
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
    }
    zetBezig(false);
  }

  return (
    <Verzendingformulier
      verstuurd="de beschikking"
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
