// Campo de formulario padrao dos modais.
//
// Centraliza rotulo, entrada, dica e erro para que todos os formularios do app
// coletem informacao do mesmo jeito, com o mesmo espacamento e os mesmos
// estados visuais. A moldura acende em dourado quando o campo esta em foco.

import { forwardRef, useState, type ReactNode } from 'react'
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'

import type { Tema } from '../../app/types'

type Props = TextInputProps & {
  theme: Tema
  /** Rotulo acima do campo. Omitido quando quem chama ja desenha o proprio. */
  rotulo?: string
  /** Texto de apoio abaixo do campo. */
  dica?: string
  erro?: string
  /** Elemento a direita, dentro da moldura (botao de calendario, sufixo). */
  sufixo?: ReactNode
  /** Cresce em altura, para observacoes. */
  multilinha?: boolean
}

const Campo = forwardRef<TextInput, Props>(function Campo(
  { theme, rotulo, dica, erro, sufixo, multilinha = false, style, onFocus, onBlur, ...rest },
  ref
) {
  const [emFoco, setEmFoco] = useState(false)
  const corBorda = erro ? theme.red : emFoco ? theme.accent : theme.border

  return (
    <View style={styles.wrap}>
      {rotulo ? <Text style={[styles.rotulo, { color: theme.muted }]}>{rotulo}</Text> : null}

      <View
        style={[
          styles.moldura,
          multilinha && styles.molduraAlta,
          { backgroundColor: theme.cardSoft, borderColor: corBorda },
        ]}
      >
        <TextInput
          ref={ref}
          placeholderTextColor={theme.faint}
          multiline={multilinha}
          style={[styles.input, multilinha && styles.inputAlto, { color: theme.text }, style]}
          onFocus={(evento) => {
            setEmFoco(true)
            onFocus?.(evento)
          }}
          onBlur={(evento) => {
            setEmFoco(false)
            onBlur?.(evento)
          }}
          {...rest}
        />
        {sufixo}
      </View>

      {erro ? (
        <Text style={[styles.mensagem, { color: theme.red }]}>{erro}</Text>
      ) : dica ? (
        <Text style={[styles.mensagem, { color: theme.faint }]}>{dica}</Text>
      ) : null}
    </View>
  )
})

const styles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  rotulo: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.1,
    marginBottom: 8,
  },
  moldura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 18,
    minHeight: 56,
  },
  molduraAlta: { minHeight: 112, alignItems: 'flex-start', paddingVertical: 14 },
  input: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '500', paddingVertical: 0 },
  inputAlto: { minHeight: 84, textAlignVertical: 'top', paddingTop: 0 },
  mensagem: { fontSize: 11.5, fontWeight: '500', marginTop: 7 },
})

export default Campo
