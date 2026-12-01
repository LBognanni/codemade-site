import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalize } from '../../assets/js/terraform-state-viewer/state.js';

const AWS = 'registry.terraform.io/hashicorp/aws';
const STAGING = `provider["${AWS}"].staging`;
const PROD = `provider["${AWS}"].prod`;
const STAGING_ACCOUNT = '111111111111';
const PROD_ACCOUNT = '222222222222';

test('normalizes raw v4 instances and infers accounts from modules and provider aliases', () => {
  const module = 'module.network["eu"].module.storage';
  const primary = {
    index_key: 'Blue',
    attributes: {
      bucket: 'Customer Assets',
      id: 'bucket-123',
      arn: `arn:aws:s3:eu-west-1:${STAGING_ACCOUNT}:accesspoint/assets`,
      owner_id: PROD_ACCOUNT,
      tags: { Environment: 'old' },
      tags_all: { Environment: 'Staging', ReadOnly: true },
    },
    schema_version: 0,
  };
  const items = normalize({
    version: 4,
    resources: [
      { module, mode: 'managed', type: 'aws_s3_bucket', name: 'assets', provider: STAGING,
        instances: [primary, { index_key: 0, attributes: { availability_zone: 'eu-west-2b' } }] },
      { mode: 'data', type: 'aws_caller_identity', name: 'current', provider: PROD,
        instances: [{ attributes: { account_id: PROD_ACCOUNT } }] },
      { module: 'module.logging', mode: 'managed', type: 'aws_s3_bucket', name: 'logs', provider: STAGING,
        instances: [{ attributes: { arn: 'arn:aws:s3:::logs' } }] },
      { module: 'module.archive', mode: 'managed', type: 'aws_s3_bucket', name: 'backup', provider: PROD,
        instances: [] },
      { mode: 'managed', type: 'random_id', name: 'key', provider: 'provider["registry.terraform.io/hashicorp/random"]',
        instances: [{ attributes: { id: '42' } }] },
    ],
  });

  assert.deepEqual(items.map(({ address, account, region }) => [address, account, region]), [
    [`${module}.aws_s3_bucket.assets["Blue"]`, STAGING_ACCOUNT, 'eu-west-1'],
    [`${module}.aws_s3_bucket.assets[0]`, STAGING_ACCOUNT, 'eu-west-2'],
    ['data.aws_caller_identity.current', PROD_ACCOUNT, null],
    ['module.logging.aws_s3_bucket.logs', STAGING_ACCOUNT, null],
    ['module.archive.aws_s3_bucket.backup', PROD_ACCOUNT, null],
    ['random_id.key', '(not AWS)', null],
  ]);
  assert.equal(items[0].module, module);
  assert.equal(items[0].provider, 'provider.aws.staging');
  assert.deepEqual(items[0].raw, { ...primary, module, provider: STAGING });
  assert.equal(items[0].fname, 'Customer Assets');
  assert.deepEqual(items[0].tags, { Environment: 'Staging', ReadOnly: 'true' });
  assert.equal(items[2].mode, 'data');
  assert.equal(items[2].module, '(root)');
  assert.equal(items[2].provider, 'provider.aws.prod');
  assert.deepEqual(items[4].attrs, {});
  assert.deepEqual(items[4].tags, {});
});

test('walks terraform show -json modules and leaves ambiguous cross-module accounts unknown', () => {
  const nested = 'module.services[0].module.api["blue"]';
  const root = {
    address: 'data.aws_caller_identity.current', mode: 'data', type: 'aws_caller_identity', name: 'current',
    provider_name: AWS, values: { account_id: STAGING_ACCOUNT, region: 'us-east-1' },
  };
  const service = {
    address: `${nested}.aws_iam_role.service[0]`, mode: 'managed', type: 'aws_iam_role', name: 'service',
    provider_name: AWS, values: { role_arn: `arn:aws:iam::${PROD_ACCOUNT}:role/api`, tags: { Name: 'Api Service' } },
  };
  const sameModule = {
    address: `${nested}.aws_s3_bucket.assets["thumbs"]`, mode: 'managed', type: 'aws_s3_bucket', name: 'assets',
    provider_name: AWS, values: {},
  };
  const ambiguous = {
    address: 'module.archive.aws_s3_bucket.backup', mode: 'managed', type: 'aws_s3_bucket', name: 'backup',
    provider_name: AWS, values: {},
  };
  const items = normalize({
    format_version: '1.0',
    values: {
      root_module: {
        resources: [root],
        child_modules: [
          { address: 'module.services[0]', child_modules: [{ address: nested, resources: [service, sameModule] }] },
          { address: 'module.archive', resources: [ambiguous] },
        ],
      },
    },
  });

  assert.deepEqual(items.map(({ address, module, account }) => [address, module, account]), [
    [root.address, '(root)', STAGING_ACCOUNT],
    [service.address, nested, PROD_ACCOUNT],
    [sameModule.address, nested, PROD_ACCOUNT],
    [ambiguous.address, 'module.archive', 'unknown'],
  ]);
  assert.equal(items[0].region, 'us-east-1');
  assert.equal(items[1].provider, AWS);
  assert.equal(items[1].fname, 'Api Service');
  assert.deepEqual(items[1].tags, { Name: 'Api Service' });
  assert.deepEqual(items[1].raw, service);
});

test('falls back to the sole account when an AWS provider alias has no known account', () => {
  const items = normalize({
    version: 4,
    resources: [
      { mode: 'managed', type: 'aws_vpc', name: 'main', provider: STAGING,
        instances: [{ attributes: { owner_id: STAGING_ACCOUNT } }] },
      { mode: 'managed', type: 'aws_s3_bucket', name: 'logs', provider: PROD,
        instances: [{ attributes: { arn: 'arn:aws:s3:::logs' } }] },
    ],
  });
  assert.equal(items[1].account, STAGING_ACCOUNT);
});

test('distinguishes empty supported states from unsupported input', () => {
  assert.deepEqual(normalize({ version: 4, resources: [] }), []);
  assert.deepEqual(normalize({ format_version: '1.0', values: { root_module: {} } }), []);
  assert.throws(() => normalize({ values: {} }), /doesn't look like a Terraform state/);
});
