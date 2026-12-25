import React, { useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, Pressable, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { supabase } from './src/lib/supabase';

type Role = 'client' | 'rider';
type Tab = 'home' | 'orders' | 'profile';

const copy = {
  client: {
    title: 'Vos livraisons, simplement.',
    subtitle: 'Envoyez un colis à Dakar en quelques étapes.',
    primary: 'Demander une livraison',
    items: ['Adresse de retrait et destination', 'Estimation du prix avant confirmation', 'Suivi des étapes de livraison', 'Confirmation de réception sécurisée'],
  },
  rider: {
    title: 'Vos courses, en toute clarté.',
    subtitle: 'Gérez votre disponibilité et vos livraisons.',
    primary: 'Voir mes offres',
    items: ['Compte livreur soumis à validation', 'Disponibilité contrôlée', 'Offres avec délai d’acceptation', 'Confirmation de collecte et de livraison'],
  },
};

export default function App() {
  const [role, setRole] = useState<Role>('client');
  const [tab, setTab] = useState<Tab>('home');
  const current = copy[role];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.logo}>YOBBU<Text style={styles.logoAccent}>KO</Text></Text>
          <Text style={styles.caption}>LA LIVRAISON, SIMPLEMENT.</Text>
        </View>

        <View style={styles.switcher}>
          <Pressable onPress={() => { setRole('client'); setTab('home'); }} style={[styles.switch, role === 'client' && styles.switchActive]}>
            <Text style={[styles.switchText, role === 'client' && styles.switchTextActive]}>Client</Text>
          </Pressable>
          <Pressable onPress={() => { setRole('rider'); setTab('home'); }} style={[styles.switch, role === 'rider' && styles.switchActive]}>
            <Text style={[styles.switchText, role === 'rider' && styles.switchTextActive]}>Livreur</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{role === 'client' ? 'ESPACE CLIENT' : 'ESPACE LIVREUR'}</Text>
          <Text style={styles.title}>{tab === 'home' ? current.title : tab === 'orders' ? 'Historique' : 'Mon profil'}</Text>
          <Text style={styles.subtitle}>{tab === 'home' ? current.subtitle : 'Cette rubrique sera connectée à votre compte YOBBUKO.'}</Text>
          {tab === 'home' && <Pressable style={styles.cta} onPress={() => setTab('orders')}><Text style={styles.ctaText}>{current.primary}</Text></Pressable>}
        </View>

        <Text style={styles.sectionTitle}>{tab === 'home' ? 'Ce que vous pouvez faire' : 'À venir dans cette rubrique'}</Text>
        {(tab === 'home' ? current.items : ['Connexion sécurisée par téléphone', 'Données synchronisées avec le backend Supabase', 'Historique personnel et informations de compte']).map((item) => (
          <View key={item} style={styles.listItem}><View style={styles.dot} /><Text style={styles.listText}>{item}</Text></View>
        ))}

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Version de développement</Text>
          <Text style={styles.noticeText}>{supabase ? 'Configuration Supabase détectée. Les parcours nécessitent encore les fonctions serveur et les tests de sécurité.' : 'Backend non configuré dans cet environnement. Ajoutez les variables du fichier .env.example pour connecter un projet Supabase.'}</Text>
        </View>

        <View style={styles.bottom}>
          {(['home', 'orders', 'profile'] as Tab[]).map((item) => (
            <Pressable key={item} onPress={() => setTab(item)} style={styles.navItem}>
              <Text style={[styles.navText, tab === item && styles.navActive]}>{item === 'home' ? 'Accueil' : item === 'orders' ? 'Livraisons' : 'Profil'}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F4F7F6' },
  container: { padding: 22, paddingBottom: 38 },
  header: { marginTop: 18, marginBottom: 26 },
  logo: { color: '#142B3B', fontSize: 27, fontWeight: '900', letterSpacing: 2 },
  logoAccent: { color: '#12A89D' },
  caption: { color: '#667780', fontSize: 10, letterSpacing: 2, marginTop: 5, fontWeight: '700' },
  switcher: { flexDirection: 'row', backgroundColor: '#E4ECEA', borderRadius: 14, padding: 4, marginBottom: 22 },
  switch: { flex: 1, padding: 12, alignItems: 'center', borderRadius: 11 },
  switchActive: { backgroundColor: '#FFFFFF' },
  switchText: { color: '#667780', fontWeight: '700' },
  switchTextActive: { color: '#142B3B' },
  hero: { backgroundColor: '#142B3B', padding: 22, borderRadius: 22, marginBottom: 28 },
  eyebrow: { color: '#7CD6CC', fontSize: 10, letterSpacing: 1.5, fontWeight: '800' },
  title: { color: '#FFFFFF', fontSize: 29, lineHeight: 34, fontWeight: '900', marginTop: 12 },
  subtitle: { color: '#C4D3D8', fontSize: 14, lineHeight: 21, marginTop: 10 },
  cta: { backgroundColor: '#12A89D', borderRadius: 12, padding: 15, alignItems: 'center', marginTop: 22 },
  ctaText: { color: '#FFFFFF', fontWeight: '900' },
  sectionTitle: { color: '#142B3B', fontSize: 18, fontWeight: '900', marginBottom: 14 },
  listItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#12A89D', marginRight: 12 },
  listText: { color: '#405664', fontSize: 14, flex: 1 },
  notice: { backgroundColor: '#FFF3D4', padding: 15, borderRadius: 13, marginTop: 24 },
  noticeTitle: { color: '#755100', fontWeight: '900', marginBottom: 5 },
  noticeText: { color: '#755100', fontSize: 12, lineHeight: 18 },
  bottom: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 22, marginTop: 20, borderTopWidth: 1, borderTopColor: '#DCE6E4' },
  navItem: { padding: 8 },
  navText: { color: '#7B8C92', fontWeight: '700', fontSize: 12 },
  navActive: { color: '#12A89D' },
});
