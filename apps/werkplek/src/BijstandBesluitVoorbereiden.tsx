import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useState } from 'react';
import {
  type Besluitvoorstel,
  type Bijstandsbesluit,
  MAX_AFWIJKREDEN,
  MAX_MOTIVERING,
  slaBijstandsbesluitOp,
} from './bff/bijstandsbesluit';
import { bijstandsaanvraagscherm } from './bff/inkomen';
import { puntBuitenDeRoute } from './BijstandEerstNodig';
import { useBijstandshandeling } from './Bijstandhandeling';
import { EerstNodig, type Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Bedragveld, GEEN_BEDRAG } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { hoofdletter } from './Jeugdhandeling';
import { alsInvoer, besluitInWoorden, ontbrekend } from './opmaak-bijstand';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { telt } from './gebruik';

// Het besluit voorbereiden (R-066 en R-068 van inkomen). Soort en bedrag volgen uit de beoordeling en de berekening. De consulent motiveert, kiest of de
// gemeente om het drempelbedrag weigert, en kan met een reden van het beleid afwijken (Awb 4:84). Kwamen gevraagde stukken niet, dan kan hij voorstellen de
// aanvraag niet te behandelen (Awb 4:5). Het scherm vult geen keuze in. Elke keer opslaan is een
// nieuwe versie; aanbieden geldt voor precies wat er dan op het scherm staat. Vrije tekst over een inwoner: niets in browseropslag of in een log.

export function BijstandBesluitVoorbereiden({
  besluit,
  ernaast,
  uitkomst,
  onVastgelegd,
}: {
  besluit: Bijstandsbesluit;
  /** De brief zoals ze wordt. */
  ernaast: ReactNode;
  /** Wat er het laatst is opgeslagen of aangeboden. */
  uitkomst: ReactNode;
  onVastgelegd: (besluit: Bijstandsbesluit, bericht: string) => void;
}) {
  const { voorstel, kanNietBehandelen } = besluit;
  const focusNa = useFocusNa();
  return (
    <>
      <EerstNodig punten={watEerstMoet(besluit, () => focusNa('motivering'))} />
      <Schrijfindeling ernaast={ernaast}>
        <Kaart variant="overzicht" titel="Voorbereiden">
          {voorstel.soort === 'geen' && kanNietBehandelen === null ? (
            <>
              {uitkomst}
              <Paragraph>Er is nu geen voorstel om een besluit op te baseren.</Paragraph>
            </>
          ) : (
            <Formulier
              // Na het opslaan begint het formulier opnieuw, met wat er nu vastligt.
              key={besluit.versie}
              besluit={besluit}
              uitkomst={uitkomst}
              onVastgelegd={onVastgelegd}
            />
          )}
        </Kaart>
      </Schrijfindeling>
    </>
  );
}

/** Wat het besluit nu tegenhoudt, en wat de consulent moet weten voordat hij verdergaat. */
function watEerstMoet(b: Bijstandsbesluit, naarDeMotivering: () => void): Punt[] {
  const houdtTegen = { soort: 'houdt tegen', houdt: 'het besluit' } as const;
  const adres = bijstandsaanvraagscherm(b.aanvraag);
  const punten: Punt[] = puntBuitenDeRoute(b.zaakkop.buitenDeRoute);
  if (b.teruggestuurd) {
    punten.push({
      sleutel: 'teruggestuurd',
      ...houdtTegen,
      naam: `teruggestuurd op ${tijdstip(b.teruggestuurd.op)}`,
      tekst: (
        <>
          <span className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</span> Pas het besluit aan en bied
          het opnieuw aan. De beslistermijn loopt door.
        </>
      ),
      actie: (
        <Button purpose="secondary" onClick={naarDeMotivering}>
          Naar de motivering
        </Button>
      ),
    });
  }
  if (b.veranderd) {
    const verbruik =
      b.draagkrachtNu === null
        ? ''
        : `Een ander besluit verbruikte draagkracht van deze inwoner. Er is nu nog ${toonBedrag(b.draagkrachtNu)} over. `;
    punten.push({
      sleutel: 'veranderd',
      ...houdtTegen,
      naam: 'na het opslaan veranderde er iets waar dit besluit op rust',
      tekst: `${verbruik}${b.voorstel.soort === 'geen' ? '' : 'Kijk na of je motivering nog klopt en sla het opnieuw op.'}`,
    });
  } else if (b.inrichtingVeranderd) {
    punten.push({
      sleutel: 'inrichting',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De gemeente wijzigde na het aanbieden wie besluiten ondertekent. Kijk het besluit na en bied het opnieuw aan.',
    });
  }
  if (b.voorstel.soort === 'geen') {
    const { reden } = b.voorstel;
    const beoordelen = reden === 'beoordeling niet klaar';
    punten.push({
      sleutel: 'voorstel',
      ...houdtTegen,
      naam: reden,
      tekst: NOG_GEEN_VOORSTEL[reden],
      actie: (
        <Link href={`${adres}/${beoordelen ? 'beoordeling' : 'berekening'}`}>
          {beoordelen ? 'Naar de beoordeling' : 'Naar de berekening'}
        </Link>
      ),
    });
  }
  // Wat een aanvraag op papier niet zei, moet voor het besluit bekend zijn (R-097).
  if (b.ontbreekt.includes('woonsituatie')) {
    punten.push({
      sleutel: 'woonsituatie',
      ...houdtTegen,
      naam: 'woonsituatie niet bekend',
      tekst: 'De gemeente weet nog niet met wie de inwoner woont. Vraag ernaar en leg het vast.',
      actie: <Link href={`${adres}/beoordeling`}>Naar de beoordeling</Link>,
    });
  }
  if (b.ontbreekt.includes('toestemming partner')) {
    punten.push({
      sleutel: 'toestemming',
      ...houdtTegen,
      naam: 'antwoord van de partner niet bekend',
      tekst:
        'De gemeente weet nog niet of de partner het eens is met de aanvraag. Vraag om de toestemming. Komt die niet, dan kun je voorstellen de aanvraag niet te behandelen.',
      actie: <Link href={`${adres}/stukken`}>Naar de stukken</Link>,
    });
  }
  if (b.ontbreekt.includes('rekeningnummer')) {
    punten.push({
      sleutel: 'rekeningnummer',
      ...houdtTegen,
      naam: 'rekeningnummer niet bekend',
      tekst:
        'Zonder rekeningnummer van de inwoner kan de gemeente geen bijstand toekennen. Vraag ernaar en leg het vast.',
      actie: <Link href={`${adres}/betaling`}>Naar de betaling</Link>,
    });
  }
  if (!b.ingesteld) {
    punten.push({
      sleutel: 'ondertekening',
      ...houdtTegen,
      naam: 'ondertekening niet ingesteld',
      tekst:
        'Aanbieden kan nog niet: de gemeente heeft voor Inkomen geen functie of mandaatbesluit ingesteld. Neem contact op met beheer.',
    });
  }
  if (b.eerstLatenReageren) {
    punten.push({
      sleutel: 'reageren',
      soort: 'aandacht',
      naam: 'laat de inwoner misschien eerst reageren',
      tekst: EERST_REAGEREN,
    });
  }
  if (b.stand === 'wacht op vaststellen') {
    punten.push({
      sleutel: 'aangeboden',
      soort: 'informatie',
      naam: 'dit besluit is aangeboden',
      tekst: 'Een ander stelt het vast. Sla je het opnieuw op, dan is het niet meer aangeboden.',
    });
  }
  return punten;
}

const EERST_REAGEREN =
  'Dit voorstel rust op een inkomen of vermogen dat de gemeente zelf vastlegde. Wijkt dat af van wat de inwoner opgaf, geef dan eerst gelegenheid te reageren (Algemene wet bestuursrecht, art. 4:7).';

/** Een mens beoordeelt of dat hier nodig is (R-063). */
export const EerstLatenReageren = () => (
  <Mededeling>
    <strong>Laat de inwoner misschien eerst reageren.</strong> {EERST_REAGEREN}
  </Mededeling>
);

const NOG_GEEN_VOORSTEL: Readonly<Record<Extract<Besluitvoorstel, { soort: 'geen' }>['reden'], string>> = {
  'beoordeling niet klaar': 'Er is nog geen voorstel. Maak eerst de beoordeling af.',
  'berekening nodig': 'Er is nog geen voorstel. Reken eerst, en leg de berekening vast.',
  'berekening verouderd': 'Er is nu geen voorstel. Reken opnieuw en leg de nieuwe berekening vast.',
};

const VELDEN = ['nietBehandelen', 'drempel', 'afwijkbedrag', 'afwijkreden', 'motivering'] as const;
const DREMPELKEUZES = [
  { waarde: 'ja', label: 'Ja, weigeren' },
  { waarde: 'nee', label: 'Nee, toch toekennen' },
] as const;

const jaOfNee = (keuze: boolean | null) => (keuze === null ? undefined : keuze ? ('ja' as const) : ('nee' as const));

function Formulier({
  besluit,
  uitkomst,
  onVastgelegd,
}: {
  besluit: Bijstandsbesluit;
  uitkomst: ReactNode;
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
      {!niet && besluit.voorstel.soort !== 'geen' && (
        <p className="uitvoeringsplatform-uitleg">
          Dit volgt uit de beoordeling{besluit.rustOp.berekening !== null && ' en de berekening'}.
        </p>
      )}
      <form
        {...telt('bijstandsbesluit')}
        ref={formulier}
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void bewaar(false);
        }}
        aria-label="Besluit voorbereiden"
        className="bijstand__rekenen"
      >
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
              <input
                id="niet-behandelen"
                type="checkbox"
                checked={niet}
                onChange={(e) => wijzig(() => zetNiet(e.target.checked))}
              />
              De gemeente behandelt deze aanvraag niet
            </label>
          </fieldset>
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
              <input
                id="afwijken"
                type="checkbox"
                checked={afwijken}
                onChange={(e) => wijzig(() => zetAfwijken(e.target.checked))}
              />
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
            <Opslagbalk
              opgeslagenOp={besluit.opgeslagenOp}
              gewijzigd={gewijzigd}
              uitkomst={
                <>
                  {melding}
                  {uitkomst}
                </>
              }
            >
              <Button type="submit" purpose="secondary" disabled={bezig}>
                Concept opslaan
              </Button>
              {besluit.ingesteld && (
                <Button type="button" purpose="primary" disabled={bezig} onClick={() => void bewaar(true)}>
                  Ter vaststelling aanbieden
                </Button>
              )}
            </Opslagbalk>
          </>
        )}
      </form>
    </>
  );
}
