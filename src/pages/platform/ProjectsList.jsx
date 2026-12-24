import { useNavigate } from "react-router-dom";
import { childrenOf } from "../../platform/projectModel.js";
import { useProjects } from "../../platform/ProjectsContext.jsx";

export default function ProjectsList() {
  const navigate = useNavigate();
  const { projects, handleCreateProject } = useProjects();
  const roots = projects.filter((project) => !project.parentId);

  function onCreate() {
    const id = handleCreateProject();
    navigate(`/platform/projects/${id}?mode=edit`);
  }

  return (
    <div className="projects-home">
      <div className="projects-home-head">
        <div>
          <h2>Projects</h2>
          <p className="lede">All of your engagements in one place.</p>
        </div>
        <button className="btn" type="button" onClick={onCreate}>
          Create a new project
        </button>
      </div>
      <div className="project-cards">
        {roots.map((project) => {
          const childCount = childrenOf(projects, project.id).length;
          return (
            <button
              key={project.id}
              type="button"
              className="project-card"
              onClick={() => navigate(`/platform/projects/${project.id}`)}
            >
              <div className="project-card-top">
                <strong>{project.title}</strong>
                <span className="chip">{project.status}</span>
              </div>
              <p>{project.objective}</p>
              <div className="project-card-meta">
                <span>{project.stage}</span>
                <span>{project.completion}% complete</span>
                {childCount ? <span>{childCount === 1 ? "1 sub-project" : `${childCount} sub-projects`}</span> : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
