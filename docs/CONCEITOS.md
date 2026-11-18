# Docker, Kubernetes e CI/CD, explicados pelo projeto

Guia de estudo em português: o que muda quando uma aplicação sai de uma plataforma como a Vercel e passa a ser empacotada e operada por você.

## 1. Imagem e container

Uma **imagem** é um pacote com tudo o que a aplicação precisa para rodar: sistema mínimo, Node e o código já compilado. Um **container** é uma imagem em execução. A mesma imagem roda igual no seu computador, no CI e em produção: acaba o "na minha máquina funciona".

O [`Dockerfile`](../Dockerfile) tem três estágios:

| Estágio | Faz | Vai para a imagem final? |
| --- | --- | --- |
| `deps` | `npm ci` | Não |
| `build` | `next build` com `output: "standalone"` | Não |
| `runtime` | copia só o servidor gerado | Sim |

Resultado: a imagem final não tem código-fonte, dependências de desenvolvimento nem ferramentas de build. Menor, mais rápida de baixar e com menos coisa para ser explorada.

**Segurança básica:** os arquivos pertencem ao root e o processo roda como `node`. Se alguém explorar a aplicação, não consegue alterar o próprio código.

## 2. Docker Compose

O [`compose.yaml`](../compose.yaml) sobe dois containers que conversam entre si: o app e o Postgres com pgvector. O app só inicia quando o banco passa no *healthcheck* (`depends_on: condition: service_healthy`). Dentro da rede do Compose, o banco se chama `db`, daí `postgres://…@db:5432/…`.

## 3. Kubernetes: os objetos usados

O Kubernetes recebe uma descrição do estado desejado ("quero 2 cópias do app") e trabalha sem parar para que o estado real fique igual.

| Objeto | Para que serve aqui |
| --- | --- |
| **Pod** | Um ou mais containers rodando juntos. É a menor unidade. |
| **Deployment** | Mantém N pods do app, substitui os que caem e faz atualizações graduais. |
| **StatefulSet** | Como o Deployment, mas com nome e disco estáveis: certo para o Postgres. |
| **Service** | Um endereço fixo que distribui o tráfego entre os pods saudáveis. |
| **Ingress** | A porta de entrada HTTP de fora do cluster (aqui, o Traefik do k3s). |
| **ConfigMap / Secret** | Configuração e segredos, separados da imagem. |
| **HPA** | Aumenta ou diminui o número de pods conforme o uso de CPU. |
| **PodDisruptionBudget** | Garante pelo menos um pod no ar durante manutenção dos nós. |

Os arquivos estão em [`k8s/base`](../k8s/base). A pasta [`k8s/local`](../k8s/local) usa o **kustomize** para ajustar a base a um ambiente (imagem, hostnames) sem copiar os arquivos.

## 4. As três sondas (probes)

Esta é a pergunta mais comum em entrevista sobre Kubernetes:

- **Startup:** "já terminou de iniciar?" Até responder, as outras sondas esperam. Evita matar um app que só está demorando para subir.
- **Liveness:** "o processo está vivo?" Se falhar, o Kubernetes **reinicia** o container. Aqui ela **não** olha o banco: se o Postgres cair, reiniciar o app não resolve nada e só criaria uma cascata de reinícios.
- **Readiness:** "posso receber tráfego agora?" Se falhar, o pod **sai do Service**, sem ser reiniciado. Aqui ela testa o banco com prazo de 2 segundos.

## 5. Atualização sem queda

Com `maxUnavailable: 0` e `maxSurge: 1`, o Kubernetes cria um pod novo, espera ele ficar *ready* e só então desliga um antigo. Se a imagem nova estiver quebrada, o primeiro pod novo nunca fica pronto e a atualização para, com os antigos ainda atendendo.

O pipeline testa isso de outro jeito: apaga um pod e faz 15 requisições enquanto o Kubernetes cria outro. Todas precisam responder.

## 6. Uma pegadinha real: `HOSTNAME`

O Kubernetes define a variável `HOSTNAME` com o nome do pod. O servidor do Next.js usa `HOSTNAME` para decidir em que endereço escutar. Sem corrigir, o app escutaria só no IP do pod. Por isso o Deployment define `HOSTNAME=0.0.0.0`.

## 7. CI/CD: o que chega à produção

- **CI** (integração contínua): cada push passa por lint, tipos, testes, build da imagem e um cluster temporário.
- **CD** (entrega contínua): o que passa é publicado e implantado sem ninguém clicar.

Três ideias do [`pipeline.yml`](../.github/workflows/pipeline.yml):

1. **Construir uma vez.** A imagem é salva como arquivo; o teste no cluster e a publicação usam o mesmo arquivo. O que foi testado é exatamente o que vai para o registro.
2. **Tag por commit.** Cada imagem leva `sha-<commit>`. Dá para saber o que está em produção e voltar para uma versão anterior.
3. **Conferir a versão.** O `/api/health` devolve o commit; o teste de produção espera essa versão, e não qualquer resposta.

## 8. Por que produção não roda em Kubernetes aqui

Kubernetes gerenciado custa dinheiro, e as máquinas grátis que rodariam k3s pedem cartão. A escolha foi testar o Kubernetes a cada push no CI e rodar a mesma imagem num host gratuito de containers. Em entrevista, explique a troca: o que se ganha (custo zero) e o que fica de fora (escala automática e as sondas em produção).

## Exercícios

1. **Quebre a readiness.** Mude `DATABASE_URL` no secret para um host errado e rode `kubectl -n vitrine get pods -w`. Os pods reiniciam ou só deixam de ficar *ready*? Por quê?
2. **Rollback.** Faça uma imagem que não sobe e aplique. Use `kubectl rollout undo deployment/vitrine` e observe.
3. **Limite de memória.** Baixe o limite para `64Mi` e veja o status `OOMKilled`.
4. **Rate limit compartilhado.** Os limites por minuto ficam na memória de cada pod. Como movê-los para o Postgres ou um Redis?
