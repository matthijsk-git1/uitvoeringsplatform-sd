import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { useEffect, useState } from 'react';
import { puntBuitenDeRoute } from './BijstandEerstNodig';
import { BijstandFeiten } from './BijstandFeiten';
import type { Bericht } from './Bijstandhandeling';
import { BijstandOpTijd } from './BijstandOpTijd';
import { BijstandRaadsbesluit } from './BijstandRaadsbesluit';
import { BijstandAntwoorden, BijstandVragen } from './BijstandVragen';
import { type Bijstandsbeoordeling, haalBijstandsbeoordeling } from './bff/bijstandsbeoordeling';
import { EerstNodig } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { NietMeerTeVeranderen } from './NietMeerTeVeranderen';
import { isVastgesteld } from './opmaak-bijstand';
import { Schrijfindeling } from './Schrijfscherm';
import { BijstandZaakkop } from './Zaakkop';
import './zaak.css';
import './bijstand.css';

// De beoordeling van een aanvraag voor bijzondere bijstand (R-060 en R-063 tot en met R-065 van inkomen): het besluit van de Raad overnemen, de vragen
// in hun vaste volgorde, en de gegevens waar ze op rusten. Elke keer vastleggen is een eigen versie en een auditregel; er verandert nooit iets dat er
// al stond. Een voorstel, geen besluit. Niets in browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; beoordeling: Bijstandsbeoordeling }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

/** Wat elk blok van dit scherm krijgt. */
export interface Blokprops {
  beoordeling: Bijstandsbeoordeling;
  /** Vastgelegd: de nieuwe stand, en wat er gebeurde. Zonder bericht toont het blok het zelf. */
  onVastgelegd: (beoordeling: Bijstandsbeoordeling, bericht?: string) => void;
}

const STATUS_ID = 'beoordeling-bericht';

export function BijstandbeoordelingScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState<Bericht>();
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsbeoordeling(id).then(
      (b) => actief && zetStand(b ? { soort: 'gevonden', beoordeling: b } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const beoordeling = stand.soort === 'gevonden' ? stand.beoordeling : undefined;
  const blok = beoordeling && {
    beoordeling,
    onVastgelegd: (nieuw: Bijstandsbeoordeling, tekst?: string) => {
      zetStand({ soort: 'gevonden', beoordeling: nieuw });
      zetBericht(tekst === undefined ? undefined : { soort: 'info', tekst });
      if (tekst !== undefined) focusNa(STATUS_ID);
    },
  };
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Beoordeling" geenToegang={stand.soort === 'niet gevonden'} zaak={beoordeling} />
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
          De beoordeling kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {blok && (
        <>
          <EerstNodig punten={puntBuitenDeRoute(blok.beoordeling.buitenDeRoute)} />
          {isVastgesteld(blok.beoordeling.zaakkop) && <NietMeerTeVeranderen id={id} wat="beoordeling" />}
          <Schrijfindeling
            ernaast={
              <>
                <BijstandFeiten {...blok} />
                <BijstandOpTijd {...blok} />
              </>
            }
          >
            <BijstandRaadsbesluit {...blok} />
            {isVastgesteld(blok.beoordeling.zaakkop) ? (
              <BijstandAntwoorden beoordeling={blok.beoordeling} />
            ) : (
              blok.beoordeling.uitkomst !== null && <BijstandVragen {...blok} uitkomst={blok.beoordeling.uitkomst} />
            )}
          </Schrijfindeling>
        </>
      )}
    </div>
  );
}
