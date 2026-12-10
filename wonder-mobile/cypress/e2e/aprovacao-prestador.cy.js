import '@cypress/puppeteer/support';
import { autenticarAdmin, botao } from '../support/wonder-e2e';

describe('E2E-03 · Aprovação de solicitação de prestador', () => {
  it('autentica o administrador e aprova um cadastro pendente', () => {
    cy.env(['solicitacaoPrestador']).then(({ solicitacaoPrestador: solicitacao }) => {
      expect(solicitacao, 'WONDER_E2E_SOLICITACAO_PRESTADOR').to.be.a('string').and.not.be.empty;

      cy.intercept('GET', '**/admin/prestadores/pendentes').as('listarPendentes');
      cy.intercept('GET', /\/admin\/prestadores\/\d+$/).as('carregarSolicitacao');
      cy.intercept('PATCH', /\/admin\/prestadores\/\d+\/status$/).as('aprovarPrestador');

      autenticarAdmin();
      cy.get('[aria-label="Solicitações"]').click();
      cy.wait('@listarPendentes').its('response.statusCode').should('equal', 200);

      cy.contains('[data-testid^="solicitacao-prestador-"]', solicitacao)
        .should('be.visible')
        .within(() => cy.contains(botao, /^Visualizar$/).click());

      cy.wait('@carregarSolicitacao').its('response.statusCode').should('equal', 200);
      cy.get('[data-testid^="prestador-detalhe-nome-"]')
        .should('be.visible')
        .and('have.text', solicitacao);
      cy.get('[data-testid^="prestador-status-"]')
        .should('contain.text', 'Aguardando aprovação');

      cy.contains(botao, /^Aprovar$/).click();
      cy.wait('@aprovarPrestador').then(({ request, response }) => {
        expect(request.body).to.deep.equal({ status: 'ativo' });
        expect(response.statusCode).to.equal(200);
        expect(response.body.status.toLowerCase()).to.equal('ativo');
      });

      cy.contains('Cadastro aprovado!').should('be.visible');
      cy.contains('Prestador aprovado com sucesso.').should('be.visible');
      cy.screenshot('prestador-aprovado');
    });
  });
});
