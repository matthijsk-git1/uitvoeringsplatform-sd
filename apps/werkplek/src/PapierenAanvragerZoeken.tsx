import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { BSN_VORM } from './bff/contactmoment';
import { type Aanvrager, zoekAanvragerOp } from './bff/papierenaanvraag';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// De eerste stap van een aanvraag op papier (R-097 van inkomen): het BSN uit de brief overtypen, en wat de BRP zegt met de brief vergelijken. Pas als de
// medewerker dat bevestigt, gaat hij verder. Het BSN is een gewoon tekstveld zonder aanvullen en zonder `name`; het staat nooit in een adres, een melding of
// de opslag van de browser.

const BSN_FOUT = 'Een BSN heeft negen cijfers.';
const GEVONDEN = 'papier-gevonden';
const ZOEKVELD = 'papier-bsn';

/** Wie het is, met het BSN waarmee de aanvraag straks wordt aangenomen. */
export interface Gekozen {
  readonly bsn: string;
  readonly aanvrager: Aanvrager;
}

export const Aanvragergegevens = ({ aanvrager }: { aanvrager: Aanvrager }) => (
  <dl className="uitvoeringsplatform-gegevens">
    <dt>Naam</dt>
    <dd>{aanvrager.naam}</dd>
    <dt>Geboortedatum</dt>
    <dd>{datum(aanvrager.geboortedatum)}</dd>
    <dt>Adres</dt>
    <dd>{aanvrager.adres}</dd>
  </dl>
);

export function PapierenAanvragerZoeken({ onGekozen }: { onGekozen: (gekozen: Gekozen) => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(['bsn']);
  const [bsn, zetBsn] = useState('');
  const [gevonden, zetGevonden] = useState<Gekozen>();
  const focusNa = useFocusNa();

  async function zoek(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const opgegeven = bsn.trim();
    const aanvrager = await doe(
      () => zoekAanvragerOp(opgegeven),
      'De aanvrager is niet opgezocht',
      BSN_VORM.test(opgegeven) ? {} : { bsn: BSN_FOUT },
    );
    // Leeg zodra er een antwoord is, ook na een weigering (dreigingsmodel contactmoment, CM10).
    if (BSN_VORM.test(opgegeven)) zetBsn('');
    if (!aanvrager) return;
    zetGevonden({ bsn: opgegeven, aanvrager });
    focusNa(GEVONDEN);
  }

  if (gevonden) {
    return (
      <Kaart variant="overzicht" titel="Klopt dit met de brief?">
        <div id={GEVONDEN} tabIndex={-1}>
          <Aanvragergegevens aanvrager={gevonden.aanvrager} />
        </div>
        <Paragraph>
          Vergelijk de naam, de geboortedatum en het adres met de brief. Klopt er iets niet, vraag het dan eerst na bij
          de inwoner.
        </Paragraph>
        <div className="uitvoeringsplatform-verslag__knoppen">
          <Button purpose="primary" onClick={() => onGekozen(gevonden)}>
            Ja, dit klopt
          </Button>
          <Button
            purpose="secondary"
            onClick={() => {
              zetGevonden(undefined);
              focusNa(ZOEKVELD);
            }}
          >
            Nee, opnieuw zoeken
          </Button>
        </div>
      </Kaart>
    );
  }
  return (
    <Kaart variant="overzicht" titel="Wie vraagt aan?">
      <form ref={formulier} noValidate aria-label="Aanvrager opzoeken" onSubmit={(e) => void zoek(e)}>
        {melding}
        <div data-veld="bsn">
          <Veld
            id={ZOEKVELD}
            label="BSN van de aanvrager"
            uitleg="Neem het over uit de brief. Staat het er niet in, vraag het dan eerst na: zonder BSN kun je de aanvraag hier niet aannemen."
            fout={foutBij('bsn')}
          >
            {(koppeling) => (
              <input
                {...koppeling}
                type="text"
                className="uitvoeringsplatform-veld__kort"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                value={bsn}
                onChange={(e) => tenzijBezig(zetBsn)(e.target.value)}
              />
            )}
          </Veld>
        </div>
        <Button type="submit" purpose="primary" disabled={bezig}>
          Opzoeken
        </Button>
      </form>
    </Kaart>
  );
}
