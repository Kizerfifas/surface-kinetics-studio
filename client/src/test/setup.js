import '@testing-library/jest-dom/vitest';
import React from 'react';
import { vi } from 'vitest';

vi.mock('echarts-for-react', () => ({
  default: function MockECharts({ option }) {
    return React.createElement('div', {
      'data-testid': 'echarts-mock',
      'data-title': option?.title?.text || '',
    });
  },
}));