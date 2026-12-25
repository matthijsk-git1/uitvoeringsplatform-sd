import { Button } from '@nl-design-system-candidate/button-react';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { BffFout } from './bff/basis';
import {
  haalVergelijking,
  legGeenDubbeleVast,
  REDENEN_GEEN_DUBBELE,
  type RedenGeenDubbele,
  type Vergelijking,
} from './bff/dubbele';
import type { Handeling } from './bff/handeling';
import type { MijnTaak } from './bff/taken';

// Een mogelijke dubbele persoon beoordelen, onder de taak op Mijn taken (R-006, AUD-076). Van de andere persoon staat er alleen wat gelijk is en
// wat niet. Het scherm toetst de keuze niet zelf: de API weigert met een reden (422), en die staat dan bij de keuze.

const WOORDEN: Readonly<Record<RedenGeenDubbele, string>> = {
  'identiteit vastgesteld': 'De identiteit is vastgesteld, en het is iemand anders',
  'gegevens verschillen': 'De gegevens verschillen',
};

const GEGEVENS = [
  ['voornamen', 'Voornamen'],
  ['postcode', 'Postcode'],
  ['huisnummer', 'Huisnummer'],
] as const;

const OVEREENKOMST = { gelijk: 'gelijk', verschilt: 'verschilt', onbekend: 'niet te vergelijken' } as const;

const FOUT_BIJ_REDEN: Readonly<Record<string, string>> = {
  'reden ontbreekt': 'Kies waarom het iemand anders is.',
  'gegevens verschillen niet': 'Er is geen gegeven dat verschilt. Stel eerst de identiteit vast.',
};

const NIET_AFGEHANDELD = 'De taak is niet afgehandeld.';

interface Props {
  taak: MijnTaak;
  /** Er loopt iets op het scherm: nu niets versturen. */
  bezig: boolean;
  zetBezig: (bezig: boolean) => void;
  onAnnuleren: () => void;
  /** Klaar, of de taak is er niet meer: het scherm haalt de lijst opnieuw op en zegt deze zin. */
  onKlaar: (zin: string) => Promise<void>;
}

export function DubbeleBeoordelen({ taak, bezig, zetBezig, onAnnuleren, onKlaar }: Props) {
  const [vergelijking, zetVergelijking] = useState<Vergelijking | 'fout'>();
  const [reden, zetReden] = useState<RedenGeenDubbele>();
  const [redenFout, zetRedenFout] = useState<string>();
  const [melding, zetMelding] = useState<string>();
  const kop = useRef<HTMLDivElement>(null);
  const formulier = useRef<HTMLFormElement>(null);
  // Alleen het verzoek bij het openen telt; `onKlaar` verandert bij elke weergave van het scherm.
  const klaar = useRef(onKlaar);
  klaar.current = onKlaar;

  useEffect(() => {
    let actief = true;
    kop.current?.focus();
    haalVergelijking(taak.melding, taak.id).then(
      (uitkomst) => actief && zetVergelijking(uitkomst),
      (fout: unknown) => {
        if (!actief) return;
        const status = fout instanceof BffFout ? fout.status : 0;
        if (status === 404 || status === 409) void klaar.current(zinBijWeg(taak.zaaknummer, status));
        else zetVergelijking('fout');
      },
    );
    return () => {
      actief = false;
    };
  }, [taak.melding, taak.id, taak.zaaknummer]);

  useEffect(() => {
    if (redenFout !== undefined) formulier.current?.querySelector<HTMLElement>('input[type="radio"]')?.focus();
  }, [redenFout]);

  async function legVast(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetBezig(true);
    zetRedenFout(undefined);
    zetMelding(undefined);
    const uitkomst = await legGeenDubbeleVast(taak.melding, taak.id, reden).catch(() => undefined);
    if (uitkomst?.soort === 'gedaan') {
      return onKlaar(`Vastgelegd: de persoon bij melding ${taak.zaaknummer} is iemand anders. De taak is afgehandeld.`);
    }
    if (uitkomst?.soort === 'niet gevonden') return onKlaar(zinBijWeg(taak.zaaknummer, 404));
    if (uitkomst?.soort === 'past niet') return onKlaar(zinBijWeg(taak.zaaknummer, 409));
    if (uitkomst?.soort === 'onzeker') {
      return onKlaar(
        `Het is niet zeker of de taak bij melding ${taak.zaaknummer} is afgehandeld. Kijk of ze nog in de lijst staat.`,
      );
    }
    if (uitkomst?.soort === 'ongeldig') zetRedenFout(FOUT_BIJ_REDEN[uitkomst.reden] ?? 'Kies een reden uit de lijst.');
    else zetMelding(zinBijStoring(uitkomst));
    zetBezig(false);
  }

  return (
    <form ref={formulier} noValidate onSubmit={(e) => void legVast(e)}>
      <div ref={kop} tabIndex={-1}>
        <Heading level={3}>Mogelijke dubbele persoon bij melding {taak.zaaknummer}</Heading>
      </div>
      <Paragraph>
        De gemeente kent al iemand met dezelfde achternaam en geboortedatum. Van die persoon zie je alleen wat gelijk is
        en wat verschilt.
      </Paragraph>
      {vergelijking === undefined && <p role="status">Bezig met vergelijken…</p>}
      {vergelijking === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De vergelijking kon niet worden opgehaald. Sluit dit blok en open het opnieuw.
        </Mededeling>
      )}
      {vergelijking !== undefined && vergelijking !== 'fout' && (
        <>
          <ul className="mijn-taken__vergelijking">
            {GEGEVENS.map(([gegeven, naam]) => (
              <li key={gegeven}>
                {naam}: <strong>{OVEREENKOMST[vergelijking[gegeven]]}</strong>
              </li>
            ))}
          </ul>
          <Keuzegroep
            id="geen-dubbele-reden"
            legenda="Waarom is het iemand anders?"
            opties={REDENEN_GEEN_DUBBELE.map((waarde) => ({ waarde, label: WOORDEN[waarde] }))}
            gekozen={reden}
            onKies={zetReden}
            fout={redenFout}
          />
          <Paragraph>
            Is het wel dezelfde persoon? Laat de taak dan open. Twee personen samenvoegen kan nog niet: daarover moet de
            gemeente eerst besluiten.
          </Paragraph>
        </>
      )}
      {melding !== undefined && (
        <Mededeling soort="fout" rol="alert">
          {melding} {NIET_AFGEHANDELD}
        </Mededeling>
      )}
      <div className="mijn-taken__knoppen">
        {vergelijking !== undefined && vergelijking !== 'fout' && (
          <Button type="submit" purpose="primary" disabled={bezig}>
            Het is iemand anders
          </Button>
        )}
        <Button type="button" purpose="secondary" disabled={bezig} onClick={() => !bezig && onAnnuleren()}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}

const zinBijWeg = (zaaknummer: string, status: 404 | 409): string =>
  status === 409
    ? `De taak bij melding ${zaaknummer} was al afgehandeld.`
    : `Melding ${zaaknummer} is niet (meer) aan jou toegewezen. De taak is niet afgehandeld.`;

function zinBijStoring(uitkomst: Handeling<unknown> | undefined): string {
  if (uitkomst?.soort !== 'bezet') return 'Er ging iets mis. Probeer het opnieuw.';
  return uitkomst.opnieuwNa === null
    ? 'De melding is even bezet. Probeer het zo opnieuw.'
    : `De melding is even bezet. Probeer het over ${uitkomst.opnieuwNa} seconden opnieuw.`;
}
