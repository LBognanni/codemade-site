import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NONE,
  countDataSources,
  dimensionOptions,
  filterResources,
  searchOptions,
  tagKeyOptions,
  tagValueOptions,
} from '../../assets/js/terraform-state-viewer/filters.js';
import { normalize } from '../../assets/js/terraform-state-viewer/state.js';

const PRIMARY = '111111111111';
const SECONDARY = '222222222222';

function resource(name, {
  account = PRIMARY, module = 'module.web', type = 'aws_subnet', mode = 'managed',
  tags = { Env: 'prod', Team: 'core' }, id = 'needle', ...attributes
} = {}) {
  return {
    name, module, mode, type, provider: 'provider["registry.terraform.io/hashicorp/aws"]',
    instances: [{ attributes: { account_id: account, tags, id, ...attributes } }],
  };
}

const items = normalize({
  version: 4,
  resources: [
    resource('other_account', { account: SECONDARY }),
    resource('other_module', { module: 'module.ops' }),
    resource('other_type', { type: 'aws_s3_bucket' }),
    resource('other_team', { tags: { Env: 'prod', Team: 'edge' } }),
    resource('not_searched', { id: 'unrelated' }),
    resource('missing_env', { tags: { Team: 'core' } }),
    resource('empty_env', { tags: { Env: '', Team: 'core' } }),
    resource('stage', { tags: { Env: 'stage', Team: 'core' } }),
    resource('match'),
    resource('look_up', { mode: 'data', type: 'aws_caller_identity', tags: { Env: 'prod', Team: 'core', DataOnly: true } }),
  ],
});

function selections(overrides = {}) {
  return {
    filters: { account: new Set([PRIMARY]), type: new Set(['aws_subnet']), module: new Set(['module.web']) },
    tagFilters: { Env: new Set(['prod']), Team: new Set(['core']) },
    query: '  NEEDLE ',
    showData: false,
    ...overrides,
  };
}

function counts(options) {
  return options.map(({ value, count }) => [value, count]);
}

test('matches across facets, ORs values within a facet, and distinguishes missing tags from empty values', () => {
  const result = filterResources(items, selections());
  assert.deepEqual(result.resources.map(({ name }) => name), ['match']);
  assert.equal(result.total, 9);

  const byTags = { Env: new Set(['prod', NONE]), Team: new Set(['core']), Unselected: new Set() };
  assert.deepEqual(filterResources(items, selections({ tagFilters: byTags })).resources.map(({ name }) => name), [
    'match', 'missing_env',
  ]);
  byTags.Env = new Set(['']);
  assert.deepEqual(filterResources(items, selections({ tagFilters: byTags })).resources.map(({ name }) => name), ['empty_env']);

  const { filters } = selections();
  filters.type.add('aws_s3_bucket');
  assert.deepEqual(filterResources(items, selections({ filters })).resources.map(({ name }) => name), ['other_type', 'match']);
  filters.account.clear();
  assert.deepEqual(filterResources(items, selections({ filters })).resources, []);
});

test('counts each dimension ignoring its own selection while respecting tags, search, and other dimensions', () => {
  assert.deepEqual(counts(dimensionOptions(items, 'account', selections())), [[PRIMARY, 1], [SECONDARY, 1]]);
  assert.deepEqual(counts(dimensionOptions(items, 'type', selections())), [['aws_s3_bucket', 1], ['aws_subnet', 1]]);
  assert.deepEqual(counts(dimensionOptions(items, 'module', selections())), [['module.ops', 1], ['module.web', 1]]);
});

test('counts tag values ignoring only their own key selection, keeping zero-count and missing options', () => {
  assert.deepEqual(counts(tagValueOptions(items, 'Env', selections())), [
    ['', 1], ['prod', 1], ['stage', 1], [NONE, 1],
  ]);
  const { tagFilters } = selections();
  tagFilters.Team = new Set(['edge']);
  assert.deepEqual(counts(tagValueOptions(items, 'Env', selections({ tagFilters }))), [
    ['prod', 1], ['', 0], ['stage', 0], [NONE, 0],
  ]);
  assert.deepEqual(counts(tagValueOptions(items, 'Team', selections())), [['core', 1], ['edge', 1]]);
});

test('the data source toggle changes the resource and option inventory without bypassing filters', () => {
  assert.equal(countDataSources(items), 1);
  assert.deepEqual(counts(tagKeyOptions(items, false)), [['Team', 9], ['Env', 8]]);
  assert.deepEqual(counts(tagKeyOptions(items, true)), [['Team', 10], ['Env', 9], ['DataOnly', 1]]);
  const { filters } = selections();
  filters.type.add('aws_caller_identity');
  const withData = selections({ showData: true, filters });
  assert.deepEqual(counts(dimensionOptions(items, 'type', withData)), [
    ['aws_caller_identity', 1], ['aws_s3_bucket', 1], ['aws_subnet', 1],
  ]);
  const result = filterResources(items, withData);
  assert.equal(result.total, 10);
  assert.deepEqual(result.resources.map(({ name }) => name), ['match', 'look_up']);
  assert.deepEqual(filterResources(items, { ...withData, query: 'look_up', showData: false }).resources, []);
});

test('searches address, friendly name, ID, ARN and tags without searching unrelated attributes', () => {
  const [item] = normalize({
    version: 4,
    resources: [resource('core', {
      name: 'Internal Network', id: 'subnet-123', arn: `arn:aws:ec2:us-east-1:${PRIMARY}:subnet/xyz`,
      tags: { Env: 'Team Blue' }, description: 'Not indexed',
    })],
  });
  const options = { filters: {}, tagFilters: {}, showData: false };
  for (const query of [' module.WEB.aws_subnet.core ', 'INTERNAL NETWORK', 'subnet-123', 'subnet/xyz', 'TEAM BLUE', '  ']) {
    assert.deepEqual(filterResources([item], { ...options, query }).resources, [item], query);
  }
  assert.deepEqual(filterResources([item], { ...options, query: 'Not indexed' }).resources, []);
});

test('sidebar search is case insensitive, uses the missing value label, and keeps selected tag keys visible', () => {
  assert.deepEqual(counts(searchOptions(dimensionOptions(items, 'type', selections()), 'BUCKET')), [['aws_s3_bucket', 1]]);
  assert.deepEqual(searchOptions(tagValueOptions(items, 'Env', selections()), 'NOT SET'), [
    { value: NONE, label: '(not set)', count: 1 },
  ]);
  const { tagFilters } = selections();
  tagFilters.Team.clear();
  assert.deepEqual(counts(searchOptions(tagKeyOptions(items, true), 'DATA', tagFilters)), [
    ['Env', 9], ['DataOnly', 1],
  ]);
});
