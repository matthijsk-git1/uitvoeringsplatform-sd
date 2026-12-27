import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  type BerekeningBijAanvraag,
  haalBerekening,
  legBerekeningVast,
  type Proefberekening,
  type Rekenopgave,
  rekenOpProef,
} from './bff/bijstandsbeoordeling';
import { Berekeningsstappen } from './Berekeningsstappen';
import { type Bericht, useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { Bedragveld, GEEN_BEDRAG } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { Schermkop } from './Schermkop';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './zaak.css';
import './bijstand.css';

// De berekening bij een aanvraag voor bijzondere bijstand (R-065 tot en met R-067 van inkomen). De consulent rekent zo vaak op proef als hij wil; dat legt
// niets vast. Vastleggen kan alleen met het bedrag dat op het scherm staat: verandert de invoer, dan verdwijnt de proef. Het systeem rekent, het scherm
// toont alleen. Een voorstel, geen besluit.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; bij: BerekeningBijAanvraag }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'berekening-bericht';
const PROEF_ID = 'proefberekening';

export function BijstandberekeningScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState<Bericht>();
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBerekening(id).then(
      (bij) => actief && zetStand(bij ? { soort: 'gevonden', bij } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const bij = stand.soort === 'gevonden' ? stand.bij : undefined;
  return (
    <div className="zaak bijstand">
      <Link href={`/bijstand/aanvragen/${encodeURIComponent(id)}`}>Terug naar de aanvraag</Link>
      <div className="zaak__kop">
        <Schermkop titel="Berekening" bij="bij aanvraag" zaaknummer={bij?.zaaknummer} />
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {bericht && <Mededeling soort={bericht.soort}>{bericht.tekst}</Mededeling>}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De berekening kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {bij && (
        <div className="zaak__overzicht">
          <div className="zaak__kolom">
            <Rekenen
              // Na het vastleggen begint het formulier opnieuw, met wat er nu vastligt.
              key={bij.volgnummer}
              bij={bij}
              onVastgelegd={(nieuw) => {
                zetStand({ soort: 'gevonden', bij: nieuw });
                zetBericht({ soort: 'info', tekst: `De berekening is vastgelegd als nummer ${nieuw.volgnummer}.` });
                focusNa(STATUS_ID);
              }}
            />
          </div>
          <div className="zaak__kolom">
            <Vastgelegd bij={bij} />
          </div>
        </div>
      )}
    </div>
  );
}

function Vastgelegd({ bij: { berekening, volgnummer, vastgelegdOp, verouderd } }: { bij: BerekeningBijAanvraag }) {
  return (
    <Kaart variant="overzicht" titel="Vastgelegde berekening">
      {berekening === null || vastgelegdOp === null ? (
        <Paragraph>Er is nog niets vastgelegd.</Paragraph>
      ) : (
        <>
          <p className="uitvoeringsplatform-uitleg">
            Nummer {volgnummer}, vastgelegd op {tijdstip(vastgelegdOp)}.
          </p>
          {verouderd && (
            <Mededeling>
              <strong>Deze berekening is verouderd.</strong> Daarna veranderde een gegeven, een antwoord of een regel
              van de gemeente. Reken opnieuw en leg de nieuwe vast.
            </Mededeling>
          )}
          <Berekeningsstappen berekening={berekening} />
        </>
      )}
    </Kaart>
  );
}

interface Regel {
  sleutel: number;
  bedrag: string;
  herkomst: string;
}

const alsInvoer = (centen: number) => (centen / 100).toFixed(2).replace('.', ',');
const VELDEN = ['opgave', 'eerdere'] as const;

function Rekenen({
  bij: { aanvraag, volgnummer, berekening },
  onVastgelegd,
}: {
  bij: BerekeningBijAanvraag;
  onVastgelegd: (bij: BerekeningBijAanvraag) => void;
}) {
  const { bezig, doe, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const eerst = berekening?.invoer;
  const [regels, zetRegels] = useState<readonly Regel[]>(() =>
    (eerst?.andereKosten ?? []).map((k, i) => ({ sleutel: i, bedrag: alsInvoer(k.bedrag), herkomst: k.herkomst })),
  );
  const [volgende, zetVolgende] = useState(regels.length);
  /** Undefined zolang er niet naar gevraagd hoeft te worden (R-066). */
  const [eerdere, zetEerdere] = useState<Omit<Regel, 'sleutel'> | undefined>(() =>
    eerst?.eerdereKosten
      ? { bedrag: alsInvoer(eerst.eerdereKosten.bedrag), herkomst: eerst.eerdereKosten.herkomst }
      : undefined,
  );
  const [proef, zetProef] = useState<{ opgave: Rekenopgave; uitkomst: Proefberekening }>();
  const [gewijzigd, zetGewijzigd] = useState(false);
  /** Telt elke wijziging, zodat een antwoord op oudere invoer te herkennen is. */
  const wijziging = useRef(0);
  const [ingehaald, zetIngehaald] = useState(false);
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(gewijzigd || proef?.uitkomst.soort === 'berekend');

  /** Andere invoer: wat er op het scherm staat, hoort er niet meer bij. */
  function wijzig(doeHet: () => void) {
    doeHet();
    wijziging.current += 1;
    zetProef(undefined);
    zetGewijzigd(true);
  }

  const leesRegel = ({ bedrag, herkomst }: Omit<Regel, 'sleutel'>) => ({
    bedrag: leesBedrag(bedrag),
    herkomst: herkomst.trim(),
  });
  const regelfout = (regel: Omit<Regel, 'sleutel'>): string | undefined => {
    const { bedrag, herkomst } = leesRegel(regel);
    if (bedrag === null) return GEEN_BEDRAG;
    return herkomst === '' ? 'Schrijf waar dit bedrag uit blijkt.' : undefined;
  };

  async function reken(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const fout = {
      opgave: regels.map(regelfout).find((f) => f !== undefined),
      eerdere: eerdere && regelfout(eerdere),
    };
    const opgave: Rekenopgave = {
      andereKosten: regels.map((r) => ({ ...leesRegel(r), bedrag: leesBedrag(r.bedrag) ?? 0 })),
      eerdereKosten: eerdere ? { ...leesRegel(eerdere), bedrag: leesBedrag(eerdere.bedrag) ?? 0 } : null,
    };
    const begonnenBij = wijziging.current;
    zetIngehaald(false);
    const uitkomst = await doe(() => rekenOpProef(aanvraag, opgave), 'Er is niet gerekend', {
      ...(fout.opgave && { opgave: fout.opgave }),
      ...(fout.eerdere && { eerdere: fout.eerdere }),
    });
    if (!uitkomst) return;
    // Tijdens het rekenen is de invoer veranderd: deze uitkomst hoort niet bij wat er nu staat.
    if (wijziging.current !== begonnenBij) {
      zetIngehaald(true);
      return;
    }
    zetProef({ opgave, uitkomst });
    if (uitkomst.soort === 'berekend' && uitkomst.berekening.drempel.uitkomst === 'eerdere kosten nodig') {
      zetEerdere((e) => e ?? { bedrag: '', herkomst: '' });
    }
    focusNa(PROEF_ID);
  }

  async function legVast() {
    if (proef?.uitkomst.soort !== 'berekend') return;
    const { opgave, uitkomst } = proef;
    const nieuw = await doe(
      () => legBerekeningVast(aanvraag, { ...opgave, gezien: volgnummer, bijstand: uitkomst.berekening.bijstand }),
      'De berekening is niet vastgelegd',
    );
    if (nieuw) onVastgelegd(nieuw);
  }

  return (
    <Kaart variant="overzicht" titel="Rekenen">
      <p className="uitvoeringsplatform-uitleg">
        Het systeem neemt de eigen bijdrage, het inkomen en het vermogen uit de beoordeling, en de bedragen en
        percentages van de gemeente. Je kunt zo vaak rekenen als je wilt; dat legt niets vast.
      </p>
      <form
        ref={formulier}
        noValidate
        onSubmit={(e) => void reken(e)}
        aria-label="Rekenen"
        className="bijstand__rekenen"
      >
        {melding}
        <div data-veld="opgave">
          <Paragraph>
            Heeft de inwoner in deze draagkrachtperiode al andere bijzondere kosten zelf betaald? Die gaan van de
            draagkracht af.
          </Paragraph>
          {regels.map((regel, i) => (
            <fieldset key={regel.sleutel} className="uitvoeringsplatform-keuzegroep">
              <legend>Andere kosten {i + 1}</legend>
              <Kostenvelden
                id={`andere-${regel.sleutel}`}
                regel={regel}
                fout={foutBij('opgave') && regelfout(regel)}
                onWijzig={(deel) =>
                  wijzig(() => zetRegels(regels.map((r) => (r.sleutel === regel.sleutel ? { ...r, ...deel } : r))))
                }
              />
              <Button
                type="button"
                purpose="secondary"
                aria-label={`Andere kosten ${i + 1} weghalen`}
                onClick={() => {
                  wijzig(() => zetRegels(regels.filter((r) => r.sleutel !== regel.sleutel)));
                  focusNa('andere-toevoegen');
                }}
              >
                Weghalen
              </Button>
            </fieldset>
          ))}
          {foutBij('opgave') && !regels.some(regelfout) && <Paragraph>{foutBij('opgave')}</Paragraph>}
          <Button
            id="andere-toevoegen"
            type="button"
            purpose="secondary"
            onClick={() => {
              wijzig(() => zetRegels([...regels, { sleutel: volgende, bedrag: '', herkomst: '' }]));
              zetVolgende(volgende + 1);
              focusNa(`andere-${volgende}-bedrag`);
            }}
          >
            Andere kosten toevoegen
          </Button>
        </div>
        {eerdere && (
          <div data-veld="eerdere">
            <fieldset className="uitvoeringsplatform-keuzegroep">
              <legend>Eerdere noodzakelijke kosten</legend>
              <p className="uitvoeringsplatform-keuzegroep__uitleg">
                De kosten van nu komen niet boven het drempelbedrag uit. Tel daarom ook de andere noodzakelijke
                bijzondere kosten van de twaalf maanden tot de aanvraag, ook als de inwoner er geen bijstand voor vroeg.
                Vul 0 in als die er niet zijn.
              </p>
              <Kostenvelden
                id="eerdere"
                regel={eerdere}
                fout={foutBij('eerdere') && (regelfout(eerdere) ?? foutBij('eerdere'))}
                onWijzig={(deel) => wijzig(() => zetEerdere({ ...eerdere, ...deel }))}
              />
              <Button
                type="button"
                purpose="secondary"
                onClick={() => {
                  wijzig(() => zetEerdere(undefined));
                  focusNa('andere-toevoegen');
                }}
              >
                Eerdere kosten weghalen
              </Button>
            </fieldset>
          </div>
        )}
        <div className="uitvoeringsplatform-verslag__knoppen">
          <Button
            type="submit"
            purpose={proef?.uitkomst.soort === 'berekend' ? 'secondary' : 'primary'}
            disabled={bezig}
          >
            Rekenen
          </Button>
        </div>
        {ingehaald && (
          <Mededeling soort="info" rol="status">
            Je veranderde iets terwijl er werd gerekend. Reken opnieuw.
          </Mededeling>
        )}
      </form>
      {proef && (
        <section id={PROEF_ID} className="bijstand__proef" tabIndex={-1} aria-label="Proefberekening">
          {proef.uitkomst.soort === 'berekend' ? (
            <>
              <Berekeningsstappen berekening={proef.uitkomst.berekening} />
              {proef.uitkomst.berekening.drempel.uitkomst !== 'eerdere kosten nodig' && (
                <Button purpose="primary" disabled={bezig} onClick={() => void legVast()}>
                  Deze berekening vastleggen
                </Button>
              )}
            </>
          ) : (
            <Mededeling soort="fout">{nietTeBerekenen(proef.uitkomst)}</Mededeling>
          )}
        </section>
      )}
    </Kaart>
  );
}

function Kostenvelden({
  id,
  regel,
  fout,
  onWijzig,
}: {
  id: string;
  regel: Omit<Regel, 'sleutel'>;
  fout: string | undefined;
  onWijzig: (deel: Partial<Omit<Regel, 'sleutel'>>) => void;
}) {
  const bijBedrag = leesBedrag(regel.bedrag) === null;
  return (
    <>
      <Bedragveld
        id={`${id}-bedrag`}
        label="Bedrag"
        fout={bijBedrag ? fout : undefined}
        waarde={regel.bedrag}
        onWijzig={(bedrag) => onWijzig({ bedrag })}
      />
      <Veld
        id={`${id}-herkomst`}
        label="Waar blijkt dat uit?"
        uitleg="Bijvoorbeeld een nota. Schrijf niets over de gezondheid."
        fout={bijBedrag ? undefined : fout}
      >
        {(koppeling) => (
          <input
            {...koppeling}
            type="text"
            autoComplete="off"
            value={regel.herkomst}
            onChange={(e) => onWijzig({ herkomst: e.target.value })}
          />
        )}
      </Veld>
    </>
  );
}

/** Er is niet gerekend: wat er ontbreekt. Een oud bedrag telt nooit door (V-I19). */
function nietTeBerekenen(uitkomst: Exclude<Proefberekening, { soort: 'berekend' }>): string {
  switch (uitkomst.soort) {
    case 'feiten ontbreken':
      return `Er is niet gerekend. Bij de beoordeling ontbreekt nog: ${uitkomst.feiten.join(', ')}.`;
    case 'parameters ontbreken':
      return `Er is niet gerekend. Voor ${datum(uitkomst.dag)} is nog niet vastgelegd: ${uitkomst.namen.join(', ')}. Neem contact op met beheer.`;
    case 'eigen drempelbedrag te hoog':
      return 'Er is niet gerekend. Het drempelbedrag van de gemeente is hoger dan het landelijke. Neem contact op met beheer.';
    case 'geen rekenregels':
      return `Er is niet gerekend. Voor ${datum(uitkomst.dag)} zijn er geen rekenregels.`;
    case 'vermogen opnieuw vragen':
      return `Er is niet gerekend. De inwoner zag een hogere vermogensgrens dan ${toonBedrag(uitkomst.grens)}, de grens die geldt. Vraag het vermogen opnieuw en leg het vast bij de beoordeling.`;
  }
}
