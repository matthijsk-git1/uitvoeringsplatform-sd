import { inkomensteamleider } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { stappenVanBijstand } from '../../../apps/werkplek/src/voorbeelden/stappen.ts';
import { wachtOpStukken } from '../../../apps/werkplek/src/voorbeelden/zaken-in-stap.ts';
import { ok, type Scherm } from '../scherm.ts';

// Waar ligt het werk bij bijzondere bijstand (R-085 van inkomen, ADR-0053): hetzelfde scherm als bij de Wmo (`./101-waar-ligt-het-werk.ts`), met het
// wachten op stukken en op de betaling. Leeg, fout, niet gevonden en een lange lijst staan daar.

export const scherm: Scherm = {
  titel: 'Teamwerkvoorraad bijzondere bijstand, waar ligt het werk',
  wie: inkomensteamleider,
  toestanden: [
    {
      naam: 'vol',
      beschrijving: 'Per stap wie aan zet is, hoeveel aanvragen er liggen en hoelang de langst wachtende',
      adres: '/bijstand/team/waar-ligt-het-werk',
      bff: { 'GET /api/inkomen/teams/stappen': ok(stappenVanBijstand) },
      klaar: (pagina) => pagina.getByRole('table', { name: 'Team Inkomen', exact: true }),
    },
    {
      naam: 'wacht-op-stukken',
      beschrijving: 'De inwoner levert nog stukken aan: de termijn staat stil en de laatste dag is nog niet bekend',
      adres: '/bijstand/team/waar-ligt-het-werk/inkomen/stukken',
      bff: { 'GET /api/inkomen/teams/inkomen/stappen/stukken': ok(wachtOpStukken) },
      klaar: (pagina) => pagina.getByRole('table', { name: /^Zaken in deze stap/ }),
    },
  ],
};
