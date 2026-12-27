import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { type Betaalwerk, toonRekeningnummer } from './betaalwerk';
import {
  type Betaling,
  biedBetalingOpnieuwAan,
  geefBetalingVrij,
  legBuitenHetSysteemBetaaldVast,
  MAX_AFHANDELTOELICHTING,
} from './bff/bijstandsbetaling';
import { useBijstandshandeling } from './Bijstandhandeling';
import { Datumveld, GEEN_DAG } from './Invoervelden';
import { Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Wat de uitkeringsadministrateur met één betaling doet, onder haar regel (R-069 van inkomen, ADR-0049). Elke handeling vraagt eerst een bevestiging of een
// toelichting, want ze kan niet terug. Of het mag, toetst de API.

/** De knop bij wat er nodig is; zonder knop is een ander of het systeem aan zet. */
export const HANDELING: Partial<Record<Betaalwerk, string>> = {
  vrijgeven: 'Vrijgeven',
  'opnieuw aanbieden': 'Opnieuw laten aanbieden',
  afhandelen: 'Buiten het systeem betaald',
};

export const handelingId = (kenmerk: string) => `handeling-${kenmerk}`;
export const NIET_GEVONDEN = 'Deze betaling is niet gevonden';

/** De naam, het rekeningnummer en het kenmerk: genoeg om haar in het financiële systeem terug te vinden. */
export const Rekeninghouder = ({
  betaling: { naam, rekeningnummer, kenmerk },
}: {
  betaling: Pick<Betaling, 'naam' | 'rekeningnummer' | 'kenmerk'>;
}) => (
  <>
    <strong>{naam}</strong>
    <span className="betalingen__uitleg">{toonRekeningnummer(rekeningnummer)}</span>
    <span className="betalingen__uitleg betalingen__kenmerk">Kenmerk {kenmerk}</span>
  </>
);

interface Props {
  betaling: Betaling;
  onKlaar: (nieuw: Betaling, bericht: string) => void;
  onAnnuleren: () => void;
}

export function BetaalHandeling({ werk, ...props }: Props & { werk: Betaalwerk }) {
  return (
    <div id={handelingId(props.betaling.kenmerk)}>
      {werk === 'vrijgeven' && <Vrijgeven {...props} />}
      {werk === 'opnieuw aanbieden' && <OpnieuwAanbieden {...props} />}
      {werk === 'afhandelen' && <Afhandelen {...props} />}
    </div>
  );
}

const aanWie = ({ bedrag, naam }: Betaling) => `${toonBedrag(bedrag)} aan ${naam}`;

function Vrijgeven({ betaling, onKlaar, onAnnuleren }: Props) {
  const { bezig, doe, melding } = useBijstandshandeling([], NIET_GEVONDEN);
  async function ja() {
    const nieuw = await doe(() => geefBetalingVrij(betaling), 'De betaling is niet vrijgegeven');
    if (nieuw) onKlaar(nieuw, `Vrijgegeven: ${aanWie(betaling)}.`);
  }
  return (
    <>
      {melding}
      {betaling.eerderBetaald && (
        <Mededeling>
          Naar dit rekeningnummer ging al een betaling waarvan het besluit er na een herstel niet meer is. Zoek eerst
          uit of de inwoner hetzelfde bedrag niet twee keer krijgt.
        </Mededeling>
      )}
      <Bevestiging
        kop={`${aanWie(betaling)} vrijgeven?`}
        niveau={3}
        ja="Ja, vrijgeven"
        bezig={bezig}
        onJa={() => void ja()}
        onAnnuleren={onAnnuleren}
      >
        Het systeem biedt de betaling daarna aan het financiële systeem aan. Dit kan niet worden teruggedraaid.
      </Bevestiging>
    </>
  );
}

function OpnieuwAanbieden({ betaling, onKlaar, onAnnuleren }: Props) {
  const { bezig, doe, melding } = useBijstandshandeling([], NIET_GEVONDEN);
  async function ja() {
    const nieuw = await doe(() => biedBetalingOpnieuwAan(betaling), 'De betaling wordt niet opnieuw aangeboden');
    if (nieuw) onKlaar(nieuw, `Het systeem biedt ${aanWie(betaling)} nog één keer aan.`);
  }
  return (
    <>
      {melding}
      <Bevestiging
        kop={`${aanWie(betaling)} opnieuw laten aanbieden?`}
        niveau={3}
        ja="Ja, opnieuw aanbieden"
        bezig={bezig}
        onJa={() => void ja()}
        onAnnuleren={onAnnuleren}
      >
        Kijk eerst in het financiële systeem of deze betaling er toch staat; zoek op het kenmerk. Dit kan vanaf{' '}
        {datum(betaling.opnieuwVanaf ?? '')}. Het kenmerk blijft hetzelfde.
      </Bevestiging>
    </>
  );
}

const VELDEN = ['datum', 'betaaldOp', 'toelichting'] as const;

function Afhandelen({ betaling, onKlaar, onAnnuleren }: Props) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN, NIET_GEVONDEN);
  const [dag, zetDag] = useState('');
  const [toelichting, zetToelichting] = useState('');
  useWaarschuwBijVertrek(toelichting !== '');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const nieuw = await doe(
      () => legBuitenHetSysteemBetaaldVast(betaling, { betaaldOp: dag, toelichting: toelichting.trim() }),
      'De betaling is niet vastgelegd',
      {
        ...(dag === '' && { datum: GEEN_DAG }),
        ...(toelichting.trim() === '' && { toelichting: 'Schrijf hoe er is betaald.' }),
      },
    );
    if (nieuw) onKlaar(nieuw, `Vastgelegd: ${aanWie(betaling)} is buiten het systeem betaald.`);
  }

  return (
    <form ref={formulier} noValidate aria-label="Buiten het systeem betaald" onSubmit={(e) => void verstuur(e)}>
      <p>
        Het financiële systeem weigerde {aanWie(betaling)}. Leg dit pas vast als de inwoner het geld heeft: jouw
        verklaring is het enige bewijs. Dit kan niet worden teruggedraaid.
      </p>
      {melding}
      {/* De API noemt de dag bij elke fout anders; het is hetzelfde veld. */}
      <div data-veld="datum">
        <div data-veld="betaaldOp">
          <Datumveld
            id="betaald-op"
            label="Dag waarop de gemeente betaalde"
            fout={foutBij('datum') ?? foutBij('betaaldOp')}
            waarde={dag}
            onWijzig={tenzijBezig(zetDag)}
          />
        </div>
      </div>
      <div data-veld="toelichting">
        <Veld
          id="betaald-toelichting"
          label="Toelichting"
          uitleg={`Hoe is er betaald, en waar staat dat? Hoogstens ${MAX_AFHANDELTOELICHTING} tekens.`}
          fout={foutBij('toelichting')}
        >
          {(koppeling) => (
            <textarea
              {...koppeling}
              rows={3}
              value={toelichting}
              readOnly={bezig}
              onChange={(e) => tenzijBezig(zetToelichting)(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
