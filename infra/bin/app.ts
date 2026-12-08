import * as cdk from 'aws-cdk-lib';
import { OurSpaceStack } from '../lib/stack';

const app = new cdk.App();
new OurSpaceStack(app, 'OurSpace', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'eu-west-1' },
});
