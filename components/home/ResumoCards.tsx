import { memo } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import type { TextInput as RNTextInput } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import type { Tema } from '../../app/types'
import { formatarMoeda, handleMaskedMoneyInput } from '../../src/utils/currency'
import Icon from '../common/Icon'
import AnimatedValue from '../common/motion/AnimatedValue'
import AppearIn from '../common/motion/AppearIn'
import PressableScale from '../common/motion/PressableScale'

type ResumoCardsProps = {
  theme: Tema
  salario: number
  saldoAtual: number
  /** Somatorio de todos os meses ate este: o que existe de verdade hoje. */
  saldoAcumulado: number
  /** Quanto vinha de tras, antes deste mes. */
  saldoAnterior: number
  totalEntradas: number
  totalSaidas: number
  salarioEmEdicao: boolean
  salarioTexto: string
  onSalarioTextoChange: (value: string) => void
  onIniciarEdicaoSalario: () => void
  onSalvarSalario: () => void
  salaryInputRef: React.RefObject<RNTextInput | null>
  /**
   * A contagem animada precisa do numero cru mais o estado de ocultacao — por
   * isso o flag vem separado, em vez de um formatador que ja devolve mascara.
   */
  ocultarValores: boolean
}

/**
 * Painel de topo da Home.
 *
 * Antes eram quatro caixas soltas de peso visual parecido — salario, saldo,
 * entradas e saidas — e nada dizia qual importava mais. Agora e um painel
 * unico: o saldo domina, entradas e saidas ficam como par comparavel na base,
 * e o salario vira uma linha discreta e editavel no topo.
 */
function ResumoCards({
  theme,
  salario,
  saldoAtual,
  saldoAcumulado,
  saldoAnterior,
  totalEntradas,
  totalSaidas,
  salarioEmEdicao,
  salarioTexto,
  onSalarioTextoChange,
  onIniciarEdicaoSalario,
  onSalvarSalario,
  salaryInputRef,
  ocultarValores,
}: ResumoCardsProps) {
  const positivo = saldoAtual >= 0
  const corSaldo = positivo ? theme.green : theme.red
  const corAcumulado = saldoAcumulado >= 0 ? theme.green : theme.red
  const temHistorico = Math.abs(saldoAnterior) >= 0.01

  return (
    <AppearIn index={0}>
      <View
        style={[
          styles.painel,
          { backgroundColor: theme.card, borderColor: theme.border, shadowColor: theme.shadow },
        ]}
      >
        {/* Brilho de fundo: dourado no canto de cima, verde no de baixo. Da
            profundidade ao painel sem mexer em nenhuma cor do tema. */}
        <View style={styles.brilho} pointerEvents="none">
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="brilhoDourado" cx="92%" cy="0%" r="75%">
                <Stop offset="0" stopColor={theme.accent} stopOpacity={0.2} />
                <Stop offset="1" stopColor={theme.accent} stopOpacity={0} />
              </RadialGradient>
              <RadialGradient id="brilhoVerde" cx="0%" cy="100%" r="70%">
                <Stop offset="0" stopColor={theme.green} stopOpacity={0.14} />
                <Stop offset="1" stopColor={theme.green} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#brilhoVerde)" />
            <Rect width="100%" height="100%" fill="url(#brilhoDourado)" />
          </Svg>
        </View>

        {/* Salario — linha discreta, editavel no proprio lugar */}
        <View style={styles.linhaSalario}>
          <Text style={[styles.rotuloSalario, { color: theme.muted }]}>Salário</Text>
          {salarioEmEdicao ? (
            <TextInput
              ref={salaryInputRef}
              value={salarioTexto}
              onChangeText={(value) => handleMaskedMoneyInput(value, onSalarioTextoChange)}
              onBlur={onSalvarSalario}
              onSubmitEditing={onSalvarSalario}
              keyboardType="number-pad"
              inputMode="numeric"
              style={[styles.inputSalario, { color: theme.text, borderColor: theme.primary }]}
              placeholder="R$ 0,00"
              placeholderTextColor={theme.faint}
              returnKeyType="done"
              // O foco por ref vinha dentro de um setTimeout, e navegador
              // recusa abrir o teclado fora do gesto do usuario. Como o campo
              // so monta ao entrar em edicao, autoFocus resolve na montagem.
              autoFocus
              selectTextOnFocus
            />
          ) : (
            <PressableScale onPress={onIniciarEdicaoSalario} scaleTo={0.96} style={styles.toqueSalario}>
              <AnimatedValue
                value={salario}
                format={formatarMoeda}
                hidden={ocultarValores}
                style={[styles.valorSalario, { color: theme.text }]}
              />
              <Icon name="editar" size={13} color={theme.faint} />
            </PressableScale>
          )}
        </View>

        <View style={[styles.divisor, { backgroundColor: theme.border }]} />

        {/* Saldo — o numero que importa */}
        <View style={styles.blocoSaldo}>
          <Text style={[styles.rotuloSaldo, { color: theme.muted }]}>Saldo do mês</Text>
          <AnimatedValue
            value={saldoAtual}
            format={formatarMoeda}
            hidden={ocultarValores}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.valorSaldo, { color: corSaldo }]}
          />

          {/* O que sobrou de tras vem junto: sem isto, um mes apertado parecia
              aperto de verdade mesmo com dinheiro guardado dos anteriores. */}
          {temHistorico ? (
            <View style={[styles.acumulado, { backgroundColor: theme.cardSoft, borderColor: theme.border }]}>
              <View style={styles.acumuladoLinha}>
                <Text style={[styles.acumuladoRotulo, { color: theme.muted }]}>De meses anteriores</Text>
                <AnimatedValue
                  value={saldoAnterior}
                  format={formatarMoeda}
                  hidden={ocultarValores}
                  numberOfLines={1}
                  style={[styles.acumuladoValor, { color: saldoAnterior >= 0 ? theme.green : theme.red }]}
                />
              </View>

              <View style={[styles.acumuladoDivisor, { backgroundColor: theme.border }]} />

              <View style={styles.acumuladoLinha}>
                <Text style={[styles.acumuladoTotalRotulo, { color: theme.text }]}>Total acumulado</Text>
                <AnimatedValue
                  value={saldoAcumulado}
                  format={formatarMoeda}
                  hidden={ocultarValores}
                  numberOfLines={1}
                  style={[styles.acumuladoTotal, { color: corAcumulado }]}
                />
              </View>
            </View>
          ) : null}
        </View>

        {/* Entradas x saidas — par comparavel */}
        <View style={styles.parInferior}>
          <View style={[styles.metade, { backgroundColor: theme.greenSoft }]}>
            <View style={styles.metadeTopo}>
              <Icon name="seta_cima" size={13} color={theme.green} />
              <Text style={[styles.metadeRotulo, { color: theme.muted }]}>Entradas</Text>
            </View>
            <AnimatedValue
              value={totalEntradas}
              format={formatarMoeda}
              hidden={ocultarValores}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.metadeValor, { color: theme.green }]}
            />
          </View>

          <View style={[styles.metade, { backgroundColor: theme.redSoft }]}>
            <View style={styles.metadeTopo}>
              <Icon name="seta_baixo" size={13} color={theme.red} />
              <Text style={[styles.metadeRotulo, { color: theme.muted }]}>Saídas</Text>
            </View>
            <AnimatedValue
              value={totalSaidas}
              format={formatarMoeda}
              hidden={ocultarValores}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.metadeValor, { color: theme.red }]}
            />
          </View>
        </View>
      </View>
    </AppearIn>
  )
}

const styles = StyleSheet.create({
  brilho: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 27,
    overflow: 'hidden',
  },
  painel: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 18,
    marginBottom: 12,
    shadowOpacity: 0.1,
    shadowRadius: 26,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },

  linhaSalario: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rotuloSalario: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  toqueSalario: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  valorSalario: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  inputSalario: {
    minWidth: 140,
    borderBottomWidth: 2,
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    paddingVertical: 2,
  },

  divisor: { height: 1, marginVertical: 16 },

  blocoSaldo: { alignItems: 'center' },
  acumulado: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 13,
    marginTop: 14,
  },
  acumuladoLinha: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  acumuladoRotulo: { fontSize: 10.5, fontWeight: '600', flexShrink: 1 },
  acumuladoValor: { fontSize: 12, fontWeight: '600', flexShrink: 0 },
  acumuladoDivisor: { height: 1, marginVertical: 8 },
  acumuladoTotalRotulo: { fontSize: 11.5, fontWeight: '700', flexShrink: 1 },
  acumuladoTotal: { fontSize: 15, fontWeight: '700', letterSpacing: -0.4, flexShrink: 0 },
  rotuloSaldo: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 8 },
  valorSaldo: { fontSize: 42, fontWeight: '700', letterSpacing: -1.8, textAlign: 'center' },

  parInferior: { flexDirection: 'row', gap: 10, marginTop: 20 },
  metade: { flex: 1, minWidth: 0, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 14 },
  metadeTopo: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  metadeRotulo: { fontSize: 10, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.9 },
  metadeValor: { fontSize: 18, fontWeight: '700', letterSpacing: -0.5 },
})

export default memo(ResumoCards)
