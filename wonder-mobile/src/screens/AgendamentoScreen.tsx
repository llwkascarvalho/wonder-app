import { useNavigation, useRoute } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { MaterialIcons } from '@expo/vector-icons';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { CatalogImage } from '../components/catalog/CatalogImage';
import { ServiceCard } from '../components/catalog/ServiceCard';
import { CustomerFeedbackCard } from '../components/customer/CustomerFeedbackCard';
import { HeroGlows } from '../components/customer/HeroGlows';
import { LoadingIndicator } from '../components/LoadingIndicator';
import {
  getCurrentMonthKey,
  MonthlyAvailabilityCalendar,
} from '../components/MonthlyAvailabilityCalendar';
import { SearchStackParamList } from '../navigation/SearchStack';
import { useResetScrollOnFocus } from '../navigation/useResetScrollOnFocus';
import type { MainTabsParamList } from '../navigation/MainTabs';
import {
  criarAgendamento,
  extrairMensagemErro,
  listarDiasDisponiveis,
  listarDisponibilidade,
} from '../services/agendamentos';
import { listarServicosPrestador, obterPrestador } from '../services/catalogo';
import { customerTheme } from '../styles/customerTheme';
import { HorarioDisponivel } from '../types/agendamento';
import { Prestador, Servico } from '../types/catalogo';

type AgendamentoRouteProp = {
  key: string;
  name: 'Agendamento';
  params: SearchStackParamList['Agendamento'];
};

type AgendamentoNavigationProp = CompositeNavigationProp<
  NativeStackNavigationProp<SearchStackParamList, 'Agendamento'>,
  BottomTabNavigationProp<MainTabsParamList>
>;
type Etapa = 'servico' | 'data' | 'horario';
type PeriodoHorario = 'manha' | 'tarde' | 'noite';

const PERIODOS: { key: PeriodoHorario; label: string }[] = [
  { key: 'manha', label: 'Manhã' },
  { key: 'tarde', label: 'Tarde' },
  { key: 'noite', label: 'Noite' },
];

function periodoDoHorario(inicio: string): PeriodoHorario {
  const hora = new Date(inicio).getHours();
  if (hora < 12) return 'manha';
  if (hora < 18) return 'tarde';
  return 'noite';
}

function formatDateLabel(data: string) {
  const [year, month, day] = data.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

function formatWeekDay(data: string) {
  const [year, month, day] = data.split('-').map(Number);
  const label = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' })
    .format(new Date(year, month - 1, day));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatTimeLabel(isoDate: string) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
    .format(new Date(isoDate));
}

function formatPrice(value: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function isConflictError(error: unknown) {
  return (error as { response?: { status?: number } })?.response?.status === 409;
}

export function AgendamentoScreen() {
  const scrollRef = useRef<ScrollView>(null);
  useResetScrollOnFocus(scrollRef);
  const navigation = useNavigation<AgendamentoNavigationProp>();
  const route = useRoute<AgendamentoRouteProp>();
  const { prestadorId } = route.params;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = width >= 1180;
  const tablet = width >= 640;
  const hasSidebar = width >= 900;

  const [etapa, setEtapa] = useState<Etapa>('servico');
  const [prestador, setPrestador] = useState<Prestador | null>(null);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [servicoSelecionado, setServicoSelecionado] = useState<Servico | null>(null);
  const [mesSelecionado, setMesSelecionado] = useState(getCurrentMonthKey());
  const [diasDisponiveis, setDiasDisponiveis] = useState<string[]>([]);
  const [dataSelecionada, setDataSelecionada] = useState<string | null>(null);
  const [horarios, setHorarios] = useState<HorarioDisponivel[]>([]);
  const [horarioSelecionado, setHorarioSelecionado] = useState<HorarioDisponivel | null>(null);
  const [periodoSelecionado, setPeriodoSelecionado] = useState<PeriodoHorario | null>(null);
  const [carregandoInicial, setCarregandoInicial] = useState(true);
  const [carregandoDias, setCarregandoDias] = useState(false);
  const [carregandoHorarios, setCarregandoHorarios] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [agendamentoConfirmado, setAgendamentoConfirmado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroConfirmacao, setErroConfirmacao] = useState<string | null>(null);
  const consultaDias = useRef<AbortController | null>(null);
  const consultaHorarios = useRef<AbortController | null>(null);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      setCarregandoInicial(true);
      setErro(null);
      try {
        const [prestadorData, servicosData] = await Promise.all([
          obterPrestador(prestadorId), listarServicosPrestador(prestadorId),
        ]);
        if (!ativo) return;
        setPrestador(prestadorData);
        setServicos(servicosData);
      } catch {
        if (ativo) setErro('Não foi possível carregar os dados para agendamento.');
      } finally {
        if (ativo) setCarregandoInicial(false);
      }
    }
    carregar();
    return () => {
      ativo = false;
      consultaDias.current?.abort();
      consultaHorarios.current?.abort();
    };
  }, [prestadorId]);

  useEffect(() => {
    const controle = new AbortController();
    consultaDias.current = controle;
    async function carregarDias() {
      if (!servicoSelecionado) {
        setDiasDisponiveis([]);
        return;
      }
      setCarregandoDias(true);
      setErroConfirmacao(null);
      try {
        const response = await listarDiasDisponiveis({
          prestador_id: prestadorId,
          servico_id: servicoSelecionado.id,
          mes: mesSelecionado,
        }, controle.signal);
        if (!controle.signal.aborted) {
          setDiasDisponiveis(response.dias.filter((dia) => dia.disponivel).map((dia) => dia.data));
        }
      } catch {
        if (!controle.signal.aborted) {
          setDiasDisponiveis([]);
          setErroConfirmacao('Não foi possível carregar os dias disponíveis.');
        }
      } finally {
        if (!controle.signal.aborted) setCarregandoDias(false);
      }
    }
    carregarDias();
    return () => controle.abort();
  }, [mesSelecionado, prestadorId, servicoSelecionado]);

  const carregarHorarios = useCallback(async (data: string, manterMensagem = false) => {
    if (!servicoSelecionado) return;
    consultaHorarios.current?.abort();
    const controle = new AbortController();
    consultaHorarios.current = controle;
    setCarregandoHorarios(true);
    setHorarios([]);
    setHorarioSelecionado(null);
    setPeriodoSelecionado(null);
    if (!manterMensagem) setErroConfirmacao(null);
    try {
      const response = await listarDisponibilidade({
        prestador_id: prestadorId,
        servico_id: servicoSelecionado.id,
        data,
      }, controle.signal);
      if (!controle.signal.aborted) setHorarios(response.horarios);
    } catch {
      if (!controle.signal.aborted) {
        setHorarios([]);
        setErroConfirmacao('Não foi possível carregar os horários disponíveis.');
      }
    } finally {
      if (!controle.signal.aborted) setCarregandoHorarios(false);
    }
  }, [prestadorId, servicoSelecionado]);

  function limparHorarios() {
    consultaHorarios.current?.abort();
    consultaHorarios.current = null;
    setCarregandoHorarios(false);
    setHorarios([]);
    setHorarioSelecionado(null);
    setPeriodoSelecionado(null);
  }

  function selecionarServico(servico: Servico) {
    if (servicoSelecionado?.id === servico.id) return;
    consultaDias.current?.abort();
    limparHorarios();
    setServicoSelecionado(servico);
    setMesSelecionado(getCurrentMonthKey());
    setDataSelecionada(null);
    setDiasDisponiveis([]);
    setErroConfirmacao(null);
  }

  function trocarMes(mes: string) {
    consultaDias.current?.abort();
    limparHorarios();
    setMesSelecionado(mes);
    setDiasDisponiveis([]);
    setDataSelecionada(null);
    setErroConfirmacao(null);
  }

  function selecionarData(data: string) {
    limparHorarios();
    setDataSelecionada(data);
    void carregarHorarios(data);
  }

  function voltar() {
    setErroConfirmacao(null);
    navigation.goBack();
  }

  async function confirmarAgendamento() {
    if (agendamentoConfirmado || enviando) return;
    if (!servicoSelecionado || !dataSelecionada || !horarioSelecionado
        || carregandoDias || carregandoHorarios
        || !horarios.some((horario) => horario.inicio === horarioSelecionado.inicio)) {
      setErroConfirmacao('Selecione serviço, data e horário para confirmar.');
      return;
    }
    setEnviando(true);
    setErroConfirmacao(null);
    const consultaNoEnvio = consultaHorarios.current;
    try {
      await criarAgendamento({
        prestador_id: prestadorId,
        servico_id: servicoSelecionado.id,
        inicio: horarioSelecionado.inicio,
      });
      setHorarios((atuais) => atuais.filter((horario) => horario.inicio !== horarioSelecionado.inicio));
      setHorarioSelecionado(null);
      setAgendamentoConfirmado(true);
    } catch (error) {
      if (isConflictError(error)) {
        if (consultaNoEnvio?.signal.aborted || consultaHorarios.current !== consultaNoEnvio) return;
        setErroConfirmacao('Este horário foi ocupado. Escolha outro horário disponível.');
        setHorarioSelecionado(null);
        await carregarHorarios(dataSelecionada, true);
        return;
      }
      setErroConfirmacao(extrairMensagemErro(
        error, 'Não foi possível confirmar o agendamento. Tente novamente.'
      ));
    } finally {
      setEnviando(false);
    }
  }

  const podeConfirmar = Boolean(servicoSelecionado && dataSelecionada && horarioSelecionado
    && !agendamentoConfirmado
    && !carregandoDias && !carregandoHorarios
    && horarios.some((horario) => horario.inicio === horarioSelecionado.inicio));
  const periodosDisponiveis = useMemo(() => PERIODOS.filter((periodo) =>
    horarios.some((horario) => periodoDoHorario(horario.inicio) === periodo.key)), [horarios]);
  const horariosVisiveis = useMemo(() => periodoSelecionado
    ? horarios.filter((horario) => periodoDoHorario(horario.inicio) === periodoSelecionado)
    : [], [horarios, periodoSelecionado]);

  useEffect(() => {
    if (!periodosDisponiveis.length) {
      setPeriodoSelecionado(null);
      return;
    }
    if (!periodoSelecionado || !periodosDisponiveis.some((periodo) => periodo.key === periodoSelecionado)) {
      setPeriodoSelecionado(periodosDisponiveis[0].key);
    }
  }, [periodoSelecionado, periodosDisponiveis]);
  const resumo = useMemo(() => {
    if (!prestador || !servicoSelecionado || !dataSelecionada || !horarioSelecionado) return null;
    return {
      prestador: prestador.nome_estab,
      servico: servicoSelecionado.nome,
      data: formatDateLabel(dataSelecionada),
      horario: formatTimeLabel(horarioSelecionado.inicio),
      preco: formatPrice(servicoSelecionado.preco),
      duracao: servicoSelecionado.duracao_min,
    };
  }, [dataSelecionada, horarioSelecionado, prestador, servicoSelecionado]);

  if (carregandoInicial) {
    return <View style={styles.loading}><LoadingIndicator text="Carregando agendamento..." /></View>;
  }

  if (erro || !prestador) {
    return (
      <View style={styles.loading}>
        <Card><Text style={styles.message}>{erro || 'Prestador não encontrado.'}</Text></Card>
      </View>
    );
  }

  function limparFluxo() {
    setAgendamentoConfirmado(false);
    setEtapa('servico');
    setServicoSelecionado(null);
    setDataSelecionada(null);
    setDiasDisponiveis([]);
    setHorarios([]);
    setHorarioSelecionado(null);
    setPeriodoSelecionado(null);
    setErroConfirmacao(null);
  }

  function abrirAgendamentos() {
    limparFluxo();
    const tabs = navigation.getParent<BottomTabNavigationProp<MainTabsParamList>>();
    navigation.popToTop();
    tabs?.navigate('Appointments');
  }

  function voltarAoEstabelecimento() {
    limparFluxo();
    navigation.goBack();
  }

  return (
    <View style={styles.screen}>
      <ScrollView ref={scrollRef} style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={[styles.hero, { paddingTop: desktop ? 44 : Math.max(insets.top, 56) }]}>
      <HeroGlows desktop={desktop} />
      <View style={styles.heroContent}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={voltar} style={styles.backButton}>
            <MaterialIcons name="chevron-left" size={26} color="#FFF" />
          </Pressable>
          <Text style={styles.title}>Agendar serviço</Text>
        </View>
        <Text style={styles.description}>Escolha o serviço, a data e o horário.</Text>
      </View>
      </View>
      <View style={[styles.sheet, desktop && styles.sheetDesktop]}>
      <View style={[styles.container, hasSidebar && styles.containerWithSidebar, desktop && styles.containerDesktop]}>

      <View style={styles.stepSection}>
        <View style={styles.stepHeading}>
          <View style={[styles.stepNumber, servicoSelecionado && styles.stepNumberComplete]}>
            <Text style={[styles.stepNumberText, servicoSelecionado && styles.stepNumberTextComplete]}>{servicoSelecionado ? '✓' : '1'}</Text>
          </View>
          <View style={styles.stepHeadingText}><Text style={styles.stepTitle}>Serviço</Text>
            <Text style={styles.stepHint}>Selecione o atendimento desejado.</Text></View>
          {etapa !== 'servico' ? <Pressable accessibilityRole="button" onPress={() => setEtapa('servico')} style={styles.editStep}>
            <Text style={styles.editStepText}>Alterar</Text>
          </Pressable> : null}
        </View>
        {etapa === 'servico' ? (
          <View style={styles.list}>
            {servicos.length === 0 ? (
              <View style={styles.infoCard}><Text style={styles.message}>Nenhum serviço disponível.</Text></View>
            ) : servicos.map((servico) => (
              <ServiceCard
                key={servico.id}
                servico={servico}
                selected={servicoSelecionado?.id === servico.id}
                onPress={() => selecionarServico(servico)}
                variant="booking"
              />
            ))}
          </View>
        ) : servicoSelecionado ? <View style={styles.selectionSummary}>
          <CatalogImage fotoUrl={servicoSelecionado.foto_url} kind="service" style={styles.selectionImage} />
          <View style={styles.selectionText}><Text style={styles.selectionTitle}>{servicoSelecionado.nome}</Text>
            <Text style={styles.selectionMeta}>{servicoSelecionado.duracao_min} min · {formatPrice(servicoSelecionado.preco)}</Text></View>
        </View> : null}
      </View>

      {servicoSelecionado && etapa !== 'servico' ? <View style={styles.stepSection}>
        <View style={styles.stepHeading}>
          <View style={[styles.stepNumber, dataSelecionada && styles.stepNumberComplete]}>
            <Text style={[styles.stepNumberText, dataSelecionada && styles.stepNumberTextComplete]}>{dataSelecionada ? '✓' : '2'}</Text>
          </View>
          <View style={styles.stepHeadingText}><Text style={styles.stepTitle}>Data</Text>
            <Text style={styles.stepHint}>Escolha o melhor dia para você.</Text></View>
          {etapa === 'horario' ? <Pressable accessibilityRole="button" onPress={() => { setEtapa('data'); setHorarioSelecionado(null); }} style={styles.editStep}>
            <Text style={styles.editStepText}>Alterar</Text>
          </Pressable> : null}
        </View>
        {etapa === 'data' ? <>
          {carregandoDias ? <LoadingIndicator text="Carregando dias disponíveis..." /> : null}
          <MonthlyAvailabilityCalendar
            compact
            mes={mesSelecionado}
            diasDisponiveis={diasDisponiveis}
            dataSelecionada={dataSelecionada}
            onChangeMes={trocarMes}
            onSelectDate={selecionarData}
            variant="customer"
          />
          {erroConfirmacao ? <View style={styles.errorCard}><Text style={styles.errorText}>{erroConfirmacao}</Text></View> : null}
        </> : dataSelecionada ? <View style={styles.selectionSummary}>
          <View style={styles.calendarBadge}><Image source={require('../assets/icons/calendar-v4.png')} style={styles.calendarImage} /></View>
          <View style={styles.selectionText}><Text style={styles.selectionTitle}>{formatWeekDay(dataSelecionada)}</Text>
            <Text style={styles.selectionMeta}>{formatDateLabel(dataSelecionada)}</Text></View>
        </View> : null}
      </View> : null}

      {etapa === 'horario' && servicoSelecionado && dataSelecionada ? (
        <View style={styles.stepSection}>
          <View style={styles.stepHeading}>
            <View style={[styles.stepNumber, horarioSelecionado && styles.stepNumberComplete]}>
              <Text style={[styles.stepNumberText, horarioSelecionado && styles.stepNumberTextComplete]}>{horarioSelecionado ? '✓' : '3'}</Text>
            </View>
            <View style={styles.stepHeadingText}><Text style={styles.stepTitle}>Horário</Text>
              <Text style={styles.stepHint}>Selecione um dos horários disponíveis.</Text></View>
          </View>
          {carregandoHorarios ? <LoadingIndicator text="Carregando horarios..." />
            : horarios.length === 0 ? (
              <View style={styles.infoCard}><Text style={styles.message}>Nenhum horário disponível para esta data.</Text></View>
            ) : (
              <>
              <View style={styles.periodFilters} accessibilityRole="tablist">
                {periodosDisponiveis.map((periodo) => {
                  const ativo = periodoSelecionado === periodo.key;
                  return <Pressable key={periodo.key} accessibilityRole="tab" accessibilityState={{ selected: ativo }}
                    onPress={() => { setPeriodoSelecionado(periodo.key); setHorarioSelecionado(null); }}
                    style={[styles.periodFilter, ativo && styles.periodFilterActive]}>
                    <Text style={[styles.periodFilterText, ativo && styles.periodFilterTextActive]}>{periodo.label}</Text>
                  </Pressable>;
                })}
              </View>
              <View style={styles.timeGrid}>
                {horariosVisiveis.map((horario) => {
                  const selected = horarioSelecionado?.inicio === horario.inicio;
                  return (
                    <Card key={horario.inicio} onPress={() => setHorarioSelecionado(horario)}
                      style={[styles.timeChip, tablet && styles.timeChipTablet, desktop && styles.timeChipDesktop,
                        selected && styles.timeChipSelected]}>
                      <Text style={[styles.timeText, selected && styles.timeTextSelected]}>{formatTimeLabel(horario.inicio)}</Text>
                    </Card>
                  );
                })}
              </View>
              </>
            )}
          {resumo ? (
            <View style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.reviewIcon}><MaterialIcons name="event-available" size={24} color={customerTheme.v4.primary} /></View>
                <View style={styles.reviewHeaderText}>
                  <Text style={styles.reviewEyebrow}>RESUMO DO AGENDAMENTO</Text>
                  <Text style={styles.reviewTitle}>Confirme antes de continuar</Text>
                </View>
              </View>
              <View style={styles.reviewDetails}>
                <View style={styles.reviewRow}>
                  <MaterialIcons name="content-cut" size={20} color="#FFF" />
                  <View style={styles.reviewRowText}><Text style={styles.reviewLabel}>Serviço</Text>
                    <Text style={styles.reviewText}>{resumo.servico}</Text>
                    <Text style={styles.reviewSupporting}>{resumo.prestador}</Text></View>
                </View>
                <View style={styles.reviewDivider} />
                <View style={styles.reviewRow}>
                  <MaterialIcons name="calendar-today" size={20} color="#FFF" />
                  <View style={styles.reviewRowText}><Text style={styles.reviewLabel}>Data e horário</Text>
                    <Text style={styles.reviewText}>{resumo.data}, às {resumo.horario}</Text></View>
                </View>
              </View>
              <View style={styles.reviewFooter}>
                <View><Text style={styles.reviewFooterLabel}>Valor</Text><Text style={styles.reviewValue}>{resumo.preco}</Text></View>
                <View style={styles.reviewDuration}><MaterialIcons name="schedule" size={18} color="#FFF" />
                  <Text style={styles.reviewDurationText}>{resumo.duracao} min</Text></View>
              </View>
            </View>
          ) : (
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Escolha o melhor horário</Text>
              <Text style={styles.infoText}>O horário ficará reservado após a confirmação.</Text>
            </View>
          )}
          {erroConfirmacao ? <View style={styles.errorCard}><Text style={styles.errorText}>{erroConfirmacao}</Text></View> : null}
        </View>
      ) : null}
      <View style={styles.actionArea}>
        {servicoSelecionado && !resumo ? <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>1 serviço selecionado</Text>
          <Text style={styles.summaryValue}>{formatPrice(servicoSelecionado.preco)}</Text>
        </View> : null}
        {etapa === 'servico' ? <Button title="Continuar" disabled={!servicoSelecionado} onPress={() => setEtapa('data')} style={[styles.primaryButton, tablet && styles.primaryButtonWide]} /> : null}
        {etapa === 'data' ? <Button title="Ver horários" disabled={!dataSelecionada || carregandoDias || carregandoHorarios}
          loading={carregandoHorarios} onPress={() => setEtapa('horario')} style={[styles.primaryButton, tablet && styles.primaryButtonWide]} /> : null}
        {etapa === 'horario' ? <Button title="Confirmar agendamento" onPress={confirmarAgendamento} loading={enviando}
          disabled={!podeConfirmar || enviando} style={[styles.primaryButton, tablet && styles.primaryButtonWide]} /> : null}
      </View>
      </View>
      </View>
      </ScrollView>

      <Modal
        transparent
        animationType="fade"
        visible={agendamentoConfirmado}
        onRequestClose={voltarAoEstabelecimento}
      >
        <View style={styles.modalOverlay}>
          <CustomerFeedbackCard kind="success" title="Agendamento confirmado!"
            description="Você pode acompanhá-lo na aba Agenda.">
            <Pressable accessibilityRole="button" accessibilityLabel="Ver agendamentos"
              onPress={abrirAgendamentos} style={styles.successPrimaryButton}>
              <Text style={styles.successPrimaryText}>Ver agendamentos</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={voltarAoEstabelecimento}
              style={styles.successSecondaryButton}
            >
              <Text style={styles.successSecondaryText}>Voltar ao estabelecimento</Text>
            </Pressable>
          </CustomerFeedbackCard>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: customerTheme.v4.bg, flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  hero: { backgroundColor: customerTheme.v4.primary, height: 179, overflow: 'hidden' },
  heroContent: { alignSelf: 'center', maxWidth: 1104, paddingHorizontal: 20, width: '100%' },
  sheet: { backgroundColor: customerTheme.v4.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, flex: 1, marginTop: -28, paddingTop: 28 },
  sheetDesktop: { borderTopLeftRadius: 40, borderTopRightRadius: 40, marginTop: -40, paddingTop: 40 },
  loading: { backgroundColor: customerTheme.v4.bg, flex: 1, justifyContent: 'center', padding: 20 },
  container: {
    alignSelf: 'center', flexGrow: 1, gap: 12, maxWidth: 560, paddingBottom: 160,
    paddingHorizontal: 20, width: '100%',
  },
  containerWithSidebar: { paddingBottom: 32 },
  containerDesktop: { maxWidth: 820, paddingHorizontal: 20 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12, height: 44 },
  backButton: {
    alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 22,
    height: 44, justifyContent: 'center', width: 44,
  },
  title: { color: '#FFF', flex: 1, fontFamily: customerTheme.v4.fontDisplay, fontSize: 24 },
  description: { color: '#FFF', fontFamily: customerTheme.v4.fontBody, fontSize: 16, marginLeft: 56, marginTop: 8 },
  stepSection: { gap: 14 },
  stepHeading: { alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 48 },
  stepNumber: { alignItems: 'center', backgroundColor: customerTheme.v4.lilac, borderRadius: 18, height: 36, justifyContent: 'center', width: 36 },
  stepNumberComplete: { backgroundColor: customerTheme.v4.primary },
  stepNumberText: { color: customerTheme.v4.primary, fontFamily: customerTheme.v4.fontBodyBold, fontSize: 15 },
  stepNumberTextComplete: { color: '#FFF' },
  stepHeadingText: { flex: 1, minWidth: 0 },
  stepTitle: { color: customerTheme.v4.text, fontFamily: customerTheme.v4.fontDisplay, fontSize: 21, lineHeight: 25 },
  stepHint: { color: customerTheme.v4.textMuted, fontFamily: customerTheme.v4.fontBody, fontSize: 14, lineHeight: 19 },
  editStep: { backgroundColor: customerTheme.v4.lilac, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9 },
  editStepText: { color: customerTheme.v4.primary, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 14 },
  selectionSummary: { alignItems: 'center', backgroundColor: '#FFF', borderRadius: 20, flexDirection: 'row', gap: 12, minHeight: 72, padding: 12, ...customerTheme.shadow },
  selectionImage: { borderRadius: 14, height: 48, width: 48 },
  selectionText: { flex: 1, gap: 2, minWidth: 0 },
  selectionTitle: { color: customerTheme.v4.text, fontFamily: customerTheme.v4.fontDisplay, fontSize: 17, lineHeight: 21 },
  selectionMeta: { color: customerTheme.v4.textMuted, fontFamily: customerTheme.v4.fontBody, fontSize: 14, lineHeight: 19 },
  list: { gap: 12 },
  summaryRow: {
    alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', minHeight: 40,
  },
  summaryLabel: { color: customerTheme.v4.textMuted, fontFamily: customerTheme.v4.fontBody, fontSize: 15 },
  summaryValue: { color: customerTheme.v4.text, fontFamily: customerTheme.v4.fontDisplay, fontSize: 23 },
  actionArea: { gap: 8, marginTop: 6, width: '100%' },
  primaryButton: { backgroundColor: customerTheme.v4.primary, borderRadius: 28, height: 56, marginTop: 2, ...customerTheme.shadow },
  primaryButtonWide: { alignSelf: 'flex-end', maxWidth: 260, width: '100%' },
  modalOverlay: {
    alignItems: 'center', backgroundColor: 'rgba(46, 10, 87, 0.62)', flex: 1,
    justifyContent: 'center', paddingHorizontal: 30,
  },
  successPrimaryButton: {
    alignItems: 'center', backgroundColor: customerTheme.v4.primary, borderRadius: 28,
    height: 56, justifyContent: 'center', width: '100%',
    shadowColor: customerTheme.v4.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.32, shadowRadius: 8,
  },
  successPrimaryText: { color: '#FFF', fontFamily: customerTheme.v4.fontBodySemi, fontSize: 17 },
  successSecondaryButton: {
    alignItems: 'center', backgroundColor: customerTheme.v4.lilac, borderRadius: 28,
    height: 48, justifyContent: 'center', width: '100%',
  },
  successSecondaryText: {
    color: customerTheme.v4.primary, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 16,
  },
  calendarBadge: { alignItems: 'center', backgroundColor: customerTheme.v4.lilac, borderRadius: 24, height: 48, justifyContent: 'center', width: 48 },
  calendarImage: { height: 24, width: 24 },
  periodFilters: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center' },
  periodFilter: { alignItems: 'center', backgroundColor: '#FFF', borderColor: customerTheme.v4.border, borderRadius: 22,
    borderWidth: 1, flex: 1, height: 44, justifyContent: 'center', maxWidth: 140, paddingHorizontal: 10 },
  periodFilterActive: { backgroundColor: customerTheme.v4.primary, borderColor: customerTheme.v4.primary },
  periodFilterText: { color: customerTheme.v4.textMuted, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 14 },
  periodFilterTextActive: { color: '#FFF' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  timeChip: {
    alignItems: 'center', backgroundColor: '#FFF', borderColor: customerTheme.v4.border, borderRadius: 16,
    borderWidth: 1, height: 54, justifyContent: 'center', padding: 0, width: '30.9%',
  },
  timeChipTablet: { width: '23%' },
  timeChipDesktop: { width: '18%' },
  timeChipSelected: { backgroundColor: customerTheme.v4.primary, borderColor: customerTheme.v4.primary },
  timeText: { color: customerTheme.v4.text, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 17 },
  timeTextSelected: { color: '#FFF' },
  infoCard: {
    backgroundColor: customerTheme.colors.surface, borderRadius: customerTheme.radius.card,
    gap: 3, padding: 14, ...customerTheme.shadow,
  },
  reviewCard: {
    backgroundColor: customerTheme.v4.primaryDeep, borderRadius: 24,
    gap: 16, marginTop: 10, overflow: 'hidden', padding: 18, ...customerTheme.shadow,
  },
  reviewHeader: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  reviewIcon: { alignItems: 'center', backgroundColor: customerTheme.v4.lilac, borderRadius: 22, height: 44, justifyContent: 'center', width: 44 },
  reviewHeaderText: { flex: 1, gap: 2, minWidth: 0 },
  reviewEyebrow: { color: customerTheme.v4.lilac, fontFamily: customerTheme.v4.fontBodyBold, fontSize: 11, letterSpacing: 1 },
  reviewTitle: { color: '#FFF', fontFamily: customerTheme.v4.fontDisplay, fontSize: 20, lineHeight: 24 },
  reviewDetails: { backgroundColor: 'rgba(255,255,255,0.10)', borderRadius: 18, paddingHorizontal: 14 },
  reviewRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 12, paddingVertical: 13 },
  reviewRowText: { flex: 1, gap: 2, minWidth: 0 },
  reviewLabel: { color: customerTheme.v4.lilac, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 13 },
  reviewText: { color: '#FFF', fontFamily: customerTheme.v4.fontBodyBold, fontSize: 16, lineHeight: 21 },
  reviewSupporting: { color: 'rgba(255,255,255,0.76)', fontFamily: customerTheme.v4.fontBody, fontSize: 14, lineHeight: 19 },
  reviewDivider: { backgroundColor: 'rgba(255,255,255,0.16)', height: 1 },
  reviewFooter: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' },
  reviewFooterLabel: { color: customerTheme.v4.lilac, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 13 },
  reviewValue: { color: '#FFF', fontFamily: customerTheme.v4.fontDisplay, fontSize: 24, lineHeight: 28 },
  reviewDuration: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 18, flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  reviewDurationText: { color: '#FFF', fontFamily: customerTheme.v4.fontBodySemi, fontSize: 14 },
  infoTitle: { color: customerTheme.v4.text, fontFamily: customerTheme.v4.fontBodySemi, fontSize: 15 },
  infoText: { color: customerTheme.v4.textMuted, fontFamily: customerTheme.v4.fontBody, fontSize: 14, lineHeight: 19 },
  message: { color: customerTheme.colors.textSecondary, fontSize: 13 },
  errorCard: { backgroundColor: customerTheme.colors.dangerSurface, borderRadius: customerTheme.radius.card, padding: 14 },
  errorText: { color: customerTheme.colors.danger, fontSize: 13 },
});
