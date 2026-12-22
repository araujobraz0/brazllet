// IA do Brazllet: lançar gastos por frase, conversar sobre as finanças e
// organizar nomes e categorias.
//
// A chave da OpenAI mora aqui, nos segredos do Supabase, e nunca vai para o
// app. O app só manda texto e recebe a resposta.
//
// Segredos necessários (supabase secrets set ...):
//   OPENAI_API_KEY   obrigatório
//   OPENAI_MODEL     opcional, padrão "gpt-4o-mini"

import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const MODELO = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";

// Tetos para uma chamada nunca sair cara por engano.
const MAX_FRASE = 600;
const MAX_RESUMO = 14000;
const MAX_MENSAGENS = 12;
const MAX_TEXTO_MENSAGEM = 2000;
const MAX_NOMES = 300;

type Mensagem = { role: "system" | "user" | "assistant"; content: string };

async function chamarOpenAI(
  mensagens: Mensagem[],
  { json, maxTokens }: { json: boolean; maxTokens: number },
): Promise<string> {
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) throw new Error("OPENAI_API_KEY não configurada");

  const corpo: Record<string, unknown> = {
    model: MODELO,
    messages: mensagens,
    max_completion_tokens: maxTokens,
  };
  if (json) corpo.response_format = { type: "json_object" };

  const r = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chave}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(corpo),
  });

  if (!r.ok) {
    console.error("OpenAI respondeu", r.status, await r.text());
    throw new Error("A IA não respondeu agora. Tente de novo em instantes.");
  }

  const dados = await r.json();
  return String(dados?.choices?.[0]?.message?.content ?? "").trim();
}

function lerJson(texto: string): Record<string, unknown> {
  try {
    const limpo = texto.replace(/^```json\s*|^```\s*|```$/gm, "").trim();
    const lido = JSON.parse(limpo);
    return lido && typeof lido === "object" ? lido : {};
  } catch {
    return {};
  }
}

const texto = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max);
const listaDeTexto = (v: unknown, max = 80) =>
  Array.isArray(v) ? v.map((x) => texto(x)).filter(Boolean).slice(0, max) : [];

// ---------------------------------------------------------------------------
// Modo "voz": uma frase vira lançamentos.
// ---------------------------------------------------------------------------

async function modoVoz(corpo: Record<string, any>) {
  const frase = texto(corpo.frase, MAX_FRASE);
  if (!frase) return { itens: [] };

  const categorias = listaDeTexto(corpo.categorias, 60);
  const cartoes = listaDeTexto(corpo.cartoes, 20);
  const conhecidos = listaDeTexto(corpo.conhecidos, 80);
  const hoje = corpo.hoje ?? {};

  const sistema = `Você transforma frases ditas em português do Brasil em lançamentos financeiros.
Responda APENAS um JSON no formato:
{"itens":[{"tipo":"entrada"|"saida","nome":string,"valor":number,"categoria":string|null,"dia":number|null,"mes":string|null,"ano":number|null,"destino":"variavel"|"cartao"|"fixo"|"assinatura","cartao":string|null,"parcelas":number|null,"referencia":string|null}]}

Regras:
- Uma frase pode ter vários lançamentos ("mercado 50 e uber 20").
- "valor" é número em reais (84,50 vira 84.5). Se a frase não tem valor, não crie o item.
- "tipo": "entrada" para dinheiro que entrou (recebi, salário, ganhei); senão "saida".
- "nome": curto e limpo, com a primeira letra maiúscula ("Padaria", "Uber"). Prefira um destes nomes já usados quando for o mesmo gasto: ${JSON.stringify(conhecidos)}.
- "categoria": escolha UMA destas, exatamente como escrita, ou null se nenhuma servir: ${JSON.stringify(categorias)}. Entradas e cartão têm categoria null.
- "destino": "variavel" por padrão. "cartao" se a frase cita cartão ou parcelas ("no nubank", "em 3 vezes"). "fixo" para gasto que se repete todo mês e é fixo (aluguel, internet). "assinatura" para assinatura de cartão (Netflix, Spotify).
- "cartao": um destes nomes exatamente, ou null: ${JSON.stringify(cartoes)}.
- "parcelas": número de vezes quando dito, senão null.
- "dia", "mes", "ano": só se a frase disser ("ontem", "dia 12", "mês passado"). Hoje é dia ${texto(hoje.dia, 2)} de ${texto(hoje.mes, 20)} de ${texto(hoje.ano, 4)}. "mes" é o nome do mês em português com a inicial maiúscula (Janeiro, Fevereiro, Março...).
- "referencia": o lugar dito na frase ("padaria", "posto ipiranga"), minúsculo, ou null.
Não invente nada que a frase não diga.`;

  const saida = await chamarOpenAI(
    [
      { role: "system", content: sistema },
      { role: "user", content: frase },
    ],
    { json: true, maxTokens: 700 },
  );

  const bruto = lerJson(saida).itens;
  const itens = (Array.isArray(bruto) ? bruto : []).slice(0, 12).flatMap((item: any) => {
    const valor = Number(item?.valor);
    const nome = texto(item?.nome, 60);
    if (!nome || !Number.isFinite(valor) || valor <= 0 || valor > 10_000_000) return [];

    const destino = ["variavel", "cartao", "fixo", "assinatura"].includes(item?.destino)
      ? item.destino
      : "variavel";
    const categoria = categorias.includes(item?.categoria) ? item.categoria : null;
    const cartao = cartoes.includes(item?.cartao) ? item.cartao : null;
    const parcelas = Number.isInteger(item?.parcelas) && item.parcelas >= 1 && item.parcelas <= 48
      ? item.parcelas
      : null;
    const dia = Number.isInteger(item?.dia) && item.dia >= 1 && item.dia <= 31 ? item.dia : null;
    const ano = Number.isInteger(item?.ano) && item.ano >= 2000 && item.ano <= 2100 ? item.ano : null;

    return [{
      tipo: item?.tipo === "entrada" ? "entrada" : "saida",
      nome,
      valor: Math.round(valor * 100) / 100,
      categoria: item?.tipo === "entrada" ? null : categoria,
      dia,
      mes: texto(item?.mes, 20) || null,
      ano,
      destino,
      cartao,
      parcelas,
      referencia: texto(item?.referencia, 60).toLowerCase() || null,
    }];
  });

  return { itens };
}

// ---------------------------------------------------------------------------
// Modo "chat": perguntas sobre as finanças do usuário.
// ---------------------------------------------------------------------------

async function modoChat(corpo: Record<string, any>) {
  const resumo = texto(corpo.resumo, MAX_RESUMO);
  const historico = (Array.isArray(corpo.mensagens) ? corpo.mensagens : [])
    .slice(-MAX_MENSAGENS)
    .map((m: any) => ({
      role: m?.papel === "assistant" ? "assistant" : "user",
      content: texto(m?.texto, MAX_TEXTO_MENSAGEM),
    }))
    .filter((m: Mensagem) => m.content) as Mensagem[];

  if (!historico.length || historico[historico.length - 1].role !== "user") {
    return { resposta: "Pode perguntar o que quiser sobre os seus gastos." };
  }

  const sistema = `Você é a assistente financeira do app Brazllet. Conversa em português do Brasil, de forma curta, clara e amigável.
Responda usando SOMENTE os dados abaixo, que são as finanças da própria pessoa. Se algo não estiver nos dados, diga que não tem essa informação — nunca invente valores.
Valores em reais, no formato R$ 1.234,56. Para contas, some com cuidado e mostre o resultado.
Pode apontar gastos que estão altos, repetidos ou fora do padrão, e dar ideias práticas de economia. Não dê recomendação de investimento nem de crédito.
Você só conversa; não consegue lançar, editar nem apagar nada no app. Se a pessoa pedir isso, explique onde fazer no app.
Seja breve: no máximo uns 8 linhas, a não ser que peçam detalhes.

DADOS (JSON):
${resumo}`;

  const saida = await chamarOpenAI(
    [{ role: "system", content: sistema }, ...historico],
    { json: false, maxTokens: 700 },
  );

  return { resposta: saida || "Não consegui montar uma resposta agora." };
}

// ---------------------------------------------------------------------------
// Modo "organizar": nomes parecidos e categorias soltas.
// ---------------------------------------------------------------------------

async function modoOrganizar(corpo: Record<string, any>) {
  const categorias = listaDeTexto(corpo.categorias, 60);
  const nomes = (Array.isArray(corpo.nomes) ? corpo.nomes : [])
    .slice(0, MAX_NOMES)
    .map((n: any) => ({
      nome: texto(n?.nome, 80),
      tipo: n?.tipo === "entrada" ? "entrada" : "saida",
      vezes: Number(n?.vezes) || 0,
      total: Math.round((Number(n?.total) || 0) * 100) / 100,
      categorias: listaDeTexto(n?.categorias, 5),
    }))
    .filter((n: any) => n.nome);

  if (nomes.length < 2) return { grupos: [] };

  const sistema = `Você organiza os lançamentos de um app de finanças pessoais em português do Brasil.
Recebe uma lista de nomes de lançamentos (com quantas vezes aparecem, o total e as categorias usadas). Encontre:
1) nomes que são o MESMO gasto ou lugar escrito de jeitos diferentes (ex.: "UBER *TRIP", "Uber", "uber viagem"; "Mercado Livre" e "MERCADOLIVRE*"), para juntar sob um único nome limpo;
2) nomes sozinhos mas confusos que merecem um nome mais limpo (ex.: "PAG*JoseDaSilva" -> "José da Silva"); só proponha quando a melhora for clara;
3) a categoria correta do grupo quando ela está faltando ou está inconsistente entre os nomes.

Responda APENAS um JSON no formato:
{"grupos":[{"nome_sugerido":string,"variantes":[string],"motivo":string,"categoria_sugerida":string|null}]}

Regras:
- "variantes" deve conter nomes copiados EXATAMENTE da lista recebida. Um nome só pode estar em um grupo.
- Não junte coisas diferentes só porque são parecidas (ex.: "Uber" e "Uber Eats" são gastos diferentes; "Pão de Açúcar" e "Padaria" também).
- Não misture entradas com saídas no mesmo grupo.
- "nome_sugerido": curto, limpo, com a primeira letra maiúscula, sem códigos nem asteriscos.
- "categoria_sugerida": uma destas, exatamente como escrita, ou null quando não há o que mudar: ${JSON.stringify(categorias)}. Para entradas é sempre null.
- "motivo": uma frase curta em português explicando.
- Se não houver nada a organizar, devolva {"grupos":[]}. Prefira poucas sugestões certas a muitas duvidosas.`;

  const saida = await chamarOpenAI(
    [
      { role: "system", content: sistema },
      { role: "user", content: JSON.stringify(nomes) },
    ],
    { json: true, maxTokens: 2500 },
  );

  const existentes = new Map<string, "entrada" | "saida">(
    nomes.map((n: any) => [n.nome, n.tipo]),
  );
  const usados = new Set<string>();
  const bruto = lerJson(saida).grupos;

  const grupos = (Array.isArray(bruto) ? bruto : []).slice(0, 60).flatMap((g: any) => {
    const nomeSugerido = texto(g?.nome_sugerido, 60);
    if (!nomeSugerido) return [];

    const variantes = listaDeTexto(g?.variantes, 40).filter(
      (v) => existentes.has(v) && !usados.has(v),
    );
    if (!variantes.length) return [];

    // Entrada e saída não se misturam.
    const tipo = existentes.get(variantes[0]);
    const mesmoTipo = variantes.filter((v) => existentes.get(v) === tipo);

    const categoria = tipo === "saida" && categorias.includes(g?.categoria_sugerida)
      ? g.categoria_sugerida
      : null;

    // Um grupo de um nome só, com o mesmo nome e sem categoria nova, não muda nada.
    if (mesmoTipo.length === 1 && mesmoTipo[0] === nomeSugerido && !categoria) return [];

    mesmoTipo.forEach((v) => usados.add(v));
    return [{
      nome_sugerido: nomeSugerido,
      variantes: mesmoTipo,
      motivo: texto(g?.motivo, 160),
      categoria_sugerida: categoria,
      tipo,
    }];
  });

  return { grupos };
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return resposta({ error: "Método não permitido" }, 405);

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return resposta({ error: "Authorization header ausente" }, 401);

    const supabaseUser = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: erroUsuario } = await supabaseUser.auth.getUser();
    if (erroUsuario || !user) return resposta({ error: "Usuário não autenticado" }, 401);

    // A IA custa dinheiro a cada uso: só para quem tem o Premium ativo.
    const { data: direito } = await supabaseUser
      .from("user_entitlements")
      .select("premium_active, premium_expires_at")
      .eq("user_id", user.id)
      .maybeSingle();

    const premiumValido = !!direito?.premium_active &&
      !!direito?.premium_expires_at &&
      new Date(direito.premium_expires_at).getTime() > Date.now();

    if (!premiumValido) return resposta({ error: "A IA é um recurso do Brazllet Premium." }, 403);

    const corpo = await req.json().catch(() => ({}));

    if (corpo?.modo === "voz") return resposta(await modoVoz(corpo));
    if (corpo?.modo === "chat") return resposta(await modoChat(corpo));
    if (corpo?.modo === "organizar") return resposta(await modoOrganizar(corpo));

    return resposta({ error: "Modo inválido" }, 400);
  } catch (erro) {
    console.error("ia-gastos falhou", erro);
    const mensagem = erro instanceof Error && erro.message.startsWith("A IA")
      ? erro.message
      : "Não consegui falar com a IA agora.";
    return resposta({ error: mensagem }, 500);
  }
});
