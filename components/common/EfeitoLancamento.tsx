// O efeito de tela cheia ao lancar um gasto ou uma entrada.
//
// Um clarao colorido percorre a tela, tres ondas saem do centro, confete
// espirra em todas as direcoes e um selo com o valor sobe e some. Dura pouco
// mais de um segundo e nao bloqueia nenhum toque.
//
// Quem pediu "reduzir movimento" no aparelho nao ve nada disto: o app so segue
// sem o efeito.

import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { memo, useEffect, useMemo, useState } from 'react'
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'

import type { Tema } from '../../app/types'

export type EventoEfeito = {
  /** Muda a cada lancamento: e o que dispara o efeito de novo. */
  id: number
  tipo: 'entrada' | 'saida'
  valor: number
  nome: string
}

type Props = {
  theme: Tema
  evento: EventoEfeito | null
  formatarValor: (valor: number) => string
}

const DURACAO = 1500
const QUANTIDADE_CONFETE = 26

type Confete = {
  angulo: number
  distancia: number
  tamanho: number
  cor: string
  atraso: number
  giro: number
  redondo: boolean
}

function Particula({ p, confete }: { p: SharedValue<number>; confete: Confete }) {
  const estilo = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (p.value - confete.atraso) / (1 - confete.atraso)))
    const saida = 1 - Math.pow(1 - t, 3)

    return {
      opacity: interpolate(t, [0, 0.08, 0.72, 1], [0, 1, 0.9, 0]),
      transform: [
        { translateX: Math.cos(confete.angulo) * confete.distancia * saida },
        // A gravidade puxa para baixo no fim: o confete cai em vez de so sumir.
        { translateY: Math.sin(confete.angulo) * confete.distancia * saida + t * t * 70 },
        { rotate: `${confete.giro * t}deg` },
        { scale: interpolate(t, [0, 0.2, 1], [0.3, 1, 0.4]) },
      ],
    }
  })

  return (
    <Animated.View
      style={[
        local.confete,
        {
          width: confete.tamanho,
          height: confete.redondo ? confete.tamanho : confete.tamanho * 0.5,
          borderRadius: confete.redondo ? confete.tamanho : 2,
          backgroundColor: confete.cor,
        },
        estilo,
      ]}
    />
  )
}

function Onda({ p, indice, cor }: { p: SharedValue<number>; indice: number; cor: string }) {
  const estilo = useAnimatedStyle(() => {
    const inicio = 0.04 + indice * 0.09
    const fim = 0.72 + indice * 0.09
    return {
      opacity: interpolate(p.value, [inicio, inicio + 0.12, fim], [0, 0.55, 0], 'clamp'),
      transform: [{ scale: interpolate(p.value, [inicio, fim], [0.15, 3.4], 'clamp') }],
    }
  })

  return <Animated.View style={[local.onda, { borderColor: cor }, estilo]} />
}

function Cena({
  theme,
  evento,
  formatarValor,
  onFim,
}: Props & { evento: EventoEfeito; onFim: () => void }) {
  const { width, height } = useWindowDimensions()
  const p = useSharedValue(0)

  const entrada = evento.tipo === 'entrada'
  const cores = entrada
    ? [theme.green, '#7BF0A8', theme.accent, '#B7F5CF', '#FFFFFF']
    : [theme.accent, '#FFB547', '#FF7A59', '#FFD36E', '#FF5D6C']
  const corPrincipal = entrada ? theme.green : theme.accent

  const confetes = useMemo<Confete[]>(() => {
    const escala = Math.min(width, height) / 420
    return Array.from({ length: QUANTIDADE_CONFETE }, (_, i) => ({
      angulo: (Math.PI * 2 * i) / QUANTIDADE_CONFETE + (Math.random() - 0.5) * 0.5,
      distancia: (110 + Math.random() * 170) * Math.max(0.8, escala),
      tamanho: 7 + Math.random() * 8,
      cor: cores[i % cores.length],
      atraso: Math.random() * 0.1,
      giro: (Math.random() - 0.5) * 720,
      redondo: i % 3 === 0,
    }))
    // O confete e sorteado uma vez por lancamento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evento.id, width, height])

  useEffect(() => {
    if (Platform.OS === 'web') {
      const nav = typeof navigator !== 'undefined' ? (navigator as unknown as Navigator) : null
      if (nav && typeof nav.vibrate === 'function') nav.vibrate([18, 40, 26])
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    }

    p.value = withTiming(1, { duration: DURACAO, easing: Easing.linear }, (terminou) => {
      if (terminou) runOnJS(onFim)()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const clarao = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.1, 0.45], [0, 0.2, 0], 'clamp'),
  }))

  const selo = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.08, 0.76, 1], [0, 1, 1, 0], 'clamp'),
    transform: [
      { scale: interpolate(p.value, [0, 0.14, 0.24, 0.8, 1], [0.2, 1.14, 1, 1, 0.92], 'clamp') },
      { translateY: interpolate(p.value, [0.76, 1], [0, -22], 'clamp') },
    ],
  }))

  const sinal = entrada ? '+' : '−'

  return (
    <View style={local.cena} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: corPrincipal }, clarao]} />

      <View style={[local.centro, { top: height * 0.4 }]}>
        {[0, 1, 2].map((i) => (
          <Onda key={i} p={p} indice={i} cor={cores[i % cores.length]} />
        ))}
        {confetes.map((confete, i) => (
          <Particula key={i} p={p} confete={confete} />
        ))}

        <Animated.View
          style={[
            local.selo,
            { backgroundColor: theme.card, borderColor: corPrincipal, shadowColor: corPrincipal },
            selo,
          ]}
        >
          <View style={[local.seloIcone, { backgroundColor: corPrincipal }]}>
            <Ionicons
              name={entrada ? 'arrow-down' : 'checkmark'}
              size={30}
              color={theme.textInverse}
            />
          </View>
          <Text style={[local.seloValor, { color: theme.text }]} numberOfLines={1}>
            {sinal} {formatarValor(evento.valor)}
          </Text>
          {evento.nome ? (
            <Text style={[local.seloNome, { color: theme.muted }]} numberOfLines={1}>
              {evento.nome}
            </Text>
          ) : null}
        </Animated.View>
      </View>
    </View>
  )
}

function EfeitoLancamento({ theme, evento, formatarValor }: Props) {
  const reduzirMovimento = useReducedMotion()
  const [ativo, setAtivo] = useState<EventoEfeito | null>(null)

  // Um instante de espera: o modal de lancamento ainda esta saindo da tela, e
  // o efeito comecaria escondido atras dele.
  useEffect(() => {
    if (!evento || reduzirMovimento) return
    const espera = setTimeout(() => setAtivo(evento), 200)
    return () => clearTimeout(espera)
  }, [evento, reduzirMovimento])

  if (!ativo) return null

  return (
    <Cena
      key={ativo.id}
      theme={theme}
      evento={ativo}
      formatarValor={formatarValor}
      onFim={() => setAtivo(null)}
    />
  )
}

const local = StyleSheet.create({
  cena: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 999,
    overflow: 'hidden',
  },
  centro: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onda: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
  },
  confete: { position: 'absolute' },
  selo: {
    alignItems: 'center',
    minWidth: 190,
    maxWidth: 280,
    borderWidth: 1.5,
    borderRadius: 28,
    paddingHorizontal: 26,
    paddingTop: 20,
    paddingBottom: 18,
    shadowOpacity: 0.45,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
    elevation: 20,
  },
  seloIcone: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  seloValor: { fontSize: 26, fontWeight: '800', letterSpacing: -0.8 },
  seloNome: { fontSize: 13, fontWeight: '600', marginTop: 4 },
})

export default memo(EfeitoLancamento)
