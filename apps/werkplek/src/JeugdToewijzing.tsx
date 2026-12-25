import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, Fragment, useState } from 'react';
import type { Jeugdtoewijzing } from './bff/jeugd';
import { verstuurToewijzingOpnieuw } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { type Handelprops, hoofdletter, Knoppen, useHandeling } from './Jeugdhandeling';
import { pogingZonderUitkomst, tijdstip } from './opmaak';

// De toewijzing aan de aanbieder na het bekendmaken (R-044 en R-045 van jeugd): waar ze staat, per bericht wat ermee gebeurde, en
// opnieuw versturen als dat iets oplost. Rondde de consulent haar zelf af, dan staat er hoe het verder ging, ook na het sluiten. Niets uit
// het bericht zelf. Of het kan, zegt de API; waarom er een taak is, staat bij Taken.

const STAND: Record<Jeugdtoewijzing['stand'], string> = {
  'geen bericht': 'Er is geen bericht naar de aanbieder.',
  klaargezet: 'Het bericht staat klaar. Het systeem verstuurt het zelf, na een nieuwe toets van het gezag.',
  verzonden: 'Het bericht is verstuurd. De aanbieder heeft nog niet geantwoord.',
  geaccepteerd: 'De aanbieder heeft de toewijzing geaccepteerd.',
  afgekeurd: 'De aanbieder heeft het bericht afgekeurd.',
  uitgebleven: 'De aanbieder antwoordde niet binnen de termijn.',
  ingetrokken: 'Het bericht is ingetrokken en gaat niet meer naar de aanbieder.',
};

const BERICHT: Record<Jeugdtoewijzing['stand'], string> = {
  'geen bericht': 'geen bericht',
  klaargezet: 'staat klaar om te versturen',
  verzonden: 'verstuurd, nog geen antwoord',
  geaccepteerd: 'geaccepteerd door de aanbieder',
  afgekeurd: 'afgekeurd door de aanbieder',
  uitgebleven: 'verstuurd, geen antwoord binnen de termijn',
  ingetrokken: 'ingetrokken, niet verstuurd',
};

const KNOP = 'toewijzing-opnieuw';
const FORMULIER = 'toewijzing-opnieuw-formulier';

export function JeugdToewijzing({ zaak, onAfloop }: Handelprops) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  const { toewijzing } = zaak;
  if (toewijzing === null) return null;
  const { berichten, redenNietViaBerichtenverkeer: reden } = toewijzing;
  return (
    <Kaart variant="overzicht" titel="Toewijzing aan de aanbieder">
      <Paragraph>{STAND[toewijzing.stand]}</Paragraph>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Aanbieder</dt>
        <dd>{toewijzing.aanbieder}</dd>
        <dt>Toewijzingsnummer</dt>
        <dd>{toewijzing.toewijzingsnummer}</dd>
        {reden !== null && (
          <>
            <dt>Reden om geen bericht te sturen</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{reden}</dd>
          </>
        )}
        {toewijzing.afrondingen.map((a) => (
          <Fragment key={a.vastgelegdOp}>
            <dt>Hoe het verder ging</dt>
            <dd>
              {hoofdletter(a.uitkomst)}, vastgelegd op {tijdstip(a.vastgelegdOp)}
            </dd>
            <dt>Toelichting</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{a.toelichting}</dd>
          </Fragment>
        ))}
      </dl>
      {berichten.length > 0 && (
        <ul aria-label="Berichten naar de aanbieder">
          {berichten.map((b) => (
            <li key={`${b.gemaaktOp}-${b.aanleiding}`}>
              {b.aanleiding === 'bekendmaking' ? 'Toewijzingsbericht' : 'Opnieuw verstuurd'} van {tijdstip(b.gemaaktOp)}
              : {b.stand === 'ingetrokken' && b.uitkomstOnbekendOp !== null ? 'ingetrokken' : BERICHT[b.stand]}
              {b.retourcodes.length > 0 && ` (retourcode ${b.retourcodes.join(', ')})`}.{pogingZonderUitkomst(b)}
            </li>
          ))}
        </ul>
      )}
      <p className="uitvoeringsplatform-uitleg">Of de hulp is begonnen, weet dit systeem niet.</p>
      {toewijzing.magOpnieuwVersturen && !open && (
        <Button
          id={KNOP}
          purpose="secondary"
          onClick={() => {
            zetOpen(true);
            focusNa(FORMULIER);
          }}
        >
          Toewijzing opnieuw versturen
        </Button>
      )}
      {open && (
        <OpnieuwFormulier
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

function OpnieuwFormulier({ zaak, onAfloop, onAnnuleren }: Handelprops & { onAnnuleren: () => void }) {
  const { bezig, doe, foutBij, melding, formulier } = useHandeling(zaak.id, onAfloop);
  const [telefoon, zetTelefoon] = useState('');

  function verstuur(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    void doe(() => verstuurToewijzingOpnieuw(zaak.id, telefoon.trim()), {
      gedaan: 'Er staat een nieuw bericht voor de aanbieder klaar, met hetzelfde toewijzingsnummer.',
      nietGedaan: 'Er is geen nieuw bericht gemaakt',
    });
  }

  return (
    <form
      id={FORMULIER}
      tabIndex={-1}
      ref={formulier}
      noValidate
      onSubmit={verstuur}
      aria-label="Toewijzing opnieuw versturen"
    >
      <Paragraph>
        Het systeem maakt een nieuw bericht met de gegevens van nu uit de BRP. Het toewijzingsnummer blijft hetzelfde.
      </Paragraph>
      {melding}
      <div data-veld="telefoon">
        <Veld
          id="toewijzing-telefoon"
          label="Telefoonnummer van de ouder (optioneel)"
          uitleg="Alleen als dit nummer nodig en veilig is om te delen met de aanbieder. Laat het leeg om te gebruiken wat bij het besluit is ingevuld, of anders het adres dat de ouder met het kind deelt."
          fout={foutBij('telefoon')}
        >
          {(koppeling) => (
            <input
              type="tel"
              autoComplete="off"
              className="uitvoeringsplatform-veld__kort"
              {...koppeling}
              value={telefoon}
              readOnly={bezig}
              onChange={(e) => zetTelefoon(e.target.value)}
            />
          )}
        </Veld>
      </div>
      <Knoppen bezig={bezig} ja="Nieuw bericht klaarzetten" onAnnuleren={onAnnuleren} />
    </form>
  );
}
