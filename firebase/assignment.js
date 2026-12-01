import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth, signInAnonymously} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {doc, getDoc, getFirestore, runTransaction} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore-lite.js';

const app = initializeApp({"apiKey":"AIzaSyCtaDxkoc2u1Ga8_Mq3xsNN0VsCl5zKV88","authDomain":"pursuit-study.firebaseapp.com","projectId":"pursuit-study","storageBucket":"pursuit-study.firebasestorage.app","messagingSenderId":"34514657525","appId":"1:34514657525:web:d0abf122cd7ebe06bfe5bc"}, 'pursuit-assignment');
const db = getFirestore(app);
const auth = getAuth(app);
const first = 201;
const counter = doc(db, 'pursuitAllocation', 'counter');

async function reserveNumber(participant, key) {
  for (let attempt = 0; ; attempt++) {
    let proposed;
    try {
      return await runTransaction(db, async tx => {
        const saved = await tx.get(participant);
        if (saved.exists()) return saved.data().number;
        const current = await tx.get(counter);
        proposed = current.exists() ? current.data().number + 1 : first;
        tx.set(counter, {number:proposed});
        tx.set(doc(db, 'pursuitSlots', String(proposed)), {key});
        tx.set(participant, {number:proposed});
        return proposed;
      });
    } catch (error) {
      // Firestore can evaluate a competing commit against the newer counter before
      // reporting a version conflict. Retry only if that slot was actually taken.
      if (error.code !== 'permission-denied' || proposed === undefined || attempt >= 8) throw error;
      const current = await getDoc(counter);
      if (!current.exists() || current.data().number < proposed) throw error;
      await new Promise(resolve => setTimeout(resolve, 80 + Math.random() * 200));
    }
  }
}

export async function reserveAssignment(prolificId) {
  const id = prolificId.trim().toLowerCase();
  if (!id) throw new Error('Missing participant ID.');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('six-dot-motion/v1/' + id));
  const key = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,'0')).join('');
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  const participant = doc(db, 'pursuitAssignments', key);
  const number = await reserveNumber(participant, key);
  if (!Number.isSafeInteger(number) || number < first) throw new Error('Invalid stimulus assignment.');
  return {number, tag:'ABCDEF'[(number-first)%6], method:'automatic'};
}
