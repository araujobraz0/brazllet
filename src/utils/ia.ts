// Fala com a IA do Brazllet.
//
// Nada aqui conhece a chave da OpenAI: o app chama a função `ia-gastos` do
// Supabase, que confere o login e o Premium e só então fala com a OpenAI.
//
// O que sai do aparelho é só o necessario para cada pedido: a frase dita, as
// perguntas do chat com um resumo dos gastos, ou a lista de nomes a organizar.

import type { AppData } from '../../app/types'
import { supabase } from '../lib/supabase'
import { competenciaToNumber } from './competency'
import { meses } from './dates'
import type { ContextoFala, FalaInterpretada } from './fala'
import { fixosDoMes } from './fixos'

async function chamar<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('ia-gastos', { body: corpo })

  if (error) {
    let mensagem = 'Não consegui falar com a IA agora.'
    try {
      // Nas falhas HTTP o `context` e a propria resposta do servidor.
      const resposta = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context
      if (resposta && typeof resposta.json === 'function') {
        const detalhe = await resposta.json()
        if (detalhe?.error) mensagem = String(detalhe.error)
      }
    } catch {
      // Sem detalhe: fica a mensagem padrao.
    }
    throw new Error(mensagem)
  }

  if (data && typeof data === 'object' && 'error' in data && (data as { error?: string }).error) {
    throw new Error(String((data as { error?: string }).error))
  }

  return data as T
}

// ---------------------------------------------------------------------------
// Lancar falando
// ---------------------------------------------------------------------------

/**
 * Pede para a IA entender uma frase que o interpretador local nao entendeu.
 *
 * Devolve o mesmo formato do interpretador local, entao o resto do fluxo —
 * perguntar categoria, mostrar na lista, gravar — nao muda.
 */
export async function interpretarComIA(
  frase: string,
  contexto: ContextoFala
): Promise<FalaInterpretada[]> {
  const agora = new Date()

  const resposta = await chamar<{ itens?: Partial<FalaInterpretada>[] }>({
    modo: 'voz',
    frase,
    categorias: contexto.categorias,
    cartoes: contexto.cartoes || [],
    // So os mais recentes: a lista inteira de nomes nao cabe num pedido barato.
    conhecidos: (contexto.conhecidos || []).slice(-80),
    hoje: { dia: agora.getDate(), mes: meses[agora.getMonth()], ano: agora.getFullYear() },
  })

  return (resposta.itens || []).flatMap((item) => {
    const valor = Number(item.valor)
    if (!item.nome || !Number.isFinite(valor) || valor <= 0) return []

    return [
      {
        tipo: item.tipo === 'entrada' ? 'entrada' : 'saida',
        nome: String(item.nome),
        valor,
        categoria: item.categoria && contexto.categorias.includes(item.categoria) ? item.categoria : null,
        dia: typeof item.dia === 'number' ? item.dia : null,
        mes: item.mes && meses.includes(item.mes) ? item.mes : null,
        ano: typeof item.ano === 'number' ? item.ano : null,
        destino: item.destino || 'variavel',
        cartao: item.cartao || null,
        parcelas: typeof item.parcelas === 'number' ? item.parcelas : null,
        valorDeMemoria: false,
        referencia: item.referencia || null,
        transcricao: frase,
      } satisfies FalaInterpretada,
    ]
  })
}

// ---------------------------------------------------------------------------
// Conversa
// ---------------------------------------------------------------------------

export type MensagemChat = { papel: 'user' | 'assistant'; texto: string }

const arredondar = (valor: number) => Math.round(Number(valor || 0) * 100) / 100

/**
 * Resume as financas para a IA responder sem receber o app inteiro.
 *
 * Vai o mes aberto em detalhe (lancamentos, fixos, cartoes) e os tres meses
 * anteriores so em totais — o bastante para comparar, sem pesar.
 */
export function montarResumoFinanceiro(appData: AppData, chaveAtual: string): string {
  const banco = appData.bancoDeDados || {}
  const global = appData.global
  const alvo = competenciaToNumber(chaveAtual)

  const anteriores = Object.keys(banco)
    .filter((chave) => {
      const n = competenciaToNumber(chave)
      return n > 0 && n < alvo
    })
    .sort((a, b) => competenciaToNumber(b) - competenciaToNumber(a))
    .slice(0, 3)

  const totaisDoMes = (chave: string) => {
    const mes = banco[chave]
    const porCategoria: Record<string, number> = {}
    let totalSaidas = 0
    ;(mes?.saidas || []).forEach((saida) => {
      const categoria = saida.categoria || 'Sem categoria'
      porCategoria[categoria] = arredondar((porCategoria[categoria] || 0) + saida.valor)
      totalSaidas += saida.valor
    })
    const fixos = fixosDoMes(global.fixosRecorrentes || [], mes?.fixoPagos, chave)

    return {
      competencia: chave,
      salario: arredondar(mes?.salario || 0),
      totalEntradas: arredondar((mes?.entradas || []).reduce((s, e) => s + e.valor, 0)),
      totalSaidasVariaveis: arredondar(totalSaidas),
      saidasPorCategoria: porCategoria,
      totalFixos: arredondar(fixos.reduce((s, f) => s + f.valor, 0)),
    }
  }

  const mesAtual = banco[chaveAtual]
  const fixosAtuais = fixosDoMes(global.fixosRecorrentes || [], mesAtual?.fixoPagos, chaveAtual)

  const cartoes = (global.cards || []).map((card) => {
    const parcelasDoMes = (card.parcelas || []).filter((p) => p.competencia === chaveAtual)
    const assinaturas = fixosDoMes(card.assinaturas || [], undefined, chaveAtual)
    return {
      nome: card.nome,
      limite: card.limite || null,
      parcelasDoMes: parcelasDoMes.map((p) => ({
        descricao: p.descricao,
        valor: arredondar(p.valorParcela),
        parcela: `${p.parcelaAtual}/${p.totalParcelas}`,
      })),
      assinaturas: assinaturas.map((a) => ({ nome: a.nome, valor: arredondar(a.valor) })),
      faturaDoMes: arredondar(
        parcelasDoMes.reduce((s, p) => s + p.valorParcela, 0) +
          assinaturas.reduce((s, a) => s + a.valor, 0)
      ),
    }
  })

  const resumo = {
    hoje: new Date().toISOString().slice(0, 10),
    mesAberto: {
      ...totaisDoMes(chaveAtual),
      entradas: (mesAtual?.entradas || []).slice(-40).map((e) => ({ nome: e.nome, valor: arredondar(e.valor), dia: e.dia })),
      saidasVariaveis: (mesAtual?.saidas || []).slice(-80).map((s) => ({
        nome: s.nome,
        valor: arredondar(s.valor),
        categoria: s.categoria,
        dia: s.dia,
      })),
      gastosFixos: fixosAtuais.map((f) => ({ nome: f.nome, valor: arredondar(f.valor), pago: f.pago })),
    },
    cartoes,
    limitesPorCategoria: global.limitesCategorias || {},
    mesesAnteriores: anteriores.map(totaisDoMes),
    comprasDesejadas: (global.shoppingWishes || [])
      .filter((w) => !w.comprado)
      .slice(0, 15)
      .map((w) => ({ nome: w.nome, preco: arredondar(w.precoAtual) })),
  }

  return JSON.stringify(resumo)
}

export async function conversarComIA(mensagens: MensagemChat[], resumo: string): Promise<string> {
  const resposta = await chamar<{ resposta?: string }>({ modo: 'chat', mensagens, resumo })
  return String(resposta.resposta || '').trim() || 'Não consegui responder agora.'
}

// ---------------------------------------------------------------------------
// Organizar nomes e categorias
// ---------------------------------------------------------------------------

export type NomeParaOrganizar = {
  nome: string
  tipo: 'entrada' | 'saida'
  vezes: number
  total: number
  categorias: string[]
}

export type GrupoSugerido = {
  nome_sugerido: string
  variantes: string[]
  motivo: string
  categoria_sugerida: string | null
  tipo: 'entrada' | 'saida'
}

/** Todos os nomes que aparecem nos lancamentos, com quantas vezes e quanto. */
export function coletarNomes(appData: AppData): NomeParaOrganizar[] {
  const mapa = new Map<string, NomeParaOrganizar & { categoriasSet: Set<string> }>()

  const somar = (tipo: 'entrada' | 'saida', nome: string, valor: number, categoria?: string) => {
    const limpo = String(nome || '').trim()
    if (!limpo) return
    const chave = `${tipo}|${limpo}`
    const atual = mapa.get(chave) || { nome: limpo, tipo, vezes: 0, total: 0, categorias: [], categoriasSet: new Set<string>() }
    atual.vezes += 1
    atual.total += Number(valor || 0)
    if (categoria) atual.categoriasSet.add(categoria)
    mapa.set(chave, atual)
  }

  Object.values(appData.bancoDeDados || {}).forEach((mes) => {
    ;(mes.saidas || []).forEach((s) => somar('saida', s.nome, s.valor, s.categoria))
    ;(mes.entradas || []).forEach((e) => somar('entrada', e.nome, e.valor))
  })

  return [...mapa.values()]
    .map(({ categoriasSet, ...resto }) => ({ ...resto, total: arredondar(resto.total), categorias: [...categoriasSet] }))
    .sort((a, b) => b.vezes - a.vezes || b.total - a.total)
}

export async function sugerirOrganizacao(
  nomes: NomeParaOrganizar[],
  categorias: string[]
): Promise<GrupoSugerido[]> {
  const resposta = await chamar<{ grupos?: GrupoSugerido[] }>({
    modo: 'organizar',
    nomes: nomes.slice(0, 300),
    categorias,
  })
  return resposta.grupos || []
}

/**
 * Aplica um grupo aceito: renomeia os lancamentos e, se houver, troca a
 * categoria das saidas. Devolve o AppData novo; nao mexe no que nao casar.
 */
export function aplicarGrupo(appData: AppData, grupo: GrupoSugerido): AppData {
  const variantes = new Set(grupo.variantes)
  const novoNome = grupo.nome_sugerido

  const bancoDeDados = Object.fromEntries(
    Object.entries(appData.bancoDeDados || {}).map(([chave, mes]) => {
      if (grupo.tipo === 'saida') {
        let mudou = false
        const saidas = (mes.saidas || []).map((saida) => {
          if (!variantes.has(String(saida.nome || '').trim())) return saida
          mudou = true
          return { ...saida, nome: novoNome, categoria: grupo.categoria_sugerida || saida.categoria }
        })

        // A categoria sugerida precisa existir na lista daquele mes, senao o
        // lancamento ficaria numa categoria que o mes nao mostra.
        const categoria = grupo.categoria_sugerida
        const lista = mes.categoriasSaidas || []
        const categoriasSaidas =
          mudou && categoria && !lista.includes(categoria) ? [...lista, categoria] : lista

        return [chave, { ...mes, saidas, categoriasSaidas }]
      }

      const entradas = (mes.entradas || []).map((entrada) =>
        variantes.has(String(entrada.nome || '').trim()) ? { ...entrada, nome: novoNome } : entrada
      )
      return [chave, { ...mes, entradas }]
    })
  )

  return { ...appData, bancoDeDados }
}
