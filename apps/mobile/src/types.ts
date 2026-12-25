export type AppRole = 'customer' | 'rider' | 'admin';
export type Profile = { id: string; full_name: string; phone_e164: string; role: AppRole };
export type DeliveryStatus = 'pending' | 'assigned' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled' | 'failed';
export type Delivery = {
  id: string; public_reference: string; pickup_label: string; dropoff_label: string;
  parcel_category: 'small_parcel' | 'document' | 'medium_parcel';
  quoted_fare_xof: number; status: DeliveryStatus; created_at: string;
  rider_id?: string | null; delivered_at?: string | null;
};
export type Quote = { quote_id: string; fare_xof: number; distance_meters: number; currency: 'XOF'; expires_at: string };