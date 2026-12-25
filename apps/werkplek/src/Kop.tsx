import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kop as Paginakop } from '@uitvoeringsplatform/design-system/kop';
import { metPeildatum } from './adres';
import type { Ik } from './bff/ik';
import { weergavenaam } from './opmaak';

// De kop van de werkplek, op elk scherm na het inloggen: gemeente en "Werkplek Wmo" of "Werkplek Jeugd", de links naar
// de schermen die er zijn voor jouw rollen, en uitloggen. Alleen links naar schermen die bestaan; een nieuw scherm in de
// kop is één regel hieronder.
//
// Een scherm hoort bij één domein (ADR-0042). Wie in beide werkt, ziet alleen de links van het domein waar hij nu is, met
// één link naar het andere: zo lopen de Wmo en Jeugd nergens door elkaar.

// Beheer gaat over de teams van elk domein en staat er daarom naast: dan heet de werkplek "Beheer" (AUD-075).

type Domein = 'Wmo' | 'Jeugd' | 'Beheer';

/** `rol`: de link is er voor wie die rol heeft; bij meer dan één rol voor wie er een van heeft. */
const LINKS: readonly { tekst: string; pad: string; rol: string | readonly string[]; domein?: Domein }[] = [
  { tekst: 'Mijn werkvoorraad', pad: '/', rol: 'consulent' },
  { tekst: 'Mijn taken', pad: '/taken', rol: 'consulent' },
  { tekst: 'Teamwerkvoorraad', pad: '/team', rol: 'teamleider' },
  { tekst: 'Werk overdragen', pad: '/team/overdragen', rol: 'teamleider' },
  { tekst: 'Afwezigheid', pad: '/team/afwezigheid', rol: 'teamleider' },
  { tekst: 'Vernietigingslijst', pad: '/vernietigingslijst', rol: 'teamleider' },
  { tekst: 'Contactmoment vastleggen', pad: '/contactmoment', rol: 'consulent' },
  { tekst: 'Besluiten', pad: '/besluiten', rol: ['toetser', 'besluitvormer'] },
  { tekst: 'Teams en medewerkers', pad: '/beheer', rol: 'beheerder', domein: 'Beheer' },
  { tekst: 'Inrichting', pad: '/beheer/inrichting', rol: 'beheerder', domein: 'Beheer' },
  { tekst: 'Mijn werkvoorraad', pad: '/jeugd', rol: 'jeugdconsulent', domein: 'Jeugd' },
  { tekst: 'Teamwerkvoorraad', pad: '/jeugd/team', rol: 'jeugdteamleider', domein: 'Jeugd' },
  { tekst: 'Werk overdragen', pad: '/jeugd/team/overdragen', rol: 'jeugdteamleider', domein: 'Jeugd' },
  { tekst: 'Besluiten', pad: '/jeugd/besluiten', rol: 'jeugdbesluitvormer', domein: 'Jeugd' },
];

const domeinVan = (link: { domein?: Domein }): Domein => link.domein ?? 'Wmo';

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
  const eigen = LINKS.filter((link) => [link.rol].flat().some((rol) => ik.rollen.includes(rol)));
  const domeinen = new Set(eigen.map(domeinVan));
  // Het domein volgt uit het pad. Wie maar in één domein werkt, houdt ook op een ander adres de eigen links.
  const [enige] = domeinen;
  const huidig: Domein =
    domeinen.size === 1 && enige
      ? enige
      : /^\/jeugd(\/|$)/.test(pad)
        ? 'Jeugd'
        : /^\/beheer(\/|$)/.test(pad)
          ? 'Beheer'
          : 'Wmo';
  const ander = eigen.find((link) => domeinVan(link) !== huidig);
  const navigatie = [
    ...eigen
      .filter((link) => domeinVan(link) === huidig)
      .map((link) => ({ tekst: link.tekst, href: metPeildatum(link.pad, peildatum), huidig: link.pad === pad })),
    ...(ander ? [{ tekst: `Naar ${domeinVan(ander)}`, href: metPeildatum(ander.pad, peildatum) }] : []),
  ];

  return (
    <Paginakop
      titel={`${weergavenaam(ik.gemeente)} · ${huidig === 'Beheer' ? huidig : `Werkplek ${huidig}`}`}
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
