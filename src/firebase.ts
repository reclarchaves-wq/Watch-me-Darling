import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  memoryLocalCache,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { RegisteredToyRecord, ToyProtocol } from './types.ts';

const app = initializeApp(firebaseConfig);

function createFirestoreDb() {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  if (typeof window === 'undefined') {
    return getFirestore(app, databaseId);
  }
  try {
    // Force HTTP long-polling in browsers to avoid 10s WebChannel streaming timeouts
    // caused by preview iframes, proxies, VPNs, or restrictive firewalls.
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
        localCache: memoryLocalCache(),
        ignoreUndefinedProperties: true,
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isOfflineFirestoreError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return typeof error === 'string' && /client is offline|could not reach cloud firestore/i.test(error);
  }
  const code = (error as { code?: unknown }).code;
  const message = error instanceof Error ? error.message : String((error as { message?: unknown }).message || '');
  return (
    code === 'unavailable' ||
    /client is offline|could not reach cloud firestore|failed to get document because the client is offline/i.test(
      message
    )
  );
}

export async function retryFirestoreConnection(): Promise<boolean> {
  try {
    await enableNetwork(db);
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    // Permission-denied proves the backend IS reachable and security rules responded.
    if (!isOfflineFirestoreError(error)) {
      return true;
    }
    return false;
  }
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      // Retry once after ensuring network is enabled before surfacing a configuration error.
      await new Promise((resolve) => window.setTimeout(resolve, 1500));
      const reachable = await retryFirestoreConnection();
      if (!reachable) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function isUserContactVerified(user: User | null): boolean {
  if (!user) return false;
  return Boolean(user.emailVerified || (user.phoneNumber && user.phoneNumber.length >= 7));
}

export interface VerifiedAccountProfile {
  uid: string;
  displayName: string;
  contactMethod: 'email' | 'mobile' | 'google';
  verified: boolean;
  ageVerified18Plus: boolean;
  email: string;
  phoneNumber: string;
}

export async function syncVerifiedUserProfile(params: {
  user: User;
  displayName: string;
  contactMethod: 'email' | 'mobile' | 'google';
  email: string;
  phoneNumber: string;
}): Promise<VerifiedAccountProfile> {
  const { user, displayName, contactMethod, email, phoneNumber } = params;
  const cleanName = displayName.trim().slice(0, 48) || 'Darling';
  const cleanEmail = email.trim().slice(0, 160);
  const cleanPhone = phoneNumber.trim().slice(0, 32);

  const userPath = `users/${user.uid}`;
  const contactPath = `users/${user.uid}/private/contact`;

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(doc(db, 'users', user.uid));
    existsAlready = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        displayName: cleanName,
        contactMethod,
        verified: true,
        ageVerified18Plus: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          displayName: cleanName,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      userPath
    );
  }

  try {
    await setDoc(doc(db, 'users', user.uid, 'private', 'contact'), {
      uid: user.uid,
      email: cleanEmail,
      phoneNumber: cleanPhone,
      verifiedMethod: contactMethod,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, contactPath);
  }

  return {
    uid: user.uid,
    displayName: cleanName,
    contactMethod,
    verified: true,
    ageVerified18Plus: true,
    email: cleanEmail,
    phoneNumber: cleanPhone,
  };
}

export async function loadVerifiedUserProfile(
  user: User
): Promise<VerifiedAccountProfile | null> {
  if (!isUserContactVerified(user)) return null;
  const userPath = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();

    let email = user.email || '';
    let phoneNumber = user.phoneNumber || '';
    try {
      const privateSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'contact'));
      if (privateSnap.exists()) {
        const pData = privateSnap.data();
        email = typeof pData.email === 'string' ? pData.email : email;
        phoneNumber = typeof pData.phoneNumber === 'string' ? pData.phoneNumber : phoneNumber;
      }
    } catch {
      // Fall back to auth token info if private contact not yet written
    }

    return {
      uid: user.uid,
      displayName: typeof data.displayName === 'string' ? data.displayName : 'Darling',
      contactMethod:
        data.contactMethod === 'mobile' || data.contactMethod === 'google'
          ? data.contactMethod
          : 'email',
      verified: Boolean(data.verified),
      ageVerified18Plus: Boolean(data.ageVerified18Plus),
      email,
      phoneNumber,
    };
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

const VALID_TOY_PROTOCOLS = new Set<ToyProtocol>([
  'lovespouse',
  'lovense',
  'wevibe',
  'uart-generic',
  'generic-ble',
  'remote-relay',
]);

function sanitizeToyId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return cleaned || `toy-${Date.now().toString(36)}`;
}

function normalizeProtocol(raw: unknown): ToyProtocol {
  return typeof raw === 'string' && VALID_TOY_PROTOCOLS.has(raw as ToyProtocol)
    ? (raw as ToyProtocol)
    : 'generic-ble';
}

function sanitizeEquipmentCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export async function listRegisteredToys(user: User): Promise<RegisteredToyRecord[] | null> {
  if (!isUserContactVerified(user)) return [];
  const toysPath = `users/${user.uid}/toys`;
  try {
    const q = query(
      collection(db, toysPath),
      where('uid', '==', user.uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: typeof data.id === 'string' ? data.id : d.id,
        uid: user.uid,
        name: typeof data.name === 'string' ? data.name : 'Bluetooth Toy',
        brand: typeof data.brand === 'string' ? data.brand : 'Generic App Toy',
        protocol: normalizeProtocol(data.protocol),
        serviceUuid: typeof data.serviceUuid === 'string' ? data.serviceUuid : '',
        characteristicUuid:
          typeof data.characteristicUuid === 'string' ? data.characteristicUuid : '',
        companionApp: typeof data.companionApp === 'string' ? data.companionApp : '',
        equipmentCode: sanitizeEquipmentCode(data.equipmentCode) || undefined,
        intensityCap:
          typeof data.intensityCap === 'number' && Number.isFinite(data.intensityCap)
            ? Math.max(1, Math.min(100, Math.round(data.intensityCap)))
            : 85,
        autoSyncVideo: Boolean(data.autoSyncVideo),
        remotePartnerAllowed: Boolean(data.remotePartnerAllowed),
        createdAt:
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? data.createdAt.toMillis()
            : undefined,
        updatedAt:
          data.updatedAt && typeof data.updatedAt.toMillis === 'function'
            ? data.updatedAt.toMillis()
            : undefined,
        onlineSynced: true,
      };
    });
  } catch (error) {
    if (isOfflineFirestoreError(error)) {
      return null;
    }
    handleFirestoreError(error, OperationType.LIST, toysPath);
  }
}

export async function registerToyOnline(
  user: User,
  input: Omit<RegisteredToyRecord, 'uid' | 'createdAt' | 'updatedAt' | 'onlineSynced'>
): Promise<RegisteredToyRecord> {
  if (!isUserContactVerified(user)) {
    throw new Error('Verify your email or mobile account to register toys online.');
  }
  const safeId = sanitizeToyId(input.id);
  const toyPath = `users/${user.uid}/toys/${safeId}`;
  const cleanName = input.name.trim().slice(0, 48) || 'Bluetooth Toy';
  const cleanBrand = input.brand.trim().slice(0, 40) || 'Generic App Toy';
  const cleanProtocol = normalizeProtocol(input.protocol);
  const cleanService = input.serviceUuid.trim().slice(0, 64);
  const cleanChar = input.characteristicUuid.trim().slice(0, 64);
  const cleanApp = input.companionApp.trim().slice(0, 48);
  const cleanCode = sanitizeEquipmentCode(input.equipmentCode);
  const cleanCap = Math.max(1, Math.min(100, Math.round(input.intensityCap || 85)));

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(doc(db, 'users', user.uid, 'toys', safeId));
    existsAlready = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, toyPath);
  }

  try {
    if (!existsAlready) {
      await setDoc(doc(db, 'users', user.uid, 'toys', safeId), {
        id: safeId,
        uid: user.uid,
        name: cleanName,
        brand: cleanBrand,
        protocol: cleanProtocol,
        serviceUuid: cleanService,
        characteristicUuid: cleanChar,
        companionApp: cleanApp,
        equipmentCode: cleanCode,
        intensityCap: cleanCap,
        autoSyncVideo: Boolean(input.autoSyncVideo),
        remotePartnerAllowed: Boolean(input.remotePartnerAllowed),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'users', user.uid, 'toys', safeId), {
        name: cleanName,
        brand: cleanBrand,
        protocol: cleanProtocol,
        serviceUuid: cleanService,
        characteristicUuid: cleanChar,
        companionApp: cleanApp,
        equipmentCode: cleanCode,
        intensityCap: cleanCap,
        autoSyncVideo: Boolean(input.autoSyncVideo),
        remotePartnerAllowed: Boolean(input.remotePartnerAllowed),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      toyPath
    );
  }

  return {
    id: safeId,
    uid: user.uid,
    name: cleanName,
    brand: cleanBrand,
    protocol: cleanProtocol,
    serviceUuid: cleanService,
    characteristicUuid: cleanChar,
    companionApp: cleanApp,
    equipmentCode: cleanCode || undefined,
    intensityCap: cleanCap,
    autoSyncVideo: Boolean(input.autoSyncVideo),
    remotePartnerAllowed: Boolean(input.remotePartnerAllowed),
    updatedAt: Date.now(),
    onlineSynced: true,
  };
}

export async function updateRegisteredToyOnline(
  user: User,
  toyId: string,
  patch: Partial<
    Pick<
      RegisteredToyRecord,
      'name' | 'brand' | 'protocol' | 'serviceUuid' | 'characteristicUuid' | 'companionApp' | 'equipmentCode' | 'intensityCap' | 'autoSyncVideo' | 'remotePartnerAllowed'
    >
  >
): Promise<void> {
  if (!isUserContactVerified(user)) return;
  const safeId = sanitizeToyId(toyId);
  const toyPath = `users/${user.uid}/toys/${safeId}`;
  const cleanUpdate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) cleanUpdate.name = patch.name.trim().slice(0, 48) || 'Bluetooth Toy';
  if (patch.brand !== undefined) cleanUpdate.brand = patch.brand.trim().slice(0, 40) || 'Generic App Toy';
  if (patch.protocol !== undefined) cleanUpdate.protocol = normalizeProtocol(patch.protocol);
  if (patch.serviceUuid !== undefined) cleanUpdate.serviceUuid = patch.serviceUuid.trim().slice(0, 64);
  if (patch.characteristicUuid !== undefined) {
    cleanUpdate.characteristicUuid = patch.characteristicUuid.trim().slice(0, 64);
  }
  if (patch.companionApp !== undefined) cleanUpdate.companionApp = patch.companionApp.trim().slice(0, 48);
  if (patch.equipmentCode !== undefined) cleanUpdate.equipmentCode = sanitizeEquipmentCode(patch.equipmentCode);
  if (patch.intensityCap !== undefined) {
    cleanUpdate.intensityCap = Math.max(1, Math.min(100, Math.round(patch.intensityCap)));
  }
  if (patch.autoSyncVideo !== undefined) cleanUpdate.autoSyncVideo = Boolean(patch.autoSyncVideo);
  if (patch.remotePartnerAllowed !== undefined) {
    cleanUpdate.remotePartnerAllowed = Boolean(patch.remotePartnerAllowed);
  }

  try {
    await updateDoc(doc(db, 'users', user.uid, 'toys', safeId), cleanUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, toyPath);
  }
}

export async function deleteRegisteredToyOnline(user: User, toyId: string): Promise<void> {
  if (!isUserContactVerified(user)) return;
  const safeId = sanitizeToyId(toyId);
  const toyPath = `users/${user.uid}/toys/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'toys', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, toyPath);
  }
}
