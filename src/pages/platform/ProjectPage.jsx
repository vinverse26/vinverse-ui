import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import BidderPanel from "../../platform/BidderPanel.jsx";
import ChatPanel from "../../platform/ChatPanel.jsx";
import ProjectOverview from "../../platform/ProjectOverview.jsx";
import { ancestorProjects, childrenOf } from "../../platform/projectModel.js";
import { useProjects } from "../../platform/ProjectsContext.jsx";

export default function ProjectPage() {
  const { projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    projects,
    getProject,
    editDraft,
    setEditDraft,
    sending,
    sendProjectEdit,
    handleSaveProject,
    handleCreateProject,
    addProjectPhotos,
    updateProjectContext,
    searchProjectBidders,
    outreachProject,
    livePanelOpen,
    setLivePanelOpen,
    invite,
  } = useProjects();
  const [subName, setSubName] = useState("");

  const project = getProject(projectId);
  const mode = params.get("mode") === "edit" ? "edit" : "overview";

  useEffect(() => {
    setEditDraft("");
    setSubName("");
  }, [projectId, setEditDraft]);

  if (!project) {
    return (
      <div className="card">
        <h2>Project not found</h2>
        <p className="lede">That project is not in your list.</p>
        <Link className="btn" to="/platform/projects">
          Back to projects
        </Link>
      </div>
    );
  }

  const ancestors = ancestorProjects(project, projects);
  const children = childrenOf(projects, project.id);

  function onCreateSub(event) {
    event.preventDefault();
    const id = handleCreateProject({ parentId: project.id, title: subName });
    setSubName("");
    navigate(`/platform/projects/${id}?mode=edit`);
  }

  const chat = (
    <ChatPanel
      messages={project.messages || []}
      draft={editDraft}
      setDraft={setEditDraft}
      onSend={(text) => sendProjectEdit(project.id, text)}
      sending={sending}
      compact={mode !== "edit"}
      onUploadPhotos={(files) => addProjectPhotos(project.id, files)}
    />
  );

  return (
    <div className={mode === "edit" ? "project-edit" : "workspace project-overview"}>
      <Breadcrumbs ancestors={ancestors} project={project} />
      {mode === "edit" ? (
        <>
          <div className="project-edit-toolbar">
            <div>
              <p className="num">Editing with master consultant</p>
              <h2>{project.title}</h2>
              <p className="lede">{project.objective}</p>
              <div className="chip-row" style={{ marginTop: "0.6rem" }}>
                <span className="chip">Stage: {project.stage}</span>
                <span className="chip">{project.completion}% complete</span>
                <span className="chip">{project.saved ? "Saved" : "Unsaved"}</span>
                <button className="btn ghost" type="button" onClick={() => setLivePanelOpen((open) => !open)}>
                  {livePanelOpen ? "Hide details" : "Show details"}
                </button>
              </div>
            </div>
            <div className="chip-row">
              <button
                className="btn"
                type="button"
                onClick={() => {
                  handleSaveProject(project.id);
                  setParams({});
                }}
              >
                Save project
              </button>
              <button className="btn ghost" type="button" onClick={() => setParams({})}>
                View overview
              </button>
            </div>
          </div>
          <div className={livePanelOpen ? "project-edit-body with-side" : "project-edit-body"}>
            {chat}
            {livePanelOpen ? (
              <aside className="card live-details">
                <h3>Live project details</h3>
                <p>
                  <strong>Name:</strong> {project.title}
                </p>
                <p>
                  <strong>Objective:</strong> {project.objective}
                </p>
                <p>
                  <strong>Stage:</strong> {project.stage}
                </p>
                <p>
                  <strong>Completion:</strong> {project.completion}%
                </p>
                <p>
                  <strong>Status:</strong> {project.status}
                </p>
                {ancestors.length ? (
                  <p>
                    <strong>Parent:</strong> {ancestors[ancestors.length - 1].title}
                  </p>
                ) : null}
                <p className="muted-line">These update as you chat with the master consultant.</p>
              </aside>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <ProjectOverview
            project={project}
            onEdit={() => setParams({ mode: "edit" })}
            onInvite={() => invite(project.id, "General")}
            onSearchFellows={() => navigate("/platform/fellows")}
          />
          <Subprojects
            projects={projects}
            items={children}
            subName={subName}
            setSubName={setSubName}
            onCreateSub={onCreateSub}
            onOpen={(id) => navigate(`/platform/projects/${id}`)}
          />
          <section className="card saved-context">
            <h3>Saved context</h3>
            <p>Delivery: {project.context?.delivery || "not set"}</p>
            <p>Address: {project.context?.address || "not set"}</p>
            <p>Scope: {project.context?.scope || "not set"}</p>
            <p>Work: {project.context?.service || "not set"}</p>
          </section>
          <BidderPanel
            project={project}
            onChangeContext={(patch) => updateProjectContext(project.id, patch)}
            onUploadPhotos={(files) => addProjectPhotos(project.id, files)}
            onSearch={() => searchProjectBidders(project.id)}
            onOutreach={(count) => outreachProject(project.id, count)}
          />
          <section className="project-chat-section">
            <h3>Master consultant</h3>
            <p className="muted-line">This chat stays on {project.title}.</p>
            {chat}
          </section>
        </>
      )}
      {mode === "edit" ? (
        <Subprojects
          projects={projects}
          items={children}
          subName={subName}
          setSubName={setSubName}
          onCreateSub={onCreateSub}
          onOpen={(id) => navigate(`/platform/projects/${id}`)}
        />
      ) : null}
    </div>
  );
}

function Breadcrumbs({ ancestors, project }) {
  return (
    <nav className="crumbs" aria-label="Project">
      <Link to="/platform/projects">Projects</Link>
      {ancestors.map((ancestor) => (
        <span key={ancestor.id} className="crumb">
          <span aria-hidden="true">/</span>
          <Link to={`/platform/projects/${ancestor.id}`}>{ancestor.title}</Link>
        </span>
      ))}
      <span className="crumb">
        <span aria-hidden="true">/</span>
        <span aria-current="page">{project.title}</span>
      </span>
    </nav>
  );
}

function Subprojects({ projects, items, subName, setSubName, onCreateSub, onOpen }) {
  return (
    <section className="subprojects">
      <div className="projects-home-head">
        <div>
          <h3>Sub-projects</h3>
          <p className="muted-line">Each sub-project is its own project, with its own consultant and nested work.</p>
        </div>
      </div>
      <form className="subproject-create" onSubmit={onCreateSub}>
        <input
          type="text"
          value={subName}
          onChange={(event) => setSubName(event.target.value)}
          placeholder="Sub-project name"
          aria-label="Sub-project name"
        />
        <button className="btn" type="submit">
          Create sub-project
        </button>
      </form>
      {items.length ? (
        <div className="project-cards">
          {items.map((child) => {
            const nested = projects.filter((item) => item.parentId === child.id).length;
            return (
              <button key={child.id} type="button" className="project-card" onClick={() => onOpen(child.id)}>
                <div className="project-card-top">
                  <strong>{child.title}</strong>
                  <span className="chip">{child.status}</span>
                </div>
                <p>{child.objective}</p>
                <div className="project-card-meta">
                  <span>{child.stage}</span>
                  <span>{child.completion}% complete</span>
                  {nested ? <span>{nested === 1 ? "1 sub-project" : `${nested} sub-projects`}</span> : null}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="muted-line">No sub-projects yet.</p>
      )}
    </section>
  );
}
