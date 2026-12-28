import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { type FormEvent, useState } from 'react';
import { isVastgesteld, type Jeugdzaak, WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from './bff/jeugd';
import { legWoonplaatsVast } from './bff/jeugdhandeling';
import { type Handelprops, hoofdletter, Knoppen, Openklapper, useHandeling } from './Jeugdhandeling';
import { waaromNietVaststellen } from './jeugdeisen';
import { tijdstip } from './opmaak';

// In welke gemeente het kind zijn woonplaats heeft (R-047 van jeugd): de consulent beoordeelt het en noemt de grond, vóór
// het besluit. Het systeem leidt het niet af uit het adres. Een eerdere vastlegging blijft bewaard; de laatste telt.

type Grond = (typeof WOONPLAATS_GRONDEN)[number];

const GRONDEN: Record<Grond, string> = {
  woonadres: 'Het woonadres van het kind',
  'woonadres voor het verblijf': 'Het woonadres vlak voordat het kind ergens anders ging verblijven',
  'inschrijving van de moeder bij de geboorte': 'De inschrijving van de moeder bij de geboorte',
  'werkelijk verblijf': 'Waar het kind werkelijk verblijft',
};

/** Waarom het besluit nog niet kan, in het blok "Eerst nodig" en bij de jeugdbesluitvormer. */
export const woonplaatsHoudtTegen = (reden: NonNullable<Jeugdzaak['woonplaats']['houdtTegen']>): string =>
  `${waaromNietVaststellen(reden)} Zo kan het besluit niet worden aangeboden.`;

/** Alleen lezen, voor de consulent en de jeugdbesluitvormer. */
export function Woonplaatsgegevens({ woonplaats }: Pick<Jeugdzaak, 'woonplaats'>) {
  const { vastgelegd, houdtTegen } = woonplaats;
  return (
    <>
      {vastgelegd && (
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Woonplaats</dt>
          <dd>{hoofdletter(vastgelegd.uitkomst)}</dd>
          <dt>Op grond van</dt>
          <dd>{GRONDEN[vastgelegd.grond]}</dd>
          <dt>Vastgelegd op</dt>
          <dd>{tijdstip(vastgelegd.vastgelegdOp)}</dd>
        </dl>
      )}
      {houdtTegen !== null && <Paragraph>{woonplaatsHoudtTegen(houdtTegen)}</Paragraph>}
    </>
  );
}

const FORMULIER = 'woonplaats-formulier';

/** De vastgelegde woonplaats. Houdt ze het besluit tegen, of ontbreekt ze, dan staat dat met de knop in het blok "Eerst nodig". */
export function JeugdWoonplaats({ zaak, onAfloop, knopStaatBoven }: Handelprops & { knopStaatBoven: boolean }) {
  if (zaak.woonplaats.vastgelegd === null) return null;
  return (
    <Kaart variant="overzicht" titel="Woonplaats van het kind">
      <Woonplaatsgegevens woonplaats={{ ...zaak.woonplaats, houdtTegen: null }} />
      {!knopStaatBoven && zaak.intrekking === null && !isVastgesteld(zaak.besluit) && (
        <WoonplaatsVastleggen zaak={zaak} onAfloop={onAfloop} />
      )}
    </Kaart>
  );
}

/** De knop en het formulier voor de woonplaats; alleen als de aanvraag in behandeling is. */
export function WoonplaatsVastleggen({ zaak, onAfloop }: Handelprops) {
  return (
    <Openklapper
      id="woonplaats-vastleggen"
      knop={zaak.woonplaats.vastgelegd === null ? 'Woonplaats vastleggen' : 'Woonplaats opnieuw vastleggen'}
      formulier={FORMULIER}
      mag={zaak.stand === 'in behandeling'}
      onAfloop={onAfloop}
    >
      {(sluiten) => <WoonplaatsFormulier zaak={zaak} {...sluiten} />}
    </Openklapper>
  );
}

function WoonplaatsFormulier({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(zaak.id, onAfloop);
  const [uitkomst, zetUitkomst] = useState('');
  const [grond, zetGrond] = useState('');

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    void doe(() => legWoonplaatsVast(zaak.id, { uitkomst, grond }), {
      gedaan: 'De woonplaats van het kind is vastgelegd.',
      nietGedaan: 'De woonplaats is niet vastgelegd',
    });
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={verstuur}
      aria-label="Woonplaats van het kind"
    >
      <Paragraph>
        De gemeente waar het kind zijn woonplaats heeft, besluit (Jeugdwet, art. 2.3 en art. 1.1). Meestal is dat het
        woonadres. Verblijft het kind ergens anders, dan telt het woonadres van vlak daarvoor.
      </Paragraph>
      {melding}
      <div data-veld="uitkomst">
        <Keuzegroep<string>
          id="woonplaats-uitkomst"
          legenda="Waar heeft het kind zijn woonplaats?"
          opties={WOONPLAATS_UITKOMSTEN.map((u) => ({ waarde: u, label: hoofdletter(u) }))}
          gekozen={uitkomst || undefined}
          fout={foutBij('uitkomst')}
          onKies={zetUitkomst}
        />
      </div>
      <div data-veld="grond">
        <Keuzegroep<string>
          id="woonplaats-grond"
          legenda="Waarop rust dat?"
          opties={WOONPLAATS_GRONDEN.map((g) => ({ waarde: g, label: GRONDEN[g] }))}
          gekozen={grond || undefined}
          fout={foutBij('grond')}
          onKies={zetGrond}
        />
      </div>
      <Knoppen bezig={bezig} ja="Vastleggen" onAnnuleren={onAnnuleren} />
    </form>
  );
}
