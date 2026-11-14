import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kop as Paginakop } from '@uitvoeringsplatform/design-system/kop';
import { metPeildatum } from './adres';
import type { Ik } from './bff/ik';
import { weergavenaam } from './opmaak';

// De kop van de werkplek, op elk scherm na het inloggen: gemeente en "Werkplek Wmo", de links naar de schermen
// die er zijn voor jouw rollen, en uitloggen. Alleen links naar schermen die bestaan; een nieuw scherm in de kop
// is één regel hieronder.

const LINKS: readonly { tekst: string; pad: string; rol: string }[] = [
  { tekst: 'Werkvoorraad', pad: '/', rol: 'consulent' },
  { tekst: 'Contactmoment vastleggen', pad: '/contactmoment', rol: 'consulent' },
];

export function Kop({
  ik,
  pad,
  peildatum,
  onUitloggen,
}: {
  ik: Ik;
  /** Het pad dat nu open is, voor de link die bij dit scherm hoort. */
  pad: string;
  peildatum: string | undefined;
  onUitloggen: () => void;
}) {
  const navigatie = LINKS.filter((link) => ik.rollen.includes(link.rol)).map((link) => ({
    tekst: link.tekst,
    href: metPeildatum(link.pad, peildatum),
    huidig: link.pad === pad,
  }));

  return (
    <Paginakop
      titel={`${weergavenaam(ik.gemeente)} · Werkplek Wmo`}
      toelichting="Proof of concept: alleen verzonnen gegevens."
      navigatie={navigatie}
      navigatieLabel="Werkplek"
    >
      <Button purpose="secondary" onClick={onUitloggen}>
        Uitloggen
      </Button>
    </Paginakop>
  );
}
