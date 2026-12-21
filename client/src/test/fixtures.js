const baseElement = {
  mass: 14,
  edes: 50000,
  edif: 25000,
  vdes: 1e15,
  vdif: 1e13,
  er: 14000,
  erlh: 0,
  agDensity: 8e14,
};

/** Two-component config similar to Marinov N + O preset. */
export const sampleConfig = {
  schemePath: 'configs/scheme_marinov.yaml',
  centerPlacement: 'random',
  consts: {
    fDensity: 1e14,
    sDensity: 1e14,
    fi: 0.5,
  },
  simulating: {
    matrixLenX: 64,
    matrixLenY: 64,
    logPercent: 1,
    floatPrecision: 6,
    stopOnQuasiSteady: false,
    requiredStableChecks: 3,
    checkParameters: [{ name: 'densityF', tolerance: 1, valuesWindowSize: 100 }],
  },
  elements: [
    { ...baseElement, name: 'N', sort: 1 },
    { ...baseElement, name: 'O', mass: 16, sort: 2, agDensity: 6e14 },
  ],
};

/** Config where sDensity disagrees with fi×(F+S) beyond default tolerance. */
export const plasmaMismatchConfig = {
  ...sampleConfig,
  consts: {
    fDensity: 1e14,
    sDensity: 5e12,
    fi: 0.5,
  },
};

export const sampleConfigYaml = `schemePath: configs/scheme_marinov.yaml
consts:
  fDensity: 1e14
`;

export const sampleScheme = {
  rates: [
    { id: 'r1', expr: 'arrhenius(Vdes, Edes)' },
    { id: 'r2', expr: '' },
  ],
  probabilities: [{ id: 'recomb_S', expr: 'per(Er)' }],
  events: [{ event_type: 'adsorption_F', rate_id: 'r1' }],
};

export const sampleSchemeResponse = {
  filename: 'scheme_marinov.yaml',
  scheme: sampleScheme,
  text: 'rates:\n  - id: r1\n',
};

export const sampleResultDetail = {
  id: 'result_300K_abc',
  name: 'result T300K',
  dirPath: '/data/surface-atoms/result_300K_abc',
  htmlFile: 'report.html',
  manifest: {
    temperature: 300,
    simulationTime: 1e-6,
    elementNames: ['N', 'O'],
    schemePath: 'configs/scheme_marinov.yaml',
    schemeDisplayName: 'scheme_marinov.yaml',
    consts: { fDensity: 1e14, fi: 0.5, sDensity: 5e13 },
    simulating: { stopOnQuasiSteady: false, checkParameters: [] },
  },
  xlsx: {
    fileName: 'results.xlsx',
    sheetNames: ['Sheet1', 'Sheet2'],
    sheets: [
      {
        sheetName: 'Sheet1',
        headers: ['Time', 'density', 'large'],
        data: [
          { Time: 0, density: 1.2e-12, large: 1.5e15 },
          { Time: 1e-7, density: 2.4e-12, large: 2e15 },
        ],
      },
      {
        sheetName: 'Sheet2',
        headers: ['Time', 'note'],
        data: [{ Time: 0, note: 'other sheet' }],
      },
    ],
  },
  charts: [],
};

export const sampleRunReadiness = {
  runContext: {
    configPath: '/app/surface-atoms/config.yaml',
    config: sampleConfig,
    elementNames: ['N', 'O'],
  },
  build: {
    needsGoBuild: false,
    schemeNeedsAttention: false,
    schemePath: 'configs/scheme_marinov.yaml',
  },
};