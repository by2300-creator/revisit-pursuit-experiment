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
let entry = readFileSync(join(consentDir, entryName), 'utf8');
const oldBundle = entry.match(/import\('\.\.\/\.\.\/assets\/(index-[\w-]+\.js)'\)/)[1];
let original = readFileSync(join(assets, oldBundle), 'utf8');
// The Pages archive is the versioned input to this release transformation.
const cameraStart = original.indexOf('function PursuitCalibration(');
const cameraEnd = original.indexOf('function Uzt(', cameraStart);
assert.ok(cameraStart >= 0 && cameraEnd > cameraStart);
original = original.slice(0,cameraStart) + readFileSync(new URL('./optional-camera.js',import.meta.url),'utf8') + original.slice(cameraEnd);
original = replaceOnce(original, 'Age in years (leave blank to skip)', 'Age in years');
original = replaceOnce(original, 'Enter a whole number from 1 to 120, or leave age blank.', 'Enter a whole number from 1 to 120.');
original = replaceOnce(original, '(r!=="tracked"||l.status==="recorded")&&E!==null', 'E!==null');
original = replaceOnce(original, 'if(r==="tracked"&&E&&l.status==="no_valid_samples")return y.jsx(TrackingInterrupted,{setAnswer:t});', '');
original = replaceOnce(original, 'Eye tracking produced no valid gaze samples for this trial. Recalibration is required before the next tracked trial.', 'Gaze could not be recorded. Continue with your dot selections.');
const consent = readFileSync(join(consentDir,'form.html'),'utf8');
const revisedConsent = replaceOnce(consent,', or contact Songwen Hu at hsw2001work@gmail.com','');
writeFileSync(join(consentDir,'form-2026-11-30.html'),revisedConsent);
writeFileSync(join(consentDir,'form.html'),revisedConsent);
entry = replaceOnce(entry,'./form.html','./form-2026-11-30.html');
entry = replaceOnce(entry,"version: '2026-11-24.1'","version: '2026-11-30.1'");
const configPath = join(site,'six-dot-motion','config.json');
const config = JSON.parse(readFileSync(configPath,'utf8'));
const flow = config.sequence.components;
assert.equal(flow.filter(step => step === 'trialControls').length,1);
flow.splice(flow.indexOf('trialControls'),1);
config.studyMetadata.version = '4.7.2';
config.studyMetadata.date = '2026-11-30';
config.components.cameraCalibration.response[0].prompt = 'Webcam calibration result or decision to continue without gaze recording';
const configFile = 'six-dot-motion/config-4.7.2.json';
writeFileSync(join(site,configFile),JSON.stringify(config,null,2));
writeFileSync(configPath,JSON.stringify(config,null,2));
const globalPath = join(site,'global.json');
writeFileSync(globalPath,replaceOnce(readFileSync(globalPath,'utf8'),'six-dot-motion/config-4.7.1.json',configFile));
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
