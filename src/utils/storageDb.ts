/**
 * قاعدة بيانات المتصفح المحلية (IndexedDB) مع ترحيل تلقائي من localStorage.
 * تحل مشكلة حد الـ 5 ميجابايت في localStorage وتضمن حفظ الفواتير والمرفقات بأمان
 * على الويب وسطح المكتب.
 */

const DB_NAME = 'alnour_accounting_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDB()) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function getDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = openDb().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

/**
 * طلب تثبيت التخزين الدائم من المتصفح (Persistent Storage)
 * حتى لا يقوم المتصفح بحذف بيانات الموقع تلقائياً عند امتلاء مساحة الجهاز.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      const already = await navigator.storage.persisted?.();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * قراءة مفتاح مع ترحيل تلقائي من localStorage إلى IndexedDB عند أول تشغيل.
 */
export async function loadPersistent<T>(key: string, fallback: T): Promise<T> {
  if (hasIndexedDB()) {
    try {
      const fromIdb = await idbGet<T>(key);
      if (fromIdb !== undefined) {
        return fromIdb;
      }
      // ترحيل البيانات الموجودة مسبقاً في localStorage
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(key);
        if (raw) {
          const parsed = JSON.parse(raw) as T;
          await idbSet(key, parsed);
          return parsed;
        }
      }
      return fallback;
    } catch {
      // fallback to localStorage below
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    }
  } catch {
    // ignore
  }
  return fallback;
}

/**
 * حفظ قيمة في IndexedDB (ومحاولة النسخ الاحتياطي في localStorage للبيانات الصغيرة فقط).
 */
export async function savePersistent(
  key: string,
  value: unknown,
  onError?: (err: unknown) => void
): Promise<boolean> {
  let savedToIdb = false;
  if (hasIndexedDB()) {
    try {
      await idbSet(key, value);
      savedToIdb = true;
    } catch (e) {
      console.warn('IndexedDB save failed:', key, e);
    }
  }

  // نحاول الحفظ في localStorage فقط إذا لم يتجاوز الحجم المعقول، أو كنسخة بديلة إذا فشل IndexedDB
  try {
    if (typeof localStorage !== 'undefined') {
      const serialized = JSON.stringify(value);
      if (!savedToIdb || serialized.length < 400_000) {
        localStorage.setItem(key, serialized);
        if (!savedToIdb) savedToIdb = true;
      }
    }
  } catch (e) {
    if (!savedToIdb) {
      console.error('تعذر حفظ البيانات في التخزين المحلي:', key, e);
      onError?.(e);
      return false;
    }
  }

  return savedToIdb;
}

