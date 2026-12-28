import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Oordeeluitkomst, REDEN_UITZONDERING_MAX, type UitgezonderdeZaak } from './bff/vernietigingslijst';
import './verslag.css';

// Een zaak uitzonderen van vernietigen, of de einddatum van een uitzondering wijzigen (R-035; GC-182 en GC-268). Beide leggen een nieuw oordeel vast, met een eigen
// reden en een einddatum na vandaag; wat er stond, blijft bewaard. Een fout in de reden of de einddatum staat bij het veld; de rest meldt het scherm.

interface Props {
  zaaknummer: string;
  /** Staat er al een uitzondering, dan wijzigt dit formulier haar einddatum. */
  huidig?: UitgezonderdeZaak | undefined;
  bezig: boolean;
  onVerstuur: (reden: string, einddatum: string) => Promise<Oordeeluitkomst>;
  onAnnuleren: () => void;
}

export function ZaakUitzonderen({ zaaknummer, huidig, bezig, onVerstuur, onAnnuleren }: Props) {
  const [reden, zetReden] = useState('');
  const [einddatum, zetEinddatum] = useState(huidig?.uitgezonderdTotEnMet ?? '');
  const [fouten, zetFouten] = useState<{ reden?: string | undefined; einddatum?: string | undefined }>({});
  const redenveld = useRef<HTMLTextAreaElement>(null);
  const einddatumveld = useRef<HTMLInputElement>(null);

  // De focus gaat bij het openen naar het eerste veld, na een fout naar het veld met de fout.
  useEffect(() => {
    if (fouten.reden === undefined && fouten.einddatum !== undefined) einddatumveld.current?.focus();
    else redenveld.current?.focus();
  }, [fouten]);

  async function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    const gevonden = { reden: redenfout(reden), einddatum: einddatum === '' ? EINDDATUM_ONTBREEKT : undefined };
    if (gevonden.reden !== undefined || gevonden.einddatum !== undefined) {
      zetFouten(gevonden);
      return;
    }
    const uitkomst = await onVerstuur(reden, einddatum);
    // De API vond de reden of de einddatum niet goed: het formulier blijft open, met de fout bij het veld.
    if (isVeldfout(uitkomst)) zetFouten(FOUT_BIJ_VELD[uitkomst.reden]);
  }

  return (
    <form
      noValidate
      aria-label={
        huidig ? `Andere einddatum voor zaak ${zaaknummer}` : `Zaak ${zaaknummer} uitzonderen van vernietigen`
      }
      onSubmit={(e) => void verstuur(e)}
    >
      {!huidig && <Heading level={2}>Zaak {zaaknummer} uitzonderen van vernietigen</Heading>}
      <Paragraph>
        {huidig
          ? 'Kies een eerdere of een latere dag. De vorige reden blijft bewaard, maar staat niet meer in dit overzicht.'
          : 'Tot en met de einddatum staat de zaak niet op de lijst. Daarna komt ze terug en beoordeel je haar opnieuw.'}
      </Paragraph>
      <Veld
        id="uitzonderen-reden"
        label="Reden"
        uitleg={`${huidig ? 'Waarom verandert de einddatum?' : 'Waarom moet de zaak langer bewaard blijven?'} Schrijf niets over de inwoner. Hoogstens ${REDEN_UITZONDERING_MAX} tekens.`}
        fout={fouten.reden}
      >
        {(koppeling) => (
          <textarea
            {...koppeling}
            ref={redenveld}
            rows={3}
            required
            value={reden}
            readOnly={bezig}
            onChange={(e) => zetReden(e.target.value)}
          />
        )}
      </Veld>
      <Veld
        id="uitzonderen-einddatum"
        label="Einddatum"
        uitleg="De laatste dag van de uitzondering; een dag na vandaag."
        fout={fouten.einddatum}
      >
        {(koppeling) => (
          <input
            {...koppeling}
            ref={einddatumveld}
            type="date"
            className="uitvoeringsplatform-veld__kort"
            required
            value={einddatum}
            readOnly={bezig}
            onChange={(e) => zetEinddatum(e.target.value)}
          />
        )}
      </Veld>
      <div className="uitvoeringsplatform-verslag__knoppen">
        <Button type="submit" purpose="primary" disabled={bezig}>
          {huidig ? 'Einddatum wijzigen' : 'Zaak uitzonderen'}
        </Button>
        <Button type="button" purpose="secondary" disabled={bezig} onClick={() => !bezig && onAnnuleren()}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}

const REDEN_ONTBREEKT = 'Vul een reden in.';
const REDEN_TE_LANG = `De reden is te lang: hoogstens ${REDEN_UITZONDERING_MAX} tekens.`;
const EINDDATUM_ONTBREEKT = 'Vul een einddatum in.';

/** De redenen van een 422 van de API (R-035), elk bij het veld waar ze over gaan. */
const FOUT_BIJ_VELD = {
  'reden ontbreekt': { reden: REDEN_ONTBREEKT },
  'reden te lang': { reden: REDEN_TE_LANG },
  'einddatum ontbreekt': { einddatum: EINDDATUM_ONTBREEKT },
  'einddatum niet in de toekomst': { einddatum: 'Kies een einddatum na vandaag.' },
} as const;

/** Een weigering die bij een veld van het formulier hoort. */
export const isVeldfout = (u: Oordeeluitkomst): u is Oordeeluitkomst & { reden: keyof typeof FOUT_BIJ_VELD } =>
  u.status === 422 && u.reden !== null && Object.hasOwn(FOUT_BIJ_VELD, u.reden);

/** Wat er mis is met de reden, of undefined; de API toetst hetzelfde, en ook de einddatum tegen vandaag. */
function redenfout(reden: string): string | undefined {
  const schoon = reden.trim();
  if (schoon === '') return REDEN_ONTBREEKT;
  return schoon.length > REDEN_UITZONDERING_MAX ? REDEN_TE_LANG : undefined;
}
