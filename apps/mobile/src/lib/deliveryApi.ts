import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';
import type { Delivery, Quote } from '../types';

export type DeliveryInput = {
  pickupLabel: string; dropoffLabel: string;
  pickupLat: number; pickupLng: number; dropoffLat: number; dropoffLng: number;
  parcelCategory: 'small_parcel' | 'document' | 'medium_parcel';
  recipientName?: string; recipientPhone?: string; note?: string;
};

export async function requestQuote(input: DeliveryInput): Promise<Quote> {
  const { data, error } = await supabase.rpc('quote_delivery', {
    p_pickup_lat: input.pickupLat, p_pickup_lng: input.pickupLng,
    p_dropoff_lat: input.dropoffLat, p_dropoff_lng: input.dropoffLng
  });
  if (error) throw error;
  const expiresAt = typeof data?.expires_at === 'string' ? Date.parse(data.expires_at) : NaN;
  if (
    typeof data?.quote_id !== 'string' || !data.quote_id ||
    typeof data.fare_xof !== 'number' || !Number.isFinite(data.fare_xof) || data.fare_xof < 0 ||
    typeof data.distance_meters !== 'number' || !Number.isFinite(data.distance_meters) || data.distance_meters < 0 ||
    !Number.isFinite(expiresAt) || expiresAt <= Date.now()
  ) {
    throw new Error('Le serveur n’a pas renvoyé de devis valide ou celui-ci a déjà expiré. Recommencez le calcul.');
  }
  return data as Quote;
}

export async function createDelivery(input: DeliveryInput, quoteId: string) {
  const { data, error } = await supabase.rpc('create_delivery_from_quote', {
    p_quote_id: quoteId, p_pickup_label: input.pickupLabel, p_dropoff_label: input.dropoffLabel,
    p_parcel_category: input.parcelCategory, p_recipient_name: input.recipientName || null,
    p_recipient_phone: input.recipientPhone || null, p_customer_note: input.note || null
  });
  if (error) throw error;
  if (!data?.delivery_id) throw new Error('La livraison n’a pas pu être créée.');
  if (data.reused === true) {
    return {
      ...data,
      reused: true,
      dispatchWarning: 'Cette demande avait déjà été enregistrée. Son statut a été récupéré sans créer une seconde livraison.'
    };
  }
  // The delivery is already committed at this point. A dispatch network failure
  // must be reported as a warning, not as a failed creation that invites resubmission.
  let dispatchWarning: string | null = null;
  try {
    const { data: dispatchData, error: dispatchError } = await supabase.functions.invoke('dispatch-delivery', { body: { delivery_id: data.delivery_id } });
    if (dispatchError) dispatchWarning = dispatchError.message;
    else if (typeof dispatchData?.assigned !== 'boolean') dispatchWarning = 'La réponse du service de dispatch est invalide. Vérifiez le statut depuis votre historique.';
    else if (dispatchData.assigned === false) dispatchWarning = dispatchData?.message || 'Aucun livreur disponible pour le moment.';
  } catch (dispatchError) {
    dispatchWarning = dispatchError instanceof Error ? dispatchError.message : 'La recherche d’un livreur n’a pas pu être confirmée. Réessayez depuis votre historique.';
  }
  return { ...data, dispatchWarning };
}

export async function retryDeliveryDispatch(deliveryId: string) {
  const { data, error } = await supabase.functions.invoke('dispatch-delivery', { body: { delivery_id: deliveryId } });
  if (error) throw error;
  if (!data || typeof data.assigned !== 'boolean' || typeof data.status !== 'string') {
    throw new Error('Le service de recherche de livreur a renvoyé une réponse invalide. Actualisez votre historique avant de réessayer.');
  }
  return data as { ok: boolean; assigned: boolean; status: string; message?: string };
}

export async function listCustomerDeliveries(customerId: string): Promise<Delivery[]> {
  const { data, error } = await supabase.from('deliveries')
    .select('id,public_reference,pickup_label,dropoff_label,parcel_category,quoted_fare_xof,status,created_at,rider_id,delivered_at')
    .eq('customer_id', customerId).order('created_at', { ascending: false }).limit(30);
  if (error) throw error;
  return (data ?? []) as Delivery[];
}

export async function listRiderDeliveries(riderId: string): Promise<Delivery[]> {
  const { data, error } = await supabase.from('deliveries')
    .select('id,public_reference,pickup_label,dropoff_label,parcel_category,quoted_fare_xof,status,created_at,rider_id,delivered_at')
    .eq('rider_id', riderId).in('status', ['assigned', 'accepted', 'picked_up'])
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Delivery[];
}

export async function issueDeliveryPin(deliveryId: string, existingPin?: string) {
  let pin = existingPin;
  if (pin !== undefined && !/^\d{6}$/.test(pin)) throw new Error('Le code de remise enregistré est invalide.');
  if (!pin) {
    const bytes = await Crypto.getRandomBytesAsync(4);
    const value = (((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0) % 1000000;
    pin = String(value).padStart(6, '0');
  }
  const { data, error } = await supabase.functions.invoke('issue-delivery-pin', {
    body: { delivery_id: deliveryId, delivery_pin: pin }
  });
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.error || 'Le code de remise n’a pas pu être émis.');
  if (
    typeof data.delivery_pin !== 'string' || !/^\d{6}$/.test(data.delivery_pin) ||
    data.delivery_pin !== pin ||
    typeof data.expires_in_minutes !== 'number' || !Number.isFinite(data.expires_in_minutes) || data.expires_in_minutes <= 0 ||
    typeof data.sms_sent !== 'boolean'
  ) {
    throw new Error('Le serveur a renvoyé une réponse invalide pour le code de remise. Vérifiez vos livraisons avant de réessayer.');
  }
  return data as { ok: boolean; delivery_pin: string; expires_in_minutes: number; sms_sent: boolean };
}