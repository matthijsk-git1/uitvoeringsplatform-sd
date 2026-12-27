import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { VERGELIJKTEKST } from './betaalwerk';
import {
  type BetalenStil,
  type BetalingNaHerstel,
  gaBetalingNa,
  type GevondenBetaling,
  haalBetaalstop,
  hervatBetalen,
  koppelBetaling,
} from './bff/bijstandsbetaling';
import { NIET_GEVONDEN, Rekeninghouder } from './BijstandBetaalhandeling';
import { useBijstandshandeling } from './Bijstandhandeling';
import { EerstNodig } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Knoppen } from './Jeugdhandeling';
import { datum, tijdstip } from './opmaak';
import { Schermkop } from './Schermkop';
import './werkvoorraad.css';
import './betalingen.css';

// Na een herstel uit een back-up staat het betalen van bijzondere bijstand stil (R-069 van inkomen, ADR-0049, "Na een herstel"). De uitkeringsadministrateur
// zegt van elke gevonden betaling bij welke aanvraag ze hoort, gaat elke betaling zonder besluit na, en zet het betalen weer aan. Waar het op wacht, zegt
// de API. Na elke handeling haalt het scherm alles opnieuw op, want een koppeling verandert ook de andere lijsten.

const STATUS_ID = 'betaalstop-bericht';
const HERVATTEN = 'hervatten';

const WACHT_OP: Readonly<Record<NonNullable<BetalenStil['wachtOp']>, { naam: string; tekst: string }>> = {
  'betalingen niet bekend': {
    naam: 'nog niet bekend wat er na de back-up is betaald',
    tekst: 'Het systeem leest dat uit het financiële systeem. Vernieuw de pagina over een paar minuten.',
  },
  'betalingen nog koppelen': {
    naam: 'gevonden betalingen zonder aanvraag',
    tekst: 'Zeg van elke gevonden betaling bij welke aanvraag ze hoort.',
  },
  'nog niet vergeleken': {
    naam: 'nog niet alles vergeleken',
    tekst:
      'Het systeem vraagt elke open betaling na bij het financiële systeem. Vernieuw de pagina over een paar minuten.',
  },
  'betalingen nog nagaan': {
    naam: 'betalingen zonder besluit',
    tekst: 'Ga elke betaling na waarvan het besluit er niet meer is.',
  },
};

export function BijstandbetaalstopScherm() {
  const [stand, zetStand] = useState<BetalenStil | 'loopt' | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  const laad = useCallback(
    () =>
      haalBetaalstop().then(
        ({ stil }) => stil ?? ('loopt' as const),
        () => 'fout' as const,
      ),
    [],
  );
  useEffect(() => {
    let actief = true;
    void laad().then((nieuw) => {
      if (actief) zetStand(nieuw);
    });
    return () => {
      actief = false;
    };
  }, [laad]);

  async function klaar(tekst: string) {
    zetStand(await laad());
    zetBericht(tekst);
    focusNa(STATUS_ID);
  }

  const stil = typeof stand === 'object' ? stand : undefined;
  return (
    <div className="werkvoorraad betalingen">
      <Link href="/bijstand/betalingen">Terug naar de betalingen</Link>
      <div className="werkvoorraad__titel">
        <Schermkop titel="Betalen na een herstel" />
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {stand === undefined && <Paragraph>Betalingen ophalen…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De betalingen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand === 'loopt' && (
        <Kaart variant="overzicht" titel="Hoe het ervoor staat">
          <Paragraph>Het betalen loopt. Er is niets na te gaan.</Paragraph>
        </Kaart>
      )}
      {stil && (
        <>
          {stil.wachtOp !== null && (
            <EerstNodig
              punten={[
                { sleutel: stil.wachtOp, soort: 'houdt tegen', houdt: 'de betaling', ...WACHT_OP[stil.wachtOp] },
              ]}
            />
          )}
          <Hervatten stil={stil} onKlaar={klaar} />
          {stil.gevonden.length > 0 && <Gevonden stil={stil} onKlaar={klaar} />}
          {stil.betalingen.length > 0 && <Nagaan stil={stil} onKlaar={klaar} />}
        </>
      )}
    </div>
  );
}

interface Blokprops {
  stil: BetalenStil;
  /** Haalt alles opnieuw op en toont dit bericht. */
  onKlaar: (bericht: string) => Promise<void>;
}

function Hervatten({ stil, onKlaar }: Blokprops) {
  const [vraag, zetVraag] = useState(false);
  const { bezig, doe, melding } = useBijstandshandeling([]);
  const focusNa = useFocusNa();
  async function ja() {
    const gedaan = await doe(() => hervatBetalen(stil.stop), 'Het betalen staat nog stil');
    if (gedaan === undefined) return;
    zetVraag(false);
    await onKlaar('Het betalen staat weer aan.');
  }
  return (
    <Kaart variant="overzicht" titel="Hoe het ervoor staat">
      <Paragraph>
        Op {tijdstip(stil.begonnenOp)} is een back-up teruggezet.{' '}
        {stil.sinds === null
          ? 'Tot welk moment die back-up loopt, is niet bekend.'
          : `Wat er na ${tijdstip(stil.sinds)} is vastgelegd, kan weg zijn.`}{' '}
        Het geld kan dan al wel zijn betaald. Daarom staat het betalen stil.
      </Paragraph>
      {melding}
      {stil.wachtOp === null && !vraag && (
        <Button id={HERVATTEN} purpose="primary" onClick={() => zetVraag(true)}>
          Betalen weer aanzetten
        </Button>
      )}
      {vraag && (
        <Bevestiging
          kop="Het betalen weer aanzetten?"
          niveau={3}
          ja="Ja, weer aanzetten"
          bezig={bezig}
          onJa={() => void ja()}
          onAnnuleren={() => {
            zetVraag(false);
            focusNa(HERVATTEN);
          }}
        >
          Alles is vergeleken en nagegaan. Het systeem biedt daarna aan wat is vrijgegeven.
        </Bevestiging>
      )}
    </Kaart>
  );
}

const knopId = (kenmerk: string) => `nagaan-${kenmerk}`;

/** Eén rij tegelijk open, met de knop erin en het formulier eronder. */
function useOpenRij() {
  const [open, zetOpen] = useState<string>();
  const focusNa = useFocusNa();
  return {
    open,
    knop: (betaling: { kenmerk: string; naam: string; bedrag: number }, tekst: string): ReactNode => (
      <Button
        key="actie"
        id={knopId(betaling.kenmerk)}
        purpose="secondary"
        disabled={open !== undefined && open !== betaling.kenmerk}
        aria-expanded={open === betaling.kenmerk}
        aria-label={`${tekst}: ${betaling.naam}, ${toonBedrag(betaling.bedrag)}`}
        onClick={() => {
          if (open === undefined) zetOpen(betaling.kenmerk);
        }}
      >
        {tekst}
      </Button>
    ),
    dicht(terug?: string) {
      zetOpen(undefined);
      if (terug !== undefined) focusNa(knopId(terug));
    },
  };
}

function Gevonden({ stil, onKlaar }: Blokprops) {
  const rij = useOpenRij();
  return (
    <Kaart variant="overzicht" titel="Gevonden in het financiële systeem">
      <Paragraph>
        Deze betalingen kent alleen het financiële systeem nog. Zo betaalt de gemeente niets twee keer.
      </Paragraph>
      <Tabel
        variant="overzicht"
        bijschrift="Betalingen van na de back-up die alleen het financiële systeem nog kent"
        bijschriftVerborgen
        kolommen={[
          { kop: 'Aan', smal: 'vrij' },
          { kop: 'Bedrag', heel: true },
          { kop: 'Ontvangen op' },
          { kop: 'Stand' },
          { kop: 'Hoort bij' },
          { kop: 'Actie', verborgen: true, smal: 'acties' },
        ]}
        rijen={stil.gevonden.map((b) => ({
          sleutel: b.kenmerk,
          cellen: [
            <Rekeninghouder key="aan" betaling={b} />,
            toonBedrag(b.bedrag),
            tijdstip(b.ontvangenOp),
            b.stand,
            { aanvraag: 'een aanvraag', 'geen aanvraag': 'geen aanvraag meer', open: 'nog niet gezegd' }[
              b.uitkomst ?? 'open'
            ],
            b.uitkomst === null && rij.knop(b, 'Aanvraag kiezen'),
          ],
          onder: rij.open === b.kenmerk && (
            <Koppelen
              stop={stil.stop}
              betaling={b}
              onAnnuleren={() => rij.dicht(b.kenmerk)}
              onKlaar={async (tekst) => {
                rij.dicht();
                await onKlaar(tekst);
              }}
            />
          ),
        }))}
      />
    </Kaart>
  );
}

const ANDER = 'ander nummer';
const WEG = 'geen aanvraag';
const VELDEN = ['keuze', 'zaaknummer'] as const;

function Koppelen({
  stop,
  betaling,
  onKlaar,
  onAnnuleren,
}: {
  stop: string;
  betaling: GevondenBetaling;
  onKlaar: (bericht: string) => Promise<void>;
  onAnnuleren: () => void;
}) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN, NIET_GEVONDEN);
  const [keuze, zetKeuze] = useState<string>();
  const [nummer, zetNummer] = useState('');

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const zaaknummer = keuze === WEG ? null : keuze === ANDER ? nummer.trim() : (keuze ?? '');
    const gedaan = await doe(() => koppelBetaling(stop, betaling.kenmerk, zaaknummer), 'Er is niets vastgelegd', {
      ...(keuze === undefined && { keuze: 'Kies waar deze betaling bij hoort.' }),
      ...(keuze === ANDER && nummer.trim() === '' && { zaaknummer: 'Vul het zaaknummer in.' }),
    });
    if (gedaan === undefined) return;
    await onKlaar(
      zaaknummer === null
        ? `Vastgelegd: van de betaling aan ${betaling.naam} is er geen aanvraag meer.`
        : `De betaling aan ${betaling.naam} hoort bij aanvraag ${zaaknummer}.`,
    );
  }

  return (
    <form ref={formulier} noValidate aria-label="Aanvraag kiezen" onSubmit={(e) => void verstuur(e)}>
      {melding}
      <div data-veld="keuze">
        <Keuzegroep<string>
          id="koppel-keuze"
          legenda={`Waar hoort de betaling aan ${betaling.naam} bij?`}
          opties={[
            ...betaling.mogelijk.map((a) => ({
              waarde: a.zaaknummer,
              label: `Aanvraag ${a.zaaknummer}, ontvangen op ${datum(a.datumVanOntvangst)}`,
            })),
            { waarde: ANDER, label: 'Een aanvraag met een ander nummer' },
            { waarde: WEG, label: 'De aanvraag is er niet meer' },
          ]}
          gekozen={keuze}
          fout={foutBij('keuze')}
          onKies={tenzijBezig(zetKeuze)}
        />
      </div>
      {keuze === ANDER && (
        <div data-veld="zaaknummer">
          <Veld id="koppel-nummer" label="Zaaknummer" fout={foutBij('zaaknummer')}>
            {(koppeling) => (
              <input
                {...koppeling}
                type="text"
                autoComplete="off"
                value={nummer}
                onChange={(e) => tenzijBezig(zetNummer)(e.target.value)}
              />
            )}
          </Veld>
        </div>
      )}
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}

const besluitIn = ({ zonderBesluit, nagegaan }: BetalingNaHerstel) => {
  if (!zonderBesluit) return 'is er';
  return nagegaan ? 'is er niet meer, nagegaan' : 'is er niet meer';
};

function Nagaan({ stil, onKlaar }: Blokprops) {
  const rij = useOpenRij();
  return (
    <Kaart variant="overzicht" titel="Betalingen om na te gaan">
      <Tabel
        variant="overzicht"
        bijschrift="Open betalingen en betalingen zonder besluit, vergeleken met het financiële systeem"
        bijschriftVerborgen
        kolommen={[
          { kop: 'Aan', smal: 'vrij' },
          { kop: 'Bedrag', heel: true },
          { kop: 'Stand' },
          { kop: 'Financieel systeem' },
          { kop: 'Besluit' },
          { kop: 'Actie', verborgen: true, smal: 'acties' },
        ]}
        rijen={stil.betalingen.map((b) => ({
          sleutel: b.kenmerk,
          cellen: [
            <Rekeninghouder key="aan" betaling={b} />,
            toonBedrag(b.bedrag),
            b.stand,
            b.vergelijking === null ? 'nog niet gevraagd' : VERGELIJKTEKST[b.vergelijking],
            besluitIn(b),
            b.zonderBesluit && !b.nagegaan && rij.knop(b, 'Nagegaan'),
          ],
          onder: rij.open === b.kenmerk && (
            <Nagegaan
              stop={stil.stop}
              betaling={b}
              onAnnuleren={() => rij.dicht(b.kenmerk)}
              onKlaar={async (tekst) => {
                rij.dicht();
                await onKlaar(tekst);
              }}
            />
          ),
        }))}
      />
    </Kaart>
  );
}

function Nagegaan({
  stop,
  betaling,
  onKlaar,
  onAnnuleren,
}: {
  stop: string;
  betaling: BetalingNaHerstel;
  onKlaar: (bericht: string) => Promise<void>;
  onAnnuleren: () => void;
}) {
  const { bezig, doe, melding } = useBijstandshandeling([], NIET_GEVONDEN);
  async function ja() {
    const gedaan = await doe(() => gaBetalingNa(stop, betaling.kenmerk), 'Er is niets vastgelegd');
    if (gedaan !== undefined) await onKlaar(`Vastgelegd: je ging de betaling aan ${betaling.naam} na.`);
  }
  return (
    <>
      {melding}
      <Bevestiging
        kop="Heb je deze betaling uitgezocht?"
        niveau={3}
        ja="Ja, ik ging haar na"
        bezig={bezig}
        onJa={() => void ja()}
        onAnnuleren={onAnnuleren}
      >
        Het besluit bij {toonBedrag(betaling.bedrag)} aan {betaling.naam} is er niet meer, en het geld kan al bij de
        inwoner zijn. Vraag de consulent of de inwoner opnieuw aanvroeg, zodat er niet twee keer wordt betaald.
      </Bevestiging>
    </>
  );
}
