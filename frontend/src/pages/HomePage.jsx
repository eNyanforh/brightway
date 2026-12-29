import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/layout/Icon";
import MarketingVisual from "../components/layout/MarketingVisual";
import "./home.css";
import IndividualHome from "./IndividualHome";
const schoolFuture = [
  {
    icon: "pencil",
    title: "Simpler administration.",
    text: "Manage your students, lessons, and instructors with ease",
  },
  {
    icon: "book",
    title: "A clearer learning journey.",
    text: "Build direct, trusted relationships with students and graduates.",
  },
  {
    icon: "users",
    title: "A connected community.",
    text: "Join a network of learners, mentors, employers, and schools.",
  },
];
export default function HomePage() {
  const [params] = useSearchParams();
  const schools = params.get("audience") === "schools";
  const { account } = useAuth();
  const join = account ? "/explore" : "/register";
  if (!schools) return <IndividualHome account={account} />;
  return (
    <div className="bw-home" data-audience="schools">
      <section className="bw-home-hero bw-hero-schools" aria-labelledby="home-title">
        <div className="bw-marketing-container bw-hero-inner">
          <div className="bw-hero-copy">
            <p className="bw-public-eyebrow">Brightway for schools</p>
            <h1 id="home-title">
              Connect with learners globally, empower their growth, and transform potential into results.
            </h1>
            <p className="bw-home-intro">
              Your students. Your teachers. Your school community. Our vision is to bring them together, so
              schools can spend more time helping every learner grow.
            </p>
            <div className="bw-home-actions">
              <a className="bw-public-button bw-public-button-large" href="#school-vision">
                Explore the school vision <span aria-hidden="true">↗</span>
              </a>
              <a className="bw-home-text-link" href="#how-it-works">
                How it works <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="bw-hero-note">School tools are in development.</p>
          </div>
          <MarketingVisual kind="school" />
        </div>
      </section>

      <section
        className="bw-marketing-container bw-feature-section"
        id="why-brightway"
        aria-labelledby="purpose-title"
      >
        <div className="bw-feature-copy">
          <p className="bw-public-eyebrow">PUT YOUR SCHOOL COMMUNITY FIRST</p>
          <h2 id="purpose-title">
            <>
              More time for learning.
              <br />
              Less getting in the way.
            </>
          </h2>
          <p>
            Running a school means keeping people, learning and information moving together. BrightWay’s
            school offering is being designed around that everyday reality.
          </p>
          <a className="bw-home-text-link" href="#school-vision">
            See what we’re building <span aria-hidden="true">↗</span>
          </a>
        </div>
        <div className="bw-purpose-board">
          <span className="bw-board-label">ONE SCHOOL. A SHARED JOURNEY.</span>
          {[
            ["book", "Students", "Every learner matters."],
            ["pencil", "Teachers", "Support the people who teach."],
            ["users", "Guardians", "Keep families part of the journey."],
          ].map(([icon, title, text]) => (
            <div key={title}>
              <Icon name={icon} />
              <p>
                <strong>{title}</strong>
                <span>{text}</span>
              </p>
              <span aria-hidden="true">↗</span>
            </div>
          ))}
        </div>
      </section>

      <section className="bw-vision-section" id="school-vision" aria-labelledby="vision-title">
        <div className="bw-marketing-container">
          <div className="bw-marketing-heading">
            <div>
              <p className="bw-public-eyebrow">THE SCHOOL VISION</p>
              <h2 id="vision-title">Built around school life.</h2>
            </div>
            <span className="bw-roadmap-badge">In development</span>
          </div>
          <p className="bw-section-intro">
            These school features are planned and are not yet available. Explore the direction we’re building
            towards.
          </p>
          <div className="bw-marketing-cards">
            {schoolFuture.map((item, index) => (
              <article key={item.title}>
                <span className="bw-card-number">0{index + 1}</span>
                <Icon name={item.icon} />
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        className="bw-marketing-container bw-how-section"
        id="how-it-works"
        aria-labelledby="steps-title"
      >
        <div>
          <p className="bw-public-eyebrow">A SCHOOL STARTS WITH PEOPLE</p>
          <h2 id="steps-title">{"One person. One account.\nA school community ahead."}</h2>
          <p>
            School access will build on personal BrightWay accounts. Creating an account today does not
            register or activate a school.
          </p>
        </div>
        <ol className="bw-how-list">
          {[
            ["Create your personal account.", "Use your own BrightWay account as the starting point."],
            ["Build your personal profile.", "Keep your identity separate from any future school role."],
            [
              "School setup comes next.",
              "Create a school organization to publish opportunities, programs, and admissions.",
            ],
          ].map(([title, text], index) => (
            <li key={title}>
              <span>0{index + 1}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <div className="bw-school-partnership-cta">
        <p>Interested in partnering with us?</p>
        <Link className="bw-public-button" to="/partners#partner-next">
          Partner with BrightWay
        </Link>
      </div>

      <section className="bw-marketing-final">
        <div className="bw-marketing-container">
          <div>
            <p className="bw-public-eyebrow">FOR THE PEOPLE BEHIND EVERY SCHOOL</p>
            <h2>{"Start with you.\nGrow together."}</h2>
          </div>
          <Link className="bw-public-button bw-public-button-light bw-public-button-large" to={join}>
            {account ? "Open BrightWay" : "Create a personal account"} <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
