import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const run = randomUUID();
const sdk = readFileSync(new URL('./assignment.js', import.meta.url),'utf8')
  .replace('const number = await runTransaction', "let stage = 'opening transaction'; let number; try { number = await runTransaction")
  .replace('const saved = await tx.get', "stage = 'reading participant'; const saved = await tx.get")
  .replace('const current = await tx.get', "stage = 'reading counter'; const current = await tx.get")
  .replace('tx.set(counter', "stage = 'committing ID ' + next; tx.set(counter")
  .replace('if (!Number.isSafeInteger(number)', "} catch (err) { throw new Error(stage + ' - ' + err.message); } if (!Number.isSafeInteger(number)");
// Fixed QA identities make repeated checks reuse the same six reservations.
const html = `<script type="module">
try {
  const { reserveAssignment } = await import('/assignment.js');
  const ids = Array.from({length:6}, (_,i) => 'deployment-qa-pursuit-shared-link-v1-' + i);
  const first = await reserveAssignment(ids[0]);
  const results = [first, ...await Promise.all(ids.slice(1,3).map(reserveAssignment))];
  for (const id of ids.slice(3)) results.push(await reserveAssignment(id));
  const returns = await Promise.all(ids.map(reserveAssignment));
  if (new Set(results.map(row => row.number)).size !== 6 || new Set(results.map(row => row.tag)).size !== 6 ||
      returns.some((row,i) => row.number !== results[i].number || row.tag !== results[i].tag)) throw Error('Incorrect allocation');
  await fetch('/result', {method:'POST',body:'ok'});
} catch (error) {
  await fetch('/result', {method:'POST',body:String(error.code || error.message)});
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
  } else if (req.url === '/assignment.js') {
    res.writeHead(200, {'Content-Type':'application/javascript'}).end(sdk);
  } else {
    res.writeHead(200, {'Content-Type':'text/html'}).end(html);
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const chrome = spawn('google-chrome', ['--headless','--no-sandbox','--disable-gpu',
  '--user-data-dir=/tmp/pursuit-assignment-' + run,
  'http://127.0.0.1:' + server.address().port + '/?pursuitRun=' + run], {stdio:'ignore'});
chrome.on('error', error => finish(error.message));
chrome.on('exit', () => finish('Browser exited'));
const timer = setTimeout(() => finish('Timed out waiting for Firebase'), 90000);
try {
  const status = await result;
  if (status !== 'ok') throw new Error('Assignment test failed: ' + status);
  console.log('Six synthetic registrations and returning IDs verified.');
} finally {
  clearTimeout(timer);
  chrome.kill();
  server.closeAllConnections();
  server.close();
}
