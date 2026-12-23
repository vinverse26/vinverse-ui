import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { inviteFellow } from "../api/platform.js";
import { streamMasterReply, toGatewayMessages } from "../api/llm.js";
import { useAuth } from "../auth/AuthContext.jsx";
import {
  childrenOf,
  deriveProjectPatch,
  emptyDetails,
  globalMasterPrompt,
  makeOpenerMessages,
  newId,
  normalizeMessage,
  normalizeProject,
  projectMasterPrompt,
  rollupStatuses,
  starterProjects,
} from "./projectModel.js";
import { loadPlatformState, savePlatformState } from "./storage.js";

const ProjectsContext = createContext(null);

function loadInitialState() {
  const saved = loadPlatformState();
  if (!saved) {
    return {
      projects: rollupStatuses(starterProjects.map(normalizeProject)),
      globalMessages: makeOpenerMessages().map(normalizeMessage),
    };
  }
  return {
    projects: rollupStatuses((saved.projects || []).map(normalizeProject)),
    globalMessages: saved.globalMessages?.length
      ? saved.globalMessages.map(normalizeMessage).filter((message) => message.text.trim() || message.error)
      : makeOpenerMessages().map(normalizeMessage),
  };
}

function consultantError(err) {
  const detail = err?.message || "Unknown gateway error.";
  if (detail.startsWith("The Master Consultant could not reply")) return detail;
  return `The Master Consultant could not reply. ${detail}`;
}

export function ProjectsProvider({ children }) {
  const { user } = useAuth();
  const [initial] = useState(loadInitialState);
  const [projects, setProjects] = useState(initial.projects);
  const [globalMessages, setGlobalMessages] = useState(initial.globalMessages);
  const [draft, setDraft] = useState("");
  const [editDraft, setEditDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachTarget, setAttachTarget] = useState("new");
  const [attachExistingId, setAttachExistingId] = useState("");
  const [livePanelOpen, setLivePanelOpen] = useState(true);

  useEffect(() => {
    savePlatformState({ projects, globalMessages });
  }, [projects, globalMessages]);

  const commitProjects = useCallback((updater) => {
    setProjects((list) => {
      const next = typeof updater === "function" ? updater(list) : updater;
      return rollupStatuses(next);
    });
  }, []);

  const updateProject = useCallback(
    (id, updater) => {
      commitProjects((list) =>
        list.map((project) => {
          if (project.id !== id) return project;
          return typeof updater === "function" ? updater(project) : { ...project, ...updater };
        })
      );
    },
    [commitProjects]
  );

  async function sendGlobal() {
    const text = draft.trim();
    if (!text || sending) return;
    const userMessage = { id: newId("m"), role: "fellow", text };
    const assistantId = newId("m");
    const history = [...globalMessages, userMessage];
    setSending(true);
    setDraft("");
    setGlobalMessages((messages) => [
      ...messages,
      userMessage,
      { id: assistantId, role: "master", text: "", streaming: true },
    ]);
    try {
      const reply = await streamMasterReply({
        system: globalMasterPrompt(),
        messages: toGatewayMessages(history),
        onText: (next) => {
          setGlobalMessages((messages) =>
            messages.map((message) =>
              message.id === assistantId ? { ...message, text: next, streaming: true } : message
            )
          );
        },
      });
      setGlobalMessages((messages) =>
        messages.map((message) =>
          message.id === assistantId ? { ...message, text: reply, streaming: false, error: false } : message
        )
      );
    } catch (err) {
      const message = consultantError(err);
      setGlobalMessages((messages) =>
        messages.map((item) =>
          item.id === assistantId ? { id: assistantId, role: "master", text: message, streaming: false, error: true } : item
        )
      );
    } finally {
      setSending(false);
    }
  }

  async function sendProjectEdit(projectId) {
    const text = editDraft.trim();
    if (!text || sending || !projectId) return;
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    const userMessage = { id: newId("m"), role: "fellow", text };
    const assistantId = newId("m");
    const history = [...(project.messages || []), userMessage];
    const parent = project.parentId ? projects.find((item) => item.id === project.parentId) || null : null;
    const children = childrenOf(projects, project.id);
    setSending(true);
    setEditDraft("");
    updateProject(projectId, (current) => ({
      ...current,
      messages: [
        ...(current.messages || []),
        userMessage,
        { id: assistantId, role: "master", text: "", streaming: true },
      ],
    }));
    try {
      const reply = await streamMasterReply({
        projectId,
        system: projectMasterPrompt(project, { parent, children }),
        messages: toGatewayMessages(history),
        onText: (next) => {
          updateProject(projectId, (current) => ({
            ...current,
            messages: (current.messages || []).map((message) =>
              message.id === assistantId ? { ...message, text: next, streaming: true } : message
            ),
          }));
        },
      });
      updateProject(projectId, (current) => {
        const messages = (current.messages || []).map((message) =>
          message.id === assistantId ? { ...message, text: reply, streaming: false, error: false } : message
        );
        const patch = deriveProjectPatch(current, text, reply);
        return { ...current, ...patch, messages };
      });
    } catch (err) {
      const message = consultantError(err);
      updateProject(projectId, (current) => ({
        ...current,
        messages: (current.messages || []).map((item) =>
          item.id === assistantId ? { id: assistantId, role: "master", text: message, streaming: false, error: true } : item
        ),
      }));
    } finally {
      setSending(false);
    }
  }

  function handleCreateProject({ parentId = null, title = "" } = {}) {
    const name = title.trim();
    const full = normalizeProject({
      ...emptyDetails(),
      id: newId("p"),
      title: name || "New project",
      objective: "Define the problem with the master consultant.",
      status: "Draft",
      owner: user?.name || "You",
      parentId: parentId || null,
      messages: makeOpenerMessages(),
      saved: false,
    });
    commitProjects((list) => [full, ...list]);
    setEditDraft("");
    setLivePanelOpen(true);
    return full.id;
  }

  function handleSaveProject(projectId) {
    updateProject(projectId, (project) => ({
      ...project,
      saved: true,
      status: project.status === "Draft" ? "Active" : project.status,
    }));
  }

  function handleAttachToProject(newName = "") {
    const transcript = globalMessages.map((message) => ({ ...message, streaming: false }));
    const fellow = [...transcript].reverse().find((message) => message.role === "fellow" && !message.error);
    const master = [...transcript].reverse().find((message) => message.role === "master" && !message.error);
    if (attachTarget === "new") {
      const id = handleCreateProject({ title: newName });
      updateProject(id, (project) => ({
        ...project,
        ...(fellow ? deriveProjectPatch(project, fellow.text, master?.text || "") : {}),
        ...(newName.trim() ? { title: newName.trim() } : {}),
        messages: transcript.length ? transcript : project.messages,
      }));
      setAttachOpen(false);
      return { id, mode: "edit" };
    }
    const id = attachExistingId;
    if (!id) return null;
    updateProject(id, (project) => ({
      ...project,
      messages: [...(project.messages || []), ...transcript],
    }));
    setAttachOpen(false);
    return { id, mode: "edit" };
  }

  async function invite(projectId, expertise) {
    await inviteFellow({ projectId, expertise });
  }

  const value = useMemo(
    () => ({
      projects,
      globalMessages,
      draft,
      setDraft,
      editDraft,
      setEditDraft,
      sending,
      attachOpen,
      setAttachOpen,
      attachTarget,
      setAttachTarget,
      attachExistingId,
      setAttachExistingId,
      livePanelOpen,
      setLivePanelOpen,
      updateProject,
      sendGlobal,
      sendProjectEdit,
      handleCreateProject,
      handleSaveProject,
      handleAttachToProject,
      invite,
      getProject: (id) => projects.find((project) => project.id === id) || null,
    }),
    [
      projects,
      globalMessages,
      draft,
      editDraft,
      sending,
      attachOpen,
      attachTarget,
      attachExistingId,
      livePanelOpen,
      updateProject,
      user,
    ]
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export function useProjects() {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error("useProjects must be used within ProjectsProvider");
  return ctx;
}
