import '@cypress/puppeteer/support';
import { autenticarCliente, botao, criarAgendamento } from '../support/wonder-e2e';

describe('E2E-01 · Agendamento pela interface web', () => {
  it('autentica o cliente e mostra na agenda a reserva criada', () => {
    cy.env(['prestador', 'servico', 'data', 'horario']).then(({ prestador, servico, data, horario }) => {
      autenticarCliente();
      criarAgendamento({ prestador, servico, data, horario }).then(({ agendamento }) => {
        cy.contains('Agendamento confirmado!').should('be.visible');
        cy.contains(botao, /^Ver agendamentos$/).click();
        cy.get(`[data-testid="agendamento-${agendamento.id}"]`)
          .should('be.visible')
          .and('contain.text', servico)
          .and('contain.text', prestador)
          .and('contain.text', horario);
        cy.screenshot('reserva-na-agenda');
      });
    });
  });
});
