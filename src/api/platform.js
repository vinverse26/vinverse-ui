import { api } from "./client.js";
import { streamMasterReply, toGatewayMessages } from "./llm.js";
import { globalMasterPrompt } from "../platform/projectModel.js";

/**
 * Non-streaming wrapper. The platform chat calls streamMasterReply directly
 * so tokens can render as they arrive. This still talks to the gateway and
 * does not substitute a canned reply.
 */
export async function sendMasterMessage({ projectId, message, history, system }) {
  const messages = toGatewayMessages([...(history || []), { role: "fellow", text: message }]);
  const result = await streamMasterReply({
    projectId,
    system: system || globalMasterPrompt(),
    messages,
  });
  return result.text;
}

export function createProject(payload = {}) {
  return {
    id: payload.id || `p-${Date.now().toString(36)}`,
    title: payload.title?.trim() || "New project",
    objective: payload.objective?.trim() || "Define the problem with the master consultant.",
    status: payload.status || "Draft",
    owner: payload.owner || "You",
    parentId: payload.parentId || null,
  };
}

export async function inviteFellow(payload) {
  await api.request("/projects/invite", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return { ok: true };
}
