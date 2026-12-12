// Ingang van de browserdriver van de werkplek (ADR-0006). De code staat in `werkplek/`:
// - `werkplek/browser.ts`: de browser, een context met de CSP-controle en sporen, en inloggen in de werkplek
//   en het portaal; ook het portaal en `terug-na-uitloggen` gebruiken dit;
// - per scherm een module (`werkvoorraad.ts`, `melding.ts`, `verslag.ts`, `teamwerkvoorraad.ts`,
//   `herverdelen.ts`, `documenten.ts`, `contactmoment.ts`) met de handelingen op dat scherm; een module van een
//   scherm dat er nog niet is, faalt hardop;
// - `werkplek/werk-via-de-browser.ts`: de klasse, die elke handeling in één regel doorgeeft aan de module van
//   haar scherm.
// Een nieuw scherm is een nieuwe module en een regel in de klasse. Deze ingang exporteert opnieuw wat de
// stappen, het portaal en de toetsen gebruiken, zodat die niet veranderen.

export {
  bewaarSporen,
  cspSchendingen,
  deBrowser,
  deBrowserMetTerugcache,
  LANGSTE_WACHT_OP_INLOGLIMIET_MS,
  logIn,
  logInInHetPortaal,
  nieuweContext,
  sluitBrowser,
  sluitContexten,
  stuurInlogInHetPortaal,
  weergavenaam,
} from './werkplek/browser.ts';
export { WerkMetHetPlatformViaDeBrowser } from './werkplek/werk-via-de-browser.ts';
