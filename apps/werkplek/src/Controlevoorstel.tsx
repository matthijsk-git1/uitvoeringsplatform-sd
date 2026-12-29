import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { type FormEvent, useId, useState } from 'react';
import { type Controlestand, kijkVoorstelNa, stelVoor, trekVoorstelIn } from './bff/controles';
import type { Voorstel, Voorstelgevolgen, Voorstelwens } from './bff/voorstellen';
import { foutBijVeld, type Handelprops, wie } from './beheerhandeling';
import { CONTROLE } from './controlewoorden';
import { useFocusNa } from './focus-na';
import { Datumveld, GEEN_DAG, GEEN_REDEN, Redenveld } from './Invoervelden';
import { datum, tijdstip } from './opmaak';
import { gevolgzinnen, STATUSWOORD, watWilHet } from './voorstelwoorden';

// Voorstellen om een controle losser te maken (R-079, ADR-0052), in de kaart van een controle op `/beheer/inrichting/controles`. Er verandert pas iets als
// een goedkeurder het goedkeurt. Weigeringen staan bij de kaart (`plek`), want het formulier kan intussen weg zijn.

/** Wat er nu op goedkeuring wacht, of wat er met het laatste voorstel gebeurde. */
export function Voorstelstand({
  voorstel,
  plek,
  bezig,
  voerUit,
}: { voorstel: Voorstel; plek: string } & Pick<Handelprops, 'bezig' | 'voerUit'>) {
  const [gevraagd, zetGevraagd] = useState(false);
  const focusNa = useFocusNa();
  const { titel } = CONTROLE[voorstel.controle];
  const knop = `${plek}-voorstel-intrekken`;
  const { afgehandeld } = voorstel;

  async function trekIn() {
    await voerUit(() => trekVoorstelIn(voorstel.nummer), `Het voorstel voor “${titel}” is ingetrokken.`, {
      plek,
      vormfout: 'Vernieuw de pagina.',
    });
    zetGevraagd(false);
  }

  return (
    <>
      <Paragraph>
        <strong>{voorstel.status === 'open' ? 'Voorstel' : 'Laatste voorstel'}:</strong>{' '}
        {watWilHet(voorstel).toLowerCase()}. {STATUSWOORD[voorstel.status]}
        {afgehandeld && (
          <>
            {' '}
            door {wie(afgehandeld.door)} op {tijdstip(afgehandeld.tijdstip)}
          </>
        )}
        .
        {afgehandeld?.reden != null && (
          <>
            <br />
            Reden: {afgehandeld.reden}
          </>
        )}
        <br />
        Voorgesteld door {wie(voorstel.door)} op {tijdstip(voorstel.tijdstip)}: {voorstel.waarom}
      </Paragraph>
      {voorstel.status === 'open' && !gevraagd && (
        <Button
          id={knop}
          purpose="secondary"
          disabled={bezig}
          aria-label={`Voorstel voor ${titel} intrekken`}
          onClick={bezig ? undefined : () => zetGevraagd(true)}
        >
          Voorstel intrekken
        </Button>
      )}
      {voorstel.status === 'open' && gevraagd && (
        <Bevestiging
          kop={`Voorstel voor ${titel} intrekken?`}
          niveau={3}
          ja="Ja, intrekken"
          bezig={bezig}
          onJa={() => void trekIn()}
          onAnnuleren={() => {
            zetGevraagd(false);
            focusNa(knop);
          }}
        >
          Er verandert dan niets aan de controle. Je kunt later een nieuw voorstel doen.
        </Bevestiging>
      )}
    </>
  );
}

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
