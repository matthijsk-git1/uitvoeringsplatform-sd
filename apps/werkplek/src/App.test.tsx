import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('toont de kop van de werkplek', () => {
    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Werkplek Wmo' })).toBeDefined();
  });
});
