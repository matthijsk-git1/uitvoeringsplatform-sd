import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { type Besluitbrief, legVerzendingVast, openBesluitbrief } from './bff/jeugdbesluit';
import { useFocusNa } from './focus-na';
import { omvangInWoorden } from './Jeugdbesluitdelen';
import { type Handelprops, useHandeling } from './Jeugdhandeling';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { datum } from './opmaak';
import './besluitbrief.css';

// Een vastgesteld besluit per post versturen (R-043 van jeugd), voor een ouder die niet instemde met berichten via het portaal. De
// consulent opent de brief, drukt hem af en legt vast wanneer hij op de post ging; het systeem verstuurt zelf niets. Het openen
// toetst het gezag opnieuw en staat in de audittrail, dus de brief komt er pas na een klik. Vrije tekst over een kind: niets in
// browseropslag of in een log.

const BRIEF = 'besluitbrief';
const OPENEN = 'brief-openen';
const DAG = 'verzenddag';

type Versturenprops = { aanvraag: string; onAfloop: Handelprops['onAfloop'] };

export function JeugdBesluitVersturen({ aanvraag, onAfloop }: Versturenprops) {
  return (
    <>
      <Brief aanvraag={aanvraag} />
      <Verzending aanvraag={aanvraag} onAfloop={onAfloop} />
    </>
  );
}

function Brief({ aanvraag }: { aanvraag: string }) {
  const [brief, zetBrief] = useState<Besluitbrief>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  async function openen() {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    const nietGedaan = 'De brief is niet geopend';
    const uitkomst = await openBesluitbrief(aanvraag).catch(() => undefined);
    zetBezig(false);
    if (uitkomst?.soort === 'gedaan') {
      zetBrief(uitkomst.antwoord);
      return focusNa(BRIEF);
    }
    // Een brief die eerder openging, blijft niet staan als hij nu niet meer mag.
    zetBrief(undefined);
    if (uitkomst === undefined) return zetFout(`${nietGedaan}. Probeer het opnieuw.`);
    if (uitkomst.soort === 'ongeldig') {
      return zetFout(`${nietGedaan}. ${waaromNietVaststellen(uitkomst.reden)} Verstuur het besluit nu niet.`);
    }
    zetFout(weigering(aanvraag, uitkomst, nietGedaan));
  }

  return (
    <Kaart titel="Brief afdrukken">
      <Paragraph>
        Bij het openen vraagt het systeem de gezagsbron opnieuw of de ouder nu het gezag heeft. In de brief staat wat is
        vastgesteld; je kunt er niets aan veranderen.
      </Paragraph>
      <Paragraph>In de brief staat geen adres. Zoek het adres van de ouder op in de BRP.</Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      <div className="uitvoeringsplatform-verslag__knoppen">
        <Button id={OPENEN} purpose={brief ? 'secondary' : 'primary'} disabled={bezig} onClick={() => void openen()}>
          Brief openen
        </Button>
        {brief && (
          <Button purpose="primary" onClick={() => window.print()}>
            Brief afdrukken
          </Button>
        )}
      </div>
      {brief && <Besluitbriefpapier brief={brief} />}
    </Kaart>
  );
}

function Besluitbriefpapier({ brief }: { brief: Besluitbrief }) {
  const KOP = `${BRIEF}-kop`;
  return (
    <article id={BRIEF} tabIndex={-1} className="besluitbrief" aria-labelledby={KOP}>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(brief.dagtekening)}
        <br />
        Aanvraag: {brief.aanvraag}
      </Paragraph>
      <Heading level={3} id={KOP}>
        Besluit op uw aanvraag voor jeugdhulp
      </Heading>
      <Paragraph>{brief.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Kind</dt>
        <dd>{brief.kind}</dd>
        <dt>Voorziening</dt>
        <dd>{brief.voorziening}</dd>
        <dt>Aanbieder</dt>
        <dd>{brief.aanbieder}</dd>
        <dt>Omvang</dt>
        <dd>{omvangInWoorden(brief.omvang)}</dd>
        <dt>Periode</dt>
        <dd>
          {datum(brief.ingangsdatum)} tot en met {datum(brief.einddatum)}
        </dd>
        <dt>Waarom wij dit besluiten</dt>
        <dd className="uitvoeringsplatform-vrije-tekst">{brief.motivering}</dd>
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

function Verzending({ aanvraag, onAfloop }: Versturenprops) {
  const [dag, zetDag] = useState('');
  const [vraag, zetVraag] = useState(false);
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(aanvraag, onAfloop);
  const focusNa = useFocusNa();
  const nietGedaan = 'De verzending is niet vastgelegd';

  function vastleggen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (dag !== '') return zetVraag(true);
    const reden = 'verzenddag is geen datum';
    void doe(() => Promise.resolve({ soort: 'ongeldig', reden, ontbreekt: [] }), { gedaan: '', nietGedaan });
  }

  async function ja() {
    await doe(() => legVerzendingVast(aanvraag, dag), {
      gedaan: `Vastgelegd: het besluit is verstuurd op ${datum(dag)}. Daarmee is het bekendgemaakt.`,
      nietGedaan,
    });
    zetVraag(false);
  }

  return (
    <Kaart titel="Verzending vastleggen">
      <Paragraph>
        Leg dit vast als de brief op de post is. Vanaf de dag erna loopt de termijn van zes weken voor bezwaar, en de
        aanbieder krijgt dan pas de toewijzing.
      </Paragraph>
      {melding}
      <form ref={formulier} noValidate onSubmit={vastleggen} aria-label="Verzending">
        <div data-veld="dag">
          <Veld id={DAG} label="Dag waarop de brief is verstuurd" fout={foutBij('dag')}>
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
        </div>
        {!vraag && (
          <Button type="submit" purpose="primary" disabled={bezig}>
            Verzending vastleggen
          </Button>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop="Is het besluit verstuurd?"
          niveau={3}
          ja="Ja, het besluit is verstuurd"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(DAG);
          }}
        >
          Je legt vast dat de brief op {datum(dag)} op de post ging. Dit kan niet worden teruggedraaid.
        </Bevestiging>
      )}
    </Kaart>
  );
}
