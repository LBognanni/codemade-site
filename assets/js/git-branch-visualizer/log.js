export const US = "\x1f"; // unit separator field delimiter

export function parseLog(text) {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const commits = [];
  for (const line of lines) {
    const parts = line.split(US);
    if (parts.length < 6) continue; // skip unparsable / merge-continuation lines
    const [hash, parentsRaw, refsRaw, author, date, ...subjectParts] = parts;
    if (!/^[0-9a-f]{7,40}$/i.test(hash.trim())) continue;
    const parents = parentsRaw.trim() ? parentsRaw.trim().split(/\s+/) : [];
    const refs = parseRefs(refsRaw);
    commits.push({
      hash: hash.trim(),
      parents,
      refs,
      author: author.trim(),
      date: date.trim(),
      subject: subjectParts.join(US).trim()
    });
  }
  return commits;
}

function parseRefs(raw) {
  if (!raw || !raw.trim()) return [];
  return raw.split(",").map(r => r.trim()).filter(Boolean).map(r => {
    r = r.replace(/^HEAD\s*->\s*/, "HEAD -> ");
    return r.replace(/^tag:\s*/, "tag: ");
  });
}
