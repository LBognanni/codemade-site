import { dump } from 'js-yaml';

export function convertJsonToYaml(input) {
  const text = input.trim();
  if (!text) return '';

  return dump(JSON.parse(text), { indent: 2, lineWidth: -1 });
}
