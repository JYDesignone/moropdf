export default {
  worker: {
    name: 'moropdf',
    compatibilityDate: '2026-12-16',
    workersDev: true,
    assets: {
      notFoundHandling: 'single-page-application',
    },
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true },
    },
  },
};
