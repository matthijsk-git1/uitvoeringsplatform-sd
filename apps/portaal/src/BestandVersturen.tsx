import { Button } from '@nl-design-system-candidate/button-react';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useRef, useState } from 'react';
import { BffFout, bezetTekst } from './bff';
import { useInzending } from './useInzending';
import { useVerzending } from './useVerzending';

// Een bestand van de inwoner versturen bij een zaak: een persoonlijk plan (R-020) of het besluit van de Raad (R-060 van inkomen). Alleen PDF,
// JPEG of PNG tot 5 MB; het portaal toetst de grootte vooraf, de API toetst het type aan de inhoud.
const MAX_BYTES = 5 * 1024 * 1024;

export function BestandVersturen({
  id,
  label,
  uitleg,
  knop,
  wat,
  waar,
  gelukt,
  verstuur,
}: {
  /** Het ID van het veld. */
  id: string;
  label: string;
  /** Wat de inwoner over dit bestand moet weten, vóór de zin over het soort bestand. */
  uitleg?: string;
  knop: string;
  /** Hoe het bestand in een melding heet: "Uw plan kon niet worden verstuurd". */
  wat: 'plan' | 'bestand';
  /** Wat even bezet kan zijn (503). */
  waar: 'Uw melding' | 'Uw aanvraag';
  gelukt: string;
  /** Gooit een `BffFout` als het niet lukt. De sleutel is bij elke poging met hetzelfde bestand dezelfde (ADR-0046). */
  verstuur: (bestand: Blob, inzending: string) => Promise<void>;
}) {
  const [melding, zetMelding] = useState<
    'verstuurd' | 'kies' | 'bestand' | 'al ontvangen' | 'zaak geëindigd' | 'fout' | { bezet: string } | null
  >(null);
  const [inzending, vernieuwInzending] = useInzending();
  const { bezig, verzend } = useVerzending();
  const veld = useRef<HTMLInputElement>(null);

  async function versturen() {
    const bestand = veld.current?.files?.[0];
    if (bestand === undefined || bestand.size > MAX_BYTES) {
      zetMelding(bestand === undefined ? 'kies' : 'bestand');
      veld.current?.focus();
      return;
    }
    await verzend(async () => {
      try {
        await verstuur(bestand, inzending);
        vernieuwInzending();
        zetMelding('verstuurd');
        if (veld.current) veld.current.value = '';
      } catch (fout) {
        if (fout instanceof BffFout && (fout.reden === 'doorgestuurd' || fout.reden === 'zaak gesloten')) {
          // De zaak eindigde terwijl dit scherm openstond (R-091 en R-092 van wmo-aanvraag).
          zetMelding('zaak geëindigd');
          return;
        }
        if (fout instanceof BffFout && fout.status === 409) {
          // De eerste poging kwam aan, en daarna koos de inwoner een ander bestand: een nieuwe sleutel, zodat nog een keer dit verstuurt.
          vernieuwInzending();
          zetMelding('al ontvangen');
          return;
        }
        const bezet = bezetTekst(fout, `Uw ${wat} is niet verstuurd`, waar);
        if (bezet !== null) zetMelding({ bezet });
        else zetMelding(fout instanceof BffFout && (fout.status === 422 || fout.status === 413) ? 'bestand' : 'fout');
      }
    });
  }

  const veldfout =
    melding === 'kies'
      ? 'Kies eerst een bestand.'
      : melding === 'bestand'
        ? 'Alleen PDF, JPEG of PNG, hoogstens 5 MB.'
        : null;

  return (
    <>
      <Veld
        id={id}
        label={label}
        uitleg={`${uitleg === undefined ? '' : `${uitleg} `}PDF, JPEG of PNG, hoogstens 5 MB. Proof of concept: gebruik alleen verzonnen gegevens.`}
        fout={veldfout}
      >
        {(koppeling) => (
          <input ref={veld} type="file" accept="application/pdf,image/jpeg,image/png" disabled={bezig} {...koppeling} />
        )}
      </Veld>
      {melding === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Uw {wat} kon niet worden verstuurd. Probeer het opnieuw.
        </Mededeling>
      )}
      {melding === 'al ontvangen' && (
        <Mededeling soort="fout" rol="alert">
          Uw vorige {wat} was al ontvangen. Dit bestand is nog niet verstuurd. Wilt u dit ook versturen? Kies dan nog
          een keer &quot;{knop}&quot;.
        </Mededeling>
      )}
      {melding === 'zaak geëindigd' && (
        <Mededeling soort="fout" rol="alert">
          Uw {wat} is niet verstuurd. De gemeente behandelt deze zaak niet meer. Heeft u een vraag? Neem dan contact op
          met de gemeente.
        </Mededeling>
      )}
      {typeof melding === 'object' && melding !== null && (
        <Mededeling soort="fout" rol="alert">
          {melding.bezet}
        </Mededeling>
      )}
      {melding === 'verstuurd' && (
        <Mededeling soort="info" rol="status">
          {gelukt}
        </Mededeling>
      )}
      <Button purpose="secondary" disabled={bezig} onClick={() => void versturen()}>
        {knop}
      </Button>
    </>
  );
}
