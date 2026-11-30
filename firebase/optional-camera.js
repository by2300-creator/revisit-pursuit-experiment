function PursuitCalibration({setAnswer}) {
  const id = qn(state => state.participantId);
  const [phase, setPhase] = A.useState('instructions');
  const [index, setIndex] = A.useState(0);
  const [message, setMessage] = A.useState('');
  const [busy, setBusy] = A.useState(false);
  const lock = A.useRef(false);
  const generation = A.useRef(0);
  const points = A.useRef([]);
  const target = A.useRef(null);
  const passed = phase === 'passed';
  const skipped = phase === 'skipped';
  function skip() {
    generation.current++;
    stopPursuitSession();
    sessionStorage.setItem('pursuit:eyeDecision:' + id, 'skipped');
    setPhase('skipped');
  }
  const skipButton = y.jsx('button', {type:'button', onClick:skip, children:'Continue without eye tracking'});
  A.useEffect(() => {
    stopPursuitSession();
    const release = Pr.acquire(id);
    return () => {
      generation.current++;
      release();
      if (releasePursuitSession && Pr.ready()) clearTimeout(Pr.releaseTimer);
      else stopPursuitSession();
    };
  }, [id]);
  A.useEffect(() => {
    const report = skipped ? {status:'skipped',passed:false,reason:message || null,attempts:Pr.calibrationAttempts} : Pr.calibration;
    setAnswer({status:passed || skipped,answers:{cameraCalibration:(passed || skipped) ? JSON.stringify(report) : ''}});
  }, [passed,skipped,message,setAnswer]);
  function failed(reason) {
    generation.current++;
    stopPursuitSession();
    lock.current = false;
    setBusy(false);
    setMessage(reason);
    setPhase('instructions');
  }
  A.useEffect(() => {
    if (!['train','retry','validate','passed'].includes(phase)) return;
    const resized = () => failed('The window size changed. Keep its size fixed and try calibration again.');
    window.addEventListener('resize',resized);
    return () => window.removeEventListener('resize',resized);
  },[phase]);
  A.useEffect(() => {
    if (phase !== 'validate') return;
    return Pr.engine.measureTarget(fn=>Pr.subscribe(fn),target.current,point=>{
      points.current.push(point);
      if(index < Bq.length-1) { setIndex(index+1); return; }
      const report=TBe(points.current,[window.innerWidth,window.innerHeight]);
      report.protocol='realeye-multiframe-v2';
      report.trainingPoints=Pr.engine.trainingPoints.slice();
      Pr.calibrationAttempts.push(report);
      if(!report.passed) { failed(Pr.engine.resultMessage(report)); return; }
      Pr.calibration=report;
      Pr.pause();
      holdPursuitSession();
      sessionStorage.setItem('pursuit:eyeDecision:' + id, 'tracked');
      setPhase('passed');
    });
  },[phase,index]);
  async function begin() {
    if(lock.current) return;
    lock.current=true;
    const attempt=++generation.current;
    setPhase('starting');
    try {
      await Pr.start();
      if(attempt!==generation.current) return;
      if(!Pr.active) throw Error('The camera did not start.');
      points.current=[];
      setIndex(0);setMessage('');setPhase('train');
    } catch(error) { if(attempt===generation.current) failed('The camera could not start. Check camera permission and try again. (' + String(error.message || error) + ')'); }
    finally { if(attempt===generation.current) lock.current=false; }
  }
  async function capture(event) {
    if(lock.current)return;
    lock.current=true;
    const attempt=generation.current,rect=event.currentTarget.getBoundingClientRect();
    setBusy(true);
    try {
      const last=index===realEyeTargets.length-1;
      await Pr.train(rect.left+rect.width/2,rect.top+rect.height/2,last);
      if(attempt!==generation.current)return;
      if(last){setIndex(0);setPhase('validate');}else setIndex(index+1);
    } catch(error) {
      if(attempt!==generation.current) return;
      const reason = String(error.message || error);
      if(reason.startsWith('Too few clear eye readings')) {
        setMessage('We need a clearer view of your eyes. Face the camera in even light, then retry this point.');
        setPhase('retry');
      } else failed(reason);
    }
    finally { if(attempt===generation.current){lock.current=false;setBusy(false);} }
  }
  if(phase==='train'||phase==='validate'){
    const training=phase==='train';
    const [x,yPos]=(training?realEyeTargets:Bq)[index];
    const style={position:'absolute',left:x*100+'%',top:yPos*100+'%',transform:'translate(-50%,-50%)',borderRadius:'50%'};
    return y.jsx('div',{role:'dialog','aria-modal':true,'aria-label':'Eye tracker calibration',style:{position:'fixed',inset:0,zIndex:2147483647,background:'#f7f7f5'},children:[training
      ?y.jsx('button',{type:'button','aria-label':'Calibration point',disabled:busy,onClick:capture,style:{...style,width:28,height:28,border:'3px solid #222',backgroundColor:busy?'#177252':'#d55e00',backgroundImage:'radial-gradient(circle,#111 0 2px,transparent 3px)'}})
      :y.jsx('div',{ref:target,'aria-label':'Validation point',style:{...style,width:16,height:16,background:'#222'}}), y.jsx('div',{style:{position:'absolute',bottom:4,left:'50%',transform:'translateX(-50%)'},children:skipButton})]});
  }
  if(phase==='retry') return y.jsxs('section',{style:{maxWidth:660,margin:'30px auto'},children:[
    y.jsx('p',{role:'alert',children:message}),
    y.jsx('button',{type:'button',onClick:()=>{setMessage('');setPhase('train');},children:'Retry this point'}),skipButton
  ]});
  if(skipped) return y.jsx('p',{role:'status',children:'Eye tracking is off. Select Next to continue to practice.'});
  return y.jsxs('section',{style:{maxWidth:660,margin:'30px auto'},children:passed
    ?[y.jsx('h1',{children:'Calibration complete'}),y.jsx('p',{children:'Keep your head and browser window in the same position. Select Next to continue.'})]
    :[y.jsx('h1',{children:'Webcam calibration'}),y.jsx('p',{children:'Eye tracking is optional. The study records mouse positions during trials either way. If you enable eye tracking, sit in even light with your face visible. Your browser processes the camera images and the study records estimated gaze coordinates.'}),
      y.jsx('p',{children:'Step 1 — Mouse and eyes: Look at each colored dot, click its center once, and keep looking until it moves. Your click marks the target for webcam calibration.'}),
      y.jsx('p',{children:'Step 2 — Eyes only: When the small black dot appears, keep your head still and follow it with your eyes. No clicking is needed.'}),
      message&&y.jsx('p',{role:'alert',children:message}),y.jsx('button',{type:'button',disabled:phase==='starting',onClick:begin,children:phase==='starting'?'Starting camera…':(message?'Retry calibration':'Enable camera and calibrate')}),skipButton]});
}
// Keep the recording decision stable through the current trial, even if a frame is missed.
function OptionalRecordingTrial(props) {
  const id = qn(state => state.participantId);
  const [decision] = A.useState(() => {
    if (Pr.ready() && releasePursuitSession) return 'tracked';
    return sessionStorage.getItem('pursuit:eyeDecision:' + id) === 'skipped' ? 'skipped' : 'interrupted';
  });
  A.useEffect(() => {
    if (decision !== 'tracked') stopPursuitSession();
  }, [decision]);
  return y.jsx(Vzt,{...props,trialIndex:props.parameters.trialIndex,eyeDecision:decision});
}
function RequiredPursuitTrial(props) {
  if (props.parameters?.cameraSetup) return y.jsx(PursuitCalibration,props);
  if (lD(window.location.pathname)) return y.jsx(Uzt,props);
  const trialKey = [props.parameters.training, props.parameters.attentionCheck, props.parameters.trialIndex].join('-');
  return y.jsx(OptionalRecordingTrial, props, trialKey);
}

