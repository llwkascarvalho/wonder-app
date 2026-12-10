import '@cypress/puppeteer/support';
import { autenticarCliente, botao, criarAgendamento } from '../support/wonder-e2e';

describe('E2E-02 · Cancelamento de agendamento próprio', () => {
  it('cancela a reserva, registra o motivo e libera o horário', () => {
    cy.env(['prestador', 'servico', 'cancelamentoData', 'cancelamentoHorario'])
      .then(({ prestador, servico, cancelamentoData: data, cancelamentoHorario: horario }) => {
        const motivo = 'Imprevisto pessoal no horário agendado';
        autenticarCliente();

        criarAgendamento({
          prestador,
          servico,
          data,
          horario,
          alias: 'criarAgendamentoParaCancelar',
        }).then(({ apiBase, agendamento }) => {
          cy.contains('Agendamento confirmado!').should('be.visible');
          cy.contains(botao, /^Ver agendamentos$/).click();

          const card = `[data-testid="agendamento-${agendamento.id}"]`;
          cy.get(card).should('be.visible').within(() => {
            cy.contains(botao, /^Cancelar$/).click();
          });

          cy.contains('Cancelar agendamento').should('be.visible');
          cy.get('[placeholder="Ex.: Não poderei comparecer no horário."]').type(motivo);
          cy.intercept('PATCH', `**/agendamentos/${agendamento.id}/status`).as('cancelarAgendamento');
          cy.contains(botao, /^Confirmar$/).click();

          cy.wait('@cancelarAgendamento').then(({ request, response }) => {
            expect(request.body).to.deep.equal({ status: 'cancelado', motivo });
            expect(response.statusCode).to.equal(200);
            expect(response.body.status).to.equal('cancelado');
          });

          cy.contains('Agendamento cancelado').should('be.visible');
          cy.screenshot('cancelamento-confirmado');
          cy.contains(botao, /^OK$/).click();
          cy.get(card)
            .should('be.visible')
            .and('contain.text', servico)
            .and('contain.text', 'Cancelado');

          cy.request({
            method: 'GET',
            url: `${apiBase}/agendamentos/disponibilidade`,
            qs: {
              prestador_id: agendamento.prestador_id,
              servico_id: agendamento.servico_id,
              data,
            },
          }).then(({ status, body }) => {
            expect(status).to.equal(200);
            expect(body.horarios.map(item => item.inicio)).to.include(`${data}T${horario}:00`);
          });

          cy.get(card).screenshot('cancelamento-na-agenda');
        });
      });
  });
});
