import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useEffect, useState } from 'react';
import {
  type Bijstandsbesluit,
  haalBijstandsbesluit,
  legBijstandsverzendingVast,
  verbeterBijstandsverzending,
} from './bff/bijstandsbesluit';
import { BijstandBesluitVoorbereiden } from './BijstandBesluitVoorbereiden';
import { BijstandBesluitVersturen } from './BijstandBesluitVersturen';
import { BijstandVerzenddagVerbeteren } from './BijstandVerzenddagVerbeteren';
import { Bijstandsbrief } from './Bijstandsbrief';
import { useFocusNa } from './focus-na';
import { datum } from './opmaak';
import { besluitInWoorden } from './opmaak-bijstand';
import { Schrijfindeling } from './Schrijfscherm';
import { BijstandZaakkop } from './Zaakkop';
import './zaak.css';
import './bijstand.css';

// Het besluit op een aanvraag voor bijzondere bijstand, voor de consulent (R-068 van inkomen, ADR-0047): voorbereiden en aanbieden, en na het vaststellen
// per post versturen als de inwoner niet voor het portaal koos. Niemand besluit hier: dat doet een ander. De brief ernaast is die van de opgeslagen
// versie, zodat de consulent ziet wat hij aanbiedt.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: Bijstandsbesluit }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const STATUS_ID = 'besluit-bericht';

export function BijstandbesluitScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBijstandsbesluit(id).then(
      (besluit) => actief && zetStand(besluit ? { soort: 'gevonden', besluit } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  const besluit = stand.soort === 'gevonden' ? stand.besluit : undefined;
  const vastgelegd = (nieuw: Bijstandsbesluit, tekst: string) => {
    zetStand({ soort: 'gevonden', besluit: nieuw });
    zetBericht(tekst);
    focusNa(STATUS_ID);
  };
  // Zolang er een formulier staat, hoort de uitkomst bij de knoppen eronder (Schrijfscherm.tsx).
  const inVoorbereiding =
    besluit !== undefined && besluit.stand !== 'bekendgemaakt' && besluit.stand !== 'vastgesteld, nog te versturen';
  const uitkomst = (
    <div role="status" id={STATUS_ID} tabIndex={-1}>
      {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
    </div>
  );
  return (
    <div className="zaak bijstand">
      <BijstandZaakkop id={id} deel="Besluit" geenToegang={stand.soort === 'niet gevonden'} zaak={besluit} />
      {!inVoorbereiding && uitkomst}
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
      {besluit && inVoorbereiding && (
        <BijstandBesluitVoorbereiden
          besluit={besluit}
          ernaast={<Brief besluit={besluit} />}
          uitkomst={uitkomst}
          onVastgelegd={vastgelegd}
        />
      )}
      {besluit && !inVoorbereiding && (
        <Schrijfindeling ernaast={<Brief besluit={besluit} />}>
          {besluit.stand === 'bekendgemaakt' ? (
            <Bekendgemaakt besluit={besluit}>
              {besluit.bekendmaking?.kanaal === 'post' && (
                <BijstandVerzenddagVerbeteren
                  volgnummer={1}
                  nu={besluit.bekendmaking}
                  verbeter={(nieuw) => verbeterBijstandsverzending(besluit.aanvraag, nieuw)}
                  onVerbeterd={vastgelegd}
                />
              )}
            </Bekendgemaakt>
          ) : (
            <BijstandBesluitVersturen
              verstuur={(dag) => legBijstandsverzendingVast(besluit.aanvraag, dag)}
              uiterlijk={besluit.nietBehandelen ? (besluit.kanNietBehandelen?.bekendTotEnMet ?? null) : null}
              onVastgelegd={vastgelegd}
            />
          )}
        </Schrijfindeling>
      )}
    </div>
  );
}

/** Een bekendgemaakt besluit, ook een later besluit bij dezelfde aanvraag. */
export function Bekendgemaakt({
  besluit: { tekst, bekendmaking },
  children,
}: {
  besluit: Pick<Bijstandsbesluit, 'tekst' | 'bekendmaking'>;
  children?: ReactNode;
}) {
  if (tekst === null || bekendmaking === null) return null;
  return (
    <Kaart variant="overzicht" titel="Bekendgemaakt">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Besluit</dt>
        <dd>{besluitInWoorden(tekst.kern)}</dd>
        <dt>Bekendgemaakt op</dt>
        <dd>{datum(bekendmaking.bekendgemaaktOp)}</dd>
        <dt>Hoe</dt>
        <dd>{bekendmaking.kanaal === 'portaal' ? 'als bericht in het portaal' : 'per post'}</dd>
        <dt>Bezwaar kan tot en met</dt>
        <dd>{datum(bekendmaking.bezwaarTot)}</dd>
        {bekendmaking.eerder.length > 0 && (
          <>
            <dt>Eerder vastgelegd</dt>
            {bekendmaking.eerder.map(({ bekendgemaaktOp, bezwaarTot, verbeterdOp, reden }) => (
              <dd key={`${bekendgemaaktOp} ${verbeterdOp}`}>
                {datum(bekendgemaaktOp)}, met bezwaar tot en met {datum(bezwaarTot)}. Verbeterd op {datum(verbeterdOp)}:{' '}
                <span className="uitvoeringsplatform-vrije-tekst">{reden}</span>
              </dd>
            ))}
          </>
        )}
      </dl>
      {children}
    </Kaart>
  );
}

function Brief({ besluit: { tekst, aan, zaaknummer, versie } }: { besluit: Bijstandsbesluit }) {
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
