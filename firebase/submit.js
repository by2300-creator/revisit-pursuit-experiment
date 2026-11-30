import { initializeApp } from 'firebase/app';
import { initializeAuth, browserLocalPersistence, signInAnonymously } from 'firebase/auth';
import { getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { makeSubmission } from './submission.mjs';

const firebaseConfig = {"apiKey":"AIzaSyCtaDxkoc2u1Ga8_Mq3xsNN0VsCl5zKV88","authDomain":"pursuit-study.firebaseapp.com","projectId":"pursuit-study","storageBucket":"pursuit-study.firebasestorage.app","messagingSenderId":"34514657525","appId":"1:34514657525:web:d0abf122cd7ebe06bfe5bc"};

let services;
function getServices() {
  if (!services) {
    const app = initializeApp(firebaseConfig, 'pursuit-completed-sessions');
    services = { auth: initializeAuth(app, { persistence: browserLocalPersistence }), storage: getStorage(app) };
  }
  return services;
}

export async function submitCompletedStudy(engine) {
  const run = new URL(location.href).searchParams.get('pursuitRun');
  const submission = await makeSubmission(engine, run, window.pursuitConsent, window.pursuitAssignment, window.pursuitProlificId);
  const { auth, storage } = getServices();
  await auth.authStateReady();
  const user = auth.currentUser || (await signInAnonymously(auth)).user;
  const object = ref(storage, 'six-dot-motion/completed/' + user.uid + '/' + run + '.json');
  const payload = new Blob([JSON.stringify(submission)], { type: 'application/json' });
  await uploadBytesResumable(object, payload, { contentType: 'application/json', cacheControl: 'private, no-store' });
}
