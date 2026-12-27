# PréBanca: validação de migração, 27/12/2026

Branch de homologação. **Não publicar automaticamente.** A versão de produção continua em main e no Worker atual.

- Frontend canônico: `index.html`. GitHub Pages de produção: https://ernandes-sobreira.github.io/preparado-pra-defesa/ . Em 27/12, HTTP 200 e SHA de blob idêntico ao main original.
- Backend canônico: `worker/preparado_worker.js`, Cloudflare Workers. OPTIONS com origem permitida devolveu 204; código fictício inválido retornou 403; solicitação sem respostas retornou 400. JSON literal null retornava 500 em produção; corrigido aqui para 400.
- Valores do plano Essencial e Completo permanecem R$ 9,99 e R$ 29,99. Não houve pagamento, chamada de IA real, validação de código real ou acesso a documentos particulares. Não mudar a entrega dos códigos, preço ou origem aceita nesta migração.
- Documentos PDF/DOCX dependem de bibliotecas CDN, login e sincronização dependem de Firebase; a correção de IA e consulta OpenAlex dependem do Worker. GitHub hospeda o código, não substitui esses serviços.

## Testes que não chamam serviço externo
No Node.js 20+:
```sh
node worker/worker.test.mjs
node worker/frontend.test.mjs
```
Fixtures e respostas geradas exclusivamente no próprio teste. O teste de frontend usa DOM e Firebase simulados, não navegador real. Confirma valores, 15 perguntas, exportação e isolamento local de duas contas. Os 8 testes de Worker cobrem CORS, JSON inválido, ausência de credenciais/configuração de limites, validação, projeto gratuito, Essencial e Completo, e OpenAlex com respostas simuladas.

## Homologação antes de produção
1. Conferir no dashboard Cloudflare Workers apenas a existência das variáveis protegidas ANTHROPIC_API_KEY, OPENALEX_API_KEY e da vinculação KV LIMITE, sem exibir seus valores. Não inserir segredos no repositório.
2. O arquivo wrangler.jsonc contém só identificação, entrada e compatibilidade: verificar a vinculação do namespace **existente** no dashboard antes de qualquer implantação; não criar namespace novo, perder consumos de códigos ou resetar quotas. Esta branch passa a recusar correção/geração sem LIMITE. KV oferece consistência eventual, portanto o controle concorrente de quotas ainda requer revisão antes de venda em escala.
3. Confirmar as regras Firestore limitando pb_users/{uid}/arguicoes ao usuário autenticado com uid idêntico; testar com duas contas de teste. A branch separa armazenamento por conta Google, não compartilha rascunhos anônimos automaticamente, cancela ações locais atrasadas na troca de conta e exige confirmação para copiar rascunhos no aparelho. Dados locais legados continuam preservados: confira se pertencem à conta antes de copiar.
4. Usar conta de teste e documentos sintéticos para validar login/sair, PDF/DOCX, sincronização e layout móvel/desktop; verificar compatibilidade e disponibilidade do modelo de IA configurado, sem assumir sucesso do teste simulado. Gerar teste pago apenas quando autorizado e com código próprio de teste.
5. Se houver aprovação e QA real, atualizar main e implantar o Worker com as vinculações existentes, conferir versão anterior, testes sem dados privados, possibilidade de rollback; não alterar armazenamento, segredos ou regras sem auditoria.

Não há prova de funcionamento completo de login, cobrança, IA real, regras Firebase ou acesso privado até concluir esta etapa. Sem mudança em main, nenhum serviço foi desligado.
