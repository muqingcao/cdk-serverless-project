import { Stack, StackProps, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';

import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';

export class InfraStack extends Stack {

  // expose the s3 bucket, dynamodb table, sqs queue and sns topic to the main function
  public readonly bucket: s3.Bucket;
  public readonly plotBucket: s3.Bucket;
  public readonly table: dynamodb.Table;
  private snsTopic: sns.Topic;
  public readonly sizeSqsQueue: sqs.Queue;
  public readonly logSqsQueue: sqs.Queue;

  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    // create S3 bucket
    this.bucket = new s3.Bucket(this, 'muqingTestBucket', {
      bucketName: 'muqing-test-bucket',
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // create another S3 bucket to store the plot
    this.plotBucket = new s3.Bucket(this, 'muqingPlotBucket', {
      bucketName: 'muqing-plot-bucket',
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // create SNS Topic and SQS Queues
    this.snsTopic = new sns.Topic(this, 'S3EventTopic');
    this.sizeSqsQueue = new sqs.Queue(this, 'TrackingSizeQueue');
    this.logSqsQueue = new sqs.Queue(this, 'LogQueue');

    // both queues subscribe to the SNS topic
    this.snsTopic.addSubscription(new subs.SqsSubscription(this.sizeSqsQueue));
    this.snsTopic.addSubscription(new subs.SqsSubscription(this.logSqsQueue));

    

    // configure S3 bucket to send the create and delete event notifications to the SNS topic
    this.bucket.addEventNotification(s3.EventType.OBJECT_CREATED, new s3n.SnsDestination(this.snsTopic));
    this.bucket.addEventNotification(s3.EventType.OBJECT_REMOVED, new s3n.SnsDestination(this.snsTopic));
    
    // create DynamoDB Table
    this.table = new dynamodb.Table(this, 'muqingTable', {
      tableName: 'S3-object-size-history',
      partitionKey: { name: 'BucketName', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'Timestamp', type: dynamodb.AttributeType.NUMBER },
      billingMode: dynamodb.BillingMode.PROVISIONED,
      readCapacity: 5,
      writeCapacity: 5,
      removalPolicy: RemovalPolicy.DESTROY,
    });

    // add global secondary index
    this.table.addGlobalSecondaryIndex({
      indexName: 'BucketSizeIndex',
      partitionKey: { name: 'BucketName', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'TotalSize', type: dynamodb.AttributeType.NUMBER },
      projectionType: dynamodb.ProjectionType.ALL,
    });
  }
}