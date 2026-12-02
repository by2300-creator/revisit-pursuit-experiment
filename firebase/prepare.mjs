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
// Retain the archived camera calibration and add the participant's opt-out at its entry point.
const cameraStart = original.indexOf('function RequiredPursuitTrial(');
const cameraEnd = original.indexOf('function Uzt(', cameraStart);
assert.ok(cameraStart >= 0 && cameraEnd > cameraStart);
original = original.slice(0,cameraStart) + readFileSync(new URL('./required-trials.js',import.meta.url),'utf8') + original.slice(cameraEnd);
// A temporarily disconnected camera invalidates the calibration even if it resumes
// before the next trial or the current trial already has valid gaze samples.
original = replaceOnce(original, 'function holdPursuitSession() {', `function holdPursuitSession() {
  const track = Pr.engine.video.srcObject.getVideoTracks()[0];
  const invalidate = () => { Pr.calibration = null; };
  track.addEventListener('mute', invalidate);
  track.addEventListener('ended', invalidate);`);
original = replaceOnce(original, 'releasePursuitSession = () => {', `releasePursuitSession = () => {
    track.removeEventListener('mute', invalidate);
    track.removeEventListener('ended', invalidate);`);
original = replaceOnce(original, 'This study requires eye tracking. Allow camera access and sit in even light with your face visible.', 'Eye tracking is optional. To use it, allow camera access and sit in even light with your face visible.');
original = replaceOnce(original, 'Age in years (leave blank to skip)', 'Age in years');
original = replaceOnce(original, 'Enter a whole number from 1 to 120, or leave age blank.', 'Enter a whole number from 1 to 120.');
original = replaceOnce(original, '(r!=="tracked"||l.status==="recorded")&&E!==null', 'E!==null');
original = replaceOnce(original, 'if(r==="tracked"&&E&&l.status==="no_valid_samples")return y.jsx(TrackingInterrupted,{setAnswer:t});', '');
original = replaceOnce(original, 'Eye tracking produced no valid gaze samples for this trial. Recalibration is required before the next tracked trial.', 'No valid gaze samples were recorded for this trial. Finish your response. Before the next stimulus, you can recalibrate or continue without eye tracking.');
const consent = readFileSync(join(consentDir,'form.html'),'utf8');
const revisedConsent = replaceOnce(consent,', or contact Songwen Hu at hsw2001work@gmail.com','');
writeFileSync(join(consentDir,'form-2026-11-30.html'),revisedConsent);
writeFileSync(join(consentDir,'form.html'),revisedConsent);
entry = replaceOnce(entry,'./form.html','./form-2026-11-30.html');
entry = replaceOnce(entry,"version: '2026-11-24.1'","version: '2026-11-30.1'");

const setupCss = readFileSync(join(consentDir, 'form.css'), 'utf8') + `
.consent-sheet { color-scheme: only light; background-color: #fff; color: #17202a; }
.pursuit-setup-note { margin-bottom: 0; padding-bottom: .75rem; border-bottom: 1px solid #c9cdd1; }
.pursuit-setup-note p { margin: .25rem 0; }
@media print { .pursuit-setup-note { display: none; } }
`;
const cssName = 'form-' + fileHash(setupCss) + '.css';
writeFileSync(join(consentDir, cssName), setupCss);
entry = replaceOnce(entry, './form.css', './' + cssName);
entry = replaceOnce(entry, 'root.innerHTML = await response.text();',
  `root.innerHTML = await response.text();
  const notice = document.createElement('aside');
  notice.className = 'consent-sheet pursuit-setup-note';
  notice.setAttribute('aria-label', 'Study setup');
  const title = document.createElement('strong');
  title.textContent = 'Before you begin';
  const details = document.createElement('p');
  details.textContent = 'Use a computer with a mouse or trackpad. Webcam eye tracking is optional. At calibration, you can enable the camera or select “Continue without eye tracking.” Your mouse movements are recorded either way.';
  notice.append(title, details);
  root.prepend(notice);`);

// The signed CSV links and the shared link use the same consent and registration screens.
const assignmentScript = readFileSync(new URL('./assignment.js', import.meta.url), 'utf8');
const assignmentName = 'assignment-' + fileHash(assignmentScript) + '.js';
writeFileSync(join(consentDir, assignmentName), assignmentScript);
entry = `const reserve = async id => (await import('./${assignmentName}')).reserveAssignment(id);\n` + entry;
entry = replaceOnce(entry, 'const assignment = await verifyInvitation(saved.token);',
  'const assignment = saved.entryMode === "automatic" ? await reserve(saved.prolificId) : await verifyInvitation(saved.token);');
entry = replaceOnce(entry, 'const assignment = await verifyInvitation(token);\n  if (!assignment)',
  'const invited = await verifyInvitation(token);\n  if (token !== null && !invited)');
entry = replaceOnce(entry, 'const run = crypto.randomUUID();', `const button = form.querySelector('button');
        if (button.disabled) return;
        button.disabled = true;
        let assignment;
        try {
          assignment = invited || await reserve(prolificId);
        } catch {
          let error = form.querySelector('[role="alert"]');
          if (!error) { error = document.createElement('p'); error.setAttribute('role','alert'); form.append(error); }
          error.textContent = 'Could not confirm your stimulus assignment. Check your connection and select Next to retry.';
          button.disabled = false;
          return;
        }
        const run = crypto.randomUUID();`);
entry = replaceOnce(entry, 'JSON.stringify({ run, consent, prolificId, token })',
  'JSON.stringify({ run, consent, prolificId, token, entryMode: invited ? "invitation" : "automatic" })');
original = replaceOnce(original, "assignmentMethod:'lab_invitation',", "assignmentMethod:window.pursuitAssignment.method || 'lab_invitation',");
original = replaceOnce(original, 'n.assignmentMethod==="lab_invitation"?', '["lab_invitation","automatic"].includes(n.assignmentMethod)?');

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
config.studyMetadata.version = '4.7.5';
config.components.cameraCalibration.response[0].prompt = 'Webcam calibration result or decision to continue without gaze recording';
config.studyMetadata.date = '2026-12-02';
const configFile = 'six-dot-motion/config-4.7.5-camera-optional.json';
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
