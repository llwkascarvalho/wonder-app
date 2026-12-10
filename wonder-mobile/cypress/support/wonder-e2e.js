export const botao = '[role="button"], button';

export function selecionarMes(data) {
  const alvo = data.slice(0, 7);
  cy.get('[data-testid^="calendario-mes-"]').invoke('attr', 'data-testid').then(id => {
    const atual = id.slice('calendario-mes-'.length);
    const [anoAtual, mesAtual] = atual.split('-').map(Number);
    const [anoAlvo, mesAlvo] = alvo.split('-').map(Number);
    const meses = (anoAlvo - anoAtual) * 12 + mesAlvo - mesAtual;
    expect(meses, 'meses até a data de teste').to.be.within(0, 12);
    for (let passo = 0; passo < meses; passo++) {
      cy.get('[aria-label="Próximo mês"]').click();
    }
  });
  cy.get(`[data-testid="calendario-mes-${alvo}"]`).should('be.visible');
}

export function autenticarCliente() {
  return autenticar('autenticarCliente');
}

export function autenticarAdmin() {
  return autenticar('autenticarAdmin');
}

function autenticar(handler) {
  cy.intercept('GET', '**/.well-known/openid-configuration').as('descobrirOidc');
  cy.intercept('POST', '**/protocol/openid-connect/token').as('trocarCodigo');
  cy.intercept('GET', '**/perfis/eu').as('carregarPerfil');
  cy.intercept('GET', '**/perfis/eu/identidade').as('carregarIdentidade');

  cy.visit('/');
  cy.contains(botao, /^Entrar ou criar conta$/, { timeout: 90000 }).click();
  cy.wait('@descobrirOidc', { responseTimeout: 45000 })
    .its('response.statusCode').should('equal', 200);
  cy.puppeteer(handler);
  cy.wait('@trocarCodigo', { requestTimeout: 25000 })
    .its('response.statusCode').should('equal', 200);
  cy.wait('@carregarPerfil').its('response.statusCode').should('equal', 200);
  cy.wait('@carregarIdentidade').its('response.statusCode').should('equal', 200);
}

export function criarAgendamento({ prestador, servico, data, horario, alias = 'criarAgendamento' }) {
  cy.intercept('POST', '**/agendamentos').as(alias);

  cy.get('[aria-label="Buscar"]').click();
  cy.get('[aria-label="Buscar por nome ou serviço"]').type(prestador);
  cy.contains(botao, prestador).click();
  cy.contains(botao, /^Agendar serviço$/).click();
  cy.contains(botao, servico).click();
  cy.contains(botao, /^Continuar$/).click();
  selecionarMes(data);
  cy.get(`[data-testid="calendario-dia-${data}"]`).click();
  cy.contains(botao, /^Ver horários$/).click();

  const hora = Number(horario.slice(0, 2));
  const periodo = hora < 12 ? 'Manhã' : hora < 18 ? 'Tarde' : 'Noite';
  cy.contains('[role="tab"]', periodo).click();
  cy.contains(botao, new RegExp(`^${horario}$`)).click();
  cy.contains(botao, /^Confirmar agendamento$/).click();

  return cy.wait(`@${alias}`).then(({ request, response }) => {
    expect(request.body.inicio).to.include(`${data}T${horario}`);
    expect(response.statusCode).to.equal(201);
    expect(response.body.id).to.be.a('number');
    return {
      apiBase: new URL(request.url).origin,
      agendamento: response.body,
    };
  });
}
