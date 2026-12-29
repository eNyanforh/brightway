import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import Icon from "../components/layout/Icon";
import schoolPhoto from "./school.webp";
import companyPhoto from "./company.webp";
import "./organization-landing.css";

const students = [
  [
    "book",
    "Learn beyond class",
    "Help students find learning opportunities and build professional profiles with their skills, projects and achievements.",
    "/learning",
    "Explore learning",
  ],
  [
    "users",
    "Find mentors",
    "Build direct, trusted relationships with students and graduates. Help them connect with peers and mentors in their field.",
    "/network",
    "Explore the network",
  ],
  [
    "briefcase",
    "Take the next step",
    "Point students toward scholarships, internships and jobs. Encourage them to test their skills in challenges and competitions.",
    "/#possibilities",
    "Explore opportunities",
  ],
];
const programs = [
  [
    "briefcase",
    "Jobs and internships",
    "Publish vacancies, manage applications and evaluate candidates. Schedule interviews and send offers to the people you select.",
    "/opportunities?type=JOB",
    "Browse jobs",
  ],
  [
    "book",
    "Scholarships",
    "Publish funding opportunities, review applications, interview finalists and make award decisions. Use scholarship reports to track outcomes.",
    "/opportunities?type=SCHOLARSHIP",
    "Browse scholarships",
  ],
  [
    "compass",
    "Challenges",
    "Publish a brief and judging criteria. Collect submissions, assign judges, evaluate entries and share results and awards.",
    "/opportunities?type=CHALLENGE",
    "Browse challenges",
  ],
];
const campus = [
  [
    "Administrators and registrars",
    "Plan academic terms, manage admissions and enrollment, maintain student records and coordinate finance and billing with authorized staff.",
  ],
  [
    "Teachers and students",
    "Teachers will be able to share lessons and assignments. Students will be able to submit work and review feedback through My Campus.",
  ],
  [
    "Parents, guardians and sponsors",
    "Access will depend on an approved relationship and the permissions granted. A sponsor’s access to billing information will not grant access to academic records.",
  ],
];
const workspace = [
  [
    "Discover talent",
    "Find people through the directory and explore the skills, projects and experience they choose to share. Use an opportunity to invite applications.",
  ],
  [
    "Work with your team",
    "Use My Workspace to open an approved organization. Authorized administrators can maintain the organization profile, invite colleagues and assign responsibilities.",
  ],
  [
    "Manage opportunities",
    "Staff with the right permissions can publish opportunities and review submissions. Each person signs in with their own account.",
  ],
];

function Onboarding({ school, account }) {
  const request = "/organizations/new";
  return (
    <section className="org-start" id={school ? "how-it-works" : "partner-next"}>
      <div className="org-wrap org-columns">
        <div>
          <h2 id={school ? "steps-title" : "partner-next-title"}>How to get started</h2>
          <div className="org-actions">
            <Link
              className="org-button"
              to={account ? request : "/register"}
              state={account ? undefined : { from: { pathname: request } }}
            >
              {account ? "Create an organization" : "Create a personal account"}
            </Link>
            <Link
              to={account ? "/work" : "/login"}
              state={account ? undefined : { from: { pathname: request } }}
            >
              {account ? "My Workspace" : "Log in to continue"}
            </Link>
          </div>
        </div>
        <ol>
          <li>
            <strong>Start with your own account</strong>
            <p>
              Sign in as an authorized representative. If your organization is already on BrightWay, check My
              Workspace for an invitation before creating another request.
            </p>
          </li>
          <li>
            <strong>Submit an organization request</strong>
            <p>
              In My Workspace, choose Create an organization.{" "}
              {school
                ? "Select School."
                : "Select the type that fits your organization. The available types are Company, NGO and School."}{" "}
              Enter its name, operating location and your role.
            </p>
          </li>
          <li>
            <strong>Follow the verification process</strong>
            <p>
              Track your request in My Workspace. An agent checks your organization and your authority to
              represent it. A separate reviewer decides whether to approve the request. Approval gives you
              primary administrator access.{" "}
              {school
                ? "Virtual Campus requires separate activation when available."
                : "Separate partnership applications and review are not yet open."}
            </p>
          </li>
        </ol>
      </div>
    </section>
  );
}

export default function OrganizationLanding({ school = false }) {
  const { account } = useAuth();
  const { search } = useLocation();
  const start = school ? "#how-it-works" : "#partner-next";
  return (
    <div className="bw-org-public">
      <section className="org-wrap org-hero">
        <div>
          <p className="org-label">BrightWay for {school ? "schools" : "organizations"}</p>
          <h1 id={school ? "home-title" : "partners-title"}>
            {school ? "Bring your entire school community " : "Discover talent. Create "}
            <span>{school ? "together." : "opportunities."}</span>
          </h1>
          <p>
            {school
              ? "Connect students at your school, university or training center with mentors, scholarships and their first steps into work."
              : "Meet emerging talent, hire for your team and support the next generation through scholarships and challenges."}
          </p>
          <div className="org-actions">
            <Link className="org-button" to={account ? "/work" : { search, hash: start }}>
              {account ? "My Workspace" : "Get started"}
            </Link>
            <Link
              className="org-button org-outline"
              to={{ search, hash: school ? "#school-vision" : "#partnerships" }}
            >
              {school ? "Explore Virtual Campus" : "Explore programs"}
            </Link>
          </div>
        </div>
        <div className="org-photo">
          <img
            src={school ? schoolPhoto : companyPhoto}
            width="1040"
            height="1040"
            fetchPriority="high"
            alt={
              school
                ? "A lecturer guiding two students through a classroom exercise"
                : "Two colleagues reviewing work together on a laptop"
            }
          />
          <svg viewBox="0 0 90 84" aria-hidden="true">
            <path
              d="M8 64L36 72M24 21L51 50M68 6L73 33"
              fill="none"
              stroke="#ffbb18"
              strokeWidth="8"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </section>
      <section className="org-band" id={school ? "why-brightway" : "partnerships"}>
        <div className="org-wrap">
          <h2 id={school ? "purpose-title" : "partnerships-heading"}>
            {school ? "Help students build their future" : "Choose how to support talent"}
          </h2>
          {!school && (
            <p>
              For employers, NGOs, government institutions, foundations, training providers and community
              organizations.
            </p>
          )}
          <div className="org-cards">
            {(school ? students : programs).map(([icon, title, text, to, label]) => (
              <article key={title}>
                <span>
                  <Icon name={icon} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
                <Link to={to}>{label}</Link>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="org-wrap org-columns" id={school ? "school-vision" : "workspace"}>
        <div>
          <p className="org-label">{school ? "In development" : "For verified organizations"}</p>
          <h2 id="vision-title">{school ? "Virtual Campus" : "Your organization workspace"}</h2>
          <p>
            {school
              ? "Virtual Campus is planned for Grade School, technical and vocational education and training (TVET), and degree programs. These tools are not yet available to the public."
              : "Manage your organization’s public presence and coordinate hiring, sponsorships and competitions with your team."}
          </p>
          <Link to={school ? "/partners#partner-next" : "/?audience=schools"}>
            {school ? "Partner with BrightWay" : "Explore BrightWay for schools"}
          </Link>
        </div>
        <div>
          {(school ? campus : workspace).map(([title, text], i) => (
            <details key={title} open={i === 0}>
              <summary>{title}</summary>
              <p>{text}</p>
            </details>
          ))}
        </div>
      </section>
      <Onboarding school={school} account={account} />
    </div>
  );
}
