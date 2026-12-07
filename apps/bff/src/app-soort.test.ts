import { describe, expect, it } from 'vitest';
import { padPastBijApp, rolPastBijApp } from './app-soort.js';

describe('rol en app (ADR-0026)', () => {
  it.each([
    ['portaal', ['inwoner'], true],
    ['portaal', ['consulent'], false],
    ['portaal', [], false],
    ['werkplek', ['consulent'], true],
    ['werkplek', ['teamleider'], true],
    ['werkplek', ['inwoner'], false],
    ['werkplek', ['consulent', 'inwoner'], false],
  ] as const)('%s met %j: %s', (app, rollen, verwacht) => {
    expect(rolPastBijApp(app, rollen)).toBe(verwacht);
  });
});

describe('pad en app (ADR-0026)', () => {
  it.each([
    ['portaal', '/ik', true],
    ['portaal', '/portaal/meldingen', true],
    ['portaal', '/portaal/meldingen/M-1', true],
    ['portaal', '/Portaal/meldingen', true],
    ['portaal', '/portaal', false],
    ['portaal', '/portaal-x', false],
    ['portaal', '/werkvoorraad', false],
    ['portaal', '/ik/x', false],
    ['portaal', '//portaal/meldingen', false],
    ['portaal', '/portaal%2f..%2fwerkvoorraad', false],
    ['portaal', '/portaal/%5c..', false],
    // De beheerroutes (ADR-0035, BE-I3): alleen via de werkplek.
    ['portaal', '/beheer/teams', false],
    ['portaal', '/Beheer/medewerkers', false],
    ['werkplek', '/werkvoorraad', true],
    ['werkplek', '/meldingen/M-1/oppakken', true],
    ['werkplek', '/portaal-x', true],
    ['werkplek', '/beheer/teams', true],
    ['werkplek', '/portaal/meldingen', false],
    ['werkplek', '/PORTAAL/meldingen', false],
    ['werkplek', '/portaal', false],
    ['werkplek', '//portaal/meldingen', false],
    ['werkplek', 'portaal', false],
  ] as const)('%s, %s: %s', (app, pad, verwacht) => {
    expect(padPastBijApp(app, pad)).toBe(verwacht);
  });
});
