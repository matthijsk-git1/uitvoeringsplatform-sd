import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { MAX_MOTIVERING } from './bff/bijstandsbesluit';
import {
  type Bijstandsvervolgbesluit,
  haalVervolgbesluit,
  legVervolgverzendingVast,
  slaVervolgbesluitOp,
  verbeterVervolgverzending,
} from './bff/bijstandsvervolgbesluit';
import { bijstandsstand } from './bijstandeisen';
import { BijstandBesluitVersturen } from './BijstandBesluitVersturen';
import { Bekendgemaakt } from './BijstandbesluitScherm';
import { BijstandVerzenddagVerbeteren } from './BijstandVerzenddagVerbeteren';
import { useBijstandshandeling } from './Bijstandhandeling';
import { Bijstandsbrief } from './Bijstandsbrief';
import { Vervolgverschil } from './BijstandVervolgverschil';
import { EerstNodig, type Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Bedragveld, GEEN_BEDRAG } from './Invoervelden';
import { tijdstip } from './opmaak';
import { alsInvoer } from './opmaak-bijstand';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { BijstandZaakkop } from './Zaakkop';
import { telt } from './gebruik';
import './zaak.css';
import './bijstand.css';

// Een besluit na een toekenning (R-068 en R-070 van inkomen, ADR-0047; V-I8, V-I18), voor de consulent: terugvorderen tot het hoogste bedrag dat kan, of
// ervan afzien, altijd met een motivering. Een ander stelt het vast. Het scherm vult geen keuze in. Vrije tekst over een inwoner: niets in browseropslag
// of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: Bijstandsvervolgbesluit }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'vervolgbesluit-bericht';
const MOTIVERING = 'vervolgbesluit-motivering';

export function BijstandvervolgbesluitScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalVervolgbesluit(id).then(
      (besluit) => actief && zetStand(besluit ? { soort: 'gevonden', besluit } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const besluit = stand.soort === 'gevonden' ? stand.besluit : undefined;
  const vastgelegd = (nieuw: Bijstandsvervolgbesluit, tekst: string) => {
    zetStand({ soort: 'gevonden', besluit: nieuw });
    zetBericht(tekst);
    focusNa(STATUS_ID);
  };
  const versturen = besluit?.stand === 'vastgesteld, nog te versturen';
  // Zolang er een formulier staat, hoort de uitkomst bij de knoppen eronder (Schrijfscherm.tsx).
  const voorbereiden = besluit !== undefined && !versturen && besluit.belet === null;
  const uitkomst = (
    <div role="status" id={STATUS_ID} tabIndex={-1}>
      {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
    </div>
  );
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Terugvorderen" geenToegang={stand.soort === 'niet gevonden'} zaak={besluit} />
      {!voorbereiden && uitkomst}
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {besluit && (
        <>
          {voorbereiden && <EerstNodig punten={watEerstMoet(besluit, () => focusNa(MOTIVERING))} />}
          <Schrijfindeling
            ernaast={
              <>
                {(voorbereiden || versturen) && <Brief besluit={besluit} />}
                {/* Is er een brief, dan staan deze bedragen daarin. */}
                {voorbereiden && besluit.tekst === null && besluit.vervolg && (
                  <Vervolgverschil vervolg={besluit.vervolg} />
                )}
              </>
            }
          >
            {versturen ? (
              <BijstandBesluitVersturen
                verstuur={(dag) => legVervolgverzendingVast(besluit, dag)}
                uiterlijk={null}
                onVastgelegd={vastgelegd}
              />
            ) : voorbereiden ? (
              <Kaart variant="overzicht" titel="Voorbereiden">
                {/* Na het opslaan begint het formulier opnieuw, met wat er nu vastligt. */}
                <Formulier key={besluit.versie} besluit={besluit} uitkomst={uitkomst} onVastgelegd={vastgelegd} />
              </Kaart>
            ) : (
              <Kaart variant="overzicht" titel="Nu geen besluit">
                <Paragraph>{geenBesluit(besluit)}</Paragraph>
              </Kaart>
            )}
            {besluit.eerder.map((eerder) => (
              <Eerder
                key={eerder.volgnummer}
                besluit={besluit}
                eerder={eerder}
                terNaslag={versturen}
                onVerbeterd={vastgelegd}
              />
            ))}
          </Schrijfindeling>
        </>
      )}
    </div>
  );
}

function geenBesluit({ belet, eerder }: Bijstandsvervolgbesluit): string {
  if (belet === 'niets terug te vorderen')
    return `Er is ${eerder.length > 0 ? 'nu niets meer' : 'niets'} terug te vorderen.`;
  return (belet && bijstandsstand(belet)) ?? '';
}

/** Een besluit dat al bekend is: wanneer, tot wanneer bezwaar kan, en de brief. */
function Eerder({
  besluit: { aanvraag, aan, zaaknummer },
  eerder: { volgnummer, tekst, bekendmaking },
  terNaslag,
  onVerbeterd,
}: {
  besluit: Bijstandsvervolgbesluit;
  eerder: Bijstandsvervolgbesluit['eerder'][number];
  terNaslag: boolean;
  onVerbeterd: (besluit: Bijstandsvervolgbesluit, bericht: string) => void;
}) {
  return (
    <Bekendgemaakt besluit={{ tekst, bekendmaking }}>
      <details>
        <summary>De brief met kenmerk {tekst.kenmerk}</summary>
        <Bijstandsbrief
          kopId={`bijstandsbrief-${volgnummer}`}
          tekst={tekst}
          aan={aan}
          zaaknummer={zaaknummer}
          terNaslag={terNaslag}
        />
      </details>
      {bekendmaking.kanaal === 'post' && (
        <BijstandVerzenddagVerbeteren
          volgnummer={volgnummer}
          nu={bekendmaking}
          verbeter={(nieuw) => verbeterVervolgverzending(aanvraag, volgnummer, nieuw)}
          onVerbeterd={onVerbeterd}
        />
      )}
    </Bekendgemaakt>
  );
}

function Brief({ besluit: { tekst, aan, zaaknummer, versie } }: { besluit: Bijstandsvervolgbesluit }) {
  return (
    <Kaart variant="overzicht" titel="De brief">
      {tekst === null ? (
        <Paragraph>
          {versie === 0
            ? 'Sla een concept op om de brief te zien.'
            : 'De opgeslagen versie past niet meer bij de gegevens van nu. Sla het besluit opnieuw op om de brief te zien.'}
        </Paragraph>
      ) : (
        <>
          <p className="uitvoeringsplatform-uitleg">
            {'kenmerk' in tekst
              ? 'Zo is het besluit vastgesteld. Er verandert niets meer aan.'
              : `Zo wordt de brief met versie ${versie}. Het kenmerk en de dagtekening komen erbij als het besluit is vastgesteld.`}
          </p>
          <Bijstandsbrief tekst={tekst} aan={aan} zaaknummer={zaaknummer} />
        </>
      )}
    </Kaart>
  );
}

/** Wat het besluit nu tegenhoudt, en wat de consulent moet weten voordat hij verdergaat. */
function watEerstMoet(b: Bijstandsvervolgbesluit, naarDeMotivering: () => void): Punt[] {
  const houdtTegen = { soort: 'houdt tegen', houdt: 'het besluit' } as const;
  const punten: Punt[] = [];
  if (b.teruggestuurd) {
    punten.push({
      sleutel: 'teruggestuurd',
      ...houdtTegen,
      naam: `teruggestuurd op ${tijdstip(b.teruggestuurd.op)}`,
      tekst: (
        <>
          <span className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</span> Pas het besluit aan en bied
          het opnieuw aan.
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
    punten.push({
      sleutel: 'veranderd',
      ...houdtTegen,
      naam: 'na het opslaan veranderde er iets waar dit besluit op rust',
      tekst: 'Kijk na of je keuze en je motivering nog kloppen, en sla het opnieuw op.',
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
  if (!b.ingesteld) {
    punten.push({
      sleutel: 'ondertekening',
      ...houdtTegen,
      naam: 'ondertekening niet ingesteld',
      tekst:
        'Aanbieden kan nog niet: de gemeente heeft voor Inkomen geen functie of mandaatbesluit ingesteld. Neem contact op met beheer.',
    });
  }
  if (b.stand === 'wacht op vaststellen') {
    punten.push({
      sleutel: 'aangeboden',
      soort: 'informatie',
      naam: 'dit besluit is aangeboden',
      tekst: 'Een ander stelt het vast. Sla je het opnieuw op, dan is het niet meer aangeboden.',
    });
  } else {
    punten.push({
      sleutel: 'reageren',
      soort: 'aandacht',
      naam: 'laat de inwoner misschien eerst reageren',
      tekst:
        'Rust dit besluit op gegevens die niet van de inwoner zelf komen, geef dan eerst gelegenheid te reageren (Algemene wet bestuursrecht, art. 4:8). Schrijf in de motivering wat de inwoner zei.',
    });
  }
  return punten;
}

const VELDEN = ['keuze', 'bedrag', 'motivering'] as const;
const KEUZES = [
  { waarde: 'terugvorderen', label: 'De gemeente vordert terug' },
  { waarde: 'afzien', label: 'De gemeente ziet ervan af' },
] as const;

function Formulier({
  besluit,
  uitkomst,
  onVastgelegd,
}: {
  besluit: Bijstandsvervolgbesluit;
  uitkomst: ReactNode;
  onVastgelegd: (besluit: Bijstandsvervolgbesluit, bericht: string) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const { kern, vervolg } = besluit;
  const [keuze, zetKeuze] = useState(
    kern === null ? undefined : kern.soort === 'terugvordering' ? ('terugvorderen' as const) : ('afzien' as const),
  );
  const [bedrag, zetBedrag] = useState(kern?.soort === 'terugvordering' ? alsInvoer(kern.bedrag) : '');
  const [motivering, zetMotivering] = useState(besluit.motivering);
  const [gewijzigd, zetGewijzigd] = useState(false);
  useWaarschuwBijVertrek(gewijzigd);
  function wijzig(doeHet: () => void) {
    if (bezig) return;
    doeHet();
    zetGewijzigd(true);
  }

  async function bewaar(aanbieden: boolean) {
    const centen = leesBedrag(bedrag);
    const nieuw = await doe(
      () =>
        slaVervolgbesluitOp(
          besluit,
          { bedrag: keuze === 'terugvorderen' ? (centen ?? 0) : null, motivering: motivering.trim() },
          aanbieden,
        ),
      aanbieden ? 'Het besluit is niet aangeboden' : 'Het concept is niet opgeslagen',
      {
        // Zonder keuze zou de API "afzien" lezen.
        ...(keuze === undefined && { keuze: 'Kies of de gemeente terugvordert.' }),
        ...(keuze === 'terugvorderen' && centen === null && { bedrag: GEEN_BEDRAG }),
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

  return (
    <form
      {...telt('bijstandsvervolgbesluit')}
      ref={formulier}
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void bewaar(false);
      }}
      aria-label="Besluit over terugvorderen voorbereiden"
      className="bijstand__rekenen"
    >
      <div data-veld="keuze">
        <Keuzegroep
          id="vervolgbesluit-keuze"
          legenda="Vordert de gemeente terug?"
          uitleg="Het kan, maar het hoeft niet. Weeg wat het voor de inwoner betekent. Bij dringende redenen kan de gemeente er geheel of deels van afzien (Participatiewet, art. 58 lid 8)."
          opties={KEUZES}
          gekozen={keuze}
          fout={foutBij('keuze')}
          onKies={(gekozen) => wijzig(() => zetKeuze(gekozen))}
        />
      </div>
      {keuze === 'terugvorderen' && vervolg && (
        <div data-veld="bedrag">
          <Bedragveld
            id="vervolgbesluit-bedrag"
            label="Bedrag dat de inwoner terugbetaalt"
            uitleg={`Hoogstens ${toonBedrag(vervolg.hoogstens)}. Kies minder als de gemeente deels afziet.`}
            fout={foutBij('bedrag')}
            waarde={bedrag}
            onWijzig={(nieuw) => wijzig(() => zetBedrag(nieuw))}
          />
        </div>
      )}
      <div data-veld="motivering">
        <Veld
          id={MOTIVERING}
          label="Motivering"
          uitleg={`Hoe woog de gemeente de gevolgen voor de inwoner? De inwoner leest dit in de brief. Schrijf in gewone taal, zonder namen van medewerkers. Hoogstens ${MAX_MOTIVERING} tekens.`}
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
    </form>
  );
}
