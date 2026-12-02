function hasCalibratedCamera() {
  return Boolean(Pr.ready() && releasePursuitSession &&
    Pr.engine?.video.srcObject?.getVideoTracks().some(track =>
      track.readyState === 'live' && track.enabled && !track.muted));
}

function useCameraChoiceKey() {
  const id = qn(state => state.participantId);
  const run = new URLSearchParams(location.search).get('pursuitRun') || '';
  return 'pursuit:eyeDecision:' + run + ':' + id;
}

function OptionalPursuitCalibration({setAnswer}) {
  const key = useCameraChoiceKey();
  const [skipped, setSkipped] = A.useState(() => sessionStorage.getItem(key) === 'skipped');
  const attempts = A.useRef(null);
  A.useEffect(() => {
    if (skipped) {
      setAnswer({status:true, answers:{cameraCalibration:JSON.stringify({
        status:'skipped', passed:false, attempts:attempts.current || []
      })}});
    }
  }, [skipped, setAnswer]);
  function skip() {
    attempts.current = Pr.calibrationAttempts.slice();
    stopPursuitSession();
    sessionStorage.setItem(key, 'skipped');
    setSkipped(true);
  }
  if (skipped) return y.jsx('p', {role:'status', children:'Eye tracking is off. Select Next to continue.'});
  return y.jsxs(A.Fragment, {children:[
    y.jsx(PursuitCalibration, {setAnswer}),
    y.jsx('div', {style:{maxWidth:660,margin:'0 auto 30px'},children:
      y.jsx('button', {type:'button',onClick:skip,children:'Continue without eye tracking'})})
  ]});
}

// Check on entry to each trial. A lost signal must not replay a stimulus already seen.
function ParticipantRecordingTrial(props) {
  const key = useCameraChoiceKey();
  const [decision, setDecision] = A.useState(() => sessionStorage.getItem(key) === 'skipped'
    ? 'skipped' : (hasCalibratedCamera() ? 'tracked' : null));
  const [calibrationAttempt, setCalibrationAttempt] = A.useState(0);
  const {setAnswer} = props;
  const onCalibration = A.useCallback(result => {
    // A recovery calibration must never satisfy the trial's response requirement.
    setAnswer({status:false, answers:{}});
    if (result.status) {
      if (sessionStorage.getItem(key) === 'skipped') setDecision('skipped');
      else if (hasCalibratedCamera()) setDecision('tracked');
      else setCalibrationAttempt(attempt => attempt + 1);
    }
  }, [key, setAnswer]);
  if (!decision) {
    return y.jsxs('section', {children:[
      y.jsx('p', {role:'status', children:'Eye tracking was interrupted. You can recalibrate or continue without eye tracking.'}),
      y.jsx(OptionalPursuitCalibration, {setAnswer:onCalibration}, calibrationAttempt)
    ]});
  }
  return y.jsx(Vzt, {...props, trialIndex:props.parameters.trialIndex, eyeDecision:decision});
}

function RequiredPursuitTrial(props) {
  if (props.parameters?.cameraSetup) return y.jsx(OptionalPursuitCalibration, props);
  if (lD(window.location.pathname)) return y.jsx(Uzt, props);
  const {training, attentionCheck, trialIndex} = props.parameters;
  return y.jsx(ParticipantRecordingTrial, props, [training, attentionCheck, trialIndex].join('-'));
}
