import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const site = process.argv[2];
const assets = join(site, 'assets');
const consentDir = join(site, 'six-dot-motion/consent');
const fileHash = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
function replaceOnce(text, original, replacement) {
  assert.equal(text.split(original).length, 2, 'Release does not match the expected study build: ' + original);
  return text.replace(original, () => replacement);
}
const sdk = readFileSync(new URL('./submit.bundle.js', import.meta.url));
const sdkName = 'firebase-submit-' + fileHash(sdk) + '.js';
const entryName = 'entry-4.7.1.js';
const entry = readFileSync(join(consentDir, entryName), 'utf8');
const oldBundle = entry.match(/import\('\.\.\/\.\.\/assets\/(index-[\w-]+\.js)'\)/)[1];
const original = readFileSync(join(assets, oldBundle), 'utf8');
// Finalize is called only after pressing Finish. The existing end screen handles retries and the Prolific redirect.
const signature = 'async finalizeParticipant(){';
const hook = `async finalizeParticipant(){
    if (this.studyId === 'six-dot-motion' && window.pursuitAssignment) {
      try {
        await this.flushPendingParticipantData();
        const assetError = await this.waitForPendingAssetUploads();
        if (assetError) throw assetError;
        await submitCompletedStudy(this);
      } catch (error) {
        console.error('Firebase submission failed', error.code || error.message);
        return {status:'error', message:'Your study submission has not been confirmed. Keep this tab open and retry.'};
      }
    }
  `;
const updated = "import {submitCompletedStudy} from './" + sdkName + "';\n" + replaceOnce(original, signature, hook);
const bundleName = 'index-' + fileHash(updated) + '.js';
const newEntry = replaceOnce(entry, oldBundle, bundleName);
const newEntryName = 'entry-' + fileHash(newEntry) + '.js';
const index = readFileSync(join(site, 'index.html'), 'utf8');
writeFileSync(join(assets, sdkName), sdk);
writeFileSync(join(assets, bundleName), updated);
writeFileSync(join(consentDir, newEntryName), newEntry);
writeFileSync(join(site, 'index.html'), replaceOnce(index, entryName, newEntryName));
console.log('Prepared Firebase submission for', bundleName);
