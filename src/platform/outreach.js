/**
 * Bidder suggestions are public web links for the saved area and trade.
 * Confirming outreach only writes an unsent draft. Nothing is emailed.
 */

const BRANDS = [
  {
    trades: ["plumb"],
    name: "Roto-Rooter",
    url: "https://www.rotorooter.com/",
    detail: "National plumbing company. Confirm they cover this address before any real contact.",
  },
  {
    trades: ["electric"],
    name: "Mister Sparky",
    url: "https://www.mistersparky.com/",
    detail: "National electrical service. Confirm coverage for this address.",
  },
  {
    trades: ["hvac", "heat", "air"],
    name: "One Hour Heating & Air Conditioning",
    url: "https://www.onehourheatandair.com/",
    detail: "National heating and cooling service. Confirm coverage for this address.",
  },
  {
    trades: ["roof"],
    name: "Owens Corning contractor locator",
    url: "https://www.owenscorning.com/en-us/roofing/contractors",
    detail: "Locator for roofing contractors. Vinverse has not contacted anyone.",
  },
  {
    trades: ["paint"],
    name: "CertaPro Painters",
    url: "https://www.certapro.com/",
    detail: "National painting company. Confirm coverage for this address.",
  },
  {
    trades: ["handyman", "remodel", "kitchen", "bath", "general"],
    name: "Taskrabbit",
    url: "https://www.taskrabbit.com/",
    detail: "Marketplace for local help. Vinverse has not contacted anyone.",
  },
];

export function tradeFromText(text) {
  const source = String(text || "").toLowerCase();
  const table = [
    ["plumb", "plumber"],
    ["electric", "electrician"],
    ["hvac", "hvac"],
    ["roof", "roofer"],
    ["paint", "painter"],
    ["handyman", "handyman"],
    ["kitchen", "kitchen remodeler"],
    ["bath", "bathroom remodeler"],
  ];
  for (const [needle, label] of table) {
    if (source.includes(needle)) return label;
  }
  return "";
}

export function findProviders({ address = "", scope = "", title = "", trade = "" } = {}) {
  const resolvedTrade = trade.trim() || tradeFromText(`${scope} ${title}`);
  const place = address.trim();
  const query = [resolvedTrade || scope || title || "home repair", place].filter(Boolean).join(" ");
  const encoded = encodeURIComponent(query);
  const area = place || "the saved area";
  const directories = [
    {
      id: "maps",
      name: "Google Maps",
      url: `https://www.google.com/maps/search/?api=1&query=${encoded}`,
      detail: `Map results for ${query}. Browse local providers. Not contacted.`,
      contactable: false,
      area,
    },
    {
      id: "yelp",
      name: "Yelp",
      url: `https://www.yelp.com/search?find_desc=${encodeURIComponent(resolvedTrade || scope || title || "home repair")}&find_loc=${encodeURIComponent(place)}`,
      detail: `Yelp search for providers in ${area}. Not contacted.`,
      contactable: false,
      area,
    },
    {
      id: "angi",
      name: "Angi",
      url: `https://www.angi.com/search?searchQuery=${encoded}`,
      detail: `Angi directory search for ${area}. Not contacted.`,
      contactable: false,
      area,
    },
  ];
  const brands = BRANDS.filter((brand) => {
    if (!resolvedTrade) return brand.trades.includes("general");
    return brand.trades.some((needle) => resolvedTrade.toLowerCase().includes(needle) || needle.includes(resolvedTrade.split(" ")[0]));
  }).map((brand) => ({
    id: brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: brand.name,
    url: brand.url,
    detail: `${brand.detail} Area on file: ${area}.`,
    contactable: true,
    area,
  }));
  return { trade: resolvedTrade, query, providers: [...brands, ...directories] };
}

export function projectTag(projectId) {
  return `[vinverse:${projectId}]`;
}

export function buildOutreachDrafts({ project, providers, count, photoNames = [] }) {
  const contactable = (providers || []).filter((provider) => provider.contactable);
  const limit = count === "all" ? contactable.length : Math.min(Number(count) || 0, contactable.length);
  const chosen = contactable.slice(0, limit);
  const tag = projectTag(project.id);
  return chosen.map((provider) => ({
    id: `${provider.id}-${project.id}`,
    toName: provider.name,
    status: "unsent-draft",
    subject: `${tag} ${project.title} — request for a bid`,
    body: [
      tag,
      `Project id: ${project.id}`,
      "",
      `Hello ${provider.name},`,
      "",
      `We are requesting a bid for “${project.title}”.`,
      project.objective ? `Objective: ${project.objective}` : "",
      project.context?.address ? `Address: ${project.context.address}` : "",
      project.context?.scope ? `Scope: ${project.context.scope}` : "",
      project.context?.approach ? `Approach: ${project.context.approach}` : "",
      photoNames.length ? `Pictures included: ${photoNames.join(", ")}` : "Pictures included: none",
      "",
      "This is a dry-run draft. It was not sent.",
    ]
      .filter((line) => line !== "")
      .join("\n"),
    photoNames,
  }));
}
