import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { type FormEvent, useState } from 'react';
import { isVastgesteld, type Jeugdzaak, WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from './bff/jeugd';
import { legWoonplaatsVast } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Handelprops, hoofdletter, Knoppen, useHandeling } from './Jeugdhandeling';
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
      {houdtTegen !== null && (
        <Paragraph>{waaromNietVaststellen(houdtTegen)} Zo kan het besluit niet worden aangeboden.</Paragraph>
      )}
    </>
  );
}

const FORMULIER = 'woonplaats-formulier';

export function JeugdWoonplaats({ zaak, onAfloop }: Handelprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const KNOP = 'woonplaats-vastleggen';
  function openFormulier() {
    zetOpen(true);
    focusNa(FORMULIER);
  }
  return (
    <Kaart variant="overzicht" titel="Woonplaats van het kind">
      {zaak.intrekking === null ? (
        <Woonplaatsgegevens woonplaats={zaak.woonplaats} />
      ) : (
        // Er komt geen besluit meer dat de woonplaats kan tegenhouden (R-049).
        <Woonplaatsgegevens woonplaats={{ ...zaak.woonplaats, houdtTegen: null }} />
      )}
      {zaak.intrekking !== null && zaak.woonplaats.vastgelegd === null && <Paragraph>Niet vastgelegd.</Paragraph>}
      {zaak.stand === 'in behandeling' && !isVastgesteld(zaak.besluit) && !open && (
        <Button id={KNOP} purpose="secondary" onClick={openFormulier}>
          {zaak.woonplaats.vastgelegd === null ? 'Woonplaats vastleggen' : 'Woonplaats opnieuw vastleggen'}
        </Button>
      )}
      {open && (
        <WoonplaatsFormulier
          zaak={zaak}
          onAfloop={(bericht) => {
            zetOpen(false);
            onAfloop(bericht);
          }}
          onAnnuleren={() => {
            zetOpen(false);
            focusNa(KNOP);
          }}
        />
      )}
    </Kaart>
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
