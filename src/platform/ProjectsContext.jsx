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
import { useAppState } from "./AppState.jsx";
import { compressImage } from "./photos.js";
import { choicesFromText } from "./choices.js";
import { contextBlock, mergeMemory, learnFromText, messageAsksForPhotos } from "./contextMemory.js";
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

function finishReply(result) {
  const choices = result.choices?.length ? result.choices : choicesFromText(result.text);
  return {
    text: result.text,
    choices,
    asksForPhotos: messageAsksForPhotos(result.text),
    usage: result.usage,
  };
}

export function ProjectsProvider({ children }) {
  const { user } = useAuth();
  const { preferences, updatePreferences, recordUsage } = useAppState();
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

  function remember(text, projectId) {
    const learned = learnFromText(text);
    if (!learned.approach && !learned.address && !learned.scope && !learned.note) return preferences;
    const next = mergeMemory(
      {
        approach: preferences.approach,
        address: preferences.address,
        scope: preferences.scope,
        notes: preferences.notes,
      },
      learned
    );
    updatePreferences(next);
    if (projectId) {
      updateProject(projectId, (project) => ({
        ...project,
        context: mergeMemory(project.context, learned),
      }));
    }
    return { ...preferences, ...next };
  }

  async function sendGlobal(preset) {
    const text = String(preset ?? draft).trim();
    if (!text || sending) return;
    const userMessage = { id: newId("m"), role: "fellow", text };
    const assistantId = newId("m");
    const history = [...globalMessages, userMessage];
    const remembered = remember(text);
    setSending(true);
    setDraft("");
    setGlobalMessages((messages) => [
      ...messages,
      userMessage,
      { id: assistantId, role: "master", text: "", streaming: true },
    ]);
    try {
      const result = await streamMasterReply({
        system: globalMasterPrompt(contextBlock({ preferences: remembered })),
        messages: toGatewayMessages(history),
        onText: (next) => {
          setGlobalMessages((messages) =>
            messages.map((message) =>
              message.id === assistantId ? { ...message, text: next, streaming: true } : message
            )
          );
        },
      });
      const finished = finishReply(result);
      recordUsage(finished.usage);
      setGlobalMessages((messages) =>
        messages.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                text: finished.text,
                streaming: false,
                error: false,
                choices: finished.choices,
                asksForPhotos: finished.asksForPhotos,
              }
            : message
        )
      );
    } catch (err) {
      recordUsage(null);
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

  async function sendProjectEdit(projectId, preset) {
    const text = String(preset ?? editDraft).trim();
    if (!text || sending || !projectId) return;
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    const userMessage = { id: newId("m"), role: "fellow", text };
    const assistantId = newId("m");
    const history = [...(project.messages || []), userMessage];
    const parent = project.parentId ? projects.find((item) => item.id === project.parentId) || null : null;
    const children = childrenOf(projects, project.id);
    const remembered = remember(text, projectId);
    const projectForPrompt = {
      ...project,
      context: mergeMemory(project.context, learnFromText(text)),
    };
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
      const result = await streamMasterReply({
        projectId,
        system: projectMasterPrompt(projectForPrompt, {
          parent,
          children,
          extra: contextBlock({ preferences: remembered, project: projectForPrompt }),
        }),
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
      const finished = finishReply(result);
      recordUsage(finished.usage);
      updateProject(projectId, (current) => {
        const messages = (current.messages || []).map((message) =>
          message.id === assistantId
            ? {
                ...message,
                text: finished.text,
                streaming: false,
                error: false,
                choices: finished.choices,
                asksForPhotos: finished.asksForPhotos,
              }
            : message
        );
        const patch = deriveProjectPatch(current, text, finished.text);
        return { ...current, ...patch, messages };
      });
    } catch (err) {
      recordUsage(null);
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

  async function readPhotos(fileList) {
    const files = [...(fileList || [])].filter((file) => file.type.startsWith("image/")).slice(0, 6);
    const photos = [];
    for (const file of files) {
      const dataUrl = await compressImage(file);
      photos.push({ id: newId("img"), name: file.name, dataUrl });
    }
    return photos;
  }

  async function addProjectPhotos(projectId, fileList) {
    const photos = await readPhotos(fileList);
    if (!photos.length || !projectId) return;
    updateProject(projectId, (project) => ({
      ...project,
      photos: [...(project.photos || []), ...photos].slice(-6),
    }));
  }

  function updateProjectContext(projectId, patch) {
    updateProject(projectId, (project) => ({
      ...project,
      context: mergeMemory(project.context, patch),
    }));
    updatePreferences(mergeMemory(preferences, patch));
  }

  function saveOutreach(projectId, outreach) {
    updateProject(projectId, { outreach });
  }

  async function addLoosePhotos(fileList) {
    const photos = await readPhotos(fileList);
    if (!photos.length) return;
    updatePreferences({ photos: [...(preferences.photos || []), ...photos].slice(-6) });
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
      addProjectPhotos,
      updateProjectContext,
      saveOutreach,
      addLoosePhotos,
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
      preferences,
      updatePreferences,
      recordUsage,
    ]
  );

  return <ProjectsContext.Provider value={value}>{children}</ProjectsContext.Provider>;
}

export function useProjects() {
  const ctx = useContext(ProjectsContext);
  if (!ctx) throw new Error("useProjects must be used within ProjectsProvider");
  return ctx;
}
