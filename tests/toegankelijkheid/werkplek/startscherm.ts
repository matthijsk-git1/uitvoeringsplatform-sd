import { type Scherm, url } from './scherm.ts';

// Het startscherm, zonder sessie: kies je gemeente.
export const startscherm: Scherm = {
  wie: 'anoniem',
  toestanden: [
    {
      naam: 'startscherm',
      async zet(pagina) {
        await pagina.goto(url('/'));
        await pagina
          .getByRole('link', { name: /^Inloggen bij / })
          .first()
          .waitFor();
      },
    },
    {
      naam: 'startscherm na een mislukte inlog',
      async zet(pagina) {
        await pagina.goto(url('/?inloggen=mislukt'));
        await pagina.getByText('Inloggen is niet gelukt').waitFor();
      },
    },
  ],
};
