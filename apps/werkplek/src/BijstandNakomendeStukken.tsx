import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useRef, useState } from 'react';
import { type Bijstandsvervolg, type NakomendStuk, voegStukNaBesluitToe } from './bff/bijstandsvervolg';
import { bijstandsdocumentAdres, STUKKEN_NA_BESLUIT, type StukNaBesluit } from './bff/inkomen';
import { useBijstandshandeling } from './Bijstandhandeling';
import { dagVan, foutInBestand } from './documentweergave';
import { useFocusNa } from './focus-na';
import { Knoppen } from './Jeugdhandeling';
import { tijdstip } from './opmaak';
import { DOCUMENTTEKST, vervolgfeitInWoorden } from './opmaak-bijstand';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

// De stukken die na een toekenning kwamen (R-070 van inkomen; V-I34): van de inwoner uit het portaal, of per post en dan voegt de consulent ze hier toe. Elk stuk is
// een taak: vastleggen wat erin staat, of zeggen waarom er niets verandert. Er volgt nooit vanzelf een besluit.

interface Stukkenprops {
  vervolg: Bijstandsvervolg;
  onVastgelegd: (vervolg: Bijstandsvervolg, bericht: string) => void;
}

const KNOP = 'stuk-toevoegen';
const FORMULIER = 'stuk-formulier';

/** Welk stuk, van wie en sinds wanneer. */
export const ontvangst = ({ herkomst, toegevoegdOp }: Pick<NakomendStuk, 'herkomst' | 'toegevoegdOp'>): string =>
  herkomst === 'inwoner'
    ? `door de inwoner gestuurd op ${dagVan(toegevoegdOp)}`
    : `door de gemeente toegevoegd op ${dagVan(toegevoegdOp)}`;

export const Stuklink = ({ aanvraag, stuk: { id, soort } }: { aanvraag: string; stuk: NakomendStuk }) => (
  <Link href={bijstandsdocumentAdres(aanvraag, id)} download>
    {DOCUMENTTEKST[soort]}
  </Link>
);

export function BijstandNakomendeStukken({ vervolg, onVastgelegd }: Stukkenprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const { aanvraag, stukken } = vervolg;
  return (
    <Kaart variant="overzicht" titel="Stukken van na het besluit">
      {stukken.length === 0 ? (
        <Paragraph>Nog geen.</Paragraph>
      ) : (
        <>
          <p className="uitvoeringsplatform-uitleg">
            Een stuk opent niet in de werkplek: de browser slaat het op. Elke keer ophalen komt in de audittrail.
          </p>
          <ul className="uitvoeringsplatform-linklijst">
            {stukken.map((stuk) => (
              <li key={stuk.id}>
                <Stuklink aanvraag={aanvraag} stuk={stuk} />, {ontvangst(stuk)}.{' '}
                <Uitkomst stuk={stuk} feiten={vervolg.feiten} />
              </li>
            ))}
          </ul>
        </>
      )}
      {open ? (
        <Toevoegen
          vervolg={vervolg}
          onVastgelegd={(nieuw, bericht) => {
            zetOpen(false);
            onVastgelegd(nieuw, bericht);
          }}
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        />
      ) : (
        <Button
          id={KNOP}
          purpose="secondary"
          onClick={() => {
            zetOpen(true);
            focusNa(FORMULIER);
          }}
        >
          Stuk toevoegen
        </Button>
      )}
    </Kaart>
  );
}

/** Wat de consulent met het stuk deed. */
function Uitkomst({ stuk: { afgehandeld }, feiten }: { stuk: NakomendStuk; feiten: Bijstandsvervolg['feiten'] }) {
  if (afgehandeld === null) return <>Nog te beoordelen.</>;
  const feit = feiten.find((f) => f.volgnummer === afgehandeld.feit);
  return (
    <span className="uitvoeringsplatform-vrije-tekst">
      {feit
        ? `Vastgelegd op ${tijdstip(afgehandeld.tijdstip)}: ${vervolgfeitInWoorden(feit)}`
        : `Er veranderde niets, volgens de beoordeling van ${tijdstip(afgehandeld.tijdstip)}: ${afgehandeld.toelichting ?? ''}`}
    </span>
  );
}

const VELDEN = ['bestand', 'soort'] as const;

function Toevoegen({ vervolg: { aanvraag }, onVastgelegd, onAnnuleren }: Stukkenprops & { onAnnuleren: () => void }) {
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling(VELDEN);
  const bestandsveld = useRef<HTMLInputElement>(null);
  const [metBestand, zetMetBestand] = useState(false);
  const [soort, zetSoort] = useState<StukNaBesluit>();
  useWaarschuwBijVertrek(metBestand);

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const bestand = bestandsveld.current?.files?.[0];
    const bestandsfout = foutInBestand(bestand);
    const klaar = await doe(
      async () => {
        if (bestand === undefined || soort === undefined) throw new Error('Toevoegen zonder bestand of soort');
        return voegStukNaBesluitToe(aanvraag, soort, new Uint8Array(await bestand.arrayBuffer()));
      },
      'Het stuk is niet toegevoegd',
      {
        ...(bestandsfout !== undefined && { bestand: bestandsfout }),
        ...(soort === undefined && { soort: 'Kies wat voor stuk dit is.' }),
      },
    );
    if (klaar) onVastgelegd(klaar, 'Het stuk is toegevoegd. Kijk bij "Eerst nodig" wat er te doen is.');
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={(e) => void verstuur(e)}
      aria-label="Stuk toevoegen"
      className="bijstand__rekenen"
    >
      <Paragraph>
        Voor een stuk dat per post of aan de balie kwam. Kijk goed of dit het juiste bestand is: het blijft bij de
        aanvraag en is niet te verwijderen.
      </Paragraph>
      {melding}
      <div data-veld="bestand">
        <Veld
          id="stuk-bestand"
          label="Bestand"
          uitleg="PDF, JPEG of PNG, hoogstens 5 MB. Proof of concept: gebruik alleen verzonnen gegevens."
          fout={foutBij('bestand')}
        >
          {(koppeling) => (
            <input
              ref={bestandsveld}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              disabled={bezig}
              onChange={(e) => zetMetBestand((e.target.files?.length ?? 0) > 0)}
              {...koppeling}
            />
          )}
        </Veld>
      </div>
      <div data-veld="soort">
        <Keuzegroep
          id="stuk-soort"
          legenda="Wat is het?"
          opties={STUKKEN_NA_BESLUIT.map((waarde) => ({ waarde, label: DOCUMENTTEKST[waarde] }))}
          gekozen={soort}
          fout={foutBij('soort')}
          onKies={tenzijBezig(zetSoort)}
        />
      </div>
      <Knoppen bezig={bezig} ja="Toevoegen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
