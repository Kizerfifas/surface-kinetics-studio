/** @vitest-environment happy-dom */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

vi.mock('./pages/SchemeEditor', () => ({ default: () => <div>Scheme stub</div> }));
vi.mock('./pages/ConfigEditor', () => ({ default: () => <div>Config stub</div> }));
vi.mock('./pages/RunPanel', () => ({ default: () => <div>Run stub</div> }));
vi.mock('./pages/Results', () => ({ default: () => <div>Results stub</div> }));

describe('App', () => {
  it('renders navigation and route outlet', () => {
    render(
      <MemoryRouter initialEntries={['/config']}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText('Surface Kinetics')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Конфигурация' })).toBeTruthy();
    expect(screen.getByText('Config stub')).toBeTruthy();
    expect(screen.getByRole('button', { name: /переключить тему/i })).toBeTruthy();
  });
});