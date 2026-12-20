import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const colors = {
  background: '#F2F6F4',
  surface: '#FFFFFF',
  mutedSurface: '#EAF0ED',
  text: '#17201D',
  muted: '#57635E',
  border: '#E2E9E6',
  borderStrong: '#CBD6D1',
  primary: '#0C6B58',
  primarySoft: '#D5F0E6',
  success: '#15803D',
  successSoft: '#DCF3E4',
  warning: '#9A5B00',
  warningSoft: '#FCEDD6',
  danger: '#BF3B2E',
  dangerSoft: '#FCE5E1',
  info: '#22639E',
  infoSoft: '#DFECFA'
};

const MODULES = {
  rooms: { title: 'Rooms & beds', table: 'rooms', select: '*, beds(id, label, status)', order: 'room_number', staff: true },
  tenants: { title: 'Residents', table: 'tenants', select: '*, beds(label, rooms(room_number))', order: 'full_name', staff: true },
  bookings: { title: 'Bookings & move-in', table: 'bookings', select: '*', order: 'created_at', staff: true },
  rent: { title: 'Rent & dues', table: 'rent_charges', select: '*, tenants(full_name, phone)', order: 'due_date', staff: true, tenant: true },
  payments: { title: 'Payment history', table: 'payments', select: '*, tenants(full_name)', order: 'paid_at', staff: true, tenant: true },
  expenses: { title: 'Expenses', table: 'expenses', select: '*', order: 'paid_at', staff: true },
  maintenance: { title: 'Maintenance', table: 'maintenance_requests', select: '*, tenants(full_name), rooms(room_number)', order: 'created_at', staff: true, tenant: true },
  meals: { title: 'Meals & attendance', table: 'meal_plans', select: '*', order: 'service_date', staff: true, tenant: true },
  visitors: { title: 'Visitor log & passes', table: 'visitors', select: '*, tenants(full_name)', order: 'expected_at', staff: true, tenant: true },
  inventory: { title: 'Inventory & purchases', table: 'inventory_items', select: '*', order: 'name', staff: true },
  tasks: { title: 'Cleaning & checklists', table: 'operations_tasks', select: '*', order: 'due_at', staff: true },
  notices: { title: 'Notices', table: 'property_notices', select: '*', order: 'created_at', staff: true, tenant: true },
  manager_invites: { title: 'Invite a manager', action: true, ownerOnly: true },
  reports: { title: 'Reports & analytics', report: true, staff: true },
  integrations: { title: 'Connected services', integrations: true, staff: true },
  settings: { title: 'Property & account', settings: true }
};

const TENANT_MODULES = ['rent', 'payments', 'maintenance', 'meals', 'visitors', 'notices', 'settings'];
const STAFF_MODULES = ['rooms', 'tenants', 'bookings', 'rent', 'payments', 'expenses', 'maintenance', 'meals', 'visitors', 'inventory', 'tasks', 'notices', 'reports', 'integrations', 'settings'];
const STAFF_TABS = [
  { key: 'home', title: 'Home', icon: '⌂' },
  { key: 'rooms', title: 'Rooms', icon: '▦' },
  { key: 'tenants', title: 'People', icon: '♙' },
  { key: 'more', title: 'More', icon: '•••' }
];
const TENANT_TABS = [
  { key: 'home', title: 'Home', icon: '⌂' },
  { key: 'rent', title: 'Rent', icon: '₹' },
  { key: 'maintenance', title: 'Help', icon: '!' },
  { key: 'settings', title: 'Profile', icon: '♙' }
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonth() {
  return `${today().slice(0, 7)}-01`;
}

function money(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function displayDate(value) {
  if (!value) return 'Not set';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString('en-IN');
}

function relationName(row, relation, field) {
  const value = row?.[relation];
  return Array.isArray(value) ? value[0]?.[field] : value?.[field];
}

function Field({
  label, value, onChangeText, placeholder, keyboardType, multiline, options,
  required, secureTextEntry = false, autoCapitalize = 'sentences', autoCorrect = true, editable = true
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}{required ? ' *' : ''}</Text>
      {options ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.optionRow}>
          {options.map((option) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: value === option.value }}
              key={`${label}-${option.value}`}
              onPress={() => onChangeText(String(option.value))}
              style={[styles.option, value === option.value && styles.optionSelected]}
            >
              <Text style={[styles.optionText, value === option.value && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <TextInput
          accessibilityLabel={label}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          editable={editable}
          keyboardType={keyboardType || 'default'}
          multiline={multiline}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#89958F"
          returnKeyType={multiline ? 'default' : 'next'}
          secureTextEntry={secureTextEntry}
          style={[styles.input, multiline && styles.multilineInput]}
          value={value}
        />
      )}
    </View>
  );
}

function Button({ title, onPress, secondary = false, danger = false, disabled = false, compact = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        danger && styles.dangerButton,
        compact && styles.compactButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressedButton
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText, danger && styles.dangerButtonText, compact && styles.compactButtonText]}>
        {title}
      </Text>
    </Pressable>
  );
}

function Notice({ message, tone = 'error' }) {
  if (!message) return null;
  const toneStyle = tone === 'success' ? styles.successNotice : tone === 'warning' ? styles.warningNotice : styles.errorNotice;
  return <Text accessibilityRole="alert" style={[styles.notice, toneStyle]}>{message}</Text>;
}

function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function Loading({ label = 'Loading data…' }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} />
      <Text style={styles.mutedText}>{label}</Text>
    </View>
  );
}

function AuthScreen({ onPasswordResetPending }) {
  const [mode, setMode] = useState('signIn');
  const [contact, setContact] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function normalizeContact(value) {
    const trimmed = value.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return { email: trimmed.toLowerCase() };
    }

    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) return null;
    return { phone: digits.length === 10 ? `+91${digits}` : `+${digits}` };
  }

  function authError(error) {
    const errorMessage = error instanceof Error ? error.message : '';
    const normalizedError = errorMessage.toLowerCase();
    const phoneProviderDisabled = normalizedError.includes('phone_provider_disabled')
      || (normalizedError.includes('phone') && normalizedError.includes('provider') && normalizedError.includes('disabled'));
    if (phoneProviderDisabled) {
      return 'Phone login is not enabled yet. Enable the Phone provider and configure an SMS provider in Supabase.';
    }
    if (normalizedError.includes('email not confirmed')) {
      return 'This account still needs email verification. Confirm the email first, or disable email confirmation in Supabase.';
    }
    return errorMessage || 'Unable to authenticate. Check your connection and try again.';
  }

  async function submitPassword() {
    setMessage('');
    const normalizedContact = normalizeContact(contact);
    if (!normalizedContact) {
      setMessage('Enter a valid email address or phone number.');
      return;
    }
    if (password.length < 6) {
      setMessage('Use a password with at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const { data, error } = mode === 'signUp'
        ? await supabase.auth.signUp({ ...normalizedContact, password })
        : await supabase.auth.signInWithPassword({ ...normalizedContact, password });
      if (error) throw error;
      if (mode === 'signUp' && !data.session) {
        setMessage(`Account created. Confirm ${normalizedContact.email ? 'your email' : 'your phone'} before signing in.`);
        setMode('signIn');
      }
    } catch (error) {
      setMessage(authError(error));
    } finally {
      setBusy(false);
    }
  }

  async function recoverPassword() {
    setMessage('');
    const normalizedContact = normalizeContact(contact);
    if (!normalizedContact) {
      setMessage('Enter the email address or phone number on your account.');
      return;
    }

    setBusy(true);
    try {
      if (normalizedContact.email) {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedContact.email, {
          redirectTo: 'pgmanager://auth/reset'
        });
        if (error) throw error;
        setMessage('Password reset link sent. Open it on this device to set a new password.');
      } else {
        onPasswordResetPending(true);
        const { error } = await supabase.auth.signInWithOtp({
          phone: normalizedContact.phone,
          options: { shouldCreateUser: false }
        });
        if (error) throw error;
        setMode('recoverPhone');
        setMessage(`Enter the verification code sent to ${normalizedContact.phone}.`);
      }
    } catch (error) {
      onPasswordResetPending(false);
      setMessage(authError(error));
    } finally {
      setBusy(false);
    }
  }

  async function verifyPhoneRecovery() {
    const normalizedContact = normalizeContact(contact);
    const token = code.trim();
    if (!normalizedContact?.phone || !/^\d{6}$/.test(token)) {
      setMessage('Enter the 6-digit code sent to your phone.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: normalizedContact.phone,
        token,
        type: 'sms'
      });
      if (error) throw error;
    } catch (error) {
      onPasswordResetPending(false);
      setMessage(authError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.authPage} keyboardShouldPersistTaps="handled">
          <View style={styles.brandMark}><Text style={styles.brandText}>PG</Text></View>
          <Text style={styles.eyebrow}>PROPERTY OPERATIONS</Text>
          <Text style={styles.title}>PG Manager</Text>
          <Text style={styles.subtitle}>
            {mode === 'forgot' ? 'Reset your password securely.' : 'Sign in or create an account with your email or phone and password.'}
          </Text>
          <Card style={styles.formCard}>
            <Field
              label="Email or phone"
              placeholder="you@example.com or 9876543210"
              value={contact}
              onChangeText={(value) => {
                setContact(value);
                setMessage('');
                setCode('');
              }}
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              required
            />
            {mode === 'recoverPhone' ? (
              <Field
                label="6-digit code"
                placeholder="Enter the code sent to your phone"
                value={code}
                onChangeText={(value) => { setCode(value.replace(/\D/g, '').slice(0, 6)); setMessage(''); }}
                keyboardType="number-pad"
                autoCapitalize="none"
                required
              />
            ) : mode !== 'forgot' ? (
              <Field
                label="Password"
                placeholder={mode === 'signUp' ? 'At least 6 characters' : 'Your password'}
                value={password}
                onChangeText={(value) => { setPassword(value); setMessage(''); }}
                secureTextEntry
                autoCapitalize="none"
                required
              />
            ) : null}
            <Notice
              message={message}
              tone={message.startsWith('Account created') || message.startsWith('Password reset link sent') || message.startsWith('Enter the verification code sent') ? 'success' : 'error'}
            />
            <Button
              title={busy ? 'Please wait…' : mode === 'forgot' ? 'Send reset link or code' : mode === 'recoverPhone' ? 'Verify code' : mode === 'signUp' ? 'Create account' : 'Sign in'}
              onPress={mode === 'forgot' ? recoverPassword : mode === 'recoverPhone' ? verifyPhoneRecovery : submitPassword}
              disabled={busy}
            />
            {mode === 'signIn' ? (
              <Button title="Forgot password?" onPress={() => { setMode('forgot'); setMessage(''); }} secondary disabled={busy} />
            ) : null}
          </Card>
          <Text style={styles.caption}>Your password is securely managed by Supabase Auth and is never stored in the app database.</Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              setMode(mode === 'signUp' || mode === 'recoverPhone' ? 'signIn' : 'signUp');
              setCode('');
              setPassword('');
              setMessage('');
              onPasswordResetPending(false);
            }}
          >
            <Text style={styles.link}>
              {mode === 'signUp' ? 'Already have an account? Sign in' : mode === 'signIn' ? 'New here? Create an account' : 'Back to sign in'}
            </Text>
          </Pressable>
          {mode === 'recoverPhone' ? (
            <Pressable accessibilityRole="button" onPress={recoverPassword} disabled={busy}>
              <Text style={styles.link}>Resend verification code</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PasswordResetScreen({ onComplete }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function updatePassword() {
    setMessage('');
    if (password.length < 6) {
      setMessage('Use a password with at least 6 characters.');
      return;
    }
    if (password !== confirmation) {
      setMessage('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      onComplete();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.authPage} keyboardShouldPersistTaps="handled">
          <Text style={styles.eyebrow}>ACCOUNT SECURITY</Text>
          <Text style={styles.title}>Set a new password</Text>
          <Text style={styles.subtitle}>Your verified reset session lets you choose a new password.</Text>
          <Card style={styles.formCard}>
            <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry required />
            <Field label="Confirm new password" value={confirmation} onChangeText={setConfirmation} secureTextEntry required />
            <Notice message={message} />
            <Button title={busy ? 'Please wait…' : 'Update password'} onPress={updatePassword} disabled={busy} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function FirstPropertyScreen({ user, onChanged, onSignOut }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function createProperty() {
    if (!name.trim()) {
      setMessage('Property name is required.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('create_property', {
        property_name: name.trim(),
        property_address: address.trim() || null,
        property_city: city.trim() || null
      });
      if (error) throw error;
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create the property.');
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvite() {
    if (!inviteCode.trim()) {
      setMessage('Enter the invitation code shared by the property owner or manager.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('accept_invite', { invite_code: inviteCode.trim() });
      if (error) throw error;
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to accept this invitation.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>ACCOUNT READY</Text>
        <Text style={styles.title}>Set up or join a property</Text>
        <Text style={styles.subtitle}>Owners create a property. Managers and tenants join using a one-time invitation code.</Text>
        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>Create a property</Text>
          <Field label="Property name" placeholder="Sunrise Residency" value={name} onChangeText={setName} required />
          <Field label="Address" placeholder="Street and locality" value={address} onChangeText={setAddress} />
          <Field label="City" placeholder="Bengaluru" value={city} onChangeText={setCity} />
          <Button title={busy ? 'Please wait…' : 'Create property as owner'} onPress={createProperty} disabled={busy} />
        </Card>
        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>Join a property</Text>
          <Field label="Invitation code" placeholder="Paste the code you received" value={inviteCode} onChangeText={setInviteCode} />
          <Button title="Accept invitation" onPress={acceptInvite} secondary disabled={busy} />
        </Card>
        <Notice message={message} />
        <Text style={styles.caption}>Signed in as {user.email || user.phone || 'your account'}</Text>
        <Button title="Sign out" onPress={onSignOut} secondary />
      </ScrollView>
    </SafeAreaView>
  );
}

function MembershipGate({ user, onSignOut }) {
  const [memberships, setMemberships] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [request, setRequest] = useState(0);

  const reload = useCallback(() => setRequest((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    async function loadMemberships() {
      setLoading(true);
      setError('');
      try {
        const { data: memberRows, error: memberError } = await supabase
          .from('memberships')
          .select('property_id, role, created_at')
          .eq('user_id', user.id)
          .order('created_at');
        if (memberError) throw memberError;

        const ids = (memberRows || []).map((row) => row.property_id);
        if (!ids.length) {
          if (active) {
            setMemberships([]);
            setTenant(null);
            setActiveId('');
          }
          return;
        }

        const { data: properties, error: propertyError } = await supabase
          .from('properties')
          .select('id, name, address, city')
          .in('id', ids);
        if (propertyError) throw propertyError;

        const propertyById = new Map((properties || []).map((property) => [property.id, property]));
        const entries = (memberRows || [])
          .filter((member) => propertyById.has(member.property_id))
          .map((member) => ({ ...member, property: propertyById.get(member.property_id) }));

        if (!active) return;
        setMemberships(entries);
        const selected = entries.find((entry) => entry.property_id === activeId) || entries[0];
        setActiveId(selected?.property_id || '');

        if (selected?.role === 'tenant') {
          const { data: tenantRecord, error: tenantError } = await supabase
            .from('tenants')
            .select('id, property_id, full_name, phone, bed_id, monthly_rent, deposit_amount')
            .eq('property_id', selected.property_id)
            .eq('user_id', user.id)
            .maybeSingle();
          if (tenantError) throw tenantError;
          if (active) setTenant(tenantRecord);
        } else if (active) {
          setTenant(null);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load your property access.');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadMemberships();
    return () => { active = false; };
  }, [activeId, request, user.id]);

  if (loading) {
    return <SafeAreaView style={styles.safe}><StatusBar style="dark" /><Loading /></SafeAreaView>;
  }
  if (error) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <View style={styles.messagePage}>
          <Text style={styles.title}>Could not load property access</Text>
          <Notice message={error} />
          <Button title="Retry" onPress={reload} />
          <Button title="Sign out" onPress={onSignOut} secondary />
        </View>
      </SafeAreaView>
    );
  }
  if (!memberships.length) {
    return <FirstPropertyScreen user={user} onChanged={reload} onSignOut={onSignOut} />;
  }

  const membership = memberships.find((entry) => entry.property_id === activeId) || memberships[0];
  if (!['owner', 'manager', 'tenant'].includes(membership.role)) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="dark" />
        <View style={styles.messagePage}>
          <Text style={styles.title}>Role not supported yet</Text>
          <Text style={styles.subtitle}>This account has the “{membership.role}” role. Ask the property owner to assign an owner, manager, or tenant account.</Text>
          <Button title="Sign out" onPress={onSignOut} secondary />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <PropertyApp
      key={`${membership.property_id}:${membership.role}`}
      user={user}
      membership={membership}
      tenant={membership.role === 'tenant' ? tenant : null}
      memberships={memberships}
      onSwitchProperty={setActiveId}
      onSignOut={onSignOut}
    />
  );
}

function Dashboard({ user, membership, tenant, onOpen, onRefresh, onRefreshComplete, refreshing }) {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const isTenant = membership.role === 'tenant';
  const property = membership.property;

  useEffect(() => {
    let active = true;
    async function loadStats() {
      if (isTenant && !tenant) {
        setLoading(false);
        setStats(null);
        onRefreshComplete();
        return;
      }
      setLoading(true);
      setError('');
      try {
        const propertyId = membership.property_id;
        const [roomResult, tenantResult, chargeResult, maintenanceResult] = await Promise.all([
          supabase.from('rooms').select('id, beds(id, status)').eq('property_id', propertyId),
          isTenant
            ? supabase.from('tenants').select('id').eq('id', tenant.id)
            : supabase.from('tenants').select('id').eq('property_id', propertyId).is('move_out_date', null),
          isTenant
            ? supabase.from('rent_charges').select('amount, amount_paid').eq('tenant_id', tenant.id)
            : supabase.from('rent_charges').select('amount, amount_paid').eq('property_id', propertyId),
          isTenant
            ? supabase.from('maintenance_requests').select('id').eq('tenant_id', tenant.id).not('status', 'in', '(resolved,closed)')
            : supabase.from('maintenance_requests').select('id').eq('property_id', propertyId).not('status', 'in', '(resolved,closed)')
        ]);
        const firstError = [roomResult.error, tenantResult.error, chargeResult.error, maintenanceResult.error].find(Boolean);
        if (firstError) throw firstError;

        const rooms = roomResult.data || [];
        const beds = rooms.flatMap((room) => room.beds || []);
        const charges = chargeResult.data || [];
        const totals = {
          rooms: rooms.length,
          tenants: (tenantResult.data || []).length,
          occupied: beds.filter((bed) => bed.status === 'occupied').length,
          beds: beds.length,
          due: charges.reduce((sum, charge) => sum + Math.max(0, Number(charge.amount) - Number(charge.amount_paid)), 0),
          requests: (maintenanceResult.data || []).length
        };
        if (active) setStats(totals);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load the property overview.');
      } finally {
        if (active) {
          setLoading(false);
          onRefreshComplete();
        }
      }
    }
    loadStats();
    return () => { active = false; };
  }, [membership.property_id, isTenant, tenant?.id, onRefreshComplete]);

  const cards = isTenant
    ? [
        ['Rent & dues', 'View charges and report a payment', 'rent'],
        ['Maintenance', 'Report and follow up on a repair', 'maintenance'],
        ['Meals', 'View menus and update attendance', 'meals'],
        ['Visitor pass', 'Create and manage your visitor passes', 'visitors']
      ]
    : [
        ['Residents', 'Directory, move-ins, and invitations', 'tenants'],
        ['Rent & dues', 'Charges, payments, and outstanding balances', 'rent'],
        ['Maintenance', 'Requests, assignments, and resolution', 'maintenance'],
        ['Bookings', 'Reservations and move-in workflow', 'bookings'],
        ['Meals & daily ops', 'Menus, attendance, and tasks', 'meals'],
        ['Reports', 'Occupancy, collections, and activity', 'reports']
      ];

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
    >
      <Card style={styles.heroCard}>
        <Text style={styles.eyebrowLight}>{isTenant ? 'YOUR STAY' : membership.role.toUpperCase()}</Text>
        <Text style={styles.heroTitle}>{isTenant ? `Welcome, ${tenant?.full_name || user.email || 'resident'}` : property.name}</Text>
        <Text style={styles.heroDetail}>{[property.address, property.city].filter(Boolean).join(' · ') || (isTenant ? 'Your property account' : 'Property overview')}</Text>
      </Card>
      {error ? <Notice message={error} /> : null}
      {isTenant && !tenant ? (
        <Card>
          <Text style={styles.cardTitle}>Tenant account is not linked</Text>
          <Text style={styles.cardBody}>Ask the property manager to create your tenant record and share an invitation code.</Text>
        </Card>
      ) : loading ? (
        <Loading label="Refreshing your property overview…" />
      ) : stats ? (
        <View style={styles.statsGrid}>
          <StatCard label={isTenant ? 'Outstanding rent' : 'Outstanding rent'} value={money(stats.due)} tone="warning" />
          <StatCard label={isTenant ? 'Open requests' : 'Open maintenance'} value={stats.requests} tone="info" />
          {!isTenant && <StatCard label="Rooms" value={stats.rooms} />}
          {!isTenant && <StatCard label="Occupied beds" value={`${stats.occupied}/${stats.beds}`} />}
          {!isTenant && <StatCard label="Active residents" value={stats.tenants} />}
        </View>
      ) : null}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Quick access</Text>
        <Text style={styles.mutedText}>{isTenant ? 'Resident services' : 'Property operations'}</Text>
      </View>
      <View style={styles.moduleGrid}>
        {cards.map(([title, detail, key]) => (
          <ModuleCard key={key} title={title} detail={detail} onPress={() => onOpen(key)} />
        ))}
      </View>
      <Button title="Refresh dashboard" onPress={onRefresh} secondary disabled={refreshing} />
    </ScrollView>
  );
}

function StatCard({ label, value, tone }) {
  const toneStyle = tone === 'warning' ? styles.statWarning : tone === 'info' ? styles.statInfo : null;
  return (
    <View style={[styles.statCard, toneStyle]}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ModuleCard({ title, detail, onPress }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.moduleCard, pressed && styles.pressedCard]}>
      <Text style={styles.moduleTitle}>{title}</Text>
      <Text style={styles.cardBody}>{detail}</Text>
      <Text style={styles.moduleArrow}>Open ›</Text>
    </Pressable>
  );
}

function MoreScreen({ role, onOpen, onSignOut }) {
  const moduleIds = (role === 'tenant' ? TENANT_MODULES : STAFF_MODULES)
    .filter((key) => !MODULES[key].ownerOnly || role === 'owner');
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>More tools</Text>
      <Text style={styles.subtitle}>{role === 'tenant' ? 'Your account and resident services.' : 'Operations, finance, and property settings.'}</Text>
      <View style={styles.moduleGrid}>
        {moduleIds.filter((key) => !['rooms', 'tenants'].includes(key)).map((key) => (
          <ModuleCard key={key} title={MODULES[key].title} detail={moduleDescription(key)} onPress={() => onOpen(key)} />
        ))}
      </View>
      <Button title="Sign out" onPress={onSignOut} secondary />
    </ScrollView>
  );
}

function moduleDescription(key) {
  return {
    bookings: 'Reservations, approvals, and move-ins',
    rent: 'Rent charges and outstanding balances',
    payments: 'Recorded and tenant-submitted payments',
    expenses: 'Property spending and references',
    maintenance: 'Repair requests and status tracking',
    meals: 'Daily menus and meal attendance',
    visitors: 'Visitor passes and the property log',
    inventory: 'Stock levels and reorder thresholds',
    tasks: 'Cleaning, inspections, and checklists',
    notices: 'Shared property announcements',
    manager_invites: 'Create a one-time manager invitation',
    reports: 'Live occupancy and collection summaries',
    integrations: 'Provider features remain disabled until configured',
    settings: 'Property and signed-in account details'
  }[key] || 'Open property information';
}

function getFeatureFields(moduleKey, lookups, role) {
  const bedOptions = [{ label: 'No bed assigned', value: '' }, ...lookups.beds.map((bed) => ({ label: bed.label, value: bed.id }))];
  const tenantOptions = [{ label: 'Choose a resident', value: '' }, ...lookups.tenants.map((tenant) => ({ label: tenant.full_name, value: tenant.id }))];
  const roomOptions = [{ label: 'No room selected', value: '' }, ...lookups.rooms.map((room) => ({ label: `Room ${room.room_number}`, value: room.id }))];
  const categories = [
    { label: 'General', value: 'general' },
    { label: 'Plumbing', value: 'plumbing' },
    { label: 'Electrical', value: 'electrical' },
    { label: 'Appliance', value: 'appliance' },
    { label: 'Internet', value: 'internet' }
  ];
  switch (moduleKey) {
    case 'rooms':
      return [
        { key: 'room_number', label: 'Room number', required: true },
        { key: 'floor', label: 'Floor', keyboardType: 'number-pad' },
        { key: 'room_type', label: 'Room type', required: true, options: [{ label: 'Single · 1 bed', value: 'single' }, { label: 'Double · 2 beds', value: 'double' }, { label: 'Triple · 3 beds', value: 'triple' }] },
        { key: 'monthly_rent', label: 'Monthly rent (₹)', keyboardType: 'decimal-pad', required: true }
      ];
    case 'tenants':
      return [
        { key: 'full_name', label: 'Full name', required: true },
        { key: 'phone', label: 'Phone', keyboardType: 'phone-pad', required: true },
        { key: 'email', label: 'Email (optional)', keyboardType: 'email-address' },
        { key: 'bed_id', label: 'Available bed', options: bedOptions },
        { key: 'monthly_rent', label: 'Monthly rent (₹)', keyboardType: 'decimal-pad', required: true },
        { key: 'deposit_amount', label: 'Deposit (₹)', keyboardType: 'decimal-pad' }
      ];
    case 'bookings':
      return [
        { key: 'guest_name', label: 'Guest name', required: true },
        { key: 'guest_phone', label: 'Phone', keyboardType: 'phone-pad', required: true },
        { key: 'expected_move_in', label: 'Expected move-in (YYYY-MM-DD)', placeholder: today() },
        { key: 'bed_id', label: 'Available bed', options: bedOptions },
        { key: 'advance_amount', label: 'Advance (₹)', keyboardType: 'decimal-pad' }
      ];
    case 'rent':
      return [
        { key: 'tenant_id', label: 'Resident', required: true, options: tenantOptions },
        { key: 'period_start', label: 'Rent period start (YYYY-MM-DD)', placeholder: currentMonth(), required: true },
        { key: 'due_date', label: 'Due date (YYYY-MM-DD)', placeholder: today(), required: true },
        { key: 'amount', label: 'Amount due (₹)', keyboardType: 'decimal-pad', required: true },
        { key: 'description', label: 'Description', placeholder: 'Monthly rent' }
      ];
    case 'expenses':
      return [
        { key: 'category', label: 'Category', required: true, options: [{ label: 'Utilities', value: 'utilities' }, { label: 'Repairs', value: 'repairs' }, { label: 'Food', value: 'food' }, { label: 'Staff', value: 'staff' }, { label: 'Other', value: 'other' }] },
        { key: 'description', label: 'Description', required: true },
        { key: 'amount', label: 'Amount (₹)', keyboardType: 'decimal-pad', required: true },
        { key: 'paid_at', label: 'Date (YYYY-MM-DD)', placeholder: today() },
        { key: 'payment_method', label: 'Payment method', options: [{ label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank transfer', value: 'bank_transfer' }, { label: 'Other', value: 'other' }] },
        { key: 'reference', label: 'Reference (optional)' }
      ];
    case 'maintenance':
      return [
        { key: 'title', label: 'Issue', required: true },
        { key: 'description', label: 'Details', multiline: true },
        { key: 'category', label: 'Category', options: categories },
        { key: 'priority', label: 'Priority', options: [{ label: 'Low', value: 'low' }, { label: 'Normal', value: 'normal' }, { label: 'High', value: 'high' }, { label: 'Urgent', value: 'urgent' }] },
        ...(role === 'tenant' ? [] : [
          { key: 'tenant_id', label: 'Resident (optional)', options: tenantOptions },
          { key: 'room_id', label: 'Room (optional)', options: roomOptions }
        ])
      ];
    case 'meals':
      return [
        { key: 'service_date', label: 'Service date (YYYY-MM-DD)', placeholder: today(), required: true },
        { key: 'meal', label: 'Meal', required: true, options: [{ label: 'Breakfast', value: 'breakfast' }, { label: 'Lunch', value: 'lunch' }, { label: 'Dinner', value: 'dinner' }] },
        { key: 'menu', label: 'Menu', multiline: true, required: true },
        { key: 'price', label: 'Price (₹)', keyboardType: 'decimal-pad' }
      ];
    case 'visitors':
      return [
        { key: 'visitor_name', label: 'Visitor name', required: true },
        { key: 'visitor_phone', label: 'Phone (optional)', keyboardType: 'phone-pad' },
        { key: 'purpose', label: 'Purpose', placeholder: 'Family visit' },
        { key: 'expected_at', label: 'Expected time (YYYY-MM-DD HH:MM)', placeholder: `${today()} 18:00`, required: true }
      ];
    case 'inventory':
      return [
        { key: 'name', label: 'Item', required: true },
        { key: 'category', label: 'Category', placeholder: 'Kitchen, cleaning, repairs' },
        { key: 'quantity', label: 'Quantity', keyboardType: 'decimal-pad', required: true },
        { key: 'unit', label: 'Unit', placeholder: 'items' },
        { key: 'reorder_level', label: 'Reorder threshold', keyboardType: 'decimal-pad' },
        { key: 'unit_cost', label: 'Cost per unit (₹)', keyboardType: 'decimal-pad' }
      ];
    case 'tasks':
      return [
        { key: 'category', label: 'Type', required: true, options: [{ label: 'Cleaning', value: 'cleaning' }, { label: 'Checklist', value: 'checklist' }, { label: 'Inspection', value: 'inspection' }, { label: 'Kitchen', value: 'kitchen' }, { label: 'Notice', value: 'notice' }] },
        { key: 'title', label: 'Task', required: true },
        { key: 'details', label: 'Details', multiline: true },
        { key: 'due_at', label: 'Due date (YYYY-MM-DD)', placeholder: today() }
      ];
    case 'notices':
      return [
        { key: 'title', label: 'Title', required: true },
        { key: 'body', label: 'Message', multiline: true, required: true },
        { key: 'audience', label: 'Audience', options: [{ label: 'Everyone', value: 'all' }, { label: 'Residents', value: 'tenants' }, { label: 'Staff', value: 'staff' }] }
      ];
    case 'manager_invites':
      return [{ key: 'email', label: 'Manager email (optional)', keyboardType: 'email-address' }];
    default:
      return [];
  }
}

function defaultFormValues(moduleKey) {
  const base = {
    room_type: 'single',
    monthly_rent: '',
    deposit_amount: '0',
    advance_amount: '0',
    period_start: currentMonth(),
    due_date: today(),
    description: 'Monthly rent',
    category: 'general',
    priority: 'normal',
    meal: 'dinner',
    service_date: today(),
    price: '0',
    paid_at: today(),
    payment_method: 'other',
    unit: 'items',
    quantity: '0',
    reorder_level: '0',
    unit_cost: '0',
    audience: 'all'
  };
  if (moduleKey === 'manager_invites') return { email: '' };
  return base;
}

function FeatureScreen({ moduleKey, membership, user, tenant, onOpen, onSignOut }) {
  const feature = MODULES[moduleKey];
  const isTenant = membership.role === 'tenant';
  const [rows, setRows] = useState([]);
  const [lookups, setLookups] = useState({ beds: [], tenants: [], rooms: [] });
  const [attendance, setAttendance] = useState({});
  const [loading, setLoading] = useState(Boolean(feature?.table));
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [values, setValues] = useState(() => defaultFormValues(moduleKey));
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState('error');
  const [request, setRequest] = useState(0);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [paymentValues, setPaymentValues] = useState({ amount: '', method: 'cash', reference: '' });
  const [moveInBooking, setMoveInBooking] = useState(null);
  const [moveInValues, setMoveInValues] = useState({ email: '', monthly_rent: '', deposit: '' });

  const reload = useCallback(() => {
    setRefreshing(true);
    setRequest((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!feature?.table) {
        setLoading(false);
        return;
      }
      if (isTenant && !tenant) {
        setRows([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      setMessage('');
      try {
        let query = supabase.from(feature.table).select(feature.select);
        if (feature.table !== 'meal_attendance') query = query.eq('property_id', membership.property_id);
        if (isTenant) {
          if (['rent_charges', 'payments', 'maintenance_requests', 'visitors'].includes(feature.table)) {
            query = query.eq('tenant_id', tenant.id);
          } else if (feature.table === 'tenants') {
            query = query.eq('id', tenant.id);
          } else if (feature.table === 'property_notices') {
            query = query.in('audience', ['all', 'tenants']);
          }
        }
        query = query.order(feature.order, { ascending: moduleKey === 'rooms' || moduleKey === 'tenants' || moduleKey === 'inventory' });
        const { data, error } = await query;
        if (error) throw error;

        let currentAttendance = {};
        if (isTenant && moduleKey === 'meals') {
          const { data: rowsForTenant, error: attendanceError } = await supabase
            .from('meal_attendance')
            .select('meal_plan_id, attending')
            .eq('tenant_id', tenant.id);
          if (attendanceError) throw attendanceError;
          currentAttendance = Object.fromEntries((rowsForTenant || []).map((item) => [item.meal_plan_id, item.attending]));
        }
        if (active) {
          setRows(data || []);
          setAttendance(currentAttendance);
        }
      } catch (loadError) {
        if (active) setMessage(loadError instanceof Error ? loadError.message : 'Unable to load this section.');
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
    load();
    return () => { active = false; };
  }, [feature?.table, feature?.select, feature?.order, isTenant, tenant?.id, membership.property_id, request, moduleKey]);

  useEffect(() => {
    let active = true;
    async function loadLookups() {
      if (!showForm || !feature?.table || isTenant) return;
      try {
        const needed = ['tenants', 'bookings', 'rent', 'maintenance'].includes(moduleKey);
        if (!needed) return;
        const [roomResult, tenantResult] = await Promise.all([
          supabase.from('rooms').select('id, room_number, beds(id, label, status)').eq('property_id', membership.property_id).order('room_number'),
          supabase.from('tenants').select('id, full_name, phone').eq('property_id', membership.property_id).is('move_out_date', null).order('full_name')
        ]);
        if (roomResult.error) throw roomResult.error;
        if (tenantResult.error) throw tenantResult.error;
        const roomRows = roomResult.data || [];
        const bedRows = roomRows.flatMap((room) => (room.beds || [])
          .filter((bed) => bed.status === 'available')
          .map((bed) => ({ id: bed.id, label: `Room ${room.room_number} · Bed ${bed.label}` })));
        if (active) setLookups({ beds: bedRows, tenants: tenantResult.data || [], rooms: roomRows });
      } catch (lookupError) {
        if (active) setMessage(lookupError instanceof Error ? lookupError.message : 'Unable to load form options.');
      }
    }
    loadLookups();
    return () => { active = false; };
  }, [showForm, feature?.table, isTenant, moduleKey, membership.property_id]);

  function setField(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function saveRecord() {
    const fields = getFeatureFields(moduleKey, lookups, membership.role);
    const missing = fields.find((field) => field.required && !String(values[field.key] || '').trim());
    if (missing) {
      setMessage(`${missing.label} is required.`);
      setMessageTone('error');
      return;
    }
    if (['tenants', 'manager_invites'].includes(moduleKey) && values.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      setMessage('Enter a valid email address.');
      setMessageTone('error');
      return;
    }

    setSaving(true);
    setMessage('');
    try {
      const propertyId = membership.property_id;
      let result;
      switch (moduleKey) {
        case 'rooms':
          result = await supabase.rpc('create_room_with_beds', {
            target_property_id: propertyId,
            target_room_number: values.room_number.trim(),
            target_floor: values.floor.trim() ? Number(values.floor) : null,
            target_room_type: values.room_type,
            target_monthly_rent: Number(values.monthly_rent)
          });
          break;
        case 'tenants':
          result = await supabase.rpc('create_tenant_with_invite', {
            target_property_id: propertyId,
            tenant_name: values.full_name.trim(),
            tenant_phone: values.phone.trim(),
            tenant_email: values.email.trim() || null,
            target_bed_id: values.bed_id || null,
            target_monthly_rent: Number(values.monthly_rent || 0),
            target_deposit: Number(values.deposit_amount || 0)
          });
          break;
        case 'bookings':
          result = await supabase.rpc('create_booking', {
            target_property_id: propertyId,
            target_guest_name: values.guest_name.trim(),
            target_guest_phone: values.guest_phone.trim(),
            target_expected_move_in: values.expected_move_in.trim() || null,
            target_bed_id: values.bed_id || null,
            target_advance_amount: Number(values.advance_amount || 0)
          });
          break;
        case 'rent':
          result = await supabase.from('rent_charges').insert({
            property_id: propertyId,
            tenant_id: values.tenant_id,
            period_start: values.period_start.trim(),
            due_date: values.due_date.trim(),
            amount: Number(values.amount),
            description: values.description.trim() || 'Monthly rent',
            created_by: user.id
          });
          break;
        case 'expenses':
          result = await supabase.from('expenses').insert({
            property_id: propertyId,
            category: values.category,
            description: values.description.trim(),
            amount: Number(values.amount),
            paid_at: values.paid_at.trim() || today(),
            payment_method: values.payment_method || 'other',
            reference: values.reference.trim() || null,
            created_by: user.id
          });
          break;
        case 'maintenance':
          result = await supabase.from('maintenance_requests').insert({
            property_id: propertyId,
            tenant_id: isTenant ? tenant.id : values.tenant_id || null,
            room_id: isTenant ? null : values.room_id || null,
            title: values.title.trim(),
            description: values.description.trim(),
            category: values.category || 'general',
            priority: values.priority || 'normal',
            created_by: user.id
          });
          break;
        case 'meals':
          result = await supabase.from('meal_plans').insert({
            property_id: propertyId,
            service_date: values.service_date.trim(),
            meal: values.meal,
            menu: values.menu.trim(),
            price: Number(values.price || 0),
            created_by: user.id
          });
          break;
        case 'visitors':
          result = await supabase.from('visitors').insert({
            property_id: propertyId,
            tenant_id: tenant.id,
            visitor_name: values.visitor_name.trim(),
            visitor_phone: values.visitor_phone.trim() || null,
            purpose: values.purpose.trim(),
            expected_at: values.expected_at.trim().replace(' ', 'T'),
            status: 'expected'
          });
          break;
        case 'inventory':
          result = await supabase.from('inventory_items').insert({
            property_id: propertyId,
            name: values.name.trim(),
            category: values.category.trim() || 'general',
            quantity: Number(values.quantity || 0),
            unit: values.unit.trim() || 'items',
            reorder_level: Number(values.reorder_level || 0),
            unit_cost: Number(values.unit_cost || 0)
          });
          break;
        case 'tasks':
          result = await supabase.from('operations_tasks').insert({
            property_id: propertyId,
            category: values.category,
            title: values.title.trim(),
            details: values.details.trim(),
            due_at: values.due_at.trim() ? `${values.due_at.trim()}T23:59:00` : null,
            created_by: user.id
          });
          break;
        case 'notices':
          result = await supabase.from('property_notices').insert({
            property_id: propertyId,
            title: values.title.trim(),
            body: values.body.trim(),
            audience: values.audience || 'all',
            created_by: user.id
          });
          break;
        case 'manager_invites':
          result = await supabase.rpc('create_invite', {
            target_property_id: propertyId,
            target_role: 'manager',
            target_email: values.email.trim() || null,
            target_tenant_id: null
          });
          break;
        default:
          throw new Error('This section does not support creating records.');
      }
      if (result.error) throw result.error;

      let success = 'Saved to the property account.';
      if (moduleKey === 'tenants' || moduleKey === 'manager_invites') {
        const invitationCode = moduleKey === 'tenants'
          ? result.data?.[0]?.invitation_code
          : result.data;
        if (!invitationCode) throw new Error('The record was created, but the invitation code was not returned. Refresh before retrying.');
        success = `Saved. Share this one-time invitation code with the resident: ${invitationCode}`;
      }
      setMessage(success);
      setMessageTone('success');
      setValues(defaultFormValues(moduleKey));
      setShowForm(false);
      setRequest((value) => value + 1);
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : 'Unable to save. Check the connection and try again.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function recordOrSubmitPayment(charge) {
    const amount = Number(paymentValues.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMessage('Enter a payment amount greater than zero.');
      setMessageTone('error');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      let result;
      if (isTenant) {
        result = await supabase.from('payments').insert({
          property_id: membership.property_id,
          tenant_id: tenant.id,
          rent_charge_id: charge.id,
          amount,
          method: paymentValues.method,
          status: 'submitted',
          reference: paymentValues.reference.trim() || null
        });
      } else {
        result = await supabase.rpc('record_rent_payment', {
          target_charge_id: charge.id,
          payment_amount: amount,
          payment_method: paymentValues.method,
          payment_reference: paymentValues.reference.trim() || null,
          payment_note: null
        });
      }
      if (result.error) throw result.error;
      setPaymentTarget(null);
      setPaymentValues({ amount: '', method: 'cash', reference: '' });
      setMessage(isTenant
        ? 'Payment notice submitted for staff review. This does not transfer money.'
        : 'Payment recorded.');
      setMessageTone('success');
      setRequest((value) => value + 1);
    } catch (paymentError) {
      setMessage(paymentError instanceof Error ? paymentError.message : 'Unable to save the payment.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function reviewPayment(payment, approve) {
    setSaving(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('review_rent_payment', {
        target_payment_id: payment.id,
        approve_payment: approve,
        review_note: null
      });
      if (error) throw error;
      setMessage(approve ? 'Payment confirmed and applied to rent.' : 'Payment submission rejected.');
      setMessageTone(approve ? 'success' : 'warning');
      setRequest((value) => value + 1);
    } catch (reviewError) {
      setMessage(reviewError instanceof Error ? reviewError.message : 'Unable to review this payment.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(table, id, patch, successText) {
    setSaving(true);
    setMessage('');
    try {
      const { error } = await supabase.from(table).update(patch).eq('id', id).eq('property_id', membership.property_id);
      if (error) throw error;
      setMessage(successText);
      setMessageTone('success');
      setRequest((value) => value + 1);
    } catch (updateError) {
      setMessage(updateError instanceof Error ? updateError.message : 'Unable to update this record.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function changeBookingStatus(booking, status) {
    setSaving(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('set_booking_status', {
        target_booking_id: booking.id,
        target_status: status
      });
      if (error) throw error;
      setMessage(status === 'confirmed' ? 'Booking confirmed and bed reserved.' : 'Booking cancelled and bed released.');
      setMessageTone('success');
      setRequest((value) => value + 1);
    } catch (bookingError) {
      setMessage(bookingError instanceof Error ? bookingError.message : 'Unable to update the booking.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function completeMoveIn() {
    if (!moveInBooking) return;
    const monthlyRent = Number(moveInValues.monthly_rent);
    const deposit = Number(moveInValues.deposit || 0);
    const email = moveInValues.email.trim();
    if (!moveInValues.monthly_rent.trim() || !Number.isFinite(monthlyRent) || monthlyRent < 0) {
      setMessage('Enter a valid monthly rent of zero or more.');
      setMessageTone('error');
      return;
    }
    if (!Number.isFinite(deposit) || deposit < 0) {
      setMessage('Enter a valid deposit of zero or more.');
      setMessageTone('error');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage('Enter a valid tenant email address.');
      setMessageTone('error');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('move_in_booking', {
        target_booking_id: moveInBooking.id,
        tenant_email: email || null,
        target_monthly_rent: monthlyRent,
        target_deposit: deposit
      });
      if (error) throw error;
      const invitationCode = data?.[0]?.invitation_code;
      if (!invitationCode) throw new Error('Move-in completed, but no tenant invitation code was returned. Refresh the records before retrying.');
      setMessage(`Move-in completed. Share this one-time tenant code: ${invitationCode}`);
      setMessageTone('success');
      setMoveInBooking(null);
      setMoveInValues({ email: '', monthly_rent: '', deposit: '' });
      setRequest((value) => value + 1);
    } catch (moveError) {
      setMessage(moveError instanceof Error ? moveError.message : 'Unable to complete move-in.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function setMealAttendance(plan) {
    const current = attendance[plan.id] ?? true;
    const next = !current;
    setSaving(true);
    setMessage('');
    try {
      const { error } = await supabase.from('meal_attendance').upsert({
        meal_plan_id: plan.id,
        tenant_id: tenant.id,
        attending: next,
        updated_at: new Date().toISOString()
      }, { onConflict: 'meal_plan_id,tenant_id' });
      if (error) throw error;
      setAttendance((currentAttendance) => ({ ...currentAttendance, [plan.id]: next }));
      setMessage(next ? 'Meal attendance updated: attending.' : 'Meal attendance updated: skipped.');
      setMessageTone('success');
    } catch (attendanceError) {
      setMessage(attendanceError instanceof Error ? attendanceError.message : 'Unable to update meal attendance.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  async function updateVisitor(visitor, status) {
    if (isTenant) {
      await updateStatus('visitors', visitor.id, { status }, status === 'cancelled' ? 'Visitor pass cancelled.' : 'Visitor pass updated.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const patch = status === 'checked_in'
        ? { status, checked_in_at: new Date().toISOString() }
        : { status, checked_out_at: new Date().toISOString() };
      const { error } = await supabase.from('visitors').update(patch).eq('id', visitor.id).eq('property_id', membership.property_id);
      if (error) throw error;
      setMessage(status === 'checked_in' ? 'Visitor check-in recorded.' : 'Visitor check-out recorded.');
      setMessageTone('success');
      setRequest((value) => value + 1);
    } catch (visitorError) {
      setMessage(visitorError instanceof Error ? visitorError.message : 'Unable to update visitor status.');
      setMessageTone('error');
    } finally {
      setSaving(false);
    }
  }

  const fields = getFeatureFields(moduleKey, lookups, membership.role);
  if (!feature) return <ScrollView contentContainerStyle={styles.page}><Text style={styles.title}>Section unavailable</Text></ScrollView>;

  if (feature.settings) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Card>
          <Text style={styles.cardTitle}>{membership.property.name}</Text>
          <Text style={styles.cardBody}>{[membership.property.address, membership.property.city].filter(Boolean).join(', ') || 'No address set'}</Text>
        </Card>
        <Card>
          <Text style={styles.cardTitle}>Account</Text>
          <Text style={styles.cardBody}>{user.email || user.phone || user.id}</Text>
          <Text style={styles.tag}>{membership.role}</Text>
        </Card>
        {membership.role === 'owner' && <Button title="Invite a manager" onPress={() => onOpen('manager_invites')} secondary />}
        <Button title="Sign out" onPress={onSignOut} danger />
      </ScrollView>
    );
  }

  if (feature.integrations) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Card style={styles.integrationCard}>
          <Text style={styles.cardTitle}>Payment gateway</Text>
          <Text style={styles.cardBody}>No gateway is configured. Staff can record cash, UPI, or bank-transfer payments; residents can submit payment notices for review. No money is transferred in this app.</Text>
          <Text style={styles.tag}>Not connected</Text>
        </Card>
        <Card style={styles.integrationCard}>
          <Text style={styles.cardTitle}>WhatsApp, SMS & email</Text>
          <Text style={styles.cardBody}>Messages and reminders are not sent automatically. Share invitation codes or contact details manually until a provider is configured.</Text>
          <Text style={styles.tag}>Not connected</Text>
        </Card>
        <Card style={styles.integrationCard}>
          <Text style={styles.cardTitle}>AI advice and predictions</Text>
          <Text style={styles.cardBody}>AI features are disabled until a server-side provider is configured. Provider secrets must never be embedded in the mobile app.</Text>
          <Text style={styles.tag}>Not connected</Text>
        </Card>
        <Card style={styles.integrationCard}>
          <Text style={styles.cardTitle}>Digital signature & document storage</Text>
          <Text style={styles.cardBody}>Legal e-signatures and private document uploads require a configured signing or storage service. No upload or signature is claimed as complete here.</Text>
          <Text style={styles.tag}>Not connected</Text>
        </Card>
      </ScrollView>
    );
  }

  if (feature.report) {
    return <ReportScreen propertyId={membership.property_id} />;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.primary} />}
      keyboardShouldPersistTaps="handled"
    >
      {moduleKey === 'rent' && (
        <Button title="Open payment history" onPress={() => onOpen('payments')} secondary compact />
      )}
      {((!isTenant && feature.staff) || (isTenant && ['maintenance', 'visitors'].includes(moduleKey)) || (moduleKey === 'manager_invites' && membership.role === 'owner')) && (
        <Button
          title={showForm ? 'Close form' : moduleKey === 'manager_invites' ? 'Create invitation' : `Add ${feature.title.toLowerCase()}`}
          onPress={() => { setShowForm((value) => !value); setMessage(''); }}
          compact
        />
      )}
      {moduleKey === 'manager_invites' && (
        <Card>
          <Text style={styles.cardBody}>Only the property owner can invite a manager. The code is single-use, expires after seven days, and must be shared manually.</Text>
        </Card>
      )}
      {showForm && (
        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>{feature.title}</Text>
          {fields.map((field) => (
            <Field
              key={field.key}
              label={field.label}
              value={values[field.key] || ''}
              onChangeText={(value) => setField(field.key, value)}
              placeholder={field.placeholder}
              keyboardType={field.keyboardType}
              autoCapitalize={field.keyboardType === 'email-address' ? 'none' : undefined}
              autoCorrect={field.keyboardType === 'email-address' ? false : undefined}
              multiline={field.multiline}
              options={field.options}
              required={field.required}
            />
          ))}
          <Notice message={message} tone={messageTone} />
          <Button title={saving ? 'Saving…' : 'Save'} onPress={saveRecord} disabled={saving} />
        </Card>
      )}
      {!!message && !showForm && <Notice message={message} tone={messageTone} />}
      {moduleKey === 'rent' && rows.length === 0 && !loading && !isTenant && (
        <Card>
          <Text style={styles.cardTitle}>No rent charges yet</Text>
          <Text style={styles.cardBody}>Create a charge for a resident and period. Payments are recorded separately and reduce the outstanding balance.</Text>
        </Card>
      )}
      {feature.action ? null : loading ? <Loading /> : rows.length ? (
        rows.map((row) => (
          <FeatureRow
            key={row.id}
            moduleKey={moduleKey}
            row={row}
            isTenant={isTenant}
            attendance={attendance}
            saving={saving}
            paymentTarget={paymentTarget}
            paymentValues={paymentValues}
            setPaymentTarget={setPaymentTarget}
            setPaymentValues={setPaymentValues}
            onPayment={recordOrSubmitPayment}
            onReviewPayment={reviewPayment}
            onBookingStatus={changeBookingStatus}
            onMoveIn={setMoveInBooking}
            onMealAttendance={setMealAttendance}
            onVisitorStatus={updateVisitor}
            onUpdateStatus={updateStatus}
          />
        ))
      ) : (
        <EmptyState moduleKey={moduleKey} />
      )}
      {moveInBooking && (
        <Card style={styles.formCard}>
          <Text style={styles.sectionTitle}>Complete move-in · {moveInBooking.guest_name}</Text>
          <Field label="Tenant email (optional)" value={moveInValues.email} onChangeText={(value) => setMoveInValues((current) => ({ ...current, email: value }))} keyboardType="email-address" />
          <Field label="Monthly rent (₹)" value={moveInValues.monthly_rent} onChangeText={(value) => setMoveInValues((current) => ({ ...current, monthly_rent: value }))} keyboardType="decimal-pad" required />
          <Field label="Deposit (₹)" value={moveInValues.deposit} onChangeText={(value) => setMoveInValues((current) => ({ ...current, deposit: value }))} keyboardType="decimal-pad" />
          <Button title={saving ? 'Saving…' : 'Move in and create tenant account invite'} onPress={completeMoveIn} disabled={saving} />
          <Button title="Cancel" onPress={() => setMoveInBooking(null)} secondary />
        </Card>
      )}
      {moduleKey === 'manager_invites' && !loading && (
        <Card>
          <Text style={styles.cardBody}>After creating a code, copy it from the confirmation message and share it with the invited manager.</Text>
        </Card>
      )}
    </ScrollView>
  );
}

function FeatureRow({
  moduleKey, row, isTenant, attendance, saving, paymentTarget, paymentValues,
  setPaymentTarget, setPaymentValues, onPayment, onReviewPayment,
  onBookingStatus, onMoveIn, onMealAttendance, onVisitorStatus, onUpdateStatus
}) {
  const actions = [];
  let title = '';
  let subtitle = '';
  let badge = '';
  switch (moduleKey) {
    case 'rooms': {
      const beds = row.beds || [];
      const counts = beds.reduce((result, bed) => {
        result[bed.status] = (result[bed.status] || 0) + 1;
        return result;
      }, {});
      title = `Room ${row.room_number}`;
      subtitle = `${row.room_type} · ${money(row.monthly_rent)} / month · ${beds.length} beds`;
      badge = `${counts.occupied || 0}/${beds.length} occupied`;
      break;
    }
    case 'tenants':
      title = row.full_name;
      subtitle = `${row.phone}${row.email ? ` · ${row.email}` : ''}`;
      badge = row.move_out_date ? 'Moved out' : row.bed_id ? `Rent ${money(row.monthly_rent)}` : 'No bed assigned';
      break;
    case 'bookings':
      title = row.guest_name;
      subtitle = `${row.guest_phone} · Move-in ${displayDate(row.expected_move_in)} · Advance ${money(row.advance_amount)}`;
      badge = row.status;
      if (row.status === 'pending') {
        actions.push(<Button key="confirm" title="Confirm" compact onPress={() => onBookingStatus(row, 'confirmed')} disabled={saving} />);
        actions.push(<Button key="cancel" title="Cancel" secondary compact onPress={() => Alert.alert('Cancel booking?', 'This booking will be cancelled.', [{ text: 'Keep', style: 'cancel' }, { text: 'Cancel booking', style: 'destructive', onPress: () => onBookingStatus(row, 'cancelled') }])} disabled={saving} />);
      }
      if (row.status === 'confirmed') {
        actions.push(<Button key="movein" title="Move in" compact onPress={() => onMoveIn(row)} disabled={saving} />);
        actions.push(<Button key="cancel" title="Cancel" secondary compact onPress={() => onBookingStatus(row, 'cancelled')} disabled={saving} />);
      }
      break;
    case 'rent': {
      const outstanding = Math.max(0, Number(row.amount) - Number(row.amount_paid));
      title = relationName(row, 'tenants', 'full_name') || 'Rent charge';
      subtitle = `${row.description} · Due ${displayDate(row.due_date)} · ${money(row.amount_paid)} paid of ${money(row.amount)}`;
      badge = outstanding <= 0 ? 'Paid' : `${money(outstanding)} due`;
      if (outstanding > 0) {
        actions.push(<Button key="payment" title={isTenant ? 'Report payment' : 'Record payment'} compact onPress={() => setPaymentTarget(paymentTarget?.id === row.id ? null : row)} />);
      }
      break;
    }
    case 'payments':
      title = `${money(row.amount)} · ${row.method}`;
      subtitle = `${relationName(row, 'tenants', 'full_name') || (isTenant ? 'Your payment' : 'Resident payment')} · ${displayDate(row.paid_at)}${row.reference ? ` · Ref ${row.reference}` : ''}`;
      badge = row.status;
      if (!isTenant && row.status === 'submitted') {
        actions.push(<Button key="approve" title="Confirm" compact onPress={() => onReviewPayment(row, true)} disabled={saving} />);
        actions.push(<Button key="reject" title="Reject" secondary compact onPress={() => Alert.alert('Reject payment?', 'This will not change the rent balance.', [{ text: 'Keep', style: 'cancel' }, { text: 'Reject', style: 'destructive', onPress: () => onReviewPayment(row, false) }])} disabled={saving} />);
      }
      break;
    case 'expenses':
      title = row.description;
      subtitle = `${row.category} · ${displayDate(row.paid_at)}${row.reference ? ` · ${row.reference}` : ''}`;
      badge = money(row.amount);
      break;
    case 'maintenance':
      title = row.title;
      subtitle = `${row.category} · ${relationName(row, 'tenants', 'full_name') || (isTenant ? 'Your request' : 'Staff request')} · ${displayDate(row.created_at)}`;
      badge = row.priority ? `${row.priority} · ${row.status}` : row.status;
      if (!isTenant && !['resolved', 'closed'].includes(row.status)) {
        const nextStatus = row.status === 'open' ? 'in_progress' : 'resolved';
        actions.push(<Button key="status" title={nextStatus === 'resolved' ? 'Resolve' : 'Start work'} compact onPress={() => onUpdateStatus('maintenance_requests', row.id, { status: nextStatus, updated_at: new Date().toISOString() }, `Request marked ${nextStatus}.`)} disabled={saving} />);
      }
      break;
    case 'meals':
      title = `${row.meal} · ${displayDate(row.service_date)}`;
      subtitle = `${row.menu}${Number(row.price) ? ` · ${money(row.price)}` : ''}`;
      badge = isTenant ? ((attendance[row.id] ?? true) ? 'Attending' : 'Skipped') : 'Menu';
      if (isTenant) {
        actions.push(<Button key="attendance" title={(attendance[row.id] ?? true) ? 'Skip meal' : 'Attend'} secondary compact onPress={() => onMealAttendance(row)} disabled={saving} />);
      }
      break;
    case 'visitors':
      title = row.visitor_name;
      subtitle = `${row.purpose || 'Visitor'} · Expected ${displayDate(row.expected_at)}${row.visitor_phone ? ` · ${row.visitor_phone}` : ''}`;
      badge = row.status;
      if (isTenant && row.status === 'expected') {
        actions.push(<Button key="cancel" title="Cancel pass" secondary compact onPress={() => onVisitorStatus(row, 'cancelled')} disabled={saving} />);
      }
      if (!isTenant && row.status === 'expected') {
        actions.push(<Button key="checkin" title="Check in" compact onPress={() => onVisitorStatus(row, 'checked_in')} disabled={saving} />);
      }
      if (!isTenant && row.status === 'checked_in') {
        actions.push(<Button key="checkout" title="Check out" compact onPress={() => onVisitorStatus(row, 'checked_out')} disabled={saving} />);
      }
      break;
    case 'inventory':
      title = row.name;
      subtitle = `${row.category} · ${row.quantity} ${row.unit} · Reorder at ${row.reorder_level}`;
      badge = Number(row.quantity) <= Number(row.reorder_level) ? 'Reorder' : money(row.unit_cost);
      break;
    case 'tasks':
      title = row.title;
      subtitle = `${row.category} · ${row.details || 'No details'}${row.due_at ? ` · Due ${displayDate(row.due_at)}` : ''}`;
      badge = row.status;
      if (row.status !== 'done' && row.status !== 'cancelled') {
        actions.push(<Button key="done" title="Mark done" compact onPress={() => onUpdateStatus('operations_tasks', row.id, { status: 'done', updated_at: new Date().toISOString() }, 'Task marked complete.')} disabled={saving} />);
      }
      break;
    case 'notices':
      title = row.title;
      subtitle = `${row.body} · ${displayDate(row.created_at)}`;
      badge = row.audience;
      break;
    default:
      title = 'Property record';
      subtitle = '';
  }

  return (
    <Card>
      <View style={styles.rowHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        {!!badge && <Text style={styles.tag}>{badge}</Text>}
      </View>
      {!!subtitle && <Text style={styles.cardBody}>{subtitle}</Text>}
      {moduleKey === 'rent' && paymentTarget?.id === row.id && (
        <View style={styles.inlineForm}>
          <Field label={isTenant ? 'Amount you paid (₹)' : 'Amount received (₹)'} value={paymentValues.amount} onChangeText={(value) => setPaymentValues((current) => ({ ...current, amount: value }))} keyboardType="decimal-pad" required />
          <Field label="Method" value={paymentValues.method} onChangeText={(value) => setPaymentValues((current) => ({ ...current, method: value }))} options={[{ label: 'Cash', value: 'cash' }, { label: 'UPI', value: 'upi' }, { label: 'Bank transfer', value: 'bank_transfer' }, { label: 'Other', value: 'other' }]} />
          <Field label="Reference (optional)" value={paymentValues.reference} onChangeText={(value) => setPaymentValues((current) => ({ ...current, reference: value }))} />
          <Button title={saving ? 'Saving…' : isTenant ? 'Submit for staff review' : 'Save payment'} onPress={() => onPayment(row)} disabled={saving} />
        </View>
      )}
      {actions.length > 0 && <View style={styles.actionRow}>{actions}</View>}
    </Card>
  );
}

function EmptyState({ moduleKey }) {
  const copy = {
    rooms: 'No rooms yet. Add rooms to see beds and occupancy.',
    tenants: 'No resident records yet. Add a resident to create a one-time invite.',
    bookings: 'No bookings yet.',
    rent: 'No rent charges are available.',
    payments: 'No payment records yet.',
    expenses: 'No expenses recorded yet.',
    maintenance: 'No maintenance requests yet.',
    meals: 'No meal menus have been published.',
    visitors: 'No visitor passes or entries yet.',
    inventory: 'No inventory items yet.',
    tasks: 'No tasks or checklists yet.',
    notices: 'No notices have been posted.'
  };
  return <Card style={styles.emptyCard}><Text style={styles.cardTitle}>Nothing here yet</Text><Text style={styles.cardBody}>{copy[moduleKey] || 'Records will appear here when available.'}</Text></Card>;
}

function ReportScreen({ propertyId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState(0);
  const refresh = () => setRequest((value) => value + 1);

  async function shareReport() {
    if (!data) return;
    const csv = [
      ['Metric', 'Value'],
      ['Rooms', data.rooms],
      ['Active residents', data.residents],
      ['Occupied beds', `${data.occupied}/${data.totalBeds}`],
      ['Collected rent (INR)', data.collected],
      ['Outstanding rent (INR)', data.outstanding],
      ['Expenses recorded (INR)', data.expenses],
      ['Open maintenance', data.openRequests]
    ].map((row) => row.join(',')).join('\n');
    try {
      await Share.share({ title: 'PG Manager property report', message: csv });
    } catch (shareError) {
      setError(shareError instanceof Error ? shareError.message : 'Unable to share this report.');
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [rooms, tenants, charges, expenses, requests] = await Promise.all([
          supabase.from('rooms').select('id, beds(status)').eq('property_id', propertyId),
          supabase.from('tenants').select('id').eq('property_id', propertyId).is('move_out_date', null),
          supabase.from('rent_charges').select('amount, amount_paid').eq('property_id', propertyId),
          supabase.from('expenses').select('amount').eq('property_id', propertyId),
          supabase.from('maintenance_requests').select('id, status').eq('property_id', propertyId)
        ]);
        const issue = [rooms.error, tenants.error, charges.error, expenses.error, requests.error].find(Boolean);
        if (issue) throw issue;
        const allBeds = (rooms.data || []).flatMap((room) => room.beds || []);
        const report = {
          rooms: (rooms.data || []).length,
          residents: (tenants.data || []).length,
          occupied: allBeds.filter((bed) => bed.status === 'occupied').length,
          totalBeds: allBeds.length,
          collected: (charges.data || []).reduce((sum, charge) => sum + Number(charge.amount_paid || 0), 0),
          outstanding: (charges.data || []).reduce((sum, charge) => sum + Number(charge.amount || 0) - Number(charge.amount_paid || 0), 0),
          expenses: (expenses.data || []).reduce((sum, expense) => sum + Number(expense.amount || 0), 0),
          openRequests: (requests.data || []).filter((item) => !['resolved', 'closed'].includes(item.status)).length
        };
        if (active) setData(report);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to build reports.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [propertyId, request]);

  return (
    <ScrollView contentContainerStyle={styles.page} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.primary} />}>
      <Text style={styles.subtitle}>Live summary calculated from property records; no forecast or AI estimate is presented as fact.</Text>
      {error ? <Notice message={error} /> : null}
      {loading ? <Loading /> : data ? (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="Occupancy" value={`${data.occupied}/${data.totalBeds}`} />
            <StatCard label="Active residents" value={data.residents} />
            <StatCard label="Collected rent" value={money(data.collected)} tone="info" />
            <StatCard label="Outstanding" value={money(data.outstanding)} tone="warning" />
            <StatCard label="Expenses recorded" value={money(data.expenses)} />
            <StatCard label="Open maintenance" value={data.openRequests} tone="warning" />
            <StatCard label="Rooms" value={data.rooms} />
          </View>
          <Button title="Share report as CSV" onPress={shareReport} secondary />
        </>
      ) : null}
    </ScrollView>
  );
}

function BottomNavigation({ role, active, onSelect }) {
  const tabs = role === 'tenant' ? TENANT_TABS : STAFF_TABS;
  return (
    <View style={styles.bottomNavigation}>
      {tabs.map((tab) => (
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: active === tab.key }}
          key={tab.key}
          onPress={() => onSelect(tab.key)}
          style={styles.navItem}
        >
          <Text style={[styles.navIcon, active === tab.key && styles.navSelected]}>{tab.icon}</Text>
          <Text style={[styles.navLabel, active === tab.key && styles.navSelected]}>{tab.title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function PropertyApp({ user, membership, tenant, memberships, onSwitchProperty, onSignOut }) {
  const [tab, setTab] = useState('home');
  const [moduleKey, setModuleKey] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const role = membership.role;
  const activeTitle = moduleKey ? MODULES[moduleKey]?.title || 'Property' : tab === 'home' ? membership.property.name : tab === 'more' ? 'More tools' : MODULES[tab]?.title || tab;

  function openModule(key) {
    setModuleKey(key);
    setTab(key);
  }

  function selectTab(key) {
    setModuleKey(null);
    setTab(key);
  }

  function switchProperty() {
    if (memberships.length < 2) return;
    Alert.alert('Choose a property', undefined, [
      ...memberships.map((entry) => ({
        text: `${entry.property.name} · ${entry.role}`,
        onPress: () => onSwitchProperty(entry.property_id)
      })),
      { text: 'Cancel', style: 'cancel' }
    ]);
  }

  const refresh = useCallback(() => {
    setRefreshing(true);
    setRefreshToken((value) => value + 1);
  }, []);
  const refreshComplete = useCallback(() => setRefreshing(false), []);

  const body = moduleKey ? (
    <FeatureScreen
      key={`${membership.property_id}:${moduleKey}`}
      moduleKey={moduleKey}
      membership={membership}
      user={user}
      tenant={tenant}
      onOpen={openModule}
      onSignOut={onSignOut}
    />
  ) : tab === 'home' ? (
    <Dashboard
      key={`${membership.property_id}:${refreshToken}`}
      user={user}
      membership={membership}
      tenant={tenant}
      onOpen={openModule}
      onRefresh={refresh}
      onRefreshComplete={refreshComplete}
      refreshing={refreshing}
    />
  ) : tab === 'more' ? (
    <MoreScreen role={role} onOpen={openModule} onSignOut={onSignOut} />
  ) : MODULES[tab] ? (
    <FeatureScreen
      key={`${membership.property_id}:${tab}`}
      moduleKey={tab}
      membership={membership}
      user={user}
      tenant={tenant}
      onOpen={openModule}
      onSignOut={onSignOut}
    />
  ) : (
    <Dashboard user={user} membership={membership} tenant={tenant} onOpen={openModule} onRefresh={refresh} onRefreshComplete={refreshComplete} refreshing={refreshing} />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <View style={styles.appFrame}>
        <View style={styles.appHeader}>
          {moduleKey ? (
            <Pressable accessibilityRole="button" onPress={() => selectTab(role === 'tenant' ? 'home' : 'more')} style={styles.backButton}>
              <Text style={styles.backText}>‹</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" onPress={switchProperty} style={styles.headerProperty}>
            <Text style={styles.eyebrow}>{moduleKey ? role.toUpperCase() : 'PG MANAGER'}</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>{activeTitle}</Text>
          </Pressable>
          {!moduleKey && memberships.length > 1 ? <Text style={styles.switchHint}>Switch</Text> : null}
        </View>
        <View style={styles.flex}>{body}</View>
        {!moduleKey && <BottomNavigation role={role} active={tab} onSelect={selectTab} />}
      </View>
    </SafeAreaView>
  );
}

export default function NativeApp() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passwordResetPending, setPasswordResetPending] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    async function handleAuthUrl(url) {
      try {
        const code = new URL(url).searchParams.get('code');
        if (!code) return;
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } catch (linkError) {
        if (active) setError(linkError instanceof Error ? linkError.message : 'Unable to verify the password reset link.');
      }
    }

    const urlListener = Linking.addEventListener('url', ({ url }) => {
      void handleAuthUrl(url);
    });
    Linking.getInitialURL().then((url) => {
      if (url) return handleAuthUrl(url);
      return undefined;
    }).catch((linkError) => {
      if (active) setError(linkError instanceof Error ? linkError.message : 'Unable to open the password reset link.');
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') setPasswordResetPending(true);
      setSession(nextSession);
      setError('');
      setLoading(false);
    });
    supabase.auth.getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        setSession(data?.session || null);
      })
      .catch((sessionError) => {
        if (active) setError(sessionError instanceof Error ? sessionError.message : 'Unable to restore your session.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      urlListener.remove();
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    setError('');
    try {
      const { error: authError } = await supabase.auth.signOut();
      if (authError) setError(authError.message);
      else setPasswordResetPending(false);
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out.');
    }
  }

  return (
    <SafeAreaProvider>
      {!isSupabaseConfigured ? (
        <SafeAreaView style={styles.safe}>
          <StatusBar style="dark" />
          <View style={styles.messagePage}>
            <Text style={styles.eyebrow}>CONFIGURATION REQUIRED</Text>
            <Text style={styles.title}>Connect the Supabase project</Text>
            <Text style={styles.subtitle}>Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in the local environment, then restart Expo.</Text>
          </View>
        </SafeAreaView>
      ) : loading ? (
        <SafeAreaView style={styles.safe}><StatusBar style="dark" /><Loading label="Restoring your account…" /></SafeAreaView>
      ) : session && passwordResetPending ? (
        <PasswordResetScreen onComplete={() => setPasswordResetPending(false)} />
      ) : session ? (
        <>
          {error ? <Notice message={error} /> : null}
          <MembershipGate user={session.user} onSignOut={signOut} />
        </>
      ) : (
        <>
          {error ? <Notice message={error} /> : null}
          <AuthScreen onPasswordResetPending={setPasswordResetPending} />
        </>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  appFrame: { flex: 1 },
  page: { padding: 18, paddingBottom: 28, gap: 14 },
  authPage: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14 },
  messagePage: { flex: 1, justifyContent: 'center', padding: 24, gap: 14 },
  brandMark: { width: 58, height: 58, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  eyebrow: { color: colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  eyebrowLight: { color: '#D5F0E6', fontSize: 11, fontWeight: '800', letterSpacing: 1.1 },
  title: { color: colors.text, fontSize: 27, lineHeight: 34, fontWeight: '800', letterSpacing: -0.5 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, lineHeight: 31, fontWeight: '800' },
  headerTitle: { color: colors.text, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  heroDetail: { color: '#E4F2ED', fontSize: 13, lineHeight: 19, marginTop: 4 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  sectionHeader: { gap: 3, marginTop: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
  formCard: { gap: 13 },
  heroCard: { backgroundColor: colors.primary, borderColor: colors.primary, padding: 20 },
  integrationCard: { borderLeftWidth: 4, borderLeftColor: colors.info },
  cardTitle: { color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '800', flexShrink: 1 },
  cardBody: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  mutedText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  caption: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  field: { gap: 6 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 13, color: colors.text, backgroundColor: colors.surface, fontSize: 15 },
  multilineInput: { minHeight: 88, textAlignVertical: 'top', paddingTop: 12 },
  optionRow: { gap: 8, paddingVertical: 2 },
  option: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.surface },
  optionSelected: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  optionText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  optionTextSelected: { color: colors.primary },
  button: { minHeight: 47, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.primary, paddingHorizontal: 15 },
  secondaryButton: { backgroundColor: colors.primarySoft },
  dangerButton: { backgroundColor: colors.dangerSoft },
  compactButton: { minHeight: 38, alignSelf: 'flex-start', borderRadius: 11, paddingHorizontal: 13 },
  buttonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  secondaryButtonText: { color: colors.primary },
  dangerButtonText: { color: colors.danger },
  compactButtonText: { fontSize: 13 },
  disabledButton: { opacity: 0.55 },
  pressedButton: { opacity: 0.8, transform: [{ scale: 0.99 }] },
  notice: { borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 19, overflow: 'hidden' },
  errorNotice: { color: colors.danger, backgroundColor: colors.dangerSoft },
  successNotice: { color: colors.success, backgroundColor: colors.successSoft },
  warningNotice: { color: colors.warning, backgroundColor: colors.warningSoft },
  link: { color: colors.primary, fontSize: 14, textAlign: 'center', fontWeight: '800', paddingVertical: 8 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statCard: { flexGrow: 1, flexBasis: '46%', minHeight: 86, justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 13, gap: 4 },
  statWarning: { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft },
  statInfo: { backgroundColor: colors.infoSoft, borderColor: colors.infoSoft },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  moduleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  moduleCard: { flexBasis: '47%', flexGrow: 1, minHeight: 112, justifyContent: 'space-between', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 14, gap: 7 },
  moduleTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  moduleArrow: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  pressedCard: { backgroundColor: colors.mutedSurface },
  rowHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  tag: { color: colors.primary, backgroundColor: colors.primarySoft, overflow: 'hidden', borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inlineForm: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 11 },
  emptyCard: { borderStyle: 'dashed', borderColor: colors.borderStrong },
  loading: { flex: 1, minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 10 },
  bottomNavigation: { minHeight: 64, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 6, paddingBottom: Platform.OS === 'android' ? 4 : 0 },
  navItem: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  navIcon: { color: colors.muted, fontSize: 20, lineHeight: 24, fontWeight: '700' },
  navLabel: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  navSelected: { color: colors.primary, fontWeight: '800' },
  appHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  headerProperty: { flex: 1, minWidth: 0, justifyContent: 'center', gap: 2, paddingVertical: 8 },
  backButton: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
  backText: { color: colors.primary, fontSize: 32, lineHeight: 36 },
  switchHint: { color: colors.primary, fontSize: 12, fontWeight: '700' }
});
