#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { InfraStack } from '../lib/infra-stack';
import { LambdaStack } from '../lib/lambda-stack';
import { AlarmStack } from '../lib/alarm-stack';

const app = new cdk.App();

const infraStack = new InfraStack(app, 'InfraStack', {});
const bucket = infraStack.bucket;
const plotBucket = infraStack.plotBucket;
const table = infraStack.table;
const sizeSqsQueue = infraStack.sizeSqsQueue;
const logSqsQueue = infraStack.logSqsQueue;

const lambdaStack = new LambdaStack(app, 'LambdaStack', {
  bucketName: bucket.bucketName,
  plotBucketName: plotBucket.bucketName,
  tableName: table.tableName,
  sizeSqsQueueArn: sizeSqsQueue.queueArn,
  logSqsQueueArn: logSqsQueue.queueArn,
});

new AlarmStack(app, 'AlarmStack', {
  logFunction: lambdaStack.logLambda,
  bucketName: bucket.bucketName,
});