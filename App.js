// MONEDA MUNDIAL 2.0 — DEMOSTRACIÓN CON SUPABASE
// Los MWD son créditos ficticios. Esta aplicación NO mueve dinero real.
// Copia este archivo COMPLETO en App.js de un Snack NUEVO (conserva la versión 1.3).
// Dependencias de Snack: @supabase/supabase-js, @react-native-async-storage/async-storage,
// react-native-url-polyfill, react-native-get-random-values, expo-secure-store.

import 'react-native-url-polyfill/auto';
import 'react-native-get-random-values';
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  StyleSheet, Alert, Platform, StatusBar, ActivityIndicator, AppState
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createAuthStorage, createMemoryAuthStorage } from './auth-storage';
import { createRecoveryController } from './password-recovery';
import { createOperationJournal, matchesProcessedStatus, matchesUnconfirmedStatus, createDemoReceipt } from './operation-journal';
import { availableWalletCents, validateAccountProjection } from './account-projection';
import { validQuote, validConfirmation, classifyRecovery } from './conversion-recovery-contract';
import { createConversionJournal } from './conversion-journal';
import { createPickupJournal, matchesPickup } from './pickup-journal';
import { createClient } from '@supabase/supabase-js';
import PartnerRegistryScreen from './PartnerRegistryScreen';

// CLAVE PUBLICABLE de Supabase. Nunca coloques claves secret/service_role en App.js.
// The separately packaged closure-local build must not contact the active project.
const CLOSURE_OFFLINE = process.env.EXPO_PUBLIC_MWD_CLOSURE_OFFLINE === '1';
const SUPABASE_URL = CLOSURE_OFFLINE ? 'https://mwdclosure.invalid' : 'https://egrsdrlpavrtbgxoyxvg.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = CLOSURE_OFFLINE ? 'closure-offline-no-credentials' : 'sb_publishable_sKotmweOAug6XqTR16U9Wg_ugxAx3vm';
const AUTH_STORAGE_KEY = 'sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
// Native: encrypted session slots; web DEMO: volatile session only.
// First native use removes legacy plaintext auth keys and requires a new login.
const authStorage = Platform.OS === 'web' ? createMemoryAuthStorage()
  : createAuthStorage(SecureStore, AsyncStorage, AUTH_STORAGE_KEY);
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  ...(CLOSURE_OFFLINE ? {global: {fetch: async () => { throw Error('CLOSURE_OFFLINE_NETWORK_DISABLED'); }}} : {}),
  auth: {
    storage: authStorage,
    storageKey: AUTH_STORAGE_KEY,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Recovery initiation remains disabled. A persisted recovery marker must
// nevertheless block the native financial UI before restoring a session.
const recoveryController = Platform.OS !== 'web' && !CLOSURE_OFFLINE
  ? createRecoveryController({client:supabase,secure:SecureStore,scheme:'com.monedamundial.app'}) : null;
const operationJournal = createOperationJournal(SecureStore, AsyncStorage);
const conversionJournal = createConversionJournal(SecureStore, AsyncStorage);
const pickupJournal = createPickupJournal(SecureStore, AsyncStorage);
// Keep writes and terminal clearance disabled until server-side reconciliation
// integrity, session enforcement and isolated acceptance are verified.
const CONVERSION_RECOVERY_VERIFIED = false;
const LIMIT_CENTS = 100000000; // 1 millón de MWD por operación ficticia
const formatMWD = cents => (Number(cents || 0) / 100).toFixed(2);

function amountToCents(value) {
  const normalized = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(cents) || cents < 1 || cents > LIMIT_CENTS) return null;
  return cents;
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
  const [authLoading, setAuthLoading] = useState(true);
  const [recoveryGate, setRecoveryGate] = useState(recoveryController ? 'checking' : 'clear');
  const recoveryGateRef = useRef(!recoveryController);
  const [privacyLocked, setPrivacyLocked] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const privacyLockedRef = useRef(false);
  const resumeTicketRef = useRef(null);
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const authTaskRef = useRef(null);
  function beginAuthTask() {
    if (!recoveryGateRef.current || authTaskRef.current || privacyLockedRef.current || CLOSURE_OFFLINE) return null;
    const ticket = {};
    authTaskRef.current = ticket;
    setAuthBusy(true);
    return ticket;
  }
  function endAuthTask(ticket) {
    if (authTaskRef.current !== ticket) return;
    authTaskRef.current = null;
    setAuthBusy(false);
  }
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
  const swapQuoteRef = useRef(null);
  function publishSwapQuote(quote) {
    swapQuoteRef.current = quote;
    setSwapQuote(quote);
  }
  const [swapBusy, setSwapBusy] = useState(false);
  const [pickupAmount, setPickupAmount] = useState('');
  const [pickupBusy, setPickupBusy] = useState(false);
  const [pickupResult, setPickupResult] = useState(null);
  const [pendingPickup, setPendingPickup] = useState(null);
  const [pickupReferenceReady, setPickupReferenceReady] = useState(false);
  const [pickupOrders, setPickupOrders] = useState([]);
  const [pickupOrdersBusy, setPickupOrdersBusy] = useState(false);
  const [pickupCancelBusy, setPickupCancelBusy] = useState(false);
  const [recipientCode, setRecipientCode] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingOperation, setPendingOperation] = useState(null);
  const [latestReceipt, setLatestReceipt] = useState(null);
  const [journalReady, setJournalReady] = useState(false);
  const [journalError, setJournalError] = useState('');
  const journalReadyRef = useRef(false);
  const pendingOperationsRef = useRef(new Map());
  const transferIntentRef = useRef(null);
  const pickupIntentRef = useRef(null);
  const accountActorRef = useRef(null);
  const accountReadVersionRef = useRef(0);
  const verifiedProjectionRef = useRef(null);
  const financialSessionEpochRef = useRef(0);
  const financialTasksRef = useRef({swap: null, pickup: null, transfer: null});
  const userId = session?.user?.id;

  function clearAccountSnapshot() {
    verifiedProjectionRef.current = null;
    setWallet(null);
    setOperations([]);
    setAdminRole(null);
  }

  function isCurrentAccountRead(id, version) {
    return recoveryGateRef.current && !privacyLockedRef.current && !!id && accountActorRef.current === id && accountReadVersionRef.current === version;
  }

  // Fence mobile projections only; this does not cancel an RPC already sent.
  function captureFinancialSession() {
    if (!recoveryGateRef.current || privacyLockedRef.current || !userId || accountActorRef.current !== userId) return null;
    return {actor: userId, epoch: financialSessionEpochRef.current};
  }

  function isFinancialSessionCurrent(scope) {
    return recoveryGateRef.current && !privacyLockedRef.current && !!scope && accountActorRef.current === scope.actor &&
      financialSessionEpochRef.current === scope.epoch;
  }

  function beginFinancialTask(group, scope = captureFinancialSession()) {
    if (!isFinancialSessionCurrent(scope) || financialTasksRef.current[group]) return null;
    const ticket = {scope, group};
    financialTasksRef.current[group] = ticket;
    return ticket;
  }

  function isFinancialTaskCurrent(ticket) {
    return !!ticket && isFinancialSessionCurrent(ticket.scope) &&
      financialTasksRef.current[ticket.group] === ticket;
  }

  function finishFinancialTask(ticket, setTaskBusy) {
    if (!isFinancialTaskCurrent(ticket)) return;
    financialTasksRef.current[ticket.group] = null;
    setTaskBusy(false);
  }

  function invalidateFinancialSession() {
    financialSessionEpochRef.current += 1;
    financialTasksRef.current = {swap: null, pickup: null, transfer: null};
    transferIntentRef.current = null;
    pickupIntentRef.current = null;
  }

  function resetPrivateViews() {
    accountReadVersionRef.current += 1;
    clearAccountSnapshot();
    setSyncing(false);
    setSyncNotice('');
    invalidateFinancialSession();
    setSwapWallet(null);
    publishSwapQuote(null);
    setSwapAmount('');
    setSwapFrom('COIN');
    setSwapBusy(false);
    setPickupOrders([]);
    setPickupResult(null);
    setPendingPickup(null);
    setPickupReferenceReady(false);
    setPickupAmount('');
    setPickupBusy(false);
    setPickupOrdersBusy(false);
    setPickupCancelBusy(false);
    setBusy(false);
    setAmount('');
    setRecipientCode('');
    journalReadyRef.current = false;
    pendingOperationsRef.current.clear();
    setJournalReady(false);
    setJournalError('');
    setPendingOperation(null);
    setLatestReceipt(null);
    setPassword('');
    setScreen('Inicio');
  }

  // Native lifecycle privacy fence. This hides React content and invalidates
  // late results; it does not cancel an RPC already sent or guarantee OS
  // screenshot protection. Durable operation journals are never deleted here.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    function onState(state) {
      if (state !== 'active') {
        resumeTicketRef.current = null;
        privacyLockedRef.current = true;
        setPrivacyLocked(true);
        setPrivacyBusy(false);
        resetPrivateViews();
      }
    }
    const listener = AppState.addEventListener('change',onState);
    if (AppState.currentState && AppState.currentState !== 'active')
      onState(AppState.currentState);
    return () => { listener.remove(); resumeTicketRef.current = null; };
  }, []);

  async function resumePrivateViews() {
    if (!recoveryGateRef.current || !privacyLockedRef.current || resumeTicketRef.current || authTaskRef.current ||
        (Platform.OS !== 'web' && AppState.currentState !== 'active')) return;
    const ticket = {};
    resumeTicketRef.current = ticket;
    const actor = accountActorRef.current;
    setPrivacyBusy(true);
    try {
      const result = await supabase.auth.getSession();
      if (resumeTicketRef.current !== ticket ||
          (Platform.OS !== 'web' && AppState.currentState !== 'active')) return;
      if (result.error || (result.data?.session?.user?.id || null) !== actor ||
          accountActorRef.current !== actor) throw Error('SESSION_CHANGED');
      // A cached session alone does not establish that the server still recognizes it.
      if (actor) {
        const verified = await supabase.auth.getUser();
        if (resumeTicketRef.current !== ticket ||
          (Platform.OS !== 'web' && AppState.currentState !== 'active')) return;
        if (verified.error || verified.data?.user?.id !== actor || accountActorRef.current !== actor)
          throw Error('SESSION_NOT_VERIFIED');
      }
      if (accountActorRef.current !== actor || authTaskRef.current) throw Error('SESSION_CHANGED');
      privacyLockedRef.current = false;
      setPrivacyLocked(false);
    } catch (_) {
      if (resumeTicketRef.current === ticket)
        message('Sesión no verificada','No se mostrará información privada. Intenta nuevamente.');
    } finally {
      if (resumeTicketRef.current === ticket) {
        resumeTicketRef.current = null;
        setPrivacyBusy(false);
      }
    }
  }

  useEffect(() => {
    if (!recoveryController) return;
    let active = true;
    recoveryController.readLock().then(locked => {
      if (!active) return;
      recoveryGateRef.current = !locked;
      setRecoveryGate(locked ? 'locked' : 'clear');
    }).catch(() => {
      if (!active) return;
      recoveryGateRef.current = false;
      setRecoveryGate('unavailable');
    });
    return () => { active = false; recoveryGateRef.current = false; };
  }, []);

  useEffect(() => {
    if (recoveryGate !== 'clear' || !recoveryGateRef.current) return;
    let active = true;
    let authEventSeen = false;
    function applySession(nextSession) {
      if (!active) return;
      const nextActor = nextSession?.user?.id || null;
      if (accountActorRef.current !== nextActor) {
        accountActorRef.current = nextActor;
        resetPrivateViews();
      }
      setSession(nextSession);
    }
    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authEventSeen) return;
        if (error) throw error;
        applySession(data.session);
      })
      .catch(error => {
        if (active && !authEventSeen) message('Sesión', error.message);
      })
      .finally(() => { if (active && !authEventSeen) setAuthLoading(false); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      authEventSeen = true;
      applySession(nextSession);
      setAuthLoading(false);
      // Actor changes already reset private views. Token refresh must not
      // interrupt an in-progress screen for the same account.
    });
    return () => {
      active = false;
      accountActorRef.current = null;
      accountReadVersionRef.current += 1;
      invalidateFinancialSession();
      subscription.unsubscribe();
    };
  }, [recoveryGate]);

  useEffect(() => {
    if (recoveryGate !== 'clear' || !recoveryGateRef.current || privacyLocked) return;
    if (!userId) {
      setWallet(null);
      setOperations([]);
      setAdminRole(null);
      setSwapWallet(null);
      publishSwapQuote(null);
      return;
    }
    refreshAccount(userId);
    recoverOperationJournal();
  }, [userId, privacyLocked, recoveryGate]);

  async function refreshAccount(id = userId) {
    if (!recoveryGateRef.current || privacyLockedRef.current || !id || accountActorRef.current !== id) return;
    const version = ++accountReadVersionRef.current;
    clearAccountSnapshot();
    setSyncing(true);
    setSyncNotice('Actualizando...');
    try {
      const [w, h, a] = await Promise.all([
        supabase.from('mwd_wallets')
          .select('user_id,account_code,balance_cents,reserved_cents')
          .eq('user_id', id).single(),
        supabase.from('mwd_operations')
          .select('id,kind,source_user_id,destination_user_id,amount_cents,created_at')
          .or(`source_user_id.eq.${id},destination_user_id.eq.${id}`)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50),
        supabase.from('mwd_admin_roles').select('user_id,role').eq('user_id', id).maybeSingle(),
      ]);
      if (!isCurrentAccountRead(id, version)) return;
      if (w.error) throw w.error;
      if (h.error) throw h.error;
      if (a.error) throw a.error;
      const currentSession = await supabase.auth.getSession();
      if (!isCurrentAccountRead(id, version)) return;
      if (currentSession.error || currentSession.data?.session?.user?.id !== id) {
        throw new Error('No se pudo verificar la sesión actual.');
      }
      const projection = validateAccountProjection(id, w.data, h.data, a.data);
      verifiedProjectionRef.current = {actor: id, version, wallet: projection.wallet};
      setWallet(projection.wallet);
      setOperations(projection.history);
      setAdminRole(projection.role);
      setSyncNotice('Saldo e historial consultados. No constituye una conciliación contable completa.');
      return true;
    } catch (error) {
      if (!isCurrentAccountRead(id, version)) return;
      clearAccountSnapshot();
      setSyncNotice('Saldo no verificado. Actualiza saldo e historial antes de operar.');
      message('Sincronización', 'No se pudo verificar el saldo o historial de la cuenta.');
      return false;
    } finally {
      if (isCurrentAccountRead(id, version)) setSyncing(false);
    }
  }

  async function authenticate(action) {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return message('Correo', 'Introduce un correo válido.');
    if (password.length < 8) return message('Contraseña', 'Debe tener por lo menos 8 caracteres.');
    const ticket = beginAuthTask();
    if (!ticket) return;
    try {
      if (action === 'register') {
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password });
        if (error) throw error;
        if (!privacyLockedRef.current && authTaskRef.current === ticket) message('Registro de prueba', data.session
          ? 'Cuenta creada. Iniciaste sesión correctamente.'
          : 'Revisa tu correo para confirmar el registro. Luego regresa e inicia sesión.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
      }
      setPassword('');
    } catch (error) {
      if (!privacyLockedRef.current && authTaskRef.current === ticket)
        message('Acceso', 'No se pudo completar la operación. Verifica tus datos y conexión.');
    } finally {
      endAuthTask(ticket);
    }
  }

  async function recoverOperationJournal() {
    const scope = captureFinancialSession();
    const ticket = beginFinancialTask('transfer', scope);
    if (!ticket) return;
    journalReadyRef.current = false;
    setJournalReady(false);
    setJournalError('');
    setBusy(true);
    try {
      const record = await operationJournal.read(scope.actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      if (record) pendingOperationsRef.current.set(scope.actor, record);
      else pendingOperationsRef.current.delete(scope.actor);
      setPendingOperation(record);
      if (record) {
        const result = await supabase.rpc('mwd_operation_status_demo', {p_request_id: record.id});
        if (!isFinancialTaskCurrent(ticket)) return;
        if (result.error) throw result.error;
        if (matchesProcessedStatus(record, result.data)) {
          const receipt = createDemoReceipt(record, result.data);
          await operationJournal.clearConfirmed(scope.actor, record, result.data);
          if (!isFinancialTaskCurrent(ticket)) return;
          setLatestReceipt(receipt);
          pendingOperationsRef.current.delete(scope.actor);
          setPendingOperation(null);
          await refreshAccount(scope.actor);
          if (!isFinancialTaskCurrent(ticket)) return;
        } else if (!matchesUnconfirmedStatus(record, result.data)) {
          throw Error('JOURNAL_STATUS_NOT_VERIFIED');
        }
      }
      journalReadyRef.current = true;
      setJournalReady(true);
    } catch (_) {
      if (!isFinancialTaskCurrent(ticket)) return;
      setJournalError('No se pudo verificar el registro seguro o el estado del servidor. No se permiten nuevas transferencias ni reintentos hasta revisarlo.');
    } finally {
      finishFinancialTask(ticket, setBusy);
    }
  }

  function changeAmount(value) {
    transferIntentRef.current = null;
    setAmount(value);
  }
  function changeRecipient(value) {
    transferIntentRef.current = null;
    setRecipientCode(value);
  }

  async function executeOperation(intent, retry = false) {
    const scope = intent?.scope;
    if (!isFinancialSessionCurrent(scope) || !journalReadyRef.current) return;
    if (!retry && (transferIntentRef.current !== intent ||
        accountReadVersionRef.current !== intent.readVersion)) return;
    const existing = pendingOperationsRef.current.get(scope.actor);
    if (retry ? existing !== intent.operation : !!existing) return;
    const ticket = beginFinancialTask('transfer', scope);
    if (!ticket) return;
    transferIntentRef.current = null;
    setBusy(true);
    let operation = existing;
    try {
      const sessionCheck = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (sessionCheck.error || sessionCheck.data?.session?.user?.id !== scope.actor)
        throw new Error('No se pudo verificar la sesión.');
      if (!retry && accountReadVersionRef.current !== intent.readVersion)
        throw new Error('El saldo cambió. Revisa los datos y confirma nuevamente.');
      if (!operation) {
        const draft = Object.freeze({...intent.operation, id: uniqueRequestId()});
        // Persist and read back before the first possible mutation.
        operation = await operationJournal.save(scope.actor, draft);
        if (!isFinancialTaskCurrent(ticket)) return;
        pendingOperationsRef.current.set(scope.actor, operation);
        setPendingOperation(operation);
        if (accountReadVersionRef.current !== intent.readVersion)
          throw Error('ACCOUNT_CHANGED_BEFORE_SUBMISSION');
      } else {
        const saved = await operationJournal.read(scope.actor);
        if (!isFinancialTaskCurrent(ticket)) return;
        if (!saved || saved.id !== operation.id || saved.type !== operation.type ||
            saved.cents !== operation.cents || saved.code !== operation.code)
          throw Error('JOURNAL_CONFLICT');
        const prior = await supabase.rpc('mwd_operation_status_demo', {p_request_id: operation.id});
        if (!isFinancialTaskCurrent(ticket)) return;
        if (prior.error) throw prior.error;
        if (matchesProcessedStatus(operation, prior.data)) {
          const receipt = createDemoReceipt(operation, prior.data);
          await operationJournal.clearConfirmed(scope.actor, operation, prior.data);
          if (!isFinancialTaskCurrent(ticket)) return;
          setLatestReceipt(receipt);
          pendingOperationsRef.current.delete(scope.actor);
          setPendingOperation(null);
          await refreshAccount(scope.actor);
          if (isFinancialTaskCurrent(ticket)) message('Operación ya confirmada', 'No se envió una segunda transferencia.');
          return;
        }
        if (!matchesUnconfirmedStatus(operation, prior.data)) throw Error('JOURNAL_STATUS_NOT_VERIFIED');
      }
      const beforeSend = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (beforeSend.error || beforeSend.data?.session?.user?.id !== scope.actor)
        throw Error('JOURNAL_SESSION_CHANGED');
      if (!retry && (accountReadVersionRef.current !== intent.readVersion ||
          verifiedProjectionRef.current?.actor !== scope.actor ||
          verifiedProjectionRef.current?.version !== intent.readVersion ||
          availableWalletCents(verifiedProjectionRef.current?.wallet) === null ||
          intent.operation.cents > availableWalletCents(verifiedProjectionRef.current?.wallet)))
        throw Error('ACCOUNT_CHANGED_BEFORE_SUBMISSION');
      clearAccountSnapshot();
      accountReadVersionRef.current += 1;
      setSyncing(false);
      const {type, cents, code, id} = operation;
      const response = type === 'transfer'
        ? await supabase.rpc('mwd_transfer_demo', {
          p_recipient_code: code, p_amount_cents: cents, p_request_id: id,
        })
        : await supabase.rpc('mwd_contribute_demo', {
          p_amount_cents: cents, p_request_id: id,
        });
      if (!isFinancialTaskCurrent(ticket)) return;
      if (response.error) throw response.error;
      if (!['ok', 'already_processed'].includes(response.data?.status))
        throw new Error('La operación no pudo ser confirmada.');
      // A successful mutation response is not enough to erase the record.
      const confirmed = await supabase.rpc('mwd_operation_status_demo', {p_request_id: id});
      if (!isFinancialTaskCurrent(ticket)) return;
      if (confirmed.error || !matchesProcessedStatus(operation, confirmed.data))
        throw Error('JOURNAL_STATUS_NOT_VERIFIED');
      const receipt = createDemoReceipt(operation, confirmed.data);
      await operationJournal.clearConfirmed(scope.actor, operation, confirmed.data);
      if (!isFinancialTaskCurrent(ticket)) return;
      setLatestReceipt(receipt);
      pendingOperationsRef.current.delete(scope.actor);
      setPendingOperation(null);
      setAmount('');
      setRecipientCode('');
      setScreen('Inicio');
      const refreshed = await refreshAccount(scope.actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      message('Operación ficticia confirmada', refreshed === true
        ? 'El servidor confirmó la solicitud y se consultaron saldo e historial.'
        : 'El servidor confirmó la solicitud. El saldo y el historial todavía requieren actualización.');
    } catch (error) {
      if (!isFinancialTaskCurrent(ticket)) return;
      journalReadyRef.current = false;
      setJournalReady(false);
      setJournalError('Revisa el registro seguro antes de iniciar o reintentar una operación.');
      if (operation) {
        clearAccountSnapshot();
        accountReadVersionRef.current += 1;
        setSyncing(false);
        setSyncNotice('Operación pendiente de confirmación. No inicies otra transferencia.');
        message('Resultado pendiente', 'Conservamos la misma referencia de solicitud. Revisa tu historial antes de reintentar.');
      } else {
        message('Operación no iniciada', error?.message || 'Verifica tu sesión.');
      }
    } finally {
      finishFinancialTask(ticket, setBusy);
    }
  }

  function prepareOperation(type) {
    const scope = captureFinancialSession();
    if (!scope || financialTasksRef.current.transfer || !journalReadyRef.current) return;
    if (pendingOperationsRef.current.has(scope.actor))
      return message('Solicitud pendiente', 'Resuelve primero la operación pendiente desde Inicio.');
    const cents = amountToCents(amount);
    if (cents === null)
      return message('Cantidad inválida', 'Introduce un importe positivo, máximo 1,000,000 MWD y dos decimales.');
    const verified = verifiedProjectionRef.current;
    const available = availableWalletCents(verified?.wallet);
    if (!verified || verified.actor !== scope.actor || verified.version !== accountReadVersionRef.current ||
        verified.wallet !== wallet || available === null)
      return message('Saldo no verificado', 'Primero actualiza tu saldo e historial.');
    if (cents > available)
      return message('Saldo disponible insuficiente', 'El saldo reservado no está disponible para transferencias.');
    const code = type === 'transfer' ? recipientCode.trim().toUpperCase() : '';
    if (type === 'transfer') {
      if (!/^MWD-[A-F0-9]{16}$/.test(code))
        return message('Identificador', 'Introduce el código MWD- seguido de 16 caracteres.');
      if (code === wallet.account_code)
        return message('Destinatario', 'No puedes enviarte MWD a tu propia cuenta.');
    }
    const intent = {scope, readVersion: accountReadVersionRef.current,
      operation: Object.freeze({type, cents, code})};
    transferIntentRef.current = intent;
    confirmAction(type === 'transfer' ? 'Transferencia de prueba' : 'Aportación de prueba',
      `${formatMWD(cents)} MWD ficticios${type === 'transfer' ? '\nDestino: ' + code : '\nFondo de demostración'}`,
      () => executeOperation(intent));
  }

  function retryPendingOperation() {
    const scope = captureFinancialSession();
    if (!scope || financialTasksRef.current.transfer || !journalReadyRef.current) return;
    const operation = pendingOperationsRef.current.get(scope.actor);
    if (!operation || operation !== pendingOperation) return;
    const intent = {scope, operation};
    confirmAction('Reintentar solicitud existente',
      `Referencia: ${operation.id}\nMonto: ${formatMWD(operation.cents)} MWD ficticios\nSe reutilizará la referencia original.`,
      () => executeOperation(intent, true));
  }

  async function logout() {
    const ticket = beginAuthTask();
    if (!ticket) return;
    const actor = accountActorRef.current;
    resetPrivateViews();
    privacyLockedRef.current = true;
    setPrivacyLocked(true);
    try {
      const {error} = await supabase.auth.signOut();
      if (error) throw error;
    } catch (_) {
      if (accountActorRef.current === actor)
        message('Salida no confirmada','No se pudo confirmar el cierre. Verifica la sesión antes de continuar.');
    } finally {
      endAuthTask(ticket);
    }
  }

  const microDisplay = value => (Number(value || 0) / 1000000).toFixed(6);

  async function loadSwapWallet() {
    const ticket = beginFinancialTask('swap');
    if (!ticket) return;
    setSwapBusy(true);
    setSwapWallet(null);
    publishSwapQuote(null);
    try {
      const { data, error } = await supabase.rpc('mwd_conversion_wallet_demo');
      if (!isFinancialTaskCurrent(ticket)) return;
      if (error) throw error;
      if (!data) throw new Error('Billetera no verificada.');
      setSwapWallet(data);
    } catch (error) {
      if (!isFinancialTaskCurrent(ticket)) return;
      message('Monedas de prueba', error.message || 'No se pudo cargar la billetera.');
    } finally {
      finishFinancialTask(ticket, setSwapBusy);
    }
  }

  async function requestSwapQuote() {
    const normalized = swapAmount.trim().replace(',', '.');
    if (!/^(?:0|[1-9]\\d*)(?:\\.\\d{1,6})?$/.test(normalized)) {
      return message('Cantidad inválida', 'Usa hasta seis decimales.');
    }
    const [whole, fraction = ''] = normalized.split('.');
    const micro = Number(whole) * 1000000 + Number(fraction.padEnd(6, '0'));
    if (!Number.isSafeInteger(micro) || micro < 1000000 || micro > 10000000000) {
      return message('Cantidad inválida', 'Introduce entre 1 y 10,000 unidades de prueba.');
    }
    const ticket = beginFinancialTask('swap');
    if (!ticket) return;
    setSwapBusy(true);
    publishSwapQuote(null);
    try {
      const pending = await conversionJournal.read(ticket.scope.actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      if (pending) throw Error('Existe una conversión pendiente. Revisa la referencia antes de cotizar.');
      const { data, error } = await supabase.rpc('mwd_conversion_quote_demo', {
        p_from_asset: swapFrom, p_amount_micro: micro, p_client_request_id: uniqueRequestId(),
      });
      if (!isFinancialTaskCurrent(ticket)) return;
      if (error) throw error;
      if (!validQuote(data) || data.status !== 'quoted' || data.fromAsset !== swapFrom ||
          data.amountInMicro !== micro || Date.parse(data.expiresAt) <= Date.now())
        throw Error('Cotización DEMO no verificable.');
      publishSwapQuote(Object.freeze({...data}));
    } catch (error) {
      if (!isFinancialTaskCurrent(ticket)) return;
      message('Cotización', error.message || 'No se pudo cotizar.');
    } finally {
      finishFinancialTask(ticket, setSwapBusy);
    }
  }

  async function reconcilePendingConversion() {
    const ticket = beginFinancialTask('swap');
    if (!ticket) return;
    const actor = ticket.scope.actor;
    setSwapBusy(true);
    publishSwapQuote(null);
    try {
      const pending = await conversionJournal.read(actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      if (!pending) return message('Recuperación', 'No hay referencia cifrada pendiente.');
      if (!CONVERSION_RECOVERY_VERIFIED)
        return message('Referencia conservada', 'La conciliación del servidor requiere validación técnica. No se enviará otra conversión.');
      const session = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (session.error || session.data?.session?.user?.id !== actor) throw Error('Sesión no verificada.');
      const response = await supabase.rpc('mwd_conversion_reconcile_demo', {p_quote_id:pending.quote.quoteId});
      if (!isFinancialTaskCurrent(ticket)) return;
      if (response.error) throw response.error;
      const decision = classifyRecovery(pending,actor,response.data);
      if (decision.mayClear) {
        await conversionJournal.clearTerminal(actor,pending.quote,response.data);
        if (!isFinancialTaskCurrent(ticket)) return;
        setSwapWallet(null);
        setSwapAmount('');
        return message('Referencia conciliada', decision.action === 'already_executed_refresh'
          ? 'La conversión ya estaba registrada. Consulta los saldos.'
          : 'El servidor confirmó el vencimiento sin ejecución. Consulta los saldos.');
      }
      if (!decision.mayConfirm || Date.parse(pending.quote.expiresAt) <= Date.now())
        throw Error('Estado no definitivo. Referencia conservada.');
      setSwapFrom(pending.quote.fromAsset);
      setSwapAmount(microDisplay(pending.quote.amountInMicro));
      publishSwapQuote(Object.freeze({...pending.quote}));
      message('Conversión pendiente', 'Revisa la cotización original antes de confirmar.');
    } catch (_) {
      if (isFinancialTaskCurrent(ticket)) message('Recuperación pendiente', 'La referencia no se eliminará sin conciliación verificable.');
    } finally {
      finishFinancialTask(ticket,setSwapBusy);
    }
  }

  async function confirmSwap(scope, quote) {
    if (!isFinancialSessionCurrent(scope) || swapQuoteRef.current !== quote ||
        !validQuote(quote) || quote.status !== 'quoted' || swapBusy) return;
    if (!CONVERSION_RECOVERY_VERIFIED)
      return message('Confirmación temporalmente bloqueada', 'Falta validar la conciliación del servidor DEMO.');
    if (Date.parse(quote.expiresAt) <= Date.now()) {
      publishSwapQuote(null);
      return message('Cotización vencida', 'Revisa cualquier referencia pendiente antes de cotizar.');
    }
    const ticket = beginFinancialTask('swap', scope);
    if (!ticket) return;
    setSwapBusy(true);
    try {
      const before = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (before.error || before.data?.session?.user?.id !== scope.actor ||
          swapQuoteRef.current !== quote || Date.parse(quote.expiresAt) <= Date.now())
        throw Error('Sesión o cotización no vigente.');
      const pending = await conversionJournal.save(scope.actor,quote);
      if (!isFinancialTaskCurrent(ticket)) return;
      const check = await supabase.rpc('mwd_conversion_reconcile_demo', {p_quote_id:quote.quoteId});
      if (!isFinancialTaskCurrent(ticket)) return;
      if (check.error) throw check.error;
      let terminal = check.data;
      const decision = classifyRecovery(pending,scope.actor,terminal);
      if (!decision.mayClear) {
        if (!decision.mayConfirm || Date.parse(quote.expiresAt) <= Date.now())
          throw Error('Estado previo no verificable.');
        const session = await supabase.auth.getSession();
        if (!isFinancialTaskCurrent(ticket)) return;
        if (session.error || session.data?.session?.user?.id !== scope.actor ||
            swapQuoteRef.current !== quote || Date.parse(quote.expiresAt) <= Date.now())
          throw Error('Sesión o cotización no vigente.');
        const response = await supabase.rpc('mwd_conversion_confirm_demo', {p_quote_id:quote.quoteId});
        if (!isFinancialTaskCurrent(ticket)) return;
        if (response.error || !validConfirmation(quote,response.data))
          throw Error('Confirmación no verificable.');
        const final = await supabase.rpc('mwd_conversion_reconcile_demo', {p_quote_id:quote.quoteId});
        if (!isFinancialTaskCurrent(ticket)) return;
        if (final.error || classifyRecovery(pending,scope.actor,final.data).action !== 'already_executed_refresh' ||
            final.data.conversionId !== response.data.conversionId)
          throw Error('Conciliación final no verificable.');
        terminal = final.data;
      }
      await conversionJournal.clearTerminal(scope.actor,quote,terminal);
      if (!isFinancialTaskCurrent(ticket)) return;
      publishSwapQuote(null);
      setSwapAmount('');
      setSwapWallet(null);
      message('Referencia conciliada', terminal.status === 'executed'
        ? 'Conversión ficticia registrada. Consulta los saldos.'
        : 'Cotización vencida sin ejecución.');
    } catch (_) {
      if (!isFinancialTaskCurrent(ticket)) return;
      publishSwapQuote(null);
      setSwapWallet(null);
      message('Conversión pendiente de revisión', 'No repitas la operación. Revisa la referencia guardada.');
    } finally {
      finishFinancialTask(ticket, setSwapBusy);
    }
  }

  async function inspectPickupReference() {
    pickupIntentRef.current = null;
    const ticket = beginFinancialTask('pickup');
    if (!ticket) return;
    setPickupBusy(true);
    setPickupReferenceReady(false);
    try {
      const pending = await pickupJournal.read(ticket.scope.actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      setPendingPickup(pending);
      if (pending) setPickupAmount(formatMWD(pending.cents));
      setPickupReferenceReady(true);
    } catch (_) {
      if (isFinancialTaskCurrent(ticket))
        message('Referencia no verificada', 'No se puede crear una orden hasta revisar el registro seguro.');
    } finally {
      finishFinancialTask(ticket,setPickupBusy);
    }
  }

  function prepareDemoPickup() {
    const scope = captureFinancialSession();
    if (!scope || pickupBusy || !pickupReferenceReady) return;
    const cents = pendingPickup ? pendingPickup.cents : amountToCents(pickupAmount);
    if (cents === null || cents < 100 || cents > 100000)
      return message('Monto inválido', 'Usa entre 1.00 y 1000.00 MWD ficticios.');
    const expected = pendingPickup?.id || null;
    const intent = Object.freeze({scope,cents,expected});
    pickupIntentRef.current = intent;
    confirmAction(expected ? 'Reintentar la misma orden' : 'Crear retiro ficticio',
      formatMWD(cents) + ' MWD ficticios a Honduras. No se entrega dinero real.' +
      (expected ? '\nReferencia original: ' + expected : ''),
      () => createDemoPickup(intent));
  }

  async function createDemoPickup(intent) {
    if (!intent || pickupIntentRef.current !== intent || !isFinancialSessionCurrent(intent.scope)) return;
    const {scope,cents,expected} = intent;
    // Consume consent synchronously, before the first await. A stale dialog
    // cannot initiate a second request after the original has completed.
    pickupIntentRef.current = null;
    const ticket = beginFinancialTask('pickup',scope);
    if (!ticket) return;
    setPickupBusy(true);
    setPickupReferenceReady(false);
    setPickupResult(null);
    try {
      let pending = await pickupJournal.read(scope.actor);
      if (!isFinancialTaskCurrent(ticket)) return;
      if ((pending?.id || null) !== expected || (pending && pending.cents !== cents))
        throw Error('PICKUP_INTENT_CHANGED');
      if (!pending) pending = await pickupJournal.save(scope.actor,{
        v:1,actor:scope.actor,id:uniqueRequestId(),cents,country:'HN'
      });
      if (!isFinancialTaskCurrent(ticket)) return;
      setPendingPickup(pending);
      setPickupAmount(formatMWD(pending.cents));
      const before = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (before.error || before.data?.session?.user?.id !== scope.actor)
        throw Error('PICKUP_SESSION_CHANGED');
      const {data,error} = await supabase.rpc('mwd_pickup_create_demo',{
        p_destination_country:pending.country,p_amount_cents:pending.cents,p_request_id:pending.id
      });
      if (!isFinancialTaskCurrent(ticket)) return;
      if (error) throw error;
      const orders = await supabase.rpc('mwd_pickup_my_orders_demo');
      if (!isFinancialTaskCurrent(ticket)) return;
      if (orders.error || !matchesPickup(pending,data,orders.data))
        throw Error('PICKUP_CONFIRMATION_UNVERIFIED');
      const after = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (after.error || after.data?.session?.user?.id !== scope.actor)
        throw Error('PICKUP_SESSION_CHANGED');
      await pickupJournal.clearConfirmed(scope.actor,pending,data,orders.data);
      if (!isFinancialTaskCurrent(ticket)) return;
      setPendingPickup(null);
      setPickupReferenceReady(true);
      setPickupResult(data);
      setPickupOrders(orders.data);
      setPickupAmount('');
      if (data.status === 'already_created' && !data.pickupCode)
        message('Orden recuperada','La orden ya existe. No crees otra para recuperar el código de retiro.');
    } catch (_) {
      if (!isFinancialTaskCurrent(ticket)) return;
      setPickupReferenceReady(false);
      message('Retiro pendiente de revisión','Revisa el registro seguro. Si existe una referencia, se conservará para reintentar la misma orden.');
    } finally {
      finishFinancialTask(ticket,setPickupBusy);
    }
  }

  async function loadPickupOrders() {
    const ticket = beginFinancialTask('pickup');
    if (!ticket) return;
    setPickupOrdersBusy(true);
    setPickupOrders([]);
    try {
      const { data, error } = await supabase.rpc('mwd_pickup_my_orders_demo');
      if (!isFinancialTaskCurrent(ticket)) return;
      if (error) throw error;
      if (!Array.isArray(data)) throw new Error('Respuesta de órdenes no reconocida.');
      setPickupOrders(data);
    } catch (error) {
      if (!isFinancialTaskCurrent(ticket)) return;
      message('No se pudieron consultar las órdenes', error.message || 'Error desconocido');
    } finally {
      finishFinancialTask(ticket, setPickupOrdersBusy);
    }
  }

  async function cancelDemoPickup(orderId, scope) {
    if (pickupCancelBusy || !isFinancialSessionCurrent(scope)) return;
    const ticket = beginFinancialTask('pickup', scope);
    if (!ticket) return;
    setPickupCancelBusy(true);
    try {
      const sessionCheck = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (sessionCheck.error || sessionCheck.data?.session?.user?.id !== scope.actor ||
          !pickupOrders.some(order => order.orderId === orderId && order.status === 'pending'))
        throw Error('Orden o sesión no verificable.');
      const { data, error } = await supabase.rpc('mwd_pickup_cancel_demo', { p_order_id: orderId });
      if (!isFinancialTaskCurrent(ticket)) return;
      if (error) throw error;
      if (!['cancelled', 'already_cancelled'].includes(data?.status) || data.orderId !== orderId ||
          (data.status === 'cancelled' && data.realPaymentsEnabled !== false) ||
          (data.status === 'already_cancelled' && data.realPaymentsEnabled !== undefined && data.realPaymentsEnabled !== false))
        throw new Error('Respuesta de cancelación no reconocida.');
      setPickupOrders([]);
      const orders = await supabase.rpc('mwd_pickup_my_orders_demo');
      if (!isFinancialTaskCurrent(ticket)) return;
      const matching = Array.isArray(orders.data) ? orders.data.filter(order => order?.orderId === orderId) : [];
      if (orders.error || matching.length !== 1 || matching[0].status !== 'cancelled')
        throw new Error('Consulta las órdenes para verificar el estado actualizado.');
      const after = await supabase.auth.getSession();
      if (!isFinancialTaskCurrent(ticket)) return;
      if (after.error || after.data?.session?.user?.id !== scope.actor)
        throw Error('PICKUP_SESSION_CHANGED');
      setPickupOrders(orders.data);
      message('Orden ficticia', data.status === 'cancelled' ? 'Orden cancelada correctamente.' : 'La orden ya estaba cancelada.');
    } catch (error) {
      if (!isFinancialTaskCurrent(ticket)) return;
      setPickupOrders([]);
      message('Estado de cancelación pendiente de consulta', error.message || 'Error desconocido');
    } finally {
      finishFinancialTask(ticket, setPickupCancelBusy);
    }
  }

  function navigate(to) {
    pickupIntentRef.current = null;
    setScreen(to);
    if (to === 'Convertir') loadSwapWallet();
    if (to === 'MisRetiros') loadPickupOrders();
    if (to === 'Retiros') inspectPickupReference();
    setAmount('');
    setRecipientCode('');
    transferIntentRef.current = null;
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#07111f" />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.logo}>🌐 MONEDA MUNDIAL</Text>
        <Text style={styles.sub}>MWD • Versión 2.0 • Supabase</Text>
        <Text style={styles.warning}>SOLO DEMOSTRACIÓN • SIN DINERO REAL</Text>
        {CLOSURE_OFFLINE && <Text style={styles.warning}>CANDIDATA SIN RED • ACCESO FINANCIERO DESACTIVADO</Text>}

        {recoveryGate !== 'clear' ? <View style={styles.card}>
          <Text style={styles.heading}>Protección de recuperación de cuenta</Text>
          <Text style={styles.muted}>{recoveryGate === 'checking' ? 'Verificando almacenamiento seguro.' : 'Acceso financiero bloqueado. Se requiere revisión de recuperación segura.'}</Text>
        </View> : privacyLocked ? <View style={styles.card}>
          <Text style={styles.heading}>Pantalla protegida</Text>
          <Text style={styles.muted}>Verifica la sesión para volver a consultar tu cuenta de prueba.</Text>
          <Btn title={privacyBusy ? 'Verificando...' : 'Continuar'} onPress={resumePrivateViews} disabled={privacyBusy || authBusy} />
        </View> : authLoading ? <ActivityIndicator color="#4a8dff" size="large" /> : !session ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Accede a Moneda Mundial</Text>
            <Text style={styles.muted}>{CLOSURE_OFFLINE ? 'Acceso deshabilitado. No introduzcas credenciales.' : 'Crea una cuenta de prueba o inicia sesión.'}</Text>
            <TextInput style={styles.input} placeholder="Correo electrónico"
              placeholderTextColor="#9fb1c8" keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} editable={!CLOSURE_OFFLINE} value={email} onChangeText={setEmail} />
            <TextInput style={styles.input} placeholder="Contraseña (8 caracteres mínimo)"
              placeholderTextColor="#9fb1c8" autoCapitalize="none"
              secureTextEntry editable={!CLOSURE_OFFLINE} value={password} onChangeText={setPassword} />
            <Btn title={authBusy ? 'Espera...' : 'Iniciar sesión'} onPress={() => authenticate('login')} disabled={authBusy || CLOSURE_OFFLINE} />
            <Btn title="Crear cuenta de prueba" secondary onPress={() => authenticate('register')} disabled={authBusy || CLOSURE_OFFLINE} />
            <Text style={styles.muted}>{CLOSURE_OFFLINE ? 'Este binario sirve para verificar arranque e instalación independiente. No introduzcas credenciales.' : 'Cada cuenta nueva recibe 10,000 MWD ficticios. Si Supabase solicita confirmar el correo, revisa tu bandeja de entrada.'}</Text>
          </View>
        ) : (
          <>
            {screen !== 'Inicio' && <Btn title="← Volver al inicio" secondary onPress={() => navigate('Inicio')} disabled={busy} />}
            {screen === 'Inicio' && <>
              <View style={styles.card}>
                <Text style={styles.muted}>TU CUENTA PERSONAL DE PRUEBA</Text>
                <Text style={styles.small}>{session.user.email}</Text>
                <Text style={styles.balance}>{availableWalletCents(wallet) !== null ? formatMWD(availableWalletCents(wallet)) : '—'} MWD</Text>
                <Text style={styles.muted}>Saldo disponible ficticio</Text>
                {wallet && <>
                  <Text style={styles.small}>Total: {formatMWD(wallet.balance_cents)} MWD</Text>
                  <Text style={styles.small}>Reservado: {formatMWD(wallet.reserved_cents)} MWD</Text>
                </>}
                <Text selectable style={styles.code}>{wallet?.account_code || 'Cargando identificador...'}</Text>
              </View>
              {!journalReady && <View style={styles.card}>
                <Text style={styles.warning}>RECUPERACIÓN SEGURA PENDIENTE</Text>
                <Text style={styles.muted}>{journalError || 'Verificando registro de operaciones.'}</Text>
                <Btn title="Revisar registro seguro" secondary onPress={recoverOperationJournal} disabled={busy} />
              </View>}
              {latestReceipt?.actor === userId && <View style={styles.card}>
                <Text style={styles.heading}>Última operación DEMO confirmada</Text>
                <Text style={styles.warning}>COMPROBANTE DE PRUEBA • SIN VALOR MONETARIO</Text>
                <Text style={styles.small}>{latestReceipt.type === 'transfer' ? 'Transferencia' : 'Aportación'}: {formatMWD(latestReceipt.cents)} MWD ficticios</Text>
                <Text style={styles.muted}>Fecha: {new Date(latestReceipt.createdAt).toLocaleString()}</Text>
                <Text selectable style={styles.muted}>Solicitud: {latestReceipt.requestId}</Text>
                <Text selectable style={styles.muted}>Operación: {latestReceipt.operationId}</Text>
                <Text style={styles.muted}>Confirmación del servidor DEMO; no acredita liquidación ni conciliación contable.</Text>
              </View>}
              {pendingOperation && <View style={styles.card}>
                <Text style={styles.warning}>SOLICITUD PENDIENTE • NO CREAR OTRA</Text>
                <Text style={styles.small}>Monto: {formatMWD(pendingOperation.cents)} MWD ficticios</Text>
                <Text style={styles.small}>Tipo: {pendingOperation.type === 'transfer' ? 'Transferencia' : 'Aportación'}</Text>
                {pendingOperation.type === 'transfer' && <Text style={styles.small}>Destino: {pendingOperation.code}</Text>}
                <Text selectable style={styles.muted}>Referencia: {pendingOperation.id}</Text>
                <Text style={styles.muted}>La referencia se conserva en el registro seguro del dispositivo. Se consultará su estado antes de reintentar.</Text>
                <Btn title="Reintentar misma solicitud" secondary onPress={retryPendingOperation} disabled={busy || !journalReady} />
              </View>}
              <Btn title="Transferir MWD entre usuarios" onPress={() => navigate('Transferir')} disabled={!wallet || !!pendingOperation || busy || !journalReady} />
              <Btn title="Registrar aportación ficticia" onPress={() => navigate('Aportar')} disabled={!wallet || !!pendingOperation || busy || !journalReady} />
              <Btn title="Mis movimientos" secondary onPress={() => navigate('Historial')} />
              <Btn title="Remesas y retiros ficticios" secondary onPress={() => navigate("Retiros")} />
              <Btn title="Mis retiros ficticios" secondary onPress={() => navigate("MisRetiros")} />
              <Btn title="Coin / Digital (simulador)" secondary onPress={() => navigate('Convertir')} />
              <Btn title="Mi cuenta / recibir" secondary onPress={() => navigate('Cuenta')} />
              <Btn title={syncing ? "Actualizando..." : "Actualizar saldo e historial"} secondary onPress={() => refreshAccount()} disabled={syncing} />
              {!!syncNotice && <Text style={styles.muted}>{syncNotice}</Text>}
              <Btn title="Administración" secondary onPress={() => navigate('Admin')} />
              <Btn title="Cerrar sesión" secondary onPress={logout} disabled={authBusy} />
            </>}

            {screen === 'MisRetiros' && <View style={styles.card}>
              <Text style={styles.heading}>Mis retiros ficticios</Text>
              <Text style={styles.muted}>Solo aparecen las órdenes de tu cuenta. No se entrega dinero real.</Text>
              <Btn title={pickupOrdersBusy ? 'Consultando...' : 'Actualizar mis órdenes'}
                secondary onPress={loadPickupOrders} disabled={pickupOrdersBusy || pickupCancelBusy} />
              {!pickupOrdersBusy && pickupOrders.length === 0 && <Text style={styles.muted}>No hay órdenes para mostrar.</Text>}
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
                      const scope = captureFinancialSession();
                      if (!scope) return;
                      confirmAction('Cancelar orden ficticia',
                        'Esta acción cancelará la orden seleccionada. No afecta dinero real.',
                        () => cancelDemoPickup(order.orderId, scope));
                    }} />}
                </View>
              ))}
            </View>}

            {screen === 'Retiros' && <View style={styles.card}>
              <Text style={styles.heading}>Retiro ficticio a Honduras</Text>
              <Text style={styles.warning}>Solo simulación. No se entrega dinero real.</Text>
              <Text style={styles.muted}>Monto de prueba: 1.00 a 1000.00 MWD</Text>
              <TextInput style={styles.input} placeholder="Ejemplo: 10.00"
                placeholderTextColor="#9fb1c8" keyboardType="decimal-pad"
                value={pickupAmount} onChangeText={value => { pickupIntentRef.current = null; setPickupAmount(value); }} editable={!pickupBusy && pickupReferenceReady && !pendingPickup} />
              <Text style={styles.muted}>Máximo 5 órdenes nuevas por hora por cuenta. Vigencia: 24 horas.</Text>
              <Btn title="Revisar registro seguro de retiros" secondary onPress={inspectPickupReference} disabled={pickupBusy} />
              {pendingPickup && <Text selectable style={styles.warning}>Orden pendiente: {pendingPickup.id}</Text>}
              {!pickupReferenceReady && <Text style={styles.muted}>Verifica el registro antes de continuar.</Text>}
              <Btn title={pickupBusy ? 'Procesando...' : pendingPickup ? 'Reintentar misma orden' : 'Crear orden ficticia'}
                onPress={prepareDemoPickup} disabled={pickupBusy || !pickupReferenceReady} />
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
                value={recipientCode} onChangeText={changeRecipient} editable={!busy && !pendingOperation} />
              <TextInput style={styles.input} placeholder="Cantidad MWD" keyboardType="decimal-pad"
                placeholderTextColor="#9fb1c8" value={amount} onChangeText={changeAmount} editable={!busy && !pendingOperation} />
              <Btn title={busy ? 'Procesando...' : 'Confirmar transferencia ficticia'}
                onPress={() => prepareOperation('transfer')} disabled={busy || !!pendingOperation || !journalReady} />
            </View>}

            {screen === 'Aportar' && <View style={styles.card}>
              <Text style={styles.heading}>Aportación de prueba</Text>
              <Text style={styles.muted}>La cantidad se descontará de tu saldo ficticio y quedará en el historial. No se recibirá dinero real.</Text>
              <TextInput style={styles.input} placeholder="Cantidad MWD" keyboardType="decimal-pad"
                placeholderTextColor="#9fb1c8" value={amount} onChangeText={changeAmount} editable={!busy && !pendingOperation} />
              <Btn title={busy ? 'Procesando...' : 'Confirmar aportación ficticia'}
                onPress={() => prepareOperation('contribution')} disabled={busy || !!pendingOperation || !journalReady} />
            </View>}

            {screen === 'Cuenta' && <View style={styles.card}>
              <Text style={styles.heading}>Mi identificador para recibir</Text>
              <Text selectable style={styles.code}>{wallet?.account_code}</Text>
              <Text style={styles.muted}>Comparte este identificador con otra cuenta de prueba. No compartas tu contraseña.</Text>
              <Text style={styles.small}>Correo: {session.user.email}</Text>
            </View>}

            {screen === 'Historial' && <>
              <Text style={styles.heading}>Mis últimos movimientos</Text>
              {!wallet ? <Text style={styles.muted}>Historial no verificado. Actualiza tu cuenta.</Text> : operations.length === 0 && <Text style={styles.muted}>No se encontraron movimientos en esta consulta.</Text>}
              {operations.map(op => {
                const sent = op.kind === 'contribution' || op.source_user_id === userId;
                const label = op.kind === 'contribution' ? 'Aportación ficticia' :
                  sent ? 'Transferencia enviada' : 'Transferencia recibida';
                return (
                  <View style={styles.entry} key={op.id}>
                    <Text style={styles.itemHeading}>{label}</Text>
                    <Text style={styles.amount}>{sent ? '-' : '+'}{formatMWD(op.amount_cents)} MWD</Text>
                    <Text style={styles.muted}>{new Date(op.created_at).toLocaleString()}</Text>
                  </View>
                );
              })}
            </>}

            {screen === 'Convertir' && <View style={styles.card}>
              <Text style={styles.heading}>Coin ↔ Digital</Text>
              <Text style={styles.warning}>SIMULADOR • SIN PRECIO DE MERCADO NI RESPALDO REAL</Text>
              <Text style={styles.muted}>Coin: {swapWallet ? microDisplay(swapWallet.coinMicro) : '...'} COIN</Text>
              <Text style={styles.muted}>Digital: {swapWallet ? microDisplay(swapWallet.stableMicro) : '...'} DIGITAL</Text>
              <Btn title="Consultar saldos" secondary onPress={loadSwapWallet} disabled={swapBusy} />
              <Btn title="Revisar conversión pendiente" secondary onPress={reconcilePendingConversion} disabled={swapBusy} />
              {!CONVERSION_RECOVERY_VERIFIED && <Text style={styles.warning}>Confirmaciones bloqueadas hasta validar la conciliación DEMO.</Text>}
              <Btn title={swapFrom === 'COIN' ? 'Origen: COIN (cambiar)' : 'Origen: DIGITAL (cambiar)'}
                secondary disabled={swapBusy} onPress={() => {
                  setSwapFrom(swapFrom === 'COIN' ? 'STABLE' : 'COIN');
                  publishSwapQuote(null);
                }} />
              <TextInput style={styles.input} placeholder="Cantidad (mínimo 1)"
                keyboardType="decimal-pad" placeholderTextColor="#9fb1c8"
                value={swapAmount} editable={!swapBusy} onChangeText={value => { setSwapAmount(value); publishSwapQuote(null); }} />
              <Btn title={swapBusy ? 'Procesando...' : 'Solicitar cotización ficticia'}
                disabled={swapBusy || !swapWallet} onPress={requestSwapQuote} />
              {swapQuote && <View>
                <Text style={styles.muted}>Recibirías: {microDisplay(swapQuote.amountOutMicro)} {swapQuote.toAsset === 'STABLE' ? 'DIGITAL' : 'COIN'}</Text>
                <Text style={styles.muted}>Comisión: {microDisplay(swapQuote.feeOutMicro)} {swapQuote.toAsset === 'STABLE' ? 'DIGITAL' : 'COIN'}</Text>
                <Text style={styles.muted}>Cotización válida hasta: {new Date(swapQuote.expiresAt).toLocaleTimeString()}</Text>
                <Btn title="Confirmar conversión ficticia" disabled={swapBusy || !CONVERSION_RECOVERY_VERIFIED}
                  onPress={() => {
                    const scope = captureFinancialSession();
                    if (!scope) return;
                    const quote = swapQuote;
                    if (swapQuoteRef.current !== quote || !validQuote(quote)) return;
                    confirmAction('Confirmar conversión ficticia',
                      `${microDisplay(quote.amountInMicro)} ${quote.fromAsset} → ${microDisplay(quote.amountOutMicro)} ${quote.toAsset} (unidades ficticias).`,
                      () => confirmSwap(scope, quote));
                  }} />
              </View>}
            </View>}

            {screen === 'Admin' && <View style={styles.card}>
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
