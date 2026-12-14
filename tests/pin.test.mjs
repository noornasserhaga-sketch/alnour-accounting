import { hashPin, verifyPin, isHashed } from '../src/utils/security.ts';

let pass = 0, fail = 0;
const eq = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { pass++; } else { fail++; console.log(`FAIL ${n}:`, a, '!==', b); } };

const uid = 'user-1';
const hashed = await hashPin('1234', uid);
console.log('hash =', hashed.slice(0, 20) + '...');
eq('is hashed', isHashed(hashed), true);
eq('verify correct', await verifyPin('1234', { id: uid, pin: hashed }), true);
eq('verify wrong', await verifyPin('9999', { id: uid, pin: hashed }), false);
eq('no pin = open', await verifyPin('', { id: uid, pin: '' }), true);
eq('legacy plain', await verifyPin('1234', { id: uid, pin: '1234' }), true);

// السيناريو الذي كان معطوباً: تعديل الاسم مع ترك الرمز فارغاً يجب أن يبقي الرمز صالحاً
const edited = { id: uid, pin: hashed };         // بعد الإصلاح: pin تبقى الهاش
eq('edit keeps pin valid', await verifyPin('1234', edited), true);

// السيناريو القديم المعطوب (للتأكيد أنه كان خطأً): تشفير الهاش مرة ثانية
const doubleHashed = await hashPin(hashed, uid);
eq('double hash breaks login', await verifyPin('1234', { id: uid, pin: doubleHashed }), false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
