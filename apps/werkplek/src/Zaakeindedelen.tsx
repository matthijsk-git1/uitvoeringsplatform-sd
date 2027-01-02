import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useCallback, useEffect, useState } from 'react';
import type { SoortOntvanger } from './bff/zaakeinde';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';

// Wat het scherm Doorsturen of sluiten van de Wmo (`./ZaakeindeScherm.tsx`) en dat van Jeugd (`./JeugdzaakeindeScherm.tsx`) delen: de stand ophalen, na
// een handeling opnieuw, en wat er van een doorsturing vastligt (ADR-0055). De formulieren staan in `./Zaakeindeformulieren.tsx`.

export const UITKOMST = 'einde-uitkomst';

/** Hoe een handeling afliep: gelukt, de stand is intussen anders, of een weigering die bij het formulier hoort. `tekst` is klaar om te tonen. */
export type Afloop<T> = { gelukt: T } | { veranderd: string } | { reden: string; tekst: string };
export type RondAf = <T>(
  afloop: Afloop<T>,
  gelukt: (antwoord: T) => string,
) => Promise<{ reden: string; tekst: string } | undefined>;

/** Haalt de stand op bij het openen, en opnieuw als er iets is vastgelegd of intussen anders bleek. `haal` verandert alleen met de zaak. */
export function useEindestand<Z extends object>(haal: () => Promise<Z | undefined>) {
  const [stand, zetStand] = useState<Z | 'niet gevonden' | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  const laad = useCallback(
    () =>
      haal().then(
        (gevonden) => gevonden ?? ('niet gevonden' as const),
        () => 'fout' as const,
      ),
    [haal],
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

  const rondAf: RondAf = async (afloop, gelukt) => {
    if ('reden' in afloop) return afloop;
    zetStand(await laad());
    zetBericht('gelukt' in afloop ? gelukt(afloop.gelukt) : afloop.veranderd);
    focusNa(UITKOMST);
    return undefined;
  };
  return { stand, zaak: typeof stand === 'object' ? stand : undefined, bericht, rondAf };
}

/** Zolang er geen zaak is om te tonen. */
export function Geenzaak({ stand, soort }: { stand: unknown; soort: 'melding' | 'aanvraag' }) {
  if (stand === undefined) return <Paragraph>Bezig met laden…</Paragraph>;
  if (stand !== 'niet gevonden' && stand !== 'fout') return null;
  return (
    <Mededeling soort="fout" rol="alert">
      {stand === 'fout'
        ? 'De gegevens konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'
        : `Deze ${soort} is niet gevonden of niet aan jou toegewezen.`}
    </Mededeling>
  );
}

/** Achter een dag; niets als de gemeente de naam niet kent. */
export const doorWie = (naam: string | null): string => (naam === null ? '' : ` door ${naam}`);

export const Doorgestuurdkaart = ({
  doorsturing: d,
  hoe,
}: {
  doorsturing: {
    soort: SoortOntvanger;
    naar: string;
    doorgestuurdOp: string;
    reden: string;
    vastgelegdOp: string;
    door: string | null;
  };
  /** Hoe de inwoner of de ouder het hoort. */
  hoe: string;
}) => (
  <Kaart titel="Doorgestuurd">
    <dl className="uitvoeringsplatform-gegevens">
      <dt>Naar</dt>
      <dd>{`${d.naar} (${d.soort})`}</dd>
      <dt>Doorgestuurd op</dt>
      <dd>{datum(d.doorgestuurdOp)}</dd>
      <dt>Waarom</dt>
      <dd className="uitvoeringsplatform-vrije-tekst">{d.reden}</dd>
      <dt>Vastgelegd</dt>
      <dd>{`Op ${datum(d.vastgelegdOp)}${doorWie(d.door)}`}</dd>
    </dl>
    <Paragraph>{hoe}</Paragraph>
  </Kaart>
);
