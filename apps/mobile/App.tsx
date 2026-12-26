import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, KeyboardAvoidingView, Platform, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import * as Location from 'expo-location';
import MapView, { Marker, type MapPressEvent } from 'react-native-maps';
import { supabase, isSupabaseConfigured } from './src/lib/supabase';
import { createDelivery, issueDeliveryPin, listCustomerDeliveries, listRiderDeliveries, requestQuote, retryDeliveryDispatch } from './src/lib/deliveryApi';
import type { Delivery, Profile, Quote } from './src/types';

const C = { navy: '#142B3B', teal: '#12A89D', paper: '#F4F7F6', ink: '#203846', muted: '#647783', line: '#DCE6E4', white: '#FFFFFF' };
const money = (n: number) => Math.round(n).toLocaleString('fr-FR') + ' FCFA';
const parseCoordinate = (value: string) => Number(value.trim().replace(',', '.'));
const hasValidCoordinates = (lat: string, lng: string) => {
  const latitude = parseCoordinate(lat);
  const longitude = parseCoordinate(lng);
  return Boolean(lat.trim() && lng.trim() && Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180);
};
const statuses: Record<string, string> = {
  pending: 'Recherche d’un livreur', assigned: 'Livreur proposé', accepted: 'Course acceptée',
  picked_up: 'Colis récupéré · en route', delivered: 'Livrée', cancelled: 'Annulée', failed: 'À vérifier'
};
const errText = (e: unknown) => {
  const message = (e as Error)?.message || 'Une erreur inattendue est survenue.';
  if (message.includes('outside an active service zone')) return 'Cette adresse est en dehors de la zone actuellement desservie.';
  if (message.includes('Dropoff is outside the pickup service zone')) return 'La destination est en dehors de la zone pilote actuellement desservie.';
  if (message.includes('Fare rules are not configured')) return 'Les tarifs de cette zone ne sont pas encore configurés.';
  if (message.includes('Pickup and dropoff')) return 'Vérifiez les adresses de retrait et de destination.';
  return message;
};

function Brand({ inverse = false }: { inverse?: boolean }) {
  return <View><Text style={[s.logo, inverse && { color: C.white }]}>YOBBU<Text style={{ color: C.teal }}>KO</Text></Text><Text style={[s.tagline, inverse && { color: '#C4D3D8' }]}>LA LIVRAISON, SIMPLEMENT.</Text></View>;
}
function Field(p: { label: string; value: string; onChangeText: (v: string) => void; placeholder?: string; keyboardType?: 'default' | 'phone-pad' | 'numeric' | 'decimal-pad'; multiline?: boolean }) {
  return <View style={s.field}><Text style={s.label}>{p.label}</Text><TextInput style={[s.input, p.multiline && s.multiline]} value={p.value} onChangeText={p.onChangeText} placeholder={p.placeholder} placeholderTextColor="#98A6AC" keyboardType={p.keyboardType || 'default'} multiline={p.multiline} autoCapitalize="none" /></View>;
}
function Button(p: { title: string; onPress: () => void; secondary?: boolean; danger?: boolean; busy?: boolean; disabled?: boolean }) {
  return <TouchableOpacity onPress={p.onPress} disabled={p.busy || p.disabled} style={[s.button, p.secondary && s.buttonSecondary, p.danger && s.buttonDanger, (p.busy || p.disabled) && s.disabled]}>{p.busy ? <ActivityIndicator color={p.secondary ? C.navy : C.white} /> : <Text style={[s.buttonText, p.secondary && s.buttonSecondaryText, p.danger && s.buttonDangerText]}>{p.title}</Text>}</TouchableOpacity>;
}
function Card(p: { title: string; children: React.ReactNode }) {
  return <View style={s.card}><Text style={s.cardTitle}>{p.title}</Text>{p.children}</View>;
}
function Notice({ children }: { children: React.ReactNode }) { return <Text style={s.notice}>{children}</Text>; }

function AuthScreen() {
  const [phone, setPhone] = useState('+221');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function sendCode() {
    if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) return setMessage('Entrez un numéro au format international, par exemple +221771234567.');
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: phone.trim(), options: { data: { full_name: name.trim() || 'Client YOBBUKO' } } });
      if (error) throw error;
      setSent(true); setMessage('Code envoyé par SMS. Saisissez les 6 chiffres reçus.');
    } catch (e) { setMessage(errText(e)); }
    finally { setBusy(false); }
  }
  async function verify() {
    if (!/^\d{6}$/.test(otp.trim())) return setMessage('Le code doit contenir 6 chiffres.');
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: 'sms' });
      if (error) throw error;
    } catch (e) { setMessage(errText(e)); }
    finally { setBusy(false); }
  }
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={s.auth} keyboardShouldPersistTaps="handled">
    <Brand />
    <Text style={s.hero}>Vos livraisons, simplement.</Text>
    <Text style={s.sub}>Connectez-vous avec votre numéro de téléphone pour demander ou effectuer une livraison à Dakar.</Text>
    <Card title="Connexion sécurisée">
      {!sent ? <><Field label="NOM COMPLET (FACULTATIF)" value={name} onChangeText={setName} placeholder="Votre nom" /><Field label="TÉLÉPHONE" value={phone} onChangeText={setPhone} placeholder="+221771234567" keyboardType="phone-pad" /><Button title="Recevoir mon code SMS" onPress={sendCode} busy={busy} /></>
      : <><Text style={s.help}>Code envoyé au {phone}</Text><Field label="CODE À 6 CHIFFRES" value={otp} onChangeText={setOtp} placeholder="123456" keyboardType="numeric" /><Button title="Vérifier et continuer" onPress={verify} busy={busy} /><Button title="Modifier le numéro" onPress={() => { setSent(false); setOtp(''); }} secondary /></>}
      {!!message && <Text style={s.message}>{message}</Text>}
    </Card>
    <Text style={s.foot}>En continuant, vous acceptez l’utilisation de votre numéro pour sécuriser votre compte et vous transmettre les informations relatives à vos livraisons.</Text>
  </ScrollView></KeyboardAvoidingView>;
}

function CustomerHome({ profile }: { profile: Profile }) {
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [mapPoint, setMapPoint] = useState<'pickup' | 'dropoff'>('pickup');
  const [pLat, setPLat] = useState('');
  const [pLng, setPLng] = useState('');
  const [dLat, setDLat] = useState('');
  const [dLng, setDLng] = useState('');
  const [category, setCategory] = useState<'small_parcel' | 'document' | 'medium_parcel'>('small_parcel');
  const [recipient, setRecipient] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [note, setNote] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [orders, setOrders] = useState<Delivery[]>([]);
  const [tracking, setTracking] = useState<Record<string, { rider_latitude: number | null; rider_longitude: number | null; rider_location_updated_at: string | null }>>({});
  const [pins, setPins] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const trackingLoading = useRef(false);
  const trackingRefreshPending = useRef(false);
  const refreshSequence = useRef(0);

  async function refresh() {
    const request = ++refreshSequence.current;
    try {
      const latestOrders = await listCustomerDeliveries(profile.id);
      // Realtime events and manual refreshes can overlap; only the newest result wins.
      if (request === refreshSequence.current) setOrders(latestOrders);
    } catch (error) {
      // An obsolete request must not surface an error after a newer refresh succeeds.
      if (request === refreshSequence.current) throw error;
    }
  }
  useEffect(() => { void refresh().catch(e => setMessage(errText(e))); }, [profile.id]);
  useEffect(() => {
    let active = true;
    const loadTracking = async () => {
      // Queue a fresh pass if orders change while a previous tracking poll is in flight.
      if (trackingLoading.current) {
        trackingRefreshPending.current = true;
        return;
      }
      trackingLoading.current = true;
      try {
        const moving = orders.filter(o => o.rider_id && ['assigned', 'accepted', 'picked_up'].includes(o.status));
        const results = await Promise.all(moving.map(async o => {
          try {
            const { data, error } = await supabase.rpc('get_delivery_tracking', { p_delivery_id: o.id });
            if (error || !data) return [o.id, null] as const;
            return [o.id, data] as const;
          } catch {
            return [o.id, null] as const;
          }
        }));
        if (active) setTracking(Object.fromEntries(results.filter(([, value]) => value).map(([id, value]) => [id, value])));
      } finally {
        trackingLoading.current = false;
        if (trackingRefreshPending.current) {
          trackingRefreshPending.current = false;
          if (active) void loadTracking();
        }
      }
    };
    void loadTracking();
    const timer = setInterval(() => { void loadTracking(); }, 20000);
    return () => { active = false; clearInterval(timer); };
  }, [orders]);
  useEffect(() => {
    const channel = supabase.channel('customer-deliveries-' + profile.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: 'customer_id=eq.' + profile.id }, () => { void refresh().catch(e => setMessage(errText(e))); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [profile.id]);

  async function useLocation(target: 'pickup' | 'dropoff' = 'pickup') {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw new Error('Autorisez la localisation pour renseigner cette position.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (target === 'pickup') { setPLat(String(lat)); setPLng(String(lng)); }
      else { setDLat(String(lat)); setDLng(String(lng)); }
      setQuote(null);
      let address = '';
      try {
        const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        const place = places[0];
        if (place) address = [place.name, place.street, place.district, place.city].filter((part, index, all) => Boolean(part) && all.indexOf(part) === index).join(', ');
      } catch { /* Coordinates remain usable if reverse geocoding is unavailable. */ }
      if (address) {
        if (target === 'pickup') setPickup(address);
        else setDropoff(address);
      }
      const pointName = target === 'pickup' ? 'retrait' : 'destination';
      const baseMessage = address
        ? 'Position et adresse du ' + pointName + ' renseignées. Vérifiez le repère.'
        : 'Position GPS renseignée pour le ' + pointName + '. Ajoutez ou vérifiez le libellé de l’adresse.';
      const accuracyWarning = pos.coords.accuracy != null && pos.coords.accuracy > 100
        ? ' Précision GPS approximative (' + Math.round(pos.coords.accuracy) + ' m) : vérifiez le point sur la carte.'
        : '';
      setMessage(baseMessage + accuracyWarning);
    } catch (e) { setMessage(errText(e)); }
  }
  async function selectMapPoint(event: MapPressEvent) {
    const target = mapPoint;
    const { latitude, longitude } = event.nativeEvent.coordinate;
    if (target === 'pickup') {
      setPLat(String(latitude));
      setPLng(String(longitude));
    } else {
      setDLat(String(latitude));
      setDLng(String(longitude));
    }
    setQuote(null);
    try {
      const places = await Location.reverseGeocodeAsync({ latitude, longitude });
      const place = places[0];
      const address = place
        ? [place.name, place.street, place.district, place.city]
            .filter((part, index, all) => Boolean(part) && all.indexOf(part) === index)
            .join(', ')
        : '';
      if (address) {
        if (target === 'pickup') setPickup(address);
        else setDropoff(address);
      }
      setMessage(address
        ? (target === 'pickup' ? 'Point de retrait' : 'Destination') + ' sélectionné : ' + address
        : 'Coordonnées GPS enregistrées. Ajoutez un libellé pour ce point.');
    } catch {
      setMessage('Coordonnées GPS enregistrées. Ajoutez ou vérifiez le libellé de ce point.');
    }
  }

  function previewPoint(lat: string, lng: string) {
    const latitude = parseCoordinate(lat);
    const longitude = parseCoordinate(lng);
    if (!lat.trim() || !lng.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setMessage('Renseignez des coordonnées GPS valides avant d’afficher le point sur la carte.');
      return;
    }
    void Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + latitude + ',' + longitude).catch(() => setMessage('Impossible d’ouvrir la carte sur cet appareil.'));
  }

  const input = useMemo(() => ({
    pickupLabel: pickup.trim(), dropoffLabel: dropoff.trim(),
    pickupLat: parseCoordinate(pLat), pickupLng: parseCoordinate(pLng), dropoffLat: parseCoordinate(dLat), dropoffLng: parseCoordinate(dLng),
    parcelCategory: category, recipientName: recipient.trim(), recipientPhone: recipientPhone.trim(), note: note.trim()
  }), [pickup, dropoff, pLat, pLng, dLat, dLng, category, recipient, recipientPhone, note]);

  async function getQuote() {
    if (busy) return;
    if (!input.pickupLabel || !input.dropoffLabel) return setMessage('Renseignez les adresses de retrait et de destination.');
    if (!pLat.trim() || !pLng.trim() || !dLat.trim() || !dLng.trim() || ![input.pickupLat, input.pickupLng, input.dropoffLat, input.dropoffLng].every(Number.isFinite)) return setMessage('Sélectionnez les deux points sur la carte ou utilisez les boutons de localisation, puis vérifiez les coordonnées GPS.');
    if (input.pickupLat < -90 || input.pickupLat > 90 || input.dropoffLat < -90 || input.dropoffLat > 90 || input.pickupLng < -180 || input.pickupLng > 180 || input.dropoffLng < -180 || input.dropoffLng > 180) return setMessage('Les coordonnées GPS sont invalides. Vérifiez les latitudes (-90 à 90) et longitudes (-180 à 180).');
    if (input.recipientPhone && !/^\+[1-9]\d{7,14}$/.test(input.recipientPhone)) return setMessage('Le téléphone du destinataire doit être au format international.');
    setBusy(true); setMessage('');
    try { setQuote(await requestQuote(input)); setMessage('Devis calculé par le serveur. Il expire dans 10 minutes.'); }
    catch (e) { setQuote(null); setMessage(errText(e)); }
    finally { setBusy(false); }
  }
  async function submit() {
    if (busy || !quote) return;
    if (!Number.isFinite(Date.parse(quote.expires_at)) || Date.parse(quote.expires_at) <= Date.now()) {
      setQuote(null);
      setMessage('Ce devis a expiré. Recalculez le prix avant de confirmer la livraison.');
      return;
    }
    setBusy(true); setMessage('');
    let created: Awaited<ReturnType<typeof createDelivery>>;
    try {
      created = await createDelivery(input, quote.quote_id);
    } catch (e) {
      setMessage(errText(e));
      setBusy(false);
      return;
    }
    // Creation is committed before refreshing the history. Never present a
    // refresh failure as a failed order, which could prompt a duplicate request.
    setQuote(null);
    setMessage(created.reused
      ? 'Cette demande était déjà enregistrée. Son statut a été récupéré sans créer de doublon.'
      : created.dispatchWarning
        ? 'Demande créée. Aucun livreur n’a encore été confirmé. Relancez la recherche depuis « Mes livraisons ».'
        : 'Demande créée. Recherche d’un livreur en cours.');
    try {
      await refresh();
    } catch {
      setMessage(current => current + ' Votre demande est enregistrée ; actualisez « Mes livraisons » pour voir son statut.');
    } finally {
      setBusy(false);
    }
  }
  async function cancelDelivery(id: string) {
    if (busy) return;
    Alert.alert('Annuler cette livraison ?', 'Cette action est disponible uniquement tant qu’aucun livreur n’a accepté la course.', [
      { text: 'Conserver', style: 'cancel' },
      { text: 'Annuler la livraison', style: 'destructive', onPress: () => {
        setBusy(true);
        setMessage('');
        void (async () => {
          try {
            const { error } = await supabase.rpc('cancel_own_pending_delivery', {
              p_delivery_id: id,
              p_reason: 'Annulée par le client'
            });
            if (error) throw error;
          } catch (e) {
            setMessage(errText(e));
            setBusy(false);
            return;
          }
          setMessage('Votre demande a été annulée.');
          try { await refresh(); }
          catch { setMessage(current => current + ' L’annulation est enregistrée ; actualisez « Mes livraisons » pour vérifier le statut.'); }
          finally { setBusy(false); }
        })();
      } }
    ]);
  }

  async function retryDispatch(id: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    let result: Awaited<ReturnType<typeof retryDeliveryDispatch>>;
    try {
      result = await retryDeliveryDispatch(id);
    } catch (e) {
      setMessage(errText(e));
      setBusy(false);
      return;
    }
    // Dispatch may have succeeded even if the subsequent history refresh fails.
    setMessage(result.assigned
      ? 'Un livreur a été proposé. En attente de son acceptation.'
      : 'Aucun livreur disponible pour le moment. Vous pourrez relancer la recherche.');
    try {
      await refresh();
    } catch {
      setMessage(current => current + ' Actualisez « Mes livraisons » pour voir le dernier statut.');
    } finally {
      setBusy(false);
    }
  }

  async function makePin(id: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await issueDeliveryPin(id, pins[id]);
      setPins(old => ({ ...old, [id]: result.delivery_pin }));
      setMessage(result.sms_sent ? 'Code envoyé par SMS. Ne le communiquez au livreur qu’au moment de la remise.' : 'Code créé ou conservé, mais le SMS n’a pas été envoyé. Réessayez avec le même code avant de le communiquer au livreur.');
    } catch (e) { setMessage(errText(e)); }
    finally { setBusy(false); }
  }

  return <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
    <View style={s.top}><View><Text style={s.eyebrow}>ESPACE CLIENT</Text><Text style={s.pageTitle}>Bonjour {profile.full_name.split(' ')[0]}</Text></View><Text style={s.avatar}>Y</Text></View>
    <Card title="Nouvelle livraison">
      <Text style={s.label}>SÉLECTION SUR LA CARTE · ZONE PILOTE DAKAR CENTRE-OUEST</Text>
      <View style={s.choices}>
        <View style={s.coord}><Button title={mapPoint === 'pickup' ? 'Choisir le retrait ✓' : 'Point de retrait'} onPress={() => setMapPoint('pickup')} secondary={mapPoint !== 'pickup'} /></View>
        <View style={s.coord}><Button title={mapPoint === 'dropoff' ? 'Choisir la destination ✓' : 'Destination'} onPress={() => setMapPoint('dropoff')} secondary={mapPoint !== 'dropoff'} /></View>
      </View>
      <MapView
        style={s.map}
        initialRegion={{ latitude: 14.7167, longitude: -17.4677, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
        onPress={selectMapPoint}
      >
        {hasValidCoordinates(pLat, pLng) &&
          <Marker coordinate={{ latitude: parseCoordinate(pLat), longitude: parseCoordinate(pLng) }} title="Retrait" pinColor={C.teal} />}
        {hasValidCoordinates(dLat, dLng) &&
          <Marker coordinate={{ latitude: parseCoordinate(dLat), longitude: parseCoordinate(dLng) }} title="Destination" pinColor="#E28B35" />}
      </MapView>
      <Text style={s.help}>Touchez la carte pour placer le point sélectionné. Le périmètre prévu du pilote couvre Dakar-Plateau, Grand-Dakar et Almadies ; la disponibilité effective dépend de l’activation de la zone. Vous pouvez ensuite ajuster les coordonnées ou l’adresse ci-dessous.</Text>
      <Field label="ADRESSE DE RETRAIT" value={pickup} onChangeText={v => { setPickup(v); setQuote(null); }} placeholder="Ex. Plateau, avenue Pompidou" />
      <Button title="Utiliser ma position actuelle pour le retrait" onPress={() => useLocation('pickup')} secondary />
      <View style={s.coords}><View style={s.coord}><Field label="LATITUDE RETRAIT" value={pLat} onChangeText={v => { setPLat(v); setQuote(null); }} placeholder="14.6928" keyboardType="decimal-pad" /></View><View style={s.coord}><Field label="LONGITUDE RETRAIT" value={pLng} onChangeText={v => { setPLng(v); setQuote(null); }} placeholder="-17.4467" keyboardType="decimal-pad" /></View></View>
      <Button title="Vérifier le point de retrait sur la carte" onPress={() => previewPoint(pLat, pLng)} secondary />
      <Field label="ADRESSE DE DESTINATION" value={dropoff} onChangeText={v => { setDropoff(v); setQuote(null); }} placeholder="Ex. Mermoz, près de la pharmacie" />
      <Button title="Utiliser ma position actuelle pour la destination" onPress={() => useLocation('dropoff')} secondary />
      <View style={s.coords}><View style={s.coord}><Field label="LATITUDE DESTINATION" value={dLat} onChangeText={v => { setDLat(v); setQuote(null); }} placeholder="14.7060" keyboardType="decimal-pad" /></View><View style={s.coord}><Field label="LONGITUDE DESTINATION" value={dLng} onChangeText={v => { setDLng(v); setQuote(null); }} placeholder="-17.4750" keyboardType="decimal-pad" /></View></View>
      <Button title="Vérifier le point de destination sur la carte" onPress={() => previewPoint(dLat, dLng)} secondary />
      <Text style={s.label}>TYPE DE COLIS</Text>
      <View style={s.choices}>{([{ key: 'small_parcel', label: 'Petit colis' }, { key: 'document', label: 'Document' }, { key: 'medium_parcel', label: 'Colis moyen' }] as const).map(x => <TouchableOpacity key={x.key} onPress={() => { setCategory(x.key); setQuote(null); }} style={[s.choice, category === x.key && s.choiceOn]}><Text style={[s.choiceText, category === x.key && s.choiceTextOn]}>{x.label}</Text></TouchableOpacity>)}</View>
      <Field label="NOM DU DESTINATAIRE (FACULTATIF)" value={recipient} onChangeText={v => { setRecipient(v); setQuote(null); }} placeholder="Nom du destinataire" />
      <Field label="TÉLÉPHONE DU DESTINATAIRE (FACULTATIF)" value={recipientPhone} onChangeText={v => { setRecipientPhone(v); setQuote(null); }} placeholder="+221771234567" keyboardType="phone-pad" />
      <Field label="INSTRUCTIONS (FACULTATIF)" value={note} onChangeText={v => { setNote(v); setQuote(null); }} placeholder="Repère, étage, précisions utiles" multiline />
      {quote ? <View style={s.quote}><Text style={s.help}>DEVIS SERVEUR · {Math.round(quote.distance_meters)} MÈTRES</Text><Text style={s.quotePrice}>{money(quote.fare_xof)}</Text><Text style={s.help}>Valable jusqu’à {new Date(quote.expires_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</Text><Button title="Confirmer la demande" onPress={submit} busy={busy} /><Button title="Recalculer le devis" onPress={getQuote} secondary /></View> : <Button title="Calculer le prix" onPress={getQuote} busy={busy} />}
      <Text style={s.foot}>Le prix est calculé par le serveur selon la zone et la grille tarifaire active. Aucune estimation locale n’est utilisée.</Text>
    </Card>
    <Card title="Mes livraisons">
      {orders.length === 0 ? <Text style={s.help}>Vos demandes apparaîtront ici.</Text> : orders.map(o => <View key={o.id} style={s.order}>
        <View style={s.orderTop}><Text style={s.orderRef}>{o.public_reference}</Text><Text style={s.pill}>{statuses[o.status] || o.status}</Text></View>
        <Text style={s.orderAddress}>{o.pickup_label}  →  {o.dropoff_label}</Text>
        {o.rider_id && ['assigned', 'accepted', 'picked_up'].includes(o.status) && <View style={s.tracking}>
          {tracking[o.id]?.rider_latitude != null && tracking[o.id]?.rider_longitude != null ? <>
            <Text style={s.help}>Position récente du livreur · {tracking[o.id]?.rider_location_updated_at ? new Date(tracking[o.id]?.rider_location_updated_at || Date.now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : 'à l’instant'}</Text>
            <Button title="Voir la position sur la carte" onPress={() => void Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + String(tracking[o.id]?.rider_latitude) + ',' + String(tracking[o.id]?.rider_longitude))} secondary />
          </> : <Text style={s.help}>Position du livreur momentanément indisponible ou trop ancienne.</Text>}
        </View>}
        <View style={s.orderBottom}><Text style={s.help}>{new Date(o.created_at).toLocaleString('fr-FR')}</Text><Text style={s.orderPrice}>{money(o.quoted_fare_xof)}</Text></View>
        {o.status === 'pending' && <>
          <Button title="Relancer la recherche d’un livreur" onPress={() => retryDispatch(o.id)} secondary busy={busy} />
          <Button title="Annuler la livraison" onPress={() => cancelDelivery(o.id)} danger busy={busy} />
        </>}
        {['assigned', 'accepted'].includes(o.status) && <Button title={pins[o.id] ? 'Réessayer l’envoi du code de remise' : 'Générer le code de remise'} onPress={() => makePin(o.id)} secondary busy={busy} />}
      </View>)}
      <Button title="Actualiser" onPress={() => refresh().catch(e => setMessage(errText(e)))} secondary />
    </Card>
    {!!message && <Text style={s.message}>{message}</Text>}
  </ScrollView>;
}

function RiderHome({ profile, onProfileChanged }: { profile: Profile; onProfileChanged: () => Promise<void> }) {
  const [rider, setRider] = useState<{ is_approved: boolean; is_available: boolean; vehicle_type: string } | null>(null);
  const [orders, setOrders] = useState<Delivery[]>([]);
  const [deliveryPins, setDeliveryPins] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshError, setRefreshError] = useState('');
  const refreshSequence = useRef(0);

  async function refresh() {
    const request = ++refreshSequence.current;
    try {
      const [rr, dd] = await Promise.all([
        supabase.from('rider_profiles').select('is_approved,is_available,vehicle_type').eq('user_id', profile.id).maybeSingle(),
        listRiderDeliveries(profile.id)
      ]);
      if (rr.error) throw rr.error;
      // Ignore older snapshots if a realtime event triggered a newer refresh.
      if (request === refreshSequence.current) {
        setRider(rr.data);
        setOrders(dd);
        setRefreshError('');
      }
    } catch (error) {
      if (request === refreshSequence.current) {
        setRefreshError(errText(error));
        throw error;
      }
    } finally {
      if (request === refreshSequence.current) setInitialLoading(false);
    }
  }
  useEffect(() => { void refresh().catch(e => setMessage(errText(e))); }, [profile.id]);
  useEffect(() => {
    if (!rider?.is_available) return;
    let active = true;
    let uploadingLocation = false;
    let subscription: Location.LocationSubscription | null = null;
    // Re-check permission when availability is enabled; permission may have
    // been revoked in the device settings since the previous session.
    void Location.getForegroundPermissionsAsync().then(permission => {
      if (!active) return;
      if (permission.status !== 'granted') {
        setMessage('Autorisez la localisation dans les réglages du téléphone pour partager votre position pendant les livraisons.');
        return;
      }
      return Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 50 },
      position => {
        // A location callback can already be queued when the rider goes offline.
        // Avoid overlapping writes if the mobile network is slower than GPS callbacks.
        if (!active || uploadingLocation) return;
        uploadingLocation = true;
        void Promise.resolve(supabase.rpc('update_rider_location', {
          p_lat: position.coords.latitude,
          p_lng: position.coords.longitude
        })).then(({ error }) => {
          if (error && active) setMessage('Mise à jour GPS impossible : ' + errText(error));
        }).catch(error => {
          if (active) setMessage('Mise à jour GPS impossible : ' + errText(error));
        }).finally(() => {
          uploadingLocation = false;
        });
      }
      ).then(next => {
        if (active) subscription = next;
        else next.remove();
      });
    }).catch(error => {
      if (active) setMessage('Suivi GPS indisponible : ' + errText(error));
    });
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [rider?.is_available, profile.id]);
  useEffect(() => {
    const channel = supabase.channel('rider-assignments-' + profile.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries', filter: 'rider_id=eq.' + profile.id }, () => { void refresh().catch(e => setMessage(errText(e))); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [profile.id]);

  async function apply() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.rpc('apply_as_rider', { p_vehicle_type: 'motorcycle' });
      if (error) throw error;
    } catch (e) {
      setMessage(errText(e));
      setBusy(false);
      return;
    }
    setMessage('Candidature envoyée. Elle sera examinée par l’équipe YOBBUKO.');
    try { await onProfileChanged(); }
    catch { setMessage(current => current + ' Votre candidature est enregistrée ; actualisez votre profil pour voir son statut.'); }
    try { await refresh(); }
    catch { setMessage(current => current + ' Actualisez votre espace livreur pour vérifier le statut.'); }
    finally { setBusy(false); }
  }
  async function availability() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      if (!rider?.is_available) {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) throw new Error('La localisation est nécessaire pour recevoir des courses.');
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { error: availError } = await supabase.rpc('set_rider_availability', { p_available: true });
        if (availError) throw availError;
        const { error: locError } = await supabase.rpc('update_rider_location', { p_lat: pos.coords.latitude, p_lng: pos.coords.longitude });
        if (locError) {
          await supabase.rpc('set_rider_availability', { p_available: false });
          throw locError;
        }
        setMessage('Vous êtes maintenant disponible pour recevoir des courses.');
      } else {
        const { error } = await supabase.rpc('set_rider_availability', { p_available: false });
        if (error) throw error;
        setMessage('Vous êtes maintenant hors ligne.');
      }
    } catch (e) { setMessage(errText(e)); setBusy(false); return; }
    try { await refresh(); }
    catch { setMessage(current => current + ' Votre changement a été enregistré ; actualisez pour vérifier votre statut.'); }
    finally { setBusy(false); }
  }

  async function reject(order: Delivery) {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const { error } = await supabase.rpc('reject_delivery_offer', { p_delivery_id: order.id });
      if (error) throw error;
      setMessage('Course refusée. Le dispatch peut proposer la livraison à un autre livreur.');
    } catch (e) { setMessage(errText(e)); setBusy(false); return; }
    try { await refresh(); }
    catch { setMessage(current => current + ' Actualisez vos courses pour vérifier leur statut.'); }
    finally { setBusy(false); }
  }

  async function progress(order: Delivery) {
    if (busy) return;
    setBusy(true); setMessage('');
    let successMessage = '';
    try {
      if (order.status === 'assigned') {
        const { error } = await supabase.rpc('accept_delivery', { p_delivery_id: order.id });
        if (error) throw error;
        successMessage = 'Course acceptée.';
      } else if (order.status === 'accepted') {
        const { error } = await supabase.rpc('confirm_delivery_pickup', { p_delivery_id: order.id });
        if (error) throw error;
        successMessage = 'Collecte confirmée. Vous pouvez acheminer le colis au destinataire.';
      } else if (order.status === 'picked_up') {
        const deliveryPin = deliveryPins[order.id] || '';
        if (!/^\d{6}$/.test(deliveryPin)) throw new Error('Saisissez le code de remise à 6 chiffres communiqué par le destinataire.');
        const { data, error } = await supabase.rpc('confirm_delivery_dropoff', { p_delivery_id: order.id, p_pin: deliveryPin });
        if (error) throw error;
        if (!data?.ok) throw new Error(data?.code || 'Code de remise incorrect.');
        setDeliveryPins(old => ({ ...old, [order.id]: '' }));
        successMessage = 'Livraison confirmée. Merci d’avoir effectué cette course.';
      }
    } catch (e) { setMessage(errText(e)); setBusy(false); return; }
    setMessage(successMessage);
    try { await refresh(); }
    catch { setMessage(current => current + ' Actualisez vos courses pour vérifier le dernier statut.'); }
    finally { setBusy(false); }
  }

  if (profile.role === 'customer') return <ScrollView contentContainerStyle={s.content}><Card title="Devenir livreur YOBBUKO"><Text style={s.body}>Rejoignez le réseau de livreurs à moto de Dakar. Votre compte doit être validé avant de recevoir des courses.</Text><Button title="Déposer ma candidature" onPress={apply} busy={busy} /></Card>{!!message && <Text style={s.message}>{message}</Text>}</ScrollView>;
  if (initialLoading && !rider) return <View style={[s.content, { flex: 1, justifyContent: 'center' }]}><ActivityIndicator color={C.teal} size="large" /><Text style={s.help}>Chargement de votre espace livreur…</Text></View>;
  if (refreshError && !rider) return <View style={[s.content, { flex: 1, justifyContent: 'center' }]}><Card title="Chargement impossible"><Text style={s.message}>{refreshError}</Text><Button title="Réessayer" onPress={() => refresh().catch(e => setMessage(errText(e)))} /></Card></View>;
  if (!rider) return <ScrollView contentContainerStyle={s.content}><Card title="Profil livreur introuvable"><Text style={s.body}>Nous n’avons pas trouvé votre profil livreur. Actualisez pour réessayer ou contactez le support si le problème persiste.</Text><Button title="Réessayer" onPress={() => refresh().catch(e => setMessage(errText(e)))} secondary /></Card>{!!message && <Text style={s.message}>{message}</Text>}</ScrollView>;
  if (!rider.is_approved) {
    return (
      <ScrollView contentContainerStyle={s.content}>
        <Card title="Candidature en cours d’examen">
          <Text style={s.body}>Votre profil livreur a été créé. L’équipe YOBBUKO doit valider votre dossier avant activation.</Text>
          <Text style={s.help}>Véhicule déclaré : {rider.vehicle_type === 'motorcycle' ? 'Moto' : rider.vehicle_type}</Text>
          <Button title="Actualiser le statut" onPress={() => refresh().catch(e => setMessage(errText(e)))} secondary />
        </Card>
        {!!message && <Text style={s.message}>{message}</Text>}
      </ScrollView>
    );
  }

  return <ScrollView contentContainerStyle={s.content}>
    <View style={s.top}><View><Text style={s.eyebrow}>ESPACE LIVREUR</Text><Text style={s.pageTitle}>Bonjour {profile.full_name.split(' ')[0]}</Text></View><Text style={s.avatar}>Y</Text></View>
    {!!refreshError && <Card title="Actualisation impossible"><Text style={s.message}>{refreshError}</Text><Button title="Réessayer" onPress={() => refresh().catch(e => setMessage(errText(e)))} secondary busy={busy} /></Card>}
    <Card title="Disponibilité"><Text style={s.body}>{rider.is_available ? 'Vous êtes visible pour le dispatch. Actualisez votre position régulièrement.' : 'Passez disponible lorsque vous êtes prêt à recevoir une course.'}</Text><Button title={rider.is_available ? 'Passer hors ligne' : 'Passer disponible'} onPress={availability} busy={busy} secondary={!rider.is_available} /></Card>
    <Card title="Mes courses actives">
      {orders.length === 0 ? <Text style={s.help}>Aucune course attribuée pour le moment.</Text> : orders.map(o => <View key={o.id} style={s.order}>
        <View style={s.orderTop}><Text style={s.orderRef}>{o.public_reference}</Text><Text style={s.pill}>{statuses[o.status] || o.status}</Text></View>
        <Text style={s.orderAddress}>Retrait : {o.pickup_label}</Text><Text style={s.orderAddress}>Destination : {o.dropoff_label}</Text><Text style={s.orderPrice}>{money(o.quoted_fare_xof)}</Text>
        {o.status === 'picked_up' ? <Field label="CODE DE REMISE À 6 CHIFFRES" value={deliveryPins[o.id] || ''} onChangeText={value => setDeliveryPins(old => ({ ...old, [o.id]: value.replace(/\D/g, '').slice(0, 6) }))} placeholder="000000" keyboardType="numeric" /> : null}
        {o.status === 'assigned' && <Button title="Refuser cette course" onPress={() => reject(o)} secondary danger busy={busy} />}
        <Button title={o.status === 'assigned' ? 'Accepter la course' : o.status === 'accepted' ? 'Confirmer la collecte' : 'Confirmer la livraison'} onPress={() => progress(o)} busy={busy} />
      </View>)}
      <Button title="Actualiser les courses" onPress={() => refresh()} secondary />
    </Card>
    {!!message && <Text style={s.message}>{message}</Text>}
  </ScrollView>;
}

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [view, setView] = useState<'customer' | 'rider'>('customer');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadProfile(userId: string) {
    const { data, error: e } = await supabase.from('profiles')
      .select('id,full_name,phone_e164,role').eq('id', userId).maybeSingle();
    if (e) throw e;
    if (!data) throw new Error('Profil introuvable. Contactez le support YOBBUKO.');
    setProfile(data as Profile);
    setView(data.role === 'rider' ? 'rider' : 'customer');
    setError('');
  }
  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return; }
    let mounted = true;
    let generation = 0;
    const applySession = (next: any) => {
      const current = ++generation;
      setSession(next);
      setError('');
      if (!next?.user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      // Keep Supabase queries outside the auth callback to avoid auth-lock contention.
      setTimeout(() => {
        if (!mounted || current !== generation) return;
        void loadProfile(next.user.id).catch(e => {
          if (mounted && current === generation) {
            setProfile(null);
            setError(errText(e));
          }
        }).finally(() => {
          if (mounted && current === generation) setLoading(false);
        });
      }, 0);
    };
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => applySession(next));
    return () => {
      mounted = false;
      generation += 1;
      listener.subscription.unsubscribe();
    };
  }, []);
  async function refreshProfile() { if (session?.user?.id) await loadProfile(session.user.id); }
  async function signOut() {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      setProfile(null);
      setSession(null);
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }

  if (!isSupabaseConfigured) return <SafeAreaView style={s.safe}><View style={s.auth}><Brand /><Card title="Configuration requise"><Text style={s.body}>Copiez apps/mobile/.env.example vers apps/mobile/.env et renseignez l’URL Supabase et la clé publishable du projet. Ne placez aucun secret service_role dans l’application.</Text></Card></View></SafeAreaView>;
  if (loading) return <SafeAreaView style={s.center}><ActivityIndicator color={C.teal} size="large" /><Text style={s.help}>Chargement de YOBBUKO…</Text></SafeAreaView>;
  if (!session) return <SafeAreaView style={s.safe}><StatusBar barStyle="dark-content" /><AuthScreen /></SafeAreaView>;
  if (error) return <SafeAreaView style={s.safe}><View style={s.auth}><Card title="Compte YOBBUKO"><Text style={s.message}>{error}</Text><Button title="Se déconnecter" onPress={signOut} secondary /></Card></View></SafeAreaView>;
  if (!profile) return <SafeAreaView style={s.center}><ActivityIndicator color={C.teal} /></SafeAreaView>;

  return <SafeAreaView style={s.safe}>
    <StatusBar barStyle="light-content" backgroundColor={C.navy} />
    <View style={s.header}><Brand inverse /><TouchableOpacity onPress={signOut}><Text style={s.logout}>Déconnexion</Text></TouchableOpacity></View>
    {profile.role === 'admin' ? <View style={s.content}><Card title="Console d’administration"><Text style={s.body}>Compte administrateur reconnu. La console web sera développée dans un module séparé.</Text></Card></View> :
      <>
        <View style={s.switcher}>
          <TouchableOpacity onPress={() => setView('customer')} style={[s.switch, view === 'customer' && s.switchOn]}><Text style={[s.switchText, view === 'customer' && s.switchTextOn]}>Client</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setView('rider')} style={[s.switch, view === 'rider' && s.switchOn]}><Text style={[s.switchText, view === 'rider' && s.switchTextOn]}>Livreur</Text></TouchableOpacity>
        </View>
        {view === 'customer' ? <CustomerHome profile={profile} /> : <RiderHome profile={profile} onProfileChanged={refreshProfile} />}
      </>
    }
  </SafeAreaView>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.paper },
  header: { backgroundColor: C.navy, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { color: C.navy, fontSize: 28, fontWeight: '900', letterSpacing: 3 },
  tagline: { color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 2, marginTop: 2 },
  logout: { color: C.white, fontWeight: '800', fontSize: 12 },
  auth: { padding: 22, paddingTop: 42, paddingBottom: 50 },
  hero: { fontSize: 28, fontWeight: '900', color: C.navy, lineHeight: 34, marginTop: 30, marginBottom: 8 },
  sub: { color: C.muted, fontSize: 15, lineHeight: 23, marginBottom: 24 },
  content: { padding: 16, paddingBottom: 44 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  eyebrow: { color: C.teal, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  pageTitle: { color: C.navy, fontSize: 25, fontWeight: '900', marginTop: 3 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#DDF3EF', color: C.navy, textAlign: 'center', textAlignVertical: 'center', fontWeight: '900', fontSize: 18, overflow: 'hidden', paddingTop: 9 },
  switcher: { flexDirection: 'row', backgroundColor: '#E2EAE8', padding: 5, marginHorizontal: 16, marginTop: 12, marginBottom: 4, borderRadius: 12 },
  switch: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 9 },
  switchOn: { backgroundColor: C.white },
  switchText: { color: C.muted, fontWeight: '800' },
  switchTextOn: { color: C.navy },
  card: { backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 16, marginBottom: 14 },
  cardTitle: { color: C.navy, fontSize: 18, fontWeight: '900', marginBottom: 12 },
  field: { marginBottom: 10, flex: 1 },
  label: { color: C.muted, fontSize: 10, fontWeight: '900', letterSpacing: 0.5, marginBottom: 5 },
  input: { backgroundColor: '#FBFDFC', borderColor: C.line, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: C.ink, fontSize: 14 },
  multiline: { minHeight: 66, textAlignVertical: 'top' },
  coords: { flexDirection: 'row', gap: 8 },
  map: { height: 230, borderRadius: 12, marginBottom: 10 },
  coord: { flex: 1 },
  button: { backgroundColor: C.teal, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', marginTop: 8 },
  buttonText: { color: C.white, fontSize: 14, fontWeight: '900' },
  buttonSecondary: { backgroundColor: '#E2F5F1' },
  buttonSecondaryText: { color: '#087D76' },
  buttonDanger: { backgroundColor: '#FCEAEA' },
  buttonDangerText: { color: '#A33E3E' },
  disabled: { opacity: 0.55 },
  help: { color: C.muted, fontSize: 12, lineHeight: 18 },
  body: { color: C.ink, fontSize: 14, lineHeight: 22, marginBottom: 12 },
  foot: { color: C.muted, fontSize: 10, lineHeight: 16, marginTop: 10 },
  message: { color: C.navy, backgroundColor: '#E4F4F1', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 18, marginBottom: 12 },
  notice: { color: '#755100', backgroundColor: '#FFF3D4', padding: 12, borderRadius: 10, fontSize: 12, lineHeight: 18 },
  choices: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  choice: { borderWidth: 1, borderColor: C.line, borderRadius: 9, paddingVertical: 9, paddingHorizontal: 8, flex: 1, alignItems: 'center' },
  choiceOn: { borderColor: C.teal, backgroundColor: '#E2F5F1' },
  choiceText: { color: C.muted, fontSize: 11, fontWeight: '700' },
  choiceTextOn: { color: '#087D76' },
  quote: { backgroundColor: '#F0F8F6', borderRadius: 12, padding: 13, marginTop: 12 },
  quotePrice: { color: C.navy, fontSize: 28, fontWeight: '900', marginVertical: 3 },
  order: { borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, marginBottom: 10 },
  tracking: { backgroundColor: '#F0F8F6', borderRadius: 9, padding: 10, marginTop: 9 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderRef: { color: C.navy, fontWeight: '900', fontSize: 13 },
  pill: { color: '#087D76', backgroundColor: '#E2F5F1', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 20, fontSize: 10, fontWeight: '800', flexShrink: 1 },
  orderAddress: { color: C.ink, fontSize: 12, lineHeight: 18, marginTop: 8 },
  orderBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 9 },
  orderPrice: { color: C.navy, fontSize: 16, fontWeight: '900', marginTop: 8 },
  center: { flex: 1, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 }
});