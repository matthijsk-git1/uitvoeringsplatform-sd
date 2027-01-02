import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useState } from 'react';
import { type Besluitbrief, legVerzendingVast, openBesluitbrief, openBriefAanOuder } from './bff/jeugdbesluit';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import type { Gezagsdrager } from './bff/verwijzing';
import { NietBehandelenregels } from './Aanvulkaart';
import { Grondenregels } from './Afwijzingvelden';
import { useFocusNa } from './focus-na';
import { Afwijking, omvangInWoorden } from './Jeugdbesluitdelen';
import { alleBrievenGeopend } from './JeugdVerwijzing';
import { type Handelprops, useHandeling } from './Jeugdhandeling';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { datum, tijdstip } from './opmaak';
import { Verzendingformulier } from './Verzendingformulier';
import './besluitbrief.css';

// Een vastgesteld besluit per post versturen (R-043 van jeugd), voor een ouder die niet instemde met berichten via het portaal of van wie
// het kind twaalf is. De consulent opent de brief, drukt hem af en legt vast wanneer hij op de post ging; het systeem verstuurt zelf niets.
// Het openen toetst het gezag opnieuw en staat in de audittrail, dus de brief komt er pas na een klik. Vrije tekst over een kind: niets in
// browseropslag of in een log. Na een verwijzing (R-114) is er een brief per ouder met gezag, en één dag van versturen voor alle brieven.

const BRIEF = 'besluitbrief';
const OPENEN = 'brief-openen';

type Versturenprops = {
  aanvraag: string;
  /** Na een afwijzing en na niet behandelen krijgt geen aanbieder iets (R-093, R-094). */
  zonderAanbieder: boolean;
  /** Na een verwijzing: de ouders met gezag, elk met een eigen brief. Null als een ouder aanvroeg. */
  ouders: readonly Gezagsdrager[] | null;
  /** Haalt opnieuw op welke brieven zijn geopend en wie er gezag heeft. */
  onBriefGeopend: () => void;
  onAfloop: Handelprops['onAfloop'];
};

export function JeugdBesluitVersturen(props: Versturenprops) {
  return (
    <>
      <Brief {...props} />
      <Verzending {...props} />
    </>
  );
}

function Brief({ aanvraag, ouders, onBriefGeopend }: Versturenprops) {
  const [brief, zetBrief] = useState<Besluitbrief>();
  const [fout, zetFout] = useState('');
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();

  async function openen(vraag: () => Promise<Jeugdhandeling<Besluitbrief>>) {
    if (bezig) return;
    zetBezig(true);
    zetFout('');
    const nietGedaan = 'De brief is niet geopend';
    const uitkomst = await vraag().catch(() => undefined);
    zetBezig(false);
    // Ook na een weigering: de gezagsbron kan nu iets anders zeggen.
    if (ouders !== null && uitkomst !== undefined) onBriefGeopend();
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
    zetFout(weigering(uitkomst, nietGedaan));
  }

  return (
    <Kaart titel="Brief afdrukken">
      <Paragraph>
        {ouders === null
          ? 'Bij het openen vraagt het systeem de gezagsbron opnieuw of de ouder nu het gezag heeft.'
          : 'Elke ouder met gezag krijgt een eigen brief. Bij het openen vraagt het systeem de gezagsbron opnieuw wie nu het gezag heeft.'}{' '}
        In de brief staat wat is vastgesteld; je kunt er niets aan veranderen.
      </Paragraph>
      <Paragraph>
        In de brief staat geen adres. Zoek het adres van {ouders === null ? 'de ouder' : 'elke ouder'} op in de BRP.
        {ouders !== null && ' Stuur elke brief apart: de ouders hoeven elkaars adres niet te kennen.'}
      </Paragraph>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          {fout}
        </Mededeling>
      )}
      {ouders !== null && (
        <ul className="brief-per-ouder" aria-label="Brief per ouder met gezag">
          {ouders.map((ouder) => (
            <li key={ouder.id}>
              <Paragraph>
                {ouder.naam}:{' '}
                {ouder.briefGeopendOp === null
                  ? 'brief nog niet geopend.'
                  : `brief geopend op ${tijdstip(ouder.briefGeopendOp)}.`}
              </Paragraph>
              <Button
                id={`${OPENEN}-${ouder.id}`}
                purpose={ouder.briefGeopendOp === null ? 'primary' : 'secondary'}
                disabled={bezig}
                onClick={() => void openen(() => openBriefAanOuder(aanvraag, ouder.id))}
              >
                Brief openen aan {ouder.naam}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="uitvoeringsplatform-verslag__knoppen">
        {ouders === null && (
          <Button
            id={OPENEN}
            purpose={brief ? 'secondary' : 'primary'}
            disabled={bezig}
            onClick={() => void openen(() => openBesluitbrief(aanvraag))}
          >
            Brief openen
          </Button>
        )}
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
  const naVerwijzing = brief.uitkomst === undefined && brief.naVerwijzing !== undefined;
  return (
    <article id={BRIEF} tabIndex={-1} className="besluitbrief" aria-labelledby={KOP}>
      <Paragraph>Aan: {brief.aan}</Paragraph>
      <Paragraph>
        Dagtekening: {datum(brief.dagtekening)}
        <br />
        Zaaknummer: {brief.zaaknummer}
      </Paragraph>
      <Heading level={3} id={KOP}>
        {naVerwijzing ? 'Besluit over jeugdhulp voor uw kind' : 'Besluit op uw aanvraag voor jeugdhulp'}
      </Heading>
      <Paragraph>{brief.besluit}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Kind</dt>
        <dd>{brief.kind}</dd>
        <dt>Voorziening</dt>
        <dd>{brief.voorziening}</dd>
        {brief.uitkomst === 'afwijzing' && (
          <Grondenregels wet="Jeugdwet" gronden={brief.gronden} gevraagd={brief.gevraagd} inDeBrief />
        )}
        {brief.uitkomst === 'niet behandelen' && <NietBehandelenregels tekst={brief} />}
        {brief.uitkomst === undefined && (
          <>
            <dt>Aanbieder</dt>
            <dd>{brief.aanbieder}</dd>
            <dt>Omvang</dt>
            <dd>{omvangInWoorden(brief.omvang)}</dd>
            <dt>Periode</dt>
            <dd>
              {datum(brief.ingangsdatum)} tot en met {datum(brief.einddatum)}
            </dd>
            <Afwijking van={brief} />
          </>
        )}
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

function Verzending({ aanvraag, zonderAanbieder, ouders, onAfloop }: Versturenprops) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(aanvraag, onAfloop);
  const nietGedaan = 'De verzending is niet vastgelegd';
  const reden = 'verzenddag is geen datum';

  // Na een verwijzing telt één dag voor alle brieven; de API weigert ook zolang er nog een brief dicht is.
  if (ouders !== null && !alleBrievenGeopend(ouders)) {
    return (
      <Kaart titel="Verzending vastleggen">
        <Paragraph>
          Dit kan als je de brief aan elke ouder met gezag hebt geopend. Daarna leg je één dag vast waarop alle brieven
          zijn verstuurd.
        </Paragraph>
      </Kaart>
    );
  }
  return (
    <Verzendingformulier
      verstuurd={ouders === null ? 'het besluit' : 'elke brief'}
      {...(zonderAanbieder && { gevolg: 'Vanaf de dag erna loopt de termijn van zes weken voor bezwaar.' })}
      bezig={bezig}
      fout={foutBij('dag')}
      mededeling={melding}
      formulier={formulier}
      onLeeg={() =>
        void doe(() => Promise.resolve({ soort: 'ongeldig', reden, ontbreekt: [] }), { gedaan: '', nietGedaan })
      }
      onVastleggen={(dag) =>
        doe(() => legVerzendingVast(aanvraag, dag), {
          gedaan: `Vastgelegd: het besluit is verstuurd op ${datum(dag)}. Daarmee is het bekendgemaakt.`,
          nietGedaan,
        })
      }
    />
  );
}
