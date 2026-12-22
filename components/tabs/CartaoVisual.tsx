// Representacao visual de um cartao de credito.
//
// Cada cartao vira um retangulo na proporcao de um cartao real (85.6 x
// 53.98mm), com degrade proprio, brilho diagonal, chip dourado e o numero
// mascarado. O cartao escolhido ganha um aro dourado.

import { StyleSheet, Text, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import type { CardItem, Tema } from '../../app/types'
import { corDoCartao } from '../../src/utils/cardColor'
import Icon from '../common/Icon'
import PressableScale from '../common/motion/PressableScale'

type Props = {
  card: CardItem
  theme: Tema
  ativo: boolean
  limiteTexto: string
  onPress: () => void
}

export default function CartaoVisual({ card, theme, ativo, limiteTexto, onPress }: Props) {
  const cor = corDoCartao(card.id)
  // Um id de gradiente por cartao: varios cartoes na tela nao se misturam.
  const idDegrade = `degrade-${String(card.id).replace(/[^a-zA-Z0-9]/g, '')}`

  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.96}
      style={[
        styles.wrap,
        { backgroundColor: cor.base },
        ativo
          ? { borderColor: theme.accent, borderWidth: 2, shadowColor: theme.accent, shadowOpacity: 0.45 }
          : { borderColor: 'rgba(255,255,255,0.14)', borderWidth: 1, shadowColor: '#000000', shadowOpacity: 0.3 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={card.nome}
      accessibilityState={{ selected: ativo }}
    >
      {/* Degrade do canto de cima (claro) ao de baixo (escuro). */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={idDegrade} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
              <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.02} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.34} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${idDegrade})`} />
        </Svg>
      </View>

      <View style={[styles.brilho, { backgroundColor: cor.luz }]} pointerEvents="none" />

      <View style={styles.topo}>
        <View style={styles.chip}>
          <View style={styles.chipLinhaH} />
          <View style={styles.chipLinhaV} />
        </View>
        <Icon name="cartao" size={20} color="rgba(255,255,255,0.78)" />
      </View>

      <Text style={styles.numero}>••••  ••••  ••••  ••••</Text>

      {/* Nome numa linha inteira: dividido com o limite, um nome comum como
          "Nubank Ultravioleta" ja saia cortado. */}
      <View style={styles.rodape}>
        <Text style={styles.rotulo}>CARTÃO</Text>
        <Text style={styles.nome} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
          {card.nome}
        </Text>
        <View style={styles.rodapeLinha}>
          <Text style={styles.valor} numberOfLines={1}>{limiteTexto}</Text>
          {card.fechamento ? (
            <Text style={styles.detalhe} numberOfLines={1}>Fecha dia {card.fechamento}</Text>
          ) : null}
        </View>
      </View>
    </PressableScale>
  )
}

const LARGURA = 264

const styles = StyleSheet.create({
  wrap: {
    width: LARGURA,
    height: Math.round(LARGURA / 1.586),
    borderRadius: 24,
    padding: 18,
    justifyContent: 'space-between',
    overflow: 'hidden',
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  brilho: {
    position: 'absolute',
    top: -90,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 999,
    opacity: 0.4,
  },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: {
    width: 34,
    height: 25,
    borderRadius: 6,
    backgroundColor: '#E8C97A',
    borderWidth: 1,
    borderColor: 'rgba(120,84,10,0.45)',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipLinhaH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: 'rgba(120,84,10,0.4)' },
  chipLinhaV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(120,84,10,0.4)' },
  numero: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 13,
    letterSpacing: 1.6,
    fontWeight: '600',
  },
  rodape: { gap: 1 },
  rodapeLinha: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  rotulo: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 1.6,
    marginBottom: 2,
  },
  nome: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
  valor: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', letterSpacing: -0.2, flexShrink: 0 },
  detalhe: { color: 'rgba(255,255,255,0.72)', fontSize: 10, fontWeight: '600', flexShrink: 1 },
})
