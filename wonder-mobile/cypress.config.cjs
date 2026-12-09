const { defineConfig } = require('cypress');
const { setup, retry } = require('@cypress/puppeteer');

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} para executar este E2E.`);
  return value;
}

module.exports = defineConfig({
  viewportWidth: 1366,
  viewportHeight: 900,
  defaultCommandTimeout: 15000,
  e2e: {
    baseUrl: 'http://localhost:8082',
    supportFile: false,
    specPattern: 'cypress/e2e/**/*.cy.js',
    setupNodeEvents(on, config) {
      on('before:browser:launch', (browser, options) => {
        if (browser.family === 'chromium') options.args.push('--disable-popup-blocking');
        return options;
      });
      const issuer = new URL(required('WONDER_E2E_ISSUER'));
      const username = required('WONDER_E2E_USERNAME');
      const password = required('WONDER_E2E_PASSWORD');
      const data = required('WONDER_E2E_DATA');
      const horario = required('WONDER_E2E_HORARIO');
      const cancelamentoData = process.env.WONDER_E2E_CANCELAMENTO_DATA || data;
      const cancelamentoHorario = process.env.WONDER_E2E_CANCELAMENTO_HORARIO || horario;
      if (![data, cancelamentoData].every(value => /^\d{4}-\d{2}-\d{2}$/.test(value)) ||
          ![horario, cancelamentoHorario].every(value => /^\d{2}:\d{2}$/.test(value))) {
        throw new Error('Use a data no formato AAAA-MM-DD e o horário como HH:MM.');
      }

      config.env = {
        ...config.env,
        prestador: required('WONDER_E2E_PRESTADOR'),
        servico: required('WONDER_E2E_SERVICO'),
        data,
        horario,
        cancelamentoData,
        cancelamentoHorario,
      };

      setup({
        on,
        onMessage: {
          async autenticarCliente(browser) {
            const popup = await retry(async () => {
              const abas = await browser.pages();
              const login = abas.find(page => {
                const url = new URL(page.url());
                return url.origin === issuer.origin &&
                  url.pathname.startsWith(`${issuer.pathname.replace(/\/$/, '')}/`);
              });
              if (!login) throw new Error('A janela de login do Keycloak não abriu.');
              return login;
            }, { timeout: 30000 });

            await popup.locator('#username').fill(username);
            await popup.locator('#password').fill(password);
            await popup.locator('#kc-login').click();
            return null;
          },
        },
      });
      return config;
    },
  },
});
