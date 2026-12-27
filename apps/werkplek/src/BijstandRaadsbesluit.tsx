import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { leesBedrag, toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import { legRaadsbesluitVast, type Raadsbesluit, TOEVOEGINGSOORTEN } from './bff/bijstandsbeoordeling';
import type { Blokprops } from './BijstandbeoordelingScherm';
import { useBijstandshandeling } from './Bijstandhandeling';
import { useFocusNa } from './focus-na';
import { isVastgesteld } from './opmaak-bijstand';
import { Bedragveld, Datumveld, GEEN_BEDRAG, GEEN_DAG } from './Invoervelden';
import { hoofdletter, Knoppen } from './Jeugdhandeling';
import { datum } from './opmaak';
import { Veldenrij } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// Het besluit van de Raad voor Rechtsbijstand overnemen (R-060 en R-064 van inkomen): de eigen bijdrage en wat de regels verder nodig hebben. Niets over
// de rechtszaak. Een signaal houdt nooit iets tegen.

const SIGNALEN: Readonly<Record<Raadsbesluit['signalen'][number], string>> = {
  'verlaging ontbreekt':
    'In het besluit staat niet dat de Raad de verlaging toepaste. Vraag de inwoner om dit bij de Raad na te gaan. Wacht er niet op met beslissen.',
  'bedrag niet bekend':
    'Deze eigen bijdrage komt niet voor in de bekendgemaakte bedragen van het jaar van dit besluit. Kijk of je haar goed overnam.',
  'bedragen van dat jaar niet bekend':
    'Van het jaar van dit besluit kent het systeem de bekendgemaakte bedragen niet. Kijk zelf of het bedrag klopt.',
};

const KNOP = 'raadsbesluit-vastleggen';
const FORMULIER = 'raadsbesluit-formulier';

export function BijstandRaadsbesluit(props: Blokprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const { raadsbesluit, zaakkop } = props.beoordeling;
  const vastgesteld = isVastgesteld(zaakkop);
  return (
    <Kaart variant="overzicht" titel="Besluit van de Raad voor Rechtsbijstand">
      {raadsbesluit === null ? (
        <Paragraph>
          {vastgesteld
            ? 'Niet overgenomen.'
            : 'Nog niet overgenomen. Zonder dit besluit is er geen bedrag om mee te rekenen.'}
        </Paragraph>
      ) : (
        <Gegevens besluit={raadsbesluit} />
      )}
      {open ? (
        <Formulier
          {...props}
          onVastgelegd={(beoordeling, bericht) => {
            zetOpen(false);
            props.onVastgelegd(beoordeling, bericht);
          }}
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        />
      ) : vastgesteld ? null : (
        <Button
          id={KNOP}
          purpose={raadsbesluit === null ? 'primary' : 'secondary'}
          onClick={() => {
            zetOpen(true);
            focusNa(FORMULIER);
          }}
        >
          {raadsbesluit === null ? 'Besluit overnemen' : 'Besluit opnieuw overnemen'}
        </Button>
      )}
    </Kaart>
  );
}

function Gegevens({ besluit }: { besluit: Raadsbesluit }) {
  return (
    <>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Eigen bijdrage</dt>
        <dd>{toonBedrag(besluit.eigenBijdrage)}</dd>
        <dt>Soort</dt>
        <dd>{besluit.soort}</dd>
        <dt>Verlaging toegepast</dt>
        <dd>{besluit.verlaging ? 'ja' : 'nee'}</dd>
        <dt>Datum van het besluit</dt>
        <dd>{datum(besluit.datum)}</dd>
        <dt>Ontvangen door de advocaat</dt>
        <dd>{besluit.ontvangenDoorAdvocaat === null ? 'niet bekend' : datum(besluit.ontvangenDoorAdvocaat)}</dd>
        <dt>Kenmerk</dt>
        <dd>{besluit.kenmerk}</dd>
      </dl>
      {besluit.signalen.map((signaal) => (
        <Mededeling key={signaal}>{SIGNALEN[signaal]}</Mededeling>
      ))}
      {besluit.nieuwBesluitTotEnMet !== null && (
        <p className="uitvoeringsplatform-uitleg">
          Is het inkomen sinds het peiljaar met minstens 15% gedaald, dan kan de inwoner de Raad tot en met{' '}
          {datum(besluit.nieuwBesluitTotEnMet)} om een nieuw besluit vragen (Wet op de rechtsbijstand, art. 34c). Wijs
          de inwoner daarop als dat nog kan.
        </p>
      )}
    </>
  );
}

const VELDEN = ['vervangt', 'bedrag', 'soort', 'verlaging', 'datum', 'ontvangen', 'kenmerk', 'bekendOp'] as const;
const WAAROM = [
  { waarde: 'verbetering', label: 'Ik verbeter wat er staat; het is hetzelfde besluit' },
  { waarde: 'nieuw besluit', label: 'De Raad nam een nieuw besluit' },
] as const;
const JA_NEE = [
  { waarde: 'ja', label: 'Ja' },
  { waarde: 'nee', label: 'Nee' },
] as const;

function Formulier({ beoordeling, onVastgelegd, onAnnuleren }: Blokprops & { onAnnuleren: () => void }) {
  const { aanvraag, raadsbesluit: oud, feiten } = beoordeling;
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const [waarom, zetWaarom] = useState<(typeof WAAROM)[number]['waarde']>();
  const [bedrag, zetBedrag] = useState('');
  const [soort, zetSoort] = useState<Raadsbesluit['soort']>();
  const [verlaging, zetVerlaging] = useState<'ja' | 'nee'>();
  const [genomenOp, zetGenomenOp] = useState('');
  const [ontvangen, zetOntvangen] = useState('');
  const [kenmerk, zetKenmerk] = useState('');
  const [bekendOp, zetBekendOp] = useState('');
  useWaarschuwBijVertrek([bedrag, genomenOp, ontvangen, kenmerk, bekendOp].some((t) => t !== ''));

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const eigenBijdrage = leesBedrag(bedrag);
    const klaar = await doe(
      () =>
        legRaadsbesluitVast(aanvraag, {
          gezien: Math.max(0, ...feiten.map((f) => f.volgnummer)),
          bekendOp,
          vervangt: waarom === 'verbetering' ? (oud?.volgnummer ?? null) : null,
          eigenBijdrage: eigenBijdrage ?? 0,
          besluit: {
            datum: genomenOp,
            kenmerk,
            soort: soort ?? 'gewone toevoeging',
            verlaging: verlaging === 'ja',
            ontvangenDoorAdvocaat: ontvangen === '' ? null : ontvangen,
          },
        }),
      'Het besluit van de Raad is niet overgenomen',
      {
        ...(oud !== null && waarom === undefined && { vervangt: 'Kies waarom je het opnieuw overneemt.' }),
        ...(eigenBijdrage === null && { bedrag: GEEN_BEDRAG }),
        ...(soort === undefined && { soort: 'Kies de soort toevoeging.' }),
        ...(verlaging === undefined && { verlaging: 'Kies of de verlaging in het besluit staat.' }),
        ...(genomenOp === '' && { datum: GEEN_DAG }),
        ...(kenmerk.trim() === '' && { kenmerk: 'Vul het kenmerk in.' }),
        ...(bekendOp === '' && { bekendOp: GEEN_DAG }),
      },
    );
    if (klaar) onVastgelegd(klaar, 'Het besluit van de Raad is overgenomen.');
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label="Besluit van de Raad overnemen"
    >
      <Paragraph>Neem alleen over wat hier staat. Schrijf niets over de rechtszaak zelf.</Paragraph>
      {melding}
      {oud !== null && (
        <div data-veld="vervangt">
          <Keuzegroep
            id="raad-waarom"
            legenda="Waarom neem je het opnieuw over?"
            opties={WAAROM}
            gekozen={waarom}
            fout={foutBij('vervangt')}
            onKies={tenzijBezig(zetWaarom)}
          />
        </div>
      )}
      <div data-veld="bedrag">
        <Bedragveld
          id="raad-bedrag"
          label="Eigen bijdrage"
          fout={foutBij('bedrag')}
          waarde={bedrag}
          onWijzig={tenzijBezig(zetBedrag)}
        />
      </div>
      <Veldenrij keuzes>
        <div data-veld="soort">
          <Keuzegroep
            id="raad-soort"
            legenda="Soort toevoeging"
            opties={TOEVOEGINGSOORTEN.map((s) => ({ waarde: s, label: hoofdletter(s) }))}
            gekozen={soort}
            fout={foutBij('soort')}
            onKies={tenzijBezig(zetSoort)}
          />
        </div>
        <div data-veld="verlaging">
          <Keuzegroep
            id="raad-verlaging"
            legenda="Staat in het besluit dat de verlaging is toegepast?"
            opties={JA_NEE}
            gekozen={verlaging}
            fout={foutBij('verlaging')}
            onKies={tenzijBezig(zetVerlaging)}
          />
        </div>
      </Veldenrij>
      <div data-veld="datum">
        <Datumveld
          id="raad-datum"
          label="Datum van het besluit"
          fout={foutBij('datum')}
          waarde={genomenOp}
          onWijzig={tenzijBezig(zetGenomenOp)}
        />
      </div>
      <div data-veld="ontvangen">
        <Datumveld
          id="raad-ontvangen"
          label="Dag waarop de advocaat het besluit ontving (niet verplicht)"
          uitleg="Die dag ontstaan de kosten. Weet je hem niet, dan telt de datum van het besluit."
          fout={foutBij('ontvangen')}
          waarde={ontvangen}
          onWijzig={tenzijBezig(zetOntvangen)}
        />
      </div>
      <div data-veld="kenmerk">
        <Veld id="raad-kenmerk" label="Kenmerk van de Raad" fout={foutBij('kenmerk')}>
          {(koppeling) => (
            <input
              {...koppeling}
              type="text"
              autoComplete="off"
              value={kenmerk}
              onChange={(e) => tenzijBezig(zetKenmerk)(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <div data-veld="bekendOp">
        <Datumveld
          id="raad-bekend"
          label="Dag waarop de gemeente het besluit ontving"
          fout={foutBij('bekendOp')}
          waarde={bekendOp}
          onWijzig={tenzijBezig(zetBekendOp)}
        />
      </div>
      <Knoppen bezig={bezig} ja="Overnemen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
