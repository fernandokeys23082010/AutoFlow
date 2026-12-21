# AutoFlow
Sua oficina em perfeito funcionamento.
Sirva dist como raiz estática. Execute node tests/check.cjs para validar o cálculo e a baixa de peças. Sem configuração, os dados ficam apenas no navegador.
Para ativar o modo online, aplique a migração em supabase/migrations, configure SUPA em dist/config.js com a URL do projeto e apenas a chave publicável, e cadastre o usuário no Supabase Auth. Cada conta tem seus próprios dados. A revisão impede sobrescrever uma alteração concorrente. Dados locais não são enviados automaticamente.
A conclusão da OS baixa as peças. Registre o recebimento separadamente no Financeiro. A OS não tem valor fiscal.
