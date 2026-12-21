import type { Scherm } from '../scherm.ts';

export const scherm: Scherm = {
  titel: 'Mijn werkvoorraad als voorbeeld',
  wie: 'anoniem',
  toestanden: [
    {
      naam: 'huidig',
      beschrijving: 'Vijf fictieve meldingen in het huidige thema',
      adres: '/?voorbeeld=werkvoorraad',
      handeling: async (pagina) => {
        await pagina.getByRole('button', { name: 'Huidig thema' }).click();
        await pagina.mouse.move(0, 0);
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Huidig thema', pressed: true }),
    },
    {
      naam: 'variant-a',
      beschrijving: 'Dezelfde meldingen in variant A met vier zichtbare termijnkeuzes',
      adres: '/?voorbeeld=werkvoorraad',
      klaar: (pagina) => pagina.getByRole('button', { name: 'Variant A', pressed: true }),
    },
    {
      naam: 'geen-treffer',
      beschrijving: 'Een nummer zoeken binnen Vandaag en de keuze om breder te zoeken',
      adres: '/?voorbeeld=werkvoorraad',
      handeling: async (pagina) => {
        await pagina.getByRole('radio', { name: 'Vandaag' }).check();
        await pagina.getByRole('searchbox', { name: 'Zoek op meldingnummer' }).fill('M-8');
        await pagina.mouse.move(0, 0);
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Zoek in alle meldingen' }),
    },
  ],
};
