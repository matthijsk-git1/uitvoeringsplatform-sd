import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { type FormEvent, useId, useState } from 'react';
import { type Controlestand, kijkVoorstelNa, stelVoor } from './bff/controles';
import type { Voorstelgevolgen, Voorstelwens } from './bff/voorstellen';
import { foutBijVeld, type Handelprops } from './beheerhandeling';
import { CONTROLE } from './controlewoorden';
import { useFocusNa } from './focus-na';
import { Datumveld, GEEN_DAG, GEEN_REDEN, Redenveld } from './Invoervelden';
import { datum } from './opmaak';
import { gevolgzinnen, watWilHet } from './voorstelwoorden';

// Voorstellen om een controle losser te maken (R-079, ADR-0052), in de kaart van een controle op `/beheer/inrichting/controles`. Er verandert pas iets als
// een goedkeurder het goedkeurt. Weigeringen staan bij de kaart (`plek`), want het formulier kan intussen weg zijn.

/** Het formulier voor een voorstel. Bij intrekken staat de dag vast. */
export function Voorstelformulier({
  controle,
  versie,
  soort,
  dag,
  plek,
  onDicht,
  bezig,
  fout,
  voerUit,
  kijkNa,
}: Pick<Controlestand, 'controle' | 'versie'> &
  Handelprops & {
    soort: Voorstelwens['soort'];
    /** De dag die niet meer moet ingaan. */
    dag?: string | undefined;
    plek: string;
    /** `gelukt`: het voorstel staat er; anders is er geannuleerd. */
    onDicht: (gelukt: boolean) => void;
  }) {
  const id = useId();
  const focusNa = useFocusNa();
  const { titel } = CONTROLE[controle];
  const [gekozen, zetGekozen] = useState('');
  const [waarom, zetWaarom] = useState('');
  const [onvolledig, zetOnvolledig] = useState(false);
  const [nagekeken, zetNagekeken] = useState<Voorstelwens & { versie: number; gevolgen: Voorstelgevolgen }>();
  const ingangsdag = dag ?? gekozen;
  const vraag = nagekeken?.ingangsdag === ingangsdag && nagekeken.versie === versie ? nagekeken : undefined;
  const dagveld = `${id}-ingangsdag`;
  const redenveld = `${id}-waarom`;
  const waar = {
    plek,
    vormfout: 'Controleer wat je hebt ingevuld.',
    veldBij: (reden: string) => {
      if (reden === 'reden ongeldig') return redenveld;
      return dag === undefined && (reden === 'dag in het verleden' || reden === 'niets veranderd')
        ? dagveld
        : undefined;
    },
  };

  async function nakijken(e: FormEvent) {
    e.preventDefault();
    if (bezig) return;
    zetNagekeken(undefined);
    const mist = ingangsdag === '' ? dagveld : waarom.trim() === '' ? redenveld : undefined;
    zetOnvolledig(mist !== undefined);
    if (mist !== undefined) return focusNa(mist);
    const antwoord = await kijkNa(() => kijkVoorstelNa(controle, { soort, ingangsdag }), waar);
    if (antwoord) zetNagekeken({ soort, ingangsdag, versie, gevolgen: antwoord.gevolgen });
  }

  async function doeVoorstel() {
    const gelukt = await voerUit(
      () => stelVoor(controle, { soort, ingangsdag }, waarom, versie),
      `Voorgesteld voor “${titel}”: ${watWilHet({ soort, ingangsdag }).toLowerCase()}. Er verandert pas iets als een goedkeurder het goedkeurt.`,
      waar,
    );
    zetNagekeken(undefined);
    if (gelukt) onDicht(true);
  }

  return (
    <>
      <form
        aria-label={
          dag === undefined ? `${titel} uitzetten voorstellen` : `${titel} op ${datum(dag)} niet aanzetten voorstellen`
        }
        onSubmit={(e) => void nakijken(e)}
        noValidate
      >
        {dag === undefined && (
          <Datumveld
            id={dagveld}
            label="Gaat uit op"
            uitleg="Vandaag of een latere dag. Is het voorstel dan nog niet goedgekeurd, dan vervalt het."
            fout={onvolledig && ingangsdag === '' ? GEEN_DAG : foutBijVeld(fout, dagveld)}
            waarde={ingangsdag}
            onWijzig={(nieuw) => {
              if (!bezig) zetGekozen(nieuw);
            }}
          />
        )}
        <Redenveld
          id={redenveld}
          label="Waarom"
          uitleg="De goedkeurder leest dit, en het blijft bewaard. Noem geen inwoners."
          fout={onvolledig && waarom.trim() === '' ? GEEN_REDEN : foutBijVeld(fout, redenveld)}
          waarde={waarom}
          onWijzig={(nieuw) => {
            if (!bezig) zetWaarom(nieuw);
          }}
        />
        {!vraag && (
          <>
            <Button type="submit" purpose="primary" disabled={bezig}>
              Voorstel nakijken
            </Button>{' '}
            <Button purpose="secondary" disabled={bezig} onClick={bezig ? undefined : () => onDicht(false)}>
              Annuleren
            </Button>
          </>
        )}
      </form>
      {vraag && (
        <Bevestiging
          kop={`${titel}: ${watWilHet(vraag).toLowerCase()} voorstellen?`}
          niveau={3}
          ja="Ja, voorstellen"
          bezig={bezig}
          onJa={() => void doeVoorstel()}
          onAnnuleren={() => {
            zetNagekeken(undefined);
            focusNa(redenveld);
          }}
        >
          {gevolgzinnen({ controle, ...vraag }, vraag.gevolgen).join(' ')}
          <br />
          Er verandert pas iets als een goedkeurder dit goedkeurt.
        </Bevestiging>
      )}
    </>
  );
}
