import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { join } from 'path';

import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as event_sources from 'aws-cdk-lib/aws-lambda-event-sources';

export interface LambdaStackProps extends StackProps {
  bucketName: string;
  plotBucketName: string;
  tableName: string;
  sizeSqsQueueArn: string;
  logSqsQueueArn: string;
}

export class LambdaStack extends Stack {
    public readonly driverLambda: lambda.Function;
    public readonly sizeTrackingLambda: lambda.Function;
    public readonly plottingLambda: lambda.Function;
    public readonly logLambda: lambda.Function;

    constructor(scope: Construct, id: string, props: LambdaStackProps) {
        super(scope, id, props);

        const bucketName = props.bucketName;
        const plotBucketName = props.plotBucketName;
        const tableName = props.tableName;
        const sizeSqsQueueArn = props.sizeSqsQueueArn;
        const logSqsQueueArn = props.logSqsQueueArn;

        // deploy size-tracking lambda
        this.sizeTrackingLambda = new lambda.Function(this, 'size-tracking-lambda', {
            runtime: lambda.Runtime.PYTHON_3_11,
            handler: 'sizetracking.lambda_handler',
            code: lambda.Code.fromAsset(join(__dirname, '../lambdas')),
            environment: { 
                TABLE_NAME: tableName,
                BUCKET_NAME: bucketName,
            },
            timeout: Duration.seconds(30),
        });

        // set permissions: AmazonS3ReadOnlyAccess + AmazonDynamoDBFullAccess
        this.sizeTrackingLambda.addToRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                's3:GetObject',
                's3:ListBucket',
                's3:GetBucketLocation',
                'dynamodb:*'
            ],
            resources: ['*'],
        }));

        // allow SizeTrackingLambda to be triggered by SizeTrackingQueue 
        const sizeSqsQueue = sqs.Queue.fromQueueArn(this, 'ImportedSizeQueue', sizeSqsQueueArn);
        this.sizeTrackingLambda.addEventSource(new event_sources.SqsEventSource(sizeSqsQueue));
        sizeSqsQueue.grantConsumeMessages(this.sizeTrackingLambda);



        // deploy plotting lambda
        this.plottingLambda = new lambda.Function(this, 'plotting-lambda', {
            runtime: lambda.Runtime.PYTHON_3_11,
            handler: 'plotting.lambda_handler',
            code: lambda.Code.fromAsset(join(__dirname, '../lambdas')),
            environment: { 
                TABLE_NAME: tableName, 
                BUCKET_NAME: bucketName,
                PLOT_BUCKET_NAME: plotBucketName,
                MAX_SIZE_INDEX_NAME: 'BucketSizeIndex',
            }, 
            timeout: Duration.seconds(15),
        });

        // set permissions: AmazonS3FullAccess + AmazonDynamoDBReadOnlyAccess
        this.plottingLambda.addToRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
            's3:*',
            'dynamodb:GetItem',
            'dynamodb:Query',
            'dynamodb:scan',
            'dynamodb:DescribeTable',
            ],
            resources: ['*'],
        }));

        // add layers
        const myLayer = lambda.LayerVersion.fromLayerVersionArn(this, 'my-external-layer', 'arn:aws:lambda:us-east-2:592858827528:layer:matplotlib-layer-new:4');
        this.plottingLambda.addLayers(myLayer);


        
        // Create a restapi for plotting lambda
        const api = new apigateway.RestApi(this, 'plotting-api');

        // create a resource named plot
        const plot = api.root.addResource('plot');

        // add a get method, Integrate Lambda function, Use Lambda Proxy integration
        plot.addMethod('GET', new apigateway.LambdaIntegration(this.plottingLambda, {
          proxy: true,
        }));

        // Create deployment and stage
        const deployment = new apigateway.Deployment(this, 'Deployment', { api });
        const stage = new apigateway.Stage(this, 'Stage', { deployment, stageName: 'test', });
        api.deploymentStage = stage;
        const url = `${api.url}plot`;



        // deploy driver lambda
        this.driverLambda = new lambda.Function(this, 'driver-lambda', {
            runtime: lambda.Runtime.PYTHON_3_11,
            handler: 'driver.lambda_handler',
            code: lambda.Code.fromAsset(join(__dirname, '../lambdas')),
            environment: { 
                BUCKET_NAME: bucketName,
                PLOTTING_API_URL: url,
            },
            timeout: Duration.seconds(240),
        });
        
        // set permissions: AmazonS3FullAccess
        this.driverLambda.addToRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: ['s3:*','lambda:InvokeFunction'],
            resources: ['*'],
        }));



        // deploy log lambda
        this.logLambda = new lambda.Function(this, 'log-lambda', {
            functionName: 'my-log-lambda',
            runtime: lambda.Runtime.PYTHON_3_11,
            handler: 'log.lambda_handler',
            code: lambda.Code.fromAsset(join(__dirname, '../lambdas')),
            environment: { 
                LOG_GROUP_NAME: `/aws/lambda/my-log-lambda`
            },
            timeout: Duration.seconds(15),
        });

        // set permissions: 
        this.logLambda.addToRolePolicy(new iam.PolicyStatement({
            actions: ['logs:FilterLogEvents'],
            resources: ['*'],
        }));
       
        // allow log lambda to be triggered by log sqs queue
        const logSqsQueue = sqs.Queue.fromQueueArn(this, 'ImportedLogQueue', logSqsQueueArn);
        this.logLambda.addEventSource(new event_sources.SqsEventSource(logSqsQueue));
        logSqsQueue.grantConsumeMessages(this.logLambda);
  }
}