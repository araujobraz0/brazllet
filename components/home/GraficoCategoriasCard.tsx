import Ionicons from '@expo/vector-icons/Ionicons'
import { memo, useEffect, useMemo, useState, type ComponentProps } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'
import type { SaidaItem, Tema } from '../../app/types'
import { styles } from '../../src/theme/homeStyles'
import Icon from '../common/Icon'
import PressableScale from '../common/motion/PressableScale'

export type FatiaPizza = {
  categoria: string
  valor: number
  percentual: number
  cor: string
}

type GraficoCategoriasCardProps = {
  theme: Tema
  dadosPizza: FatiaPizza[]
  /** Saidas do mes, para abrir o que ha dentro de cada categoria. */
  saidas: SaidaItem[]
  formatarValorVisivel: (valor: number) => string
  formatarDia: (dia?: number) => string
}

type IoniconName = ComponentProps<typeof Ionicons>['name']

/**
 * Icone de cada categoria, escolhido pelo nome.
 *
 * As categorias sao livres (a pessoa cria as dela), entao nao ha lista fixa:
 * o nome e comparado com palavras-chave, sem acento e sem maiusculas. O que
 * nao casar com nada fica com a etiqueta.
 */
const ICONES: [string[], IoniconName][] = [
  [['mercado', 'supermercado', 'feira', 'hortifruti', 'sacolao'], 'cart'],
  [['cafe', 'cafeteria'], 'cafe'],
  [['comida', 'restaurante', 'lanche', 'ifood', 'delivery', 'padaria', 'refeicao', 'almoco', 'jantar', 'bar'], 'restaurant'],
  [['uber', '99', 'taxi', 'carro', 'combustivel', 'gasolina', 'posto', 'estacionamento', 'pedagio'], 'car'],
  [['transporte', 'onibus', 'metro', 'passagem', 'bilhete'], 'bus'],
  [['saude', 'farmacia', 'remedio', 'medic', 'hospital', 'dentista', 'consulta', 'exame'], 'medkit'],
  [['jogo', 'game', 'playstation', 'xbox', 'steam'], 'game-controller'],
  [['lazer', 'cinema', 'streaming', 'netflix', 'spotify', 'show', 'festa', 'diversao'], 'film'],
  [['casa', 'moradia', 'aluguel', 'condominio', 'reforma', 'mobilia', 'iptu'], 'home'],
  [['luz', 'energia', 'agua', 'gas', 'conta de'], 'flash'],
  [['internet', 'telefone', 'celular', 'plano', 'tim', 'claro', 'vivo'], 'wifi'],
  [['educacao', 'curso', 'escola', 'faculdade', 'livro', 'estudo', 'mensalidade'], 'school'],
  [['roupa', 'vestuario', 'calcado', 'moda', 'sapato', 'tenis'], 'shirt'],
  [['viagem', 'passeio', 'hotel', 'passagem aerea', 'ferias'], 'airplane'],
  [['pet', 'animal', 'racao', 'veterin'], 'paw'],
  [['assinatura', 'mensal'], 'repeat'],
  [['academia', 'esporte', 'fitness', 'treino'], 'barbell'],
  [['presente', 'doacao'], 'gift'],
  [['beleza', 'cabelo', 'salao', 'barbearia', 'estetica', 'unha'], 'cut'],
  [['investimento', 'poupanca', 'reserva', 'cofrinho'], 'trending-up'],
  [['imposto', 'taxa', 'tarifa', 'juros', 'banco', 'multa'], 'receipt'],
  [['trabalho', 'negocio', 'empresa', 'profissional'], 'briefcase'],
  [['cartao', 'fatura'], 'card'],
  [['extra', 'outros', 'diversos', 'variados'], 'ellipsis-horizontal'],
]

export function iconeDaCategoria(categoria: string): IoniconName {
  const alvo = String(categoria || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  for (const [palavras, icone] of ICONES) {
    if (palavras.some((palavra) => alvo.includes(palavra))) return icone
  }
  return 'pricetag'
}

// O anel: 244px, traco de 26px, raio medio de 88px.
const TAMANHO = 244
const CENTRO = TAMANHO / 2
const LARGURA = 26
const RAIO = 88
const CIRCUNFERENCIA = 2 * Math.PI * RAIO
/** Vao entre uma fatia e a seguinte. */
const FOLGA = 5
/** Fatias menores que isto nao ganham icone no anel (so na lista). */
const MINIMO_PARA_ICONE = 0.045

/**
 * Progresso 0 -> 1 que roda uma vez ao montar e de novo quando as categorias
 * mudam. Feito com requestAnimationFrame para funcionar igual na web e no
 * aparelho: o anel se desenha de verdade, nao so aparece.
 */
function useProgresso(assinatura: string) {
  const [progresso, setProgresso] = useState(0)

  useEffect(() => {
    let quadro = 0
    const inicio = Date.now()
    const duracao = 900

    const passo = () => {
      const t = Math.min(1, (Date.now() - inicio) / duracao)
      setProgresso(1 - Math.pow(1 - t, 3))
      if (t < 1) quadro = requestAnimationFrame(passo)
    }

    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
  }, [assinatura])

  return progresso
}

/**
 * Saidas por categoria, num anel com um icone em cada fatia.
 *
 * Tocar numa fatia (ou numa linha da lista) destaca a categoria: as outras
 * esmaecem e o centro passa a mostrar so ela. A lista abaixo abre o que ha
 * dentro de cada categoria, como antes.
 */
function GraficoCategoriasCard({
  theme,
  dadosPizza,
  saidas,
  formatarValorVisivel,
  formatarDia,
}: GraficoCategoriasCardProps) {
  const total = dadosPizza.reduce((acc, item) => acc + item.valor, 0)
  const maiorValor = dadosPizza.reduce((acc, item) => Math.max(acc, item.valor), 0)

  const [categoriaAberta, setCategoriaAberta] = useState<string | null>(null)
  const [selecionada, setSelecionada] = useState<string | null>(null)

  // Mudou o mes e a categoria destacada nao existe mais: volta ao total.
  useEffect(() => {
    if (selecionada && !dadosPizza.some((item) => item.categoria === selecionada)) {
      setSelecionada(null)
      setCategoriaAberta(null)
    }
  }, [dadosPizza, selecionada])

  const progresso = useProgresso(dadosPizza.map((item) => item.categoria).join('|'))

  const fatias = useMemo(() => {
    let acumulado = 0
    return dadosPizza.map((item) => {
      const fracao = total > 0 ? item.valor / total : 0
      const comprimento = fracao * CIRCUNFERENCIA
      const inicio = acumulado
      acumulado += comprimento

      const visivel = comprimento - FOLGA - LARGURA
      const ponto = visivel < 1
      const dash = ponto ? 0.01 : visivel
      // A ponta arredondada sobra LARGURA/2 para cada lado do traco.
      const inicioDoTraco = ponto ? inicio + comprimento / 2 : inicio + FOLGA / 2 + LARGURA / 2
      const anguloMeio = ((inicio + comprimento / 2) / CIRCUNFERENCIA) * 2 * Math.PI

      return {
        ...item,
        fracao,
        ponto,
        dash,
        rotacao: (inicioDoTraco / CIRCUNFERENCIA) * 360 - 90,
        iconeX: CENTRO + RAIO * Math.sin(anguloMeio),
        iconeY: CENTRO - RAIO * Math.cos(anguloMeio),
      }
    })
  }, [dadosPizza, total])

  const alternar = (categoria: string) => {
    const mesma = selecionada === categoria
    setSelecionada(mesma ? null : categoria)
    setCategoriaAberta(mesma ? null : categoria)
  }

  const destaque = fatias.find((fatia) => fatia.categoria === selecionada) || null

  return (
    <View style={[styles.chartCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.chartTitle, { color: theme.text }]}>Saídas por categoria</Text>

      {dadosPizza.length === 0 ? (
        <View style={[styles.emptyChart, { backgroundColor: theme.cardSoft }]}>
          <Text style={[styles.emptyChartText, { color: theme.muted }]}>
            Nenhuma saída categorizada ainda.
          </Text>
        </View>
      ) : (
        <>
          <View style={local.anelBloco}>
            <View style={{ width: TAMANHO, height: TAMANHO }}>
              <Svg width={TAMANHO} height={TAMANHO} viewBox={`0 0 ${TAMANHO} ${TAMANHO}`}>
                {/* Trilho: o anel inteiro, bem discreto, por baixo das fatias. */}
                <Circle
                  cx={CENTRO}
                  cy={CENTRO}
                  r={RAIO}
                  stroke={theme.backgroundSoft}
                  strokeWidth={LARGURA}
                  fill="none"
                />

                {fatias.length === 1 ? (
                  <Circle
                    cx={CENTRO}
                    cy={CENTRO}
                    r={RAIO}
                    stroke={fatias[0].cor}
                    strokeWidth={LARGURA}
                    strokeLinecap="round"
                    strokeDasharray={`${CIRCUNFERENCIA * progresso} ${CIRCUNFERENCIA}`}
                    rotation={-90}
                    origin={`${CENTRO}, ${CENTRO}`}
                    fill="none"
                  />
                ) : (
                  fatias.map((fatia) => {
                    const apagada = selecionada !== null && selecionada !== fatia.categoria
                    return (
                      <Circle
                        key={fatia.categoria}
                        cx={CENTRO}
                        cy={CENTRO}
                        r={RAIO}
                        stroke={fatia.cor}
                        strokeWidth={LARGURA}
                        strokeLinecap="round"
                        strokeDasharray={`${fatia.ponto ? fatia.dash : fatia.dash * progresso} ${CIRCUNFERENCIA}`}
                        rotation={fatia.rotacao}
                        origin={`${CENTRO}, ${CENTRO}`}
                        fill="none"
                        opacity={(apagada ? 0.25 : 1) * (fatia.ponto ? progresso : 1)}
                      />
                    )
                  })
                )}
              </Svg>

              {/* Um icone por fatia, no meio dela. */}
              {fatias.map((fatia, indice) => {
                if (fatias.length > 1 && fatia.fracao < MINIMO_PARA_ICONE) return null
                const apagada = selecionada !== null && selecionada !== fatia.categoria
                const x = fatias.length === 1 ? CENTRO : fatia.iconeX
                const y = fatias.length === 1 ? CENTRO - RAIO : fatia.iconeY

                return (
                  <Animated.View
                    key={`icone-${fatia.categoria}`}
                    entering={ZoomIn.delay(520 + indice * 70).springify().damping(14)}
                    style={[local.iconePos, { left: x - 17, top: y - 17, opacity: apagada ? 0.3 : 1 }]}
                  >
                    <PressableScale
                      onPress={() => alternar(fatia.categoria)}
                      scaleTo={0.88}
                      accessibilityRole="button"
                      accessibilityLabel={`Destacar ${fatia.categoria}`}
                      style={[
                        local.icone,
                        { backgroundColor: fatia.cor, borderColor: theme.card },
                      ]}
                    >
                      <Ionicons name={iconeDaCategoria(fatia.categoria)} size={16} color="#FFFFFF" />
                    </PressableScale>
                  </Animated.View>
                )
              })}

              <View style={local.centro} pointerEvents="none">
                {destaque ? (
                  <Animated.View key={destaque.categoria} entering={FadeIn.duration(180)} style={local.centroConteudo}>
                    <Text style={[local.centroRotulo, { color: destaque.cor }]} numberOfLines={1}>
                      {destaque.categoria}
                    </Text>
                    <Text
                      style={[local.centroValor, { color: theme.text }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.6}
                    >
                      {formatarValorVisivel(destaque.valor)}
                    </Text>
                    <Text style={[local.centroPercentual, { color: theme.muted }]}>
                      {destaque.percentual.toFixed(0)}% das saídas
                    </Text>
                  </Animated.View>
                ) : (
                  <View style={local.centroConteudo}>
                    <Text style={[local.centroRotulo, { color: theme.muted }]}>Total</Text>
                    <Text
                      style={[local.centroValor, { color: theme.text }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.6}
                    >
                      {formatarValorVisivel(total)}
                    </Text>
                    <Text style={[local.centroPercentual, { color: theme.faint }]}>
                      {dadosPizza.length} {dadosPizza.length === 1 ? 'categoria' : 'categorias'}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={local.lista}>
            {fatias.map((item) => {
              const proporcao = maiorValor > 0 ? item.valor / maiorValor : 0
              const aberta = categoriaAberta === item.categoria
              const dentro = aberta
                ? saidas
                    .filter((saida) => saida.categoria === item.categoria)
                    .sort((a, b) => Number(b.valor || 0) - Number(a.valor || 0))
                : []

              return (
                <View key={item.categoria} style={local.item}>
                  <PressableScale
                    onPress={() => alternar(item.categoria)}
                    scaleTo={0.985}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: aberta }}
                    accessibilityLabel={`${aberta ? 'Fechar' : 'Abrir'} os gastos de ${item.categoria}`}
                    style={local.itemTopo}
                  >
                    <View style={[local.itemIcone, { backgroundColor: item.cor }]}>
                      <Ionicons name={iconeDaCategoria(item.categoria)} size={16} color="#FFFFFF" />
                    </View>
                    {/* Sem numberOfLines: nome de categoria nunca e cortado */}
                    <Text style={[local.nome, { color: theme.text }]}>{item.categoria}</Text>
                    <Text style={[local.valor, { color: theme.text }]} numberOfLines={1}>
                      {formatarValorVisivel(item.valor)}
                    </Text>
                    <View style={[local.seta, { backgroundColor: aberta ? item.cor : theme.cardSoft }]}>
                      <Icon
                        name={aberta ? 'seta_cima' : 'seta_baixo'}
                        size={12}
                        color={aberta ? theme.textInverse : theme.muted}
                      />
                    </View>
                  </PressableScale>

                  <View style={local.barraLinha}>
                    <View style={[local.trilha, { backgroundColor: theme.backgroundSoft }]}>
                      <View
                        style={[
                          local.preenchimento,
                          {
                            width: `${Math.max(3, proporcao * 100 * progresso)}%`,
                            backgroundColor: item.cor,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[local.percentual, { color: theme.muted }]}>
                      {item.percentual.toFixed(0)}%
                    </Text>
                  </View>

                  {aberta ? (
                    <Animated.View
                      entering={FadeIn.duration(200)}
                      style={[local.dentro, { borderLeftColor: item.cor }]}
                    >
                      {dentro.length === 0 ? (
                        <Text style={[local.dentroVazio, { color: theme.faint }]}>
                          Nada lançado nesta categoria.
                        </Text>
                      ) : (
                        dentro.map((saida) => (
                          <View key={saida.id} style={local.dentroLinha}>
                            <View style={local.dentroTextos}>
                              <Text style={[local.dentroNome, { color: theme.text }]} numberOfLines={1}>
                                {saida.nome}
                              </Text>
                              <Text style={[local.dentroDia, { color: theme.faint }]} numberOfLines={1}>
                                {formatarDia(saida.dia)}
                              </Text>
                            </View>
                            <Text style={[local.dentroValor, { color: theme.text }]} numberOfLines={1}>
                              {formatarValorVisivel(saida.valor)}
                            </Text>
                          </View>
                        ))
                      )}
                    </Animated.View>
                  ) : null}
                </View>
              )
            })}
          </View>
        </>
      )}
    </View>
  )
}

const local = StyleSheet.create({
  anelBloco: { alignItems: 'center', marginBottom: 8 },
  iconePos: { position: 'absolute', width: 34, height: 34 },
  icone: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centro: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centroConteudo: { alignItems: 'center', maxWidth: 112 },
  centroRotulo: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  centroValor: { fontSize: 22, fontWeight: '700', letterSpacing: -0.8, maxWidth: 112 },
  centroPercentual: { fontSize: 11, fontWeight: '600', marginTop: 4 },

  lista: { marginTop: 8, gap: 14 },
  item: {},
  itemTopo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  itemIcone: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nome: { flex: 1, fontSize: 14, fontWeight: '600', letterSpacing: -0.1 },
  valor: { fontSize: 14, fontWeight: '700', letterSpacing: -0.3, flexShrink: 0 },
  seta: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  barraLinha: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 42 },
  trilha: { flex: 1, height: 7, borderRadius: 4, overflow: 'hidden' },
  preenchimento: { height: 7, borderRadius: 4 },
  percentual: { width: 34, fontSize: 11, fontWeight: '600', textAlign: 'right' },

  dentro: { marginTop: 10, marginLeft: 42, paddingLeft: 12, borderLeftWidth: 3, gap: 8 },
  dentroVazio: { fontSize: 12, fontWeight: '600' },
  dentroLinha: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dentroTextos: { flex: 1, minWidth: 0 },
  dentroNome: { fontSize: 13, fontWeight: '600' },
  dentroDia: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  dentroValor: { fontSize: 13, fontWeight: '700', flexShrink: 0 },
})

export default memo(GraficoCategoriasCard)
