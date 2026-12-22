// Conversa com a IA sobre os gastos.
//
// Escrevendo ou falando: o microfone aqui usa o mesmo reconhecimento do
// lancamento por voz, e a pergunta falada sai direto para a IA. Onde o
// navegador nao ouve (alguns iPhones), o microfone do proprio teclado dita
// para dentro do campo.
//
// A IA so conversa: ela le um resumo dos gastos, mas nao lanca, edita nem
// apaga nada.

import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'

import type { Tema } from '../../app/types'
import { conversarComIA, type MensagemChat } from '../../src/utils/ia'
import {
  explicarErro,
  garantirMicrofone,
  navegadorOuve,
  ouvir,
} from '../../src/utils/reconhecimentoDeVoz'
import AppModal from '../common/AppModal'
import Icon from '../common/Icon'
import PressableScale from '../common/motion/PressableScale'

type Props = {
  visible: boolean
  onClose: () => void
  theme: Tema
  /** Monta o resumo dos gastos na hora de perguntar, com os dados de agora. */
  obterResumo: () => string
  onOrganizar: () => void
}

const SUGESTOES = [
  'Onde eu mais gastei este mês?',
  'Como estou em relação ao mês passado?',
  'Tem algum gasto repetido ou estranho?',
  'Quanto ainda falta pagar de fixos?',
]

export default function ChatIAModal({ visible, onClose, theme, obterResumo, onOrganizar }: Props) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const [erro, setErro] = useState('')

  // O microfone responde de dentro de um callback antigo: sem a referencia ele
  // enxergaria a conversa de quando comecou a ouvir.
  const mensagensRef = useRef<MensagemChat[]>([])
  const pararRef = useRef<() => void>(() => {})
  const rolagemRef = useRef<ScrollView>(null)
  const pensandoRef = useRef(false)
  const resumoRef = useRef(obterResumo)
  resumoRef.current = obterResumo

  const podeOuvir = navegadorOuve()

  const pararDeOuvir = () => {
    pararRef.current()
    pararRef.current = () => {}
    setOuvindo(false)
  }

  // Fechou a tela: o microfone nao pode ficar aberto atras.
  useEffect(() => {
    if (!visible) pararDeOuvir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible])

  useEffect(() => () => pararRef.current(), [])

  const enviar = async (pergunta: string) => {
    const limpa = pergunta.trim()
    if (!limpa || pensandoRef.current) return

    const nova: MensagemChat[] = [...mensagensRef.current, { papel: 'user', texto: limpa }]
    mensagensRef.current = nova
    setMensagens(nova)
    setTexto('')
    setErro('')
    pensandoRef.current = true
    setPensando(true)

    try {
      const resposta = await conversarComIA(nova, resumoRef.current())
      const completa: MensagemChat[] = [...mensagensRef.current, { papel: 'assistant', texto: resposta }]
      mensagensRef.current = completa
      setMensagens(completa)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui falar com a IA agora.')
    } finally {
      pensandoRef.current = false
      setPensando(false)
    }
  }

  const alternarMicrofone = async () => {
    if (ouvindo) {
      pararDeOuvir()
      return
    }

    setErro('')
    const permissao = await garantirMicrofone()
    if (permissao === 'negado') {
      setErro(explicarErro('not-allowed'))
      return
    }

    setOuvindo(true)
    pararRef.current = ouvir({
      onTexto: (frase) => {
        pararDeOuvir()
        enviar(frase)
      },
      onErro: (motivo) => {
        setOuvindo(false)
        setErro(explicarErro(motivo))
      },
      onFim: () => setOuvindo(false),
    })
  }

  const limpar = () => {
    mensagensRef.current = []
    setMensagens([])
    setErro('')
  }

  const vazio = mensagens.length === 0

  return (
    <AppModal visible={visible} onClose={onClose}>
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.cabecalho}>
          <View style={styles.cabecalhoTexto}>
            <Text style={[styles.titulo, { color: theme.text }]}>Assistente</Text>
            <Text style={[styles.subtitulo, { color: theme.muted }]}>
              Pergunte sobre seus gastos. A IA lê um resumo dos seus lançamentos para responder.
            </Text>
          </View>
          <PressableScale
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            style={[styles.fechar, { backgroundColor: theme.cardSoft, borderColor: theme.border }]}
          >
            <Icon name="excluir" size={18} color={theme.muted} />
          </PressableScale>
        </View>

        <ScrollView
          ref={rolagemRef}
          style={styles.conversa}
          contentContainerStyle={styles.conversaConteudo}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => rolagemRef.current?.scrollToEnd({ animated: true })}
        >
          {vazio ? (
            <View>
              <Text style={[styles.dica, { color: theme.muted }]}>Experimente perguntar:</Text>
              {SUGESTOES.map((sugestao) => (
                <PressableScale
                  key={sugestao}
                  onPress={() => enviar(sugestao)}
                  style={[styles.sugestao, { backgroundColor: theme.cardSoft, borderColor: theme.border }]}
                >
                  <Text style={[styles.sugestaoTexto, { color: theme.text }]}>{sugestao}</Text>
                </PressableScale>
              ))}
              <PressableScale
                onPress={onOrganizar}
                style={[styles.sugestao, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}
              >
                <Icon name="etiqueta" size={16} color={theme.accent} />
                <Text style={[styles.sugestaoTexto, { color: theme.text }]}>
                  Organizar nomes e categorias dos gastos
                </Text>
              </PressableScale>
            </View>
          ) : (
            mensagens.map((mensagem, indice) => {
              const minha = mensagem.papel === 'user'
              return (
                <View
                  key={`${indice}-${mensagem.papel}`}
                  style={[
                    styles.balao,
                    minha ? styles.balaoMeu : styles.balaoIA,
                    minha
                      ? { backgroundColor: theme.primary, borderColor: theme.primary }
                      : { backgroundColor: theme.cardSoft, borderColor: theme.border },
                  ]}
                >
                  <Text
                    selectable
                    style={[styles.balaoTexto, { color: minha ? theme.textInverse : theme.text }]}
                  >
                    {mensagem.texto}
                  </Text>
                </View>
              )
            })
          )}

          {pensando ? (
            <View style={[styles.balao, styles.balaoIA, { backgroundColor: theme.cardSoft, borderColor: theme.border }]}>
              <ActivityIndicator size="small" color={theme.muted} />
            </View>
          ) : null}
        </ScrollView>

        {erro ? <Text style={[styles.erro, { color: theme.red }]}>{erro}</Text> : null}

        {!vazio ? (
          <View style={styles.acoesConversa}>
            <PressableScale onPress={limpar} hitSlop={8}>
              <Text style={[styles.acaoTexto, { color: theme.muted }]}>Limpar conversa</Text>
            </PressableScale>
            <PressableScale onPress={onOrganizar} hitSlop={8}>
              <Text style={[styles.acaoTexto, { color: theme.accent }]}>Organizar nomes</Text>
            </PressableScale>
          </View>
        ) : null}

        <View style={[styles.rodape, { borderTopColor: theme.border }]}>
          <TextInput
            value={texto}
            onChangeText={(escrito) => {
              setTexto(escrito)
              if (erro) setErro('')
            }}
            placeholder={ouvindo ? 'Ouvindo…' : 'Pergunte algo'}
            placeholderTextColor={theme.faint}
            style={[styles.campo, { backgroundColor: theme.cardSoft, borderColor: theme.border, color: theme.text }]}
            returnKeyType="send"
            onSubmitEditing={() => enviar(texto)}
            editable={!pensando}
          />
          {podeOuvir ? (
            <PressableScale
              onPress={alternarMicrofone}
              scaleTo={0.94}
              accessibilityRole="button"
              accessibilityLabel={ouvindo ? 'Parar de ouvir' : 'Perguntar falando'}
              style={[
                styles.botaoRedondo,
                {
                  backgroundColor: ouvindo ? theme.red : theme.cardSoft,
                  borderColor: ouvindo ? theme.red : theme.border,
                },
              ]}
            >
              <Icon name="microfone" size={20} color={ouvindo ? theme.textInverse : theme.primary} />
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => enviar(texto)}
            disabled={!texto.trim() || pensando}
            scaleTo={0.94}
            accessibilityRole="button"
            accessibilityLabel="Enviar"
            style={[
              styles.botaoRedondo,
              {
                backgroundColor: theme.primary,
                borderColor: theme.primary,
                opacity: !texto.trim() || pensando ? 0.45 : 1,
              },
            ]}
          >
            <Icon name="enviar" size={19} color={theme.textInverse} />
          </PressableScale>
        </View>
      </View>
    </AppModal>
  )
}

const styles = StyleSheet.create({
  card: {
    width: '92%',
    maxWidth: 480,
    height: '86%',
    alignSelf: 'center',
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 36,
    shadowOffset: { width: 0, height: 18 },
    elevation: 18,
  },
  cabecalho: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  cabecalhoTexto: { flex: 1, minWidth: 0 },
  titulo: { fontSize: 19, fontWeight: '800', letterSpacing: -0.4 },
  subtitulo: { fontSize: 12, fontWeight: '500', lineHeight: 17, marginTop: 4 },
  fechar: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conversa: { flex: 1 },
  conversaConteudo: { paddingHorizontal: 20, paddingVertical: 8, gap: 10 },
  dica: { fontSize: 13, fontWeight: '600', marginBottom: 10 },
  sugestao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  sugestaoTexto: { flex: 1, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  balao: {
    maxWidth: '86%',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  balaoMeu: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  balaoIA: { alignSelf: 'flex-start', borderBottomLeftRadius: 6 },
  balaoTexto: { fontSize: 15, lineHeight: 21, fontWeight: '500' },
  erro: { fontSize: 12, fontWeight: '600', lineHeight: 17, paddingHorizontal: 20, paddingBottom: 6 },
  acoesConversa: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  acaoTexto: { fontSize: 12, fontWeight: '700' },
  rodape: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  campo: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: '600',
  },
  botaoRedondo: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
