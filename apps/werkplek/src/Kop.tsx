import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kop as Paginakop } from '@uitvoeringsplatform/design-system/kop';
import { metPeildatum } from './adres';
import type { Ik } from './bff/ik';
import { weergavenaam } from './opmaak';

// De kop van de werkplek, op elk scherm na het inloggen: gemeente en "Werkplek Wmo", de links naar de schermen
// die er zijn voor jouw rollen, en uitloggen. Alleen links naar schermen die bestaan; een nieuw scherm in de kop
// is één regel hieronder.

/** `rol`: de link is er voor wie die rol heeft; bij meer dan één rol voor wie er een van heeft. */
const LINKS: readonly { tekst: string; pad: string; rol: string | readonly string[] }[] = [
  { tekst: 'Mijn werkvoorraad', pad: '/', rol: 'consulent' },
  { tekst: 'Mijn taken', pad: '/taken', rol: 'consulent' },
  { tekst: 'Teamwerkvoorraad', pad: '/team', rol: 'teamleider' },
  { tekst: 'Werk overdragen', pad: '/team/overdragen', rol: 'teamleider' },
  { tekst: 'Vernietigingslijst', pad: '/vernietigingslijst', rol: 'teamleider' },
  { tekst: 'Contactmoment vastleggen', pad: '/contactmoment', rol: 'consulent' },
  { tekst: 'Besluiten', pad: '/besluiten', rol: ['toetser', 'besluitvormer'] },
  { tekst: 'Teams en medewerkers', pad: '/beheer', rol: 'beheerder' },
];

export function Kop({
  ik,
  pad,
  peildatum,
  onUitloggen,
}: {
  ik: Ik;
  /** Het pad van het scherm dat nu open is, voor de link die erbij hoort (`kop` in de schermtabel van `App.tsx`). */
  pad: string;
  peildatum: string | undefined;
  onUitloggen: () => void;
}) {
  const navigatie = LINKS.filter((link) => [link.rol].flat().some((rol) => ik.rollen.includes(rol))).map((link) => ({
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
