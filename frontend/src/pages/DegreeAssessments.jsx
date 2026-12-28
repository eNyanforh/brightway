function submit(action) {
  return event => {
    event.preventDefault();
    action(Object.fromEntries(new FormData(event.currentTarget)));
  };
}

function Attempts({ rows }) {
  return rows.map(row => <details key={row.id}>
    <summary>Attempt {row.revision} · {new Date(row.submittedAt).toLocaleString()}</summary>
    <p>{row.answer}</p>
  </details>);
}

function Mark({ task, student, busy, save }) {
  const attempts = task.attempts.filter(a => a.studentId === student.id);
  const mark = task.marks.find(m => m.studentId === student.id);
  const attempt = attempts[0]?.revision ?? 0;
  const target = { offeringId:task.offeringId, taskId:task.id, studentId:student.id, expected:mark?.revision ?? 0 };
  return <details>
    <summary>{student.number} · {mark ? (mark.released ? "Released" : "Private draft") : attempt ? "Submitted" : "No submission"}</summary>
    <Attempts rows={attempts}/>
    {mark && <p>{mark.points}/{task.maximum} · Attempt {mark.attempt}<br/>{mark.feedback}</p>}
    {(attempt > 0 || task.closed) && <form key={target.expected} onSubmit={submit(values =>
      save("draftMark",{...target,attempt,points:Number(values.points),feedback:values.feedback}))}>
      <label>Points for {attempt ? "attempt " + attempt : "missing submission"} (out of {task.maximum})
        <input name="points" type="number" required min="0" max={attempt ? task.maximum : 0} defaultValue={attempt ? mark?.points : 0}/></label>
      <label>Feedback<textarea name="feedback" required maxLength={8000} defaultValue={mark?.feedback}/></label>
      <button disabled={busy}>Save private draft</button>
    </form>}
    {mark && !mark.released && task.closed && mark.attempt === attempt &&
      <button disabled={busy} onClick={()=>save("releaseMark",target)}>Release saved score and feedback</button>}
  </details>;
}

function History({ rows }) {
  return rows.map(row => <p key={row.revision}>
    {row.revision === rows[0].revision ? "Current" : "Previous"} · Revision {row.revision} · {row.grade} ({row.earned}/{row.maximum}) · {row.gradePoints} grade points
    {row.reason && <><br/>{row.reason}</>}
  </p>);
}

function Publish({ student, tasks, results, save, busy, offeringId }) {
  const rows = results.filter(r=>r.studentId === student.id);
  const marks = tasks.map(t=>t.marks.find(m=>m.studentId === student.id));
  const ready = tasks.length > 0 && marks.every(m=>m?.released);
  return <details>
    <summary>{student.number} · {rows[0]?.grade ?? "Unpublished"}</summary>
    <History rows={rows}/>
    {ready ? <form onSubmit={submit(({reason=""})=>save("publishResult",{
      offeringId, studentId:student.id, expected:rows[0]?.revision ?? 0, reason, markIds:marks.map(m=>m.id),
    }))}>
      <p>Released total · {marks.reduce((sum,m)=>sum+m.points,0)} / {tasks.reduce((sum,t)=>sum+t.maximum,0)}</p>
      {!!rows.length && <label>Reason for correction<textarea required name="reason" maxLength={500}/></label>}
      <button disabled={busy}>{rows.length ? "Publish corrected result" : "Publish official result"}</button>
    </form> : <p>Release all assessment scores first.</p>}
  </details>;
}

export default function DegreeAssessments({data, save, busy}) {
  const {offering, instructor, tasks=[], results=[], roster=[]} = data;
  const offeringId = offering.id;
  return <section>
    <h2>Assessments</h2>
    {instructor && !results.length && <details>
      <summary>New assessment</summary>
      <form onSubmit={submit(values=>save("publishTask",{
        ...values,offeringId,maximum:Number(values.maximum),deadline:new Date(values.deadline).toISOString(),
      }))}>
        <label>Assessment title<input name="title" required maxLength={150}/></label>
        <label>Type<select name="kind"><option value="ASSIGNMENT">Assignment</option><option value="QUIZ">Quiz</option><option value="EXAM">Exam</option></select></label>
        <label>Instructions<textarea required name="instructions" maxLength={8000}/></label>
        <label>Maximum points<input type="number" required name="maximum" min="1" max="10000"/></label>
        <label>Deadline (your local time)<input type="datetime-local" required name="deadline"/></label>
        <p>Publishing immediately shares this task and locks its details. Points count toward the course total.</p>
        <button disabled={busy}>Publish assessment</button>
      </form>
    </details>}
    {!tasks.length && <p>No assessments published.</p>}
    {tasks.map(task=><article key={task.id}>
      <h3>{task.title}</h3>
      <p>{task.kind} · {task.maximum} points · {task.closed ? "Closed" : "Due"} {new Date(task.deadline).toLocaleString()}</p>
      <p>{task.instructions}</p>
      {instructor ? <>
        {!task.closed && <p>Feedback can be released after closing. Reload to check the deadline.</p>}
        {roster.map(({student})=><Mark key={student.id} {...{task,student,busy,save}}/>)}
      </> : <>
        <Attempts rows={task.attempts}/>
        {!task.closed && <form onSubmit={submit(({answer})=>save("submitTask",{offeringId,taskId:task.id,answer}))}>
          <label>Your answer<textarea name="answer" required maxLength={8000}/></label>
          <button disabled={busy}>Submit attempt</button>
        </form>}
        {task.marks.map(m=><p key={m.id}>Released score · {m.points}/{task.maximum}<br/>{m.feedback}</p>)}
      </>}
    </article>)}
    {!!tasks.length && <><h3>Official course results</h3>
      {instructor ? <>
        <p>Publishing the first result locks the course assessment list. Corrections preserve previous versions.</p>
        {roster.map(({student})=><Publish key={student.id} {...{student,tasks,results,save,busy,offeringId}}/>)}
      </> : results.length ? <History rows={results}/> : <p>No result published yet.</p>}
    </>}
  </section>;
}
