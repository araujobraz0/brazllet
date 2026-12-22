// A IA do app num lugar so: o botao solto na tela, a conversa e a organizacao.
//
// Fica num componente proprio para a tela principal ganhar so uma linha: o
// estado, o aplicar e os modais moram aqui.

import * as Haptics from 'expo-haptics'
import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import { StyleSheet } from 'react-native'

import type { AppData, Tema } from '../../app/types'
import { normalizar } from '../../src/utils/fala'
import { aplicarGrupo, montarResumoFinanceiro, type GrupoSugerido } from '../../src/utils/ia'
import Icon from '../common/Icon'
import PressableScale from '../common/motion/PressableScale'
import ChatIAModal from '../modals/ChatIAModal'
import OrganizarIAModal from '../modals/OrganizarIAModal'

type Props = {
  theme: Tema
  appData: AppData
  setAppData: Dispatch<SetStateAction<AppData>>
  /** Competencia aberta na tela, ex.: "2026-Dezembro". */
  chaveAtual: string
  categorias: string[]
  /** Distancia do botao ate a base da tela. */
  bottom: number
  /** Esconde o botao enquanto outro modal estiver aberto. */
  esconder: boolean
  /** Devolve true quando a pessoa nao tem Premium (e ja mostra o aviso). */
  bloquearSemPremium: (mensagem: string) => boolean
}

export default function AssistenteIA({
  theme,
  appData,
  setAppData,
  chaveAtual,
  categorias,
  bottom,
  esconder,
  bloquearSemPremium,
}: Props) {
  const [chatAberto, setChatAberto] = useState(false)
  const [organizarAberto, setOrganizarAberto] = useState(false)

  const abrirChat = () => {
    if (bloquearSemPremium('A IA do Brazllet é um recurso premium.')) return
    setChatAberto(true)
  }

  const abrirOrganizar = () => {
    setChatAberto(false)
    setOrganizarAberto(true)
  }

  const aplicar = (grupos: GrupoSugerido[]) => {
    setAppData((anterior) => {
      let proximo = anterior
      grupos.forEach((grupo) => {
        proximo = aplicarGrupo(proximo, grupo)
      })

      // A categoria aceita tambem vale para os proximos lancamentos falados.
      const aprendidas = { ...(proximo.global.categoriasAprendidas || {}) }
      grupos.forEach((grupo) => {
        if (grupo.tipo === 'saida' && grupo.categoria_sugerida) {
          aprendidas[normalizar(grupo.nome_sugerido)] = grupo.categoria_sugerida
        }
      })

      return { ...proximo, global: { ...proximo.global, categoriasAprendidas: aprendidas } }
    })
  }

  return (
    <>
      {!esconder ? (
        <PressableScale
          onPress={abrirChat}
          scaleTo={0.9}
          hapticStyle={Haptics.ImpactFeedbackStyle.Medium}
          accessibilityRole="button"
          accessibilityLabel="Falar com a IA"
          style={[
            styles.botao,
            {
              backgroundColor: theme.card,
              borderColor: theme.borderStrong,
              shadowColor: theme.shadowStrong,
              bottom,
            },
          ]}
        >
          <Icon name="ia" size={22} color={theme.accent} />
        </PressableScale>
      ) : null}

      <ChatIAModal
        visible={chatAberto}
        onClose={() => setChatAberto(false)}
        theme={theme}
        obterResumo={() => montarResumoFinanceiro(appData, chaveAtual)}
        onOrganizar={abrirOrganizar}
      />

      <OrganizarIAModal
        visible={organizarAberto}
        onClose={() => setOrganizarAberto(false)}
        theme={theme}
        appData={appData}
        categorias={categorias}
        onAplicar={aplicar}
      />
    </>
  )
}

const styles = StyleSheet.create({
  botao: {
    position: 'absolute',
    right: 20,
    width: 54,
    height: 54,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
    zIndex: 30,
  },
})
