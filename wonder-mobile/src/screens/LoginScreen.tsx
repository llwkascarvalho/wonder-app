import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '../components/Button';
import { HeroGlows } from '../components/customer/HeroGlows';
import { Logo } from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';
import { customerTheme } from '../styles/customerTheme';

const C = customerTheme.v4;
const benefits: Array<{ icon: keyof typeof Ionicons.glyphMap; title: string }> = [
  { icon: 'calendar-outline', title: 'Agendamento simples' },
  { icon: 'notifications-outline', title: 'Acompanhe seus horários' },
  { icon: 'star-outline', title: 'Profissionais avaliados' },
];

export function LoginScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const desktop = width >= 900;
  const compactDesktop = desktop && height < 760;
  const compactMobile = !desktop && height < 720;
  const heroInset = width >= 1280 ? 96 : width >= 1100 ? 72 : 48;
  const { demoModeEnabled, signInDemo, signIn, token, error: sessionError, retryProfile, signOut } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setLoading(true);
    setError(null);
    try { await signIn(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível concluir o login.'); }
    finally { setLoading(false); }
  }

  const feedback = error || sessionError;
  return <View style={[styles.screen, desktop && styles.screenDesktop]}>
    <View style={[
      styles.hero,
      desktop && styles.heroDesktop,
      compactMobile && styles.heroCompact,
      !desktop && { paddingTop: Math.max(insets.top, compactMobile ? 12 : 20) + (compactMobile ? 24 : 48) },
    ]}>
      <HeroGlows desktop={desktop} />
      <View style={[styles.brand, desktop && styles.brandDesktop, desktop && { left: heroInset }, compactDesktop && styles.brandDesktopCompact]}>
        <Image source={require('../../assets/wonder-logo.png')} resizeMode="contain" tintColor="#FFFFFF" style={[styles.logoMark, compactMobile && styles.logoMarkCompact]} />
        <Logo size={desktop ? 34 : 31} color="#FFFFFF" />
      </View>

      {desktop ? <View style={[styles.heroCopy, { left: heroInset, right: Math.max(40, heroInset - 16) }, compactDesktop && styles.heroCopyCompact]}>
        <Text style={styles.eyebrowLight}>BEM-VINDO AO WONDER</Text>
        <Text style={[styles.heroTitle, compactDesktop && styles.heroTitleCompact]}>Seu cuidado,{`\n`}do seu jeito.</Text>
        <Text style={[styles.heroSubtitle, compactDesktop && styles.heroSubtitleCompact]}>Encontre profissionais, escolha seus serviços e agende com praticidade.</Text>
        <View style={[styles.benefits, compactDesktop && styles.benefitsCompact]}>{benefits.map((benefit) => <View key={benefit.title} style={styles.benefit}>
          <View style={styles.benefitIcon}><Ionicons name={benefit.icon} color="#FFFFFF" size={25} /></View>
          <View style={styles.benefitCopy}><Text style={styles.benefitTitle}>{benefit.title}</Text></View>
        </View>)}</View>
      </View> : null}
    </View>

    <View style={[styles.panel, compactMobile && styles.panelCompact, desktop && styles.panelDesktop]}>
      <ScrollView bounces={false} contentContainerStyle={[styles.panelScroll, compactMobile && styles.panelScrollCompact, desktop && styles.panelScrollDesktop, compactDesktop && styles.panelScrollDesktopCompact]} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <Text style={styles.eyebrow}>ACESSO WONDER</Text>
          <Text style={styles.title}>Tudo pronto para cuidar de você.</Text>
          <Text style={styles.subtitle}>Entre na sua conta ou crie uma nova para encontrar serviços e gerenciar seus agendamentos.</Text>

          {feedback ? <View style={styles.alert} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" color={C.danger} size={22} />
            <View style={styles.alertCopy}><Text style={styles.alertTitle}>Não foi possível acessar</Text><Text style={styles.alertText}>{feedback}</Text></View>
          </View> : null}

          <View style={styles.actions}>
            {token ? <>
              <Button appearance="customer" title="Tentar novamente" onPress={retryProfile} size="lg" />
              <Button appearance="customer" title="Sair desta conta" onPress={signOut} variant="outline" size="lg" />
            </> : <Button appearance="customer" title="Entrar ou criar conta" loading={loading} onPress={handleLogin} size="lg" style={styles.primaryButton} />}
            {demoModeEnabled ? <Button appearance="customer" title="Continuar em demonstração" onPress={signInDemo} variant="outline" size="lg" /> : null}
          </View>

          <View style={styles.securityNote}>
            <View style={styles.securityIcon}><Ionicons name="shield-checkmark-outline" color={C.primary} size={19} /></View>
            <Text style={styles.securityText}>Acesso seguro. Seus dados de login são protegidos pelo Keycloak.</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  </View>;
}

const shadowButton = Platform.OS === 'web'
  ? ({ boxShadow: C.shadowButton } as any)
  : { elevation: 5, shadowColor: C.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.28, shadowRadius: 16 };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  screenDesktop: { flexDirection: 'row', backgroundColor: C.surface },
  hero: { height: 250, overflow: 'hidden', position: 'relative', backgroundColor: C.primary, alignItems: 'center' },
  heroDesktop: { width: '50%', height: '100%', alignItems: 'stretch' },
  heroCompact: { height: 210 },
  brand: { zIndex: 2, alignItems: 'center' },
  brandDesktop: { position: 'absolute', top: 68, alignItems: 'center' },
  brandDesktopCompact: { top: 32 },
  logoMark: { width: 82, height: 72, marginBottom: -7 },
  logoMarkCompact: { width: 66, height: 57 },
  heroCopy: { zIndex: 2, position: 'absolute', top: '31%' },
  heroCopyCompact: { top: 168 },
  eyebrowLight: { color: '#D9B9FF', fontFamily: C.fontBodyBold, fontSize: 11, letterSpacing: 1.5, marginBottom: 18 },
  heroTitle: { color: '#FFFFFF', fontFamily: C.fontDisplay, fontSize: 64, letterSpacing: -1.8, lineHeight: 63 },
  heroTitleCompact: { fontSize: 48, lineHeight: 47 },
  heroSubtitle: { color: C.lilac, fontFamily: C.fontBody, fontSize: 18, lineHeight: 27, maxWidth: 560, marginTop: 22, marginBottom: 34 },
  heroSubtitleCompact: { fontSize: 16, lineHeight: 23, marginTop: 14, marginBottom: 18 },
  benefits: { width: '100%', maxWidth: 520, gap: 26 },
  benefitsCompact: { gap: 17 },
  benefit: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  benefitIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.12)' },
  benefitCopy: { gap: 2 },
  benefitTitle: { color: '#FFFFFF', fontFamily: C.fontBodyBold, fontSize: 16 },
  panel: { flex: 1, zIndex: 3, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden', backgroundColor: C.bg },
  panelCompact: { marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  panelDesktop: { width: '50%', marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0, backgroundColor: C.surface },
  panelScroll: { flexGrow: 1, justifyContent: 'flex-start', paddingHorizontal: 24, paddingTop: 38, paddingBottom: 42 },
  panelScrollCompact: { justifyContent: 'flex-start', paddingTop: 26, paddingBottom: 28 },
  panelScrollDesktop: { justifyContent: 'center', paddingHorizontal: 64, paddingVertical: 72 },
  panelScrollDesktopCompact: { paddingVertical: 32 },
  content: { width: '100%', maxWidth: 420, alignSelf: 'center' },
  eyebrow: { color: C.violet, fontFamily: C.fontBodyBold, fontSize: 11, letterSpacing: 1.5, marginBottom: 10 },
  title: { color: C.text, fontFamily: C.fontDisplay, fontSize: 32, lineHeight: 35, letterSpacing: -0.7 },
  subtitle: { color: C.textMuted, fontFamily: C.fontBody, fontSize: 16, lineHeight: 23, marginTop: 12, marginBottom: 28 },
  actions: { gap: 12 },
  primaryButton: shadowButton,
  securityNote: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, padding: 14, borderRadius: 16, backgroundColor: C.lilac },
  securityIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  securityText: { flex: 1, color: C.textMuted, fontFamily: C.fontBody, fontSize: 13, lineHeight: 18 },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 20, padding: 14, borderRadius: 16, backgroundColor: '#FDE7EA' },
  alertCopy: { flex: 1, gap: 2 },
  alertTitle: { color: C.danger, fontFamily: C.fontBodyBold, fontSize: 14 },
  alertText: { color: C.danger, fontFamily: C.fontBody, fontSize: 13, lineHeight: 18 },
});
