export async function makeSubmission(engine, run, consent, assignment, prolificId) {
  const participant = engine.getCurrentParticipantDataSnapshot();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(run)
      || participant?.participantId !== run || consent?.decision !== 'agreed' || !assignment || !prolificId) {
    throw new Error('Could not identify this consented study session.');
  }
  const finished = new Set(Object.values(participant.answers)
    .filter(answer => answer.endTime > 0).map(answer => answer.componentName));
  const required = ['debrief', 'checkAfter10', 'checkAfter20'];
  for (let i = 1; i <= 5; i++) required.push('practiceTrial' + i);
  for (let i = 1; i <= 30; i++) required.push('mainTrial' + i);
  if (required.some(name => !finished.has(name))) throw new Error('The completed trial record is incomplete.');
  const provenance = {};
  for (const task of Object.keys(participant.answers)) {
    const graph = await engine.getProvenance(task, run);
    if (graph) provenance[task] = graph;
  }
  return { ...participant, studyId: 'six-dot-motion', studyVersion: '4.7.2',
    consent, assignment, prolificId, provenance };
}
