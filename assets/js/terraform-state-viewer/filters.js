export const NONE = "\u0000none";

function tagValue(item, key) {
  const value = item.tags[key];
  return value === undefined ? NONE : value;
}

function isDataSource(item) {
  return item.mode === "data";
}

export function countDataSources(items) {
  return items.filter(isDataSource).length;
}

function visibleResources(items, showData) {
  return showData ? items : items.filter((item) => !isDataSource(item));
}

function resourceMatcher({ filters, tagFilters, query }, { skipDimension, skipTagKey } = {}) {
  const dimensions = Object.entries(filters).filter(([key]) => key !== skipDimension);
  const tags = Object.entries(tagFilters).filter(([key, selected]) => key !== skipTagKey && selected.size);
  const needle = query.trim().toLowerCase();

  return (item) => dimensions.every(([key, selected]) => selected.has(item[key]))
    && tags.every(([key, selected]) => selected.has(tagValue(item, key)))
    && (!needle || item.search.includes(needle));
}

export function filterResources(items, selections) {
  const visible = visibleResources(items, selections.showData);
  const resources = visible.filter(resourceMatcher(selections));
  resources.sort((a, b) => a.address.localeCompare(b.address));
  return { resources, total: visible.length };
}

function compareTagValues(a, b) {
  if (a === NONE) return 1;
  if (b === NONE) return -1;
  return a.localeCompare(b);
}

function sortOptions(counts, compare = (a, b) => a.localeCompare(b)) {
  const options = [...counts].map(([value, count]) => ({ value, count }));
  return options.sort((a, b) => b.count - a.count || compare(a.value, b.value));
}

// Include options with zero matches so the sidebar always shows the visible inventory.
function facetCounts(items, selections, valueOf, skip) {
  const matches = resourceMatcher(selections, skip);
  const counts = new Map();
  for (const item of visibleResources(items, selections.showData)) {
    const value = valueOf(item);
    counts.set(value, (counts.get(value) || 0) + Number(matches(item)));
  }
  return counts;
}

export function dimensionOptions(items, dimension, selections) {
  return sortOptions(facetCounts(items, selections, (item) => item[dimension], { skipDimension: dimension }));
}

export function tagValueOptions(items, key, selections) {
  const counts = facetCounts(items, selections, (item) => tagValue(item, key), { skipTagKey: key });
  return sortOptions(counts, compareTagValues).map((option) => ({
    ...option,
    label: option.value === NONE ? "(not set)" : option.value,
  }));
}

// Tag key totals describe the visible inventory, independent of resource filters.
export function tagKeyOptions(items, showData) {
  const counts = new Map();
  for (const item of visibleResources(items, showData)) {
    for (const key of Object.keys(item.tags)) counts.set(key, (counts.get(key) || 0) + 1);
  }
  return sortOptions(counts);
}

export function searchOptions(options, query, selectedKeys = {}) {
  const needle = query.toLowerCase();
  if (!needle) return options;
  return options.filter(({ value, label = value }) => label.toLowerCase().includes(needle) || selectedKeys[value]?.size);
}
