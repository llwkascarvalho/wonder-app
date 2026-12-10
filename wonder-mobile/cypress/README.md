# E2E-01 — Agendamento pela interface web

Execute com uma instalação de Chrome ou Edge, Node.js 22.12 ou superior e
`npm ci` em `wonder-mobile`. O app web deve estar conectado ao backend e ao
Keycloak do ambiente de teste. Prepare uma conta fictícia de cliente, um
prestador ativo, um serviço e um horário futuro livre.

Defina as variáveis abaixo no ambiente do terminal que executa o Cypress.

| Variável | Valor |
| --- | --- |
| `WONDER_E2E_ISSUER` | URL do realm do Keycloak, como `http://localhost:8081/realms/wonder` |
| `WONDER_E2E_USERNAME`, `WONDER_E2E_PASSWORD` | Credenciais da conta fictícia |
| `WONDER_E2E_PRESTADOR`, `WONDER_E2E_SERVICO` | Nomes exibidos no catálogo |
| `WONDER_E2E_DATA`, `WONDER_E2E_HORARIO` | Horário disponível em `AAAA-MM-DD` e `HH:MM` |
| `WONDER_E2E_CANCELAMENTO_DATA`, `WONDER_E2E_CANCELAMENTO_HORARIO` | Segundo horário livre, usado no E2E-02. Se omitido, reutiliza a data e o horário do E2E-01 |
| `WONDER_E2E_ADMIN_USERNAME`, `WONDER_E2E_ADMIN_PASSWORD` | Credenciais de uma conta fictícia com papel ADMIN |
| `WONDER_E2E_SOLICITACAO_PRESTADOR` | Nome exato de um cadastro com status pendente, usado no E2E-03 |
| `CYPRESS_BASE_URL` | URL do app web. Padrão `http://localhost:8082` |

```sh
npm run test:e2e -- --browser edge
```

O E2E-01 entra pelo Keycloak, cria a reserva pelo formulário e confere o
registro na agenda do cliente. O E2E-02 cria outra reserva, cancela pela
interface, valida o motivo enviado e confirma que o horário voltou a ficar
disponível. O E2E-03 entra como administrador, abre uma solicitação pendente,
aprova o cadastro e valida a atualização para o status ativo. Para executar
novamente, escolha horários livres ou restaure os dados controlados do
ambiente. As capturas ficam em `cypress/screenshots/`.
