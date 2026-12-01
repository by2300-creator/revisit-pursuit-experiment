function hasCalibratedCamera() {
  return Boolean(Pr.ready() && releasePursuitSession &&
    Pr.engine?.video.srcObject?.getVideoTracks().some(track =>
      track.readyState === 'live' && track.enabled && !track.muted));
}

// Check on entry to each trial. A lost signal must not replay a stimulus already seen.
function ParticipantRecordingTrial(props) {
  const [ready, setReady] = A.useState(hasCalibratedCamera);
  const [calibrationAttempt, setCalibrationAttempt] = A.useState(0);
  const {setAnswer} = props;
  const onCalibration = A.useCallback(result => {
    // A recovery calibration must never satisfy the trial's response requirement.
    setAnswer({status:false, answers:{}});
    if (result.status) {
      if (hasCalibratedCamera()) setReady(true);
      else setCalibrationAttempt(attempt => attempt + 1);
    }
  }, [setAnswer]);
  if (!ready) {
    return y.jsxs('section', {children:[
      y.jsx('p', {role:'status', children:'Your eye tracker needs to be calibrated again before this trial can start.'}),
      y.jsx(PursuitCalibration, {setAnswer:onCalibration}, calibrationAttempt)
    ]});
  }
  return y.jsx(Vzt, {...props, trialIndex:props.parameters.trialIndex, eyeDecision:'tracked'});
}

function RequiredPursuitTrial(props) {
  if (props.parameters?.cameraSetup) return y.jsx(PursuitCalibration, props);
  if (lD(window.location.pathname)) return y.jsx(Uzt, props);
  const {training, attentionCheck, trialIndex} = props.parameters;
  return y.jsx(ParticipantRecordingTrial, props, [training, attentionCheck, trialIndex].join('-'));
}
