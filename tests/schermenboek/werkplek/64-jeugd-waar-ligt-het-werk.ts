import { jeugdteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { stappenVanJeugd } from '../../../apps/werkplek/src/voorbeelden/stappen.ts';
import { bijJeugdInVoorbereiding } from '../../../apps/werkplek/src/voorbeelden/zaken-in-stap.ts';
import { ok, type Scherm } from '../scherm.ts';

// Waar ligt het werk bij Jeugd (R-084 van jeugd, ADR-0053): hetzelfde scherm als bij de Wmo (`./101-waar-ligt-het-werk.ts`), met de stappen van Jeugd.
// Leeg, fout, niet gevonden en een lange lijst staan daar.

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad Jeugd, waar ligt het werk',
  wie: jeugdteamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende',
      adres: '/jeugd/team/waar-ligt-het-werk',
      bff: { 'GET /api/jeugd/teams/stappen': ok(stappenVanJeugd) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Team Jeugd', exact: true }),
    },
    {
      naam: 'zaken-in-een-stap',
      beschrijving:
        'Twee aanvragen waarvan het besluit wordt voorbereid; van de tweede is de einddatum niet te berekenen',
      adres: '/jeugd/team/waar-ligt-het-werk/jeugd/voorbereiden',
      bff: { 'GET /api/jeugd/teams/jeugd/stappen/voorbereiden': ok(bijJeugdInVoorbereiding) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Zaken in deze stap/ }),
    },
  ],
};
