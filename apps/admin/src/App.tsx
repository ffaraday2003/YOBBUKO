import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, type Session } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const configured = Boolean(url && key);
const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

type Profile = { id: string; full_name: string; phone_e164: string; role: 'customer' | 'rider' | 'admin' };
type Delivery = {
  id: string; public_reference: string; customer_id: string; rider_id: string | null;
  pickup_label: string; dropoff_label: string; quoted_fare_xof: number;
  status: string; created_at: string;
};
type Rider = { user_id: string; vehicle_type: string; is_approved: boolean; is_available: boolean; created_at: string };
type Audit = { id: number; action: string; resource_type: string; resource_id: string | null; details: Record<string, unknown>; created_at: string };
type Tab = 'overview' | 'deliveries' | 'riders' | 'audit' | 'readiness';
type PlatformReadiness = {
  generated_at: string;
  active_service_zones: number;
  active_fare_rules: number;
  rider_applications: number;
  approved_riders: number;
  available_riders: number;
  pending_deliveries: number;
  checks: Record<string, boolean>;
};
const statusNames: Record<string, string> = {
  pending: 'En attente', assigned: 'Livreur proposé', accepted: 'Acceptée',
  picked_up: 'En cours', delivered: 'Livrée', cancelled: 'Annulée', failed: 'Échec'
};
const money = (n: number) => Math.round(n).toLocaleString('fr-FR') + ' FCFA';
const date = (s: string) => new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const errorMessage = (e: unknown) => (e as Error)?.message || 'Une erreur est survenue.';

function Login({ onMessage, message }: { onMessage: (v: string) => void; message: string }) {
  const [phone, setPhone] = useState('+221');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!/^\+[1-9]\d{7,14}$/.test(phone.trim())) return onMessage('Saisissez un numéro au format international.');
    setBusy(true); onMessage('');
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: phone.trim() });
      if (error) throw error;
      setSent(true); onMessage('Code envoyé. Vérifiez votre téléphone.');
    } catch (e) {
      onMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function verify() {
    if (!/^\d{6}$/.test(otp.trim())) return onMessage('Le code doit contenir 6 chiffres.');
    setBusy(true); onMessage('');
    try {
      const { error } = await supabase.auth.verifyOtp({ phone: phone.trim(), token: otp.trim(), type: 'sms' });
      if (error) throw error;
    } catch (e) {
      onMessage(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return <main className="login-wrap">
    <div className="login-card">
      <Brand />
      <p className="eyebrow">CONSOLE D’ADMINISTRATION</p>
      <h1>Pilotez les opérations.</h1>
      <p className="muted">Connectez-vous avec le numéro de téléphone autorisé pour les administrateurs YOBBUKO.</p>
      {message && <p className="notice" role="status" aria-live="polite">{message}</p>}
      {!sent ? <><label>Numéro de téléphone</label><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+221771234567" /><button disabled={busy} onClick={send}>{busy ? 'Envoi…' : 'Recevoir un code SMS'}</button></>
      : <><label>Code de vérification</label><input value={otp} onChange={e => setOtp(e.target.value)} inputMode="numeric" placeholder="123456" /><button disabled={busy} onClick={verify}>{busy ? 'Vérification…' : 'Vérifier le code'}</button><button className="ghost" onClick={() => setSent(false)}>Modifier le numéro</button></>}
      <p className="hint">L’accès est réservé aux comptes dont le rôle administrateur est déjà autorisé dans Supabase.</p>
    </div>
  </main>;
}
function Brand() { return <div className="brand"><span>YOBBU<span className="teal">KO</span></span><small>LA LIVRAISON, SIMPLEMENT.</small></div>; }

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [audit, setAudit] = useState<Audit[]>([]);
  const [readiness, setReadiness] = useState<PlatformReadiness | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(false);
  const [readinessError, setReadinessError] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const authGeneration = useRef(0);
  const refreshSequence = useRef(0);
  const readinessSequence = useRef(0);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('id,full_name,phone_e164,role').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!data || data.role !== 'admin') {
      await supabase.auth.signOut();
      throw new Error('Ce compte ne dispose pas des droits administrateur.');
    }
    return data as Profile;
  }, []);

  const refresh = useCallback(async () => {
    if (!profile) return;
    const request = ++refreshSequence.current;
    setBusy(true);
    try {
      const [d, r, a] = await Promise.all([
        supabase.from('deliveries').select('id,public_reference,customer_id,rider_id,pickup_label,dropoff_label,quoted_fare_xof,status,created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('rider_profiles').select('user_id,vehicle_type,is_approved,is_available,created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('admin_audit_log').select('id,action,resource_type,resource_id,details,created_at').order('created_at', { ascending: false }).limit(50)
      ]);
      if (d.error) throw d.error;
      if (r.error) throw r.error;
      if (a.error) throw a.error;
      const deliveryRows = (d.data || []) as Delivery[];
      const riderRows = (r.data || []) as Rider[];
      const ids = [...new Set([...deliveryRows.map(x => x.customer_id), ...deliveryRows.map(x => x.rider_id).filter(Boolean) as string[], ...riderRows.map(x => x.user_id)])];
      let profileRows: Record<string, Profile> = {};
      if (ids.length) {
        const { data, error } = await supabase.from('profiles').select('id,full_name,phone_e164,role').in('id', ids);
        if (error) throw error;
        profileRows = Object.fromEntries((data || []).map((p: Profile) => [p.id, p]));
      }
      // Publish the dashboard snapshot atomically and only if it is still newest.
      if (request !== refreshSequence.current) return false;
      setDeliveries(deliveryRows);
      setRiders(riderRows);
      setAudit((a.data || []) as Audit[]);
      setProfiles(profileRows);
      setMessage('');
      return true;
    } catch (e) {
      if (request === refreshSequence.current) setMessage(errorMessage(e));
      return false;
    } finally {
      if (request === refreshSequence.current) setBusy(false);
    }
  }, [profile]);

  useEffect(() => {
    let alive = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      const generation = ++authGeneration.current;
      setSession(next);
      setMessage('');
      if (!next) {
        setProfile(null);
        setDeliveries([]);
        setRiders([]);
        setProfiles({});
        setAudit([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      // Defer Supabase queries until after the auth callback returns. Calling
      // Supabase APIs inside onAuthStateChange can contend with its auth lock.
      window.setTimeout(() => {
        void loadProfile(next.user.id).then(nextProfile => {
          if (!alive || generation !== authGeneration.current) return;
          setProfile(nextProfile);
        }).catch(e => {
          if (!alive || generation !== authGeneration.current) return;
          setProfile(null);
          setMessage(errorMessage(e));
        }).finally(() => {
          if (alive && generation === authGeneration.current) setLoading(false);
        });
      }, 0);
    });
    return () => {
      alive = false;
      authGeneration.current += 1;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => { if (profile) void refresh(); }, [profile, refresh]);
  useEffect(() => {
    if (!profile) return;
    const channel = supabase.channel('admin-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, () => { void refresh(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_profiles' }, () => { void refresh(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [profile, refresh]);

  const visibleDeliveries = useMemo(() => filter === 'all' ? deliveries : deliveries.filter(d => d.status === filter), [deliveries, filter]);
  const pendingRiders = riders.filter(r => !r.is_approved);
  const stats = useMemo(() => ({
    total: deliveries.length,
    active: deliveries.filter(d => ['pending','assigned','accepted','picked_up'].includes(d.status)).length,
    completed: deliveries.filter(d => d.status === 'delivered').length,
    pending: deliveries.filter(d => d.status === 'pending').length
  }), [deliveries]);

  async function adminAction(action: 'approve_rider' | 'suspend_rider' | 'assign_pending_delivery', args: { rider_id?: string; delivery_id?: string }) {
    if (busy) return;
    setBusy(true); setMessage('');
    let successMessage = '';
    try {
      const { data, error } = await supabase.functions.invoke('admin-operations', { body: { action, ...args } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (action === 'assign_pending_delivery') {
        if (typeof data?.ok !== 'boolean' || typeof data?.assigned !== 'boolean') {
          throw new Error('Le service d’attribution a renvoyé une réponse invalide. Actualisez les livraisons avant de réessayer.');
        }
        successMessage = data.assigned ? 'Livreur attribué.' : data.message || 'Aucun livreur disponible pour le moment.';
      } else {
        if (data?.ok !== true || data.action !== action) {
          throw new Error('Le service de gestion des livreurs a renvoyé une réponse invalide. Actualisez les profils avant de réessayer.');
        }
        successMessage = action === 'approve_rider' ? 'Livreur approuvé.' : 'Livreur suspendu.';
        if (data.audit_warning === true) successMessage += ' Attention : l’action n’a pas pu être inscrite au journal d’audit.';
      }
    } catch (e) {
      setMessage(errorMessage(e));
      setBusy(false);
      return;
    }
    setMessage(successMessage);
    try {
      const refreshed = await refresh();
      if (!refreshed) setMessage(current => (current ? current + ' ' : '') + 'L’action est enregistrée ; actualisez le tableau pour vérifier le dernier état.');
    } finally { setBusy(false); }
  }

  const loadReadiness = useCallback(async () => {
    const request = ++readinessSequence.current;
    setReadinessLoading(true);
    setReadinessError('');
    try {
      const { data, error } = await supabase.functions.invoke('platform-readiness', { body: {} });
      if (error) throw error;
      if (
        !data ||
        typeof data.active_service_zones !== 'number' ||
        typeof data.active_fare_rules !== 'number' ||
        typeof data.rider_applications !== 'number' ||
        typeof data.approved_riders !== 'number' ||
        typeof data.available_riders !== 'number' ||
        typeof data.pending_deliveries !== 'number' ||
        !data.checks || typeof data.checks !== 'object' ||
        ![
          'service_zone_configured', 'fare_rules_configured', 'rider_onboarding_started',
          'rider_available_for_dispatch', 'orange_sms_configured', 'notification_worker_configured',
          'notification_scheduler_configured', 'pilot_ready'
        ].every(key => typeof data.checks[key] === 'boolean') ||
        typeof data.generated_at !== 'string' || !Number.isFinite(Date.parse(data.generated_at))
      ) {
        throw new Error('La vérification de préparation a renvoyé une réponse incomplète ou invalide.');
      }
      if (request === readinessSequence.current) setReadiness(data as PlatformReadiness);
    } catch (e) {
      if (request === readinessSequence.current) {
        setReadiness(null);
        setReadinessError(errorMessage(e));
      }
    } finally {
      if (request === readinessSequence.current) setReadinessLoading(false);
    }
  }, []);

  useEffect(() => {
    if (profile && tab === 'readiness') void loadReadiness();
  }, [profile, tab, loadReadiness]);

  async function signOut() {
    setMessage('');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      // The auth-state listener clears the dashboard after a confirmed sign-out.
    } catch (e) {
      setMessage(errorMessage(e));
    }
  }

  if (!configured) return <div className="login-wrap"><div className="login-card"><Brand /><h1>Configuration requise</h1><p className="muted">Créez apps/admin/.env à partir de .env.example et renseignez la clé publishable Supabase.</p></div></div>;
  if (loading) return <div className="login-wrap"><div className="loader">Chargement de YOBBUKO…</div></div>;
  if (!session || !profile) return <Login onMessage={setMessage} message={message} />;

  return <div className="shell">
    <aside className="sidebar">
      <Brand />
      <div className="side-label">ESPACE OPÉRATIONS</div>
      {([{ id: 'overview', label: 'Vue d’ensemble', icon: '▦' }, { id: 'deliveries', label: 'Livraisons', icon: '↗' }, { id: 'riders', label: 'Livreurs', icon: '◉' }, { id: 'audit', label: 'Journal d’activité', icon: '≡' }, { id: 'readiness', label: 'Préparation', icon: '✓' }] as const).map(item =>
        <button key={item.id} className={'nav-item ' + (tab === item.id ? 'active' : '')} onClick={() => setTab(item.id)}><span>{item.icon}</span>{item.label}</button>
      )}
      <div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{profile.full_name.slice(0,1).toUpperCase()}</div><div><b>{profile.full_name}</b><small>Administrateur</small></div></div><button className="logout" onClick={signOut}>Déconnexion</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><p className="eyebrow">YOBBUKO / OPÉRATIONS</p><h1>{tab === 'overview' ? 'Vue d’ensemble' : tab === 'deliveries' ? 'Gestion des livraisons' : tab === 'riders' ? 'Gestion des livreurs' : tab === 'audit' ? 'Journal d’activité' : 'Préparation du lancement'}</h1></div><button className="refresh" onClick={() => void refresh()} disabled={busy}>{busy ? 'Actualisation…' : '↻ Actualiser'}</button></header>
      {message && <div className="notice">{message}</div>}
      {tab === 'overview' && <>
        <section className="stats">
          <Stat label="Livraisons visibles" value={stats.total} />
          <Stat label="En cours" value={stats.active} />
          <Stat label="À attribuer" value={stats.pending} />
          <Stat label="Terminées" value={stats.completed} />
        </section>
        <div className="columns">
          <section className="panel"><div className="panel-head"><h2>Dernières livraisons</h2><button className="text-button" onClick={() => setTab('deliveries')}>Tout voir →</button></div><DeliveryTable rows={deliveries.slice(0,8)} profiles={profiles} onAssign={id => void adminAction('assign_pending_delivery',{delivery_id:id})} busy={busy} /></section>
          <section className="panel"><div className="panel-head"><h2>Candidatures livreurs</h2><button className="text-button" onClick={() => setTab('riders')}>Tout voir →</button></div><RiderList rows={pendingRiders.slice(0,6)} profiles={profiles} onApprove={id => void adminAction('approve_rider',{rider_id:id})} busy={busy} /></section>
        </div>
      </>}
      {tab === 'deliveries' && <section className="panel"><div className="panel-head"><h2>Suivi des commandes</h2><select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Tous les statuts</option>{Object.entries(statusNames).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></div><DeliveryTable rows={visibleDeliveries} profiles={profiles} onAssign={id => void adminAction('assign_pending_delivery',{delivery_id:id})} busy={busy} /></section>}
      {tab === 'riders' && <section className="panel"><div className="panel-head"><h2>Profils livreurs</h2><span className="count">{pendingRiders.length} en attente</span></div><RiderList rows={riders} profiles={profiles} onApprove={id => void adminAction('approve_rider',{rider_id:id})} onSuspend={id => void adminAction('suspend_rider',{rider_id:id})} busy={busy} /></section>}
      {tab === 'audit' && <section className="panel"><div className="panel-head"><h2>Actions administratives récentes</h2></div><div className="table-wrap"><table><thead><tr><th>Date</th><th>Action</th><th>Ressource</th><th>Référence</th><th>Détails</th></tr></thead><tbody>{audit.map(a => <tr key={a.id}><td>{date(a.created_at)}</td><td><b>{a.action}</b></td><td>{a.resource_type}</td><td className="mono">{a.resource_id || '—'}</td><td>{JSON.stringify(a.details || {})}</td></tr>)}</tbody></table>{audit.length===0 && <Empty text="Aucune action enregistrée." />}</div></section>}
      {tab === 'readiness' && <section className="panel">
        <div className="panel-head"><div><h2>État opérationnel</h2><p className="muted">Contrôle en lecture seule des prérequis côté serveur. Aucun tarif, périmètre ni compte n’est modifié.</p></div><button className="refresh" onClick={() => void loadReadiness()} disabled={readinessLoading}>{readinessLoading ? 'Vérification…' : '↻ Vérifier'}</button></div>
        {readinessError && <div className="notice" role="alert">{readinessError}</div>}
        {readinessLoading && !readiness && <div className="empty">Vérification des prérequis…</div>}
        {readiness && <>
          <section className="stats readiness-stats">
            <Stat label="Zones actives" value={readiness.active_service_zones} />
            <Stat label="Tarifs actifs" value={readiness.active_fare_rules} />
            <Stat label="Livreurs approuvés" value={readiness.approved_riders} />
            <Stat label="Livreurs disponibles" value={readiness.available_riders} />
          </section>
          <div className="readiness-list">
            {([
              ['service_zone_configured', 'Zone pilote Phase 1 Dakar Centre–Ouest configurée'],
              ['fare_rules_configured', 'Grille tarifaire active'],
              ['rider_onboarding_started', 'Candidatures livreurs reçues'],
              ['rider_available_for_dispatch', 'Livreur disponible pour le dispatch'],
              ['orange_sms_configured', 'Orange SMS et OTP configurés'],
              ['notification_worker_configured', 'Envoi des notifications configuré'],
              ['notification_scheduler_configured', 'Planification des notifications activée'],
              ['pilot_ready', 'Plateforme prête pour le pilote']
            ] as const).map(([key,label]) => <div className="readiness-row" key={key}><span>{label}</span><b className={'readiness-state ' + (readiness.checks[key] ? 'ready' : 'blocked')}>{readiness.checks[key] ? 'Validé' : 'À traiter'}</b></div>)}
          </div>
          <p className="hint">Commandes en attente : {readiness.pending_deliveries}. Dernière vérification : {date(readiness.generated_at)}.</p>
          <p className="hint">Les zones et tarifs doivent être définis et approuvés par l’exploitant. Cet écran ne crée ni n’active automatiquement de configuration opérationnelle.</p>
        </>}
      </section>}
      <footer>YOBBUKO · Console interne · Les changements sensibles sont exécutés côté serveur et journalisés.</footer>
    </main>
  </div>;
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="stat"><span>{label}</span><strong>{value}</strong></div>;
}
function Empty({ text }: { text: string }) { return <div className="empty">{text}</div>; }

function DeliveryTable({ rows, profiles, onAssign, busy }: { rows: Delivery[]; profiles: Record<string,Profile>; onAssign: (id:string)=>void; busy: boolean }) {
  return <div className="table-wrap"><table><thead><tr><th>Référence</th><th>Client</th><th>Trajet</th><th>Statut</th><th>Prix</th><th>Date</th><th></th></tr></thead><tbody>{rows.map(d => <tr key={d.id}>
    <td><b className="mono">{d.public_reference}</b></td>
    <td>{profiles[d.customer_id]?.full_name || 'Client'}</td>
    <td><span className="route">{d.pickup_label}</span><span className="route-arrow">→</span><span className="route">{d.dropoff_label}</span></td>
    <td><span className={'status status-' + d.status}>{statusNames[d.status] || d.status}</span></td>
    <td className="nowrap">{money(d.quoted_fare_xof)}</td><td className="nowrap">{date(d.created_at)}</td>
    <td>{d.status === 'pending' ? <button className="small-action" disabled={busy} onClick={() => onAssign(d.id)}>Attribuer</button> : '—'}</td>
  </tr>)}</tbody></table>{rows.length===0 && <Empty text="Aucune livraison pour ce filtre." />}</div>;
}
function RiderList({ rows, profiles, onApprove, onSuspend, busy }: { rows: Rider[]; profiles: Record<string,Profile>; onApprove: (id:string)=>void; onSuspend?: (id:string)=>void; busy: boolean }) {
  return <div className="rider-list">{rows.map(r => <div className="rider-row" key={r.user_id}><div className="avatar">{(profiles[r.user_id]?.full_name || 'L').slice(0,1).toUpperCase()}</div><div className="rider-info"><b>{profiles[r.user_id]?.full_name || 'Livreur'}</b><span>{profiles[r.user_id]?.phone_e164 || 'Téléphone indisponible'} · {r.vehicle_type === 'motorcycle' ? 'Moto' : r.vehicle_type}</span><small>{r.is_approved ? r.is_available ? 'Approuvé · disponible' : 'Approuvé · hors ligne' : 'En attente de validation'}</small></div><div className="rider-actions">{!r.is_approved ? <button disabled={busy} onClick={() => onApprove(r.user_id)}>Approuver</button> : onSuspend ? <button className="danger" disabled={busy || r.is_available} title={r.is_available ? 'Mettez le livreur hors ligne avant suspension' : 'Suspendre'} onClick={() => onSuspend(r.user_id)}>Suspendre</button> : null}</div></div>)}{rows.length===0 && <Empty text="Aucun profil livreur." />}</div>;
}