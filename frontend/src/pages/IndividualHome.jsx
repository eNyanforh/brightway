import { Link } from "react-router-dom";
import student from "./student.webp";
import "./individual-home.css";
const opportunities = [
  [
    "SCHOLARSHIP",
    "Scholarships",
    "Find funding for your studies. Check which programs qualify, what costs are covered and when applications close.",
  ],
  [
    "JOB",
    "Jobs and internships",
    "Compare roles by location, experience and responsibilities. Pick a project that shows how you could contribute to the team.",
  ],
  [
    "CHALLENGE",
    "Challenges",
    "Take on a problem set by an organization. Read the judging criteria, build a solution and submit your work before the deadline.",
  ],
];
export default function IndividualHome({ account }) {
  return (
    <div className="bw-landing">
      <section className="wrap hero">
        <div>
          <h1 aria-label="Learn. Network. Earn.">
            Learn.
            <br />
            Network.
            <br />
            <span>
              Earn.
              <svg aria-hidden="true" viewBox="0 0 240 18">
                <path fill="#ffbd24" d="M2 12Q105 -9 238 8Q241 12 234 12Q116 5 6 18Q0 19 2 12" />
              </svg>
            </span>
          </h1>
          <p>
            Build new skills, connect with mentors, and find scholarships, internships and jobs across Liberia
            and beyond.
          </p>
          <div className="actions">
            <Link className="btn" to={account ? "/explore" : "/register"}>
              {account ? "Open BrightWay" : "Join for free"}
            </Link>
            <Link className="btn outline" to="#partners">
              For partners
            </Link>
          </div>
        </div>
        <div className="art" aria-hidden="true">
          <img
            src={student}
            width="1254"
            height="1254"
            alt="A student smiling at her phone on campus"
            fetchPriority="high"
          />
          <svg className="rays" viewBox="0 0 90 84" aria-hidden="true">
            <path
              d="M9 63L36 72M24 21L51 50M68 6L73 33"
              fill="none"
              stroke="#ffbb18"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </svg>
          <div className="note top">
            <i aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M1 9l11-5 11 5-11 5zM5 11v6q7 5 14 0v-6M22 10v7" />
              </svg>
            </i>
            <div>
              New scholarship<small>Applications open</small>
            </div>
          </div>
          <div className="note low">
            <i aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="9" cy="7" r="4" />
                <path d="M2 21v-2q0-5 7-5t7 5v2M16 10l2 2 5-5" />
              </svg>
            </i>
            <div>
              New connection<small>Mentor request accepted</small>
            </div>
          </div>
        </div>
      </section>
      <section className="band" id="how-it-works">
        <div className="wrap">
          <h2>How BrightWay works</h2>
          <div className="cols" id="why-brightway">
            <article>
              <i aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M12 6Q8 3 2 4v15q5-1 10 2 5-3 10-2V4Q16 3 12 6V21" />
                </svg>
              </i>
              <h3>Build your skills</h3>
              <p>
                Choose a topic you want to learn. Put it into practice with a project you can share on your
                profile.
              </p>
            </article>
            <article>
              <i aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <circle cx="9" cy="7" r="4" />
                  <path d="M2 21v-2q0-5 7-5t7 5v2M16 3q7 4 0 8M18 14q4 1 4 6" />
                </svg>
              </i>
              <h3>Meet people in your field</h3>
              <p>
                Follow people who share your interests. Ask a mentor for feedback or find peers to work with.
              </p>
            </article>
            <article>
              <i aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <rect x="2" y="7" width="20" height="14" rx="3" />
                  <path d="M8 7V3h8v4M2 12q10 5 20 0M12 13v4" />
                </svg>
              </i>
              <h3>Find paid work</h3>
              <p>
                Explore jobs and internships that match your skills. Show employers what you’ve built when you
                apply.
              </p>
            </article>
          </div>
        </div>
      </section>
      <section id="possibilities" className="wrap split">
        <div>
          <h2>Explore opportunities</h2>
          <p>Choose what you want to do next.</p>
        </div>
        <div>
          {opportunities.map(([type, label, description], index) => (
            <details name="kind" key={type} open={index === 0}>
              <summary>{label}</summary>
              <p>{description}</p>
              <Link className="browse" to={"/opportunities?type=" + type}>
                Browse {label.toLowerCase()}
              </Link>
            </details>
          ))}
        </div>
      </section>
      <section id="partners">
        <div className="wrap row">
          <div>
            <h2>Partner with BrightWay</h2>
            <p>Connect your students with mentors or introduce your organization to emerging talent.</p>
          </div>
          <div className="actions">
            <Link className="btn outline" to="/?audience=schools">
              For schools
            </Link>
            <Link className="btn outline" to="/partners">
              For companies
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
