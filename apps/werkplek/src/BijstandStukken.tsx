import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { type FormEvent, useState } from 'react';
import { legOntvangstVast, vraagOmStukken } from './bff/bijstandsbeoordeling';
import { type Aanvulling, AANVULSTUKKEN, type Aanvulstuk, type Bijstandszaak, OPGAVEN } from './bff/inkomen';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { aanvulstand, DOCUMENTTEKST, isVastgesteld } from './opmaak-bijstand';
import './besluitbrief.css';

// Om stukken vragen (R-061 en R-063 van inkomen): één keer per aanvraag, met een laatste dag. Vanaf de dag erna staat de beslistermijn stil. De inwoner krijgt
// een bericht in het portaal, of de consulent stuurt de brief per post. Komt een stuk per post of aan de balie, dan legt hij de dag vast.

interface Stukkenprops {
  zaak: Bijstandszaak;
  onVastgelegd: (bericht: string) => void;
}

const KNOP = 'stukken-vragen';
const FORMULIER = 'stukken-formulier';

export function BijstandStukken({ zaak, onVastgelegd }: Stukkenprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const { aanvulling } = zaak;
  // Buiten de route, nog niet opgepakt of al besloten kan er niet om gevraagd worden (409); dan staat hier ook niets te doen.
  if (aanvulling === null && (zaak.stand !== 'in behandeling' || zaak.buitenDeRoute.length > 0 || isVastgesteld(zaak)))
    return null;
  return (
    <>
      <Kaart variant="overzicht" titel="Ontbrekende stukken">
        {aanvulling !== null ? (
          <Gevraagd zaak={zaak} aanvulling={aanvulling} onVastgelegd={onVastgelegd} />
        ) : open ? (
          <Vraagformulier
            zaak={zaak}
            onVastgelegd={(bericht) => {
              zetOpen(false);
              onVastgelegd(bericht);
            }}
            onAnnuleren={() => {
              zetOpen(false);
              focusNa(KNOP);
            }}
          />
        ) : (
          <>
            <p className="uitvoeringsplatform-uitleg">
              Mist er iets om te beslissen, dan vraag je de inwoner daar één keer om.
            </p>
            <Button
              id={KNOP}
              purpose="secondary"
              onClick={() => {
                zetOpen(true);
                focusNa(FORMULIER);
              }}
            >
              Om stukken vragen
            </Button>
          </>
        )}
      </Kaart>
      {aanvulling !== null && !aanvulling.viaPortaal && <Brief zaak={zaak} aanvulling={aanvulling} />}
    </>
  );
}

const isOpgave = (stuk: Aanvulstuk): boolean => OPGAVEN.some((o) => o === stuk);

const VRAAGVELDEN = ['stukken', 'uiterlijk'] as const;

function Vraagformulier({ zaak, onVastgelegd, onAnnuleren }: Stukkenprops & { onAnnuleren: () => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VRAAGVELDEN);
  // Een opgave is er alleen voor wat een aanvraag op papier niet zei (R-097).
  const keuzes = AANVULSTUKKEN.filter((s) => !isOpgave(s) || zaak.ontbrekendeOpgaven.some((o) => o === s));
  // Standaard het besluit van de Raad, een bewijs van inkomen en elke opgave; de nota alleen bij twijfel (R-063, U1). Wat er al is, staat uit.
  const [gekozen, zetGekozen] = useState<readonly Aanvulstuk[]>(() =>
    keuzes.filter((s) => s !== 'nota van de advocaat' && !zaak.documenten.some((d) => d.soort === s)),
  );
  const [uiterlijk, zetUiterlijk] = useState('');
  const fout = foutBij('stukken');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () => vraagOmStukken(zaak.id, { stukken: keuzes.filter((s) => gekozen.includes(s)), uiterlijk }),
      'De vraag om stukken is niet verstuurd',
      {
        ...(gekozen.length === 0 && { stukken: 'Kies minstens één stuk.' }),
        ...(uiterlijk === '' && { uiterlijk: GEEN_DAG }),
      },
    );
    if (!klaar) return;
    onVastgelegd(
      klaar.viaPortaal
        ? 'De vraag om stukken staat in het portaal van de inwoner. De beslistermijn staat stil vanaf morgen.'
        : 'De vraag om stukken is vastgelegd. Stuur de brief vandaag nog per post. De beslistermijn staat stil vanaf morgen.',
    );
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label="Om stukken vragen"
    >
      <Paragraph>
        Dit kan één keer en is daarna niet te veranderen. De beslistermijn staat stil tot de stukken er zijn, of tot de
        laatste dag voorbij is (Algemene wet bestuursrecht, art. 4:15).
      </Paragraph>
      {melding}
      <div data-veld="stukken">
        <fieldset className="uitvoeringsplatform-keuzegroep" {...(fout && { 'aria-describedby': 'stukken-fout' })}>
          <legend>Welke stukken heb je nodig?</legend>
          {fout && (
            <p id="stukken-fout" className="uitvoeringsplatform-keuzegroep__fout">
              {fout}
            </p>
          )}
          {keuzes.map((soort) => (
            <label key={soort}>
              <input
                type="checkbox"
                checked={gekozen.includes(soort)}
                onChange={(e) =>
                  tenzijBezig(zetGekozen)(e.target.checked ? [...gekozen, soort] : gekozen.filter((s) => s !== soort))
                }
              />
              {DOCUMENTTEKST[soort]}
            </label>
          ))}
        </fieldset>
      </div>
      <div data-veld="uiterlijk">
        <Datumveld
          id="stukken-uiterlijk"
          label="Laatste dag om ze te sturen"
          uitleg="Na vandaag, en hoogstens acht weken vanaf nu."
          fout={foutBij('uiterlijk')}
          waarde={uiterlijk}
          onWijzig={tenzijBezig(zetUiterlijk)}
        />
      </div>
      <Knoppen bezig={bezig} ja="Vraag versturen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

const ontvangenKnop = (soort: Aanvulstuk) => `ontvangen-${AANVULSTUKKEN.indexOf(soort)}`;

function Gevraagd({ zaak, aanvulling, onVastgelegd }: Stukkenprops & { aanvulling: Aanvulling }) {
  const [open, zetOpen] = useState<Aanvulstuk>();
  const focusNa = useFocusNa();
  return (
    <>
      <Paragraph>
        Gevraagd op {datum(aanvulling.gevraagdOp)}. {aanvulstand(aanvulling)}
      </Paragraph>
      <ul className="zaak__links">
        {aanvulling.stukken.map(({ soort, ontvangenOp }) => (
          <li key={soort}>
            {DOCUMENTTEKST[soort]}
            <span>{ontvangenOp === null ? 'Nog niet ontvangen.' : `Ontvangen op ${datum(ontvangenOp)}.`}</span>
            {ontvangenOp === null && zaak.stand === 'in behandeling' && !isVastgesteld(zaak) && open !== soort && (
              <Button
                id={ontvangenKnop(soort)}
                purpose="secondary"
                aria-label={`Ontvangst vastleggen: ${DOCUMENTTEKST[soort]}`}
                onClick={() => {
                  zetOpen(soort);
                  focusNa('ontvangst-formulier');
                }}
              >
                Ontvangst vastleggen
              </Button>
            )}
            {open === soort && (
              <Ontvangstformulier
                key={soort}
                aanvraag={zaak.id}
                soort={soort}
                onVastgelegd={(bericht) => {
                  zetOpen(undefined);
                  onVastgelegd(bericht);
                }}
                onAnnuleren={() => {
                  zetOpen(undefined);
                  focusNa(ontvangenKnop(soort));
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Ontvangstformulier({
  aanvraag,
  soort,
  onVastgelegd,
  onAnnuleren,
}: {
  aanvraag: string;
  soort: Aanvulstuk;
  onVastgelegd: (bericht: string) => void;
  onAnnuleren: () => void;
}) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(['datum']);
  const [ontvangenOp, zetOntvangenOp] = useState('');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const klaar = await doe(
      () => legOntvangstVast(aanvraag, { soort, ontvangenOp }),
      'De ontvangst is niet vastgelegd',
      ontvangenOp === '' ? { datum: GEEN_DAG } : {},
    );
    if (!klaar) return;
    const daarna = isOpgave(soort)
      ? ` Leg nu bij ${soort === 'opgave rekeningnummer' ? 'Betaling' : 'Beoordeling'} vast wat de inwoner opgaf.`
      : '';
    onVastgelegd(`Vastgelegd: ${DOCUMENTTEKST[soort]} is ontvangen op ${datum(ontvangenOp)}.${daarna}`);
  }

  return (
    <form
      id="ontvangst-formulier"
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label={`Ontvangst vastleggen: ${DOCUMENTTEKST[soort]}`}
    >
      {melding}
      <div data-veld="datum">
        <Datumveld
          id="ontvangst-dag"
          label="Dag waarop het per post of aan de balie binnenkwam"
          uitleg="Een stuk dat de inwoner via het portaal stuurt, komt er vanzelf bij."
          fout={foutBij('datum')}
          waarde={ontvangenOp}
          onWijzig={tenzijBezig(zetOntvangenOp)}
        />
      </div>
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

/** De brief voor wie geen berichten via het portaal wil. Hij hoort bij de aanvraag die al open is, dus openen is geen nieuwe raadpleging. */
function Brief({ zaak, aanvulling }: { zaak: Bijstandszaak; aanvulling: Aanvulling }) {
  const { brief } = aanvulling;
  return (
    <Kaart variant="overzicht" titel="Brief aan de inwoner">
      <p className="uitvoeringsplatform-uitleg">
        De inwoner krijgt geen berichten via het portaal. Druk de brief af en stuur hem per post. Er staat geen adres
        in: zoek dat op in de BRP.
      </p>
      <Button purpose="secondary" onClick={() => window.print()}>
        Brief afdrukken
      </Button>
      <article className="besluitbrief" aria-labelledby="aanvulbrief-kop">
        <Heading level={3} id="aanvulbrief-kop">
          De gemeente vraagt om stukken voor uw aanvraag
        </Heading>
        <Paragraph>
          Aan: {zaak.inwoner.naam}
          <br />
          Dagtekening: {datum(brief.gevraagdOp)}
          <br />
          Zaaknummer: {zaak.zaaknummer}
        </Paragraph>
        <Paragraph>Deze stukken heeft de gemeente nodig:</Paragraph>
        <ul>
          {brief.stukken.map((stuk) => (
            <li key={stuk.soort}>{stuk.uitleg}</li>
          ))}
        </ul>
        {brief.uitleg.map((alinea) => (
          <Paragraph key={alinea}>{alinea}</Paragraph>
        ))}
      </article>
    </Kaart>
  );
}
