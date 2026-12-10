const { defineConfig } = require('cypress');
const { setup, retry } = require('@cypress/puppeteer');

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} para executar este E2E.`);
  return value;
}

function optional(name) {
  return process.env[name] || undefined;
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
      const customer = {
        username: optional('WONDER_E2E_USERNAME'),
        password: optional('WONDER_E2E_PASSWORD'),
      };
      const admin = {
        username: optional('WONDER_E2E_ADMIN_USERNAME'),
        password: optional('WONDER_E2E_ADMIN_PASSWORD'),
      };
      const data = optional('WONDER_E2E_DATA');
      const horario = optional('WONDER_E2E_HORARIO');
      const cancelamentoData = optional('WONDER_E2E_CANCELAMENTO_DATA') || data;
      const cancelamentoHorario = optional('WONDER_E2E_CANCELAMENTO_HORARIO') || horario;
      const datas = [data, cancelamentoData].filter(Boolean);
      const horarios = [horario, cancelamentoHorario].filter(Boolean);
      if (!datas.every(value => /^\d{4}-\d{2}-\d{2}$/.test(value)) ||
          !horarios.every(value => /^\d{2}:\d{2}$/.test(value))) {
        throw new Error('Use a data no formato AAAA-MM-DD e o horário como HH:MM.');
      }

      config.env = {
        ...config.env,
        prestador: optional('WONDER_E2E_PRESTADOR'),
        servico: optional('WONDER_E2E_SERVICO'),
        data,
        horario,
        cancelamentoData,
        cancelamentoHorario,
        solicitacaoPrestador: optional('WONDER_E2E_SOLICITACAO_PRESTADOR'),
      };

      async function autenticar(browser, credentials, profile) {
        if (!credentials.username || !credentials.password) {
          throw new Error(`Defina as credenciais ${profile} para executar este E2E.`);
        }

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

        await popup.locator('#username').fill(credentials.username);
        await popup.locator('#password').fill(credentials.password);
        await popup.locator('#kc-login').click();
        await retry(async () => {
          if (popup.isClosed()) return null;
          const error = await popup.$eval('#input-error', element => element.textContent?.trim() || '')
            .catch(() => '');
          if (error) throw new Error(`Keycloak recusou o login: ${error}`);
          const url = new URL(popup.url());
          if (url.origin === 'http://localhost:8082') return null;
          throw new Error(`Aguardando retorno do Keycloak em ${url.pathname}`);
        }, { timeout: 15000 });
        return null;
      }

      setup({
        on,
        onMessage: {
          autenticarCliente: browser => autenticar(browser, customer, 'do cliente'),
          autenticarAdmin: browser => autenticar(browser, admin, 'do administrador'),
        },
      });
      return config;
    },
  },
});
