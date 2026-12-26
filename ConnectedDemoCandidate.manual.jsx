// MONEDA MUNDIAL 2.0 — DEMOSTRACIÓN CON SUPABASE
// Los MWD son créditos ficticios. Esta aplicación NO mueve dinero real.
// Copia este archivo COMPLETO en App.js de un Snack NUEVO (conserva la versión 1.3).
// Dependencias de Snack: @supabase/supabase-js, @react-native-async-storage/async-storage,
// react-native-url-polyfill, react-native-get-random-values.

import 'react-native-url-polyfill/auto';
import 'react-native-get-random-values';
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, Platform, StatusBar, ActivityIndicator
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIMIT_CENTS, createBoundedReader, formatMWD, availableWalletCents, validAccountHistory, amountToCents, readPending, validSwapWallet, validSwapQuote, readPendingSwap, validPickupId, readPendingPickup, validatePickupOrders, classifyOperationRecovery, classifyConversionRecovery, createConfirmationGuard } from './candidate-financial-guards';
import PartnerRegistryScreen from './PartnerRegistryScreen';
import OfflineRemittanceTracking from './OfflineRemittanceTracking';
import { readReceiptHistory, receiptLabel } from './candidate-receipt-reader';

// Independent candidate: no hosted DEMO endpoint, credential or auth namespace.
// A later, explicitly reviewed revision must provision an isolated environment.
// There is deliberately no runtime configuration switch or fallback.
const DEMO_NETWORK_APPROVED = false;
// Independent approval required for the receipt RPC and its authorization contract.
const DEMO_RECEIPT_HISTORY_ENABLED = false;
const supabase = null;

// Bounded reads only. A timed-out request retains capacity until its transport
// settles, even when it ignores cancellation. No automatic write retries.
const readAccountWithDeadline = createBoundedReader(2);
const readRpcWithDeadline = createBoundedReader(3);
// These RPCs query status or balance, without submitting a transfer or conversion.
// Historical wallet RPC may initialize demo balances; reconciliation locks a row.
const STATUS_BALANCE_RPC = new Set(['mwd_operation_status_demo',
  'mwd_conversion_wallet_demo', 'mwd_pickup_my_orders_demo', 'mwd_conversion_reconcile_demo']);
function readFinancialRpc(name, params = {}) {
  if (!STATUS_BALANCE_RPC.has(name)) throw new Error('READ_NOT_ALLOWED');
  return readRpcWithDeadline(signal => supabase.rpc(name, params).abortSignal(signal));
}
function financialReadMessage(error) {
  if (error?.message === 'READ_TIMEOUT') return 'El servidor tardó demasiado. Vuelve a consultar.';
  if (error?.message === 'READ_BUSY') return 'Hay consultas anteriores aún en curso. Inténtalo cuando terminen.';
  return 'No se pudo verificar la información. Vuelve a consultar.';
}

function uniqueRequestId() {
  if (!globalThis.crypto || !globalThis.crypto.getRandomValues) {
    throw new Error('No hay generador de identificadores seguros disponible.');
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
    hex.slice(16, 20), hex.slice(20, 32)].join('-');
}

function message(title, body) {
  if (Platform.OS === 'web') window.alert(title + '\n' + body);
  else Alert.alert(title, body);
}

function confirmAction(title, detail, action) {
  if (Platform.OS === 'web') {
    if (window.confirm(title + '\n' + detail)) action();
  } else {
    Alert.alert(title, detail, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Confirmar', onPress: action },
    ]);
  }
}

function Btn({ title, onPress, secondary = false, disabled = false }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.buttonSecondary, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );
}

export default function App() {
  if (!DEMO_NETWORK_APPROVED) {
    return <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#07111f" />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.logo}>MONEDA MUNDIAL</Text>
        <Text style={styles.sub}>DEMO • Candidata independiente</Text>
        <Text style={styles.warning}>CONEXIÓN DESACTIVADA</Text>
        <OfflineRemittanceTracking />
        <Text style={styles.muted}>Pendiente de validación técnica y autorización del entorno de pruebas. No se ejecutarán operaciones financieras.</Text>
      </ScrollView>
    </View>;
  }
  return <ConnectedDemo />;
}

function ConnectedDemo() {
  const [authLoading, setAuthLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const authLockRef = useRef(false);
  const [screen, setScreen] = useState('Inicio');
  const [wallet, setWallet] = useState(null);
  const [operations, setOperations] = useState([]);
  const [adminRole, setAdminRole] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [swapWallet, setSwapWallet] = useState(null);
  const [swapFrom, setSwapFrom] = useState('COIN');
  const [swapAmount, setSwapAmount] = useState('');
  const [swapQuote, setSwapQuote] = useState(null);
  const [swapBusy, setSwapBusy] = useState(false);
  const [pickupAmount, setPickupAmount] = useState('');
  const [pickupBusy, setPickupBusy] = useState(false);
  const [pickupResult, setPickupResult] = useState(null);
  const [pickupOrders, setPickupOrders] = useState([]);
  const [pickupOrdersBusy, setPickupOrdersBusy] = useState(false);
  const [pickupCancelBusy, setPickupCancelBusy] = useState(false);
  const [recipientCode, setRecipientCode] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const accountEpochRef = useRef(0);
  const verifiedWalletRef = useRef(null);
  const retryRef = useRef(null);
  const transferConfirmationRef = useRef(null);
  if (!transferConfirmationRef.current) transferConfirmationRef.current = createConfirmationGuard();
  const swapLockRef = useRef(false);
  const pickupLockRef = useRef(false);
  const pickupRetryRef = useRef(null);
  const pickupListRef = useRef(null);
  const [pickupListVerified, setPickupListVerified] = useState(false);
  const swapQuoteRef = useRef(null);
  const swapDraftVersionRef = useRef(0);
  const userId = session?.user?.id;
  // Account refresh reconciliation: reject obsolete responses even when the same
  // account signs out and signs back in before an earlier request finishes.
  const accountActorRef = useRef(null);
  const accountReadVersionRef = useRef(0);
  const [accountRevision, setAccountRevision] = useState(0);

  function clearAccountSnapshot() {
    verifiedWalletRef.current = null;
    setWallet(null);
    setOperations([]);
    setAdminRole(null);
    // Invalidate projections tied to the previous account snapshot, not journals.
    transferConfirmationRef.current.invalidate();
    setSwapWallet(null);
    clearSwapQuote();
    clearPickupList();
    setPickupResult(null);
  }

  useEffect(() => {
    let active = true;
    let authEventSeen = false;
    function applySession(nextSession) {
      const nextActor = nextSession?.user?.id || null;
      if (accountActorRef.current !== nextActor) {
        accountActorRef.current = nextActor;
        accountEpochRef.current += 1;
        accountReadVersionRef.current += 1;
        transferConfirmationRef.current.invalidate();
        setAmount('');
        setRecipientCode('');
        retryRef.current = null;
        clearAccountSnapshot();
        setSyncing(false);
        setSyncNotice('');
        setSwapFrom('COIN');
        setSwapAmount('');
        pickupRetryRef.current = null;
        setPickupAmount('');
        setScreen('Inicio');
        setAccountRevision(revision => revision + 1);
      }
      setSession(nextSession);
    }
    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authEventSeen) return;
        if (error) throw error;
        applySession(data.session);
      })
      .catch(error => { if (active && !authEventSeen) message('Sesión', error.message); })
      .finally(() => { if (active) setAuthLoading(false); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      authEventSeen = true;
      applySession(nextSession);
      setAuthLoading(false);
      // Token refresh for the same account must not navigate away from a form.
    });
    return () => {
      active = false;
      accountActorRef.current = null;
      accountEpochRef.current += 1;
      accountReadVersionRef.current += 1;
      transferConfirmationRef.current.invalidate();
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (userId && accountActorRef.current === userId) refreshAccount(userId);
  }, [userId, accountRevision]);

  async function refreshAccount(id = userId) {
    if (!id || accountActorRef.current !== id) return false;
    const version = ++accountReadVersionRef.current;
    const current = () => accountActorRef.current === id && accountReadVersionRef.current === version;
    clearAccountSnapshot();
    setSyncing(true);
    setSyncNotice('Actualizando...');
    try {
      const [w, h, a, auth] = await readAccountWithDeadline(async signal => {
        // Keep the group's slot until all underlying reads settle.
        const results = await Promise.allSettled([
        supabase.from('mwd_wallets')
          .select('user_id,account_code,balance_cents,reserved_cents')
          .eq('user_id', id).abortSignal(signal).single(),
        DEMO_RECEIPT_HISTORY_ENABLED
          ? readReceiptHistory({client:supabase,enabled:true,actor:id,isCurrent:current,signal}).then(data=>({data}))
          : supabase.from('mwd_operations')
          .select('id,kind,source_user_id,destination_user_id,amount_cents,created_at')
          .or(`source_user_id.eq.${id},destination_user_id.eq.${id}`)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50).abortSignal(signal),
        supabase.from('mwd_admin_roles').select('user_id,role').eq('user_id', id).abortSignal(signal).maybeSingle(),
        ]);
        const values = results.map(item => { if (item.status === 'rejected') throw item.reason; return item.value; });
        for (const value of values) {
          if (!value || value.error) throw value?.error || new Error('Respuesta no verificada.');
        }
        if (signal.aborted || !current()) throw new Error('READ_TIMEOUT');
        // getSession cannot be aborted; keep the read slot until it actually settles.
        const auth = await supabase.auth.getSession();
        return [...values, auth];
      });
      if (!current()) return false;
      if (auth?.error || auth?.data?.session?.user?.id !== id) {
        throw new Error('No se pudo verificar la sesión de tu cuenta.');
      }
      if (w.data?.user_id !== id ||
          availableWalletCents(w.data) === null ||
          typeof w.data.account_code !== 'string' || !w.data.account_code) {
        throw new Error('No se pudo verificar el saldo de tu cuenta.');
      }
      if (!validAccountHistory(h.data, id)) {
        throw new Error('No se pudo verificar el historial de tu cuenta.');
      }
      if (a.data && a.data.user_id !== id) {
        throw new Error('No se pudieron verificar los permisos de tu cuenta.');
      }
      verifiedWalletRef.current = w.data;
      setWallet(w.data);
      setOperations(h.data);
      setAdminRole(a.data?.role || null);
      setSyncNotice('Saldo e historial actualizados correctamente.');
      return true;
    } catch (error) {
      if (!current()) return false;
      clearAccountSnapshot();
      setScreen('Inicio');
      setSyncNotice('Saldo e historial no verificados. Actualiza antes de continuar.');
      message('Sincronización', financialReadMessage(error));
      return false;
    } finally {
      if (current()) setSyncing(false);
    }
  }

  async function authenticate(action) {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return message('Correo', 'Introduce un correo válido.');
    if (password.length < 8) return message('Contraseña', 'Debe tener por lo menos 8 caracteres.');
    if (authLockRef.current) return;
    authLockRef.current = true;
    setAuthBusy(true);
    try {
      if (action === 'register') {
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password });
        if (error) throw error;
        message('Registro de prueba', data.session
          ? 'Cuenta creada. Iniciaste sesión correctamente.'
          : 'Revisa tu correo para confirmar el registro. Luego regresa e inicia sesión.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
      }
      setPassword('');
    } catch (error) {
      message('Acceso', error.message || 'No se pudo completar la operación.');
    } finally {
      authLockRef.current = false;
      setAuthBusy(false);
    }
  }

  function changeAmount(value) { transferConfirmationRef.current.invalidate(); setAmount(value); }
  function changeRecipient(value) { transferConfirmationRef.current.invalidate(); setRecipientCode(value); }

  // This lock covers storage and RPC work across account changes. A stale
  // callback cannot clear a newer operation or publish another user's result.
  async function executeOperation(intent, actor, epoch) {
    if (busyRef.current || swapLockRef.current || pickupLockRef.current || authLockRef.current || !actor || accountActorRef.current !== actor || accountEpochRef.current !== epoch) return;
    busyRef.current = true;
    setBusy(true);
    const active = () => accountActorRef.current === actor && accountEpochRef.current === epoch;
    const key = 'mwd_pending_operation:' + actor;
    let pending = null;
    let journalReady = false;
    try {
      pending = readPending(await AsyncStorage.getItem(key), actor);
      if (!active()) return;
      journalReady = true;
      if (pending) {
        const auth = await supabase.auth.getSession();
        if (!active()) return;
        if (auth.error || auth.data.session?.user?.id !== actor) throw new Error('Sesión no verificada.');
        const status = await readFinancialRpc('mwd_operation_status_demo', { p_request_id: pending.id });
        if (!active()) return;
        if (status.error) throw status.error;
        const recovery = classifyOperationRecovery(pending, status.data, intent);
        if (recovery === 'invalid') throw new Error('Referencia o estado inconsistente.');
        if (recovery === 'processed') {
          await AsyncStorage.removeItem(key);
          if (!active()) return;
          retryRef.current = null;
          setScreen('Inicio');
          setAmount('');
          setRecipientCode('');
          const synchronized = await refreshAccount(actor);
          if (!active()) return;
          message('Operación anterior confirmada', synchronized
            ? 'La solicitud ya estaba registrada. No se enviará una operación nueva.'
            : 'La solicitud ya estaba registrada, pero el saldo e historial aún no están verificados. Actualiza antes de continuar.');
          return;
        }
        if (recovery === 'review') {
          transferConfirmationRef.current.invalidate();
          retryRef.current = pending;
          setAmount(formatMWD(pending.cents));
          setRecipientCode(pending.code);
          setScreen(pending.type === 'transfer' ? 'Transferir' : 'Aportar');
          message('Operación pendiente', 'Revisa los datos recuperados y confirma únicamente si deseas reintentar esa misma solicitud.');
          return;
        }
      } else {
        retryRef.current = null;
        if (!intent) {
          message('Operaciones pendientes', 'No hay una referencia pendiente guardada en este dispositivo.');
          return;
        }
        // A retry-only confirmation can never become a new write.
        if (intent.requestId) return message('Referencia resuelta', 'Actualiza el saldo antes de crear otra operación.');
        const verified = verifiedWalletRef.current;
        if (accountReadVersionRef.current !== intent.snapshotVersion ||
            verified?.user_id !== actor || availableWalletCents(verified) === null ||
            intent.cents > availableWalletCents(verified) ||
            (intent.type === 'transfer' && intent.code === verified.account_code)) {
          return message('Saldo no verificado', 'Actualiza saldo e historial antes de continuar.');
        }
        pending = {userId: actor, type: intent.type, cents: intent.cents, code: intent.code,
          id: uniqueRequestId(), createdAt: new Date().toISOString()};
        await AsyncStorage.setItem(key, JSON.stringify(pending));
        if (!active()) return;
      }
      const auth = await supabase.auth.getSession();
      if (!active()) return;
      if (auth.error || auth.data.session?.user?.id !== actor) throw new Error('Sesión no verificada.');
      accountReadVersionRef.current += 1;
      clearAccountSnapshot();
      setSyncing(false);
      const response = pending.type === 'transfer'
        ? await supabase.rpc('mwd_transfer_demo', {
            p_recipient_code: pending.code, p_amount_cents: pending.cents, p_request_id: pending.id,
          })
        : await supabase.rpc('mwd_contribute_demo', {
            p_amount_cents: pending.cents, p_request_id: pending.id,
          });
      if (!active()) return;
      if (response.error || !['ok', 'already_processed'].includes(response.data?.status) ||
          typeof response.data.operation_id !== 'string' ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(response.data.operation_id)) {
        throw new Error('Resultado no confirmado.');
      }
      // A successful mutation response is not enough to discard the recovery key.
      // Independently correlate the server's status with the original intent.
      const authAfter = await supabase.auth.getSession();
      if (!active()) return;
      if (authAfter.error || authAfter.data.session?.user?.id !== actor) throw new Error('Sesión no verificada.');
      const confirmation = await readFinancialRpc('mwd_operation_status_demo', {p_request_id:pending.id});
      if (!active()) return;
      if (confirmation.error ||
          classifyOperationRecovery(pending,confirmation.data,null) !== 'processed' ||
          confirmation.data.operationId !== response.data.operation_id) {
        throw new Error('Conciliación de la operación pendiente.');
      }
      await AsyncStorage.removeItem(key);
      if (!active()) return;
      retryRef.current = null;
      setAmount('');
      setRecipientCode('');
      setScreen('Inicio');
      const synchronized = await refreshAccount(actor);
      if (!active()) return;
      message('Operación ficticia confirmada', synchronized
        ? 'La solicitud quedó registrada. No se enviará de nuevo.'
        : 'La solicitud quedó registrada, pero el saldo e historial aún no están verificados. Actualiza antes de continuar.');
    } catch (error) {
      if (active()) {
        // A failed recovery is not evidence that the previous balance is current.
        accountReadVersionRef.current += 1;
        clearAccountSnapshot();
        setSyncing(false);
        setSyncNotice('Saldo e historial no verificados. Revisa la operación pendiente.');
        if (pending) retryRef.current = pending;
        setScreen('Inicio');
        message('Operación no verificada', journalReady
          ? 'No se pudo confirmar el resultado. No crees otra solicitud; utiliza Revisar operación pendiente.'
          : 'No se pudo leer la referencia local. No se enviaron nuevas operaciones.');
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function reviewPendingOperation() {
    transferConfirmationRef.current.invalidate();
    return executeOperation(null, userId, accountEpochRef.current);
  }

  function prepareOperation(type) {
    if (busyRef.current || swapLockRef.current || pickupLockRef.current || authLockRef.current || accountActorRef.current !== userId || !userId) return;
    const cents = amountToCents(amount);
    if (cents === null) return message('Cantidad inválida', 'Introduce un importe positivo, máximo 1,000,000 MWD y dos decimales.');
    const code = type === 'transfer' ? recipientCode.trim().toUpperCase() : '';
    if (type === 'transfer' && !/^MWD-[A-F0-9]{16}$/.test(code)) {
      return message('Identificador', 'Introduce el código MWD- seguido de 16 caracteres.');
    }
    const actor = userId;
    const epoch = accountEpochRef.current;
    const retry = retryRef.current;
    if (retry && (retry.userId !== actor || retry.type !== type || retry.cents !== cents || retry.code !== code)) {
      return message('Operación pendiente', 'Resuelve primero la referencia anterior con los mismos datos.');
    }
    const intent = {type, cents, code, snapshotVersion: accountReadVersionRef.current, requestId: retry?.id};
    const consumeConfirmation = transferConfirmationRef.current.issue();
    confirmAction(type === 'transfer' ? 'Transferencia de prueba' : 'Aportación de prueba',
      `${formatMWD(cents)} MWD ficticios${type === 'transfer' ? '\nDestino: ' + code : '\nFondo de demostración'}`,
      () => {
        if (accountActorRef.current !== actor || accountEpochRef.current !== epoch || !consumeConfirmation()) return;
        void executeOperation(intent, actor, epoch);
      });
  }

  async function logout() {
    if (busyRef.current || swapLockRef.current || pickupLockRef.current) return message('Operación en curso', 'Espera a que termine la consulta de la referencia.');
    if (authLockRef.current) return;
    transferConfirmationRef.current.invalidate();
    authLockRef.current = true;
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setPassword('');
    } catch {
      message('Salida no confirmada', 'No se pudo confirmar el cierre de sesión.');
    } finally {
      authLockRef.current = false;
      setAuthBusy(false);
    }
  }

  const microDisplay = value => Number.isSafeInteger(value) && value >= 0
    ? String(Math.floor(value / 1000000)) + '.' + String(value % 1000000).padStart(6,'0')
    : 'No verificado';

  function clearSwapQuote() {
    swapDraftVersionRef.current += 1;
    swapQuoteRef.current = null;
    setSwapQuote(null);
  }

  function beginSwap() {
    const actor = userId;
    if (!actor || accountActorRef.current !== actor || swapLockRef.current ||
        busyRef.current || pickupLockRef.current || authLockRef.current || verifiedWalletRef.current?.user_id !== actor) return null;
    const epoch = accountEpochRef.current;
    const snapshot = accountReadVersionRef.current;
    swapLockRef.current = true;
    setSwapBusy(true);
    return {actor, active: () => accountActorRef.current === actor &&
      accountEpochRef.current === epoch && accountReadVersionRef.current === snapshot};
  }

  function endSwap() {
    swapLockRef.current = false;
    setSwapBusy(false);
  }

  async function checkSwapSession(ctx) {
    const auth = await supabase.auth.getSession();
    if (!ctx.active()) return false;
    if (auth.error || auth.data.session?.user?.id !== ctx.actor) throw new Error('Sesión no verificada.');
    return true;
  }

  async function loadSwapWallet() {
    const ctx = beginSwap();
    if (!ctx) return;
    setSwapWallet(null);
    clearSwapQuote();
    try {
      if (!(await checkSwapSession(ctx))) return;
      const {data,error} = await readFinancialRpc('mwd_conversion_wallet_demo');
      if (!ctx.active()) return;
      if (error || !validSwapWallet(data)) throw new Error('Saldo no verificado.');
      setSwapWallet(data);
    } catch (error) {
      if (ctx.active()) message('Monedas de prueba', financialReadMessage(error));
    } finally { endSwap(); }
  }

  async function requestSwapQuote(recoveryOnly = false) {
    const ctx = beginSwap();
    if (!ctx) return;
    clearSwapQuote();
    const draft = swapDraftVersionRef.current;
    const active = () => ctx.active() && swapDraftVersionRef.current === draft;
    try {
      const saved = readPendingSwap(await AsyncStorage.getItem('mwd:pending-swap:' + ctx.actor), ctx.actor);
      if (!active()) return;
      if (saved) {
        if (!(await checkSwapSession(ctx)) || !active()) return;
        const result = await readFinancialRpc('mwd_conversion_reconcile_demo', {p_quote_id:saved.quoteId});
        if (!active()) return;
        const state = result.error ? 'invalid' : classifyConversionRecovery(saved,result.data);
        if (state === 'invalid') throw new Error('Conciliación no verificable.');
        if (state === 'executed' || state === 'expired') {
          await AsyncStorage.removeItem('mwd:pending-swap:' + ctx.actor);
          if (!active()) return;
          setSwapWallet(null);
          setSwapAmount('');
          message(state === 'executed' ? 'Conversión recuperada' : 'Cotización vencida',
            state === 'executed' ? 'El servidor confirmó la referencia. Consulta los saldos.' : 'El servidor confirma que no fue ejecutada. Consulta los saldos antes de cotizar.');
          return;
        }
        const recovered = {quote: saved, recovered: true};
        swapQuoteRef.current = recovered;
        setSwapQuote(saved);
        setSwapFrom(saved.fromAsset);
        setSwapAmount(String(saved.amountInMicro / 1000000));
        message('Conversión pendiente', 'El servidor informa que sigue cotizada. Revisa la referencia antes de confirmar.');
        return;
      }
      if (recoveryOnly) return message('Conversiones pendientes', 'No hay una referencia pendiente guardada.');
      const normalized = swapAmount.trim().replace(',', '.');
      if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(normalized)) {
        return message('Cantidad inválida', 'Usa hasta seis decimales.');
      }
      const [whole, fraction = ''] = normalized.split('.');
      const micro = Number(whole) * 1000000 + Number(fraction.padEnd(6, '0'));
      if (!Number.isSafeInteger(micro) || micro < 1000000 || micro > 10000000000) {
        return message('Cantidad inválida', 'Introduce entre 1 y 10,000 unidades de prueba.');
      }
      if (!validSwapWallet(swapWallet) ||
          micro > (swapFrom === 'COIN' ? swapWallet.coinMicro : swapWallet.stableMicro)) {
        return message('Saldo insuficiente o no verificado', 'Consulta los saldos antes de cotizar.');
      }
      if (!(await checkSwapSession(ctx)) || !active()) return;
      const {data,error} = await supabase.rpc('mwd_conversion_quote_demo', {
        p_from_asset: swapFrom, p_amount_micro: micro, p_client_request_id: uniqueRequestId(),
      });
      if (!active()) return;
      if (error || !validSwapQuote(data) || data.toAsset !== (swapFrom === 'COIN' ? 'STABLE' : 'COIN') ||
          Date.parse(data.expiresAt) <= Date.now()) throw new Error('Cotización no verificada.');
      if (data.fromAsset !== swapFrom || data.amountInMicro !== micro) throw new Error('Importe o dirección no verificados.');
      const quote = {quoteId:data.quoteId, fromAsset:swapFrom, toAsset:data.toAsset,
        amountInMicro:micro, amountOutMicro:data.amountOutMicro, feeOutMicro:data.feeOutMicro, expiresAt:data.expiresAt};
      swapQuoteRef.current = {quote, recovered:false};
      setSwapQuote(quote);
    } catch {
      if (active()) message('Cotización', 'No se pudo verificar la cotización o referencia local. No se confirmó ninguna conversión.');
    } finally { endSwap(); }
  }

  async function confirmSwap(expected) {
    if (!expected || swapQuoteRef.current !== expected) return;
    const ctx = beginSwap();
    if (!ctx) return;
    const quote = expected.quote;
    const key = 'mwd:pending-swap:' + ctx.actor;
    const draft = swapDraftVersionRef.current;
    const active = () => ctx.active() && swapDraftVersionRef.current === draft;
    try {
      const saved = readPendingSwap(await AsyncStorage.getItem(key), ctx.actor);
      if (!active() || swapQuoteRef.current !== expected) return;
      if (saved && (saved.quoteId !== quote.quoteId || !expected.recovered)) {
        clearSwapQuote();
        return message('Conversión pendiente', 'Recupera la referencia anterior antes de confirmar.');
      }
      if (!saved) {
        if (expected.recovered || Date.parse(quote.expiresAt) <= Date.now()) {
          clearSwapQuote();
          return message('Cotización vencida o resuelta', 'Consulta los saldos y solicita otra cotización.');
        }
        await AsyncStorage.setItem(key, JSON.stringify({userId:ctx.actor,quote}));
      }
      if (!active() || !(await checkSwapSession(ctx)) || !active()) return;
      if (expected.recovered) {
        const status = await readFinancialRpc('mwd_conversion_reconcile_demo', {p_quote_id:quote.quoteId});
        if (!active()) return;
        const state = status.error ? 'invalid' : classifyConversionRecovery(quote,status.data);
        if (state !== 'quoted') {
          if (state === 'executed' || state === 'expired') {
            await AsyncStorage.removeItem(key);
            if (!active()) return;
            clearSwapQuote();
            setSwapWallet(null);
            message('Referencia resuelta', 'Consulta los saldos; no se envió una nueva confirmación.');
            return;
          }
          throw new Error('Conciliación no verificable.');
        }
        if (!(await checkSwapSession(ctx)) || !active()) return;
      }
      // Preserve the exact reference on ambiguous outcomes, even after expiry.
      // Only the server may decide whether a previous confirmation was processed.
      swapQuoteRef.current = null;
      setSwapQuote(null);
      setSwapWallet(null);
      const {data,error} = await supabase.rpc('mwd_conversion_confirm_demo', {p_quote_id:quote.quoteId});
      if (!active()) return;
      if (error || !['ok','already_processed'].includes(data?.status)) throw new Error('Resultado no confirmado.');
      if (!(await checkSwapSession(ctx)) || !active()) return;
      const verifiedResult = await readFinancialRpc('mwd_conversion_reconcile_demo', {p_quote_id:quote.quoteId});
      if (!active()) return;
      if (verifiedResult.error || classifyConversionRecovery(quote,verifiedResult.data) !== 'executed')
        throw new Error('Conciliación de conversión pendiente.');
      await AsyncStorage.removeItem(key);
      if (!active()) return;
      setSwapAmount('');
      message('Conversión ficticia confirmada', 'La referencia ya quedó registrada.');
      try {
        if (!(await checkSwapSession(ctx)) || !active()) return;
        const result = await readFinancialRpc('mwd_conversion_wallet_demo');
        if (!active()) return;
        if (result.error || !validSwapWallet(result.data)) throw new Error('Saldo pendiente.');
        setSwapWallet(result.data);
      } catch {
        if (active()) message('Saldo pendiente', 'La conversión fue confirmada. Pulsa Consultar saldos.');
      }
    } catch {
      if (active()) {
        clearSwapQuote();
        setSwapWallet(null);
        message('Conversión no verificada', 'No crees otra conversión. Utiliza Revisar conversión pendiente.');
      }
    } finally { endSwap(); }
  }

  function clearPickupList() {
    pickupListRef.current = null;
    setPickupListVerified(false);
    setPickupOrders([]);
  }

  function beginPickup(kind) {
    const actor = userId;
    if (!actor || accountActorRef.current !== actor || pickupLockRef.current ||
        busyRef.current || swapLockRef.current || authLockRef.current || verifiedWalletRef.current?.user_id !== actor) return null;
    const epoch = accountEpochRef.current;
    const snapshot = accountReadVersionRef.current;
    pickupLockRef.current = true;
    if (kind === 'list') setPickupOrdersBusy(true);
    else if (kind === 'cancel') setPickupCancelBusy(true);
    else setPickupBusy(true);
    return {actor, epoch, active: () => accountActorRef.current === actor &&
      accountEpochRef.current === epoch && accountReadVersionRef.current === snapshot};
  }

  function endPickup() {
    pickupLockRef.current = false;
    setPickupBusy(false);
    setPickupOrdersBusy(false);
    setPickupCancelBusy(false);
  }

  async function checkPickupSession(ctx) {
    const auth = await supabase.auth.getSession();
    if (!ctx.active()) return false;
    if (auth.error || auth.data.session?.user?.id !== ctx.actor) throw new Error('Sesión no verificada.');
    return true;
  }

  async function createDemoPickup(recoveryOnly = false) {
    const ctx = beginPickup('create');
    if (!ctx) return;
    const key = 'mwd_pending_pickup:' + ctx.actor;
    const expected = pickupRetryRef.current;
    const cents = amountToCents(pickupAmount);
    setPickupResult(null);
    try {
      let pending = readPendingPickup(await AsyncStorage.getItem(key), ctx.actor);
      if (!ctx.active()) return;
      if (pending && (recoveryOnly || expected?.id !== pending.id || cents !== pending.cents)) {
        pickupRetryRef.current = pending;
        setPickupAmount(formatMWD(pending.cents));
        message('Orden pendiente', 'Revisa el importe recuperado. Pulsa Crear orden ficticia para reintentar únicamente la misma referencia.');
        return;
      }
      if (!pending) {
        pickupRetryRef.current = null;
        if (recoveryOnly) return message('Órdenes pendientes', 'No hay una referencia pendiente guardada.');
        if (expected) return message('Referencia resuelta', 'Consulta Mis retiros antes de iniciar otra orden.');
        if (cents === null || cents < 100 || cents > 100000) {
          return message('Monto inválido', 'Usa entre 1.00 y 1000.00 MWD ficticios.');
        }
        pending = {userId:ctx.actor,cents,destinationCountry:'HN',id:uniqueRequestId(),createdAt:new Date().toISOString()};
        await AsyncStorage.setItem(key, JSON.stringify(pending));
      }
      if (!ctx.active() || !(await checkPickupSession(ctx)) || !ctx.active()) return;
      pickupRetryRef.current = pending;
      clearPickupList();
      const {data,error} = await supabase.rpc('mwd_pickup_create_demo', {
        p_destination_country:pending.destinationCountry,p_amount_cents:pending.cents,p_request_id:pending.id,
      });
      if (!ctx.active()) return;
      if (error || !['created','already_created'].includes(data?.status) ||
          !validPickupId(data.orderId) || data.realPaymentsEnabled !== false ||
          (data.status === 'created' && (data.isFunded !== false || data.canPayOut !== false ||
            data.amountCents !== pending.cents || data.destinationCountry !== 'HN'))) {
        throw new Error('Resultado no verificable.');
      }
      if (!(await checkPickupSession(ctx)) || !ctx.active()) return;
      const listing = await readFinancialRpc('mwd_pickup_my_orders_demo');
      if (!ctx.active()) return;
      const orders = listing.error ? null : validatePickupOrders(listing.data);
      const matched = orders?.find(order => order.orderId === data.orderId);
      // The bounded list may omit an older order. Absence is not proof of failure.
      // Preserve the exact journal for review rather than creating a new order.
      if (!matched || matched.amountCents !== pending.cents ||
          matched.destinationCountry !== pending.destinationCountry)
        throw new Error('Conciliación de orden pendiente.');
      await AsyncStorage.removeItem(key);
      if (!ctx.active()) return;
      pickupRetryRef.current = null;
      // Do not persist or redisplay a secret pickup code on a recovered order.
      setPickupResult({status:data.status,orderId:data.orderId,expiresAt:data.expiresAt,
        pickupCode:data.status === 'created' && typeof data.pickupCode === 'string' ? data.pickupCode : null});
      setPickupAmount('');
      if (data.status === 'already_created') message('Orden recuperada', 'La orden ya existe. Consulta Mis retiros; no crees otra para recuperar el código.');
    } catch {
      if (ctx.active()) message('Orden no verificada', 'No se pudo confirmar el resultado. Revisa la referencia pendiente antes de crear otra orden.');
    } finally { endPickup(); }
  }

  async function readPickupOrders(ctx) {
    clearPickupList();
    if (!(await checkPickupSession(ctx))) return;
    const {data,error} = await readFinancialRpc('mwd_pickup_my_orders_demo');
    if (!ctx.active()) return;
    const verified = error ? null : validatePickupOrders(data);
    if (!verified) throw new Error('Lista no verificada.');
    pickupListRef.current = {actor:ctx.actor,epoch:ctx.epoch,orders:verified};
    setPickupOrders(verified);
    setPickupListVerified(true);
  }

  async function loadPickupOrders() {
    const ctx = beginPickup('list');
    if (!ctx) return;
    setPickupResult(null);
    try { await readPickupOrders(ctx); }
    catch (error) { if (ctx.active()) message('Órdenes no verificadas', financialReadMessage(error)); }
    finally { endPickup(); }
  }

  async function cancelDemoPickup(order, expectedList) {
    if (!expectedList || pickupListRef.current !== expectedList ||
        !expectedList.orders.includes(order) || order.status !== 'pending') return;
    const ctx = beginPickup('cancel');
    if (!ctx) return;
    try {
      if (expectedList.actor !== ctx.actor || expectedList.epoch !== ctx.epoch ||
          !(await checkPickupSession(ctx)) || !ctx.active() || pickupListRef.current !== expectedList) return;
      clearPickupList();
      setPickupResult(null);
      const {data,error} = await supabase.rpc('mwd_pickup_cancel_demo', {p_order_id:order.orderId});
      if (!ctx.active()) return;
      if (error || !['cancelled','already_cancelled'].includes(data?.status) || data.orderId !== order.orderId)
        throw new Error('Cancelación no confirmada.');
      await readPickupOrders(ctx);
      if (!ctx.active()) return;
      const resolved = pickupListRef.current?.orders.find(item => item.orderId === order.orderId);
      if (!resolved || resolved.status !== 'cancelled' ||
          resolved.amountCents !== order.amountCents || resolved.destinationCountry !== order.destinationCountry)
        throw new Error('Conciliación de cancelación pendiente.');
      message('Orden ficticia', 'La cancelación fue confirmada.');
    } catch {
      if (ctx.active()) message('Cancelación no verificada', 'Actualiza Mis retiros para comprobar el estado de esa misma orden.');
    } finally { endPickup(); }
  }

  function navigate(to) {
    if (busyRef.current || swapLockRef.current || pickupLockRef.current || authLockRef.current) return;
    transferConfirmationRef.current.invalidate();
    clearSwapQuote();
    setPickupResult(null);
    clearPickupList();
    setScreen(to);
    if (to === 'Convertir') loadSwapWallet();
    if (to === 'MisRetiros') loadPickupOrders();
    setAmount('');
    setRecipientCode('');
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#07111f" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.logo}>🌐 MONEDA MUNDIAL</Text>
        <Text style={styles.sub}>MWD • Versión 2.0 • Supabase</Text>
        <Text style={styles.warning}>SOLO DEMOSTRACIÓN • SIN DINERO REAL</Text>

        {authLoading ? <ActivityIndicator color="#4a8dff" size="large" /> : !session ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Accede a Moneda Mundial</Text>
            <Text style={styles.muted}>Crea una cuenta de prueba o inicia sesión.</Text>
            <TextInput style={styles.input} placeholder="Correo electrónico"
              placeholderTextColor="#9fb1c8" keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} />
            <TextInput style={styles.input} placeholder="Contraseña (8 caracteres mínimo)"
              placeholderTextColor="#9fb1c8" autoCapitalize="none"
              secureTextEntry value={password} onChangeText={setPassword} />
            <Btn title={authBusy ? 'Espera...' : 'Iniciar sesión'} onPress={() => authenticate('login')} disabled={authBusy} />
            <Btn title="Crear cuenta de prueba" secondary onPress={() => authenticate('register')} disabled={authBusy} />
            <Text style={styles.muted}>Cada cuenta nueva recibe 10,000 MWD ficticios. Si Supabase solicita confirmar el correo, revisa tu bandeja de entrada.</Text>
          </View>
        ) : (
          <>
            {screen !== 'Inicio' && <Btn title="← Volver al inicio" secondary onPress={() => navigate('Inicio')} disabled={busy} />}
            {screen === 'Inicio' && <>
              <View style={styles.card}>
                <Text style={styles.muted}>TU CUENTA PERSONAL DE PRUEBA</Text>
                <Text style={styles.small}>{session.user.email}</Text>
                <Text style={styles.balance}>{availableWalletCents(wallet) !== null ? formatMWD(availableWalletCents(wallet)) : '...'} MWD</Text>
                <Text style={styles.muted}>Saldo disponible ficticio</Text>
                <Text style={styles.small}>Saldo total: {wallet ? formatMWD(wallet.balance_cents) : 'No verificado'} MWD</Text>
                <Text style={styles.small}>Saldo reservado: {wallet ? formatMWD(wallet.reserved_cents) : 'No verificado'} MWD</Text>
                <Text selectable style={styles.code}>{wallet?.account_code || 'Cargando identificador...'}</Text>
              </View>
              <Btn title="Revisar operación pendiente" secondary onPress={reviewPendingOperation} disabled={busy || authBusy || swapBusy || pickupBusy || pickupOrdersBusy || pickupCancelBusy} />
              <Btn title="Transferir MWD entre usuarios" onPress={() => navigate('Transferir')} disabled={!wallet} />
              <Btn title="Registrar aportación ficticia" onPress={() => navigate('Aportar')} disabled={!wallet} />
              <Btn title="Mis movimientos" secondary onPress={() => navigate('Historial')} disabled={!wallet || syncing} />
              <Btn title="Remesas y retiros ficticios" secondary onPress={() => navigate("Retiros")} disabled={!wallet || syncing || busy || swapBusy || pickupBusy} />
              <Btn title="Mis retiros ficticios" secondary onPress={() => navigate("MisRetiros")} disabled={!wallet || syncing || busy || swapBusy || pickupBusy} />
              <Btn title="Coin / Digital (simulador)" secondary onPress={() => navigate('Convertir')} disabled={!wallet || syncing || busy || swapBusy} />
              <Btn title="Mi cuenta / recibir" secondary onPress={() => navigate('Cuenta')} disabled={!wallet || syncing} />
              <Btn title={syncing ? "Actualizando..." : "Actualizar saldo e historial"} secondary onPress={() => {
                if (!busyRef.current && !swapLockRef.current && !pickupLockRef.current) void refreshAccount();
              }} disabled={syncing || busy || swapBusy || pickupBusy || pickupOrdersBusy || pickupCancelBusy} />
              {!!syncNotice && <Text style={styles.muted}>{syncNotice}</Text>}
              <Btn title="Administración" secondary onPress={() => navigate('Admin')} disabled={!wallet || syncing} />
              <Btn title="Cerrar sesión" secondary onPress={logout} disabled={authBusy || busy || swapBusy || pickupBusy || pickupOrdersBusy || pickupCancelBusy} />
            </>}

            {screen === 'MisRetiros' && wallet && !syncing && <View style={styles.card}>
              <Text style={styles.heading}>Mis retiros ficticios</Text>
              <Text style={styles.muted}>Solo aparecen las órdenes de tu cuenta. No se entrega dinero real.</Text>
              <Btn title={pickupOrdersBusy ? 'Consultando...' : 'Actualizar mis órdenes'}
                secondary onPress={loadPickupOrders} disabled={pickupOrdersBusy || pickupCancelBusy} />
              {!pickupOrdersBusy && !pickupListVerified && <Text style={styles.muted}>Lista pendiente de verificar. Pulsa Actualizar mis órdenes.</Text>}
              {!pickupOrdersBusy && pickupListVerified && pickupOrders.length === 0 && <Text style={styles.muted}>No hay órdenes para mostrar.</Text>}
              {pickupOrders.map(order => (
                <View key={order.orderId} style={styles.card}>
                  <Text style={styles.small}>Destino: {order.destinationCountry === 'HN' ? 'Honduras' : order.destinationCountry}</Text>
                  <Text style={styles.small}>Monto: {formatMWD(order.amountCents)} MWD ficticios</Text>
                  <Text style={styles.small}>Estado: {order.status}</Text>
                  <Text style={styles.muted}>Creada: {new Date(order.createdAt).toLocaleString()}</Text>
                  <Text style={styles.muted}>Vence: {new Date(order.expiresAt).toLocaleString()}</Text>
                  <Text selectable style={styles.muted}>Referencia: {order.orderId}</Text>
                  {order.status === 'pending' && <Btn title={pickupCancelBusy ? 'Procesando...' : 'Cancelar esta orden'}
                    secondary disabled={pickupCancelBusy || pickupOrdersBusy}
                    onPress={() => {
                      const expectedList = pickupListRef.current;
                      if (!expectedList?.orders.includes(order)) return;
                      confirmAction('Cancelar orden ficticia',
                        'Esta acción cancelará la orden seleccionada. No afecta dinero real.',
                        () => cancelDemoPickup(order, expectedList));
                    }} />}
                </View>
              ))}
            </View>}

            {screen === 'Retiros' && wallet && !syncing && <View style={styles.card}>
              <Text style={styles.heading}>Retiro ficticio a Honduras</Text>
              <Text style={styles.warning}>Solo simulación. No se entrega dinero real.</Text>
              <Text style={styles.muted}>Monto de prueba: 1.00 a 1000.00 MWD</Text>
              <TextInput style={styles.input} placeholder="Ejemplo: 10.00"
                placeholderTextColor="#9fb1c8" keyboardType="decimal-pad"
                value={pickupAmount} onChangeText={setPickupAmount} editable={!pickupBusy} />
              <Text style={styles.muted}>Máximo 5 órdenes nuevas por hora por cuenta. Vigencia: 24 horas.</Text>
              <Btn title={pickupBusy ? 'Creando...' : 'Crear orden ficticia'}
                onPress={() => createDemoPickup(false)} disabled={pickupBusy} />
              <Btn title="Revisar orden pendiente" secondary onPress={() => createDemoPickup(true)} disabled={pickupBusy} />
              {!!pickupResult && <View>
                <Text style={styles.heading}>{pickupResult.status === 'created' ? 'Orden creada' : 'Orden existente'}</Text>
                <Text selectable style={styles.small}>Orden: {pickupResult.orderId}</Text>
                {!!pickupResult.pickupCode && <Text selectable style={styles.code}>Código de prueba: {pickupResult.pickupCode}</Text>}
                <Text style={styles.muted}>Vence: {pickupResult.expiresAt || 'No disponible'}</Text>
                <Text style={styles.warning}>No es válido para retirar dinero real.</Text>
              </View>}
            </View>}

            {screen === 'Transferir' && <View style={styles.card}>
              <Text style={styles.heading}>Transferencia de prueba</Text>
              <Text style={styles.muted}>Pide a la otra persona su código MWD para enviarle créditos de demostración.</Text>
              <TextInput style={styles.input} placeholder="Ejemplo: MWD-0123456789ABCDEF"
                autoCapitalize="characters" autoCorrect={false} placeholderTextColor="#9fb1c8"
                value={recipientCode} onChangeText={changeRecipient} />
              <TextInput style={styles.input} placeholder="Cantidad MWD" keyboardType="decimal-pad"
                placeholderTextColor="#9fb1c8" value={amount} onChangeText={changeAmount} />
              <Btn title={busy ? 'Procesando...' : 'Confirmar transferencia ficticia'}
                onPress={() => prepareOperation('transfer')} disabled={busy} />
            </View>}

            {screen === 'Aportar' && <View style={styles.card}>
              <Text style={styles.heading}>Aportación de prueba</Text>
              <Text style={styles.muted}>La cantidad se descontará de tu saldo ficticio y quedará en el historial. No se recibirá dinero real.</Text>
              <TextInput style={styles.input} placeholder="Cantidad MWD" keyboardType="decimal-pad"
                placeholderTextColor="#9fb1c8" value={amount} onChangeText={changeAmount} />
              <Btn title={busy ? 'Procesando...' : 'Confirmar aportación ficticia'}
                onPress={() => prepareOperation('contribution')} disabled={busy} />
            </View>}

            {screen === 'Cuenta' && wallet && !syncing && <View style={styles.card}>
              <Text style={styles.heading}>Mi identificador para recibir</Text>
              <Text selectable style={styles.code}>{wallet?.account_code}</Text>
              <Text style={styles.muted}>Comparte este identificador con otra cuenta de prueba. No compartas tu contraseña.</Text>
              <Text style={styles.small}>Correo: {session.user.email}</Text>
            </View>}

            {screen === 'Historial' && wallet && !syncing && <>
              <Text style={styles.heading}>Mis últimos movimientos</Text>
              {operations.length === 0 && <Text style={styles.muted}>Todavía no hay movimientos en línea.</Text>}
              {operations.map(op => {
                const sent = op.kind === 'contribution' || op.source_user_id === userId;
                const label = DEMO_RECEIPT_HISTORY_ENABLED ? receiptLabel(op,userId) :
                  op.kind === 'contribution' ? 'Aportación ficticia' :
                  op.kind === 'transfer' ? (sent ? 'Transferencia enviada — recibo no verificado' : 'Transferencia recibida — recibo no verificado') : 'Movimiento de tipo no reconocido';
                return (
                  <View style={styles.entry} key={op.id}>
                    <Text style={styles.itemHeading}>{label}</Text>
                    <Text style={styles.amount}>{['contribution','transfer'].includes(op.kind) ? (sent ? '-' : '+') : ''}{formatMWD(op.amount_cents)} MWD</Text>
                    <Text style={styles.muted}>{new Date(op.created_at).toLocaleString()}</Text>
                  </View>
                );
              })}
            </>}

            {screen === 'Convertir' && wallet && !syncing && <View style={styles.card}>
              <Text style={styles.heading}>Coin ↔ Digital</Text>
              <Text style={styles.warning}>SIMULADOR • SIN PRECIO DE MERCADO NI RESPALDO REAL</Text>
              <Text style={styles.muted}>Coin: {swapWallet ? microDisplay(swapWallet.coinMicro) : '...'} COIN</Text>
              <Text style={styles.muted}>Digital: {swapWallet ? microDisplay(swapWallet.stableMicro) : '...'} DIGITAL</Text>
              <Btn title="Consultar saldos" secondary onPress={loadSwapWallet} disabled={swapBusy} />
              <Btn title={swapFrom === 'COIN' ? 'Origen: COIN (cambiar)' : 'Origen: DIGITAL (cambiar)'}
                secondary disabled={swapBusy} onPress={() => {
                  setSwapFrom(swapFrom === 'COIN' ? 'STABLE' : 'COIN');
                  clearSwapQuote();
                }} />
              <TextInput style={styles.input} placeholder="Cantidad (mínimo 1)"
                keyboardType="decimal-pad" placeholderTextColor="#9fb1c8"
                value={swapAmount} editable={!swapBusy} onChangeText={value => { if (!swapLockRef.current) { setSwapAmount(value); clearSwapQuote(); } }} />
              <Btn title={swapBusy ? 'Procesando...' : 'Solicitar cotización ficticia'}
                disabled={swapBusy || !swapWallet} onPress={() => requestSwapQuote(false)} />
              <Btn title="Revisar conversión pendiente" secondary disabled={swapBusy} onPress={() => requestSwapQuote(true)} />
              {swapQuote && <View>
                <Text style={styles.muted}>Recibirías: {microDisplay(swapQuote.amountOutMicro)} {swapQuote.toAsset === 'STABLE' ? 'DIGITAL' : 'COIN'}</Text>
                <Text style={styles.muted}>Comisión: {microDisplay(swapQuote.feeOutMicro)} {swapQuote.toAsset === 'STABLE' ? 'DIGITAL' : 'COIN'}</Text>
                <Text style={styles.muted}>Cotización válida hasta: {new Date(swapQuote.expiresAt).toLocaleTimeString()}</Text>
                <Btn title="Confirmar conversión ficticia" disabled={swapBusy}
                  onPress={() => {
                    const expected = swapQuoteRef.current;
                    if (!expected || expected.quote !== swapQuote) return;
                    confirmAction('Confirmar conversión ficticia',
                      'Esta operación modificará únicamente los saldos de prueba.', () => confirmSwap(expected));
                  }} />
              </View>}
            </View>}

            {screen === 'Admin' && wallet && !syncing && <View style={styles.card}>
              <Text style={styles.heading}>Administración MWD</Text>
              {adminRole === 'owner' ? (
                <PartnerRegistryScreen supabase={supabase} />
              ) : adminRole ? (
                <Text style={styles.muted}>Tu rol es: {adminRole}. El registro de socios requiere permisos de propietario.</Text>
              ) : (
                <Text style={styles.muted}>Esta cuenta no tiene permisos administrativos. Solo el propietario del proyecto podrá asignarlos desde un entorno seguro.</Text>
              )}
              <Text style={styles.warning}>Nunca se puede asignar el rol de administrador desde esta pantalla.</Text>
            </View>}
          </>
        )}
        <Text style={styles.footer}>Moneda Mundial • Prototipo conectado a Supabase • No es un servicio financiero</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#07111f' },
  body: { padding: 22, paddingTop: 40, paddingBottom: 60 },
  logo: { color: '#ffffff', fontSize: 25, fontWeight: '800', textAlign: 'center' },
  sub: { color: '#9ab0cf', textAlign: 'center', marginTop: 6 },
  warning: { color: '#f4cc81', textAlign: 'center', marginVertical: 19, fontSize: 12 },
  card: { backgroundColor: '#13253e', borderRadius: 17, padding: 20, marginBottom: 17 },
  heading: { color: '#fff', fontSize: 21, fontWeight: '700', marginBottom: 13 },
  muted: { color: '#9ab0cf', lineHeight: 21, marginBottom: 9 },
  small: { color: '#d4e0f1', marginTop: 6 },
  balance: { color: '#fff', fontSize: 31, fontWeight: '800', marginVertical: 17 },
  code: { color: '#8fc1ff', fontSize: 16, marginTop: 12, fontWeight: '700' },
  input: { backgroundColor: '#233a58', color: '#fff', padding: 14, borderRadius: 11, marginVertical: 8, fontSize: 16 },
  button: { backgroundColor: '#276af1', padding: 16, borderRadius: 11, marginBottom: 12, alignItems: 'center' },
  buttonSecondary: { backgroundColor: '#334b68' },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  entry: { backgroundColor: '#14263e', padding: 17, borderRadius: 13, marginBottom: 12 },
  itemHeading: { color: '#fff', fontSize: 16, fontWeight: '600' },
  amount: { color: '#fff', fontSize: 18, marginVertical: 8 },
  footer: { color: '#7e92a8', textAlign: 'center', fontSize: 11, marginTop: 30 },
});
