import InstitutionalFinance from "../components/billing/InstitutionalFinance";
import DegreeAssessments from "./DegreeAssessments";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { campusApi } from "../api/campus";
import "./degree.css";

const day = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const time = n => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const describe = r => r.applicant ? "@" + r.applicant.username + " · " + r.cycle.title : r.number ? r.number + " · @" + r.account.username :
  r.course ? r.course.code + " · " + r.section + " · " + r.term.name :
  r.level ? r.level + " · revision " + r.revision : [r.code, r.name || r.title].filter(Boolean).join(" · ");
const label = name => name.replace(/Id$/, "").replace(/([A-Z])/g, " $1").replace(/^./, c => c.toUpperCase());
const flags = ["concurrent", "includeYear", "elective", "published"];
const numeric = ["width", "maxCredits", "credits", "revision", "hours", "capacity", "weekday", "position", "minutes"];
const dates = ["start", "end", "opens", "closes"];
const options = {
  duty:["ASSISTANT","EXAM_OFFICER"],
  role:["DIRECTOR","DEAN","HEAD"],
  category:["ADD_DROP","TEACHING","EXAM","HOLIDAY","RESULTS"],
  subtype: ["UNIVERSITY", "COLLEGE", "COMMUNITY_COLLEGE", "PROFESSIONAL"],
  kind: ["SEMESTER", "TRIMESTER", "TERM"], mode: ["PHYSICAL", "ONLINE", "HYBRID"],
  mark: ["PRESENT", "ABSENT", "LATE", "EXCUSED"],
  status: ["ACTIVE", "DEFERRED", "SUSPENDED", "WITHDRAWN", "TRANSFERRED", "GRADUATED", "ARCHIVED"],
};
const forms = {
  settings: ["Institution settings", "subtype timezone prefix width includeYear maxCredits"],
  duty:["Assign section duty","username offeringId duty"],
  propose:["Propose draft module","offeringId title position"],
  sitting:["Schedule examination","offeringId name room startsAt endsAt"],
  appoint:["Appoint academic leader","username role facultyId departmentId"],
  faculty: ["Create faculty", "code name"],
  department: ["Create department", "facultyId code name"],
  program: ["Create program", "sourceId departmentId code name qualification duration credits description requirements graduation"],
  curriculum: ["Add curriculum level", "programId revision level"],
  window:["Add calendar event","termId category name start end"],
  year: ["Create academic year", "name start end"],
  term: ["Create academic period", "yearId name kind start end opens closes"],
  editCourse:["Edit draft","name description objectives credits hours elective"],
  duplicateCourse:["Duplicate as draft","code"],
  moveClass:["Move one class","originalDate startsAt endsAt room"],
  cancelClass:["Cancel one class","originalDate"],
  reschedule:["Change weekly timetable","username room weekday startMinute endMinute"],
  course: ["Create course", "curriculumId code name description objectives credits hours elective published"],
  requirement: ["Add course requirement","courseId requiredId concurrent"],
  priorCredit: ["Record verified prior credit","studentId courseId evidence"],
  releaseCourse: ["Publish course","courseId"],
  offering: ["Open class section", "courseId termId section username mode capacity room weekday startMinute endMinute"],
  place: ["Place accepted applicant", "admissionId curriculumId"],
  registerTerm: ["Register for academic period","studentId termId curriculumId"],
  grading: ["Set grading scale","termId gradingBands"],
  student: ["Register student", "username curriculumId number"],
  enroll: ["Enroll in section", "studentId offeringId"],
  withdraw: ["Withdraw from section", "studentId offeringId"],
  status: ["Change student status", "studentId status"],
  meeting: ["Schedule live class", "url startsAt endsAt"],
  module: ["Create module", "title position published"],
  lesson: ["Add lesson", "moduleId title position minutes body published"],
  attendance: ["Record attendance", "studentId heldOn mark"],
  discussion: ["Start a discussion", "body"],
  announcement: ["Post announcement", "body"],
};
function Editor({ name, data, save, busy, record }) {
  const [title, fields] = forms[name];
  const defaults = record ? (name === "reschedule" ? {...record,username:record.teacher.username,
    startMinute:time(record.startMinute),endMinute:time(record.endMinute)} : name === "duplicateCourse" ? {} : record) : name === "settings" ? data.settings || { timezone: "Africa/Monrovia", width: 6, includeYear: true, maxCredits: 18 } : {};
  const submit = event => {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    for (const field of fields.split(" ")) {
      if (flags.includes(field)) input[field] = input[field] === "on";
      else if (!input[field]) delete input[field];
      else if (numeric.includes(field)) input[field] = Number(input[field]);
      else if (field.endsWith("At")) input[field] = new Date(input[field]).toISOString();
      else if (dates.includes(field)) input[field] = new Date(input[field] + "T00:00:00Z").toISOString();
      else if (field.endsWith("Minute")) {
        const [h, m] = input[field].split(":").map(Number);
        input[field] = 60 * h + m;
      }
    }
    if (name === "moveClass" || name === "cancelClass") {
      if (!window.confirm("Confirm the change for "+input.originalDate+" and notify enrolled students?")) return;
      input.offeringId=record.id;
    }
    if (name === "reschedule") {
      if (!window.confirm("Update this section and notify active students?")) return;
      input.offeringId=record.id;
      input.revision=record.revision;
    }
    if (name === "editCourse" || name === "duplicateCourse") input.courseId=record.id;
    if (name === "editCourse") input.revision=record.revision;
    if (name === "priorCredit" && !window.confirm("Confirm that the external record was verified. This award cannot be edited here.")) return;
    if (name === "status") input.expected = data.student.find(row => row.id === input.studentId).status;
    if (data.offering) input.offeringId = data.offering.id;
    if (["announcement","discussion"].includes(name)) {
      input.kind = name.toUpperCase();
      save("post", input);
    } else save(name, input);
  };
  return <details><summary>{title}</summary><form onSubmit={submit}>
    {["year","term","window"].includes(name) && <p>Dates begin at midnight UTC. End and closing dates are exclusive.</p>}
    {["moveClass","cancelClass"].includes(name) && <p>Choose the original date in the institution time zone. Replacement times use your device time zone.</p>}
    {name === "meeting" && <p>Use a Google Meet or Zoom link without an embedded passcode. Enter times in your device time zone. Require host admission.</p>}
    {name === "sitting" && <p>Enter device-local times within a configured exam window.</p>}
    {name === "appoint" && <p>For a dean select only a faculty. For a department head select only a department. For an academic director leave both blank. Appointments give read-only program summaries.</p>}
    {name === "grading" && <p>Before registering students, enter one band per line from highest to lowest. Use a label, minimum percent and points, for example A 90 4. End at zero percent. Registration freezes this scale.</p>}
    {name === "place" && <p>Choose a curriculum mapped to the accepted program. Placement requires separate activation.</p>}
    {name === "attendance" && <p>Check the mark before saving. Finalize a mark to share it with the student.</p>}
    {fields.split(" ").map(field => {
      if (field === "number" && !data.manager) return null;
      const optional = ["sourceId","facultyId","departmentId","number"].includes(field);
      const source = field.slice(0, -2);
      const list = field === "requiredId" ? data.course : field === "moduleId" ? data.modules : field === "offeringId" ? data.offerings :
        field === "studentId" && data.roster ? data.roster.map(r => r.student) : data[source];
      const caption = ({ requiredId:"Required course", concurrent:"Allow concurrent registration", evidence:"Verified external record reference", sourceId:"Published Learning program", admissionId:"Accepted applicant", number: "Student number", username: ["appoint","duty"].includes(name) ? "Staff username" : ["offering","reschedule"].includes(name) ? "Lecturer username" : "Student username",
        width: "Number of digits", includeYear: "Include year in student number", timezone: "Time zone (IANA)",
        startMinute: "Start time", endMinute: "End time", body: "Text", position: "Sequence number", hours: "Contact hours" })[field] || label(field);
      const props = { name: field, required: !optional, defaultValue: defaults[field] ?? "" };
      return <label key={field}>{caption}{optional && " (optional)"}
        {flags.includes(field) ? <input name={field} type="checkbox" defaultChecked={defaults[field]} /> :
          field.endsWith("Id") ? <select {...props}><option value="">Select…</option>{list.filter(r => !r.archived).map(r =>
            <option key={r.id} value={r.id}>{source === "curriculum" ? (data.program.find(p => p.id === r.programId)?.code || "") + " · " : ""}{describe(r)} {r.status}</option>)}</select> :
          field === "weekday" ? <select {...props} defaultValue={defaults.weekday ?? 1}>{day.map((d,i) => d && <option value={i} key={d}>{d}</option>)}</select> :
          options[field] ? <select name={field} defaultValue={defaults[field]}>{options[field].map(o => <option key={o} value={o}>{o.replaceAll("_", " ")}</option>)}</select> :
          ["gradingBands","body","description","requirements","graduation","objectives"].includes(field) ? <textarea {...props} maxLength={8000} /> :
          <input {...props} type={field.endsWith("At") ? "datetime-local" : field === "url" ? "url" : numeric.includes(field) ? "number" : dates.includes(field) || ["heldOn","originalDate"].includes(field) ? "date" : field.endsWith("Minute") ? "time" : "text"} min={numeric.includes(field) ? 1 : undefined} />}
      </label>;
    })}
    <button disabled={busy}>{title}</button>
  </form></details>;
}
function LessonReference({lesson,offering,instructor,busy,save}) {
  const update = fields => save("reference",{id:lesson.id,offeringId:offering.id,...fields});
  return <>
    {lesson.resourceUrl && <p><a target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" href={lesson.resourceUrl}>
      {lesson.resourceTitle} · {new URL(lesson.resourceUrl).hostname} (opens in new tab)</a></p>}
    {instructor && <details><summary>External reading or video</summary>
      <p>Only share approved public educational content. Do not share confidential files or student recordings.</p>
      <p>Use a YouTube watch link, Vimeo video, OpenStax book or Khan Academy course page without tracking parameters.</p>
      <form onSubmit={e => {e.preventDefault();update(Object.fromEntries(new FormData(e.currentTarget)));}}>
        <label>Resource name<input required name="resourceTitle" maxLength={150} defaultValue={lesson.resourceTitle ?? ""}/></label>
        <label>HTTPS link<input type="url" required name="resourceUrl" maxLength={500} defaultValue={lesson.resourceUrl ?? ""}/></label>
        <button disabled={busy}>Save reference</button>
      </form>
      {lesson.resourceUrl && <button disabled={busy} onClick={()=>{
        if(window.confirm("Remove the external reference?")) update({resourceTitle:null,resourceUrl:null});
      }}>Remove reference</button>}
    </details>}
  </>;
}

function LessonFiles({ lesson, instructor, offering, media }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const url = file => campusApi.material(offering.campusId, offering.id, lesson.id, file);
  async function change(file, remove) {
    if (busy || (!file && !remove)) return;
    if (remove && !window.confirm("Remove this resource for the whole class?")) return;
    setBusy(true);
    try {
      const response = await fetch(url(remove), { method: remove ? "DELETE" : "POST", credentials:"include",
        ...(file && { body:file, headers:{ "Content-Type":file.type } }) });
      if (!response.ok) throw Error("Resource update failed. Check access, file type and size.");
      window.location.reload();
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return <>
    {lesson.resources.map((resource,i) => <div key={resource.id}>
      <a href={url(resource.id)}>Download {lesson.title} · {i+1} ({resource.contentType}, {Math.ceil(resource.size/1024)} KiB)</a>
      {instructor && <button disabled={busy} onClick={() => change(null,resource.id)}>Remove resource</button>}
    </div>)}
    {instructor && <label>Add PDF or image{media && ", MP4 or MP3"} (5 MiB maximum)<input disabled={busy} type="file" accept={"application/pdf,image/jpeg,image/png,image/webp"+(media?",video/mp4,audio/mpeg":"")} onChange={e => change(e.target.files[0])} /></label>}
    {error && <p role="alert">{error}</p>}
  </>;
}
function RollCall({data,busy,save}) {
  if (!data.roster.length) return <p>No active students on the roster.</p>;
  const submit = event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const heldOn = form.get("heldOn");
    const finalize = form.has("finalize");
    const marks = data.roster.map(({student}) => ({studentId:student.id,mark:form.get(student.id)}));
    if (window.confirm((finalize ? "Publish " : "Save as drafts · ") + marks.length + " marks for " + heldOn + "?"))
      save("rollCall",{offeringId:data.offering.id,heldOn,finalize,marks});
  };
  return <details><summary>Take roll call</summary>
    <form onSubmit={submit}>
      <p>For a new class date only. Existing marks cannot be overwritten.</p>
      <label>Class date<input name="heldOn" type="date" required /></label>
      {data.roster.map(({student}) => <label key={student.id}>{describe(student)}
        <select name={student.id} required defaultValue="">
          <option value="">Choose mark</option>{options.mark.map(m => <option key={m}>{m}</option>)}
        </select></label>)}
      <label><input type="checkbox" name="finalize" /> Finalize and notify the full roster</label>
      <button disabled={busy}>Save roll call</button>
    </form>
  </details>;
}

function AttendanceReview({ data, save, busy }) {
  const { attendance, instructor, offering, history, amend, truncated } = data;
  const rows = attendance.filter(a => a.finalizedAt);
  const csv = instructor && !truncated && rows.length
    ? ["Student number,Date,Mark,Revision", ...rows.map(a => [a.student.number,a.heldOn,a.mark,a.revision].join(","))].join("\r\n") : "";
  return <>
    {truncated && <p role="status">Showing the latest 500 marks. Full export and percentage unavailable.</p>}
    {csv && <a download="attendance.csv" href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}>Download finalized attendance</a>}
    {attendance.map(a => {
      const decision = { offeringId: offering.id, id: a.id, revision: a.revision };
      return <article key={a.id}>
        <strong>{a.heldOn} · {instructor && a.student.number} {a.mark}</strong>
        {a.finalizedAt ? <p>Finalized</p> : instructor && <button disabled={busy} onClick={() => {
          if (window.confirm("Finalize this mark and share it with the student?")) save("finalize",decision);
        }}>Finalize mark</button>}
        {instructor && (!a.finalizedAt || amend) && <details><summary>Correct attendance</summary>
          <form onSubmit={event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(event.currentTarget));
            if (window.confirm("Record this correction in the attendance history?")) save("correct",{...decision,...values});
          }}>
            <label>New mark<select name="mark">{options.mark.filter(m => m !== a.mark).map(m => <option key={m}>{m}</option>)}</select></label>
            <label>Reason<input name="reason" required maxLength={150} /></label>
            <button disabled={busy}>Correct mark</button>
          </form></details>}
        {instructor && history.filter(h => h.data.recordId === a.id).map(h =>
          <p key={h.data.revision}>{new Date(h.createdAt).toLocaleString()} · {h.data.before} → {h.data.after} · {h.data.reason}</p>)}
      </article>;
    })}
  </>;
}

function Threads({ data, busy, save }) {
  const { instructor, reports, posts } = data;
  const send = (kind,fields) => save(kind,{...fields,offeringId:data.offering.id});
  const remove = post => !post.hidden && <button disabled={busy} onClick={() => {
    if (window.confirm("Hide this message and its replies?")) send("hide",{id:post.id});
  }}>Hide post</button>;
  const message = post => <>
    <strong>{post.pinned && "Pinned · "}{post.kind} · @{post.author.username}</strong>
    <p>{post.body}</p>
    {instructor ? remove(post) : <details><summary>Report message</summary>
      <form onSubmit={e => {e.preventDefault(); send("report",{postId:post.id,category:new FormData(e.currentTarget).get("category")});}}>
        <label>Reason<select name="category">{["HARASSMENT","PRIVACY","SPAM","OTHER"].map(v => <option key={v}>{v}</option>)}</select></label>
        <button disabled={busy}>Send report</button>
      </form></details>}
  </>;
  return <>
    {instructor && reports.length > 0 && <section><h3>Reports awaiting review</h3>
      {reports.map(r => <article key={r.id}><strong>{r.category}</strong><p>{r.post.body}</p>
        {remove(r.post)}<button disabled={busy} onClick={() => send("review",{id:r.id})}>Mark reviewed</button></article>)}
    </section>}
    {posts.map(post => <article key={post.id}>
      {message(post)}
      {post.kind === "ANNOUNCEMENT" ? instructor && <>
        <button disabled={busy} onClick={() => send("pin",{id:post.id,pinned:!post.pinned})}>{post.pinned ? "Unpin" : "Pin"} announcement</button>
        <details><summary>Edit announcement</summary>
          <form onSubmit={e => {e.preventDefault(); send("revise",{id:post.id,body:new FormData(e.currentTarget).get("body")});}}>
            <label>Announcement<textarea required name="body" maxLength={8000} defaultValue={post.body} /></label>
            <button disabled={busy}>Save announcement</button>
          </form></details></> : <>
        {instructor && <button disabled={busy} onClick={() => send("lock",{id:post.id,locked:!post.locked})}>{post.locked ? "Unlock" : "Lock"} discussion</button>}
        {post.replies.map(reply => <article key={reply.id}>{message(reply)}</article>)}
        {post.locked ? <p>Replies closed</p> : <details><summary>Reply</summary>
          <form onSubmit={e => {e.preventDefault(); send("reply",{parentId:post.id,body:new FormData(e.currentTarget).get("body")});}}>
            <label>Your reply<textarea required maxLength={8000} name="body" /></label>
            <button disabled={busy}>Post reply</button>
          </form></details>}
      </>}
    </article>)}
  </>;
}

function ContentEdit({row, module=false, offeringId, busy, save}) {
  const release = row.releaseAt && new Date(row.releaseAt);
  const local = release ? new Date(release.getTime()-release.getTimezoneOffset()*60000).toISOString().slice(0,16) : "";
  return <details><summary>Edit {module ? "module" : "lesson"}</summary>
    <form onSubmit={e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.currentTarget));
      values.position = Number(values.position);
      if (module) {
        values.sequential = values.sequential === "on";
        values.archived = values.archived === "on";
        values.releaseAt = values.releaseAt ? new Date(values.releaseAt).toISOString() : null;
      } else values.minutes = Number(values.minutes);
      save(module ? "editModule" : "editLesson",{...values,id:row.id,offeringId});
    }}>
      <label>Title<input required name="title" defaultValue={row.title} maxLength={150}/></label>
      <label>Sequence number<input type="number" name="position" required min={1} max={10000} defaultValue={row.position}/></label>
      {module ? <>
        <label>Release in device time zone (leave blank for immediate access)<input type="datetime-local" name="releaseAt" defaultValue={local}/></label>
        <label><input type="checkbox" name="sequential" defaultChecked={row.sequential}/> Require lessons in order</label>
        <label><input type="checkbox" name="archived" defaultChecked={row.archived}/> Archive and hide module</label>
      </> : <>
        <label>Lesson text<textarea required name="body" maxLength={8000} defaultValue={row.body}/></label>
        <label>Minutes<input required type="number" name="minutes" min={1} max={10000} defaultValue={row.minutes}/></label>
      </>}
      <button disabled={busy}>Save changes</button>
    </form>
  </details>;
}

function Classroom({ data, save, busy }) {
  const { modules, instructor, offering, attendance } = data;
  const lessons = modules.flatMap(m => m.degreeLessonRows);
  const total = modules.reduce((n,m) => n + m.total,0);
  const done = lessons.filter(l => l._count.degreeProgressRows > 0);
  const presence = attendance.filter(r => r.mark !== "EXCUSED");
  const toggle = (type, row) => <button disabled={busy} onClick={() => save("publish", { offeringId: offering.id, type, id: row.id, published: !row.published })}>{row.published ? "Unpublish" : "Publish"} {type}</button>;
  return <>
    <p>{offering.course.objectives}</p>
    <DegreeAssessments {...{data,save,busy}}/>
    {!instructor && lessons.length > 0 && <section><h2>My progress</h2><progress aria-label="Lessons completed" value={done.length} max={total} /> {done.length} of {total} lessons
      {done.length < lessons.length && <p><a href={"#lesson-" + lessons.find(l => !l._count.degreeProgressRows).id}>Continue learning</a></p>}</section>}
    {instructor && <section><h2>Teaching tools</h2><RollCall {...{data,busy,save}} />{["module","lesson","announcement","attendance","meeting"].map(name =>
      <Editor key={name} {...{name,data,save,busy}} />)}</section>}
    {data.meetings.length > 0 && <section><h2>Live classes</h2>
      {data.meetings.map(session => <article key={session.id}>
        <p>{new Date(session.startsAt).toLocaleString()} – {new Date(session.endsAt).toLocaleString()}</p>
        {session.cancelled ? "Cancelled" : session.url ? <a href={session.url} target="_blank" rel="noreferrer">Join class</a> : "Refresh during the scheduled session to join."}
        {instructor && !session.cancelled && <button disabled={busy} onClick={() => save("cancel", { offeringId:offering.id,id:session.id })}>Cancel session</button>}
      </article>)}
      <button onClick={() => window.location.reload()}>Refresh sessions</button>
    </section>}
    <section><h2>Course content</h2>{!modules.length && <p>No modules available yet.</p>}
      {modules.map(m => <article key={m.id}><h3>{m.title}</h3>{instructor && <>{toggle("module",m)}
          <ContentEdit module row={m} offeringId={offering.id} {...{busy,save}}/>
          {m.archived && <p>Archived</p>}{m.releaseAt && <p>Release · {new Date(m.releaseAt).toLocaleString()}</p>}</>}
        {!instructor && m.total > m.degreeLessonRows.length && <p>Complete each lesson to unlock the next.</p>}
        {m.degreeLessonRows.map(l => <div key={l.id} id={"lesson-" + l.id}>
          <h4>{l.title} · {l.minutes} min</h4><p>{l.body}</p>
          <LessonReference lesson={l} {...{offering,instructor,busy,save}}/>
          {data.uploads && <LessonFiles media={data.media} instructor={instructor} lesson={l} offering={offering} />}
          {instructor ? <>{toggle("lesson",l)}<ContentEdit row={l} offeringId={offering.id} {...{busy,save}}/> <span>{l._count.degreeProgressRows} completions</span></> :
            l._count.degreeProgressRows ? <strong>Completed</strong> :
              <button disabled={busy} onClick={() => save("complete",{ offeringId: offering.id, lessonId:l.id })}>Mark complete</button>}
        </div>)}</article>)}
    </section>
    <section><h2>Class conversations</h2><Editor name="discussion" {...{data,save,busy}} />
      <Threads {...{data,busy,save}} /></section>
    <section><h2>Attendance</h2>{!attendance.length && <p>No attendance recorded yet.</p>}
      {!instructor && !data.truncated && presence.length > 0 && <p>{Math.round(100 * presence.filter(r => r.mark !== "ABSENT").length / presence.length)}% attended, excluding excused sessions</p>}
      <AttendanceReview {...{data,save,busy}} /></section>
  </>;
}
function Dashboard({ data, id, busy, save, changePage }) {
  const [query,setQuery] = useState("");
  const section = sectionId => describe(data.offerings.find(row => row.id === sectionId));
  const filter = row => describe(row).toLowerCase().includes(query.toLowerCase());
  return <>
    {Object.keys(data.pagination).length>0 && <section aria-label="Record pages"><h2>Record pages</h2>
      <p>Each list shows up to 50 records. Changing pages updates form choices and clears unsaved edits.</p>
      {Object.entries(data.pagination).map(([name,{current,more}])=><nav key={name} aria-label={label(name)+" pages"}>
        <button disabled={busy || current===1} onClick={()=>changePage(name,current-1)}>Previous {label(name)}</button>
        <span>{label(name)} · Page {current}</span>
        <button disabled={busy || !more} onClick={()=>changePage(name,current+1)}>Next {label(name)}</button>
      </nav>)}
    </section>}
    <details><summary>Institution and contact details</summary>
      <p>{data.institution} · Verified {new Date(data.contact.verifiedAt).toLocaleDateString()}</p>
      <p>{[data.contact.email,data.contact.phone,data.contact.website,data.contact.address].filter(Boolean).join(" · ")}</p>
    </details>
    <details><summary>Academic calendar</summary>
      {!data.calendar.length && <p>No upcoming calendar events.</p>}
      {data.calendar.map(event => <article key={event.id}>
        <strong>{event.name} · {event.category.replaceAll("_"," ")}</strong>
        <p>{event.start.slice(0,10)} until {event.end.slice(0,10)} (exclusive, UTC)</p>
        {data.manager && <button disabled={busy} onClick={()=>{if(window.confirm("Cancel this event?")) save("cancelWindow",{id:event.id});}}>Cancel event</button>}
      </article>)}
      {data.manager && data.term.filter(t => !t.closed).map(t => <button key={t.id} disabled={busy} onClick={()=>{
        if(window.confirm("Close " + t.name + " permanently? This ends registration and classroom access.")) save("closeTerm",{id:t.id});
      }}>Close period · {t.name}</button>)}
    </details>
    {data.primary && <section><h2>Section duties</h2>
      <Editor name="duty" {...{data,busy,save}} />
      {data.delegations.map(d => <article key={d.id}>
        <strong>{describe(d.offering)} · {d.role} · @{d.membership.account.username}</strong>
        <button disabled={busy} onClick={()=>{if(window.confirm("Revoke this section duty?")) save("revokeDuty",{id:d.id});}}>Revoke duty</button>
      </article>)}
    </section>}
    {["ASSISTANT","EXAM_OFFICER"].map(role=>{
      const offerings = data.duties.filter(d=>d.role===role).map(d=>d.offering);
      return offerings.length ? <Editor key={role} name={role==="ASSISTANT"?"propose":"sitting"} data={{...data,offerings}} {...{busy,save}} /> : null;
    })}
    {data.sittings.length > 0 && <section><h2>Examination schedule</h2>
      {data.sittings.map(s=><article key={s.id}><strong>{describe(s.offering)} · {s.name}</strong>
        <p>{s.room} · {new Date(s.start).toLocaleString()} – {new Date(s.end).toLocaleString()}</p>
        {data.duties.some(d=>d.role==="EXAM_OFFICER" && d.offeringId===s.offeringId) &&
          <button disabled={busy} onClick={()=>{if(window.confirm("Cancel examination?")) save("cancelSitting",{id:s.id,offeringId:s.offeringId});}}>Cancel examination</button>}
      </article>)}</section>}
    {data.primary && <section><h2>Academic leadership</h2>
      <Editor name="appoint" {...{data,busy,save}} />
      {data.appointments.map(r => <article key={r.id}>
        <strong>{r.unit} · {r.role} · @{r.username}</strong>
        {r.stale && <p>Membership changed. Revoke before reappointing.</p>}
        <button disabled={busy} onClick={() => { if (window.confirm("Revoke this appointment?")) save("revokeAppointment",{id:r.id}); }}>Revoke appointment</button>
      </article>)}
    </section>}
    {data.portfolio && <section><h2>Programs in my remit</h2>
      {!data.portfolio.length && <p>No active programs assigned to this unit.</p>}
      {data.portfolio.map(r => <article key={r.id}><strong>{r.code} · {r.name}</strong>
        <p>{r.department?.name} · {r.qualification} · {r.credits} credits</p></article>)}
    </section>}
    {data.current && <p>Current period · {data.current.year.name} · {data.current.name}</p>}
    {data.teaching && <p>Teaching on this page · {data.teaching.sections} sections · {data.teaching.students} distinct students</p>}
    {data.agenda && <section><h2>Classes in the next seven days</h2>
      <p>Sections on this page · {data.settings.timezone} · Refresh for current times</p>
      {!data.agenda.length && <p>No classes scheduled this week for these sections.</p>}
      {data.agenda.map(item => <article key={item.offeringId + item.date + item.minute}>
        <strong>{item.ongoing ? "In progress" : item.today ? "Today" : item.date} · {time(item.minute)}</strong>
        <p><Link to={`/campus/${id}/degree/${item.offeringId}`}>{section(item.offeringId)}</Link> · {item.room}
          {item.moved && " · Rescheduled"}</p>
      </article>)}
    </section>}
    {data.sessions?.length > 0 && <section><h2>Live class schedule</h2>
      {data.sessions.map(session => <article key={session.id}>
        <Link to={`/campus/${id}/degree/${session.offeringId}`}>{section(session.offeringId)}</Link>
        <p>{new Date(session.startsAt).toLocaleString(undefined,{timeZone:data.settings.timezone})} · {data.settings.timezone}</p>
      </article>)}</section>}
    {data.announcements?.length > 0 && <section><h2>Latest announcements</h2>
      {data.announcements.map(post => <article key={post.id}><strong>{section(post.offeringId)}</strong><p>{post.body}</p></article>)}</section>}
    {data.activity?.length > 0 && <details><summary>Recent administrative activity</summary>
      {data.activity.map(event => <p key={event.id}>{event.action.slice(7).replaceAll("_"," ")} · {new Date(event.createdAt).toLocaleString()}</p>)}</details>}
    {data.me && <p>{data.me.number} · {data.me.curriculum.program.name} · {data.me.curriculum.level}</p>}
    {data.me && <InstitutionalFinance campusId={id} engine="HIGHER_EDUCATION" />}
    {data.me && data.transcript?.length > 0 && <section>
      <h2>My academic record</h2>
      <p>Personal record of published results. Only the latest revision counts toward each term. Credit awards and GPA require institutional review.</p>
      {data.termTotals?.map(term => <article key={term.id}>
        <h3>{term.year} · {term.name}</h3>
        <p>{term.courses} course {term.courses === 1 ? "result" : "results"} · {term.listedCredits} listed credits · {term.earned}/{term.maximum} assessment points</p>
      </article>)}
      {data.transcript.map(({id,offering:{term,course},results:[current,...prior]})=><article key={id}>
        <h3>{course.code} · {course.name}</h3>
        <p>{term.year.name} · {term.name} · {course.credits} course credits</p>
        <p>Official grade {current.grade} · {current.earned}/{current.maximum} · {current.gradePoints} grade points</p>
        <p>Revision {current.revision} · {new Date(current.createdAt).toLocaleDateString()}</p>
        {prior.length > 0 && <details><summary>Previous results</summary>
          {prior.map(row=><p key={row.revision}>Revision {row.revision} · {row.grade} · {row.earned}/{row.maximum} · {new Date(row.createdAt).toLocaleDateString()}</p>)}
        </details>}
      </article>)}
    </section>}
    {data.me && <section><h2>Academic periods</h2>
      {!data.history.length && <p>Contact the registrar to register for your first academic period.</p>}
      {data.history.map(r => <article key={r.id}><strong>{r.term.year.name} · {r.term.name}</strong>
        <p>{r.curriculum.level} · Curriculum revision {r.curriculum.revision}</p>
        {r.term.gradingBands && <details><summary>Grading scale</summary><pre>{r.term.gradingBands}</pre></details>}
      </article>)}</section>}
    {data.me && <section><h2>Verified prior credit</h2>
      <p>{data.credits.reduce((total,row) => total + row.credits,0)} credit hours</p>
      {data.credits.map(row => <p key={row.course.code}>{row.course.code} · {row.course.name} · {row.credits} credits</p>)}</section>}
    {(data.manager || data.registrar) && data.requirements.length > 0 && <details><summary>Course requirements</summary>
      {data.requirements.map(row => <p key={row.id}>{row.course.code} requires {row.required.code} {row.concurrent ? "before or alongside" : "before registration"}</p>)}</details>}
    {data.counts && <div className="bw-degree-stats">{Object.entries(data.counts).map(([k,v]) =>
      <article key={k}><strong>{v}</strong>{k === "registrations" ? "Pending registrations" : k === "pending" ? "Pending invitations" : k === "student" ? "Active students" : label(k) + "s"}</article>)}</div>}
    {(data.manager || data.registrar) && <section><h2>Academic administration</h2>
      {data.manager && <Editor name="settings" {...{data,busy,save}} />}
      {!data.settings ? <p>Set the institution type, time zone and student numbering rules first.</p> :
        <div className="bw-degree-grid">{[...(data.manager ? ["faculty","department","program","curriculum","year","term","grading","window","course","requirement","releaseCourse","offering"] : []),
          ...(data.manager && data.registrar ? ["priorCredit"] : []),
          ...(data.registrar && data.admission.length ? ["place"] : []),
          ...(data.registrar ? ["student","status","registerTerm","enroll","withdraw"] : [])].map(name =>
          <Editor key={name} {...{name,data,busy,save}} />)}</div>}
    </section>}
    <label>Search this page<input type="search" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {data.me && <section><h2>Course registration</h2>
      <p>Requests require registrar approval. A pending request does not reserve a seat.</p>
      {!data.available.length && <p>No open sections for your curriculum.</p>}
      {data.available.filter(filter).map(row => <article key={row.id}>
        <strong>{describe(row)} · {row.course.name}</strong>
        <p>{row.course.credits} credits · {day[row.weekday]} {time(row.startMinute)}–{time(row.endMinute)}</p>
        {row.requestId ? <><p>Awaiting approval</p><button disabled={busy} onClick={() => save("retract",{requestId:row.requestId})}>Cancel request</button></> :
          <button disabled={busy} onClick={() => save("request",{offeringId:row.id})}>Request registration</button>}
      </article>)}
    </section>}
    {data.registrar && <section><h2>Registration requests</h2>
      {!data.requests.length && <p>No requests awaiting review.</p>}
      {data.requests.map(({requestId,student,offering}) => <article key={requestId}>
        <strong>{student.number} · {student.status} · {describe(offering)}</strong>
        {[true,false].map(approve => <button key={String(approve)} disabled={busy || (approve && student.status !== "ACTIVE")}
          onClick={() => { if (window.confirm((approve ? "Approve " : "Decline ") + student.number + " for " + describe(offering) + "?")) save("decide",{requestId,approve}); }}>
          {approve ? "Approve request" : "Decline request"}</button>)}
      </article>)}
    </section>}
    <section><h2>Weekly timetable</h2><p>{data.settings?.timezone}</p>
      {!data.offerings.filter(filter).length && <p>No matching classes.</p>}
      {data.offerings.filter(filter).map(row => <article key={row.id}>
        <strong>{describe(row)} · {row.course.name}</strong>
        <p>{day[row.weekday]} {time(row.startMinute)}–{time(row.endMinute)} · {row.room} · @{row.teacher.username}</p>
        {row.assigned && <p>{row.students} active students · Capacity {row.capacity}</p>}
        {row.progress && <>
          <p>{row.progress.completed} of {row.progress.total} released lessons completed</p>
          {row.progress.marked > 0 && <p>Attendance · {row.progress.present} of {row.progress.marked} sessions</p>}
        </>}
        {(row.assigned || row.enrolled) && <Link to={`/campus/${id}/degree/${row.id}`}>Open classroom</Link>}
        {data.exceptions.filter(e=>e.offeringId===row.id).map(e=><p key={e.id}>
          {e.originalDate} · {e.start ? "Moved to "+new Date(e.start).toLocaleString()+" – "+new Date(e.end).toLocaleString()+" · "+e.room : "Cancelled"}
        </p>)}
        {data.manager && ["moveClass","cancelClass"].map(name=><Editor key={name} name={name} record={row} {...{data,busy,save}} />)}
        {data.manager && <Editor name="reschedule" record={row} {...{data,busy,save}} />}
        {data.manager && <button disabled={busy} onClick={() => { if (window.confirm("Archive this section and close classroom access?")) save("archive", { type:"offering", id:row.id }); }}>Archive section</button>}
      </article>)}
    </section>
    {data.manager && <details><summary>Course catalog management</summary>
      {data.course.filter(filter).filter(r=>!r.archived).map(row => <article key={row.id}>
        <strong>{describe(row)} · {row.published ? "Published" : "Draft"} · Revision {row.revision}</strong>
        {!row.published && <Editor name="editCourse" record={row} {...{data,busy,save}} />}
        <Editor name="duplicateCourse" record={row} {...{data,busy,save}} />
        <button disabled={busy} onClick={()=>{if(window.confirm("Archive this course and close all its classrooms?")) save("archive",{type:"course",id:row.id});}}>Archive course</button>
      </article>)}
    </details>}
    {data.registrar && data.progression?.length > 0 && <details><summary>Student status history</summary>
      {data.progression.map(event => <p key={event.id}>{event.number} · {event.previous && event.previous + " → "}{event.status} · {new Date(event.createdAt).toLocaleString()}</p>)}
    </details>}
    {(data.manager || data.registrar) && <section><h2>Academic records</h2>{["faculty","department","program","curriculum","year","term","course",...(data.registrar ? ["student"] : [])].map(k =>
      <details key={k}><summary>{label(k)} records</summary>{data[k].filter(filter).map(row => <p key={row.id}>{describe(row)} {row.status} {row.archived && "Archived"}</p>)}</details>)}</section>}
  </>;
}
export default function DegreePage() {
  const { id, room } = useParams();
  const { account } = useAuth();
  return <Workspace key={account.id + id + room} id={id} room={room} />;
}
function Workspace({ id, room }) {
  const [data,setData] = useState(null), [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [pages,setPages] = useState({});
  function changePage(name,value) {
    setData(null); setMessage(label(name)+" · Page "+value); setError("");
    setPages(old=>({...old,[name]:String(value)}));
  }
  const [revision,setRevision] = useState(0), [message,setMessage] = useState("");
  function reload() { setData(null); setError(""); setRevision(v => v + 1); }
  useEffect(() => {
    const c = new AbortController();
    campusApi.degree(id,room,c.signal,pages).then(v => { if (!c.signal.aborted) setData(v); }).catch(e => { if (!c.signal.aborted) setError(e.message); });
    window.addEventListener("focus",reload);
    return () => { c.abort(); window.removeEventListener("focus",reload); };
  },[id,room,revision,pages]);
  async function save(kind, body) {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await campusApi.degreeChange(id,kind,body);
      setMessage(result.number ? "Saved · " + result.number : "Saved");
      reload();
    } catch (e) {
      if ([401,403,404].includes(e.status)) setData(null);
      setError(e.message);
    } finally { setBusy(false); }
  }
  return <main className="bw-degree">
    <nav><Link to="/learning">BRIGHTWAY · Learning</Link><Link to={room ? `/campus/${id}/degree` : "/work"}>{room ? "My timetable" : "Switch workspace"}</Link></nav>
    <header><span>HIGHER EDUCATION</span><h1>{data?.offering?.course.name || data?.institution || "Academic workspace"}</h1></header>
    {error && <p role="alert">{error} <button onClick={reload}>Reload</button></p>}
    <p role="status">{busy ? "Saving…" : !data && !error ? "Loading…" : message}</p>
    {data && (room ? <Classroom {...{data,busy,save}} /> : <Dashboard {...{data,id,busy,save,changePage}} />)}
  </main>;
}
