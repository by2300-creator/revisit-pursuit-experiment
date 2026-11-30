import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

// Exercise the shipped browser SDK with an explicitly synthetic completed record.
const run = randomUUID();
const sdk = readFileSync(new URL('./submit.bundle.js', import.meta.url));
const html = `<script type="module">
try {
  const { submitCompletedStudy } = await import('/submit.js');
  window.pursuitConsent = {decision:'agreed', synthetic:true};
  window.pursuitAssignment = {synthetic:true};
  window.pursuitProlificId = 'DEPLOYMENT-TEST';
  const names = ['debrief','checkAfter10','checkAfter20',
    ...Array.from({length:5}, (_,i) => 'practiceTrial'+(i+1)),
    ...Array.from({length:30}, (_,i) => 'mainTrial'+(i+1))];
  const answers = Object.fromEntries(names.map(n => [n,{componentName:n,endTime:1,answer:{eyeTracking:{status:n === "mainTrial1" ? "recorded" : "skipped",samples:n === "mainTrial1" ? [{x:100,y:200}] : []}}}]));
  const metadata = await submitCompletedStudy({
    getCurrentParticipantDataSnapshot: () => ({participantId:'${run}', synthetic:true, answers}),
    getProvenance: () => { throw Error('Unexpected provenance read'); }
  });
  if (metadata.contentEncoding !== 'gzip' || metadata.contentType !== 'application/json' || !metadata.size) throw Error('Incorrect upload metadata');
  await fetch('/result', {method:'POST', body:'ok'});
} catch (e) {
  await fetch('/result', {method:'POST', body:String(e.code || e.name)});
}
</script>`;
let finish;
const result = new Promise(resolve => { finish = resolve; });
const server = createServer(async (req, res) => {
  if (req.url === '/result' && req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    res.end();
    finish(Buffer.concat(chunks).toString());
  } else if (req.url === '/submit.js') {
    res.writeHead(200, {'Content-Type':'application/javascript'}).end(sdk);
  } else {
    res.writeHead(200, {'Content-Type':'text/html'}).end(html);
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const chrome = spawn('google-chrome', ['--headless','--no-sandbox','--disable-gpu',
  '--user-data-dir=/tmp/pursuit-upload-' + run,
  'http://127.0.0.1:' + server.address().port + '/?pursuitRun=' + run], {stdio:'ignore'});
chrome.on('error', error => finish(error.message));
chrome.on('exit', () => finish('Browser exited'));
const timer = setTimeout(() => finish('Timed out waiting for Firebase'), 90000);
try {
  const status = await result;
  if (status !== 'ok') throw new Error('Synthetic submission failed: ' + status);
  console.log('Firebase confirmed synthetic submission ' + run + '.json');
} finally {
  clearTimeout(timer);
  chrome.kill();
  server.closeAllConnections();
  server.close();
}
