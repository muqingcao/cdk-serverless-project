import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { join } from 'path';
import * as iam from 'aws-cdk-lib/aws-iam';

export interface AlarmStackProps extends StackProps {
  logFunction: lambda.IFunction;
  bucketName: string;
}

export class AlarmStack extends Stack {
    constructor(scope: Construct, id: string, props: AlarmStackProps) {
        super(scope, id, props);

        const logFunction = props.logFunction;
        const bucketName = props.bucketName;

        // get the default log group via its name
        const logGroupName = `/aws/lambda/${logFunction.functionName}`;
        const logGroup = logs.LogGroup.fromLogGroupName(this, 'LogLambdaLogGroup', logGroupName);

        // scan the logs, if the log has a size_delta field, create a metric
        const filter = new logs.MetricFilter(this, 'SizeDeltaFilter', {
            logGroup: logGroup,
            metricNamespace: 'Assignment4App',
            metricName: 'TotalObjectSize',
            filterPattern: logs.FilterPattern.exists('$.size_delta'), // get the valur of size_delta field
            metricValue: '$.size_delta'
        });

        // create an alarm checking the metric sum every 30 seconds
        // the alarm is triggered when the sum of size_delta values > 20
        const alarm = new cloudwatch.Alarm(this, 'SizeAlarm', {
            metric: new cloudwatch.Metric({ 
                namespace: 'Assignment4App',
                period: Duration.seconds(30),
                metricName: 'TotalObjectSize',
                statistic: 'Sum',
            }),
            threshold: 20,
            evaluationPeriods: 1,
            comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD
        });



        // deploy cleaner lambda
        const cleanerLambda = new lambda.Function(this, 'cleaner-lambda', {
            runtime: lambda.Runtime.PYTHON_3_11,
            handler: 'cleaner.lambda_handler',
            code: lambda.Code.fromAsset(join(__dirname, '../lambdas')),
            environment: { 
                BUCKET_NAME: bucketName,
            },
            timeout: Duration.seconds(30),
        })

        cleanerLambda.addToRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                's3:ListBucket',
                's3:DeleteObject',
            ],
            resources: ['*'],
        }));
        
        // when the alarm is triggered, invoke the cleaner lambda
        alarm.addAlarmAction(
            new actions.LambdaAction(cleanerLambda)
        );
    }
}