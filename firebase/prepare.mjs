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

entry = replaceOnce(entry, 'root.innerHTML = await response.text();',
  `root.innerHTML = await response.text();
  const notice = document.createElement('p');
  notice.textContent = 'Before you begin: Use a mouse or trackpad. You can complete the study without a webcam, or use one for optional eye tracking.';
  root.querySelector('main').prepend(notice);`);

// Retain the shuffled practice trials wherever possible. Replace only a duplicate
// trace condition when one of the three formal trace conditions is missing.
original = replaceOnce(original,'return i.slice(0,XP)}const Lae=',`const practice = i.slice(0, XP);
  for (const trace of VP) {
    if (practice.some(trial => trial.trace === trace)) continue;
    const duplicate = practice.findIndex(trial =>
      practice.filter(other => other.trace === trial.trace).length > 1);
    practice[duplicate] = i.find(trial => trial.trace === trace);
  }
  return practice;}const Lae=`);

original = replaceOnce(original,
  'if(U([]),G(""),o("dot_selection",{role:D,id:oe,previous:R,responseMs:Q.current===null?null:performance.now()-Q.current}),D==="prey"&&oe===R.chaserId){G("Chaser and prey must be different dots. Click another dot for the prey.");return}',
  `U([]); G("");
    const selectedRole = oe === R.chaserId ? "chaser" : oe === R.preyId ? "prey" : null;
    const responseMs = Q.current === null ? null : performance.now() - Q.current;
    if (selectedRole) {
      o("dot_deselection",{role:selectedRole,id:oe,previous:R,responseMs});
      I({...R,[selectedRole+"Id"]:null}); M(selectedRole); W(null);
      return;
    }
    o("dot_selection",{role:D,id:oe,previous:R,responseMs});`);

const configPath = join(site,'six-dot-motion','config.json');
const config = JSON.parse(readFileSync(configPath,'utf8'));
const flow = config.sequence.components;
assert.equal(flow.filter(step => step === 'trialControls').length,1);
flow.splice(flow.indexOf('trialControls'),1);
config.studyMetadata.version = '4.7.4';
config.studyMetadata.date = '2026-11-30';
config.components.cameraCalibration.response[0].prompt = 'Webcam calibration result or decision to continue without gaze recording';
const configFile = 'six-dot-motion/config-4.7.4.json';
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
