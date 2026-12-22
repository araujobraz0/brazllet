// Organizar nomes e categorias com a IA.
//
// A IA olha todos os nomes que voce ja lancou e sugere juntar os que sao o
// mesmo gasto escrito de jeitos diferentes ("Uber", "UBER *TRIP"), limpar
// nomes confusos e arrumar categorias soltas. Nada muda sozinho: cada
// sugestao vem marcada e voce desmarca o que nao quiser antes de aplicar. Se
// mudar de ideia depois, o desfazer do app volta tudo de uma vez.

import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'

import type { AppData, Tema } from '../../app/types'
import {
  coletarNomes,
  sugerirOrganizacao,
  type GrupoSugerido,
} from '../../src/utils/ia'
import Icon from '../common/Icon'
import ModalSheet from '../common/ModalSheet'
import PressableScale from '../common/motion/PressableScale'

type Props = {
  visible: boolean
  onClose: () => void
  theme: Tema
  appData: AppData
  categorias: string[]
  onAplicar: (grupos: GrupoSugerido[]) => void
}

type Fase = 'inicio' | 'analisando' | 'resultado' | 'erro'

export default function OrganizarIAModal({
  visible,
  onClose,
  theme,
  appData,
  categorias,
  onAplicar,
}: Props) {
  const [fase, setFase] = useState<Fase>('inicio')
  const [grupos, setGrupos] = useState<GrupoSugerido[]>([])
  const [marcados, setMarcados] = useState<Set<number>>(new Set())
  const [erro, setErro] = useState('')

  const nomes = useMemo(() => (visible ? coletarNomes(appData) : []), [visible, appData])

  // Cada abertura comeca do zero: sugestao velha sobre dados que mudaram
  // enganaria mais do que ajudaria.
  useEffect(() => {
    if (visible) {
      setFase('inicio')
      setGrupos([])
      setMarcados(new Set())
      setErro('')
    }
  }, [visible])

  const analisar = async () => {
    setFase('analisando')
    setErro('')
    try {
      const sugeridos = await sugerirOrganizacao(nomes, categorias)
      setGrupos(sugeridos)
      setMarcados(new Set(sugeridos.map((_, indice) => indice)))
      setFase('resultado')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui falar com a IA agora.')
      setFase('erro')
    }
  }

  const alternar = (indice: number) => {
    setMarcados((atual) => {
      const novo = new Set(atual)
      if (novo.has(indice)) novo.delete(indice)
      else novo.add(indice)
      return novo
    })
  }

  const aplicar = () => {
    const escolhidos = grupos.filter((_, indice) => marcados.has(indice))
    if (!escolhidos.length) return
    onAplicar(escolhidos)
    onClose()
  }

  const acoes =
    fase === 'resultado' && grupos.length > 0
      ? [
          { label: 'Cancelar', onPress: onClose },
          {
            label: marcados.size ? `Aplicar (${marcados.size})` : 'Aplicar',
            onPress: aplicar,
            primaria: true,
            desabilitada: marcados.size === 0,
          },
        ]
      : fase === 'inicio' || fase === 'erro'
        ? [
            { label: 'Fechar', onPress: onClose },
            {
              label: fase === 'erro' ? 'Tentar de novo' : 'Analisar',
              onPress: analisar,
              primaria: true,
              desabilitada: nomes.length < 2,
            },
          ]
        : [{ label: 'Fechar', onPress: onClose }]

  return (
    <ModalSheet
      theme={theme}
      visible={visible}
      onClose={onClose}
      titulo="Organizar com IA"
      subtitulo="Junta nomes parecidos, limpa nomes confusos e sugere categorias. Você confere antes de aplicar."
      alto={fase === 'resultado' && grupos.length > 0}
      acoes={acoes}
    >
      {fase === 'inicio' ? (
        <Text style={[styles.texto, { color: theme.muted }]}>
          {nomes.length < 2
            ? 'Ainda não há lançamentos suficientes para organizar.'
            : `Vou olhar os ${nomes.length} nomes diferentes que você já lançou. A lista de nomes, com quantas vezes aparecem e os totais, é enviada à IA para a análise.`}
        </Text>
      ) : null}

      {fase === 'analisando' ? (
        <View style={styles.centro}>
          <ActivityIndicator color={theme.primary} />
          <Text style={[styles.texto, { color: theme.muted, marginTop: 12 }]}>Analisando seus gastos…</Text>
        </View>
      ) : null}

      {fase === 'erro' ? (
        <Text style={[styles.texto, { color: theme.red }]}>{erro}</Text>
      ) : null}

      {fase === 'resultado' && grupos.length === 0 ? (
        <Text style={[styles.texto, { color: theme.muted }]}>
          Está tudo organizado: não encontrei nomes repetidos nem categorias para arrumar.
        </Text>
      ) : null}

      {fase === 'resultado'
        ? grupos.map((grupo, indice) => {
            const marcado = marcados.has(indice)
            const outras = grupo.variantes.filter((variante) => variante !== grupo.nome_sugerido)
            return (
              <PressableScale
                key={`${grupo.nome_sugerido}-${indice}`}
                onPress={() => alternar(indice)}
                scaleTo={0.985}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: marcado }}
                style={[
                  styles.grupo,
                  {
                    backgroundColor: theme.cardSoft,
                    borderColor: marcado ? theme.primary : theme.border,
                    opacity: marcado ? 1 : 0.6,
                  },
                ]}
              >
                <Icon
                  name={marcado ? 'caixa_marcada' : 'caixa_vazia'}
                  size={22}
                  color={marcado ? theme.primary : theme.faint}
                />
                <View style={styles.grupoCorpo}>
                  <Text style={[styles.grupoNome, { color: theme.text }]}>{grupo.nome_sugerido}</Text>
                  {outras.length > 0 ? (
                    <Text style={[styles.grupoLinha, { color: theme.muted }]}>
                      {grupo.variantes.length > 1 ? 'Junta: ' : 'Antes: '}
                      {grupo.variantes.join(', ')}
                    </Text>
                  ) : null}
                  {grupo.categoria_sugerida ? (
                    <Text style={[styles.grupoLinha, { color: theme.accent }]}>
                      Categoria: {grupo.categoria_sugerida}
                    </Text>
                  ) : null}
                  {grupo.motivo ? (
                    <Text style={[styles.grupoMotivo, { color: theme.faint }]}>{grupo.motivo}</Text>
                  ) : null}
                </View>
              </PressableScale>
            )
          })
        : null}
    </ModalSheet>
  )
}

const styles = StyleSheet.create({
  texto: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  centro: { alignItems: 'center', paddingVertical: 24 },
  grupo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  grupoCorpo: { flex: 1, minWidth: 0 },
  grupoNome: { fontSize: 15, fontWeight: '800' },
  grupoLinha: { fontSize: 13, fontWeight: '600', lineHeight: 18, marginTop: 3 },
  grupoMotivo: { fontSize: 12, fontWeight: '500', lineHeight: 17, marginTop: 4 },
})
