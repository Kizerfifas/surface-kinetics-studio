/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SchemeEditor from './SchemeEditor';
import { api } from '../api';
import { renderWithRouter } from '../test/renderWithRouter';
import { sampleScheme, sampleSchemeResponse } from '../test/fixtures';

vi.mock('../api', () => ({
  api: {
    listSchemes: vi.fn(),
    getScheme: vi.fn(),
    getReactionCatalog: vi.fn(),
    validateScheme: vi.fn(),
    serializeScheme: vi.fn(),
    parseSchemeYaml: vi.fn(),
    saveScheme: vi.fn(),
    saveSchemeAs: vi.fn(),
    setSchemePath: vi.fn(),
    createScheme: vi.fn(),
    emptyTemplate: vi.fn(),
    listFormulaPresets: vi.fn(),
    expandExpr: vi.fn(),
  },
}));

describe('SchemeEditor', () => {
  beforeEach(() => {
    vi.mocked(api.listSchemes).mockResolvedValue({ files: ['scheme_marinov.yaml'] });
    vi.mocked(api.getScheme).mockResolvedValue(sampleSchemeResponse);
    vi.mocked(api.getReactionCatalog).mockResolvedValue({ rates: [] });
    vi.mocked(api.validateScheme).mockResolvedValue({ warnings: [] });
    vi.mocked(api.serializeScheme).mockImplementation(async (scheme) => ({
      yaml: `rates:\n  - id: ${scheme.rates?.[0]?.id || 'r1'}\n`,
    }));
    vi.mocked(api.parseSchemeYaml).mockResolvedValue({
      scheme: sampleScheme,
      text: 'yaml text',
    });
    vi.mocked(api.saveSchemeAs).mockResolvedValue({
      filename: 'scheme_copy.yaml',
      text: 'copy yaml',
      scheme: sampleScheme,
    });
  });

  it('adds rate row and saves scheme', async () => {
    vi.mocked(api.saveScheme).mockResolvedValue({
      text: 'saved',
      scheme: sampleScheme,
    });
    renderWithRouter(<SchemeEditor />, { route: '/', path: '/' });
    await waitFor(() => expect(screen.getByRole('heading', { name: /редактор схемы/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '+ Скорость' }));
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(api.saveScheme).toHaveBeenCalled());
  });

  it('mutates rates, events, and probabilities', async () => {
    renderWithRouter(<SchemeEditor />, { route: '/', path: '/' });
    await waitFor(() => expect(screen.getByRole('heading', { name: /редактор схемы/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '+ Вероятность' }));
    await user.click(screen.getByRole('button', { name: '+ Событие' }));
    const removeButtons = screen.getAllByRole('button', { name: '×' });
    await user.click(removeButtons[removeButtons.length - 1]);
    await user.click(screen.getAllByTitle('Реакция и описание')[0]);
    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    await user.click(screen.getByRole('button', { name: '+ Новая схема' }));
    expect(screen.getByPlaceholderText('scheme_custom.yaml')).toBeTruthy();
  });

  it('connects scheme to config and switches YAML tab', async () => {
    vi.mocked(api.setSchemePath).mockResolvedValue({ schemePath: 'configs/scheme_marinov.yaml' });
    renderWithRouter(<SchemeEditor />, { route: '/', path: '/' });
    await waitFor(() => expect(screen.getByRole('heading', { name: /редактор схемы/i })).toBeTruthy());
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /подключить в config/i }));
    await waitFor(() => expect(api.setSchemePath).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'YAML' }));
    await waitFor(() => expect(api.serializeScheme).toHaveBeenCalled());
  });

  it('renders editor and exposes save-as flow with «Сохранить как…»', async () => {
    renderWithRouter(<SchemeEditor />, { route: '/', path: '/' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /редактор схемы/i })).toBeTruthy();
    });
    const saveAsToggle = screen.getByRole('button', { name: 'Сохранить как…' });
    expect(saveAsToggle).toBeTruthy();
    const user = userEvent.setup();
    await user.click(saveAsToggle);
    expect(screen.getByPlaceholderText('scheme_copy.yaml')).toBeTruthy();
    const confirmSaveAs = screen.getByRole('button', { name: 'Сохранить как…' });
    expect(confirmSaveAs).toBeTruthy();
    await user.type(screen.getByPlaceholderText('scheme_copy.yaml'), 'scheme_copy.yaml');
    await user.click(confirmSaveAs);
    await waitFor(() => expect(api.saveSchemeAs).toHaveBeenCalled());
  });
});