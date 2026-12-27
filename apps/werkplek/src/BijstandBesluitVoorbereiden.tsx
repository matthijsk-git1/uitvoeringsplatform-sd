import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import {
  type Besluitvoorstel,
  type Bijstandsbesluit,
  MAX_AFWIJKREDEN,
  MAX_MOTIVERING,
  slaBijstandsbesluitOp,
} from './bff/bijstandsbesluit';
import { useBijstandshandeling } from './Bijstandhandeling';
import { Bedragveld, GEEN_BEDRAG } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { hoofdletter } from './Jeugdhandeling';
import { besluitInWoorden, ontbrekend } from './opmaak-bijstand';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Het besluit voorbereiden (R-066 en R-068 van inkomen). Soort en bedrag volgen uit de beoordeling en de berekening. De consulent motiveert, kiest of de
// gemeente om het drempelbedrag weigert, en kan met een reden van het beleid afwijken (Awb 4:84). Kwamen gevraagde stukken niet, dan kan hij voorstellen de
// aanvraag niet te behandelen (Awb 4:5). Het scherm vult geen keuze in. Elke keer opslaan is een
// nieuwe versie; aanbieden geldt voor precies wat er dan op het scherm staat. Vrije tekst over een inwoner: niets in browseropslag of in een log.

export function BijstandBesluitVoorbereiden({
  besluit,
  onVastgelegd,
}: {
  besluit: Bijstandsbesluit;
  onVastgelegd: (besluit: Bijstandsbesluit, bericht: string) => void;
}) {
  const { voorstel, kanNietBehandelen } = besluit;
  return (
    <Kaart variant="overzicht" titel="Voorbereiden">
      <Letop besluit={besluit} />
      {voorstel.soort === 'geen' && kanNietBehandelen === null ? (
        <NogGeenVoorstel aanvraag={besluit.aanvraag} reden={voorstel.reden} />
      ) : (
        <Formulier
          // Na het opslaan begint het formulier opnieuw, met wat er nu vastligt.
          key={besluit.versie}
          besluit={besluit}
          onVastgelegd={onVastgelegd}
        />
      )}
    </Kaart>
  );
}

/** Wat de consulent moet weten voordat hij verdergaat. */
function Letop({ besluit: b }: { besluit: Bijstandsbesluit }) {
  return (
    <>
      {b.teruggestuurd && (
        <Mededeling>
          <p>
            <strong>Teruggestuurd op {tijdstip(b.teruggestuurd.op)}.</strong> De reden:
          </p>
          <p className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</p>
          <p>Pas het besluit aan en bied het opnieuw aan. De beslistermijn loopt door.</p>
        </Mededeling>
      )}
      {b.stand === 'wacht op vaststellen' && (
        <Mededeling>
          Dit besluit is aangeboden; een ander stelt het vast. Sla je het opnieuw op, dan is het niet meer aangeboden.
        </Mededeling>
      )}
      {b.veranderd && (
        <Mededeling>
          <strong>Na het opslaan veranderde er iets waar dit besluit op rust.</strong>{' '}
          {b.draagkrachtNu !== null &&
            `Een ander besluit verbruikte draagkracht van deze inwoner. Er is nu nog ${toonBedrag(b.draagkrachtNu)} over.`}
          {b.voorstel.soort !== 'geen' && 'Kijk na of je motivering nog klopt en sla het opnieuw op.'}
        </Mededeling>
      )}
      {b.inrichtingVeranderd && !b.veranderd && (
        <Mededeling>
          Dit besluit is niet meer aangeboden: de gemeente wijzigde wie besluiten ondertekent. Kijk het na en bied het
          opnieuw aan.
        </Mededeling>
      )}
      {!b.ingesteld && (
        <Mededeling>
          Aanbieden kan nog niet: de gemeente heeft voor Inkomen geen functie of mandaatbesluit ingesteld. Neem contact
          op met beheer.
        </Mededeling>
      )}
      {b.eerstLatenReageren && <EerstLatenReageren />}
    </>
  );
}

/** Een mens beoordeelt of dat hier nodig is (R-063). */
export const EerstLatenReageren = () => (
  <Mededeling>
    <strong>Laat de inwoner misschien eerst reageren.</strong> Dit voorstel rust op een inkomen of vermogen dat de
    gemeente zelf vastlegde. Wijkt dat af van wat de inwoner opgaf, geef dan eerst gelegenheid te reageren (Algemene wet
    bestuursrecht, art. 4:7).
  </Mededeling>
);

function NogGeenVoorstel({
  aanvraag,
  reden,
}: {
  aanvraag: string;
  reden: Extract<Besluitvoorstel, { soort: 'geen' }>['reden'];
}) {
  const adres = `/bijstand/aanvragen/${encodeURIComponent(aanvraag)}`;
  return reden === 'beoordeling niet klaar' ? (
    <Paragraph>
      Er is nog geen voorstel: de beoordeling is niet klaar.{' '}
      <Link href={`${adres}/beoordeling`}>Naar de beoordeling</Link>
    </Paragraph>
  ) : (
    <Paragraph>
      {reden === 'berekening nodig'
        ? 'Er is nog geen voorstel: er is nog geen berekening vastgelegd.'
        : 'Er is nu geen voorstel: de berekening is verouderd. Reken opnieuw en leg de nieuwe vast.'}{' '}
      <Link href={`${adres}/berekening`}>Naar de berekening</Link>
    </Paragraph>
  );
}

const VELDEN = ['nietBehandelen', 'drempel', 'afwijkbedrag', 'afwijkreden', 'motivering'] as const;
const DREMPELKEUZES = [
  { waarde: 'ja', label: 'Ja, weigeren' },
  { waarde: 'nee', label: 'Nee, toch toekennen' },
] as const;

const jaOfNee = (keuze: boolean | null) => (keuze === null ? undefined : keuze ? ('ja' as const) : ('nee' as const));
const alsInvoer = (centen: number) => (centen / 100).toFixed(2).replace('.', ',');

function Formulier({
  besluit,
  onVastgelegd,
}: {
  besluit: Bijstandsbesluit;
  onVastgelegd: (besluit: Bijstandsbesluit, bericht: string) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const { kanNietBehandelen: uitgebleven } = besluit;
  const drempelkeuze = besluit.voorstel.soort !== 'geen' && besluit.voorstel.drempelkeuze;
  const afwijkenTot = besluit.voorstel.soort === 'geen' ? null : besluit.voorstel.afwijkenTot;
  // Een eerdere keuze die nu niet meer past, neemt het scherm niet mee: de API weigert haar.
  const [niet, zetNiet] = useState(uitgebleven !== null && besluit.nietBehandelen);
  const [weigert, zetWeigert] = useState(drempelkeuze ? besluit.weigertOmDrempel : null);
  const eerder = afwijkenTot === null ? null : besluit.afwijking;
  const [afwijken, zetAfwijken] = useState(eerder !== null);
  const [bedrag, zetBedrag] = useState(eerder === null ? '' : alsInvoer(eerder.bedrag));
  const [reden, zetReden] = useState(eerder?.reden ?? '');
  const [motivering, zetMotivering] = useState(besluit.motivering);
  const [gewijzigd, zetGewijzigd] = useState(false);
  useWaarschuwBijVertrek(gewijzigd);

  const vraagtDrempel = drempelkeuze && !niet;
  const kanAfwijken = afwijkenTot !== null && weigert !== true && !niet;
  const wijktAf = kanAfwijken && afwijken;
  function wijzig(doeHet: () => void) {
    if (bezig) return;
    doeHet();
    zetGewijzigd(true);
  }

  async function bewaar(aanbieden: boolean) {
    const centen = leesBedrag(bedrag);
    const nieuw = await doe(
      () =>
        slaBijstandsbesluitOp(
          besluit,
          {
            motivering: motivering.trim(),
            nietBehandelen: niet,
            weigertOmDrempel: niet ? null : weigert,
            afwijking: wijktAf ? { bedrag: centen ?? 0, reden: reden.trim() } : null,
          },
          aanbieden,
        ),
      aanbieden ? 'Het besluit is niet aangeboden' : 'Het concept is niet opgeslagen',
      {
        ...(aanbieden && vraagtDrempel && weigert === null && { drempel: 'Kies of de gemeente weigert.' }),
        ...(wijktAf && centen === null && { afwijkbedrag: GEEN_BEDRAG }),
        ...(wijktAf && reden.trim() === '' && { afwijkreden: 'Schrijf waarom de gemeente hier meer toekent.' }),
        ...(aanbieden && motivering.trim() === '' && { motivering: 'Schrijf waarom de gemeente dit besluit neemt.' }),
      },
    );
    if (!nieuw) return;
    onVastgelegd(
      nieuw,
      aanbieden
        ? 'Het besluit is aangeboden. Een ander stelt het vast.'
        : `Het concept is opgeslagen als versie ${nieuw.versie}.`,
    );
  }

  // Zonder voorstel is er alleen iets te schrijven als de consulent kiest voor niet behandelen.
  const kern =
    niet && uitgebleven !== null
      ? ({ soort: 'niet behandelen', stukken: uitgebleven.stukken } as const)
      : besluit.voorstel.soort === 'geen'
        ? null
        : besluit.voorstel;
  return (
    <>
      {kern !== null && (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Voorstel</dt>
          <dd>{besluitInWoorden(kern)}</dd>
        </dl>
      )}
      <p className="uitvoeringsplatform-uitleg">
        {!niet &&
          besluit.voorstel.soort !== 'geen' &&
          `Dit volgt uit de beoordeling${besluit.rustOp.berekening === null ? '' : ' en de berekening'}. `}
        {besluit.opgeslagenOp === null
          ? 'Er is nog niets opgeslagen.'
          : `Versie ${besluit.versie}, opgeslagen op ${tijdstip(besluit.opgeslagenOp)}.`}
      </p>
      <form
        ref={formulier}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void bewaar(false);
        }}
        aria-label="Besluit voorbereiden"
        className="bijstand__rekenen"
      >
        {melding}
        {uitgebleven !== null && (
          <fieldset className="uitvoeringsplatform-keuzegroep" data-veld="nietBehandelen">
            <legend>Gevraagde stukken kwamen niet</legend>
            <p className="uitvoeringsplatform-keuzegroep__uitleg">
              {hoofdletter(ontbrekend(uitgebleven.stukken))}. De inwoner kon dit sturen tot en met{' '}
              {datum(uitgebleven.uiterlijk)}. De gemeente kan de aanvraag dan niet behandelen, maar het hoeft niet. Dat
              besluit moet uiterlijk op {datum(uitgebleven.bekendTotEnMet)} bekend zijn (Algemene wet bestuursrecht,
              art. 4:5).
            </p>
            <label>
              <input type="checkbox" checked={niet} onChange={(e) => wijzig(() => zetNiet(e.target.checked))} />
              De gemeente behandelt deze aanvraag niet
            </label>
          </fieldset>
        )}
        {kern === null && besluit.voorstel.soort === 'geen' && (
          <NogGeenVoorstel aanvraag={besluit.aanvraag} reden={besluit.voorstel.reden} />
        )}
        {vraagtDrempel && (
          <div data-veld="drempel">
            <Keuzegroep
              id="drempelkeuze"
              legenda="Weigert de gemeente om het drempelbedrag?"
              uitleg="De bijzondere kosten in twaalf maanden zijn samen niet hoger dan het drempelbedrag. De gemeente kan dan weigeren, maar het hoeft niet (Participatiewet, art. 35 lid 2)."
              fout={foutBij('drempel')}
              opties={DREMPELKEUZES}
              gekozen={jaOfNee(weigert)}
              onKies={(keuze) => wijzig(() => zetWeigert(keuze === 'ja'))}
            />
          </div>
        )}
        {kanAfwijken && (
          <fieldset className="uitvoeringsplatform-keuzegroep">
            <legend>Afwijken van het beleid</legend>
            <p className="uitvoeringsplatform-keuzegroep__uitleg">
              Alleen als het beleid voor deze inwoner onevenredig uitpakt (Algemene wet bestuursrecht, art. 4:84). De
              inwoner krijgt dan meer dan berekend, hoogstens {toonBedrag(afwijkenTot)}.
            </p>
            <label>
              <input type="checkbox" checked={afwijken} onChange={(e) => wijzig(() => zetAfwijken(e.target.checked))} />
              De gemeente wijkt hier af en kent meer toe
            </label>
            {afwijken && (
              <>
                <div data-veld="afwijkbedrag">
                  <Bedragveld
                    id="afwijkbedrag"
                    label="Toe te kennen bedrag"
                    fout={foutBij('afwijkbedrag')}
                    waarde={bedrag}
                    onWijzig={(nieuw) => wijzig(() => zetBedrag(nieuw))}
                  />
                </div>
                <div data-veld="afwijkreden">
                  <Veld
                    id="afwijkreden"
                    label="Waarom wijkt de gemeente af?"
                    uitleg={`De inwoner leest dit in de brief. Hoogstens ${MAX_AFWIJKREDEN} tekens.`}
                    fout={foutBij('afwijkreden')}
                  >
                    {(koppeling) => (
                      <textarea
                        {...koppeling}
                        rows={3}
                        readOnly={bezig}
                        value={reden}
                        onChange={(e) => wijzig(() => zetReden(e.target.value))}
                      />
                    )}
                  </Veld>
                </div>
              </>
            )}
          </fieldset>
        )}
        {kern !== null && (
          <>
            <div data-veld="motivering">
              <Veld
                id="motivering"
                label="Motivering"
                uitleg={`Waarom neemt de gemeente dit besluit? De inwoner leest dit in de brief. Schrijf in gewone taal, zonder namen van medewerkers. Hoogstens ${MAX_MOTIVERING} tekens.`}
                fout={foutBij('motivering')}
              >
                {(koppeling) => (
                  <textarea
                    {...koppeling}
                    rows={6}
                    readOnly={bezig}
                    value={motivering}
                    onChange={(e) => wijzig(() => zetMotivering(e.target.value))}
                  />
                )}
              </Veld>
            </div>
            <div className="uitvoeringsplatform-verslag__knoppen">
              <Button type="submit" purpose="secondary" disabled={bezig}>
                Concept opslaan
              </Button>
              {besluit.ingesteld && (
                <Button type="button" purpose="primary" disabled={bezig} onClick={() => void bewaar(true)}>
                  Ter vaststelling aanbieden
                </Button>
              )}
            </div>
          </>
        )}
      </form>
    </>
  );
}
