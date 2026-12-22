// Calendario de calor dos gastos.
//
// Cada dia do mes ganha uma cor: amarelo-claro nos dias de gasto pequeno,
// passando por laranja ate o vermelho-escuro no dia mais pesado. Dia sem gasto
// fica neutro. Os chips em cima filtram por categoria, e tocar num dia mostra
// o que foi gasto nele.
//
// So entram as saidas variaveis, que tem o dia em que aconteceram. Parcelas do
// cartao e gastos fixos ficam de fora de proposito: o dia deles e o da compra
// ou do vencimento, nao um gasto do dia.

import { memo, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import type { SaidaItem, Tema } from '../../app/types'
import { getDiasNoMes, meses } from '../../src/utils/dates'
import { styles as homeStyles } from '../../src/theme/homeStyles'
import PressableScale from '../common/motion/PressableScale'

type Props = {
  theme: Tema
  /** Competencia aberta, ex.: "2026-Dezembro". */
  chaveAtual: string
  saidas: SaidaItem[]
  ocultarValores: boolean
  formatarValorVisivel: (valor: number) => string
}

/** Do gasto pequeno ao pesado: amarelo -> laranja -> vermelho -> bordo. */
const RAMPA: [number, [number, number, number]][] = [
  [0, [255, 232, 163]],
  [0.35, [255, 183, 77]],
  [0.7, [240, 98, 50]],
  [1, [176, 24, 36]],
]

function corDaRampa(t: number) {
  const x = Math.min(1, Math.max(0, t))
  for (let i = 1; i < RAMPA.length; i += 1) {
    const [fim, corFim] = RAMPA[i]
    const [inicio, corInicio] = RAMPA[i - 1]
    if (x <= fim) {
      const k = (x - inicio) / (fim - inicio || 1)
      const mistura = corInicio.map((c, idx) => Math.round(c + (corFim[idx] - c) * k))
      return `rgb(${mistura[0]}, ${mistura[1]}, ${mistura[2]})`
    }
  }
  const ultima = RAMPA[RAMPA.length - 1][1]
  return `rgb(${ultima[0]}, ${ultima[1]}, ${ultima[2]})`
}

/** 1250 -> "1,3k"; 85 -> "85". Cabe na celula sem quebrar. */
function compacto(valor: number) {
  if (valor >= 1000) {
    const k = valor / 1000
    return `${k.toFixed(k >= 10 ? 0 : 1).replace('.', ',')}k`
  }
  return String(Math.round(valor))
}

const DIAS_SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function CalendarioCalor({ theme, chaveAtual, saidas, ocultarValores, formatarValorVisivel }: Props) {
  const [filtro, setFiltro] = useState('Todas')
  const [diaAberto, setDiaAberto] = useState<number | null>(null)

  const [anoTexto, mesNome] = chaveAtual.split('-')
  const ano = Number(anoTexto) || new Date().getFullYear()
  const mesIndice = Math.max(0, meses.indexOf(mesNome))
  const diasNoMes = getDiasNoMes(ano, mesIndice + 1)
  const primeiroDiaSemana = new Date(ano, mesIndice, 1).getDay()

  const hoje = new Date()
  const diaDeHoje = hoje.getFullYear() === ano && hoje.getMonth() === mesIndice ? hoje.getDate() : null

  // Categorias que de fato tiveram gasto no mes, da maior para a menor.
  const categoriasComGasto = useMemo(() => {
    const soma: Record<string, number> = {}
    saidas.forEach((saida) => {
      if (!saida.dia) return
      const categoria = saida.categoria || 'Sem categoria'
      soma[categoria] = (soma[categoria] || 0) + Number(saida.valor || 0)
    })
    return Object.entries(soma)
      .sort((a, b) => b[1] - a[1])
      .map(([categoria]) => categoria)
  }, [saidas])

  // O mes mudou e a categoria escolhida nao existe nele: volta para todas.
  const filtroEfetivo = filtro === 'Todas' || categoriasComGasto.includes(filtro) ? filtro : 'Todas'

  const { porDia, maximo, total, diaMaisPesado } = useMemo(() => {
    const mapa: Record<number, { total: number; itens: SaidaItem[] }> = {}
    let soma = 0

    saidas.forEach((saida) => {
      const dia = Number(saida.dia || 0)
      if (!dia || dia > diasNoMes) return
      if (filtroEfetivo !== 'Todas' && (saida.categoria || 'Sem categoria') !== filtroEfetivo) return

      const valor = Number(saida.valor || 0)
      mapa[dia] = mapa[dia] || { total: 0, itens: [] }
      mapa[dia].total += valor
      mapa[dia].itens.push(saida)
      soma += valor
    })

    let maior = 0
    let diaMaior: number | null = null
    Object.entries(mapa).forEach(([dia, info]) => {
      if (info.total > maior) {
        maior = info.total
        diaMaior = Number(dia)
      }
    })

    return { porDia: mapa, maximo: maior, total: soma, diaMaisPesado: diaMaior as number | null }
  }, [saidas, filtroEfetivo, diasNoMes])

  // Linhas de 7 dias, com vazios antes do dia 1 e depois do ultimo.
  const semanas = useMemo(() => {
    const celulas: (number | null)[] = [
      ...Array.from({ length: primeiroDiaSemana }, () => null),
      ...Array.from({ length: diasNoMes }, (_, i) => i + 1),
    ]
    while (celulas.length % 7 !== 0) celulas.push(null)
    const linhas: (number | null)[][] = []
    for (let i = 0; i < celulas.length; i += 7) linhas.push(celulas.slice(i, i + 7))
    return linhas
  }, [primeiroDiaSemana, diasNoMes])

  const aberto = diaAberto ? porDia[diaAberto] : undefined
  const temGasto = maximo > 0

  return (
    <View style={[homeStyles.chartCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={local.cabecalho}>
        <View style={local.cabecalhoTexto}>
          <Text style={[local.titulo, { color: theme.text }]}>Calendário de gastos</Text>
          <Text style={[local.subtitulo, { color: theme.muted }]} numberOfLines={1}>
            {filtroEfetivo === 'Todas' ? 'Todas as categorias' : filtroEfetivo}
            {temGasto ? ` · ${formatarValorVisivel(total)}` : ''}
          </Text>
        </View>
      </View>

      {categoriasComGasto.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={local.chips}
          style={local.chipsRolagem}
        >
          {['Todas', ...categoriasComGasto].map((categoria) => {
            const ativo = categoria === filtroEfetivo
            return (
              <PressableScale
                key={categoria}
                onPress={() => {
                  setFiltro(categoria)
                  setDiaAberto(null)
                }}
                scaleTo={0.94}
                accessibilityRole="button"
                accessibilityState={{ selected: ativo }}
                style={[
                  local.chip,
                  {
                    backgroundColor: ativo ? theme.primary : theme.cardSoft,
                    borderColor: ativo ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text style={[local.chipTexto, { color: ativo ? theme.textInverse : theme.text }]}>
                  {categoria}
                </Text>
              </PressableScale>
            )
          })}
        </ScrollView>
      ) : null}

      <View style={local.semanaTitulos}>
        {DIAS_SEMANA.map((letra, indice) => (
          <Text key={`${letra}-${indice}`} style={[local.semanaLetra, { color: theme.faint }]}>
            {letra}
          </Text>
        ))}
      </View>

      {semanas.map((semana, linha) => (
        <View key={`semana-${linha}`} style={local.semana}>
          {semana.map((dia, coluna) => {
            if (!dia) return <View key={`vazio-${linha}-${coluna}`} style={local.celulaVazia} />

            const info = porDia[dia]
            // Raiz quadrada: sem ela um unico dia caro deixa todos os outros
            // no mesmo amarelo apagado.
            const intensidade = info && maximo > 0 ? Math.sqrt(info.total / maximo) : 0
            const fundo = info ? corDaRampa(intensidade) : theme.cardSoft
            const texto = info ? (intensidade >= 0.5 ? '#FFFFFF' : '#3A2503') : theme.muted
            const selecionado = diaAberto === dia

            return (
              <PressableScale
                key={`dia-${dia}`}
                onPress={() => setDiaAberto(selecionado ? null : dia)}
                scaleTo={0.9}
                accessibilityRole="button"
                accessibilityLabel={
                  info ? `Dia ${dia}, ${formatarValorVisivel(info.total)}` : `Dia ${dia}, sem gastos`
                }
                style={[
                  local.celula,
                  {
                    backgroundColor: fundo,
                    borderColor: selecionado
                      ? theme.text
                      : diaDeHoje === dia
                        ? theme.accent
                        : info
                          ? 'transparent'
                          : theme.border,
                    borderWidth: selecionado || diaDeHoje === dia ? 2 : 1,
                  },
                ]}
              >
                <Text style={[local.dia, { color: texto }]}>{dia}</Text>
                {info && !ocultarValores ? (
                  <Text style={[local.diaValor, { color: texto }]} numberOfLines={1}>
                    {compacto(info.total)}
                  </Text>
                ) : null}
              </PressableScale>
            )
          })}
        </View>
      ))}

      {/* Legenda: a mesma rampa das celulas, do menor ao maior dia. */}
      <View style={local.legenda}>
        <Text style={[local.legendaTexto, { color: theme.muted }]}>Menos</Text>
        <View style={local.legendaBarra}>
          <Svg width="100%" height={8}>
            <Defs>
              <LinearGradient id="rampaCalor" x1="0" y1="0" x2="1" y2="0">
                {RAMPA.map(([posicao, cor]) => (
                  <Stop
                    key={posicao}
                    offset={posicao}
                    stopColor={`rgb(${cor[0]}, ${cor[1]}, ${cor[2]})`}
                  />
                ))}
              </LinearGradient>
            </Defs>
            <Rect width="100%" height={8} rx={4} fill="url(#rampaCalor)" />
          </Svg>
        </View>
        <Text style={[local.legendaTexto, { color: theme.muted }]}>Mais</Text>
      </View>

      {!temGasto ? (
        <Text style={[local.vazio, { color: theme.faint }]}>
          Nenhum gasto com dia marcado neste mês{filtroEfetivo === 'Todas' ? '' : ` em ${filtroEfetivo}`}.
        </Text>
      ) : null}

      {temGasto && !aberto && diaMaisPesado ? (
        <Text style={[local.destaque, { color: theme.muted }]}>
          Dia mais pesado: <Text style={{ color: theme.text, fontWeight: '800' }}>dia {diaMaisPesado}</Text>
          {' · '}
          {formatarValorVisivel(maximo)}. Toque num dia para ver os gastos.
        </Text>
      ) : null}

      {aberto && diaAberto ? (
        <Animated.View
          key={`${diaAberto}-${filtroEfetivo}`}
          entering={FadeIn.duration(200)}
          style={[local.painelDia, { backgroundColor: theme.cardSoft, borderColor: theme.border }]}
        >
          <View style={local.painelTopo}>
            <Text style={[local.painelTitulo, { color: theme.text }]}>
              Dia {diaAberto} de {mesNome}
            </Text>
            <Text style={[local.painelTotal, { color: theme.text }]}>
              {formatarValorVisivel(aberto.total)}
            </Text>
          </View>
          {[...aberto.itens]
            .sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0))
            .map((saida) => (
              <View key={saida.id} style={local.painelLinha}>
                <View style={local.painelTextos}>
                  <Text style={[local.painelNome, { color: theme.text }]} numberOfLines={1}>
                    {saida.nome}
                  </Text>
                  <Text style={[local.painelCategoria, { color: theme.faint }]} numberOfLines={1}>
                    {saida.categoria || 'Sem categoria'}
                  </Text>
                </View>
                <Text style={[local.painelValor, { color: theme.text }]}>
                  {formatarValorVisivel(saida.valor)}
                </Text>
              </View>
            ))}
        </Animated.View>
      ) : null}
    </View>
  )
}

const local = StyleSheet.create({
  cabecalho: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  cabecalhoTexto: { flex: 1, minWidth: 0 },
  titulo: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  subtitulo: { fontSize: 12, fontWeight: '600', marginTop: 3 },

  chipsRolagem: { marginHorizontal: -4, marginBottom: 14, flexGrow: 0 },
  chips: { paddingHorizontal: 4, gap: 8 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipTexto: { fontSize: 12.5, fontWeight: '700' },

  semanaTitulos: { flexDirection: 'row', marginBottom: 4 },
  semanaLetra: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  semana: { flexDirection: 'row' },
  celulaVazia: { flex: 1, margin: 2, aspectRatio: 0.92 },
  celula: {
    flex: 1,
    margin: 2,
    aspectRatio: 0.92,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dia: { fontSize: 13, fontWeight: '800' },
  diaValor: { fontSize: 9.5, fontWeight: '700', marginTop: 1, opacity: 0.9 },

  legenda: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  legendaBarra: { flex: 1, height: 8 },
  legendaTexto: { fontSize: 11, fontWeight: '700' },

  vazio: { fontSize: 12, fontWeight: '600', marginTop: 12 },
  destaque: { fontSize: 12, fontWeight: '600', lineHeight: 18, marginTop: 12 },

  painelDia: { marginTop: 14, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 },
  painelTopo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  painelTitulo: { fontSize: 14, fontWeight: '800' },
  painelTotal: { fontSize: 14, fontWeight: '800' },
  painelLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  painelTextos: { flex: 1, minWidth: 0 },
  painelNome: { fontSize: 13, fontWeight: '700' },
  painelCategoria: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  painelValor: { fontSize: 13, fontWeight: '800', flexShrink: 0 },
})

export default memo(CalendarioCalor)
