const ARN_RE = /^arn:aws[a-z-]*:[a-z0-9-]+:([a-z0-9-]*):(\d{12}):/;
const ACCT_RE = /^\d{12}$/;

function friendlyName(attrs) {
  for (const key of ["bucket", "name", "function_name", "identifier", "cluster_identifier", "domain_name", "family", "id"]) {
    if (typeof attrs[key] === "string" && attrs[key]) return attrs[key];
  }
  return typeof attrs.tags?.Name === "string" ? attrs.tags.Name : "";
}

function detectAccountRegion(attrs) {
  let account = null;
  let region = null;
  if (!attrs || typeof attrs !== "object") return { account, region };

  if (typeof attrs.arn === "string") {
    const match = attrs.arn.match(ARN_RE);
    if (match) {
      region = match[1] || null;
      account = match[2];
    }
  }
  if (!account && typeof attrs.owner_id === "string" && ACCT_RE.test(attrs.owner_id)) account = attrs.owner_id;
  if (!account && typeof attrs.account_id === "string" && ACCT_RE.test(attrs.account_id)) account = attrs.account_id;
  if (!account) {
    for (const value of Object.values(attrs)) {
      if (typeof value !== "string") continue;
      const match = value.match(ARN_RE);
      if (match) {
        account = match[2];
        region = region || match[1] || null;
        break;
      }
    }
  }
  if (!region) {
    if (typeof attrs.region === "string") region = attrs.region;
    else if (typeof attrs.availability_zone === "string") region = attrs.availability_zone.replace(/[a-z]$/, "");
  }
  return { account, region };
}

function tagsOf(attrs) {
  const tags = attrs.tags_all || attrs.tags;
  return tags && typeof tags === "object" ? tags : null;
}

function formatIndex(index) {
  if (index === undefined || index === null) return "";
  return typeof index === "number" ? `[${index}]` : `["${index}"]`;
}

// Many resources don't carry their account (S3 ARNs have none, many resources have no ARN
// at all), so infer it from the resources that do. Each resource belongs to one provider
// configuration, and a provider configuration talks to one account, so:
//   1. use the account found in the resource's own attributes (ARN, owner_id, account_id)
//   2. else the most common account among resources with the same provider + module
//   3. else the most common account for the same provider. Raw state keeps provider aliases
//      (aws.staging), so this is reliable there; `terraform show -json` drops them, so there
//      we only trust it when that provider only ever saw one account
//   4. else the only account in the whole state, if there is just one
function resolveAccounts(items, providerHasAlias) {
  const tally = (map, key, account) => {
    const counts = map.get(key) || new Map();
    counts.set(account, (counts.get(account) || 0) + 1);
    map.set(key, counts);
  };
  const top = (counts) => counts && [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const byGroup = new Map();
  const byProvider = new Map();
  const found = new Set();

  for (const item of items) {
    const { account, region } = detectAccountRegion(item.attrs);
    item.account = account;
    item.region = region;
    if (!account) continue;
    found.add(account);
    tally(byGroup, item.provider + "|" + item.module, account);
    tally(byProvider, item.provider, account);
  }

  for (const item of items) {
    if (item.account) continue;
    if (!/aws/.test(item.provider)) {
      item.account = "(not AWS)";
      continue;
    }
    const group = byGroup.get(item.provider + "|" + item.module);
    const provider = byProvider.get(item.provider);
    item.account = top(group)
      || (provider && (providerHasAlias || provider.size === 1) ? top(provider) : null)
      || (found.size === 1 ? [...found][0] : "unknown");
  }
}

// Accepts raw state (v4) or `terraform show -json` output.
export function normalize(json) {
  const items = [];
  const isRawState = Array.isArray(json.resources);
  if (isRawState) {
    for (const resource of json.resources) {
      const provider = (resource.provider || "")
        .replace(/^provider\[".*\/([^/"]+)"\]/, "provider.$1")
        .replace(/^provider\["(.*)"\]/, "$1");
      const instances = resource.instances && resource.instances.length ? resource.instances : [{}];
      const modulePath = resource.module || "";
      const base = (modulePath ? modulePath + "." : "")
        + (resource.mode === "data" ? "data." : "") + resource.type + "." + resource.name;
      for (const instance of instances) {
        items.push({
          address: base + formatIndex(instance.index_key),
          mode: resource.mode,
          type: resource.type,
          name: resource.name,
          module: modulePath.length ? modulePath : "(root)",
          provider,
          attrs: instance.attributes || {},
          raw: { ...instance, module: modulePath || undefined, provider: resource.provider },
        });
      }
    }
  } else if (json.values && json.values.root_module) {
    const walk = (module) => {
      for (const resource of module.resources || []) {
        const modulePrefix = resource.address.match(/^((?:module\.[^.]+(?:\[[^\]]*\])?\.)+)/);
        items.push({
          address: resource.address,
          mode: resource.mode,
          type: resource.type,
          name: resource.name,
          module: modulePrefix ? modulePrefix[0].replace(/\.$/, "") : "(root)",
          provider: resource.provider_name || "",
          attrs: resource.values || {},
          raw: resource,
        });
      }
      for (const child of module.child_modules || []) walk(child);
    };
    walk(json.values.root_module);
  } else {
    throw new Error("This doesn't look like a Terraform state (no \"resources\" array found).");
  }

  resolveAccounts(items, isRawState);
  for (const item of items) {
    const tags = tagsOf(item.attrs);
    item.fname = friendlyName(item.attrs);
    item.tags = {};
    for (const key of Object.keys(tags || {})) item.tags[key] = String(tags[key]);
    item.search = (item.address + " " + item.fname + " " + (item.attrs.id || "") + " "
      + (item.attrs.arn || "") + " " + JSON.stringify(tags || "")).toLowerCase();
  }
  return items;
}
