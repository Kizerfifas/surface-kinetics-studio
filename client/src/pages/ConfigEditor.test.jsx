/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfigEditor from './ConfigEditor';
import { api } from '../api';
import { renderWithRouter } from '../test/renderWithRouter';
import {
  plasmaMismatchConfig,
  sampleConfig,
  sampleConfigYaml,
} from '../test/fixtures';

vi.mock('../api', () => ({
  api: {
    getConfig: vi.fn(),
    listSchemes: vi.fn(),
    serializeConfig: vi.fn(),
    parseConfigYaml: vi.fn(),
    saveConfig: vi.fn(),
    applyConfigPreset: vi.fn(),
    listDatabases: vi.fn(),
    getDatabase: vi.fn(),
    applyDatabase: vi.fn(),
    createScheme: vi.fn(),
    emptyTemplate: vi.fn(),
  },
}));

describe('ConfigEditor', () => {
  beforeEach(() => {
    vi.mocked(api.getConfig).mockResolvedValue({
      config: structuredClone(sampleConfig),
      text: sampleConfigYaml,
    });
    vi.mocked(api.listSchemes).mockResolvedValue({
      files: ['scheme_marinov.yaml', 'scheme_alt.yaml'],
    });
    vi.mocked(api.listDatabases).mockResolvedValue({ entries: [] });
    vi.mocked(api.serializeConfig).mockImplementation(async (config) => ({
      text: `# serialized\nschemePath: ${config.schemePath}\n`,
    }));
    vi.mocked(api.parseConfigYaml).mockResolvedValue({
      config: structuredClone(sampleConfig),
      text: sampleConfigYaml,
    });
    vi.mocked(api.saveConfig).mockImplementation(async (config) => ({
      config,
      text: 'saved yaml',
    }));
  });

  async function renderEditor() {
    renderWithRouter(<ConfigEditor />, { route: '/config', path: '/config' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /конфигурация симуляции/i })).toBeTruthy();
    });
  }

  it('loads config fields and scheme select options', async () => {
    await renderEditor();
    expect(screen.getByText(/объединённый: N\+O/i)).toBeTruthy();
    expect(screen.getByDisplayValue('N')).toBeTruthy();
    expect(screen.getByDisplayValue('O')).toBeTruthy();
    const schemeSelects = screen.getAllByRole('combobox');
    const schemeSelect = schemeSelects.find((el) =>
      Array.from(el.options).some((o) => o.value === 'scheme_alt.yaml'),
    );
    expect(schemeSelect).toBeTruthy();
    expect(schemeSelect.value).toBe('scheme_marinov.yaml');
  });

  it('YAML tab sync calls serializeConfig', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.click(screen.getByRole('button', { name: 'YAML' }));
    await waitFor(() => expect(api.serializeConfig).toHaveBeenCalled());
    expect(screen.getByRole('textbox')).toBeTruthy();
  });

  it('Save calls api.saveConfig', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(api.saveConfig).toHaveBeenCalled());
    expect(screen.getByText(/config\.yaml сохранён/i)).toBeTruthy();
  });

  it('«Создать новую схему…» toggles CreateSchemePanel', async () => {
    const user = userEvent.setup();
    await renderEditor();
  const createBtn = screen.getByRole('button', { name: /создать новую схему/i });
    expect(screen.queryByText(/имя файла схемы/i)).toBeNull();
    await user.click(createBtn);
    expect(screen.getByPlaceholderText('scheme_custom.yaml')).toBeTruthy();
    await user.click(createBtn);
    expect(screen.queryByPlaceholderText('scheme_custom.yaml')).toBeNull();
  });

  it('applies presets and edits quasi-steady settings', async () => {
    const user = userEvent.setup();
    vi.mocked(api.applyConfigPreset).mockResolvedValue({
      config: structuredClone(sampleConfig),
      text: 'preset yaml',
    });
    await renderEditor();
    await user.click(screen.getByRole('button', { name: /1 компонент/i }));
    await waitFor(() => expect(api.applyConfigPreset).toHaveBeenCalledWith('single'));
    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);
    expect(checkbox.checked).toBe(true);
    await user.click(screen.getByRole('button', { name: '+ Элемент' }));
    expect(screen.getAllByDisplayValue(/E\d/).length).toBeGreaterThan(0);
  });

  it('exercises form handlers across sections', async () => {
    const user = userEvent.setup();
    await renderEditor();
    const schemeSelect = screen.getAllByRole('combobox').find((el) =>
      Array.from(el.options).some((o) => o.value === 'scheme_alt.yaml'),
    );
    await user.selectOptions(schemeSelect, 'scheme_alt.yaml');
    await user.click(screen.getByRole('button', { name: '+ Параметр проверки' }));
    await user.click(screen.getAllByRole('button', { name: 'Удалить параметр' }).pop());
    await user.click(screen.getAllByRole('button', { name: 'Удалить' })[0]);
    expect(document.querySelector('.badge')?.textContent).toMatch(/1 компонент/);
    await user.click(screen.getByRole('button', { name: /2 компонента \(N \+ O\)/i }));
    await waitFor(() => expect(api.applyConfigPreset).toHaveBeenCalledWith('two'));
  });

  it('saves from YAML tab after editing textarea', async () => {
    const user = userEvent.setup();
    await renderEditor();
    await user.click(screen.getByRole('button', { name: 'YAML' }));
    await waitFor(() => expect(api.serializeConfig).toHaveBeenCalled());
    const textarea = screen.getByRole('textbox');
    await user.clear(textarea);
    await user.type(textarea, 'schemePath: configs/test.yaml');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    await waitFor(() => expect(api.parseConfigYaml).toHaveBeenCalled());
    expect(api.saveConfig).toHaveBeenCalled();
  });

  it('shows plasma density hint when sDensity mismatches fi×(F+S)', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      config: structuredClone(plasmaMismatchConfig),
      text: sampleConfigYaml,
    });
    await renderEditor();
    expect(screen.getByText(/сводка плотностей/i)).toBeTruthy();
    expect(screen.getByText(/sDensity заметно отличается/i)).toBeTruthy();
    expect(document.querySelector('.plasma-derived-warn')).toBeTruthy();
  });
});