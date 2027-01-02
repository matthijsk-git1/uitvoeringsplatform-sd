import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Kop as Paginakop } from '@uitvoeringsplatform/design-system/kop';
import { metPeildatum } from './adres';
import type { Ik } from './bff/ik';
import { weergavenaam } from './opmaak';

// De kop van de werkplek, op elk scherm na het inloggen: gemeente en het domein ("Werkplek Wmo", "Bijzondere bijstand"), de links naar
// de schermen die er zijn voor jouw rollen, en uitloggen. Alleen links naar schermen die bestaan; een nieuw scherm in de
// kop is één regel hieronder.
//
// Een scherm hoort bij één domein (ADR-0042). Wie in meer domeinen werkt, ziet alleen de links van het domein waar hij nu
// is, en kiest bovenaan een ander: zo lopen de domeinen nergens door elkaar. Een domein erbij is een regel in `PADEN` en
// de links in `LINKS` (AUD-055).

// Beheer gaat over de teams van elk domein en staat er daarom naast: dan heet de werkplek "Beheer" (AUD-075).

type Domein = 'Wmo' | 'Jeugd' | 'Bijzondere bijstand' | 'Beheer';

/**
 * De paden van elk domein, op het eerste deel. Uitdrukkelijk, ook die van de Wmo: een nieuw scherm dat hier niet staat, laat een test falen en
 * telt niet vanzelf als de Wmo (AUD-054).
 */
const PADEN: Readonly<Record<Domein, readonly string[]>> = {
  Wmo: ['', 'afgerond', 'taken', 'team', 'vernietigingslijst', 'contactmoment', 'besluiten', 'meldingen'],
  Jeugd: ['jeugd'],
  'Bijzondere bijstand': ['bijstand'],
  Beheer: ['beheer'],
};

/** Het domein van een pad in de werkplek, of undefined als het bij geen domein hoort. */
export function domeinVanPad(pad: string): Domein | undefined {
  const deel = pad.split('/')[1] ?? '';
  return (Object.keys(PADEN) as Domein[]).find((d) => PADEN[d].includes(deel));
}

/** `rol`: de link is er voor wie die rol heeft; bij meer dan één rol voor wie er een van heeft. */
export const LINKS: readonly { tekst: string; pad: string; rol: string | readonly string[]; domein: Domein }[] = [
  { tekst: 'Mijn werkvoorraad', pad: '/', rol: 'consulent', domein: 'Wmo' },
  { tekst: 'Mijn taken', pad: '/taken', rol: 'consulent', domein: 'Wmo' },
  { tekst: 'Teamwerkvoorraad', pad: '/team', rol: 'teamleider', domein: 'Wmo' },
  { tekst: 'Werk overdragen', pad: '/team/overdragen', rol: 'teamleider', domein: 'Wmo' },
  { tekst: 'Afwezigheid', pad: '/team/afwezigheid', rol: 'teamleider', domein: 'Wmo' },
  { tekst: 'Vernietigingslijst', pad: '/vernietigingslijst', rol: 'teamleider', domein: 'Wmo' },
  { tekst: 'Contactmoment vastleggen', pad: '/contactmoment', rol: 'consulent', domein: 'Wmo' },
  { tekst: 'Besluiten', pad: '/besluiten', rol: ['toetser', 'besluitvormer'], domein: 'Wmo' },
  { tekst: 'Teams en medewerkers', pad: '/beheer', rol: 'beheerder', domein: 'Beheer' },
  { tekst: 'Inrichting', pad: '/beheer/inrichting', rol: 'beheerder', domein: 'Beheer' },
  { tekst: 'Goedkeuren', pad: '/beheer/goedkeuren', rol: 'goedkeurder', domein: 'Beheer' },
  { tekst: 'Mijn werkvoorraad', pad: '/jeugd', rol: 'jeugdconsulent', domein: 'Jeugd' },
  { tekst: 'Teamwerkvoorraad', pad: '/jeugd/team', rol: 'jeugdteamleider', domein: 'Jeugd' },
  { tekst: 'Werk overdragen', pad: '/jeugd/team/overdragen', rol: 'jeugdteamleider', domein: 'Jeugd' },
  { tekst: 'Besluiten', pad: '/jeugd/besluiten', rol: 'jeugdbesluitvormer', domein: 'Jeugd' },
  { tekst: 'Mijn werkvoorraad', pad: '/bijstand', rol: 'inkomensconsulent', domein: 'Bijzondere bijstand' },
  { tekst: 'Teamwerkvoorraad', pad: '/bijstand/team', rol: 'inkomensteamleider', domein: 'Bijzondere bijstand' },
  {
    tekst: 'Aanvraag op papier aannemen',
    pad: '/bijstand/papieren-aanvraag',
    rol: ['inkomensconsulent', 'inkomensteamleider'],
    domein: 'Bijzondere bijstand',
  },
  {
    tekst: 'Vernietigingslijst',
    pad: '/bijstand/vernietigingslijst',
    rol: 'inkomensteamleider',
    domein: 'Bijzondere bijstand',
  },
  { tekst: 'Besluiten', pad: '/bijstand/besluiten', rol: 'inkomensbesluitvormer', domein: 'Bijzondere bijstand' },
  { tekst: 'Betalingen', pad: '/bijstand/betalingen', rol: 'uitkeringsadministrateur', domein: 'Bijzondere bijstand' },
  {
    tekst: 'Aansluiting',
    pad: '/bijstand/aansluiting',
    rol: 'uitkeringsadministrateur',
    domein: 'Bijzondere bijstand',
  },
];

const naamVanDeWerkplek = (domein: Domein | undefined): string =>
  domein === 'Beheer' || domein === 'Bijzondere bijstand' ? domein : ['Werkplek', domein].filter(Boolean).join(' ');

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
  const domeinen = new Set(eigen.map((link) => link.domein));
  // Het domein volgt uit het pad. Wie maar in één domein werkt, houdt ook op een ander adres de eigen links; op een adres dat niet bestaat,
  // geldt het eerste eigen domein.
  const [eerste] = domeinen;
  const huidig = domeinen.size === 1 ? eerste : (domeinVanPad(pad) ?? eerste);
  const navigatie = eigen
    .filter((link) => link.domein === huidig)
    .map((link) => ({ tekst: link.tekst, href: metPeildatum(link.pad, peildatum), huidig: link.pad === pad }));
  // Een domein begint bij zijn eerste scherm voor jouw rollen.
  const keuze = [...domeinen].flatMap((domein) => {
    const begin = eigen.find((link) => link.domein === domein);
    return begin ? [{ tekst: domein, href: metPeildatum(begin.pad, peildatum), huidig: domein === huidig }] : [];
  });

  return (
    <Paginakop
      titel={`${weergavenaam(ik.gemeente)} · ${naamVanDeWerkplek(huidig)}`}
      toelichting="Proof of concept: alleen verzonnen gegevens."
      domeinen={keuze}
      navigatie={navigatie}
      navigatieLabel="Werkplek"
    >
      <Button purpose="secondary" onClick={onUitloggen}>
        Uitloggen
      </Button>
    </Paginakop>
  );
}
