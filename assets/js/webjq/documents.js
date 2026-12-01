function stringEnd(text, start) {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '"') return i + 1;
  }
  return text.length;
}

function valueEnd(text, start) {
  if (text[start] === '"') return stringEnd(text, start);
  if (text[start] !== '{' && text[start] !== '[') {
    let i = start + 1;
    while (i < text.length && !/[\s{\["]/.test(text[i])) i++;
    return i;
  }

  let depth = 1;
  for (let i = start + 1; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      i = stringEnd(text, i) - 1;
    } else if (char === '{' || char === '[') {
      depth++;
    } else if (char === '}' || char === ']') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return text.length;
}

function parseStream(text) {
  const docs = [];
  let start = 0;
  while (start < text.length) {
    if (/\s/.test(text[start])) {
      start++;
      continue;
    }
    const end = valueEnd(text, start);
    try { docs.push(JSON.parse(text.slice(start, end))); }
    catch { return null; }
    start = end;
  }
  return docs.length > 1 ? docs : null;
}

export function parseDocs(text) {
  const input = text.trim();
  if (!input) throw new Error('Nothing to parse — paste some JSON first.');
  try {
    return [JSON.parse(input)];
  } catch (error) {
    const docs = parseStream(input);
    if (docs) return docs;
    throw error;
  }
}
