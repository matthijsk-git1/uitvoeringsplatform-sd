import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useState } from 'react';
import {
  ANTWOORDEN,
  type Beoordelingsuitkomst,
  type Bijstandsantwoorden,
  MAX_TOELICHTING,
  type Onderdeel,
  slaBijstandsbeoordelingOp,
  VRAGEN,
} from './bff/bijstandsbeoordeling';
import { bijstandsaanvraagscherm } from './bff/inkomen';
import type { Blokprops } from './BijstandbeoordelingScherm';
import { useBijstandshandeling } from './Bijstandhandeling';
import { hoofdletter } from './Jeugdhandeling';
import { useFocusNa } from './focus-na';
import { tijdstip } from './opmaak';
import { Opslagbalk } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { telt } from './gebruik';

// De vragen van de beoordeling in hun vaste volgorde (R-063 van inkomen). Bij elke vraag staat de bron en welk stuk erbij hoort. Het systeem vult nooit een
// antwoord in. Een vraag komt pas als alles ervoor ja is; wat iemand daar al schreef, blijft bewaard. Heeft een ander scherm intussen opgeslagen, dan
// weigert de API en blijft staan wat hier is ingevuld.

export const VRAAG: Readonly<Record<Onderdeel, { kort: string; vraag: string; uitleg: string }>> = {
  kosten: {
    kort: 'de kosten',
    vraag: '1. Doen de kosten zich voor?',
    uitleg:
      'Kijk in het besluit van de Raad of de inwoner een eigen bijdrage heeft. De volgorde van de vragen komt van de Centrale Raad van Beroep (ECLI:NL:CRVB:2025:1704).',
  },
  noodzaak: {
    kort: 'de noodzaak',
    vraag: '2. Zijn de kosten in dit geval noodzakelijk?',
    uitleg:
      'Met een toevoeging staat de noodzaak in beginsel vast (ECLI:NL:CRVB:2016:3502). Het besluit van de Raad laat zien dat er een toevoeging is.',
  },
  omstandigheden: {
    kort: 'de bijzondere omstandigheden',
    vraag: '3. Komen de kosten voort uit bijzondere omstandigheden?',
    uitleg: 'Ja, tenzij iets daartegen pleit (Participatiewet, art. 35 lid 1). Schrijf bij een nee wat dat is.',
  },
  uitzondering: {
    kort: 'de uitzondering',
    vraag: 'De aanvraag was te laat. Vragen de omstandigheden toch een uitzondering?',
    uitleg:
      'In beginsel is er geen bijstand voor kosten van vóór de aanvraag, tenzij bijzondere omstandigheden dat rechtvaardigen (ECLI:NL:CRVB:2010:BL8813). Schrijf altijd waarom.',
  },
};

const JA_NEE = ANTWOORDEN.map((a) => ({ waarde: a, label: hoofdletter(a) }));

/** De vragen die nu aan de orde zijn: tot en met de eerste zonder ja. */
function zichtbareVragen(antwoorden: Bijstandsantwoorden, teLaat: boolean): readonly Onderdeel[] {
  const alle: readonly Onderdeel[] = teLaat ? [...VRAGEN, 'uitzondering'] : VRAGEN;
  const stopt = alle.findIndex((v) => antwoorden[v].antwoord !== 'ja');
  return stopt < 0 ? alle : alle.slice(0, stopt + 1);
}

/** Wat het scherm opslaat: een vraag die niet aan de orde is, heeft geen antwoord; de toelichting blijft. */
function opTeSlaan(antwoorden: Bijstandsantwoorden, zichtbaar: readonly Onderdeel[]): Bijstandsantwoorden {
  const deel = (v: Onderdeel) => (zichtbaar.includes(v) ? antwoorden[v] : { ...antwoorden[v], antwoord: null });
  return {
    kosten: deel('kosten'),
    noodzaak: deel('noodzaak'),
    omstandigheden: deel('omstandigheden'),
    uitzondering: deel('uitzondering'),
  };
}

const BERICHT = 'vragen-bericht';
const ALLE: readonly Onderdeel[] = [...VRAGEN, 'uitzondering'];
const isGelijk = (a: Bijstandsantwoorden, b: Bijstandsantwoorden) =>
  ALLE.every((v) => a[v].antwoord === b[v].antwoord && a[v].toelichting === b[v].toelichting);

export function BijstandVragen({
  beoordeling,
  uitkomst,
  onVastgelegd,
}: Blokprops & { uitkomst: Beoordelingsuitkomst }) {
  const { aanvraag, versie, opgeslagenOp, opTijd } = beoordeling;
  const { bezig, doe, tenzijBezig, foutBij, melding, formulier } = useBijstandshandeling([...ALLE, 'vragen']);
  // Waar de invoer op begon. Slaat een ander scherm intussen iets op, dan blijft dit de versie die deze consulent zag.
  const [basis, zetBasis] = useState({ versie, antwoorden: beoordeling.antwoorden });
  const [antwoorden, zetAntwoorden] = useState(basis.antwoorden);
  const [opgeslagen, zetOpgeslagen] = useState<number>();
  const focusNa = useFocusNa();
  const gewijzigd = !isGelijk(antwoorden, basis.antwoorden);
  useWaarschuwBijVertrek(gewijzigd);
  if (versie !== basis.versie && !gewijzigd) {
    zetBasis({ versie, antwoorden: beoordeling.antwoorden });
    zetAntwoorden(beoordeling.antwoorden);
  }

  const zichtbaar = zichtbareVragen(antwoorden, opTijd?.uitkomst === 'te laat');
  const zet = (vraag: Onderdeel, deel: Partial<Bijstandsantwoorden[Onderdeel]>) =>
    tenzijBezig(zetAntwoorden)({ ...antwoorden, [vraag]: { ...antwoorden[vraag], ...deel } });

  /** Wat het scherm zelf ziet, zodat de fout bij de goede vraag staat. */
  function eigenFouten(): Partial<Record<Onderdeel, string>> {
    return Object.fromEntries(
      ALLE.flatMap((vraag) => {
        const { antwoord, toelichting } = antwoorden[vraag];
        if (toelichting.trim().length > MAX_TOELICHTING) {
          return [[vraag, `Deze toelichting is langer dan ${MAX_TOELICHTING} tekens.`]];
        }
        const nodig = zichtbaar.includes(vraag) && (vraag === 'uitzondering' ? antwoord !== null : antwoord === 'nee');
        return nodig && toelichting.trim() === '' ? [[vraag, 'Schrijf in de toelichting waarom.']] : [];
      }),
    );
  }

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    zetOpgeslagen(undefined);
    const klaar = await doe(
      () => slaBijstandsbeoordelingOp(aanvraag, basis.versie, opTeSlaan(antwoorden, zichtbaar)),
      'De beoordeling is niet opgeslagen',
      eigenFouten(),
    );
    if (!klaar) return;
    zetBasis({ versie: klaar.versie, antwoorden: klaar.antwoorden });
    zetAntwoorden(klaar.antwoorden);
    onVastgelegd(klaar);
    zetOpgeslagen(klaar.versie);
    focusNa(BERICHT);
  }

  return (
    <Kaart variant="overzicht" titel="De vragen">
      <p className="uitvoeringsplatform-uitleg">
        {versie > 0 && `Dit is versie ${versie}. `}
        Je kunt opslaan als nog niet alles is ingevuld.
      </p>
      <Uitkomst uitkomst={uitkomst} aanvraag={aanvraag} />
      <form
        {...telt('bijstandsbeoordeling')}
        ref={formulier}
        noValidate
        onSubmit={(e) => void opslaan(e)}
        aria-label="De vragen van de beoordeling"
      >
        {zichtbaar.map((vraag) => (
          <div key={vraag} data-veld={vraag}>
            <Keuzegroep
              id={`vraag-${vraag}`}
              legenda={VRAAG[vraag].vraag}
              indeling="horizontaal"
              uitleg={VRAAG[vraag].uitleg}
              opties={JA_NEE}
              gekozen={antwoorden[vraag].antwoord ?? undefined}
              onKies={(antwoord) => zet(vraag, { antwoord })}
            />
            <Veld id={`toelichting-${vraag}`} label={`Toelichting bij ${VRAAG[vraag].kort}`} fout={foutBij(vraag)}>
              {(koppeling) => (
                <textarea
                  {...koppeling}
                  rows={3}
                  readOnly={bezig}
                  value={antwoorden[vraag].toelichting}
                  onChange={(e) => zet(vraag, { toelichting: e.target.value })}
                />
              )}
            </Veld>
          </div>
        ))}
        {foutBij('vragen') && <Paragraph>{foutBij('vragen')}</Paragraph>}
        <Opslagbalk
          opgeslagenOp={opgeslagenOp}
          gewijzigd={gewijzigd}
          uitkomst={
            <>
              {melding}
              <div role="status" id={BERICHT} tabIndex={-1}>
                {opgeslagen !== undefined && (
                  <Mededeling soort="info">De beoordeling is opgeslagen als versie {opgeslagen}.</Mededeling>
                )}
              </div>
            </>
          }
        >
          <Button type="submit" purpose="primary" disabled={bezig}>
            {bezig ? 'Bezig met opslaan…' : 'Beoordeling opslaan'}
          </Button>
        </Opslagbalk>
      </form>
    </Kaart>
  );
}

/** De antwoorden waar het besluit op rust. Alleen te lezen. */
export function BijstandAntwoorden({
  beoordeling: { versie, antwoorden, opgeslagenOp },
}: Pick<Blokprops, 'beoordeling'>) {
  const gegeven = ALLE.filter((v) => antwoorden[v].antwoord !== null);
  return (
    <Kaart variant="overzicht" titel="De vragen">
      {opgeslagenOp === null ? (
        <Paragraph>Er is niets ingevuld.</Paragraph>
      ) : (
        <p className="uitvoeringsplatform-uitleg">
          Versie {versie}, opgeslagen op {tijdstip(opgeslagenOp)}.
        </p>
      )}
      <dl className="uitvoeringsplatform-gegevens">
        {gegeven.map((v) => [
          <dt key={`${v}-vraag`}>{VRAAG[v].vraag}</dt>,
          <dd key={v}>
            {hoofdletter(antwoorden[v].antwoord ?? '')}
            {antwoorden[v].toelichting !== '' && (
              <>
                <br />
                <span className="bijstand__toelichting">{antwoorden[v].toelichting}</span>
              </>
            )}
          </dd>,
        ])}
      </dl>
    </Kaart>
  );
}

/** Wat er uit de opgeslagen antwoorden volgt. Een voorstel: het besluit neemt een mens (R-068). */
function Uitkomst({ uitkomst, aanvraag }: { uitkomst: Beoordelingsuitkomst; aanvraag: string }) {
  switch (uitkomst.uitkomst) {
    case 'onvolledig':
      return (
        <Paragraph>
          Nog nodig:{' '}
          {uitkomst.ontbreekt
            .map((o) => (o === 'eigen bijdrage' ? 'het besluit van de Raad' : `een antwoord over ${VRAAG[o].kort}`))
            .join(' en ')}
          .
        </Paragraph>
      );
    case 'afwijzen':
      return (
        <Mededeling>
          Uit de antwoorden volgt een voorstel om af te wijzen, vanwege {VRAAG[uitkomst.wegens].kort}. Het besluit neemt
          een ander.
        </Mededeling>
      );
    case 'rekenen':
      return (
        <Mededeling>
          Alle vragen zijn met ja beantwoord.{' '}
          <Link href={`${bijstandsaanvraagscherm(aanvraag)}/berekening`}>Naar de berekening</Link>
        </Mededeling>
      );
  }
}
